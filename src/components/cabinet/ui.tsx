// Кирпичики личного кабинета по макетам M-Records и M-Profile: чипы людей,
// сегментный переключатель, карточка записи, строка и карточка документа,
// строка платежа, тумблер, строка-кнопка. Только вёрстка — данные и действия
// приходят из cabinet.tsx.
import Link from "next/link";
import type { CabinetVM, VisitVM, DocVM } from "@/lib/cabinet/view-model";
import { IconPath, FlaskIcon, SPEC_ICON_PATHS } from "@/components/home/icons";

export const acc = "var(--color-accent)", tx = "var(--color-text)", sf = "var(--color-surface)";
export const muted = "var(--color-neutral-700)";
export const kicker: React.CSSProperties = { fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: muted, fontWeight: 700 };
export const h2: React.CSSProperties = { margin: 0, fontSize: 18, letterSpacing: "-0.02em", fontWeight: 800 };

export const Chevron = ({ open }: { open?: boolean }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-neutral-500)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    style={{ flex: "none", transform: open ? "rotate(90deg)" : undefined, transition: "transform .15s" }}><path d="M9 5l7 7-7 7" /></svg>
);
export const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);

/** Действие карточки записи: кнопка или ссылка, цвет — по смыслу. */
export type Act = { label: string; tone: "danger" | "accent"; run?: () => void; href?: string };

/** Лента людей: «Все», затем владелец и дети. */
export function PeopleChips({ people, who, onPick }: { people: CabinetVM["people"]; who: string; onPick: (k: string) => void }) {
  return (
    <div className="cab-chips" role="group" aria-label="Чьи записи показать">
      {people.map(p => {
        const on = who === p.key;
        return (
          <button key={p.key} type="button" className="cab-chip" aria-pressed={on} onClick={() => onPick(p.key)}>
            <span aria-hidden="true" className="cab-chip-av">{p.key === "all" ? p.name.slice(0, 1) : p.initial}</span>
            {p.name}
          </button>
        );
      })}
    </div>
  );
}

/** Сегментный переключатель «Предстоящие / Прошедшие / Отменённые» и фильтры документов. */
export function Segmented<K extends string>({ items, value, onPick, label }: { items: readonly (readonly [K, string, number])[]; value: K; onPick: (k: K) => void; label: string }) {
  return (
    <div className="cab-seg" role="group" aria-label={label}>
      {items.map(([k, l, n]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)}>
          {l}<span className="only-desktop cab-seg-n">{n}</span>
        </button>
      ))}
    </div>
  );
}

/** Плашка типа документа: Анализы — зелёная, Заключение — синяя, Исследование — серая. */
export const TypeBadge = ({ d }: { d: Pick<DocVM, "typeLabel" | "typeBg" | "typeFg"> }) => (
  <span className="cab-type" style={{ background: d.typeBg, color: d.typeFg }}>{d.typeLabel}</span>
);

/** Карточка записи по макету M-Records. Верх карточки открывает подробности предстоящей записи. */
export function VisitCard({ v, first, acts, onOpen, pending }: { v: VisitVM; first: boolean; acts: Act[]; onOpen?: () => void; pending: boolean }) {
  const cancelled = v.kind === "cancelled";
  const tile = first && v.kind === "up" ? { background: acc, color: "#fff" } : { background: sf, color: cancelled ? "var(--color-neutral-500)" : tx };
  const kind = v.isLab ? "Анализы" : "Приём";
  const body = <>
    <span className="cab-tile" style={tile}>
      <span style={{ fontWeight: 800, fontSize: 20, lineHeight: 1 }}>{v.dnum}</span>
      <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.02em", whiteSpace: "nowrap" }}>{v.dmon}</span>
    </span>
    <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, letterSpacing: "0.06em", textTransform: "uppercase", color: muted }}>
        {v.isLab ? <FlaskIcon size={14} width={2.2} /> : <IconPath d={SPEC_ICON_PATHS.steth} size={14} width={2.2} />}
        {kind} · {v.whoName}
      </span>
      <span style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.2 }}>{v.svc}</span>
      <span style={{ fontSize: 13, color: "var(--color-neutral-800)" }}>{v.line}{cancelled ? "" : ` · ${v.price}`}</span>
      {v.note && <span style={{ fontSize: 12, color: muted, textWrap: "pretty" }}>{v.note}</span>}
    </span>
  </>;
  return (
    <article className="cab-visit" aria-label={`${kind}: ${v.svc}, ${v.dnum} ${v.dmon}`}>
      {onOpen
        ? <button type="button" className="cab-visit-top" onClick={onOpen} aria-label={`Подробнее: ${v.svc}, ${v.dnum} ${v.dmon}`}>{body}</button>
        : <div className="cab-visit-top">{body}</div>}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <span className="cab-status" style={{ background: v.stBg, color: v.stFg }}>{v.stLabel}</span>
        <span style={{ display: "flex", gap: 2, flexWrap: "wrap", marginRight: -12 }}>
          {acts.map(a => {
            const style = { color: a.tone === "danger" ? "var(--color-danger)" : acc };
            return a.href
              ? <Link key={a.label} href={a.href} className="cab-cta" style={style}>{a.label}</Link>
              : <button key={a.label} type="button" className="cab-cta" style={style} onClick={a.run} disabled={pending}>{a.label}</button>;
          })}
        </span>
      </div>
    </article>
  );
}

