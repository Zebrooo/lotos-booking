import { describe, it, expect } from "vitest";
import { guardDemoSms } from "./sms-demo-guard";
import { parsePhoneList } from "@/lib/phone-allowlist";

const sink = (name: string, to: string[]) => ({ name, send: async (phone: string) => { to.push(phone); return { ok: true as const, messageId: name }; } });

describe("СМС на демо-стенде", () => {
  it("список номеров понимает любые записи номера", () => {
    expect([...parsePhoneList("+7 900 123-45-67, 89121234567; 9001112233 мусор")]).toEqual(["+79001234567", "+79121234567", "+79001112233"]);
    expect(parsePhoneList(undefined).size).toBe(0);
  });
  it("настоящие СМС — только тестировщикам, остальным — в лог", async () => {
    const real: string[] = [], log: string[] = [];
    const s = guardDemoSms(sink("smsru", real), sink("log", log), parsePhoneList("+7 900 123-45-67"));
    await s.send("+79001234567", "код");
    await s.send("+79124412017", "напоминание");
    expect(real).toEqual(["+79001234567"]);
    expect(log).toEqual(["+79124412017"]);
    expect(s.name).toBe("smsru-demo");
  });
});
