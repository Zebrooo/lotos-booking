// Каркас CRM: меню слева, плашка паузы, дальше страница.
import type { Metadata } from "next";
import { app } from "@/lib/app";
import { crmContext } from "@/lib/crm/context";
import { Sidebar, PauseBanner } from "@/components/crm/shell";
import { isDemo } from "@/lib/demo";

export const metadata: Metadata = { title: "CRM · Лотос", robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { staff, settings, pauseInfo } = await crmContext();
  const { sql } = app();
  let badge = 0, requests = 0;
  if (staff.role !== "doctor") {
    const [n] = await sql<{ n: number; r: number }[]>`select (select count(*) from bookings where status = 'claimed')::int
      + (select count(*) from bank_incoming where matched_booking_id is null)::int as n,
      (select count(*) from cabinet_requests where handled_at is null)::int as r`;
    badge = n?.n ?? 0;
    requests = n?.r ?? 0;
  }
  return (
    <div style={{ display: "grid", gridTemplateColumns: "220px minmax(0,1fr)", minHeight: "100vh", background: "var(--color-bg)", fontSize: 14 }}>
      <Sidebar role={staff.role} name={staff.fullName} reconBadge={badge} requestsBadge={requests} />
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        {isDemo() && <div className="no-print" style={{ padding: "8px 24px", background: "var(--color-surface)", fontSize: 13, color: "var(--color-neutral-800)" }}><b>Демо-стенд.</b> Данные вымышленные, оплата, СМС и чеки ненастоящие.</div>}
        <PauseBanner paused={settings.onlineBookingPaused} info={pauseInfo} isSenior={staff.role === "senior"} />
        {children}
      </div>
    </div>
  );
}
