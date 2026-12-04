"use client";
// Главная сайта по макетам Main (десктоп) и M-Main (телефон). Одна разметка на
// обе ширины: раскладку переключают классы из app.css (.only-mobile, .home-*).
// На телефоне у главной три режима (data-mode): обзор специальностей, результаты
// поиска и список врачей одной специальности (?spec=…).
import { useState } from "react";
import Link from "next/link";
import { rub } from "@/lib/format";
import { filterDoctors, specNames, specLabel, doctorsWord, type HomeDoctor, type Specialty } from "@/lib/home/specialties";
import { SPEC_ICON_PATHS, IconPath, ArrowIcon, BackIcon, SearchIcon, DocIcon, FlaskIcon } from "./icons";

export type HomePatient = {
  firstName: string;
  next: { who: string | null; when: string; line: string; payLabel: string; rescheduleHref: string | null } | null;
  docs: { count: number; label: string; titles: string } | null;
};

const tx = "var(--color-text)";
const acc = "var(--color-accent)";
const muted = "var(--color-neutral-700)";
const kicker: React.CSSProperties = { fontSize: 12, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 700 };
const h2: React.CSSProperties = { margin: 0, fontSize: "clamp(24px, 2.4vw, 30px)", letterSpacing: "-0.02em", fontWeight: 800 };
const LIMIT = 6;
const STEPS = [
  ["Выберите врача и время", "Свободные окна видны на неделю вперёд."],
  ["Подтвердите номер", "Код придёт по СМС или звонком, без регистрации."],
  ["Внесите предоплату 400 ₽", "Картой или по СБП. Сумма зачтётся в приём."],
] as const;
const prefersReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: prefersReduced() ? "auto" : "smooth", block: "start" });

