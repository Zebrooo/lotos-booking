"use client";
// Данные для записи — экран «isForm» прототипа: кто придёт, поля с масками,
// способ предоплаты, подготовка, согласия и сводка. На телефоне — по макету
// M-Data: сводка компактной карточкой сверху, кнопка закреплена внизу.
import { useState, useTransition } from "react";
import Link from "next/link";
import { maskPhone, maskDob, fieldErrors, dobHint, CONSENT_ERROR, type FormV2, type Who } from "@/lib/forms/booking-v2";
import { plural } from "@/lib/format";
import { SummaryRows, asideStyle, kicker, type SummaryRow } from "./summary";
import { StickyBar } from "./sticky-bar";
import { ArrowIcon } from "@/components/home/icons";

export type StartPayload = { who: Who; form: FormV2; consentPd: boolean; consentPrepay: boolean; payChoice: "online" | "reserve" };
export type StartState = { errors: Record<string, string> };

const acc = "var(--color-accent)";
const WHO: [Who, string, string][] = [
  ["self", "Я", "Записываюсь на приём сам"],
  ["child", "Ребёнок", "До 18 лет — запишет родитель или опекун"],
  ["other", "Другой взрослый", "Родственник или знакомый — согласие даст сам по СМС"],
];
type Field = keyof FormV2;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function BookingForm(props: {
  backHref: string; today: string; summary: SummaryRow[];
  /** Короткое «когда» для сводки телефона: «завтра, 09:40». */
  whenShort?: string; prepayLabel: string; prep: string | null;
  payModel: "both" | "online" | "reserve"; deadlineLabel: string | null; consentEdition: string;
  initial: Partial<StartPayload> | null; action: (p: StartPayload) => Promise<StartState>;
}) {
  const [who, setWho] = useState<Who>(props.initial?.who ?? "self");
  const [f, setF] = useState<FormV2>({ fio: "", dob: "", phone: "", repFio: "", phone2: "", ...props.initial?.form });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [c1, setC1] = useState(false);
  const [c2, setC2] = useState(false);
  const [pay, setPay] = useState<"online" | "reserve">(props.initial?.payChoice ?? "online");
  const [serverErr, setServerErr] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const cashAllowed = props.deadlineLabel != null;
  const effPay = props.payModel === "online" ? "online" : props.payModel === "reserve" ? (cashAllowed ? "reserve" : "online") : (pay === "reserve" && !cashAllowed ? "online" : pay);
  const fe = { ...fieldErrors(who, f, props.today), ...serverErr } as Record<string, string>;
  const consentErr = tried && (!c1 || !c2);
  const nErr = Object.keys(fieldErrors(who, f, props.today)).length + (!c1 || !c2 ? 1 : 0);
  const formHasErr = tried && nErr > 0;
  const show = (k: Field) => ((tried || touched[k]) && fe[k]) || "";
  const set = (k: Field, raw: string) => {
    const v = k === "phone" || k === "phone2" ? maskPhone(raw) : k === "dob" ? maskDob(raw) : raw;
    setF(prev => ({ ...prev, [k]: v }));
    if (serverErr[k]) setServerErr(prev => Object.fromEntries(Object.entries(prev).filter(([key]) => key !== k)));
  };
  const hint = dobHint(who, f, props.today);
  const tick = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5" /></svg>;
  const chk = (v: boolean) => ({ b: v ? acc : consentErr ? "var(--color-danger)" : "var(--color-neutral-400)", bg: v ? acc : "#fff", m: v ? tick : null });
  const k1 = chk(c1), k2 = chk(c2);

  const input = (k: Field, label: React.ReactNode, extra: React.InputHTMLAttributes<HTMLInputElement> & { full?: boolean } = {}) => {
    const { full, ...attrs } = extra;
    const err = show(k);
    const text = err || (k === "dob" && hint ? hint : "");
    return (
      <div className="field" style={full ? { gridColumn: "1/-1" } : undefined}>
        <label htmlFor={`f-${k}`}>{label}</label>
        <input id={`f-${k}`} className="input" value={f[k]} onChange={e => set(k, e.target.value)} onBlur={() => setTouched(t => ({ ...t, [k]: true }))}
          aria-invalid={err ? true : undefined} {...attrs}
          style={{ minHeight: 48, borderColor: err ? "var(--color-danger)" : "transparent", background: err ? "var(--color-danger-100)" : "var(--color-surface)" }} />
        <span style={{ display: "block", minHeight: 18, marginTop: 4, fontSize: 12, color: !err && text ? "var(--color-neutral-700)" : "var(--color-danger)" }}>{text}</span>
      </div>
    );
  };

  const submit = () => {
    setTried(true);
    if (nErr > 0) return;
    startTransition(async () => {
      const r = await props.action({ who, form: f, consentPd: c1, consentPrepay: c2, payChoice: effPay });
      setServerErr(r.errors);
    });
  };

  const payOpts = [
    { k: "online" as const, title: "Оплатить онлайн сейчас", sub: "Картой или по СБП. Запись подтверждается сразу, чек придёт в СМС.", dis: false },
    { k: "reserve" as const, title: cashAllowed ? `Забронировать, оплатить до ${props.deadlineLabel}` : "Бронь недоступна",
      sub: cashAllowed ? "Наличными в регистратуре или по ссылке из СМС. Не успеете — время освободится." : "Приём слишком скоро: касса не успеет открыться. Доступна только онлайн-оплата.",
      dis: !cashAllowed || props.payModel === "online" },
  ].filter(p => props.payModel !== "reserve" || p.k === "reserve" || !cashAllowed);

  // Компактная сводка телефона: «Когда» крупно, остальное одной строкой (длинный состав анализов — только на десктопе).
  const whenRow = props.summary.find(r => r.k === "Когда");
  const restRows = props.summary.filter(r => r.k !== "Когда" && r.k !== "Состав")
    .sort((a, b) => Number(b.k === "Услуга") - Number(a.k === "Услуга")).map(r => r.v).join(" · ");
  const errLine = formHasErr ? (nErr === 1 ? "Исправьте отмеченное красным" : `Исправьте отмеченное красным — ${nErr} ${plural(nErr, "пункт", "пункта", "пунктов")}`) : null;
  const ctaMobile = pending ? "Отправляем код…" : effPay === "online" ? "Получить код и оплатить" : "Получить код и забронировать";

  return (
    <section className="flow-form" style={{ display: "flex", flexWrap: "wrap", gap: 32, alignItems: "flex-start" }}>
      <div className="form-col" style={{ flex: "1 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: 28 }}>
        <Link href={props.backHref} className="plain-link only-desktop" style={{ cursor: "pointer", fontSize: 14, color: "var(--color-accent-700)" }}>← Изменить время</Link>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h1 className="flow-h" style={{ margin: 0, fontSize: "var(--h2-size)", letterSpacing: "-0.025em" }}>Данные для записи</h1>
          <Link href={props.backHref} className="plain-link only-mobile" aria-label={`Ваша запись: ${props.summary.map(r => `${r.k} — ${r.v}`).join(", ")}. Изменить`}
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "12px 14px", borderRadius: 16, background: "var(--color-surface)", color: "var(--color-text)", minHeight: 44 }}>
            <span style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
              {(props.whenShort ?? whenRow?.v) && <span style={{ fontWeight: 800, fontSize: 15 }}>{cap(props.whenShort ?? whenRow!.v)}</span>}
              <span style={{ fontSize: 13, color: "var(--color-neutral-700)", lineHeight: 1.35 }}>{restRows}</span>
            </span>
            <span style={{ fontSize: 13, fontWeight: 700, color: acc, whiteSpace: "nowrap" }}>Изменить</span>
          </Link>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span className="flow-kicker">Кто придёт на приём</span>
          <div className="who-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10 }}>
            {WHO.map(([k, l, sub]) => {
              const sel = who === k;
              return (
                <button key={k} type="button" className="pick-card" onClick={() => setWho(k)} aria-pressed={sel}
                  style={{ gridTemplateColumns: "22px minmax(0,1fr)", alignItems: "start", minHeight: 52, padding: "12px 16px" }}>
                  <span className="pick-dot" aria-hidden="true" style={{ marginTop: 1 }} />
                  <span style={{ display: "flex", flexDirection: "column", gap: 3 }}><span style={{ fontWeight: 800, fontSize: 15, lineHeight: 1.25 }}>{l}</span><span style={{ fontSize: 12, lineHeight: 1.35, color: "var(--color-neutral-700)", textWrap: "pretty" }}>{sub}</span></span>
                </button>
              );
            })}
          </div>
          {who === "other" && <span style={{ fontSize: 13, color: "var(--color-neutral-800)", textWrap: "pretty" }}>Согласие на обработку данных взрослый даёт сам. Мы пришлём ему СМС со ссылкой — запись подтвердится после его согласия.</span>}
        </div>

        <div className="flow-fields" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 16 }}>
          {who === "child" && input("repFio", "ФИО родителя или законного представителя", { full: true, autoComplete: "name", placeholder: "Иванова Мария Петровна" })}
          {input("fio", who === "self" ? "ФИО" : "ФИО пациента", { full: true, autoComplete: who === "self" ? "name" : "off", placeholder: "Фамилия Имя Отчество" })}
          {input("dob", <>Дата рождения<span className="only-desktop" style={{ display: "inline" }}> пациента</span></>, { inputMode: "numeric", placeholder: "дд.мм.гггг" })}
          {input("phone", who === "self" ? "Телефон" : <>Ваш телефон<span className="only-desktop" style={{ display: "inline" }}> — для СМС</span></>, { type: "tel", inputMode: "numeric", autoComplete: "tel", placeholder: "+7 900 000-00-00" })}
          {who === "other" && input("phone2", "Телефон пациента — для согласия", { full: true, type: "tel", inputMode: "numeric", placeholder: "+7 900 000-00-00" })}
        </div>

        {props.payModel !== "online" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <span className="flow-kicker">Как внести предоплату {props.prepayLabel}</span>
            <div className="pay-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 14, background: "transparent" }}>
              {payOpts.map(p => {
                const sel = effPay === p.k;
                return (
                  <button key={p.k} type="button" className="pick-card" onClick={() => setPay(p.k)} disabled={p.dis} aria-pressed={sel}
                    style={{ gridTemplateColumns: "22px minmax(0,1fr)", alignItems: "start" }}>
                    <span className="pick-dot" aria-hidden="true" style={{ marginTop: 1 }} />
                    <span style={{ display: "flex", flexDirection: "column", gap: 4 }}><span style={{ fontWeight: 800, fontSize: 15, lineHeight: 1.25 }}>{p.title}</span><span style={{ fontSize: 13, lineHeight: 1.4, color: "var(--color-neutral-700)", textWrap: "pretty" }}>{p.sub}</span></span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {props.prep && (
          <div style={{ background: "var(--color-surface)", padding: 16, display: "flex", flexDirection: "column", gap: 6, borderRadius: 24 }}>
            <span style={{ fontWeight: 800, fontSize: 15 }}>Подготовка к исследованию</span>
            <span style={{ fontSize: 14, textWrap: "pretty" }}>{props.prep}</span>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "16px 18px", borderRadius: 20, border: `1px solid ${consentErr ? "var(--color-danger)" : "transparent"}`, background: consentErr ? "var(--color-danger-100)" : "var(--color-surface)" }}>
          <label onClick={e => { if ((e.target as HTMLElement).tagName !== "A") { e.preventDefault(); setC1(!c1); } }} style={{ display: "grid", gridTemplateColumns: "24px minmax(0,1fr)", gap: 10, cursor: "pointer", fontSize: 14, alignItems: "start" }}>
            <span role="checkbox" aria-checked={c1} tabIndex={0} onKeyDown={e => { if (e.key === " ") { e.preventDefault(); setC1(!c1); } }} style={{ width: 22, height: 22, borderRadius: 7, border: `2px solid ${k1.b}`, background: k1.bg, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>{k1.m}</span>
            <span>Даю <a href="/dokumenty/soglasie-pd" target="_blank">согласие на обработку персональных данных</a> {who === "child" ? "моих и ребёнка" : ""} (отдельный документ, ред. от {props.consentEdition})</span>
          </label>
          <label onClick={e => { if ((e.target as HTMLElement).tagName !== "A") { e.preventDefault(); setC2(!c2); } }} style={{ display: "grid", gridTemplateColumns: "24px minmax(0,1fr)", gap: 10, cursor: "pointer", fontSize: 14, alignItems: "start" }}>
            <span role="checkbox" aria-checked={c2} tabIndex={0} onKeyDown={e => { if (e.key === " ") { e.preventDefault(); setC2(!c2); } }} style={{ width: 22, height: 22, borderRadius: 7, border: `2px solid ${k2.b}`, background: k2.bg, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>{k2.m}</span>
            <span>Принимаю <a href="/dokumenty/predoplata" target="_blank">договор-оферту и условия предоплаты</a>: {props.prepayLabel} засчитываются в стоимость приёма; при отмене предоплата возвращается полностью</span>
          </label>
          {consentErr && (
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-danger)", display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ width: 18, height: 18, borderRadius: "50%", background: "var(--color-danger)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flex: "none" }}>!</span>{CONSENT_ERROR}
            </span>
          )}
        </div>
      </div>

      <aside className="only-desktop" style={asideStyle}>
        <span style={kicker}>Ваша запись</span>
        <SummaryRows rows={props.summary} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}><span style={{ fontSize: 14 }}>Предоплата</span><span style={{ fontWeight: 800, fontSize: 26 }}>{props.prepayLabel}</span></div>
        <span style={{ fontSize: 12, color: "var(--color-neutral-700)" }}>{effPay === "online" ? "Код и ссылку на оплату пришлём одним СМС." : `Время закрепим за вами до ${props.deadlineLabel}.`}</span>
        {errLine && <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-danger)" }}>{errLine}</span>}
        {serverErr._form && <span role="alert" style={{ fontSize: 13, fontWeight: 600, color: "var(--color-danger)" }}>{serverErr._form}</span>}
        <button type="button" className="btn btn-primary" onClick={submit} disabled={pending} style={{ padding: "14px 16px", fontSize: 15, justifyContent: "space-between" }}>{pending ? "Отправляем код…" : "Получить код"}<span>→</span></button>
      </aside>

      <StickyBar className="only-mobile">
        {errLine && <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-danger)", textAlign: "center" }}>{errLine}</span>}
        {serverErr._form && <span role="alert" style={{ fontSize: 13, fontWeight: 600, color: "var(--color-danger)", textAlign: "center" }}>{serverErr._form}</span>}
        <button type="button" className="btn btn-primary flow-cta" onClick={submit} disabled={pending}>{ctaMobile}<ArrowIcon /></button>
        <span style={{ fontSize: 12, color: "var(--color-neutral-700)", textAlign: "center" }}>{effPay === "online" ? "Пришлём код по СМС на указанный телефон" : `Время закрепим за вами до ${props.deadlineLabel}`}</span>
      </StickyBar>
    </section>
  );
}
