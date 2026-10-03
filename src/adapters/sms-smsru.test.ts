import { describe, it, expect } from "vitest";
import { createSmsRuSender, smsRuBalance, smsRuSenders } from "./sms-smsru";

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
    expect(calls.at(-1)!.body.get("test")).toBe("1");
    expect(calls.at(-1)!.body.get("from")).toBeNull();
  });

  it("ошибка по номеру и ошибка запроса — текстом с кодом", async () => {
    const one = fakeFetch({ body: { status: "OK", status_code: 100, sms: { "79001234567": { status: "ERROR", status_code: 207, status_text: "На этот номер нет маршрута доставки" } } } });
    expect(await createSmsRuSender({ apiId: "KEY", fetch: one.f }).send("+79001234567", "x")).toEqual({ ok: false, error: "SMS.ru 207: На этот номер нет маршрута доставки" });
    const all = fakeFetch({ body: { status: "ERROR", status_code: 201, status_text: "Недостаточно средств" } });
    expect(await createSmsRuSender({ apiId: "KEY", fetch: all.f }).send("+79001234567", "x")).toEqual({ ok: false, error: "SMS.ru 201: Недостаточно средств" });
    const down = fakeFetch({ status: 502, body: "bad gateway" });
    expect(await createSmsRuSender({ apiId: "KEY", fetch: down.f }).send("+79001234567", "x")).toMatchObject({ ok: false });
  });

  it("остаток на счёте: POST /my/balance; ошибка — исключение с кодом", async () => {
    const ok = fakeFetch({ body: { status: "OK", status_code: 100, balance: "12.5" } });
    expect(await smsRuBalance({ apiId: "KEY", fetch: ok.f })).toBe(12.5);
    expect(ok.calls[0]!.url).toBe("https://sms.ru/my/balance");
    expect(Object.fromEntries(ok.calls[0]!.body)).toEqual({ api_id: "KEY", json: "1" });
    const bad = fakeFetch({ body: { status: "ERROR", status_code: 200, status_text: "Неправильный api_id" } });
    await expect(smsRuBalance({ apiId: "X", fetch: bad.f })).rejects.toThrow(/200: Неправильный api_id/);
  });

  it("без SMSRU_FROM — первое одобренное имя с /my/senders; список спрашиваем не на каждое СМС", async () => {
    const calls: string[] = [];
    let senders: string[] = [];
    let t = 0;
    const f = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input), body = new URLSearchParams(String(init?.body ?? ""));
      calls.push(url.endsWith("/my/senders") ? "senders" : `send from=${body.get("from")}`);
      const reply = url.endsWith("/my/senders") ? { status: "OK", status_code: 100, senders }
        : { status: "OK", status_code: 100, sms: { "79001234567": { status: "OK", status_code: 100, sms_id: "1" } } };
      return new Response(JSON.stringify(reply));
    }) as typeof fetch;
    const sms = createSmsRuSender({ apiId: "KEY", fetch: f, now: () => t });
    await sms.send("+79001234567", "x");
    await sms.send("+79001234567", "x");
    senders = ["CKZLotos"];
    t += 600_001;
    await sms.send("+79001234567", "x");
    await sms.send("+79001234567", "x");
    expect(calls).toEqual(["senders", "send from=null", "send from=null", "senders", "send from=CKZLotos", "send from=CKZLotos"]);
    expect(await smsRuSenders({ apiId: "KEY", fetch: f })).toEqual(["CKZLotos"]);
  });

  it("заданное имя отправителя список не спрашивает", async () => {
    const { f, calls } = fakeFetch({ body: { status: "OK", status_code: 100, sms: { "79001234567": { status: "OK", status_code: 100, sms_id: "1" } } } });
    await createSmsRuSender({ apiId: "KEY", from: "Lotos", fetch: f }).send("+79001234567", "x");
    expect(calls.map(c => c.url)).toEqual(["https://sms.ru/sms/send"]);
  });
});
