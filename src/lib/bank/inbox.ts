// Поступления на счёт клиники для сверки оплат. Источник — пересылка СМС
// банка с телефона регистратуры на POST /api/bank/incoming (приложение-
// пересыльщик на Android), либо ручной ввод в CRM. Секретный ключ задаётся
// в BANK_INBOX_TOKEN; без него адрес выключен.
import { createHash, timingSafeEqual } from "node:crypto";
import type { Db } from "@/lib/db/client";
import type { Clock } from "@/ports/clock";
import { parseBankCredit } from "./parse";

export type IngestResult = { stored: true; id: number; amountKopecks: number } | { stored: false; reason: string };

export async function ingestBankMessage(sql: Db, clock: Clock, input: { text: string; source: "sms" | "manual"; receivedAt?: Date; adminId?: number }): Promise<IngestResult> {
  const now = clock.now();
  const text = input.text.replace(/\s+/g, " ").trim().slice(0, 1000);
  const parsed = parseBankCredit(text, { requireCredit: input.source === "sms" });
  if (!parsed.credit) return { stored: false, reason: parsed.reason };
  // Время из пересыльщика принимаем, если оно не из будущего и не старше недели.
  const at = input.receivedAt && input.receivedAt <= new Date(now.getTime() + 5 * 60_000) && input.receivedAt > new Date(now.getTime() - 7 * 86_400_000) ? input.receivedAt : now;
  const dedup = input.source === "sms" ? createHash("sha256").update(text).digest("hex") : null;
  const [row] = await sql<{ id: number }[]>`insert into bank_incoming (received_at, amount_kopecks, text, source, dedup_key, created_at)
    values (${at}, ${parsed.amountKopecks}, ${text}, ${input.source}, ${dedup}, ${now}) on conflict (dedup_key) do nothing returning id`;
  if (!row) return { stored: false, reason: "уже есть" };
  if (input.adminId) await sql`insert into audit (admin_id, action, details) values (${input.adminId}, 'bank_manual', ${sql.json({ incomingId: row.id })})`;
  return { stored: true, id: row.id, amountKopecks: parsed.amountKopecks };
}

const same = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
};

/** Разбор запроса пересыльщика: ключ в заголовке Authorization: Bearer, тело — JSON или текст. */
export async function handleBankInbox(sql: Db, clock: Clock, token: string | undefined, req: Request): Promise<{ status: number; body: unknown }> {
  if (!token) return { status: 404, body: { error: "not configured" } };
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !same(auth.slice(7).trim(), token)) return { status: 401, body: { error: "unauthorized" } };
  const raw = (await req.text()).slice(0, 5000);
  let text = raw, receivedAt: Date | undefined;
  if ((req.headers.get("content-type") ?? "").includes("json")) {
    try {
      const j = JSON.parse(raw) as Record<string, unknown>;
      const t = [j.text, j.message, j.body, j.msg].find(v => typeof v === "string");
      if (typeof t !== "string") return { status: 400, body: { error: "нет текста СМС" } };
      text = t;
      const d = [j.receivedAt, j.date, j.timestamp].find(v => typeof v === "string" || typeof v === "number");
      const parsed = d != null ? new Date(typeof d === "number" && d < 1e12 ? d * 1000 : d) : undefined;
      receivedAt = parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined;
    } catch {
      return { status: 400, body: { error: "тело не JSON" } };
    }
  }
  const r = await ingestBankMessage(sql, clock, { text, receivedAt, source: "sms" });
  // 200 и на пропущенное: иначе пересыльщик будет повторять СМС с кодами и списаниями.
  return { status: 200, body: r };
}
