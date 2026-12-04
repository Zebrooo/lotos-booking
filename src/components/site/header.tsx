"use client";
// Шапка сайта по макетам Main / M-Main. На десктопе — навигация текстом:
// Врачи, Анализы, кабинет (у вошедшего — инициал и имя), телефон. На телефоне —
// логотип, круглая кнопка звонка и инициал; разделы — в нижнем меню.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PhoneIcon, UserIcon } from "@/components/home/icons";

const tx = "var(--color-text)";
const acc = "var(--color-accent)";
const FLOW = [/^\/vrach\//, /^\/zapis\//, /^\/analizy\/zapis/, /^\/dev\/oplata\//];
const navLink: React.CSSProperties = { cursor: "pointer", minHeight: 44, display: "inline-flex", alignItems: "center" };

export function SiteHeader({ phone, initial, firstName }: { phone: string; initial: string | null; firstName: string | null }) {
  const path = usePathname();
  const inCab = path.startsWith("/kabinet") || path.startsWith("/moya-zapis");
  // В потоке записи на телефоне вместо шапки сайта — шапка шага (см. Stepper).
  const inFlow = FLOW.some(re => re.test(path));
  const tel = `tel:${phone.replace(/[^\d+]/g, "")}`;
  const authed = initial != null;
  const avatar = (size: number, font: number) => (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", background: authed ? acc : "var(--color-accent-100)", color: authed ? "#fff" : acc, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: font, flex: "none" }}>
      {initial ?? <UserIcon />}
    </span>
  );
  return (
    <header className={inFlow ? "site-header is-flow" : "site-header"} style={{ display: "flex", alignItems: "center", gap: "8px 24px", flexWrap: "wrap", borderBottom: "1px solid var(--color-divider)" }}>
      <Link href="/" className="plain-link" aria-label="Лотос, медицинский центр — на главную" style={{ display: "flex", alignItems: "center", gap: 10, marginRight: "auto", minHeight: 44 }}>
        <div aria-hidden="true" style={{ width: 22, height: 22, background: acc, borderRadius: "60% 0 60% 0", transform: "rotate(-45deg)" }} />
        <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.05 }}>
          <span style={{ fontWeight: 800, fontSize: 19, letterSpacing: "-0.02em" }}>ЛОТОС</span>
          <span style={{ fontSize: 11, color: "var(--color-neutral-700)" }}>медицинский центр</span>
        </div>
      </Link>

      <nav aria-label="Разделы сайта" className="only-desktop" style={{ display: "flex", gap: "4px 20px", alignItems: "center", fontSize: 14, fontWeight: 600, flexWrap: "wrap" }}>
        <Link href="/#doctors" className="plain-link" style={{ ...navLink, color: path === "/" || path.startsWith("/vrach") ? acc : tx }}>Врачи</Link>
        <Link href="/analizy" className="plain-link" style={{ ...navLink, color: path.startsWith("/analizy") ? acc : tx }}>Анализы</Link>
        <Link href="/kabinet" className="plain-link" style={{ ...navLink, gap: 8, color: inCab ? acc : tx }}>
          {avatar(30, 13)}
          {firstName ?? "Личный кабинет"}
        </Link>
        <a href={tel} className="plain-link" style={{ ...navLink, fontWeight: 700, color: tx }}>{phone}</a>
      </nav>

      <div className="only-mobile" style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <a href={tel} aria-label={`Позвонить в регистратуру: ${phone}`} style={{ width: 44, height: 44, borderRadius: "50%", background: "var(--color-accent-100)", color: acc, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          <PhoneIcon />
        </a>
        {authed && (
          <Link href="/kabinet?tab=profile" aria-label={`Личный кабинет${firstName ? `: ${firstName}` : ""}`} className="plain-link" style={{ width: 44, height: 44, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            {avatar(36, 15)}
          </Link>
        )}
      </div>
    </header>
  );
}
