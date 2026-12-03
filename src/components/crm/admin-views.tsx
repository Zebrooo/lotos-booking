"use client";
// Экраны CRM, которых нет в макете: заявки из кабинета, сотрудники, настройки,
// смена пароля. Собраны из тех же элементов, что и экраны макета: таблицы,
// поля, кнопки и общий диалог.
import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  taxDoneAction, addChildAction, closeRequestAction, createStaffAction, setStaffActiveAction, resetPasswordAction,
  changePasswordAction, saveSettingsAction, addQuotaAction, deleteQuotaAction, addGroupDayAction, deleteGroupDayAction,
} from "@/app/crm/admin-actions";
import { Toast } from "@/components/common/toast";

const kicker: React.CSSProperties = { fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-neutral-700)" };
const card: React.CSSProperties = { border: "1px solid var(--color-divider)", borderRadius: 24, padding: 20, display: "flex", flexDirection: "column", gap: 14 };
const muted: React.CSSProperties = { fontSize: 12, color: "var(--color-neutral-700)" };
const small: React.CSSProperties = { padding: "8px 14px", fontSize: 13 };
const row: React.CSSProperties = { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" };

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  const clear = useCallback(() => setToast(null), []);
  const run = (fn: () => Promise<{ ok: boolean; error: string | null }>, okText?: string, after?: () => void) => start(async () => {
    const r = await fn();
    if (!r.ok) { setToast(r.error); return; }
    if (okText) setToast(okText);
    after?.();
    router.refresh();
  });
  return { pending, toast, setToast, run, ui: <Toast message={toast} onDone={clear} /> };
}

function Field(props: { label: string; children: React.ReactNode; width?: number }) {
  return <div className="field" style={{ width: props.width, minWidth: 0 }}><label>{props.label}</label>{props.children}</div>;
}

// ── Заявки ────────────────────────────────────────────────────────────────

export type RequestVM = { id: number; kind: "tax" | "child"; kindLabel: string; phone: string; owner: string; year: string; children: string[]; created: string; handled: string | null; result: string | null };

