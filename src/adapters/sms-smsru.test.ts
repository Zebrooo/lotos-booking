import { describe, it, expect } from "vitest";
import { createSmsRuSender } from "./sms-smsru";

function fakeFetch(reply: { status?: number; body: unknown }) {
  const calls: { url: string; method: string; body: URLSearchParams }[] = [];
  const f = async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), method: init?.method ?? "GET", body: new URLSearchParams(String(init?.body ?? "")) });
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  };
  return { f: f as typeof fetch, calls };
}

describe("SMS.ru", () => {
  it("POST на /sms/send: ключ, номер без плюса, текст, json=1, имя отправителя", async () => {
    const { f, calls } = fakeFetch({ body: { status: "OK", status_code: 100, sms: { "79001234567": { status: "OK", status_code: 100, sms_id: "000000-10000000" } }, balance: 100 } });
    const sms = createSmsRuSender({ apiId: "KEY", from: "Lotos", fetch: f });
    expect(await sms.send("+79001234567", "Лотос: код 2604")).toEqual({ ok: true, messageId: "000000-10000000" });
    expect(calls[0]!.url).toBe("https://sms.ru/sms/send");
    expect(calls[0]!.method).toBe("POST");
    expect(Object.fromEntries(calls[0]!.body)).toEqual({ api_id: "KEY", to: "79001234567", msg: "Лотос: код 2604", json: "1", from: "Lotos" });
  });

  it("тестовый режим не тратит деньги: test=1", async () => {
    const { f, calls } = fakeFetch({ body: { status: "OK", status_code: 100, sms: { "79001234567": { status: "OK", status_code: 100, sms_id: "t-1" } } } });
    await createSmsRuSender({ apiId: "KEY", test: true, fetch: f }).send("+79001234567", "x");
    expect(calls[0]!.body.get("test")).toBe("1");
    expect(calls[0]!.body.get("from")).toBeNull();
  });

  it("ошибка по номеру и ошибка запроса — текстом с кодом", async () => {
    const one = fakeFetch({ body: { status: "OK", status_code: 100, sms: { "79001234567": { status: "ERROR", status_code: 207, status_text: "На этот номер нет маршрута доставки" } } } });
    expect(await createSmsRuSender({ apiId: "KEY", fetch: one.f }).send("+79001234567", "x")).toEqual({ ok: false, error: "SMS.ru 207: На этот номер нет маршрута доставки" });
    const all = fakeFetch({ body: { status: "ERROR", status_code: 201, status_text: "Недостаточно средств" } });
    expect(await createSmsRuSender({ apiId: "KEY", fetch: all.f }).send("+79001234567", "x")).toEqual({ ok: false, error: "SMS.ru 201: Недостаточно средств" });
    const down = fakeFetch({ status: 502, body: "bad gateway" });
    expect(await createSmsRuSender({ apiId: "KEY", fetch: down.f }).send("+79001234567", "x")).toMatchObject({ ok: false });
  });
});
