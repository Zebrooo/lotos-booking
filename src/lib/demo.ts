// Демо-стенд (APP_MODE=demo): сборка production, но с заглушками оплаты,
// СМС и кассы — чтобы показать систему клинике до договоров с поставщиками.
// Код из СМС один для всех (как в прототипе) и показывается на экране;
// на сайте и в CRM висит плашка «демо», поисковики страницы не индексируют.
import type { Adapters } from "@/adapters";

export const DEMO_CODE = "2604";
export const isDemo = (env: Record<string, string | undefined> = process.env) => env.APP_MODE === "demo";
/** Боевой режим: production-сборка и не демо. Только в нём запрещены заглушки. */
export const isLive = (env: Record<string, string | undefined> = process.env) => env.NODE_ENV === "production" && !isDemo(env);

/** Параметры кодов из СМС: соль обязательна в бою; в демо код постоянный. */
export function codeDeps(a: Pick<Adapters, "sms" | "clock">) {
  const pepper = process.env.SMS_CODE_PEPPER;
  if (!pepper && isLive()) throw new Error("SMS_CODE_PEPPER обязателен в production");
  return { sms: a.sms, clock: a.clock, pepper: pepper || "dev-pepper", ...(isDemo() ? { genCode: () => DEMO_CODE } : {}) };
}
