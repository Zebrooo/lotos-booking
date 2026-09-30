// Администрирование CRM, которого нет в макете: заявки из кабинета, сотрудники,
// настройки записи, квота сайта и групповые дни. Права проверяются в базе
// по роли сотрудника; каждое изменение — строка аудита.
import { randomInt } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import type { Sql, Db } from "@/lib/db/client";
import type { Clock } from "@/ports/clock";
import { type IsoDay, localDay, localTime, hhmm, CLINIC_TZ_OFFSET_MIN } from "@/domain/time";
import { dateNum, hhmmOf, shortName } from "@/lib/format";
import { parseDob } from "@/lib/forms/booking-v2";
import { queuePlainSms } from "@/lib/usecases/contact";
import type { StaffRole } from "@/lib/staff/auth";

type Result = { ok: true } | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

async function audit(tx: Db, adminId: number, action: string, details: Record<string, unknown> = {}) {
  await tx`insert into audit (admin_id, action, details) values (${adminId}, ${action}, ${tx.json(details as never)})`;
}
async function roleOf(tx: Db, adminId: number): Promise<StaffRole | null> {
  const [a] = await tx<{ role: StaffRole }[]>`select role from admins where id = ${adminId} and active`;
  return a?.role ?? null;
}
const fmtPhone = (e164: string) => {
  const d = e164.replace(/\D/g, "");
  return d.length === 11 ? `+7 ${d.slice(1, 4)} ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9, 11)}` : e164;
};
const toMin = (v: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]), mm = Number(m[2]);
  return h < 24 && mm < 60 ? h * 60 + mm : null;
};

// ── Заявки из кабинета ─────────────────────────────────────────────────────

export type CabinetRequestRow = {
  id: number; kind: "tax" | "child"; phone: string; owner: string; year: string; children: string[];
  createdAt: Date; handledAt: Date | null; handledBy: string | null; result: string | null;
};

export async function listCabinetRequests(sql: Db, clock: Clock): Promise<CabinetRequestRow[]> {
  const today = localDay(clock.now());
  const adult = `${Number(today.slice(0, 4)) - 18}${today.slice(4)}`;
  const rows = await sql<{ id: number; kind: "tax" | "child"; phone: string; payload: { year?: number }; createdAt: Date; handledAt: Date | null; handledBy: string | null; result: string | null; owner: string | null; children: string[] | null }[]>`
    select r.id, r.kind, r.phone, r.payload, r.created_at, r.handled_at, a.full_name as handled_by, r.result,
      (select full_name from patients p where p.phone = r.phone and p.birth_date <= ${adult} order by birth_date limit 1) as owner,
      (select array_agg(full_name order by birth_date) from patients p where p.phone = r.phone and p.birth_date > ${adult}) as children
    from cabinet_requests r left join admins a on a.id = r.handled_by
    order by (r.handled_at is null) desc, coalesce(r.handled_at, r.created_at) desc
    limit 100`;
  return rows.map(r => ({ id: r.id, kind: r.kind, phone: fmtPhone(r.phone), owner: r.owner ?? "—", year: String(r.payload.year ?? today.slice(0, 4)),
    children: r.children ?? [], createdAt: r.createdAt, handledAt: r.handledAt, handledBy: r.handledBy, result: r.result }));
}

type Req = { id: number; kind: "tax" | "child"; phone: string; payload: { year?: number }; handledAt: Date | null };
async function lockRequest(tx: Db, id: number, kind?: "tax" | "child"): Promise<{ ok: false; error: string } | { ok: true; r: Req }> {
  const [r] = await tx<Req[]>`select id, kind, phone, payload, handled_at from cabinet_requests where id = ${id} for update`;
  if (!r || (kind && r.kind !== kind)) return { ok: false, error: "Заявка не найдена" };
  if (r.handledAt) return { ok: false, error: "Заявка уже разобрана" };
  return { ok: true, r };
}

