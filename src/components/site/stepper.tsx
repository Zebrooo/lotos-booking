// Степпер записи: выбор услуги, время, данные, оплата и подтверждение.
// На десктопе — пилюли шагов; на телефоне — шапка потока по макетам M-Doctor…M-Done:
// «назад», «ШАГ N ИЗ 5 · НАЗВАНИЕ» с полоской прогресса и кнопка звонка.
import Link from "next/link";
import { appConfig } from "@/lib/config";
import { PhoneIcon } from "@/components/home/icons";

const STEPS = ["Врач", "Время", "Данные", "Оплата", "Готово"];

const backStyle: React.CSSProperties = { width: 44, height: 44, flex: "none", borderRadius: "50%", color: "var(--color-text)", display: "inline-flex", alignItems: "center", justifyContent: "center" };
const backIcon = <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>;

export function Stepper({ step, firstLabel = "Врач", backHref = "/", mobile, done = false }: {
  step: 1 | 2 | 3 | 4; firstLabel?: string;
  /** Куда ведёт «назад» на телефоне: адрес или серверное действие (шаг кода отпускает
   *  удержание времени); null — кнопки нет (экран «Готово»). */
  backHref?: string | null | (() => Promise<void>);
  /** Номер и название шага в шапке телефона, если отличаются от десктопных (шаг «Код»). */
  mobile?: { n: number; label: string };
  /** Запись состоялась: прогресс на телефоне зелёный. */
  done?: boolean;
}) {
  const { clinic } = appConfig(process.env, { strict: false });
  const n = mobile?.n ?? step + 1;
  const label = mobile?.label ?? STEPS[step]!;
  const fill = done ? "var(--color-success)" : "var(--color-accent)";
  return (
    <>
      <div className="only-desktop" style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 4, padding: 4, margin: "12px var(--page-x) 0", borderRadius: 999, background: "var(--color-surface)" }}>
        {STEPS.map((l, i) => {
          const bg = i === step ? "var(--color-text)" : i < step ? "var(--color-neutral-200)" : "transparent";
          const fg = i === step ? "var(--color-bg)" : i < step ? "var(--color-text)" : "var(--color-neutral-600)";
          const text = i === 0 ? firstLabel : l;
          return (
            <div key={l} style={{ padding: "9px 14px", display: "flex", gap: 8, alignItems: "baseline", justifyContent: "center", borderRadius: 999, background: bg, color: fg }}>
              <span style={{ fontWeight: 800, fontSize: 13 }}>{String(i + 1).padStart(2, "0")}</span>
              <span className="step-label" style={{ fontSize: 13 }}>{text}</span>
            </div>
          );
        })}
      </div>

      <div className="only-mobile flow-head" style={{ display: "flex", alignItems: "center", gap: 10, padding: backHref === null ? "8px 12px 8px 20px" : "8px 12px 8px 8px" }}>
        {typeof backHref === "string" && (
          <Link href={backHref} aria-label="Назад" className="plain-link" style={backStyle}>{backIcon}</Link>
        )}
        {typeof backHref === "function" && (
          <form action={backHref} style={{ display: "contents" }}>
            <button type="submit" aria-label="Назад" style={{ ...backStyle, border: 0, background: "transparent", padding: 0, cursor: "pointer" }}>{backIcon}</button>
          </form>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 0 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-neutral-700)", letterSpacing: "0.04em", textTransform: "uppercase" }}>Шаг {n} из 5 · {label}</span>
          <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 4 }}>
            {STEPS.map((l, i) => <span key={l} style={{ height: 4, borderRadius: 2, background: i < n ? fill : "var(--color-neutral-300)" }} />)}
          </div>
        </div>
        <a href={`tel:${clinic.phone.replace(/[^\d+]/g, "")}`} aria-label={`Позвонить в регистратуру: ${clinic.phone}`} style={{ width: 44, height: 44, flex: "none", borderRadius: "50%", background: "var(--color-accent-100)", color: "var(--color-accent)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          <PhoneIcon />
        </a>
      </div>
    </>
  );
}

/** Основная область страницы — отступы как в прототипе. */
export function Main({ children }: { children: React.ReactNode }) {
  return <main className="page-main" style={{ flex: 1, padding: "32px var(--page-x) 56px" }}>{children}</main>;
}
