"use client";
// «Подтвердите телефон» — экран «isPay/payCode» прототипа, вёрстка по макету
// M-Code: четыре ячейки рисуют цифры, вводит их один настоящий input поверх.
import { useEffect, useState, useTransition } from "react";
import { StickyBar } from "./sticky-bar";
import { ArrowIcon } from "@/components/home/icons";

export function CodeForm(props: {
  phone: string; cta: string; resendAt: string; devHint: boolean; call?: boolean; demoCode?: string | null;
  /** Сводка записи: «Завтра, 09:40 · Морозов С. А.» и строка под ней. */
  summary?: { title: string; sub: string } | null;
  confirm: (code: string) => Promise<{ error: string }>;
  resend: () => Promise<{ error: string | null; resendAt: string | null }>;
  changeNumber: () => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(() => new Date(props.resendAt).getTime());
  const [now, setNow] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const check = () => startTransition(async () => { const r = await props.confirm(code); setErr(r.error); });
  const resend = () => startTransition(async () => {
    const r = await props.resend();
    setErr(r.error);
    if (r.resendAt) setResendAt(new Date(r.resendAt).getTime());
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h1 className="flow-h" style={{ margin: 0, fontSize: "var(--h2-size)", letterSpacing: "-0.025em" }}>Подтвердите телефон</h1>
        <p style={{ margin: 0, fontSize: 15, color: "var(--color-neutral-800)", textWrap: "pretty" }}>{props.call
          ? <>Позвоним на <b style={{ color: "var(--color-text)", whiteSpace: "nowrap" }}>{props.phone}</b>. Введите последние 4 цифры номера, с которого поступит звонок.</>
          : <>Отправили СМС на <b style={{ color: "var(--color-text)", whiteSpace: "nowrap" }}>{props.phone}</b>. В нём код и ссылка на оплату — если закроете страницу, оплатить можно по ссылке.</>}</p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <label htmlFor="sms-code" style={{ fontSize: 13, fontWeight: 600, color: "var(--color-neutral-800)" }}>{props.call ? "Последние 4 цифры номера звонящего" : "Код из СМС"}</label>
        <div className={err ? "code-cells is-err" : "code-cells"}>
          {[0, 1, 2, 3].map(i => (
            <span key={i} aria-hidden="true" className={`code-cell${i < code.length ? " is-on" : ""}${i === code.length ? " is-next" : ""}`}>{code[i] ?? ""}</span>
          ))}
          <input id="sms-code" className="code-input" value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={4}
            aria-invalid={err ? true : undefined} aria-describedby="sms-code-hint"
            onChange={e => { setCode(e.target.value.replace(/\D/g, "").slice(0, 4)); setErr(null); }}
            onKeyDown={e => { if (e.key === "Enter" && code.length === 4) check(); }} />
        </div>
        <span id="sms-code-hint" style={{ fontSize: 13, color: err ? "var(--color-danger)" : "var(--color-neutral-700)" }}>
          {err ?? (left > 0 ? `${props.call ? "Повторить звонок" : "Отправить повторно"} через 0:${String(left).padStart(2, "0")}` : "")}
          {!err && left === 0 && <button type="button" onClick={resend} disabled={pending} className="btn-ghost" style={{ font: "inherit", fontSize: 13, fontWeight: 700, border: 0, background: "transparent", color: "var(--color-accent)", cursor: "pointer", padding: "0", minHeight: 44 }}>{props.call ? "Позвонить ещё раз" : "Отправить код ещё раз"}</button>}
          {!err && (props.demoCode ? ` · демо-стенд: СМС на этот номер не отправляем, подойдёт код ${props.demoCode}` : props.devHint && " · код — в логе сервера (СМС-заглушка)")}
        </span>
      </div>

      {props.summary && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "14px 16px", borderRadius: 18, background: "var(--color-surface)" }}>
          <span className="flow-kicker">Ваша запись</span>
          <span style={{ fontWeight: 800, fontSize: 16 }}>{props.summary.title}</span>
          <span style={{ fontSize: 13, color: "var(--color-neutral-800)" }}>{props.summary.sub}</span>
        </div>
      )}

      <StickyBar className="code-bar">
        <button type="button" className="btn btn-primary flow-cta" onClick={check} disabled={pending || code.length !== 4}>{props.cta}<ArrowIcon /></button>
        <button type="button" className="flow-link" onClick={() => startTransition(() => props.changeNumber())} disabled={pending} style={{ padding: "0 18px" }}>Изменить номер</button>
      </StickyBar>
    </div>
  );
}
