// Интернет-эквайринг ЮKassa (карты и СБП): https://yookassa.ru/developers/api
// Платёж — POST /v3/payments с одноэтапным списанием (capture) и переходом на
// страницу оплаты; возврат — POST /v3/refunds. Каждый запрос с ключом
// идемпотентности: повтор после сбоя сети не создаст второй платёж.
// Уведомления у ЮKassa без подписи, поэтому статус и сумму берём не из тела,
// а повторным запросом платежа к API (так рекомендует сама ЮKassa).
// Адрес для уведомлений в личном кабинете: <SITE_URL>/api/pay/yookassa/notify.
import type { PaymentProvider, PaymentRequest, PaymentCreated, ParsedNotification, RefundResult } from "@/ports/payment";

export type YooKassaOptions = { shopId: string; secretKey: string; fetch?: typeof fetch; baseUrl?: string };
type YkPayment = { id?: string; status?: string; amount?: { value?: string }; confirmation?: { confirmation_url?: string } };
type YkError = { type?: string; code?: string; description?: string };

const rub = (kopecks: number) => (kopecks / 100).toFixed(2);
const kopecks = (value: string | undefined) => Math.round(Number(value ?? "0") * 100);

export function createYooKassaProvider(o: YooKassaOptions): PaymentProvider {
  const f = o.fetch ?? fetch;
  const base = (o.baseUrl ?? "https://api.yookassa.ru/v3").replace(/\/$/, "");
  const auth = `Basic ${Buffer.from(`${o.shopId}:${o.secretKey}`).toString("base64")}`;
  const api = async (path: string, init: { method: "GET" | "POST"; body?: unknown; idempotenceKey?: string }) => {
    const headers: Record<string, string> = { authorization: auth, "content-type": "application/json" };
    if (init.idempotenceKey) headers["idempotence-key"] = init.idempotenceKey;
    const res = await f(`${base}${path}`, { method: init.method, headers, body: init.body ? JSON.stringify(init.body) : undefined });
    return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  };
  const errText = (b: YkError, fallback: string) => (b.type === "error" ? `ЮKassa ${b.code ?? "?"}: ${b.description ?? fallback}` : fallback);
  const getPayment = async (id: string) => api(`/payments/${encodeURIComponent(id)}`, { method: "GET" });

  return {
    name: "yookassa",
    async createPayment(req: PaymentRequest): Promise<PaymentCreated> {
      const { body } = await api("/payments", {
        method: "POST", idempotenceKey: `lotos-payment-${req.paymentId}`,
        body: {
          amount: { value: rub(req.amountKopecks), currency: "RUB" }, capture: true,
          confirmation: { type: "redirect", return_url: req.returnUrl },
          description: req.description.slice(0, 128), metadata: { paymentId: String(req.paymentId) },
        },
      });
      const p = body as YkPayment;
      if (!p.id || !p.confirmation?.confirmation_url) throw new Error(errText(body as YkError, "ЮKassa не вернула ссылку на оплату"));
      return { externalId: p.id, payUrl: p.confirmation.confirmation_url };
    },

    async parseNotification(req: Request): Promise<ParsedNotification> {
      let body: { type?: string; event?: string; object?: { id?: unknown } };
      try { body = await req.json(); } catch { return { invalid: "тело не JSON" }; }
      if (body.type !== "notification" || typeof body.event !== "string") return { invalid: "не уведомление ЮKassa" };
      if (body.event.startsWith("refund.")) return { ignore: "событие возврата" };
      const id = body.object?.id;
      if (typeof id !== "string" || !id) return { invalid: "нет номера платежа" };
      const { status, body: p } = await getPayment(id);
      if (status !== 200) return { invalid: `ЮKassa не знает платёж ${id}` };
      const pay = p as YkPayment;
      if (pay.status === "succeeded") return { externalId: id, status: "paid", amountKopecks: kopecks(pay.amount?.value), raw: p };
      if (pay.status === "canceled") return { externalId: id, status: "failed", amountKopecks: kopecks(pay.amount?.value), raw: p };
      return { ignore: "платёж ещё не завершён" };
    },

    async status(externalId: string) {
      const { status, body } = await getPayment(externalId);
      if (status !== 200) return "pending";
      const s = (body as YkPayment).status;
      return s === "succeeded" ? "paid" : s === "canceled" ? "failed" : "pending";
    },

    async refund(externalId: string, amountKopecks: number): Promise<RefundResult> {
      try {
        const { body } = await api("/refunds", {
          method: "POST", idempotenceKey: `lotos-refund-${externalId}`,
          body: { payment_id: externalId, amount: { value: rub(amountKopecks), currency: "RUB" } },
        });
        const r = body as { id?: string; status?: string; cancellation_details?: { reason?: string } } & YkError;
        if (r.type === "error") return { ok: false, error: errText(r, "ошибка возврата") };
        if (r.id && (r.status === "succeeded" || r.status === "pending")) return { ok: true, refundId: r.id };
        return { ok: false, error: `ЮKassa отклонила возврат: ${r.cancellation_details?.reason ?? r.status ?? "без причины"}` };
      } catch (e) {
        return { ok: false, error: `ЮKassa: ${e instanceof Error ? e.message : String(e)}` };
      }
    },
  };
}
