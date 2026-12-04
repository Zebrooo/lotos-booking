import { notFound } from "next/navigation";
import { app } from "@/lib/app";
import { appConfig } from "@/lib/config";
import { getBookingView } from "@/lib/queries/booking-view";
import { localDay } from "@/domain/time";
import { rub, nearestLabel, shortName } from "@/lib/format";
import { Stepper, Main } from "@/components/site/stepper";
import { StickyBar } from "@/components/booking/sticky-bar";
import { fakePayAction } from "./actions";
import { isLive } from "@/lib/demo";

// Имитация страницы банка-эквайера — как в прототипе, вёрстка по макету M-Pay.
// Только при заглушке платежей и вне production; в бою сюда ведёт ссылка
// настоящего банка. Способ оплаты переключается без JS (радио + :has в app.css),
// поля карты заполнены тестовыми значениями и не отправляются.
const METHODS = [
  { k: "sbp", title: "СБП", sub: "Через приложение банка", icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h-3zM20 14v6h-3" },
  { k: "card", title: "Картой", sub: "Visa, Mastercard, Мир", icon: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M7 15h4" },
];
const lbl: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: "var(--color-neutral-800)" };
const inp: React.CSSProperties = { minHeight: 50, fontSize: 17, letterSpacing: "0.04em", minWidth: 0 };

export default async function FakeBank(props: PageProps<"/dev/oplata/[externalId]">) {
  const { externalId } = await props.params;
  const { sql, adapters } = app();
  if (adapters.payment.name !== "fake" || isLive()) notFound();
  const [p] = await sql<{ amountKopecks: number; status: string; token: string | null }[]>`select p.amount_kopecks, p.status, b.token
    from payments p left join bookings b on b.id = p.booking_id where p.provider = 'fake' and p.external_id = ${externalId}`;
  if (!p) notFound();
  const { clinic } = appConfig(process.env, { strict: false });
  const v = p.token ? await getBookingView(sql, adapters.clock, p.token) : null;
  const today = localDay(adapters.clock.now());
  const when = v ? nearestLabel(v.startsAt, today) : "";
  const amount = rub(p.amountKopecks);
  return (
    <>
      <Stepper step={3} firstLabel={v?.isLab ? "Анализы" : "Врач"} backHref={p.token ? `/zapis/${p.token}` : "/"} />
      <Main>
        <section className="fakepay" style={{ maxWidth: 560, display: "flex", flexDirection: "column", gap: 20 }}>
          <span style={{ fontSize: 12, color: "var(--color-neutral-700)" }}>Страница банка-эквайера · имитация · {clinic.legalName}</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: 20, borderRadius: 24, background: "var(--color-accent)", color: "#fff" }}>
            <span style={{ fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.85 }}>Предоплата{v ? ` · запись № ${v.id}` : ""}</span>
            <span style={{ fontWeight: 800, fontSize: 40, lineHeight: 1, letterSpacing: "-0.03em" }}>{amount}</span>
            {v && <span style={{ fontSize: 14, opacity: 0.92 }}>Засчитается в стоимость {v.isLab ? "визита" : "приёма"} {rub(v.priceKopecks)}. Остаток {rub(v.priceKopecks - p.amountKopecks)} — в клинике.</span>}
            {v && <span style={{ fontSize: 13, marginTop: 8, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.25)" }}>{when.charAt(0).toUpperCase() + when.slice(1)} · {v.service.title} · {v.isLab ? v.doctor.title : shortName(v.doctor.title)}</span>}
          </div>

          {p.status === "created" ? (
            <form action={fakePayAction.bind(null, externalId)} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                <legend className="flow-kicker" style={{ padding: 0, marginBottom: 10 }}>Способ оплаты</legend>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
                  {METHODS.map((m, i) => (
                    <label key={m.k} htmlFor={`m-${m.k}`} className="fp-method" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10, padding: 14, minHeight: 92, borderRadius: 18, cursor: "pointer" }}>
                      <input type="radio" id={`m-${m.k}`} name="method" value={m.k} defaultChecked={i === 0} />
                      <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 12, background: "#fff", color: "var(--color-accent)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 0 1px rgba(15,27,45,0.08)" }}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={m.icon} /></svg>
                      </span>
                      <span style={{ display: "flex", flexDirection: "column", gap: 1 }}><span style={{ fontWeight: 800, fontSize: 15 }}>{m.title}</span><span style={{ fontSize: 12, color: "var(--color-neutral-700)" }}>{m.sub}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="fp-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="field" style={{ display: "flex", flexDirection: "column", gap: 6 }}><label htmlFor="fp-pan" style={lbl}>Номер карты</label><input id="fp-pan" className="input" value="2200 0000 0000 4417" readOnly style={inp} /></div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>
                  <div className="field" style={{ display: "flex", flexDirection: "column", gap: 6 }}><label htmlFor="fp-exp" style={lbl}>Срок</label><input id="fp-exp" className="input" value="09/29" readOnly style={inp} /></div>
                  <div className="field" style={{ display: "flex", flexDirection: "column", gap: 6 }}><label htmlFor="fp-cvc" style={lbl}>CVC</label><input id="fp-cvc" className="input" value="•••" readOnly style={inp} /></div>
                </div>
              </div>
              <div className="fp-sbp" style={{ display: "flex", flexDirection: "column", gap: 8, padding: 16, borderRadius: 18, background: "var(--color-surface)" }}>
                <span style={{ fontWeight: 700, fontSize: 15 }}>Оплата через приложение банка</span>
                <span style={{ fontSize: 14, color: "var(--color-neutral-800)" }}>Нажмите «Оплатить»: откроется список банков, выберите свой и подтвердите перевод {amount} в приложении.</span>
              </div>

              <div style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, color: "var(--color-neutral-700)", lineHeight: 1.4 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                <span>Платёж принимает ЮKassa, данные карты в клинику не передаются. Кассовый чек на предоплату придёт в СМС и на почту, если укажете её.</span>
              </div>

              <StickyBar>
                <button type="submit" className="btn btn-primary flow-cta">
                  <span className="fp-sbp" style={{ display: "inline" }}>Оплатить {amount} через СБП</span>
                  <span className="fp-card" style={{ display: "inline" }}>Оплатить {amount}</span>
                </button>
                <span style={{ fontSize: 12, color: "var(--color-neutral-700)", textAlign: "center" }}>При отмене записи предоплата возвращается полностью</span>
              </StickyBar>
            </form>
          ) : <span style={{ fontWeight: 700 }}>Платёж уже обработан.</span>}
        </section>
      </Main>
    </>
  );
}
