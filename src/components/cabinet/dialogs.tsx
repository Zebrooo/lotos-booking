"use client";
// Диалоги кабинета: документ и запись. На десктопе — окно по центру,
// на телефоне — нижняя шторка на всю ширину (класс cab-sheet в app.css).
import { useEffect } from "react";
import Link from "next/link";
import type { VisitVM, DocVM } from "@/lib/cabinet/view-model";
import { acc, tx, sf, muted, TypeBadge } from "./ui";

const closeBtn: React.CSSProperties = { width: 44, height: 44, flex: "none", border: 0, background: sf, cursor: "pointer", fontSize: 22, lineHeight: 1, color: tx, display: "inline-flex", alignItems: "center", justifyContent: "center" };

function Sheet({ label, onClose, width, children }: { label: string; onClose: () => void; width: number; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    // Страница под шторкой не прокручивается.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="dialog-backdrop cab-sheet" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={label} onClick={e => e.stopPropagation()} style={{ width: `min(${width}px,100%)` }}>
        <span className="cab-sheet-grip" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

const Close = ({ onClose }: { onClose: () => void }) => (
  <button type="button" onClick={onClose} aria-label="Закрыть" autoFocus style={closeBtn}>×</button>
);

export function DocDialog({ dv, onClose, onBook, pending }: { dv: DocVM; onClose: () => void; onBook: (href: string) => void; pending: boolean }) {
  return (
    <Sheet label={dv.title} onClose={onClose} width={640}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <TypeBadge d={dv} />
        <Close onClose={onClose} />
      </div>
      <span className="cab-dlg-h">{dv.title}</span>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 8 }}>
        {dv.dialog.meta.map(m => (
          <div key={m.k} style={{ background: sf, borderRadius: 16, padding: "10px 14px", display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}><span style={{ fontSize: 11, color: muted }}>{m.k}</span><span style={{ fontWeight: 700, fontSize: 14, overflowWrap: "anywhere" }}>{m.v}</span></div>
        ))}
      </div>
      {dv.kind !== "lab" && (dv.dialog.sections.length > 0 || dv.dialog.recs.length > 0) && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {dv.dialog.sections.map(x => (
            <div key={x.k} style={{ display: "flex", flexDirection: "column", gap: 4 }}><span style={{ fontSize: 12, letterSpacing: "0.06em", textTransform: "uppercase", color: muted }}>{x.k}</span><span style={{ fontSize: 15, textWrap: "pretty" }}>{x.v}</span></div>
          ))}
          {dv.dialog.recs.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: 18, borderRadius: 20, background: "var(--color-accent-100)" }}>
              <span style={{ fontWeight: 800, fontSize: 15, color: "var(--color-accent-700)" }}>Рекомендации</span>
              {dv.dialog.recs.map((r, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "24px minmax(0,1fr)", gap: 10, fontSize: 14, alignItems: "start" }}><span style={{ width: 22, height: 22, borderRadius: "50%", background: acc, color: "#fff", fontSize: 12, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span><span style={{ textWrap: "pretty" }}>{r}</span></div>
              ))}
            </div>
          )}
        </div>
      )}
      {dv.kind === "lab" && <>
        <div style={{ display: "flex", flexDirection: "column", border: "1px solid var(--color-divider)", borderRadius: 20, overflow: "hidden" }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,0.9fr) minmax(0,1fr)", gap: 8, padding: "10px 14px", fontSize: 11, letterSpacing: "0.06em", textTransform: "uppercase", color: muted, background: sf }}><span>Показатель</span><span>Результат</span><span>Норма</span></div>
          {dv.dialog.rows.map(r => (
            <div key={r.name} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,0.9fr) minmax(0,1fr)", gap: 8, padding: "12px 14px", borderTop: "1px solid var(--color-divider)", fontSize: 14, alignItems: "baseline", background: r.bad ? "var(--color-danger-100)" : "transparent" }}>
              <span style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{r.name}</span>
              <span style={{ fontWeight: 800, color: r.bad ? "var(--color-danger)" : tx }}>{r.val} {r.bad ? "↑" : ""} <span style={{ fontWeight: 400, fontSize: 12, color: muted, whiteSpace: "nowrap" }}>{r.unit}</span></span>
              <span style={{ fontSize: 13, color: muted }}>{r.ref}</span>
            </div>
          ))}
        </div>
        <span style={{ fontSize: 13, color: muted, textWrap: "pretty" }}>Результаты расшифровывает лечащий врач — покажите их на приёме.</span>
      </>}
      <div className="cab-dlg-actions">
        {dv.dialog.next && <button type="button" className="btn btn-primary" disabled={pending} onClick={() => onBook(dv.dialog.next!.href)}><span>Записаться: {dv.dialog.next.text.toLowerCase()}</span> →</button>}
        <a className="btn btn-secondary" href={`/kabinet/dokument/${dv.id}`} target="_blank" rel="noopener">Скачать PDF</a>
      </div>
    </Sheet>
  );
}

export function VisitDialog({ vv, onClose, onPay, onCancel, confirm, setConfirm, pending }: {
  vv: VisitVM; onClose: () => void; onPay: () => void; onCancel: () => void; confirm: boolean; setConfirm: (x: boolean) => void; pending: boolean;
}) {
  return (
    <Sheet label={vv.dialog.when} onClose={onClose} width={560}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <span className="cab-status" style={{ background: vv.stBg, color: vv.stFg }}>{vv.stLabel}</span>
        <Close onClose={onClose} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}><span className="cab-dlg-h">{vv.dialog.when}</span><span style={{ fontSize: 15, color: "var(--color-neutral-800)" }}>{vv.dialog.line}</span></div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {vv.dialog.rows.map(r => (
          <div key={r.k} style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "10px 0", borderBottom: "1px solid var(--color-divider)", fontSize: 14 }}><span style={{ color: muted, flex: "none" }}>{r.k}</span><span style={{ fontWeight: 600, textAlign: "right", minWidth: 0 }}>{r.v}</span></div>
        ))}
      </div>
      {vv.dialog.prep && <div style={{ background: sf, borderRadius: 18, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 4 }}><span style={{ fontWeight: 800, fontSize: 14 }}>Подготовка</span><span style={{ fontSize: 14, textWrap: "pretty" }}>{vv.dialog.prep}</span></div>}
      {!confirm && vv.kind === "up" && (
        <div className="cab-dlg-actions">
          {!vv.paid && vv.payable && <button type="button" className="btn btn-primary" disabled={pending} onClick={onPay}>Оплатить {vv.prepay}</button>}
          {vv.rescheduleHref && <Link className="btn btn-secondary" href={vv.rescheduleHref}>Перенести</Link>}
          {vv.canCancel && <button type="button" className="btn btn-secondary" onClick={() => setConfirm(true)} style={{ color: "var(--color-danger)" }}>Отменить запись</button>}
        </div>
      )}
      {confirm && (
        <div style={{ background: "var(--color-danger-100)", borderRadius: 20, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
          <span style={{ fontWeight: 800, fontSize: 16 }}>Отменить запись?</span>
          <span style={{ fontSize: 14, textWrap: "pretty" }}>{vv.dialog.cancelText}</span>
          <div className="cab-dlg-actions">
            <button type="button" className="btn" disabled={pending} onClick={onCancel} style={{ background: "var(--color-danger)", color: "#fff" }}>Да, отменить</button>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirm(false)} style={{ background: "#fff" }}>Оставить</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
