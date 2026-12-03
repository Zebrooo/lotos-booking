import { describe, it, expect } from "vitest";
import { createYooKassaProvider } from "./payment-yookassa";

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };
function fakeFetch(replies: ((c: Call) => { status?: number; body: unknown })[]) {
  const calls: Call[] = [];
  const f = async (input: string | URL | Request, init?: RequestInit) => {
    const c: Call = { url: String(input), method: init?.method ?? "GET", headers: Object.fromEntries(new Headers(init?.headers).entries()), body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(c);
    const r = replies.shift();
    if (!r) throw new Error(`лишний запрос ${c.url}`);
    const { status, body } = r(c);
    return new Response(JSON.stringify(body), { status: status ?? 200, headers: { "content-type": "application/json" } });
  };
  return { f: f as typeof fetch, calls };
}
const auth = `Basic ${Buffer.from("123456:test_secret").toString("base64")}`;
const opts = (f: typeof fetch) => ({ shopId: "123456", secretKey: "test_secret", fetch: f });
const payment = (status: string, value = "400.00") => ({ id: "2d6e1e0f-000f-5000-8000-1d5c4f5b9d26", status, paid: status === "succeeded", amount: { value, currency: "RUB" } });
const notify = (event: string, id = "2d6e1e0f-000f-5000-8000-1d5c4f5b9d26") =>
  new Request("http://x/api/pay/yookassa/notify", { method: "POST", body: JSON.stringify({ type: "notification", event, object: { id, status: "succeeded" } }) });

describe("ЮKassa", () => {
  it("создаёт платёж: сумма строкой в рублях, сразу списание, возврат на сайт, ключ идемпотентности по номеру платежа", async () => {
    const { f, calls } = fakeFetch([() => ({ body: { ...payment("pending"), confirmation: { type: "redirect", confirmation_url: "https://yoomoney.ru/api-pages/v2/payment-confirm/epl?orderId=2d6e" } } })]);
    const p = createYooKassaProvider(opts(f));
    expect(await p.createPayment({ paymentId: 42, amountKopecks: 40000, description: "Предоплата: Консультация кардиолога", returnUrl: "https://zapis.lotos74.ru/zapis/tok", email: "" }))
      .toEqual({ externalId: "2d6e1e0f-000f-5000-8000-1d5c4f5b9d26", payUrl: "https://yoomoney.ru/api-pages/v2/payment-confirm/epl?orderId=2d6e" });
    expect(calls[0]).toMatchObject({ url: "https://api.yookassa.ru/v3/payments", method: "POST", headers: { authorization: auth, "idempotence-key": "lotos-payment-42" } });
    expect(calls[0]!.body).toEqual({ amount: { value: "400.00", currency: "RUB" }, capture: true, confirmation: { type: "redirect", return_url: "https://zapis.lotos74.ru/zapis/tok" },
      description: "Предоплата: Консультация кардиолога", metadata: { paymentId: "42" } });
  });

  it("уведомление перепроверяется запросом к API: успех — сумма из API, а не из тела", async () => {
    const { f, calls } = fakeFetch([() => ({ body: payment("succeeded") })]);
    const r = await createYooKassaProvider(opts(f)).parseNotification(notify("payment.succeeded"));
    expect(r).toMatchObject({ externalId: "2d6e1e0f-000f-5000-8000-1d5c4f5b9d26", status: "paid", amountKopecks: 40000 });
    expect(calls[0]).toMatchObject({ url: "https://api.yookassa.ru/v3/payments/2d6e1e0f-000f-5000-8000-1d5c4f5b9d26", method: "GET" });
  });

  it("отмена — failed; платёж ещё в работе и события возвратов — принять без действий; мусор и чужой платёж — отказ", async () => {
    expect(await createYooKassaProvider(opts(fakeFetch([() => ({ body: payment("canceled") })]).f)).parseNotification(notify("payment.canceled"))).toMatchObject({ status: "failed" });
    expect(await createYooKassaProvider(opts(fakeFetch([() => ({ body: payment("pending") })]).f)).parseNotification(notify("payment.waiting_for_capture"))).toEqual({ ignore: "платёж ещё не завершён" });
    expect(await createYooKassaProvider(opts(fakeFetch([]).f)).parseNotification(notify("refund.succeeded"))).toEqual({ ignore: "событие возврата" });
    expect(await createYooKassaProvider(opts(fakeFetch([]).f)).parseNotification(new Request("http://x", { method: "POST", body: "не json" }))).toEqual({ invalid: "тело не JSON" });
    expect(await createYooKassaProvider(opts(fakeFetch([() => ({ status: 404, body: { type: "error", code: "not_found", description: "Payment not found" } })]).f)).parseNotification(notify("payment.succeeded", "chuzhoy")))
      .toEqual({ invalid: "ЮKassa не знает платёж chuzhoy" });
  });

  it("статус платежа для опроса", async () => {
    const p = (s: string) => createYooKassaProvider(opts(fakeFetch([() => ({ body: payment(s) })]).f)).status("2d6e");
    expect(await p("succeeded")).toBe("paid");
    expect(await p("canceled")).toBe("failed");
    expect(await p("pending")).toBe("pending");
  });

  it("возврат: POST /v3/refunds с ключом по платежу; отказ банка — текстом", async () => {
    const ok = fakeFetch([() => ({ body: { id: "216749f7-0016-50be-b000-078d43a63ae4", status: "succeeded", payment_id: "2d6e" } })]);
    expect(await createYooKassaProvider(opts(ok.f)).refund("2d6e", 40000)).toEqual({ ok: true, refundId: "216749f7-0016-50be-b000-078d43a63ae4" });
    expect(ok.calls[0]).toMatchObject({ url: "https://api.yookassa.ru/v3/refunds", method: "POST", headers: { "idempotence-key": "lotos-refund-2d6e" }, body: { payment_id: "2d6e", amount: { value: "400.00", currency: "RUB" } } });
    const no = fakeFetch([() => ({ body: { id: "r2", status: "canceled", cancellation_details: { party: "yoo_money", reason: "insufficient_funds" } } })]);
    expect(await createYooKassaProvider(opts(no.f)).refund("2d6e", 40000)).toEqual({ ok: false, error: "ЮKassa отклонила возврат: insufficient_funds" });
    const err = fakeFetch([() => ({ status: 400, body: { type: "error", code: "invalid_request", description: "Refund amount exceeds payment amount" } })]);
    expect(await createYooKassaProvider(opts(err.f)).refund("2d6e", 90000)).toEqual({ ok: false, error: "ЮKassa invalid_request: Refund amount exceeds payment amount" });
  });
});
