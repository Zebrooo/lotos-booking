// Смена своего пароля — для всех ролей.
import type { Metadata } from "next";
import { crmContext } from "@/lib/crm/context";
import { CrmHeader } from "@/components/crm/shell";
import { PasswordView } from "@/components/crm/admin-views";

export const metadata: Metadata = { title: "Пароль · CRM Лотос" };

export default async function Password() {
  const { staff, settings } = await crmContext();
  return (
    <>
      <CrmHeader title="Сменить пароль" role={staff.role} paused={settings.onlineBookingPaused} />
      <main style={{ padding: "20px 24px 48px", display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <PasswordView />
      </main>
    </>
  );
}
