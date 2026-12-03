import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { verify } from "@node-rs/argon2";
import { testDb, truncateAll } from "./helpers";
import type { Sql } from "@/lib/db/client";
import type { SmsSender } from "@/ports/sms";
import { seedDemoV2 } from "../../scripts/seed-demo-v2.ts";
import { requestFromCabinet } from "@/lib/cabinet/actions";
import { cabinetData } from "@/lib/cabinet/data";
import { staffLogin } from "@/lib/staff/auth";
import { sendQueuedNotifications } from "@/lib/jobs/sweeps";
import { loadSettings } from "@/lib/usecases/settings";
import {
  listCabinetRequests, completeTaxRequest, addChildFromRequest, closeRequest,
  listStaff, createStaff, setStaffActive, resetStaffPassword, changeOwnPassword,
  saveSettings, listQuota, addQuota, deleteQuota, listGroupDays, addGroupDay, deleteGroupDay,
} from "@/lib/crm/admin";

let sql: Sql;
beforeAll(() => { sql = testDb(); });
afterAll(async () => { await sql.end(); });
beforeEach(async () => { await truncateAll(sql); });

const now = new Date("2026-09-24T09:32:00Z");
const clock = { now: () => now };
const PHONE = "+79001234567";
async function seeded() {
  await seedDemoV2(sql, now, { staffPassword: "x" });
  const ids = Object.fromEntries((await sql<{ id: number; role: string }[]>`select id, role from admins`).map(a => [a.role, a.id])) as Record<"admin" | "senior" | "doctor", number>;
  return ids;
}
function capture(): SmsSender & { sent: { phone: string; text: string }[] } {
  const sent: { phone: string; text: string }[] = [];
  return { name: "capture", sent, send: async (phone, text) => { sent.push({ phone, text }); return { ok: true, messageId: "1" }; } };
}
const mail = { siteUrl: "https://zapis.example.ru", clinic: { name: "Лотос", address: "Еманжелинск", phone: "+7 900 023-05-50" } };

describe("заявки из кабинета", () => {
  it("справка для вычета: в списке с именем владельца; «готова» — СМС и отметка в кабинете", async () => {
    const s = await seeded();
    await requestFromCabinet(sql, clock, PHONE, "tax");
    const [r] = await listCabinetRequests(sql, clock);
    expect(r).toMatchObject({ kind: "tax", phone: "+7 900 123-45-67", owner: "Смирнова Елена Андреевна", year: "2026", handledAt: null });
    expect(await completeTaxRequest(sql, clock, { requestId: r!.id, adminId: s.admin })).toEqual({ ok: true });
    const sms = capture();
    await sendQueuedNotifications(sql, { notifier: { name: "x", sendEmail: async () => ({ ok: true, messageId: "" }) }, sms }, mail, clock);
    expect(sms.sent).toEqual([{ phone: PHONE, text: "Лотос: справка для налогового вычета за 2026 год готова. Заберите её в регистратуре, возьмите паспорт." }]);
    expect((await cabinetData(sql, clock, PHONE))!).toMatchObject({ taxRequested: true, taxReady: true });
    expect(await completeTaxRequest(sql, clock, { requestId: r!.id, adminId: s.admin })).toEqual({ ok: false, error: "Заявка уже разобрана" });
  });

  it("добавить ребёнка: проверка ФИО и возраста, ребёнок появляется в кабинете", async () => {
    const s = await seeded();
    await requestFromCabinet(sql, clock, PHONE, "child");
    const [r] = await listCabinetRequests(sql, clock);
    expect(await addChildFromRequest(sql, clock, { requestId: r!.id, adminId: s.admin, fullName: "Смирнов", birthDate: "01.02.2020" })).toEqual({ ok: false, error: "Нужны фамилия, имя и отчество" });
    expect(await addChildFromRequest(sql, clock, { requestId: r!.id, adminId: s.admin, fullName: "Смирнов Пётр Игоревич", birthDate: "01.02.2000" })).toEqual({ ok: false, error: "Ребёнку должно быть меньше 18 лет" });
    expect(await addChildFromRequest(sql, clock, { requestId: r!.id, adminId: s.admin, fullName: "Смирнов Пётр Игоревич", birthDate: "01.02.2020" })).toEqual({ ok: true });
    const d = (await cabinetData(sql, clock, PHONE))!;
    expect(d.people.map(p => p.full)).toContain("Смирнов Пётр Игоревич");
    const [after] = await listCabinetRequests(sql, clock);
    expect(after).toMatchObject({ result: "Добавлен: Смирнов Пётр Игоревич, 01.02.2020" });
  });

  it("закрыть без действия — с причиной", async () => {
    const s = await seeded();
    await requestFromCabinet(sql, clock, PHONE, "child");
    const [r] = await listCabinetRequests(sql, clock);
    expect(await closeRequest(sql, clock, { requestId: r!.id, adminId: s.admin, reason: "" })).toEqual({ ok: false, error: "Напишите причину" });
    expect(await closeRequest(sql, clock, { requestId: r!.id, adminId: s.admin, reason: "не принесли свидетельство" })).toEqual({ ok: true });
    expect((await listCabinetRequests(sql, clock))[0]).toMatchObject({ result: "Закрыта: не принесли свидетельство" });
  });
});

