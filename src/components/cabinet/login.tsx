"use client";
// Вход в кабинет по номеру телефона и одноразовому коду.
import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { maskPhone } from "@/lib/forms/booking-v2";
import { requestLoginCodeAction, loginAction } from "@/app/(site)/kabinet/actions";

const kicker: React.CSSProperties = { fontSize: 12, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--color-accent)", fontWeight: 700 };
const label: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: "var(--color-neutral-800)" };
// Иконки списка «Что будет в кабинете» — пути из макета M-Login.
const PERKS: [string, string][] = [
  ["M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4", "Записи к врачам и на анализы, перенос и отмена"],
  ["M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6", "Заключения и результаты анализов"],
  ["M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5M17 7a3 3 0 0 1 0 6M20 20c-.5-2.5-2-4.3-4-5", "Дети и близкие, записанные вами"],
];

export function CabinetLogin({ call = false, demo = false }: { call?: boolean; demo?: boolean } = {}) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"phone" | "code">("phone");
  const [err, setErr] = useState("");
  // Демо-стенд отправил код в лог, а не СМС: подсказываем его.
  const [demoCode, setDemoCode] = useState<string | null>(null);
  // Демо-стенд: у номера нет записей, код не отправлен — остаёмся на номере и говорим почему.
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const phoneRef = useRef<HTMLInputElement>(null);
  // Назад к номеру: код сбрасывается, поле телефона — в фокусе.
  const changePhone = () => { setStage("phone"); setCode(""); setErr(""); requestAnimationFrame(() => phoneRef.current?.focus()); };

  const next = () => {
    if (pending) return;
    if (stage === "phone") {
      if (phone.replace(/\D/g, "").length < 11) { setErr("Введите номер полностью: +7 и 10 цифр"); return; }
      start(async () => {
        const r = await requestLoginCodeAction(phone);
        if (!r.ok) { setErr(r.error ?? "Не удалось отправить код"); return; }
        setErr("");
        if (r.demoNote) { setNote(r.demoNote); return; }
        setNote(""); setStage("code"); setDemoCode(r.demoCode);
      });
      return;
    }
    if (code.length < 4) { setErr("Введите код подтверждения — 4 цифры"); return; }
    start(async () => {
      const r = await loginAction(phone, code);
      if (r?.error) setErr(r.error);
    });
  };

  const hint = err || (stage === "code"
    ? (demoCode ? `Демо-стенд: СМС на этот номер не отправляем, подойдёт код ${demoCode}.`
      : call ? `Позвонили на ${phone}. Введите последние 4 цифры номера звонящего.` : `Отправили код на ${phone}. Не пришёл — проверьте номер: нужен тот, что вы оставляли при записи.`)
    : note || (demo ? "Демо-стенд: кабинет с данными — у номера +7 900 123-45-67, код 2604." : call ? "Позвоним в течение минуты" : "Код придёт в СМС в течение минуты"));
  const inputStyle = (bad: boolean): React.CSSProperties => ({ font: "inherit", fontSize: 18, minHeight: 54, padding: "0 16px", borderRadius: 16, border: `1.5px solid ${bad ? "var(--color-danger)" : "transparent"}`,
    background: "var(--color-surface)", color: "var(--color-text)", outline: "none", boxSizing: "border-box", width: "100%" });
  return (
    <div style={{ width: "100%", maxWidth: 460, margin: "0 auto", display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span style={kicker}>Личный кабинет</span>
        <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.05, letterSpacing: "-0.03em", fontWeight: 800, textWrap: "balance" }}>Войдите по номеру телефона</h1>
        <p style={{ margin: 0, fontSize: 15, color: "var(--color-neutral-800)", textWrap: "pretty" }}>{call ? "Тот же номер, на который записывались. Пароль не нужен: позвоним, код — последние цифры номера." : "Тот же номер, на который записывались. Пароль не нужен: пришлём код по СМС."}</p>
      </div>

      <form onSubmit={e => { e.preventDefault(); next(); }} noValidate style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label htmlFor="cab-phone" style={label}>Телефон</label>
          <input id="cab-phone" ref={phoneRef} className="login-input" type="tel" inputMode="numeric" autoComplete="tel" value={phone} placeholder="+7 900 000-00-00"
            aria-invalid={!!err && stage === "phone"} aria-describedby="cab-hint"
            onChange={e => { setPhone(maskPhone(e.target.value)); setErr(""); setNote(""); if (stage === "code") { setStage("phone"); setCode(""); } }}
            style={inputStyle(!!err && stage === "phone")} />
        </div>
        {stage === "code" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label htmlFor="cab-code" style={label}>{call ? "Последние 4 цифры номера звонящего" : "Код из СМС"}</label>
            <input id="cab-code" className="login-input" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} placeholder="••••"
              aria-invalid={!!err} aria-describedby="cab-hint"
              onChange={e => { setCode(e.target.value.replace(/\D/g, "").slice(0, 4)); setErr(""); }}
              style={{ ...inputStyle(!!err), maxWidth: 200, fontSize: 26, fontWeight: 800, letterSpacing: "0.3em" }} />
          </div>
        )}
        <span id="cab-hint" role={err ? "alert" : undefined} aria-live="polite" style={{ fontSize: 13, color: err ? "var(--color-danger)" : "var(--color-neutral-700)" }}>{hint}</span>
        <button type="submit" disabled={pending} style={{ font: "inherit", border: 0, cursor: pending ? "default" : "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 52, borderRadius: 999,
          background: "var(--color-accent)", color: "#fff", fontWeight: 700, fontSize: 16, opacity: pending ? 0.7 : 1 }}>
          {stage === "code" ? "Войти" : "Получить код"}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
        {stage === "code" && (
          <button type="button" onClick={changePhone} style={{ font: "inherit", cursor: "pointer", minHeight: 48, borderRadius: 999, border: "1.5px solid rgba(15,27,45,0.14)", background: "#fff", color: "var(--color-text)", fontWeight: 700, fontSize: 15 }}>Изменить номер</button>
        )}
      </form>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: 16, borderRadius: 18, background: "var(--color-surface)" }}>
        <span style={{ fontWeight: 700, fontSize: 15 }}>Что будет в кабинете</span>
        {PERKS.map(([d, text]) => (
          <span key={text} style={{ display: "flex", gap: 10, fontSize: 14, color: "var(--color-neutral-800)" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}><path d={d} /></svg>
            {text}
          </span>
        ))}
      </div>

      <span style={{ fontSize: 13, color: "var(--color-neutral-700)", lineHeight: 1.45 }}>Нет записи? <Link href="/">Запишитесь к врачу</Link>: кабинет появится сам после первой записи.</span>
    </div>
  );
}
