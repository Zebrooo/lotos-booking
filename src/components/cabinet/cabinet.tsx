"use client";
// Личный кабинет. Все подписи приходят готовыми с сервера (cabinetViewModel);
// здесь только выбор человека, вкладки, диалоги и вызовы действий.
//
// На десктопе — лента из пяти вкладок «Обзор / Записи / Документы / Платежи / Профиль и семья».
// На телефоне вкладки переключает нижнее меню, экранов три (макеты M-Main, M-Records, M-Profile):
// документы живут блоком под записями (?tab=docs — «Записи» с прокруткой к ним),
// платежи и справка для вычета — строками в профиле (?tab=pays — «Профиль»).
import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { CabinetVM, VisitVM, DocVM } from "@/lib/cabinet/view-model";
import { cabinetTab, type CabinetTab } from "@/lib/cabinet/tabs";
import { Toast } from "@/components/common/toast";
import { DocIcon } from "@/components/home/icons";
import { plural, rub } from "@/lib/format";
import {
  payVisitAction, cancelVisitAction, markReadAction, updateAccountAction, cabinetRequestAction, bookForAction, logoutAction,
} from "@/app/(site)/kabinet/actions";
import { acc, sf, muted, kicker, h2, Chevron, PlusIcon, PeopleChips, Segmented, VisitCard, DocRow, DocCard, PayRow, SwitchRow, type Act } from "./ui";
import { DocDialog, VisitDialog } from "./dialogs";

type Tab = CabinetTab;
type Dlg = { kind: "visit" | "doc"; id: number } | null;
type Rec = "up" | "past" | "cancelled";

const MOBILE = "(max-width: 767.98px)";
/** Класс видимости панели: где она открыта — на десктопе, на телефоне или на обоих. */
const vis = (desk: boolean, mob: boolean) => (desk && mob ? "" : desk ? "only-desktop" : "only-mobile");