describe("сотрудники", () => {
  it("старший смены заводит сотрудника; пароль выдаётся один раз и работает", async () => {
    const s = await seeded();
    expect(await createStaff(sql, clock, { adminId: s.admin, email: "new@lotos.ru", fullName: "Новикова А. Б.", role: "admin" })).toEqual({ ok: false, error: "Сотрудников заводит старший смены" });
    const r = await createStaff(sql, clock, { adminId: s.senior, email: " New@Lotos.ru ", fullName: "Новикова А. Б.", role: "admin" });
    if (!r.ok) throw new Error(r.error);
    expect(r.password).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect((await staffLogin(sql, clock, { email: "new@lotos.ru", password: r.password })).ok).toBe(true);
    expect(await createStaff(sql, clock, { adminId: s.senior, email: "new@lotos.ru", fullName: "Дубль", role: "admin" })).toEqual({ ok: false, error: "Такая почта уже есть" });
    expect(await createStaff(sql, clock, { adminId: s.senior, email: "doc@lotos.ru", fullName: "Врач", role: "doctor" })).toEqual({ ok: false, error: "Для врача выберите его колонку в расписании" });
    const list = await listStaff(sql);
    expect(list.find(x => x.email === "new@lotos.ru")).toMatchObject({ fullName: "Новикова А. Б.", role: "admin", active: true });
    expect(list.find(x => x.email === "grishin@lotos.demo")).toMatchObject({ role: "doctor", doctor: "Гришин П. И." });
  });

  it("отключение закрывает сессии; себя отключить нельзя; сброс пароля даёт новый", async () => {
    const s = await seeded();
    const login = await staffLogin(sql, clock, { email: "admin@lotos.demo", password: "x" });
    if (!login.ok) throw new Error("вход");
    expect(await setStaffActive(sql, clock, { adminId: s.senior, staffId: s.senior, active: false })).toEqual({ ok: false, error: "Себя отключить нельзя" });
    expect(await setStaffActive(sql, clock, { adminId: s.senior, staffId: s.admin, active: false })).toEqual({ ok: true });
    expect(await sql`select 1 from staff_sessions where admin_id = ${s.admin}`).toHaveLength(0);
    expect((await staffLogin(sql, clock, { email: "admin@lotos.demo", password: "x" })).ok).toBe(false);
    await setStaffActive(sql, clock, { adminId: s.senior, staffId: s.admin, active: true });
    const r = await resetStaffPassword(sql, clock, { adminId: s.senior, staffId: s.admin });
    if (!r.ok) throw new Error(r.error);
    expect((await staffLogin(sql, clock, { email: "admin@lotos.demo", password: "x" })).ok).toBe(false);
    expect((await staffLogin(sql, clock, { email: "admin@lotos.demo", password: r.password })).ok).toBe(true);
  });

  it("свой пароль: старый верный, новый не короче 10 знаков", async () => {
    const s = await seeded();
    expect(await changeOwnPassword(sql, { adminId: s.admin, current: "нет", next: "новый-пароль-1" })).toEqual({ ok: false, error: "Текущий пароль неверный" });
    expect(await changeOwnPassword(sql, { adminId: s.admin, current: "x", next: "короткий" })).toEqual({ ok: false, error: "Новый пароль — не короче 10 знаков" });
    expect(await changeOwnPassword(sql, { adminId: s.admin, current: "x", next: "новый-пароль-1" })).toEqual({ ok: true });
    const [a] = await sql<{ passwordHash: string }[]>`select password_hash from admins where id = ${s.admin}`;
    expect(await verify(a!.passwordHash, "новый-пароль-1")).toBe(true);
  });
});