export async function completeTaxRequest(sql: Sql, clock: Clock, input: { requestId: number; adminId: number }): Promise<Result> {
  return sql.begin(async tx => {
    const role = await roleOf(tx, input.adminId);
    if (!role || role === "doctor") return fail("Нет доступа");
    const l = await lockRequest(tx, input.requestId, "tax");
    if (!l.ok) return fail(l.error);
    const year = l.r.payload.year ?? Number(localDay(clock.now()).slice(0, 4));
    await tx`update cabinet_requests set handled_at = ${clock.now()}, handled_by = ${input.adminId}, result = 'Справка готова' where id = ${l.r.id}`;
    await queuePlainSms(tx, l.r.phone, `Лотос: справка для налогового вычета за ${year} год готова. Заберите её в регистратуре, возьмите паспорт.`);
    await audit(tx, input.adminId, "request_tax_done", { requestId: l.r.id });
    return { ok: true as const };
  });
}

export async function addChildFromRequest(sql: Sql, clock: Clock, input: { requestId: number; adminId: number; fullName: string; birthDate: string }): Promise<Result> {
  const fio = input.fullName.replace(/\s+/g, " ").trim();
  if (!/^[А-ЯЁа-яё-]+( [А-ЯЁа-яё-]+){2,3}$/.test(fio)) return fail("Нужны фамилия, имя и отчество");
  const dob = parseDob(input.birthDate.trim(), localDay(clock.now()));
  if (!dob.ok) return fail(dob.err);
  if (dob.age >= 18) return fail("Ребёнку должно быть меньше 18 лет");
  return sql.begin(async tx => {
    const role = await roleOf(tx, input.adminId);
    if (!role || role === "doctor") return fail("Нет доступа");
    const l = await lockRequest(tx, input.requestId, "child");
    if (!l.ok) return fail(l.error);
    await tx`insert into patients (full_name, birth_date, phone, email) values (${fio}, ${dob.iso}, ${l.r.phone}, '')
      on conflict (phone, birth_date) do update set full_name = excluded.full_name`;
    const result = `Добавлен: ${fio}, ${input.birthDate.trim()}`;
    await tx`update cabinet_requests set handled_at = ${clock.now()}, handled_by = ${input.adminId}, result = ${result} where id = ${l.r.id}`;
    await queuePlainSms(tx, l.r.phone, `Лотос: в ваш личный кабинет добавлен ребёнок — ${fio.split(" ")[1]}. Записать его можно на сайте.`);
    await audit(tx, input.adminId, "request_child_added", { requestId: l.r.id });
    return { ok: true as const };
  });
}

export async function closeRequest(sql: Sql, clock: Clock, input: { requestId: number; adminId: number; reason: string }): Promise<Result> {
  const reason = input.reason.trim().slice(0, 200);
  if (!reason) return fail("Напишите причину");
  return sql.begin(async tx => {
    const role = await roleOf(tx, input.adminId);
    if (!role || role === "doctor") return fail("Нет доступа");
    const l = await lockRequest(tx, input.requestId);
    if (!l.ok) return fail(l.error);
    await tx`update cabinet_requests set handled_at = ${clock.now()}, handled_by = ${input.adminId}, result = ${`Закрыта: ${reason}`} where id = ${l.r.id}`;
    await audit(tx, input.adminId, "request_closed", { requestId: l.r.id, reason });
    return { ok: true as const };
  });
}

// ── Сотрудники ─────────────────────────────────────────────────────────────

export type StaffRow = { id: number; email: string; fullName: string; role: StaffRole; active: boolean; doctorId: number | null; doctor: string | null; lastLogin: Date | null };

export async function listStaff(sql: Db): Promise<StaffRow[]> {
  const rows = await sql<{ id: number; email: string; fullName: string | null; role: StaffRole; active: boolean; resourceId: number | null; title: string | null; lastLogin: Date | null }[]>`
    select a.id, a.email, a.full_name, a.role, a.active, a.resource_id, r.title,
      (select max(created_at) from staff_sessions s where s.admin_id = a.id) as last_login
    from admins a left join resources r on r.id = a.resource_id
    order by a.active desc, case a.role when 'senior' then 0 when 'admin' then 1 else 2 end, a.full_name`;
  return rows.map(r => ({ id: r.id, email: r.email, fullName: r.fullName ?? r.email, role: r.role, active: r.active, doctorId: r.resourceId, doctor: r.title ? shortName(r.title) : null, lastLogin: r.lastLogin }));
}

