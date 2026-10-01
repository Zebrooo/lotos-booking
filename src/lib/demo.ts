// Демо-стенд (APP_MODE=demo): сборка production, но с заглушками оплаты,
// СМС и кассы — чтобы показать систему клинике до договоров с поставщиками.
// Код из СМС один для всех (как в прототипе) и показывается на экране;
// на сайте и в CRM висит плашка «демо», поисковики страницы не индексируют.
import { randomInt } from "node:crypto";
import type { Adapters } from "@/adapters";
import { parsePhoneList } from "./phone-allowlist";

export const DEMO_CODE = "2604";
export const isDemo = (env: Record<string, string | undefined> = process.env) => env.APP_MODE === "demo";
/** Боевой режим: production-сборка и не демо. Только в нём запрещены заглушки. */
export const isLive = (env: Record<string, string | undefined> = process.env) => env.NODE_ENV === "production" && !isDemo(env);

/** Номер получает настоящие СМС на демо-стенде: подключён шлюз и номер в списке тестировщиков. */
export function demoRealSms(phone: string, env: Record<string, string | undefined> = process.env): boolean {
  return isDemo(env) && (env.SMS_PROVIDER || "log") !== "log" && parsePhoneList(env.DEMO_SMS_ALLOWLIST).has(phone);
}

/**
 * Параметры кодов из СМС: соль обязательна в бою. В демо код постоянный (2604),
 * кроме номеров тестировщиков с настоящим шлюзом — им приходит случайный код.
 */
export function codeDeps(a: Pick<Adapters, "sms" | "clock">) {
  const pepper = process.env.SMS_CODE_PEPPER;
  if (!pepper && isLive()) throw new Error("SMS_CODE_PEPPER обязателен в production");
  const demo = isDemo() ? { genCode: (phone: string) => (demoRealSms(phone) ? String(randomInt(0, 10000)).padStart(4, "0") : DEMO_CODE) } : {};
  return { sms: a.sms, clock: a.clock, pepper: pepper || "dev-pepper", ...demo };
}
