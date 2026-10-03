// СМС через SMS.ru (российский шлюз): https://sms.ru/api/send
// POST https://sms.ru/sms/send — api_id, to (цифры без «+»), msg, json=1,
// from (одобренное имя отправителя), test=1 — имитация без списания денег.
// Ответ: общий статус и статус по каждому номеру; 100 — принято в очередь.
// Остаток на счёте: POST https://sms.ru/my/balance — api_id, json=1.
// Без буквенного имени отправителя SMS.ru не отправляет ничего (ошибка 221).
// Если имя не задано (SMSRU_FROM), берём первое одобренное из POST /my/senders:
// одобрили имя в кабинете SMS.ru — СМС пошли, без правки настроек.
import type { SmsSender, SmsResult } from "@/ports/sms";

export type SmsRuOptions = { apiId: string; from?: string; test?: boolean; fetch?: typeof fetch; now?: () => number };

type Part = { status?: string; status_code?: number; status_text?: string; sms_id?: string };

export function createSmsRuSender(o: SmsRuOptions): SmsSender {
  const f = o.fetch ?? fetch;
  const now = o.now ?? Date.now;
  // Одобренное имя спрашиваем раз в 10 минут, пока его нет; найденное помним час.
  let sender: { name: string | undefined; until: number } | null = null;
  async function from(): Promise<string | undefined> {
    if (o.from) return o.from;
    if (sender && sender.until > now()) return sender.name;
    const name = await smsRuSenders(o).then(list => list[0], () => undefined);
    sender = { name, until: now() + (name ? 3600_000 : 600_000) };
    return name;
  }
  return {
    name: "smsru",
    async send(phone: string, text: string): Promise<SmsResult> {
      const to = phone.replace(/\D/g, "");
      const form = new URLSearchParams({ api_id: o.apiId, to, msg: text, json: "1" });
      if (o.test) form.set("test", "1");
      try {
        const name = await from();
        if (name) form.set("from", name);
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

/** Одобренные имена отправителя на счёте SMS.ru. */
export async function smsRuSenders(o: Pick<SmsRuOptions, "apiId" | "fetch">): Promise<string[]> {
  const res = await (o.fetch ?? fetch)("https://sms.ru/my/senders", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ api_id: o.apiId, json: "1" }).toString(),
  });
  const body = (await res.json().catch(() => null)) as { status?: string; status_code?: number; status_text?: string; senders?: string[] } | null;
  if (body?.status !== "OK") throw new Error(`SMS.ru ${body?.status_code ?? res.status}: ${body?.status_text ?? "имена отправителя неизвестны"}`);
  return Array.isArray(body.senders) ? body.senders.filter(s => typeof s === "string" && s) : [];
}