export function RequestsView({ rows }: { rows: RequestVM[] }) {
  const r = useRun();
  const [child, setChild] = useState<{ id: number; fio: string; dob: string } | null>(null);
  const [close, setClose] = useState<{ id: number; reason: string } | null>(null);
  const open = rows.filter(x => !x.handled), done = rows.filter(x => x.handled);
  return (
    <>
      <div style={{ background: "var(--color-surface)", padding: "14px 16px", fontSize: 13, textWrap: "pretty", maxWidth: 900, borderRadius: 24 }}>
        Заявки пациенты оставляют в личном кабинете. Справку для вычета готовит бухгалтерия — отметьте здесь, когда она готова, пациенту уйдёт СМС. Ребёнка добавляйте по свидетельству о рождении, когда родитель его принесёт.
      </div>
      <span style={kicker}>Ждут разбора · {open.length}</span>
      {open.length === 0 && <span style={muted}>Новых заявок нет.</span>}
      {open.map(x => (
        <div key={x.id} style={{ ...card, gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
            <span style={{ fontWeight: 800, fontSize: 16 }}>{x.kindLabel}{x.kind === "tax" ? ` за ${x.year} год` : ""}</span>
            <span style={muted}>№ {x.id} · {x.created}</span>
          </div>
          <span style={{ fontSize: 14 }}>{x.owner} · {x.phone}</span>
          {x.kind === "child" && <span style={muted}>В кабинете уже: {x.children.length ? x.children.join(", ") : "детей нет"}</span>}
          {child?.id === x.id ? (
            <div style={row}>
              <Field label="ФИО ребёнка" width={300}><input className="input" value={child.fio} onChange={e => setChild({ ...child, fio: e.target.value })} placeholder="Смирнов Пётр Игоревич" /></Field>
              <Field label="Дата рождения" width={150}><input className="input" value={child.dob} onChange={e => setChild({ ...child, dob: e.target.value })} placeholder="дд.мм.гггг" inputMode="numeric" /></Field>
              <button className="btn btn-primary" disabled={r.pending} style={small} onClick={() => r.run(() => addChildAction(x.id, child.fio, child.dob), "Ребёнок добавлен, родителю уйдёт СМС", () => setChild(null))}>Добавить в кабинет</button>
              <button className="btn btn-secondary" style={small} onClick={() => setChild(null)}>Отмена</button>
            </div>
          ) : close?.id === x.id ? (
            <div style={row}>
              <Field label="Почему закрываем" width={360}><input className="input" value={close.reason} onChange={e => setClose({ ...close, reason: e.target.value })} placeholder="Например: не принесли свидетельство" /></Field>
              <button className="btn btn-primary" disabled={r.pending} style={small} onClick={() => r.run(() => closeRequestAction(x.id, close.reason), "Заявка закрыта", () => setClose(null))}>Закрыть заявку</button>
              <button className="btn btn-secondary" style={small} onClick={() => setClose(null)}>Отмена</button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {x.kind === "tax"
                ? <button className="btn btn-primary" disabled={r.pending} style={small} onClick={() => r.run(() => taxDoneAction(x.id), "Отмечено, пациенту уйдёт СМС")}>Справка готова</button>
                : <button className="btn btn-primary" style={small} onClick={() => setChild({ id: x.id, fio: "", dob: "" })}>Добавить ребёнка</button>}
              <button className="btn btn-secondary" style={small} onClick={() => setClose({ id: x.id, reason: "" })}>Закрыть без действия</button>
            </div>
          )}
        </div>
      ))}
      {done.length > 0 && <>
        <span style={{ ...kicker, marginTop: 8 }}>Разобраны</span>
        <div style={{ overflowX: "auto" }}>
          <table className="table" style={{ minWidth: 760 }}>
            <thead><tr><th>№</th><th>Заявка</th><th>Пациент</th><th>Итог</th><th>Когда</th></tr></thead>
            <tbody>
              {done.map(x => (
                <tr key={x.id}><td style={muted}>{x.id}</td><td>{x.kindLabel}</td><td><div style={{ display: "flex", flexDirection: "column" }}><span>{x.owner}</span><span style={muted}>{x.phone}</span></div></td><td>{x.result}</td><td style={{ whiteSpace: "nowrap" }}>{x.handled}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
      {r.ui}
    </>
  );
}

// ── Сотрудники ────────────────────────────────────────────────────────────

export type StaffVM = { id: number; email: string; fullName: string; role: "admin" | "senior" | "doctor"; roleLabel: string; active: boolean; doctor: string | null; lastLogin: string };

export function StaffView({ rows, doctors, selfId }: { rows: StaffVM[]; doctors: { id: number; short: string }[]; selfId: number }) {
  const r = useRun();
  const [form, setForm] = useState({ email: "", fullName: "", role: "admin" as StaffVM["role"], resourceId: "" });
  const [secret, setSecret] = useState<{ who: string; password: string } | null>(null);
  const issue = (who: string, fn: () => Promise<{ ok: boolean; error: string | null; password?: string }>, after?: () => void) => r.run(async () => {
    const res = await fn();
    if (res.ok && res.password) { setSecret({ who, password: res.password }); after?.(); }
    return res;
  });
  return (
    <>
      <div style={card}>
        <span style={{ fontWeight: 800, fontSize: 18 }}>Новый сотрудник</span>
        <div style={row}>
          <Field label="ФИО" width={240}><input className="input" value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} placeholder="Сидорова К. В." /></Field>
          <Field label="Рабочая почта" width={240}><input className="input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="name@lotos74.ru" /></Field>
          <Field label="Роль" width={200}>
            <select className="input" value={form.role} onChange={e => setForm({ ...form, role: e.target.value as StaffVM["role"] })}>
              <option value="admin">Администратор</option><option value="senior">Старший смены</option><option value="doctor">Врач</option>
            </select>
          </Field>
          {form.role === "doctor" && (
            <Field label="Колонка в расписании" width={200}>
              <select className="input" value={form.resourceId} onChange={e => setForm({ ...form, resourceId: e.target.value })}>
                <option value="">Выберите врача</option>
                {doctors.map(d => <option key={d.id} value={d.id}>{d.short}</option>)}
              </select>
            </Field>
          )}
          <button className="btn btn-primary" disabled={r.pending} style={small} onClick={() => issue(form.fullName || form.email, () => createStaffAction({ ...form, resourceId: Number(form.resourceId) || undefined }), () => setForm({ email: "", fullName: "", role: "admin", resourceId: "" }))}>Завести</button>
        </div>
        <span style={muted}>Пароль придумывать не нужно: система выдаст временный, покажет его один раз. Сотрудник сменит его сам в разделе «Сменить пароль».</span>
      </div>
      {secret && (
        <div role="status" style={{ ...card, background: "var(--color-accent-100)", borderColor: "var(--color-accent-300)" }}>
          <span style={{ fontWeight: 800 }}>Временный пароль для «{secret.who}»</span>
          <span style={{ fontFamily: "ui-monospace,Menlo,monospace", fontSize: 22, fontWeight: 800, letterSpacing: "0.04em" }}>{secret.password}</span>
          <span style={muted}>Передайте его сотруднику лично. После закрытия этой плашки пароль больше не покажется.</span>
          <button className="btn btn-secondary" style={{ ...small, alignSelf: "flex-start", background: "#fff" }} onClick={() => setSecret(null)}>Передал, закрыть</button>
        </div>
      )}
      <div style={{ overflowX: "auto" }}>
        <table className="table" style={{ minWidth: 680 }}>
          <thead><tr><th>Сотрудник</th><th>Роль</th><th>Последний вход</th><th>Статус</th><th /></tr></thead>
          <tbody>
            {rows.map(x => (
              <tr key={x.id} style={{ opacity: x.active ? 1 : 0.55 }}>
                <td><div style={{ display: "flex", flexDirection: "column" }}><span style={{ fontWeight: 600 }}>{x.fullName}</span><span style={muted}>{x.email}</span></div></td>
                <td>{x.roleLabel}{x.doctor ? ` · ${x.doctor}` : ""}</td>
                <td style={{ whiteSpace: "nowrap" }}>{x.lastLogin}</td>
                <td>{x.active ? "работает" : "отключён"}</td>
                <td>
                  {x.id !== selfId && (
                    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                      <button className="btn btn-secondary" disabled={r.pending} style={small} onClick={() => issue(x.fullName, () => resetPasswordAction(x.id))}>Сбросить пароль</button>
                      <button className="btn btn-secondary" disabled={r.pending} style={small} onClick={() => r.run(() => setStaffActiveAction(x.id, !x.active), x.active ? "Сотрудник отключён, его сессии закрыты" : "Сотрудник снова работает")}>{x.active ? "Отключить" : "Включить"}</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.ui}
    </>
  );
}

// ── Настройки ─────────────────────────────────────────────────────────────

export type SettingsVM = { payModel: "both" | "online" | "reserve"; freeCancelHours: number; bookingOpenUntil: string; horizonDays: number; reserveDeadline: string; leadMinutes: number; holdMinutes: number; arriveEarlyMinutes: number };
export type QuotaVM = { id: number; doctor: string; weekdayLabel: string; from: string; to: string };
export type GroupVM = { id: number; doctor: string; dayLabel: string; minPatients: number; have: number; decide: string };

export function SettingsView(props: { settings: SettingsVM; quota: QuotaVM[]; groups: GroupVM[]; doctors: { id: number; short: string }[] }) {
  const r = useRun();
  const [s, setS] = useState(props.settings);
  const [q, setQ] = useState({ doctorId: "", weekday: "1", from: "12:00", to: "12:30" });
  const [g, setG] = useState({ doctorId: "", day: "", minPatients: "4", decideAt: "" });
  const num = (k: keyof SettingsVM) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: e.target.value === "" ? NaN : Number(e.target.value) });
  return (
    <>
      <div style={card}>
        <span style={{ fontWeight: 800, fontSize: 18 }}>Запись на сайте</span>
        <div style={row}>
          <Field label="Как платить" width={320}>
            <select className="input" value={s.payModel} onChange={e => setS({ ...s, payModel: e.target.value as SettingsVM["payModel"] })}>
              <option value="both">Выбор: онлайн сразу или бронь до срока</option>
              <option value="online">Только онлайн сразу</option>
              <option value="reserve">Только бронь до срока</option>
            </select>
          </Field>
          <Field label="Срок брони, время" width={140}><input className="input" value={s.reserveDeadline} onChange={e => setS({ ...s, reserveDeadline: e.target.value })} placeholder="17:00" /></Field>
          <Field label="Удержание на оплату, мин" width={180}><input className="input" type="number" value={Number.isNaN(s.holdMinutes) ? "" : s.holdMinutes} onChange={num("holdMinutes")} /></Field>
        </div>
        <div style={row}>
          <Field label="Бесплатная отмена, часов до приёма" width={260}><input className="input" type="number" value={Number.isNaN(s.freeCancelHours) ? "" : s.freeCancelHours} onChange={num("freeCancelHours")} /></Field>
          <Field label="Запись не ближе чем, мин" width={200}><input className="input" type="number" value={Number.isNaN(s.leadMinutes) ? "" : s.leadMinutes} onChange={num("leadMinutes")} /></Field>
          <Field label="Приходить заранее, мин" width={200}><input className="input" type="number" value={Number.isNaN(s.arriveEarlyMinutes) ? "" : s.arriveEarlyMinutes} onChange={num("arriveEarlyMinutes")} /></Field>
        </div>
        <div style={row}>
          <Field label="Запись открыта до" width={200}><input className="input" type="date" value={s.bookingOpenUntil} onChange={e => setS({ ...s, bookingOpenUntil: e.target.value })} /></Field>
          <Field label="Горизонт записи, дней" width={200}><input className="input" type="number" value={Number.isNaN(s.horizonDays) ? "" : s.horizonDays} onChange={num("horizonDays")} /></Field>
          <button className="btn btn-primary" disabled={r.pending} style={small} onClick={() => r.run(() => saveSettingsAction(s), "Настройки сохранены")}>Сохранить</button>
        </div>
        <span style={muted}>Бесплатная отмена 0 — предоплата возвращается при отмене в любой момент (как в макете). Срок брони — ближайшее такое время, но не позже чем за 2 часа до приёма.</span>
      </div>

      <div style={card}>
        <span style={{ fontWeight: 800, fontSize: 18 }}>Квота сайта</span>
        <span style={muted}>Время, которое регистратура не занимает записями по телефону: оно остаётся для записи на сайте. В расписании видно штриховкой.</span>
        <div style={row}>
          <Field label="Врач" width={200}><select className="input" value={q.doctorId} onChange={e => setQ({ ...q, doctorId: e.target.value })}><option value="">Выберите врача</option>{props.doctors.map(d => <option key={d.id} value={d.id}>{d.short}</option>)}</select></Field>
          <Field label="День недели" width={140}><select className="input" value={q.weekday} onChange={e => setQ({ ...q, weekday: e.target.value })}>{["пн", "вт", "ср", "чт", "пт", "сб", "вс"].map((l, i) => <option key={l} value={i + 1}>{l}</option>)}</select></Field>
          <Field label="С" width={110}><input className="input" value={q.from} onChange={e => setQ({ ...q, from: e.target.value })} /></Field>
          <Field label="До" width={110}><input className="input" value={q.to} onChange={e => setQ({ ...q, to: e.target.value })} /></Field>
          <button className="btn btn-primary" disabled={r.pending} style={small} onClick={() => r.run(() => addQuotaAction(Number(q.doctorId), Number(q.weekday), q.from, q.to), "Квота добавлена")}>Добавить</button>
        </div>
        {props.quota.length > 0 && (
          <table className="table"><thead><tr><th>Врач</th><th>День</th><th>Время</th><th /></tr></thead><tbody>
            {props.quota.map(x => <tr key={x.id}><td>{x.doctor}</td><td>{x.weekdayLabel}</td><td>{x.from}–{x.to}</td><td style={{ textAlign: "right" }}><button className="btn btn-secondary" disabled={r.pending} style={small} onClick={() => r.run(() => deleteQuotaAction(x.id))}>Убрать</button></td></tr>)}
          </tbody></table>
        )}
      </div>

      <div style={card}>
        <span style={{ fontWeight: 800, fontSize: 18 }}>Приём при наборе группы</span>
        <span style={muted}>Приём состоится, если к сроку решения запишется не меньше указанного числа пациентов. На сайте такой день отмечен.</span>
        <div style={row}>
          <Field label="Врач" width={200}><select className="input" value={g.doctorId} onChange={e => setG({ ...g, doctorId: e.target.value })}><option value="">Выберите врача</option>{props.doctors.map(d => <option key={d.id} value={d.id}>{d.short}</option>)}</select></Field>
          <Field label="День приёма" width={170}><input className="input" type="date" value={g.day} onChange={e => setG({ ...g, day: e.target.value })} /></Field>
          <Field label="Минимум пациентов" width={160}><input className="input" type="number" value={g.minPatients} onChange={e => setG({ ...g, minPatients: e.target.value })} /></Field>
          <Field label="Решить до" width={220}><input className="input" type="datetime-local" value={g.decideAt} onChange={e => setG({ ...g, decideAt: e.target.value })} /></Field>
          <button className="btn btn-primary" disabled={r.pending} style={small} onClick={() => r.run(() => addGroupDayAction(Number(g.doctorId), g.day, Number(g.minPatients), g.decideAt), "Групповой день добавлен")}>Добавить</button>
        </div>
        {props.groups.length > 0 && (
          <table className="table"><thead><tr><th>Врач</th><th>День</th><th>Записано</th><th>Решить до</th><th /></tr></thead><tbody>
            {props.groups.map(x => <tr key={x.id}><td>{x.doctor}</td><td>{x.dayLabel}</td><td>{x.have} из {x.minPatients}</td><td>{x.decide}</td><td style={{ textAlign: "right" }}><button className="btn btn-secondary" disabled={r.pending} style={small} onClick={() => r.run(() => deleteGroupDayAction(x.id))}>Убрать</button></td></tr>)}
          </tbody></table>
        )}
      </div>
      {r.ui}
    </>
  );
}

// ── Смена своего пароля ───────────────────────────────────────────────────

export function PasswordView() {
  const r = useRun();
  const [f, setF] = useState({ current: "", next: "", again: "" });
  return (
    <div style={{ ...card, maxWidth: 460 }}>
      <span style={{ fontWeight: 800, fontSize: 18 }}>Сменить пароль</span>
      <Field label="Текущий пароль"><input className="input" type="password" autoComplete="current-password" value={f.current} onChange={e => setF({ ...f, current: e.target.value })} /></Field>
      <Field label="Новый пароль, не короче 10 знаков"><input className="input" type="password" autoComplete="new-password" value={f.next} onChange={e => setF({ ...f, next: e.target.value })} /></Field>
      <Field label="Новый пароль ещё раз"><input className="input" type="password" autoComplete="new-password" value={f.again} onChange={e => setF({ ...f, again: e.target.value })} /></Field>
      <button className="btn btn-primary" disabled={r.pending} style={{ ...small, alignSelf: "flex-start" }} onClick={() => {
        if (f.next !== f.again) { r.setToast("Новые пароли не совпадают"); return; }
        r.run(() => changePasswordAction(f.current, f.next), "Пароль изменён", () => setF({ current: "", next: "", again: "" }));
      }}>Сохранить пароль</button>
      {r.ui}
    </div>
  );
}
