// Сотрудники CRM: завести, отключить, сбросить пароль. Только старший смены.
import type { Metadata } from "next";
import { app } from "@/lib/app";
import { crmContext } from "@/lib/crm/context";
import { listStaff } from "@/lib/crm/admin";
import { crmDoctors } from "@/lib/crm/data";
import { tstamp } from "@/lib/crm/view";
import { CrmHeader } from "@/components/crm/shell";
import { StaffView } from "@/components/crm/admin-views";

export const metadata: Metadata = { title: "Сотрудники · CRM Лотос" };
const ROLE = { admin: "Администратор", senior: "Старший смены", doctor: "Врач" } as const;

export default async function Staff() {
  const { staff, settings } = await crmContext(["senior"]);
  const { sql } = app();
  const rows = await listStaff(sql);
  const doctors = (await crmDoctors(sql)).map(d => ({ id: d.id, short: d.short }));
  return (
    <>
      <CrmHeader title="Сотрудники" role={staff.role} paused={settings.onlineBookingPaused} />
      <main style={{ padding: "20px 24px 48px", display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <StaffView selfId={staff.id} doctors={doctors}
          rows={rows.map(r => ({ id: r.id, email: r.email, fullName: r.fullName, role: r.role, roleLabel: ROLE[r.role], active: r.active, doctor: r.doctor, lastLogin: r.lastLogin ? tstamp(r.lastLogin) : "не входил" }))} />
      </main>
    </>
  );
}
