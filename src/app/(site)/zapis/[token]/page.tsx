import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { app } from "@/lib/app";
import { getBookingView } from "@/lib/queries/booking-view";
import { loadSettings } from "@/lib/usecases/settings";
import { localDay } from "@/domain/time";
import { rub, dayLong, hhmmOf, splitName, reminderLabel, nearestLabel } from "@/lib/format";
import { first } from "@/lib/params";
import { Stepper, Main } from "@/components/site/stepper";
import { ArrivalWarning } from "@/components/booking/arrival-warning";
import { RefreshWhileWaiting } from "@/components/common/refresh";
import { bookingIcs, icsHref } from "@/lib/ics";
import { ArrowIcon, CalendarSmallIcon } from "@/components/home/icons";
import { payNowAction } from "./actions";

export default async function Done(props: PageProps<"/zapis/[token]">) {
  const { token } = await props.params;
  const sp = await props.searchParams;
  const { sql, adapters, config } = app();
  const v = await getBookingView(sql, adapters.clock, token);
  if (!v) notFound();
  if (!["held", "pending", "claimed", "confirmed"].includes(v.status)) redirect(`/moya-zapis/${token}`);
  const now = adapters.clock.now();
  const today = localDay(now);
  const settings = await loadSettings(sql);
  const paid = v.status === "confirmed";
  const deadline = v.status === "held" ? v.holdUntil : v.payDeadline;
  const deadlineLabel = deadline ? `${hhmmOf(deadline)} ${dayLong(localDay(deadline), today)}` : "";
  const { surname, given } = splitName(v.doctor.title);
  const remind = reminderLabel({ now, startsAt: v.startsAt });
  const kicker = paid ? `Запись подтверждена · № ${v.id}` : v.status === "held" ? `Ждём оплату · № ${v.id}` : `Время забронировано · № ${v.id}`;
  // Плитка 2×2 по макету M-Done: услуга уже в заголовке, после оплаты её место занимает чек.
  const facts = [
    { k: "Пациент", v: v.patientName }, ...(paid ? [] : [{ k: "Услуга", v: v.service.title }]), { k: "Стоимость", v: rub(v.priceKopecks) },
    { k: "Предоплата", v: paid ? `${rub(v.prepayKopecks)} внесено` : `${rub(v.prepayKopecks)} до ${deadlineLabel}` },
    ...(paid ? [{ k: "Чек", v: "Придёт в СМС" }] : []),
    ...(v.consentPending ? [{ k: "Согласие пациента", v: "ждём по СМС" }] : []),
  ];
  const whenDay = nearestLabel(v.startsAt, today);
  const who = v.isLab ? v.doctor.title : `${surname} ${given}`;
  const { clinic } = config;
  const ics = icsHref(bookingIcs({
    uid: `booking-${v.id}@lotos`, start: v.startsAt, end: v.endsAt, now, title: `${v.service.title} · ${who}`,
    location: clinic.address, description: `Запись № ${v.id}. Приходите за ${settings.arriveEarlyMinutes} минут до приёма, возьмите паспорт.`,
    url: `${config.siteUrl}/moya-zapis/${v.token}`,
  }));

  return (
    <>
      <Stepper step={4} firstLabel={v.isLab ? "Анализы" : "Врач"} backHref={null}
        {...(v.status === "held" ? { mobile: { n: 4, label: "Оплата" } } : { done: true })} />
      <Main>
        <section className="done" style={{ display: "flex", flexDirection: "column", gap: 28, maxWidth: 900 }}>
          {v.status === "held" && v.holdUntil && <RefreshWhileWaiting untilIso={v.holdUntil.toISOString()} />}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <span aria-hidden="true" style={{ width: 56, height: 56, borderRadius: "50%", background: v.status === "held" ? "var(--color-accent-100)" : "var(--color-success-100)", color: v.status === "held" ? "var(--color-accent)" : "var(--color-success)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {v.status === "held"
                ? <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                : <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>}
            </span>
            <span style={{ fontSize: 12, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 700, color: v.status === "held" ? "var(--color-accent-700)" : "var(--color-success)" }}>{first(sp.pereneseno) ? `Запись перенесена · № ${v.id}` : kicker}</span>
            <h1 className="done-h1" style={{ margin: 0, fontSize: "var(--h1-size)", lineHeight: 1.02, letterSpacing: "-0.03em", textWrap: "balance" }}>{whenDay.charAt(0).toUpperCase() + whenDay.slice(1)}</h1>
            <span style={{ fontSize: 16 }}>{v.service.title} · {v.isLab ? v.doctor.title : `${surname} ${given}, ${(v.doctor.specialty ?? "").toLowerCase()}`}</span>
          </div>
          {!paid && v.canPay && (
            <div style={{ border: "1px solid var(--color-neutral-300)", padding: 18, display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", alignItems: "center", borderRadius: 24 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 520 }}>
                <span style={{ fontWeight: 800, fontSize: 18 }}>Внесите {rub(v.prepayKopecks)} до {deadlineLabel}</span>
                <span style={{ fontSize: 14, textWrap: "pretty" }}>{v.status === "held" ? "Картой или по СБП. Если не оплатить в срок, время освободится для других пациентов." : "Наличными в регистратуре или картой по ссылке из СМС. Если не оплатить в срок, время освободится для других пациентов."}</span>
                {first(sp.oplata) === "oshibka" && <span style={{ fontSize: 13, fontWeight: 600, color: "var(--color-danger)" }}>Не удалось перейти к оплате. Попробуйте ещё раз через минуту.</span>}
              </div>
              <form action={payNowAction.bind(null, v.token, `/zapis/${v.token}`)}>
                <button className="btn btn-primary" style={{ padding: "12px 16px", justifyContent: "space-between", minWidth: 200 }}>Оплатить сейчас<span>→</span></button>
              </form>
            </div>
          )}
          <ArrivalWarning minutes={settings.arriveEarlyMinutes} restLabel={rub(v.priceKopecks - v.prepayKopecks)} address={clinic.address} />
          <div className="done-facts">
            {facts.map(x => (
              <div key={x.k} className="done-fact" style={{ background: "var(--color-bg)", padding: 14, display: "flex", flexDirection: "column", gap: 4, border: "1px solid var(--color-divider)", borderRadius: 24 }}>
                <span style={{ fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-neutral-700)" }}>{x.k}</span>
                <span style={{ fontWeight: 800, fontSize: 17 }}>{x.v}</span>
              </div>
            ))}
          </div>
          {v.items.length > 0 && <div style={{ fontSize: 14, lineHeight: 1.6 }}><strong>Состав:</strong> {v.items.map(item => item.title).join(", ")}</div>}
          <div className="done-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href={`/moya-zapis/${v.token}`} className="btn btn-primary flow-cta done-main" style={{ minWidth: 220 }}>Моя запись<ArrowIcon /></Link>
            <div className="done-sub" style={{ display: "flex", gap: 8 }}>
              <a href={ics} download={`zapis-${v.id}.ics`} className="btn btn-secondary done-btn"><CalendarSmallIcon size={16} width={2.2} />В календарь</a>
              <Link href="/" className="btn btn-secondary done-btn">Записать ещё</Link>
            </div>
          </div>
          <span style={{ fontSize: 13, lineHeight: 1.45, color: "var(--color-neutral-700)" }}>{remind ? `Напомним по СМС ${remind}. ` : ""}{v.isLab ? "Отменить запись можно" : "Отменить или перенести запись можно"} в любой момент на странице «Моя запись» — ссылка в СМС. Номер записи — идентификатор договора. <Link href="/dokumenty/predoplata">Условия договора-оферты и порядок получения его экземпляра</Link>.</span>
        </section>
      </Main>
    </>
  );
}