export function HomeView({ doctors, specs, spec, reschedule, patient, labGroups }: {
  doctors: HomeDoctor[]; specs: Specialty[]; spec: string | null; reschedule: string | null;
  patient: HomePatient | null; labGroups: { id: string; label: string }[];
}) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState(spec ?? "Все");
  const [showAll, setShowAll] = useState(false);
  const needle = q.trim();
  const mode = spec ? "spec" : needle ? "search" : "browse";
  const res = filterDoctors(doctors, filter, q);
  // Десктоп показывает первые шесть врачей, пока не попросят всех; поиск и фильтр — всё найденное.
  const limited = !showAll && !needle && filter === "Все" && !spec && res.length > LIMIT;
  const keep = (extra: string) => {
    const p = new URLSearchParams(extra);
    if (reschedule) p.set("perenos", reschedule);
    const s = p.toString();
    return s ? `/?${s}` : "/";
  };
  const doctorHref = (id: number) => `/vrach/${id}${reschedule ? `?perenos=${reschedule}` : ""}`;
  const specHref = (name: string) => keep(`spec=${encodeURIComponent(name)}`);
  // Десктоп: карточка специальности ставит фильтр и прокручивает к врачам без перехода.
  // Телефон: обычная ссылка на список врачей специальности.
  const pickSpec = (e: React.MouseEvent, name: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !window.matchMedia("(min-width: 768px)").matches) return;
    e.preventDefault();
    setFilter(name); setShowAll(false); setQ("");
    window.history.replaceState(null, "", specHref(name));
    scrollToId("doctors");
  };
  const pickFilter = (name: string) => {
    setFilter(name); setShowAll(false);
    window.history.replaceState(null, "", name === "Все" ? keep("") : specHref(name));
  };
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    (e.currentTarget.elements.namedItem("q") as HTMLInputElement | null)?.blur();
    scrollToId("doctors");
  };
  const list = limited ? res.slice(0, LIMIT) : res;
  const filters = ["Все", ...specNames(doctors)];

  return (
    <main className="home" data-mode={mode} style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      {/* Первый экран: вопрос, поиск, «К врачу» / «Сдать анализы»; справа — запись или как она проходит. */}
      <section className={`home-hero ${patient ? "is-authed" : "is-guest"}`}>
        <div style={{ display: "flex", flexDirection: "column", gap: 28, maxWidth: 600, minWidth: 0 }}>
          {reschedule && (
            <div role="status" style={{ alignSelf: "flex-start", padding: "10px 16px", borderRadius: 16, background: "var(--color-accent-100)", color: "var(--color-accent-800)", fontSize: 14, fontWeight: 600 }}>
              Перенос записи: выберите врача и новое время. Предоплата перейдёт на новую запись.
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h1 className={`home-h1${patient ? " is-authed" : ""}`}>
              {patient
                ? <><span className="only-desktop">Здравствуйте, {patient.firstName}. К кому записать?</span><span className="only-mobile">Новая запись</span></>
                : "К кому вы хотите записаться?"}
            </h1>
            <p className={patient ? "only-desktop" : undefined} style={{ margin: 0, fontSize: "clamp(15px, 1.4vw, 18px)", lineHeight: 1.5, color: "var(--color-neutral-800)", textWrap: "pretty" }}>
              Выберите специальность или найдите врача по фамилии. Свободное время покажем сразу, без звонка в регистратуру.
            </p>
          </div>
          <form role="search" onSubmit={submit} className="home-search" style={{ display: "flex", alignItems: "center", gap: 6, borderRadius: 999, background: "var(--color-surface)", padding: "5px 5px 5px 18px", boxShadow: "inset 0 0 0 1px rgba(15,27,45,0.04)" }}>
            <SearchIcon stroke="var(--color-neutral-700)" style={{ flex: "none" }} />
            <label htmlFor="home-q" className="sr-only">Поиск врача по фамилии или услуге</label>
            <input id="home-q" name="q" type="search" className="home-search-input" value={q} onChange={e => setQ(e.target.value)}
              placeholder="Фамилия врача или услуга" autoComplete="off" enterKeyHint="search" />
            <button type="submit" aria-label="Найти" className="home-search-go"><ArrowIcon size={20} /></button>
          </form>
          <div className="home-actions home-browse" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <a href="#doctors" className="home-pill only-desktop"><IconPath d={SPEC_ICON_PATHS.steth} stroke={acc} />К врачу</a>
            <a href="#specs" className="home-pill only-mobile"><IconPath d={SPEC_ICON_PATHS.steth} size={18} stroke={acc} />К врачу</a>
            <a href="#analizy" className="home-pill"><FlaskIcon size={18} stroke={acc} /><span className="only-desktop">Сдать анализы</span><span className="only-mobile">Анализы</span></a>
          </div>
        </div>

        {patient ? <PatientAside patient={patient} /> : (
          <div className="home-aside only-desktop" style={{ gap: 18, background: "var(--color-surface)", borderRadius: 28, padding: "clamp(20px, 2.5vw, 32px)" }}>
            <span style={{ ...kicker, color: acc }}>Как проходит запись</span>
            {STEPS.map(([t, s], i) => (
              <div key={t} style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
                <span aria-hidden="true" style={{ fontWeight: 800, fontSize: 26, lineHeight: 1, color: "var(--color-accent-300)", flex: "none", width: 36 }}>{String(i + 1).padStart(2, "0")}</span>
                <span style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={{ fontWeight: 700, fontSize: 15 }}>{t}</span><span style={{ fontSize: 13, color: muted }}>{s}</span></span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Специальности: десктоп — ставит фильтр у врачей, телефон — открывает список специальности. */}
      <section id="specs" className="home-browse spec-section" style={{ padding: "8px var(--page-x) clamp(40px, 5vw, 64px)", display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <h2 style={h2}>Специальности</h2>
          <span className="only-desktop" style={{ fontSize: 14, color: muted }}>{specs.length} направлений · {doctorsWord(doctors.length)}</span>
        </div>
        <div className="spec-grid">
          {specs.map(s => (
            <Link key={s.name} href={specHref(s.name)} onClick={e => pickSpec(e, s.name)} className="spec-card">
              <span className="spec-icon" aria-hidden="true"><IconPath d={SPEC_ICON_PATHS[s.icon]} size={22} /></span>
              <span style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: "auto" }}>
                <span className="spec-name">{s.label}</span>
                <span className="only-desktop" style={{ fontSize: 13, color: muted }}>{s.meta}</span>
                <span className="only-mobile" style={{ fontSize: 12, color: muted }}>{s.count}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Анализы: направления из каталога, каталог и пакеты. */}
      <section id="analizy" className="home-browse" style={{ padding: "0 var(--page-x) clamp(32px, 5vw, 64px)" }}>
        <div className="only-desktop" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(380px, 100%), 1fr))", borderRadius: 28, overflow: "hidden", background: acc, color: "#fff" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 18, padding: "clamp(24px, 3vw, 40px)" }}>
            <span style={{ ...kicker, color: "var(--color-accent-300)" }}>Анализы</span>
            <h2 style={{ margin: 0, fontSize: "clamp(26px, 2.6vw, 34px)", letterSpacing: "-0.02em", fontWeight: 800, lineHeight: 1.08, textWrap: "balance" }}>Сдать анализы без направления</h2>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: "var(--color-accent-200)", textWrap: "pretty", maxWidth: 460 }}>Более 1 000 исследований и готовые пакеты. Выберите нужное, оплатите онлайн и приходите в удобное время. Часть анализов можно сдать на дому.</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 6 }}>
              <Link href="/analizy" className="home-chip-link" style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 48, padding: "0 22px", borderRadius: 999, background: "#fff", color: acc, fontWeight: 700, fontSize: 15 }}>Каталог анализов <ArrowIcon /></Link>
              <Link href="/analizy?kind=complex" className="home-chip-link" style={{ display: "inline-flex", alignItems: "center", minHeight: 48, padding: "0 22px", borderRadius: 999, border: "1.5px solid rgba(255,255,255,0.45)", color: "#fff", fontWeight: 700, fontSize: 15, boxSizing: "border-box" }}>Пакеты обследований</Link>
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignContent: "flex-start", padding: "clamp(24px, 3vw, 40px)", background: "rgba(255,255,255,0.08)" }}>
            <span style={{ width: "100%", fontSize: 13, color: "var(--color-accent-200)", marginBottom: 4 }}>Популярные направления</span>
            {labGroups.map(g => (
              <Link key={g.id} href={`/analizy?group=${g.id}`} className="home-chip-link" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 16px", borderRadius: 999, background: "rgba(255,255,255,0.12)", color: "#fff", fontWeight: 600, fontSize: 14, whiteSpace: "nowrap" }}>{g.label}</Link>
            ))}
          </div>
        </div>
        <div className="only-mobile" style={{ display: "flex", flexDirection: "column", gap: 14, padding: "22px 20px", borderRadius: 24, background: acc, color: "#fff" }}>
          <span style={{ ...kicker, color: "var(--color-accent-300)" }}>Анализы</span>
          <h2 style={{ margin: 0, fontSize: 24, letterSpacing: "-0.02em", fontWeight: 800, lineHeight: 1.1, textWrap: "balance" }}>Сдать анализы без направления</h2>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: "var(--color-accent-200)", textWrap: "pretty" }}>Более 1 000 исследований и готовые пакеты. Часть анализов можно сдать на дому.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {labGroups.slice(0, 5).map(g => (
              <Link key={g.id} href={`/analizy?group=${g.id}`} className="home-chip-link" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 14px", borderRadius: 999, background: "rgba(255,255,255,0.14)", color: "#fff", fontWeight: 600, fontSize: 13, whiteSpace: "nowrap" }}>{g.label}</Link>
            ))}
          </div>
          <Link href="/analizy" className="home-chip-link" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, borderRadius: 999, background: "#fff", color: acc, fontWeight: 700, fontSize: 15, marginTop: 4 }}>Каталог анализов <ArrowIcon /></Link>
          <Link href="/analizy?kind=complex" className="home-chip-link" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 48, borderRadius: 999, border: "1.5px solid rgba(255,255,255,0.45)", color: "#fff", fontWeight: 700, fontSize: 15, boxSizing: "border-box" }}>Пакеты обследований</Link>
        </div>
      </section>

      {/* Врачи: десктоп — всегда, телефон — в поиске и в списке специальности. */}
      <section id="doctors" className="home-doctors" style={{ padding: "clamp(8px, 3vw, 32px) var(--page-x) clamp(40px, 5vw, 72px)", display: "flex", flexDirection: "column", gap: 24, scrollMarginTop: 16 }}>
        {spec && (
          <div className="only-mobile" style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Link href={keep("")} aria-label="Назад к специальностям" style={{ width: 44, height: 44, borderRadius: "50%", background: "var(--color-surface)", color: tx, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}><BackIcon /></Link>
            <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <h2 style={{ ...h2, fontSize: 24 }}>{specLabel(spec)}</h2>
              <span style={{ fontSize: 13, color: muted }}>{doctorsWord(res.length)} · время по Челябинску</span>
            </div>
          </div>
        )}
        {reschedule && spec && <span className="only-mobile" style={{ fontSize: 14, color: "var(--color-accent-800)", fontWeight: 600 }}>Перенос записи: выберите врача и новое время.</span>}
        <div className={spec ? "only-desktop" : undefined} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <h2 style={h2}>
            <span className="only-desktop">Врачи</span>
            <span className="only-mobile">{needle ? `Найдено: ${doctorsWord(res.length)}` : "Врачи"}</span>
          </h2>
          <div role="group" aria-label="Специальность" className="only-desktop" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {filters.map(f => {
              const on = filter === f;
              return (
                <button key={f} type="button" aria-pressed={on} onClick={() => pickFilter(f)} style={{ font: "inherit", fontSize: 14, fontWeight: 600, padding: "0 16px", cursor: "pointer", borderRadius: 999, minHeight: 44,
                  border: `1px solid ${on ? tx : "rgba(15,27,45,0.18)"}`, background: on ? tx : "#fff", color: on ? "#fff" : tx }}>{f === "Все" ? f : specLabel(f)}</button>
              );
            })}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid var(--color-divider)" }}>
          {res.length === 0 && (
            <div role="status" style={{ padding: "24px 0", display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontWeight: 800, fontSize: 20 }}>Никого не нашли</span>
              <span style={{ color: muted }}>Проверьте написание фамилии или выберите специальность.</span>
            </div>
          )}
          {list.map(d => <DoctorRow key={d.id} d={d} href={doctorHref(d.id)} />)}
        </div>
        {limited && (
          <button type="button" onClick={() => setShowAll(true)} className="only-desktop" style={{ alignSelf: "center", font: "inherit", fontWeight: 700, fontSize: 15, borderRadius: 999, border: `1.5px solid ${acc}`, color: acc, background: "#fff", padding: "12px 28px", minHeight: 48, cursor: "pointer" }}>
            Показать всех {doctorsWord(res.length)}
          </button>
        )}
      </section>

      {!patient && (
        <section className="home-browse only-mobile" style={{ display: "flex", flexDirection: "column", gap: 14, padding: "28px 20px 8px", marginTop: 0, background: "var(--color-neutral-100)" }}>
          <h2 style={{ margin: 0, fontSize: 20, letterSpacing: "-0.02em", fontWeight: 800 }}>Как проходит запись</h2>
          {STEPS.map(([t, s], i) => (
            <div key={t} style={{ display: "flex", gap: 12, alignItems: "flex-start", paddingBottom: i === STEPS.length - 1 ? 20 : 0 }}>
              <span aria-hidden="true" style={{ fontWeight: 800, fontSize: 22, lineHeight: 1.1, color: "var(--color-accent-300)", flex: "none", width: 32 }}>{String(i + 1).padStart(2, "0")}</span>
              <span style={{ display: "flex", flexDirection: "column", gap: 1 }}><span style={{ fontWeight: 700, fontSize: 15 }}>{t}</span><span style={{ fontSize: 13, color: muted }}>{s}</span></span>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}

function DoctorRow({ d, href }: { d: HomeDoctor; href: string }) {
  const [first, second] = d.services;
  const extra = second ? `${second.name} — ${rub(second.priceKopecks)}` : d.hasGroup ? "Есть приём «при наборе группы»" : "";
  const none = d.nearestAt == null;
  return (
    <Link href={href} className="doc-row">
      <span aria-hidden="true" style={{ width: 56, height: 56, flex: "none", borderRadius: "50%", background: "var(--color-accent-200)", color: acc, fontWeight: 800, fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {(d.surname[0] ?? "") + (d.given[0] ?? "")}
      </span>
      <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 220px", minWidth: 0 }}>
        <span style={{ fontWeight: 800, fontSize: 17 }}>{d.surname} <span style={{ fontWeight: 500, color: "var(--color-neutral-800)" }}>{d.given}</span></span>
        <span style={{ fontSize: 13, color: acc, fontWeight: 600 }}>{d.spec}</span>
      </span>
      {first && (
        <span style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 14, color: "var(--color-neutral-800)", flex: "1 1 240px", minWidth: 0 }}>
          <span>{first.name} · <b style={{ color: tx }}>{rub(first.priceKopecks)}</b></span>
          {extra && <span style={{ fontSize: 13, color: muted }}>{extra}</span>}
        </span>
      )}
      <span style={{ display: "flex", alignItems: "center", gap: 12, marginLeft: "auto", minHeight: 44 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: none ? muted : acc, background: none ? "var(--color-neutral-200)" : "var(--color-accent-100)", borderRadius: 999, padding: "10px 14px", whiteSpace: "nowrap" }}>{d.nearest}</span>
        <span style={{ fontWeight: 700, fontSize: 14, color: acc, whiteSpace: "nowrap" }}>Записаться →</span>
      </span>
    </Link>
  );
}

function PatientAside({ patient }: { patient: HomePatient }) {
  const { next, docs } = patient;
  return (
    <div className="home-aside">
      <span className="only-mobile" style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>Здравствуйте, {patient.firstName}</span>
      {next ? (
        <div className="home-next">
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.85 }}>Ближайший приём{next.who ? ` · ${next.who}` : ""}</span>
            <span style={{ fontSize: 12, fontWeight: 700, padding: "5px 10px", borderRadius: 999, background: "rgba(255,255,255,0.16)", whiteSpace: "nowrap" }}>{next.payLabel}</span>
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span className="home-next-when">{next.when}</span>
            <span style={{ fontSize: 15, opacity: 0.92 }}>{next.line}</span>
          </span>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/kabinet?tab=visits" className="home-next-btn home-next-more" aria-label={`Подробнее о записи ${next.when}`}>Подробнее</Link>
            {next.rescheduleHref && <Link href={next.rescheduleHref} className="home-next-btn home-next-move">Перенести</Link>}
          </span>
        </div>
      ) : (
        <Link href="/kabinet?tab=visits" className="home-docs">
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
            <span style={{ fontWeight: 700, fontSize: 15 }}>Предстоящих записей нет</span>
            <span style={{ fontSize: 13, color: muted }}>Прошедшие приёмы и отмены — в разделе «Записи»</span>
          </span>
          <ArrowIcon stroke={acc} />
        </Link>
      )}
      {docs && (
        <Link href="/kabinet?tab=docs" className="home-docs">
          <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 12, background: "#fff", color: acc, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}><DocIcon /></span>
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
            <span style={{ fontWeight: 700, fontSize: 15 }}>{docs.label}</span>
            <span style={{ fontSize: 13, color: muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{docs.titles}</span>
          </span>
          <span aria-hidden="true" style={{ minWidth: 22, height: 22, padding: "0 6px", boxSizing: "border-box", borderRadius: 999, background: "var(--color-danger)", color: "#fff", fontSize: 12, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{docs.count}</span>
        </Link>
      )}
    </div>
  );
}
