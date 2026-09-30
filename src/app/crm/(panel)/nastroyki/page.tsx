// Настройки записи, квота сайта и групповые дни. Только старший смены.
import type { Metadata } from "next";
import { app } from "@/lib/app";
import { crmContext } from "@/lib/crm/context";
import { listQuota, listGroupDays } from "@/lib/crm/admin";
import { crmDoctors } from "@/lib/crm/data";
import { hhmm } from "@/domain/time";
import { CrmHeader } from "@/components/crm/shell";
import { SettingsView } from "@/components/crm/admin-views";

export const metadata: Metadata = { title: "Настройки · CRM Лотос" };

export default async function Settings() {
  const { staff, settings } = await crmContext(["senior"]);
  const { sql, adapters } = app();
  const [quota, groups, doctors] = await Promise.all([listQuota(sql), listGroupDays(sql, adapters.clock), crmDoctors(sql)]);
  return (
    <>
      <CrmHeader title="Настройки" role={staff.role} paused={settings.onlineBookingPaused} />
      <main style={{ padding: "20px 24px 48px", display: "flex", flexDirection: "column", gap: 16, minWidth: 0, maxWidth: 1100 }}>
        <SettingsView doctors={doctors.map(d => ({ id: d.id, short: d.short }))}
          settings={{ payModel: settings.payModel, freeCancelHours: settings.freeCancelHours, bookingOpenUntil: settings.bookingOpenUntil ?? "", horizonDays: settings.horizonDays,
            reserveDeadline: hhmm(settings.reserveDeadlineMin), leadMinutes: settings.leadMinutes, holdMinutes: settings.holdMinutes, arriveEarlyMinutes: settings.arriveEarlyMinutes }}
          quota={quota.map(q => ({ id: q.id, doctor: q.doctor, weekdayLabel: q.weekdayLabel, from: q.from, to: q.to }))}
          groups={groups.map(g => ({ id: g.id, doctor: g.doctor, dayLabel: g.dayLabel, minPatients: g.minPatients, have: g.have, decide: g.decide }))} />
      </main>
    </>
  );
}
