"use server";
// Действия экранов «Заявки», «Сотрудники», «Настройки», смены пароля и ручного
// поступления. Роль проверяется здесь и ещё раз в lib/crm/admin по базе.
import { app } from "@/lib/app";
import { requireStaff } from "@/lib/staff/session-view";
import {
  completeTaxRequest, addChildFromRequest, closeRequest, createStaff, setStaffActive, resetStaffPassword, changeOwnPassword,
  saveSettings, addQuota, deleteQuota, addGroupDay, deleteGroupDay, type SettingsInput,
} from "@/lib/crm/admin";
import { ingestBankMessage } from "@/lib/bank/inbox";
import type { StaffRole } from "@/lib/staff/auth";

type R = { ok: boolean; error: string | null };
const done = (r: { ok: true } | { ok: false; error: string }): R => (r.ok ? { ok: true, error: null } : { ok: false, error: r.error });
const id = (v: unknown) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : 0; };
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const int = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : NaN; };

export async function taxDoneAction(requestId: number): Promise<R> {
  const s = await requireStaff(["admin", "senior"]);
  const { sql, adapters } = app();
  return done(await completeTaxRequest(sql, adapters.clock, { requestId: id(requestId), adminId: s.id }));
}
export async function addChildAction(requestId: number, fullName: string, birthDate: string): Promise<R> {
  const s = await requireStaff(["admin", "senior"]);
  const { sql, adapters } = app();
  return done(await addChildFromRequest(sql, adapters.clock, { requestId: id(requestId), adminId: s.id, fullName: str(fullName, 120), birthDate: str(birthDate, 10) }));
}
export async function closeRequestAction(requestId: number, reason: string): Promise<R> {
  const s = await requireStaff(["admin", "senior"]);
  const { sql, adapters } = app();
  return done(await closeRequest(sql, adapters.clock, { requestId: id(requestId), adminId: s.id, reason: str(reason) }));
}

export async function createStaffAction(input: { email: string; fullName: string; role: StaffRole; resourceId?: number }): Promise<{ ok: boolean; error: string | null; password?: string }> {
  const s = await requireStaff(["senior"]);
  const { sql, adapters } = app();
  const role = (["admin", "senior", "doctor"] as const).find(r => r === input.role) ?? "admin";
  const r = await createStaff(sql, adapters.clock, { adminId: s.id, email: str(input.email, 200), fullName: str(input.fullName, 120), role, resourceId: id(input.resourceId) || null });
  return r.ok ? { ok: true, error: null, password: r.password } : { ok: false, error: r.error };
}
export async function setStaffActiveAction(staffId: number, active: boolean): Promise<R> {
  const s = await requireStaff(["senior"]);
  const { sql, adapters } = app();
  return done(await setStaffActive(sql, adapters.clock, { adminId: s.id, staffId: id(staffId), active: active === true }));
}
export async function resetPasswordAction(staffId: number): Promise<{ ok: boolean; error: string | null; password?: string }> {
  const s = await requireStaff(["senior"]);
  const { sql, adapters } = app();
  const r = await resetStaffPassword(sql, adapters.clock, { adminId: s.id, staffId: id(staffId) });
  return r.ok ? { ok: true, error: null, password: r.password } : { ok: false, error: r.error };
}
export async function changePasswordAction(current: string, next: string): Promise<R> {
  const s = await requireStaff();
  return done(await changeOwnPassword(app().sql, { adminId: s.id, current: str(current, 200), next: str(next, 201) }));
}

export async function saveSettingsAction(input: SettingsInput): Promise<R> {
  const s = await requireStaff(["senior"]);
  const { sql, adapters } = app();
  const payModel = (["both", "online", "reserve"] as const).find(p => p === input.payModel) ?? ("" as SettingsInput["payModel"]);
  return done(await saveSettings(sql, adapters.clock, {
    adminId: s.id, payModel, freeCancelHours: int(input.freeCancelHours), bookingOpenUntil: str(input.bookingOpenUntil, 10),
    horizonDays: int(input.horizonDays), reserveDeadline: str(input.reserveDeadline, 5), leadMinutes: int(input.leadMinutes),
    holdMinutes: int(input.holdMinutes), arriveEarlyMinutes: int(input.arriveEarlyMinutes),
  }));
}
export async function addQuotaAction(doctorId: number, weekday: number, from: string, to: string): Promise<R> {
  const s = await requireStaff(["senior"]);
  const { sql, adapters } = app();
  return done(await addQuota(sql, adapters.clock, { adminId: s.id, doctorId: id(doctorId), weekday: int(weekday), from: str(from, 5), to: str(to, 5) }));
}
export async function deleteQuotaAction(quotaId: number): Promise<R> {
  const s = await requireStaff(["senior"]);
  const { sql, adapters } = app();
  return done(await deleteQuota(sql, adapters.clock, { adminId: s.id, id: id(quotaId) }));
}
export async function addGroupDayAction(doctorId: number, day: string, minPatients: number, decideAt: string): Promise<R> {
  const s = await requireStaff(["senior"]);
  const { sql, adapters } = app();
  return done(await addGroupDay(sql, adapters.clock, { adminId: s.id, doctorId: id(doctorId), day: str(day, 10), minPatients: int(minPatients), decideAt: str(decideAt, 16) }));
}
export async function deleteGroupDayAction(groupId: number): Promise<R> {
  const s = await requireStaff(["senior"]);
  const { sql, adapters } = app();
  return done(await deleteGroupDay(sql, adapters.clock, { adminId: s.id, id: id(groupId) }));
}

export async function addIncomingAction(text: string): Promise<R> {
  const s = await requireStaff(["admin", "senior"]);
  const { sql, adapters } = app();
  const r = await ingestBankMessage(sql, adapters.clock, { text: str(text, 1000), source: "manual", adminId: s.id });
  return r.stored ? { ok: true, error: null } : { ok: false, error: r.reason === "нет суммы" ? "Не нашли сумму — напишите её, например «400р»" : `Не добавлено: ${r.reason}` };
}
