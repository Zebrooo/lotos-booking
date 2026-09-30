// Облачная касса «АТОЛ Онлайн», протокол v5 (ФФД 1.2).
// Документация: https://atol.online/upload/API_atol_online_v5_2.1.pdf
//
// Чеки по записи — безналичные, без пациента у стойки: предоплата по ссылке
// или переводом (sell) и её возврат (sell_refund). Предмет расчёта известен —
// услуга, поэтому признак способа расчёта «предоплата» (1214 = 2), предмет —
// «услуга» (1212 = 4). Медицинские услуги по лицензии освобождены от НДС
// (ст. 149 НК РФ), по умолчанию «без НДС»; ставка задаётся настройкой.
// Касса принимает чек сразу (status "wait"), фискализирует позже — результат
// спрашиваем отчётом по uuid (см. checkReceipts в фоне).
import type { Fiscalizer, ReceiptRequest, ReceiptResult, ReceiptReport } from "@/ports/fiscal";
import { CLINIC_TZ_OFFSET_MIN } from "@/domain/time";

export type AtolOptions = {
  /** https://online.atol.ru/possystem/v5 или тестовый https://testonline.atol.ru/possystem/v5 */
  baseUrl: string;
  login: string; password: string; groupCode: string;
  inn: string; sno: "osn" | "usn_income" | "usn_income_outcome" | "esn" | "patent";
  companyEmail: string; paymentAddress: string;
  vat: "none" | "vat0" | "vat10" | "vat20" | "vat5" | "vat7";
  fetch?: typeof fetch; now?: () => Date;
};

type AtolError = { code?: number; text?: string } | null | undefined;
const errText = (e: AtolError, fallback: string) => (e ? `АТОЛ ${e.code ?? "?"}: ${e.text ?? fallback}` : fallback);

/** «24.09.2026 14:32:05» по времени клиники. */
function atolTime(at: Date): string {
  const d = new Date(at.getTime() + CLINIC_TZ_OFFSET_MIN * 60_000).toISOString();
  return `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)} ${d.slice(11, 19)}`;
}

export function createAtolFiscalizer(o: AtolOptions): Fiscalizer {
  const f = o.fetch ?? fetch;
  const base = o.baseUrl.replace(/\/$/, "");
  let token: string | null = null;

  async function getToken(): Promise<string> {
    const res = await f(`${base}/getToken`, { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ login: o.login, pass: o.password }) });
    const body = (await res.json().catch(() => ({}))) as { token?: string; error?: AtolError };
    if (!body.token) throw new Error(errText(body.error, `АТОЛ не выдал токен (HTTP ${res.status})`));
    token = body.token;
    return token;
  }

  /** Запрос с токеном; просроченный токен (HTTP 401, код 11) меняем один раз. */
  async function call(path: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> }> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const t = token ?? (await getToken());
      const res = await f(`${base}${path}`, { ...init, headers: { "content-type": "application/json; charset=utf-8", token: t } });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const err = body.error as AtolError;
      if (attempt === 0 && (res.status === 401 || err?.code === 11)) { token = null; continue; }
      return { status: res.status, body };
    }
    throw new Error("АТОЛ: токен не принят");
  }

  return {
    name: "atol",
    async send(r: ReceiptRequest): Promise<ReceiptResult> {
      const sum = r.amountKopecks / 100;
      const settle = r.kind === "settle";
      const doc = {
        external_id: `lotos-${r.receiptId}`,
        timestamp: atolTime((o.now ?? (() => new Date()))()),
        receipt: {
          // ОФД шлёт чек на один адрес: почта, если пациент её дал, иначе телефон.
          client: r.email ? { email: r.email } : { phone: r.phone ?? "none" },
          company: { email: o.companyEmail, sno: o.sno, inn: o.inn, payment_address: o.paymentAddress },
          items: [{
            name: (settle ? r.description : `Предоплата: ${r.description}`).slice(0, 128),
            price: sum, quantity: 1, measure: 0, sum,
            payment_method: settle ? "full_payment" : "prepayment", payment_object: 4, vat: { type: o.vat },
          }],
          // 1 — безналичные; 2 — зачёт предварительной оплаты.
          payments: [{ type: settle ? 2 : 1, sum }],
          total: sum,
        },
      };
      try {
        const { body } = await call(`/${o.groupCode}/${r.kind === "refund" ? "sell_refund" : "sell"}`, { method: "POST", body: JSON.stringify(doc) });
        const err = body.error as AtolError;
        const uuid = typeof body.uuid === "string" ? body.uuid : null;
        // 33 — чек с этим external_id уже принят: повтор после сбоя сети, это не ошибка.
        if (uuid && (!err || err.code === 33)) return { ok: true, externalId: uuid };
        if (err?.code === 33) return { ok: true, externalId: `external:${doc.external_id}` };
        return { ok: false, error: errText(err, "АТОЛ не принял чек") };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
    async report(externalId: string): Promise<ReceiptReport> {
      if (!/^[\w-]+$/.test(externalId)) return { state: "wait" };
      const { body } = await call(`/${o.groupCode}/report/${externalId}`, { method: "GET" });
      if (body.status === "done") {
        const p = (body.payload ?? {}) as { fn_number?: string; fiscal_document_number?: number; fiscal_document_attribute?: number; ofd_receipt_url?: string; receipt_datetime?: string };
        return { state: "done", fiscal: { fn: p.fn_number ?? "", fd: p.fiscal_document_number ?? 0, fp: p.fiscal_document_attribute ?? 0, ...(p.ofd_receipt_url ? { ofdUrl: p.ofd_receipt_url } : {}), ...(p.receipt_datetime ? { at: p.receipt_datetime } : {}) } };
      }
      if (body.status === "fail") return { state: "fail", error: errText(body.error as AtolError, "касса отклонила чек") };
      return { state: "wait" };
    },
  };
}
