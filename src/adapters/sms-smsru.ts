// СМС через SMS.ru (российский шлюз): https://sms.ru/api/send
// POST https://sms.ru/sms/send — api_id, to (цифры без «+»), msg, json=1,
// from (одобренное имя отправителя), test=1 — имитация без списания денег.
// Ответ: общий статус и статус по каждому номеру; 100 — принято в очередь.
// Остаток на счёте: POST https://sms.ru/my/balance — api_id, json=1.
import type { SmsSender, SmsResult } from "@/ports/sms";

export type SmsRuOptions = { apiId: string; from?: string; test?: boolean; fetch?: typeof fetch };

type Part = { status?: string; status_code?: number; status_text?: string; sms_id?: string };

export function createSmsRuSender(o: SmsRuOptions): SmsSender {
  const f = o.fetch ?? fetch;
  return {
    name: "smsru",
    async send(phone: string, text: string): Promise<SmsResult> {
      const to = phone.replace(/\D/g, "");
      const form = new URLSearchParams({ api_id: o.apiId, to, msg: text, json: "1" });
      if (o.from) form.set("from", o.from);
      if (o.test) form.set("test", "1");
      try {
        const res = await f("https://sms.ru/sms/send", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form.toString() });
        const body = (await res.json().catch(() => null)) as (Part & { sms?: Record<string, Part> }) | null;
        if (!body) return { ok: false, error: `SMS.ru: HTTP ${res.status}` };
        if (body.status !== "OK") return { ok: false, error: `SMS.ru ${body.status_code ?? "?"}: ${body.status_text ?? "ошибка запроса"}` };
        const p = body.sms?.[to];
        if (!p || p.status !== "OK" || !p.sms_id) return { ok: false, error: `SMS.ru ${p?.status_code ?? "?"}: ${p?.status_text ?? "номер не принят"}` };
        return { ok: true, messageId: p.sms_id };
      } catch (e) {
        return { ok: false, error: `SMS.ru: ${e instanceof Error ? e.message : String(e)}` };
      }
    },
  };
}

/** Остаток на счёте SMS.ru, ₽. */
export async function smsRuBalance(o: Pick<SmsRuOptions, "apiId" | "fetch">): Promise<number> {
  const res = await (o.fetch ?? fetch)("https://sms.ru/my/balance", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ api_id: o.apiId, json: "1" }).toString(),
  });
  const body = (await res.json().catch(() => null)) as { status?: string; status_code?: number; status_text?: string; balance?: number | string } | null;
  const balance = Number(body?.balance);
  if (body?.status !== "OK" || !Number.isFinite(balance)) throw new Error(`SMS.ru ${body?.status_code ?? res.status}: ${body?.status_text ?? "остаток неизвестен"}`);
  return balance;
}
