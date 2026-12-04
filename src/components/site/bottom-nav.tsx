"use client";
// Нижнее меню телефона по макету Nav: Главная · Записи · Профиль (у гостя — «Войти»).
// Только на мобильной ширине и вне потока записи: там внизу свои кнопки шага.
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { HomeIcon, CalendarIcon, UserIcon } from "@/components/home/icons";
import { plural } from "@/lib/format";

// «Готово» (/zapis/<токен>) — с меню, как в макете M-Done; шаги внутри записи — без.
const HIDDEN = [/^\/vrach\//, /^\/zapis\/[^/]+\//, /^\/analizy\/zapis/, /^\/dev\//, /^\/soglasie\//];
type Key = "home" | "records" | "profile";

export function BottomNav({ authed, badge }: { authed: boolean; badge: number }) {
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  if (HIDDEN.some(re => re.test(path))) return null;

  const inCab = path.startsWith("/kabinet");
  const active: Key | null = path === "/" ? "home"
    : path.startsWith("/moya-zapis") || path.startsWith("/zapis/") || (inCab && authed && (tab === "visits" || tab === "docs")) ? "records"
    : inCab ? "profile" : null;
  const items: { key: Key; href: string; label: string; icon: React.ReactNode; badge?: number }[] = [
    { key: "home", href: "/", label: "Главная", icon: <HomeIcon /> },
    { key: "records", href: authed ? "/kabinet?tab=visits" : "/kabinet", label: "Записи", icon: <CalendarIcon />, badge: authed ? badge : 0 },
    { key: "profile", href: authed ? "/kabinet?tab=profile" : "/kabinet", label: authed ? "Профиль" : "Войти", icon: <UserIcon size={22} width={2.1} /> },
  ];
  return (
    <>
      <div className="bottom-nav-spacer only-mobile" aria-hidden="true" />
      <nav aria-label="Основные разделы" className="bottom-nav only-mobile" style={{
        position: "fixed", left: 16, right: 16, bottom: "calc(14px + env(safe-area-inset-bottom, 0px))", zIndex: 20,
        display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 4, padding: 6, borderRadius: 999,
        background: "rgba(255,255,255,0.92)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)",
        boxShadow: "0 10px 30px rgba(15,27,45,0.18), 0 0 0 1px rgba(15,27,45,0.06)",
      }}>
        {items.map(it => {
          const on = active === it.key;
          return (
            <Link key={it.key} href={it.href} aria-current={on ? "page" : undefined} className="plain-link"
              aria-label={it.badge ? `${it.label}, ${it.badge} ${plural(it.badge, "новый документ", "новых документа", "новых документов")}` : undefined}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, minHeight: 56, borderRadius: 999, position: "relative",
                background: on ? "var(--color-accent-100)" : "transparent", color: on ? "var(--color-accent)" : "var(--color-neutral-700)", fontSize: 11, fontWeight: 700, letterSpacing: "0.01em" }}>
              {it.icon}
              {it.label}
              {!!it.badge && (
                <span aria-hidden="true" style={{ position: "absolute", top: 8, left: "calc(50% + 6px)", minWidth: 18, height: 18, padding: "0 5px", boxSizing: "border-box", borderRadius: 999, background: "var(--color-danger)", color: "#fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>
                  {it.badge > 9 ? "9+" : it.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
