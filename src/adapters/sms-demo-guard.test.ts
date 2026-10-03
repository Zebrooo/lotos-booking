import { describe, it, expect, vi, beforeEach } from "vitest";
import { demoSms, MIN_BALANCE_RUB, type PhoneFacts } from "./sms-demo-guard";
import { parsePhoneList } from "@/lib/phone-allowlist";
import { DEMO_CODE } from "@/lib/demo";

const sink = (name: string, to: string[], ok = true) => ({
  name, send: async (phone: string, text: string) => { to.push(`${phone}: ${text}`); return ok ? { ok: true as const, messageId: name } : { ok: false as const, error: "201 недостаточно средств" }; },
});
const MINE = "+79991112233";       // номер посетителя: ввёл сам, у пациентов его нет
const SEEDED = "+79124412017";     // номер из демо-данных
const PROVEN = "+79005556677";     // владелец уже вводил настоящий код
const facts = async (phone: string): Promise<PhoneFacts> =>
  phone === SEEDED ? { proven: false, clinic: true } : phone === PROVEN ? { proven: true, clinic: true } : { proven: false, clinic: false };

function setup(o: { balance?: number; realOk?: boolean; allow?: string } = {}) {
  const real: string[] = [], log: string[] = [];
  let t = 0;
  const balance = vi.fn(async () => o.balance ?? 100);
  const d = demoSms({ real: sink("smsru", real, o.realOk ?? true), log: sink("log", log), allow: parsePhoneList(o.allow), balance, facts, now: () => t });
  return { ...d, real, log, balance, tick: (ms: number) => { t += ms; } };
}

describe("СМС на демо-стенде", () => {
  beforeEach(() => { vi.spyOn(console, "info").mockImplementation(() => {}); vi.spyOn(console, "warn").mockImplementation(() => {}); });
  it("список номеров понимает любые записи номера", () => {
    expect([...parsePhoneList("+7 900 123-45-67, 89121234567; 9001112233 мусор")]).toEqual(["+79001234567", "+79121234567", "+79001112233"]);
    expect(parsePhoneList(undefined).size).toBe(0);
  });

  it("код: настоящий и случайный — на свой номер посетителя, 2604 в лог — демо-пациентам", async () => {
    const s = setup();
    const mine = await s.deliverCode(MINE, c => `код ${c}`);
    expect(mine).toMatchObject({ ok: true, via: "smsru" });
    expect(mine.ok && mine.code).not.toBe(DEMO_CODE);
    expect(s.real).toEqual([`${MINE}: код ${mine.ok && mine.code}`]);
    expect(await s.deliverCode(SEEDED, c => `код ${c}`)).toEqual({ ok: true, code: DEMO_CODE, via: "log" });
    expect(s.log).toEqual([`${SEEDED}: код ${DEMO_CODE}`]);
    expect((await s.deliverCode(PROVEN, c => c)).ok && s.real).toHaveLength(2);
  });

  it("уведомления — только номерам, чей владелец вводил настоящий код, и списку", async () => {
    const s = setup({ allow: "+7 912 441-20-17" });
    await s.sms.send(MINE, "напоминание");
    await s.sms.send(PROVEN, "напоминание");
    await s.sms.send(SEEDED, "напоминание");
    expect(s.real).toEqual([`${PROVEN}: напоминание`, `${SEEDED}: напоминание`]);
    expect(s.log).toEqual([`${MINE}: напоминание`]);
    expect(s.sms.name).toBe("smsru-demo");
  });

  it("пока на счёте пусто — всё в лог, код 2604; пополнили — через минуту настоящие", async () => {
    let rub = 0;
    const real: string[] = [], log: string[] = [];
    let t = 0;
    const d = demoSms({ real: sink("smsru", real), log: sink("log", log), allow: new Set(), balance: async () => rub, facts, now: () => t });
    expect(await d.deliverCode(MINE, c => c)).toEqual({ ok: true, code: DEMO_CODE, via: "log" });
    await d.sms.send(PROVEN, "чек");
    expect(real).toEqual([]);
    rub = MIN_BALANCE_RUB;
    t += 30_000;
    expect((await d.deliverCode(MINE, c => c)).ok && real).toEqual([]);
    t += 31_000;
    expect(await d.deliverCode(MINE, c => c)).toMatchObject({ via: "smsru" });
  });

  it("остаток спрашиваем не на каждое СМС; ошибка запроса остатка — как пустой счёт", async () => {
    const s = setup();
    await s.deliverCode(MINE, c => c);
    await s.sms.send(PROVEN, "x");
    expect(s.balance).toHaveBeenCalledTimes(1);
    s.tick(300_001);
    await s.sms.send(PROVEN, "x");
    expect(s.balance).toHaveBeenCalledTimes(2);
    const broken = demoSms({ real: sink("smsru", []), log: sink("log", []), allow: new Set(), balance: async () => { throw new Error("сеть"); }, facts });
    expect(await broken.deliverCode(MINE, c => c)).toMatchObject({ code: DEMO_CODE, via: "log" });
  });

  it("шлюз отказал — код 2604 в лог, демо не встаёт, остаток перепроверим", async () => {
    const s = setup({ realOk: false });
    expect(await s.deliverCode(MINE, c => `код ${c}`)).toEqual({ ok: true, code: DEMO_CODE, via: "log" });
    expect(s.log).toEqual([`${MINE}: код ${DEMO_CODE}`]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("+7999***33: шлюз не отправил (201 недостаточно средств)"));
    await s.deliverCode(MINE, c => c);
    expect(s.balance).toHaveBeenCalledTimes(2);
  });
});
