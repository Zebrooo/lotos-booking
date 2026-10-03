"use client";
// Вход в кабинет по номеру телефона и одноразовому коду.
import { useRef, useState, useTransition } from "react";
import { maskPhone } from "@/lib/forms/booking-v2";
import { requestLoginCodeAction, loginAction } from "@/app/(site)/kabinet/actions";

const kicker: React.CSSProperties = { fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-neutral-700)" };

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
  return (
    <form onSubmit={e => { e.preventDefault(); next(); }} style={{ width: "100%", maxWidth: 460, margin: "8px auto 0", background: "var(--color-surface)", borderRadius: 32, padding: 32, display: "flex", flexDirection: "column", gap: 16, boxSizing: "border-box" }}>
      <span style={kicker}>Личный кабинет</span>
      <h2 style={{ margin: 0, fontSize: 32, lineHeight: 1.05, letterSpacing: "-0.025em" }}>Вход по номеру телефона</h2>
      <p style={{ margin: 0, fontSize: 15, color: "var(--color-neutral-800)", textWrap: "pretty" }}>{call ? "Укажите номер, который оставляли при записи. Пароль не нужен — код придёт входящим звонком." : "Укажите номер, который оставляли при записи. Пароль не нужен — пришлём код в СМС."}</p>
      <div className="field">
        <label htmlFor="cab-phone">Телефон</label>
        <input id="cab-phone" ref={phoneRef} className="input" type="tel" inputMode="numeric" autoComplete="tel" value={phone} placeholder="+7 900 000-00-00"
          onChange={e => { setPhone(maskPhone(e.target.value)); setErr(""); setNote(""); if (stage === "code") { setStage("phone"); setCode(""); } }}
          style={{ minHeight: 52, fontSize: 18, background: "#fff", borderColor: err && stage === "phone" ? "var(--color-danger)" : "transparent" }} />
      </div>
      {stage === "code" && (
        <div className="field">
          <label htmlFor="cab-code">{call ? "Последние 4 цифры номера звонящего" : "Код из СМС"}</label>
          <input id="cab-code" className="input" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} placeholder="••••"
            onChange={e => { setCode(e.target.value.replace(/\D/g, "").slice(0, 4)); setErr(""); }}
            style={{ minHeight: 56, maxWidth: 200, fontSize: 26, fontWeight: 800, letterSpacing: "0.3em", background: "#fff", borderColor: err ? "var(--color-danger)" : "transparent" }} />
        </div>
      )}
      <span role={err ? "alert" : undefined} style={{ fontSize: 13, color: err ? "var(--color-danger)" : "var(--color-neutral-700)" }}>{hint}</span>
      <button type="submit" className="btn btn-primary" disabled={pending} style={{ justifyContent: "space-between", padding: "15px 22px", fontSize: 16 }}>
        {stage === "code" ? "Войти" : "Получить код"}<span>→</span>
      </button>
      {stage === "code" && (
        <button type="button" className="btn btn-secondary" onClick={changePhone} style={{ padding: "13px 22px", fontSize: 15, background: "#fff" }}>Изменить номер</button>
      )}
    </form>
  );
}