describe("настройки", () => {
  it("правит только старший смены; значения проверяются", async () => {
    const s = await seeded();
    const good = { payModel: "online" as const, freeCancelHours: 24, bookingOpenUntil: "2026-12-31", horizonDays: 60, reserveDeadline: "17:00", leadMinutes: 60, holdMinutes: 15, arriveEarlyMinutes: 10 };
    expect(await saveSettings(sql, clock, { adminId: s.admin, ...good })).toEqual({ ok: false, error: "Настройки меняет старший смены" });
    expect(await saveSettings(sql, clock, { adminId: s.senior, ...good, reserveDeadline: "25:00" })).toEqual({ ok: false, error: "Срок брони — время в формате ЧЧ:ММ" });
    expect(await saveSettings(sql, clock, { adminId: s.senior, ...good, holdMinutes: 2 })).toEqual({ ok: false, error: "Удержание на оплату — от 5 до 60 минут" });
    expect(await saveSettings(sql, clock, { adminId: s.senior, ...good })).toEqual({ ok: true });
    expect(await loadSettings(sql)).toMatchObject({ payModel: "online", freeCancelHours: 24, bookingOpenUntil: "2026-12-31", horizonDays: 60, reserveDeadlineMin: 1020, holdMinutes: 15 });
  });

  it("квота сайта и групповые дни", async () => {
    const s = await seeded();
    const [gr] = await sql<{ id: number }[]>`select id from resources where title like 'Гришин%'`;
    const before = (await listQuota(sql)).length;
    expect(await addQuota(sql, clock, { adminId: s.senior, doctorId: gr!.id, weekday: 2, from: "12:00", to: "11:00" })).toEqual({ ok: false, error: "Конец квоты позже начала" });
    expect(await addQuota(sql, clock, { adminId: s.senior, doctorId: gr!.id, weekday: 2, from: "12:00", to: "13:00" })).toEqual({ ok: true });
    const q = (await listQuota(sql)).find(x => x.doctorId === gr!.id && x.weekday === 2)!;
    expect(q).toMatchObject({ doctor: "Гришин П. И.", from: "12:00", to: "13:00" });
    await deleteQuota(sql, clock, { adminId: s.senior, id: q.id });
    expect((await listQuota(sql)).length).toBe(before);

    expect(await addGroupDay(sql, clock, { adminId: s.senior, doctorId: gr!.id, day: "2026-10-10", minPatients: 1, decideAt: "2026-10-09T12:00" })).toEqual({ ok: false, error: "Минимум пациентов — от 2" });
    expect(await addGroupDay(sql, clock, { adminId: s.senior, doctorId: gr!.id, day: "2026-10-10", minPatients: 4, decideAt: "2026-10-11T12:00" })).toEqual({ ok: false, error: "Решение — раньше самого дня" });
    expect(await addGroupDay(sql, clock, { adminId: s.senior, doctorId: gr!.id, day: "2026-10-10", minPatients: 4, decideAt: "2026-10-09T12:00" })).toEqual({ ok: true });
    const g = (await listGroupDays(sql, clock)).find(x => x.day === "2026-10-10")!;
    expect(g).toMatchObject({ doctor: "Гришин П. И.", minPatients: 4, have: 0, decide: "9 октября, 12:00" });
    await deleteGroupDay(sql, clock, { adminId: s.senior, id: g.id });
    expect((await listGroupDays(sql, clock)).some(x => x.day === "2026-10-10")).toBe(false);
  });
});