/** Временный пароль: три группы по четыре знака без похожих букв и цифр. */
function tempPassword(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const group = () => Array.from({ length: 4 }, () => abc[randomInt(abc.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

export async function createStaff(sql: Sql, clock: Clock, input: { adminId: number; email: string; fullName: string; role: StaffRole; resourceId?: number | null }): Promise<{ ok: true; password: string } | { ok: false; error: string }> {
  void clock;
  if ((await roleOf(sql, input.adminId)) !== "senior") return fail("Сотрудников заводит старший смены");
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Почта в формате name@example.ru");
  if (!fullName) return fail("Напишите имя сотрудника");
  if (!["admin", "senior", "doctor"].includes(input.role)) return fail("Выберите роль");
  let resourceId: number | null = null;
  if (input.role === "doctor") {
    const [r] = input.resourceId ? await sql<{ id: number }[]>`select id from resources where id = ${input.resourceId} and kind = 'doctor'` : [];
    if (!r) return fail("Для врача выберите его колонку в расписании");
    resourceId = r.id;
  }
  const password = tempPassword();
  const [dup] = await sql<{ id: number }[]>`select id from admins where email = ${email}`;
  if (dup) return fail("Такая почта уже есть");
  const [row] = await sql<{ id: number }[]>`insert into admins (email, password_hash, role, full_name, resource_id)
    values (${email}, ${await hash(password)}, ${input.role}, ${fullName}, ${resourceId}) returning id`;
  await audit(sql, input.adminId, "staff_create", { staffId: row!.id, role: input.role });
  return { ok: true, password };
}

export async function setStaffActive(sql: Sql, clock: Clock, input: { adminId: number; staffId: number; active: boolean }): Promise<Result> {
  void clock;
  if ((await roleOf(sql, input.adminId)) !== "senior") return fail("Сотрудников отключает старший смены");
  if (input.staffId === input.adminId && !input.active) return fail("Себя отключить нельзя");
  return sql.begin(async tx => {
    const rows = await tx`update admins set active = ${input.active} where id = ${input.staffId} returning id`;
    if (!rows.length) return fail("Сотрудник не найден");
    if (!input.active) await tx`delete from staff_sessions where admin_id = ${input.staffId}`;
    await audit(tx, input.adminId, input.active ? "staff_enable" : "staff_disable", { staffId: input.staffId });
    return { ok: true as const };
  });
}

export async function resetStaffPassword(sql: Sql, clock: Clock, input: { adminId: number; staffId: number }): Promise<{ ok: true; password: string } | { ok: false; error: string }> {
  void clock;
  if ((await roleOf(sql, input.adminId)) !== "senior") return fail("Пароль сбрасывает старший смены");
  const password = tempPassword();
  const hashed = await hash(password);
  return sql.begin(async tx => {
    const rows = await tx`update admins set password_hash = ${hashed}, failed_logins = 0, locked_until = null where id = ${input.staffId} returning id`;
    if (!rows.length) return fail("Сотрудник не найден");
    await tx`delete from staff_sessions where admin_id = ${input.staffId}`;
    await audit(tx, input.adminId, "staff_password_reset", { staffId: input.staffId });
    return { ok: true as const, password };
  });
}

export async function changeOwnPassword(sql: Sql, input: { adminId: number; current: string; next: string }): Promise<Result> {
  const [a] = await sql<{ passwordHash: string }[]>`select password_hash from admins where id = ${input.adminId} and active`;
  if (!a || !(await verify(a.passwordHash, input.current).catch(() => false))) return fail("Текущий пароль неверный");
  if (input.next.length < 10) return fail("Новый пароль — не короче 10 знаков");
  if (input.next.length > 200) return fail("Слишком длинный пароль");
  await sql`update admins set password_hash = ${await hash(input.next)} where id = ${input.adminId}`;
  await audit(sql, input.adminId, "own_password_change");
  return { ok: true };
}

// ── Настройки записи ───────────────────────────────────────────────────────

export type SettingsInput = {
  payModel: "both" | "online" | "reserve"; freeCancelHours: number; bookingOpenUntil: string; horizonDays: number;
  reserveDeadline: string; leadMinutes: number; holdMinutes: number; arriveEarlyMinutes: number;
};
const intIn = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;

export async function saveSettings(sql: Sql, clock: Clock, input: SettingsInput & { adminId: number }): Promise<Result> {
  if ((await roleOf(sql, input.adminId)) !== "senior") return fail("Настройки меняет старший смены");
  if (!["both", "online", "reserve"].includes(input.payModel)) return fail("Выберите способ оплаты");
  if (!intIn(input.freeCancelHours, 0, 168)) return fail("Порог бесплатной отмены — от 0 до 168 часов");
  const until = input.bookingOpenUntil.trim();
  if (until && (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(Date.parse(until)))) return fail("Дата «запись открыта до» — ГГГГ-ММ-ДД");
  if (until && until < localDay(clock.now())) return fail("Дата «запись открыта до» уже прошла");
  if (!intIn(input.horizonDays, 1, 365)) return fail("Горизонт записи — от 1 до 365 дней");
  const deadline = toMin(input.reserveDeadline);
  if (deadline == null) return fail("Срок брони — время в формате ЧЧ:ММ");
  if (!intIn(input.leadMinutes, 0, 1440)) return fail("Запись не ближе чем — от 0 до 1440 минут");
  if (!intIn(input.holdMinutes, 5, 60)) return fail("Удержание на оплату — от 5 до 60 минут");
  if (!intIn(input.arriveEarlyMinutes, 0, 60)) return fail("Приходить заранее — от 0 до 60 минут");
  await sql`update settings set pay_model = ${input.payModel}, free_cancel_hours = ${input.freeCancelHours}, booking_open_until = ${until || null},
    horizon_days = ${input.horizonDays}, reserve_deadline_min = ${deadline}, lead_minutes = ${input.leadMinutes},
    hold_minutes = ${input.holdMinutes}, arrive_early_minutes = ${input.arriveEarlyMinutes} where id = 1`;
  await audit(sql, input.adminId, "settings", { ...input, adminId: undefined });
  return { ok: true };
}

// ── Квота сайта ────────────────────────────────────────────────────────────

const WD = ["", "пн", "вт", "ср", "чт", "пт", "сб", "вс"];
export type QuotaRow = { id: number; doctorId: number; doctor: string; weekday: number; weekdayLabel: string; from: string; to: string };

export async function listQuota(sql: Db): Promise<QuotaRow[]> {
  const rows = await sql<{ id: number; resourceId: number; title: string; weekday: number; fromMin: number; toMin: number }[]>`
    select q.id, q.resource_id, r.title, q.weekday, q.from_min, q.to_min from site_quota q join resources r on r.id = q.resource_id
    order by r.id, q.weekday, q.from_min`;
  return rows.map(r => ({ id: r.id, doctorId: r.resourceId, doctor: shortName(r.title), weekday: r.weekday, weekdayLabel: WD[r.weekday]!, from: hhmm(r.fromMin), to: hhmm(r.toMin) }));
}

export async function addQuota(sql: Sql, clock: Clock, input: { adminId: number; doctorId: number; weekday: number; from: string; to: string }): Promise<Result> {
  void clock;
  if ((await roleOf(sql, input.adminId)) !== "senior") return fail("Квоту меняет старший смены");
  if (!intIn(input.weekday, 1, 7)) return fail("Выберите день недели");
  const from = toMin(input.from), to = toMin(input.to);
  if (from == null || to == null) return fail("Время в формате ЧЧ:ММ");
  if (to <= from) return fail("Конец квоты позже начала");
  const [d] = await sql<{ id: number }[]>`select id from resources where id = ${input.doctorId} and kind = 'doctor'`;
  if (!d) return fail("Выберите врача");
  await sql`insert into site_quota (resource_id, weekday, from_min, to_min) values (${d.id}, ${input.weekday}, ${from}, ${to})`;
  await audit(sql, input.adminId, "quota_add", { doctorId: d.id, weekday: input.weekday, from, to });
  return { ok: true };
}

export async function deleteQuota(sql: Sql, clock: Clock, input: { adminId: number; id: number }): Promise<Result> {
  void clock;
  if ((await roleOf(sql, input.adminId)) !== "senior") return fail("Квоту меняет старший смены");
  await sql`delete from site_quota where id = ${input.id}`;
  await audit(sql, input.adminId, "quota_delete", { id: input.id });
  return { ok: true };
}

// ── Групповые дни ──────────────────────────────────────────────────────────

export type GroupDayRow = { id: number; doctorId: number; doctor: string; day: IsoDay; dayLabel: string; minPatients: number; have: number; decide: string };

export async function listGroupDays(sql: Db, clock: Clock): Promise<GroupDayRow[]> {
  const today = localDay(clock.now());
  const rows = await sql<{ id: number; resourceId: number; title: string; day: string; minPatients: number; decideAt: Date; have: number }[]>`
    select g.id, g.resource_id, r.title, to_char(g.day, 'YYYY-MM-DD') as day, g.min_patients, g.decide_at,
      (select count(*)::int from bookings b where b.resource_id = g.resource_id and b.status in ('pending', 'claimed', 'confirmed', 'arrived')
        and b.starts_at >= (g.day::timestamp at time zone 'UTC') - make_interval(mins => ${CLINIC_TZ_OFFSET_MIN})
        and b.starts_at < (g.day::timestamp at time zone 'UTC') + interval '1 day' - make_interval(mins => ${CLINIC_TZ_OFFSET_MIN})) as have
    from group_days g join resources r on r.id = g.resource_id where g.day >= ${today} order by g.day, r.id`;
  return rows.map(r => ({ id: r.id, doctorId: r.resourceId, doctor: shortName(r.title), day: r.day, dayLabel: dateNum(r.day), minPatients: r.minPatients, have: r.have,
    decide: `${dateNum(localDay(r.decideAt))}, ${hhmmOf(r.decideAt)}` }));
}

export async function addGroupDay(sql: Sql, clock: Clock, input: { adminId: number; doctorId: number; day: string; minPatients: number; decideAt: string }): Promise<Result> {
  if ((await roleOf(sql, input.adminId)) !== "senior") return fail("Групповые дни меняет старший смены");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day) || input.day < localDay(clock.now())) return fail("Выберите день не раньше сегодняшнего");
  if (!intIn(input.minPatients, 2, 50)) return fail("Минимум пациентов — от 2");
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(input.decideAt);
  const decideMin = m ? toMin(m[2]!) : null;
  if (!m || decideMin == null) return fail("Когда решить — дата и время");
  const decideAt = localTime(m[1]!, decideMin);
  if (decideAt >= localTime(input.day, 0)) return fail("Решение — раньше самого дня");
  const [d] = await sql<{ id: number }[]>`select id from resources where id = ${input.doctorId} and kind = 'doctor'`;
  if (!d) return fail("Выберите врача");
  const rows = await sql`insert into group_days (resource_id, day, min_patients, decide_at) values (${d.id}, ${input.day}, ${input.minPatients}, ${decideAt})
    on conflict (resource_id, day) do nothing returning id`;
  if (!rows.length) return fail("На этот день группа уже есть");
  await audit(sql, input.adminId, "group_add", { doctorId: d.id, day: input.day });
  return { ok: true };
}

export async function deleteGroupDay(sql: Sql, clock: Clock, input: { adminId: number; id: number }): Promise<Result> {
  void clock;
  if ((await roleOf(sql, input.adminId)) !== "senior") return fail("Групповые дни меняет старший смены");
  await sql`delete from group_days where id = ${input.id}`;
  await audit(sql, input.adminId, "group_delete", { id: input.id });
  return { ok: true };
}