/** Строка документа под записями (телефон): плашка типа, заголовок, подпись, точка у новых. */
export function DocRow({ d, onOpen }: { d: DocVM; onOpen: () => void }) {
  const sub = d.proc ? d.note : d.isNew ? `Новое · ${d.note}` : `Просмотрено · ${d.date}`;
  const color = d.proc ? muted : d.isNew ? "var(--color-danger)" : muted;
  const inner = <>
    <TypeBadge d={d} />
    <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
      <span style={{ fontWeight: 700, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.title}</span>
      <span style={{ fontSize: 12, color, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</span>
    </span>
    {d.isNew && <span aria-label="новый" style={{ width: 10, height: 10, borderRadius: "50%", background: "var(--color-danger)", flex: "none" }} />}
  </>;
  if (d.proc) return <div className="cab-doc-row" aria-disabled="true">{inner}</div>;
  return <button type="button" className="cab-doc-row" onClick={onOpen} aria-label={`${d.typeLabel}: ${d.title}. ${sub}`}>{inner}</button>;
}

/** Карточка документа на вкладке «Документы» (десктоп). */
export function DocCard({ d, onOpen }: { d: DocVM; onOpen: () => void }) {
  const inner = <>
    <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <TypeBadge d={d} />
      {d.isNew && <span style={{ fontSize: 11, fontWeight: 800, color: "var(--color-danger)", letterSpacing: "0.04em" }}>НОВОЕ</span>}
    </span>
    <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.2 }}>{d.title}</span>
      <span style={{ fontSize: 13, color: muted }}>{d.meta}</span>
    </span>
    <span style={{ fontSize: 13, fontWeight: 600, color: d.noteColor }}>{d.note}</span>
    <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: "auto", paddingTop: 12, borderTop: "1px solid var(--color-divider)" }}>
      <span style={{ fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 999, background: sf }}>{d.whoName}</span>
      <span style={{ fontWeight: 700, fontSize: 14, color: d.ctaColor }}>{d.cta}</span>
    </span>
  </>;
  if (d.proc) return <div className="cab-doc-card">{inner}</div>;
  return <button type="button" className="cab-doc-card" onClick={onOpen}>{inner}</button>;
}

/** Строка платежа: что, кто и как, сумма и ссылка на чек. */
export function PayRow({ p }: { p: CabinetVM["payments"][number] }) {
  return (
    <div className="cab-pay">
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <span style={{ fontWeight: 600, fontSize: 14 }}>{p.what}</span>
        <span style={{ fontSize: 12, color: muted }}>{p.subMobile}</span>
      </span>
      <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
        <span style={{ fontWeight: 800, fontSize: 15, whiteSpace: "nowrap", color: p.amountColor }}>{p.amount}</span>
        <Link href={p.receiptHref} className="cab-link" aria-label={`Чек: ${p.what}`}>Чек</Link>
      </span>
    </div>
  );
}

/** Тумблер уведомления: вся строка — переключатель. */
export function SwitchRow({ label, sub, on, onToggle }: { label: string; sub: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="cab-switch" onClick={onToggle}>
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
        <span style={{ fontWeight: 600, fontSize: 15 }}>{label}</span>
        <span style={{ fontSize: 12, color: muted }}>{sub}</span>
      </span>
      <span aria-hidden="true" style={{ width: 46, height: 28, borderRadius: 999, background: on ? acc : "var(--color-neutral-400)", position: "relative", flex: "none", transition: "background .15s" }}>
        <span style={{ position: "absolute", top: 3, left: on ? 21 : 3, width: 22, height: 22, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 2px rgba(0,0,0,0.2)", transition: "left .15s" }} />
      </span>
    </button>
  );
}
