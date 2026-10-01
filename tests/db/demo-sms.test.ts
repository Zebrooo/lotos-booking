import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { testDb, truncateAll, seedClinic } from "./helpers";
import type { Sql } from "@/lib/db/client";
import type { SmsSender } from "@/ports/sms";
import { seedDemoV2 } from "../../scripts/seed-demo-v2.ts";
import { demoPhoneFacts, DEMO_CODE } from "@/lib/demo";
import { demoSms } from "@/adapters/sms-demo-guard";
import { startBooking, confirmBookingCode } from "@/lib/usecases/start-booking";
import { localTime } from "@/domain/time";

let sql: Sql;
beforeAll(() => { sql = testDb(); });
afterAll(async () => { await sql.end(); });
beforeEach(async () => { await truncateAll(sql); });

const now = new Date("2026-09-14T06:00:00Z"); // пн 11:00 по Челябинску
const clock = { now: () => now };
function sink(name: string): SmsSender & { sent: { phone: string; text: string }[] } {
  const sent: { phone: string; text: string }[] = [];
  return { name, sent, send: async (phone, text) => { sent.push({ phone, text }); return { ok: true, messageId: "1" }; } };
}
const MINE = "+79991112233";

describe("демо-стенд с настоящими СМС: чьи номера", () => {
  it("номера демо-пациентов — клиники, новый номер — ничей", async () => {
    await seedDemoV2(sql, new Date("2026-09-24T09:20:00Z"), { staffPassword: "x" });
    for (const phone of ["+79124412017", "+79041183305", "+79001234567"]) {
      expect(await demoPhoneFacts(sql, phone)).toEqual({ proven: false, clinic: true });
    }
    expect(await demoPhoneFacts(sql, MINE)).toEqual({ proven: false, clinic: false });
  });

  it("свой номер на сайте: настоящий код, после ввода — номер подтверждён; номер «за другого» — в лог", async () => {
    const s = await seedClinic(sql);
    const real = sink("smsru"), log = sink("log");
    const d = demoSms({ real, log, allow: new Set(), balance: async () => 100, facts: phone => demoPhoneFacts(sql, phone) });
    const deps = { sms: d.sms, deliver: d.deliverCode, clock, pepper: "t", siteUrl: "https://zapis.example.ru" };
    const form = { fio: "Смирнов Игорь Петрович", dob: "02.02.1960", phone: "+7 999 111-22-33", repFio: "", phone2: "+7 912 555-44-33" };
    const r = await startBooking(sql, deps, { serviceId: s.consultId, doctorId: s.doctorId, startsAt: localTime("2026-09-17", 600),
      who: "other", form, consentPd: true, consentPrepay: true, payChoice: "reserve" });
    if (!r.ok) throw new Error("не записались");
    expect(real.sent.map(m => m.phone)).toEqual([MINE]);
    const code = real.sent[0]!.text.match(/\b(\d{4})\b/)![1]!;
    expect(code).not.toBe(DEMO_CODE);
    expect(await confirmBookingCode(sql, deps, { token: r.token, code: DEMO_CODE })).toMatchObject({ ok: false });
    expect(await confirmBookingCode(sql, deps, { token: r.token, code })).toMatchObject({ ok: true });
    expect(await demoPhoneFacts(sql, MINE)).toEqual({ proven: true, clinic: false });
    // Согласие пациенту ушло на номер, который ввёл не он сам, — в лог.
    expect(log.sent.map(m => m.phone)).toEqual(["+79125554433"]);
    expect(await demoPhoneFacts(sql, "+79125554433")).toEqual({ proven: false, clinic: true });
    const [c] = await sql<{ sentVia: string }[]>`select sent_via from sms_codes`;
    expect(c!.sentVia).toBe("smsru");
  });
});