export function Cabinet({ vm, ownerId, initialTab = "overview", clinicPhone }: { vm: CabinetVM; ownerId: number; initialTab?: CabinetTab; clinicPhone: string }) {
  const router = useRouter();
  // Вкладка живёт в адресе (?tab=…): нижнее меню телефона и ссылки с главной открывают нужную,
  // а переключение внутри кабинета меняет адрес без перехода.
  const tab = cabinetTab(useSearchParams().get("tab")) ?? initialTab;
  const setTab = (k: Tab, push = false) => window.history[push ? "pushState" : "replaceState"](null, "", k === "overview" ? "/kabinet" : `/kabinet?tab=${k}`);
  // Что видно на телефоне: «Документы» — часть «Записей», «Платежи» — часть профиля.
  const mobTab: Tab = tab === "docs" ? "visits" : tab === "pays" ? "profile" : tab;
  const [who, setWho] = useState<string>("all");
  const [rec, setRec] = useState<Rec>("up");
  const [docType, setDocType] = useState<"all" | DocVM["kind"]>("all");
  const [dlg, setDlg] = useState<Dlg>(null);
  const [confirm, setConfirm] = useState(false);
  const [read, setRead] = useState<number[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [email, setEmail] = useState(vm.email);
  const [savedEmail, setSavedEmail] = useState(vm.email);
  const [notif, setNotif] = useState(() => Object.fromEntries(vm.notifs.map(n => [n.key, n.on])) as Record<CabinetVM["notifs"][number]["key"], boolean>);
  // Список платежей в профиле: по умолчанию раскрыт, если пришли по ?tab=pays.
  const [paysToggled, setPaysOpen] = useState<boolean | null>(null);
  const paysOpen = paysToggled ?? tab === "pays";
  const [consOpen, setConsOpen] = useState(false);
  const [pending, start] = useTransition();
  const clearToast = useCallback(() => setToast(null), []);

  // Телефон: ?tab=docs прокручивает «Записи» к документам, ?tab=pays — профиль к платежам.
  useEffect(() => {
    if (!window.matchMedia(MOBILE).matches) return;
    const id = tab === "docs" ? "cab-docs" : tab === "pays" ? "cab-pays" : null;
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  }, [tab]);

  const inWho = (x: { who: number }) => who === "all" || String(x.who) === who;
  const visits = vm.visits.filter(inWho);
  const up = visits.filter(v => v.kind === "up");
  const past = visits.filter(v => v.kind === "done").reverse();
  const canc = visits.filter(v => v.kind === "cancelled").reverse();
  const docs = vm.docs.filter(inWho).map(d => ({ ...d, isNew: d.isNew && !read.includes(d.id) }));
  const newDocs = docs.filter(d => d.isNew);
  const newN = newDocs.length;
  const pays = vm.payments.filter(inWho);
  const total = pays.reduce((a, p) => a + p.kopecks, 0);
  const nx = up[0], later = up.slice(1);
  const showRec = !!vm.recommendation && (who === "all" || who === String(ownerId));
  const list = rec === "up" ? up : rec === "past" ? past : canc;

  const run = (fn: () => Promise<void>) => start(async () => { await fn(); });
  const pay = (v: VisitVM) => run(async () => { const r = await payVisitAction(v.id); if (r?.error) { setToast(r.error); router.refresh(); } });
  const bookFor = (personId: number, href: string) => run(async () => { await bookForAction(personId, href); });
  const openVisit = (v: VisitVM) => { setDlg({ kind: "visit", id: v.id }); setConfirm(false); };
  const openDoc = (d: DocVM) => {
    if (d.proc) return;
    setDlg({ kind: "doc", id: d.id });
    if (d.isNew && !read.includes(d.id)) { setRead(r => [...r, d.id]); void markReadAction(d.id); }
  };
  /** Ко всем документам: на десктопе — вкладка, на телефоне — «Записи» (?tab=docs) с прокруткой к блоку документов. */
  const toDocs = () => {
    setDocType("all");
    if (!window.matchMedia(MOBILE).matches) return setTab("docs");
    if (tab === "docs") document.getElementById("cab-docs")?.scrollIntoView({ block: "start" });
    else setTab("docs", true);
  };
  const closeDlg = useCallback(() => { setDlg(null); setConfirm(false); }, []);
  const doCancel = (v: VisitVM) => run(async () => {
    const r = await cancelVisitAction(v.id);
    closeDlg(); setToast(r.message); router.refresh();
  });
  const requestTax = () => run(async () => { await cabinetRequestAction("tax"); router.refresh(); });
  const requestChild = () => run(async () => { await cabinetRequestAction("child"); setToast("Заявка отправлена — подтвердим в регистратуре по свидетельству о рождении"); });
  const saveEmail = () => {
    if (email.trim() === savedEmail) return;
    run(async () => {
      const r = await updateAccountAction({ email: email.trim() });
      if (r.error) setToast(r.error); else { setSavedEmail(email.trim()); setToast(email.trim() ? "Почта для чеков сохранена" : "Почта удалена"); }
    });
  };
  const toggleNotif = (key: CabinetVM["notifs"][number]["key"]) => {
    const on = notif[key];
    setNotif(s => ({ ...s, [key]: !on }));
    run(async () => { const r = await updateAccountAction({ [key]: !on }); if (r.error) { setNotif(s => ({ ...s, [key]: on })); setToast(r.error); } });
  };

  /** Действия карточки записи: главное — первым, как в макете. */
  const vRow = (v: VisitVM): Act[] => {
    const A: Act[] = [];
    if (v.kind === "up") {
      if (!v.paid && v.payable) A.push({ label: `Оплатить ${v.prepay}`, tone: "danger", run: () => pay(v) });
      else if (v.rescheduleHref) A.push({ label: "Перенести", tone: "accent", href: v.rescheduleHref });
      else A.push({ label: "Подробнее", tone: "accent", run: () => openVisit(v) });
    }
    if (v.docIds.length) {
      const d = vm.docs.find(x => x.id === v.docIds[0]);
      A.push({ label: v.docIds.length > 1 ? `Документы · ${v.docIds.length}` : "Документ", tone: "accent", run: v.docIds.length > 1 || !d ? toDocs : () => openDoc(d) });
    }
    if (v.kind !== "up" && v.bookAgainHref) { const href = v.bookAgainHref; A.push({ label: "Записаться снова", tone: "accent", run: () => bookFor(v.who, href) }); }
    return A;
  };

  const dv = dlg?.kind === "doc" ? vm.docs.find(d => d.id === dlg.id) : undefined;
  const vv = dlg?.kind === "visit" ? vm.visits.find(v => v.id === dlg.id) : undefined;
  const people = vm.people.length > 2 ? vm.people : [];
  const owner = vm.family.find(f => f.isOwner) ?? vm.family[0];
  const telHref = `tel:${clinicPhone.replace(/[^\d+]/g, "")}`;
  const ownerPhone = vm.profileRows.find(r => r.k === "Телефон")?.v ?? "";
  const ownerDob = vm.profileRows.find(r => r.k === "Дата рождения")?.v ?? "";

  const docList = docs.length > 0 && (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {docs.map(d => <DocRow key={d.id} d={d} onOpen={() => openDoc(d)} />)}
    </div>
  );

  return (
    <section className="cab" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Десктоп: приветствие, выбор человека и лента вкладок. */}
      <div className="only-desktop" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "16px 24px", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={kicker}>Личный кабинет</span>
            <h1 style={{ margin: 0, fontSize: "var(--h2-size)", lineHeight: 1.02, letterSpacing: "-0.03em" }}>{vm.greeting}</h1>
          </div>
          {people.length > 0 && <PeopleChips people={people} who={who} onPick={setWho} />}
        </div>
        <div role="tablist" aria-label="Разделы кабинета" className="cab-tabs">
          {([["overview", "Обзор", 0], ["visits", "Записи", 0], ["docs", "Документы", newN], ["pays", "Платежи", 0], ["profile", "Профиль и семья", 0]] as const).map(([k, l, n]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {l}{n > 0 && <span className="cab-badge" aria-label={`${n} ${plural(n, "новый", "новых", "новых")}`}>{n}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* ——— Обзор ——— */}
      {tab === "overview" && (
        <div className="cab-panel">
          <h1 className="only-mobile cab-m-h" style={{ fontSize: 22 }}>{vm.greeting}</h1>
          <div className="cab-ov">
            {nx ? (
              <div className="home-next cab-next">
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.85 }}>Ближайший приём · {nx.whoName}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, padding: "5px 10px", borderRadius: 999, background: "rgba(255,255,255,0.16)" }}>{nx.paid || nx.payable ? nx.payLabel : nx.stLabel}</span>
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span className="home-next-when">{nx.nextWhen}</span>
                  <span style={{ fontSize: 15, opacity: 0.92, textWrap: "pretty" }}>{nx.overviewLine}</span>
                </span>
                <span style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: "auto" }}>
                  {!nx.paid && nx.payable && <button type="button" className="cab-wbtn is-solid" onClick={() => pay(nx)} disabled={pending}>Оплатить {nx.prepay}</button>}
                  <button type="button" className={`cab-wbtn ${!nx.paid && nx.payable ? "is-line" : "is-solid"}`} onClick={() => openVisit(nx)}>Подробнее</button>
                  {nx.rescheduleHref && <Link href={nx.rescheduleHref} className="cab-wbtn is-line">Перенести</Link>}
                </span>
              </div>
            ) : (
              <div className="cab-card" style={{ background: sf, border: 0, justifyContent: "center" }}>
                <span style={{ fontWeight: 800, fontSize: 22, letterSpacing: "-0.02em" }}>Предстоящих приёмов нет</span>
                <Link href="/" className="btn btn-primary" style={{ alignSelf: "flex-start" }}>Записаться к врачу →</Link>
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
              {later.filter(v => !v.paid && v.payable).map(v => (
                <div key={v.id} className="cab-card" style={{ background: "var(--color-danger-100)", border: 0, gap: 6 }}>
                  <span style={{ ...kicker, color: "var(--color-danger)" }}>Ждёт оплаты до {v.deadline}</span>
                  <span style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.2 }}>{v.nextWhen}</span>
                  <span style={{ fontSize: 14, color: "var(--color-neutral-800)" }}>{v.pendingLine}</span>
                  <span style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
                    <button type="button" className="btn btn-primary cab-btn" onClick={() => pay(v)} disabled={pending}>Оплатить {v.prepay}</button>
                    <button type="button" className="btn btn-secondary cab-btn" onClick={() => openVisit(v)} style={{ background: "#fff" }}>Подробнее</button>
                  </span>
                </div>
              ))}
              {later.some(v => v.paid || !v.payable) && (
                <div className="cab-card">
                  <span style={kicker}>Дальше в плане</span>
                  {later.filter(v => v.paid || !v.payable).map(v => (
                    <button key={v.id} type="button" className="cab-row" onClick={() => openVisit(v)}>
                      <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
                        <span style={{ fontWeight: 800, fontSize: 15 }}>{v.laterWhen}</span>
                        <span style={{ fontSize: 13, color: "var(--color-neutral-800)" }}>{v.pendingLine}</span>
                      </span>
                      <Chevron />
                    </button>
                  ))}
                </div>
              )}
              {docs.filter(d => d.proc).map(d => (
                <div key={d.id} className="cab-card" style={{ background: sf, border: 0, gap: 4 }}>
                  <span style={kicker}>Результат готовится</span>
                  <span style={{ fontWeight: 800, fontSize: 16 }}>{d.title}</span>
                  <span style={{ fontSize: 14, color: "var(--color-neutral-800)" }}>Будет готов {d.processingWhen} — пришлём СМС</span>
                </div>
              ))}
            </div>
          </div>

          <div className="cab-ov-2">
            {/* Телефон: одна строка «N новых документов», как на главной. */}
            {newN > 0 && (
              <button type="button" className="cab-row only-mobile" onClick={toDocs}>
                <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 12, background: "#fff", color: acc, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}><DocIcon /></span>
                <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{newN} {plural(newN, "новый документ", "новых документа", "новых документов")}</span>
                  <span style={{ fontSize: 13, color: muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{newDocs.map(d => d.title).join(" · ")}</span>
                </span>
                <span aria-hidden="true" className="cab-badge" style={{ minWidth: 22, height: 22, fontSize: 12 }}>{newN}</span>
              </button>
            )}
            <div className="cab-card only-desktop">
              <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <h2 style={h2}>Новые документы</h2>
                <button type="button" className="cab-link" onClick={toDocs}>Все →</button>
              </span>
              {newDocs.map(d => <DocRow key={d.id} d={d} onOpen={() => openDoc(d)} />)}
              {newN === 0 && <span style={{ fontSize: 14, color: muted }}>Все документы просмотрены.</span>}
            </div>
            {showRec && vm.recommendation && (
              <div className="cab-card" style={{ background: sf, border: 0 }}>
                <span style={kicker}>Рекомендация врача</span>
                <span style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.25, textWrap: "pretty" }}>{vm.recommendation.text}</span>
                <span style={{ fontSize: 13, color: "var(--color-neutral-800)" }}>{vm.recommendation.who}</span>
                <button type="button" className="btn btn-primary cab-btn" onClick={() => bookFor(ownerId, vm.recommendation!.href)} disabled={pending} style={{ alignSelf: "flex-start", marginTop: "auto" }}>Выбрать время →</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ——— Записи (на телефоне — вместе с документами) ——— */}
      {(tab === "visits" || mobTab === "visits") && (
        <div className={`cab-panel ${vis(tab === "visits", mobTab === "visits")}`}>
          <div className="only-mobile" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h1 className="cab-m-h" style={{ marginRight: "auto" }}>Записи</h1>
            <Link href="/" className="cab-new"><PlusIcon />Новая</Link>
          </div>
          {people.length > 0 && <div className="only-mobile cab-bleed"><PeopleChips people={people} who={who} onPick={setWho} /></div>}
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <Segmented label="Какие записи показать" value={rec} onPick={setRec}
              items={[["up", "Предстоящие", up.length], ["past", "Прошедшие", past.length], ["cancelled", "Отменённые", canc.length]] as const} />
            <Link href="/" className="cab-new only-desktop" style={{ marginLeft: "auto" }}><PlusIcon />Новая запись</Link>
          </div>
          <div className="cab-visits">
            {list.map((v, i) => (
              <VisitCard key={v.id} v={v} first={rec === "up" && i === 0} acts={vRow(v)} pending={pending} onOpen={v.kind === "up" ? () => openVisit(v) : undefined} />
            ))}
            {list.length === 0 && (
              <div className="cab-card" style={{ background: sf, border: 0, fontSize: 15, color: "var(--color-neutral-800)" }}>
                {rec === "up" ? "Предстоящих записей нет." : rec === "past" ? "Прошедших приёмов пока нет." : "Отменённых записей нет."}
              </div>
            )}
          </div>
          <section id="cab-docs" className="only-mobile cab-sec" aria-labelledby="cab-docs-h" style={{ scrollMarginTop: 12 }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
              <h2 id="cab-docs-h" style={h2}>Документы</h2>
              <span style={{ fontSize: 13, color: muted }}>{newN ? `${newN} ${plural(newN, "новый", "новых", "новых")}` : `${docs.length} ${plural(docs.length, "документ", "документа", "документов")}`}</span>
            </div>
            {docList || <span style={{ fontSize: 14, color: muted }}>Документов пока нет — заключения появляются после приёма, анализы — когда будут готовы.</span>}
          </section>
        </div>
      )}

      {/* ——— Документы (десктоп) ——— */}
      {tab === "docs" && (
        <div className="cab-panel only-desktop">
          <Segmented label="Тип документа" value={docType} onPick={setDocType}
            items={([["all", "Все"], ["concl", "Заключения"], ["lab", "Анализы"], ["study", "Исследования"]] as const).map(([k, l]) => [k, l, docs.filter(d => k === "all" || d.kind === k).length] as const)} />
          <div className="cab-docs-grid">
            {docs.filter(d => docType === "all" || d.kind === docType).map(d => <DocCard key={d.id} d={d} onOpen={() => openDoc(d)} />)}
          </div>
          <span style={{ fontSize: 13, color: muted, textWrap: "pretty" }}>Заключения появляются после приёма, анализы — когда будут готовы. Оригиналы с печатью — в регистратуре.</span>
        </div>
      )}

      {/* ——— Платежи (десктоп) ——— */}
      {tab === "pays" && (
        <div className="cab-panel only-desktop">
          <div className="cab-ov-2">
            <div className="cab-card" style={{ background: acc, color: "#fff", border: 0, gap: 8 }}>
              <span style={{ ...kicker, color: "#fff", opacity: 0.85 }}>Оплачено в {vm.payYear} году</span>
              <span style={{ fontWeight: 800, fontSize: 40, lineHeight: 1, letterSpacing: "-0.03em" }}>{who === "all" ? vm.payTotal : rub(total)}</span>
              <span style={{ fontSize: 14, opacity: 0.9 }}>{who === "all" ? vm.payTotalSubAll : "С учётом возвратов"}</span>
            </div>
            <div className="cab-card" style={{ background: sf, border: 0 }}>
              <h2 style={h2}>Справка для налогового вычета</h2>
              <span style={{ fontSize: 14, color: "var(--color-neutral-800)", textWrap: "pretty" }}>Справка об оплате медицинских услуг для налоговой — за себя и за детей.</span>
              {vm.taxDoneText
                ? <span style={{ marginTop: "auto", fontSize: 14, fontWeight: 600, color: "var(--color-success)", textWrap: "pretty" }}>{vm.taxDoneText}</span>
                : <button type="button" className="btn btn-primary cab-btn" disabled={pending} onClick={requestTax} style={{ alignSelf: "flex-start", marginTop: "auto" }}>Заказать справку за {vm.payYear} год</button>}
            </div>
          </div>
          {pays.length > 0
            ? <div className="cab-pays">{pays.map(p => <PayRow key={p.receiptHref} p={p} />)}</div>
            : <span style={{ fontSize: 14, color: muted }}>Платежей пока нет.</span>}
        </div>
      )}

      {/* ——— Профиль и семья (на телефоне — с платежами) ——— */}
      {(tab === "profile" || mobTab === "profile") && (
        <div className={`cab-panel ${vis(tab === "profile", mobTab === "profile")}`}>
          <header style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span aria-hidden="true" style={{ width: 56, height: 56, borderRadius: "50%", background: acc, color: "#fff", fontWeight: 800, fontSize: 20, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{owner?.initial}</span>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
              <h1 className="only-mobile cab-m-h" style={{ fontSize: 22, lineHeight: 1.1 }}>{owner?.full}</h1>
              <h2 className="only-desktop" style={{ ...h2, fontSize: 24 }}>{owner?.full}</h2>
              <span style={{ fontSize: 13, color: muted }}>{[ownerPhone, ownerDob].filter(Boolean).join(" · ")}</span>
            </div>
          </header>

          <div className="cab-prof">
            <section className="cab-sec" aria-labelledby="cab-fam-h">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <h2 id="cab-fam-h" style={h2}>Семья</h2>
                <button type="button" className="cab-link" onClick={requestChild} disabled={pending}>+ Добавить ребёнка</button>
              </div>
              {vm.family.map(m => (
                <div key={m.id} className="cab-row" style={{ cursor: "default" }}>
                  <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: "50%", background: "#fff", color: acc, fontWeight: 800, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{m.initial}</span>
                  <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
                    <span style={{ fontWeight: 700, fontSize: 15 }}>{m.full.split(/\s+/).slice(1).join(" ") || m.full}</span>
                    <span style={{ fontSize: 12, color: muted }}>{m.sub}</span>
                  </span>
                  <button type="button" className="cab-link" onClick={() => bookFor(m.id, "/")} disabled={pending} aria-label={`Записать: ${m.full}`}>Записать</button>
                </div>
              ))}
              <span style={{ fontSize: 12, color: muted, textWrap: "pretty" }}>Взрослые родственники ведут свой кабинет — их медицинские данные видны только им. ФИО и дату рождения меняет регистратура по паспорту.</span>
            </section>

            <section className="cab-sec" aria-labelledby="cab-ntf-h">
              <h2 id="cab-ntf-h" style={h2}>Уведомления</h2>
              <div className="cab-switches">
                {vm.notifs.map(n => <SwitchRow key={n.key} label={n.label} sub={n.sub} on={notif[n.key]} onToggle={() => toggleNotif(n.key)} />)}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                <label htmlFor="cab-email" style={{ fontSize: 13, fontWeight: 600, color: "var(--color-neutral-800)" }}>Почта для копий чеков</label>
                <input id="cab-email" className="input" type="email" autoComplete="email" inputMode="email" value={email} placeholder="name@example.ru"
                  style={{ fontSize: 16, minHeight: 50, borderRadius: 14 }}
                  onChange={e => setEmail(e.target.value)} onBlur={saveEmail}
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); saveEmail(); } }} />
              </div>
            </section>

            <section className="cab-sec" aria-labelledby="cab-pd-h">
              <h2 id="cab-pd-h" style={h2}>Платежи и документы</h2>
              <div id="cab-pays" style={{ display: "flex", flexDirection: "column", gap: 8, scrollMarginTop: 12 }}>
                <button type="button" className="cab-row is-light" aria-expanded={paysOpen} aria-controls="cab-pays-list" onClick={() => setPaysOpen(!paysOpen)}>
                  <span style={{ flex: 1, fontWeight: 600 }}>Платежи за {vm.payYear} год <span style={{ fontWeight: 400, color: muted }}>· {vm.payTotal}</span></span>
                  <Chevron open={paysOpen} />
                </button>
                {paysOpen && (
                  <div id="cab-pays-list" className="cab-pays">
                    {vm.payments.length ? vm.payments.map(p => <PayRow key={p.receiptHref} p={p} />) : <span style={{ fontSize: 14, color: muted, padding: "12px 14px" }}>Платежей пока нет.</span>}
                  </div>
                )}
              </div>
              {vm.taxDoneText ? (
                <div className="cab-row is-light" style={{ cursor: "default", flexDirection: "column", alignItems: "stretch", gap: 2, padding: "12px 14px" }}>
                  <span style={{ fontWeight: 600 }}>Справка для налогового вычета</span>
                  <span style={{ fontSize: 13, color: "var(--color-success)", fontWeight: 600, textWrap: "pretty" }}>{vm.taxDoneText}</span>
                </div>
              ) : (
                <button type="button" className="cab-row is-light" onClick={requestTax} disabled={pending} aria-label={`Запросить справку для налогового вычета за ${vm.payYear} год`}>
                  <span style={{ flex: 1, fontWeight: 600 }}>Справка для налогового вычета</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: acc }}>Запросить</span>
                </button>
              )}
              <button type="button" className="cab-row is-light" aria-expanded={consOpen} aria-controls="cab-cons-list" onClick={() => setConsOpen(o => !o)}>
                <span style={{ flex: 1, fontWeight: 600 }}>Мои согласия <span style={{ fontWeight: 400, color: muted }}>· {vm.consents.length} {plural(vm.consents.length, "документ", "документа", "документов")}</span></span>
                <Chevron open={consOpen} />
              </button>
              {consOpen && (
                <div id="cab-cons-list" className="cab-pays">
                  {vm.consents.map(c => (
                    <div key={c.title} className="cab-pay">
                      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}><span style={{ fontWeight: 600, fontSize: 14 }}>{c.title}</span><span style={{ fontSize: 12, color: muted }}>{c.sub}</span></span>
                      <Link href={c.href} className="cab-link">Открыть</Link>
                    </div>
                  ))}
                  {vm.consents.length === 0 && <span style={{ fontSize: 14, color: muted, padding: "12px 14px" }}>Согласий пока нет.</span>}
                </div>
              )}
            </section>

            <section className="cab-sec" aria-label="Регистратура и выход">
              <a href={telHref} className="cab-row is-line">
                <span style={{ flex: 1, fontWeight: 600 }}>Позвонить в регистратуру</span>
                <span style={{ color: acc, fontWeight: 600, whiteSpace: "nowrap" }}>{clinicPhone}</span>
              </a>
              <form action={logoutAction} style={{ display: "contents" }}>
                <button type="submit" className="cab-logout">Выйти</button>
              </form>
            </section>
          </div>
        </div>
      )}

      {dv && <DocDialog dv={dv} onClose={closeDlg} pending={pending} onBook={href => bookFor(dv.who, href)} />}
      {vv && <VisitDialog vv={vv} onClose={closeDlg} pending={pending} confirm={confirm} setConfirm={setConfirm} onPay={() => pay(vv)} onCancel={() => doCancel(vv)} />}

      <Toast message={toast} onDone={clearToast} />
    </section>
  );
}

