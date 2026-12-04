import Link from "next/link";
import type { ClinicInfo } from "@/lib/config";

export function SiteFooter({ clinic }: { clinic: ClinicInfo }) {
  return (
    <footer className="site-footer" style={{ borderTop: "1px solid var(--color-divider)", padding: "20px var(--page-x)", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0 24px", fontSize: 12, color: "var(--color-neutral-700)" }}>
      <span style={{ marginRight: "auto" }}>{clinic.legalName} · {clinic.address} · лицензия {clinic.license}</span>
      <Link href="/dokumenty/klinika">Сведения о клинике</Link>
      <Link href="/dokumenty/politika">Политика обработки данных</Link>
      <Link href="/dokumenty/cookie">Политика cookie</Link>
      <Link href="/dokumenty/soglasie-pd">Согласие на обработку данных</Link>
      <Link href="/dokumenty/predoplata">Договор-оферта и предоплата</Link>
      <Link href="/dokumenty/pravila">Правила оказания платных услуг</Link>
    </footer>
  );
}
