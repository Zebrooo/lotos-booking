import { describe, it, expect } from "vitest";
import { createAtolFiscalizer, type AtolOptions } from "./fiscal-atol";
import type { ReceiptRequest } from "@/ports/fiscal";

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };
function fakeFetch(replies: ((c: Call) => { status: number; body: unknown })[]) {
  const calls: Call[] = [];
  const f = async (input: string | URL | Request, init?: RequestInit) => {
    const c: Call = { url: String(input), method: init?.method ?? "GET", headers: Object.fromEntries(new Headers(init?.headers).entries()), body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(c);
    const r = replies.shift();
    if (!r) throw new Error(`лишний запрос ${c.url}`);
    const { status, body } = r(c);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  return { f: f as typeof fetch, calls };
}
const opts = (f: typeof fetch): AtolOptions => ({
  baseUrl: "https://testonline.atol.ru/possystem/v5", login: "l", password: "p", groupCode: "group1", inn: "7449000000",
  sno: "usn_income", companyEmail: "kassa@lotos74.ru", paymentAddress: "https://zapis.lotos74.ru", vat: "none",
  fetch: f, now: () => new Date("2026-09-24T09:32:05Z"),
});
const advance: ReceiptRequest = { receiptId: 17, bookingId: 5, kind: "advance", amountKopecks: 40000, phone: "+79001234567", email: null, description: "Консультация кардиолога" };
const token = () => ({ status: 200, body: { error: null, token: "t1", timestamp: "24.09.2026 14:32:05" } });

describe("АТОЛ Онлайн v5", () => {
  it("чек предоплаты: токен, операция sell, услуга с признаком «предоплата», чек на телефон", async () => {
    const { f, calls } = fakeFetch([token, () => ({ status: 200, body: { uuid: "u-17", status: "wait", error: null, timestamp: "24.09.2026 14:32:06" } })]);
    const atol = createAtolFiscalizer(opts(f));
    expect(await atol.send(advance)).toEqual({ ok: true, externalId: "u-17" });
    expect(calls[0]).toMatchObject({ url: "https://testonline.atol.ru/possystem/v5/getToken", method: "POST", body: { login: "l", pass: "p" } });
    expect(calls[1]).toMatchObject({ url: "https://testonline.atol.ru/possystem/v5/group1/sell", method: "POST", headers: { token: "t1" } });
    expect(calls[1]!.body).toEqual({
      external_id: "lotos-17", timestamp: "24.09.2026 14:32:05",
      receipt: {
        client: { phone: "+79001234567" },
        company: { email: "kassa@lotos74.ru", sno: "usn_income", inn: "7449000000", payment_address: "https://zapis.lotos74.ru" },
        items: [{ name: "Предоплата: Консультация кардиолога", price: 400, quantity: 1, measure: 0, sum: 400, payment_method: "prepayment", payment_object: 4, vat: { type: "none" } }],
        payments: [{ type: 1, sum: 400 }],
        total: 400,
      },
    });
  });

  it("возврат — sell_refund; почта важнее телефона (ОФД шлёт на один адрес); токен переиспользуется", async () => {
    const { f, calls } = fakeFetch([token, () => ({ status: 200, body: { uuid: "u-1", status: "wait" } }), () => ({ status: 200, body: { uuid: "u-2", status: "wait" } })]);
    const atol = createAtolFiscalizer(opts(f));
    await atol.send(advance);
    await atol.send({ ...advance, receiptId: 18, kind: "refund", email: "elena@example.com" });
    expect(calls.map(c => c.url.split("/").pop())).toEqual(["getToken", "sell", "sell_refund"]);
    expect((calls[2]!.body as { receipt: { client: unknown } }).receipt.client).toEqual({ email: "elena@example.com" });
  });

  it("просроченный токен — один раз берём новый и повторяем", async () => {
    const { f, calls } = fakeFetch([token,
      () => ({ status: 401, body: { error: { code: 11, text: "ExpiredToken", type: "system" }, status: "fail" } }),
      () => ({ status: 200, body: { error: null, token: "t2" } }),
      () => ({ status: 200, body: { uuid: "u-3", status: "wait" } })]);
    const atol = createAtolFiscalizer(opts(f));
    expect(await atol.send(advance)).toEqual({ ok: true, externalId: "u-3" });
    expect(calls[3]!.headers.token).toBe("t2");
  });

  it("повтор того же чека (код 33) не считается ошибкой; прочие ошибки — текстом", async () => {
    const dup = fakeFetch([token, () => ({ status: 400, body: { uuid: "u-17", status: "fail", error: { code: 33, text: "Document already exists", type: "system" } } })]);
    expect(await createAtolFiscalizer(opts(dup.f)).send(advance)).toEqual({ ok: true, externalId: "u-17" });
    const bad = fakeFetch([token, () => ({ status: 400, body: { status: "fail", error: { code: 32, text: "Ошибка валидации JSON", type: "system" } } })]);
    expect(await createAtolFiscalizer(opts(bad.f)).send(advance)).toEqual({ ok: false, error: "АТОЛ 32: Ошибка валидации JSON" });
  });

  it("отчёт: готов — фискальные данные и ссылка ОФД; в работе — wait; отказ — текст", async () => {
    const { f, calls } = fakeFetch([token,
      () => ({ status: 200, body: { uuid: "u-17", status: "done", error: null, payload: { fn_number: "7281440500141372", fiscal_document_number: 133, fiscal_document_attribute: 3449555941, receipt_datetime: "24.09.2026 14:33:00", ofd_receipt_url: "https://ofd.example/r/133" } } }),
      () => ({ status: 200, body: { status: "wait", error: { code: 34, text: "Receipt status not found" } } }),
      () => ({ status: 200, body: { uuid: "u-19", status: "fail", error: { code: 1, text: "Неверный ИНН" } } })]);
    const atol = createAtolFiscalizer(opts(f));
    expect(await atol.report!("u-17")).toEqual({ state: "done", fiscal: { fn: "7281440500141372", fd: 133, fp: 3449555941, ofdUrl: "https://ofd.example/r/133", at: "24.09.2026 14:33:00" } });
    expect(await atol.report!("u-18")).toEqual({ state: "wait" });
    expect(await atol.report!("u-19")).toEqual({ state: "fail", error: "АТОЛ 1: Неверный ИНН" });
    expect(calls[1]).toMatchObject({ url: "https://testonline.atol.ru/possystem/v5/group1/report/u-17", method: "GET", headers: { token: "t1" } });
  });
});
