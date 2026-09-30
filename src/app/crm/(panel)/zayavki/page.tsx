// Заявки из личного кабинета: справка для налогового вычета, добавить ребёнка.
import type { Metadata } from "next";
import { app } from "@/lib/app";
import { crmContext } from "@/lib/crm/context";
import { listCabinetRequests } from "@/lib/crm/admin";
import { tstamp } from "@/lib/crm/view";
import { CrmHeader } from "@/components/crm/shell";
import { RequestsView } from "@/components/crm/admin-views";
import { RequestBanner } from "@/components/crm/request-banner";

export const metadata: Metadata = { title: "Заявки · CRM Лотос" };

export default async function Requests() {
  const { staff, settings, request } = await crmContext(["admin", "senior"]);
  const { sql, adapters } = app();
  const rows = await listCabinetRequests(sql, adapters.clock);
  return (
    <>
      <CrmHeader title="Заявки из кабинета" role={staff.role} paused={settings.onlineBookingPaused} />
      <main style={{ padding: "20px 24px 48px", display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <RequestBanner request={request} />
        <RequestsView rows={rows.map(r => ({ id: r.id, kind: r.kind, kindLabel: r.kind === "tax" ? "Справка для налогового вычета" : "Добавить ребёнка",
          phone: r.phone, owner: r.owner, year: r.year, children: r.children, created: tstamp(r.createdAt),
          handled: r.handledAt ? `${tstamp(r.handledAt)}${r.handledBy ? ` · ${r.handledBy}` : ""}` : null, result: r.result }))} />
      </main>
    </>
  );
}
