// Рамка сайта: шапка, содержимое, подвал; ширина до 1280 пикселей, как в прототипе.
// На телефоне внизу — плавающее меню разделов со счётчиком новых документов.
import { Suspense } from "react";
import { appConfig } from "@/lib/config";
import { currentPatientBrief } from "@/lib/cabinet/session-view";
import { SiteHeader } from "./header";
import { BottomNav } from "./bottom-nav";
import { SiteFooter } from "./footer";
import { app } from "@/lib/app";
import { loadSettings } from "@/lib/usecases/settings";
import { isDemo, DEMO_CODE } from "@/lib/demo";

export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const { clinic } = appConfig(process.env, { strict: false });
  const patient = await currentPatientBrief();
  // Пауза из CRM (старший смены): сайт честно говорит, что записи сейчас нет.
  const paused = (await loadSettings(app().sql)).onlineBookingPaused;
  return (
    <div style={{ minHeight: "100vh", background: "var(--color-bg)", display: "flex", justifyContent: "center" }}>
      <div style={{ width: "100%", maxWidth: 1280, background: "var(--color-bg)", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <SiteHeader phone={clinic.phone} initial={patient?.initial ?? null} firstName={patient?.firstName ?? null} />
        {isDemo() && (
          <div role="note" style={{ margin: "12px var(--page-x) 0", padding: "12px 20px", borderRadius: 20, background: "var(--color-surface)", color: "var(--color-neutral-800)", fontSize: 14, display: "flex", gap: "4px 12px", flexWrap: "wrap" }}>
            <b>Демо-стенд.</b><span>Оплата и чеки ненастоящие, данные стираются каждую ночь. Код приходит СМС на ваш номер, у демо-пациентов — {DEMO_CODE}. ФИО и даты рождения вводите вымышленные.</span>
          </div>
        )}
        {paused && (
          <div role="status" style={{ margin: "12px var(--page-x) 0", padding: "14px 20px", borderRadius: 20, background: "var(--color-accent-100)", color: "var(--color-accent-800)", display: "flex", gap: "4px 16px", flexWrap: "wrap", alignItems: "baseline" }}>
            <span style={{ fontWeight: 800 }}>Онлайн-запись временно недоступна</span>
            <span style={{ fontSize: 14 }}>Позвоните в регистратуру: <a href={`tel:${clinic.phone.replace(/[^\d+]/g, "")}`} style={{ color: "inherit", fontWeight: 700 }}>{clinic.phone}</a>. Уже сделанные записи и оплаты в силе.</span>
          </div>
        )}
        {children}
        <SiteFooter clinic={clinic} />
        <Suspense fallback={null}><BottomNav authed={patient != null} badge={patient?.newDocs ?? 0} /></Suspense>
      </div>
    </div>
  );
}
