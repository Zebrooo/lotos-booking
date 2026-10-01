// Демо-стенд (APP_MODE=demo): сборка production, но с заглушками оплаты,
// СМС и кассы — чтобы показать систему клинике до договоров с поставщиками.
// Код из СМС для демо-пациентов один (как в прототипе) и подсказывается на
// экране; с подключённым шлюзом посетителю на его номер приходит настоящий
// (правила — в adapters/sms-demo-guard.ts). На сайте и в CRM висит плашка
// «демо», поисковики страницы не индексируют.
import type { Adapters } from "@/adapters";
import type { PhoneFacts } from "@/adapters/sms-demo-guard";
import type { Db } from "@/lib/db/client";

export const DEMO_CODE = "2604";
export const isDemo = (env: Record<string, string | undefined> = process.env) => env.APP_MODE === "demo";
/** Боевой режим: production-сборка и не демо. Только в нём запрещены заглушки. */
export const isLive = (env: Record<string, string | undefined> = process.env) => env.NODE_ENV === "production" && !isDemo(env);

/** Параметры кодов из СМС: соль обязательна в бою; на демо-стенде код доставляет адаптер. */
export function codeDeps(a: Pick<Adapters, "sms" | "clock" | "deliverCode">) {
  const pepper = process.env.SMS_CODE_PEPPER;
  if (!pepper && isLive()) throw new Error("SMS_CODE_PEPPER обязателен в production");
  return { sms: a.sms, clock: a.clock, pepper: pepper || "dev-pepper", ...(a.deliverCode ? { deliver: a.deliverCode } : {}) };
}

/**
 * Что база знает о номере. proven — владелец вводил код, пришедший настоящей СМС.
 * clinic — номер попал к пациентам не со слов владельца: демо-данные, записи из
 * CRM, номер пациента в записи «за другого». Свой номер посетитель вводит на
 * сайте сам — такие записи (удержание или код на этот номер) не в счёт.
 */
export async function demoPhoneFacts(sql: Db, phone: string): Promise<PhoneFacts> {
  const [r] = await sql<PhoneFacts[]>`select
      exists (select 1 from sms_codes where phone = ${phone} and used_at is not null and sent_via is not null and sent_via <> 'log') as proven,
      exists (select 1 from bookings b join patients p on p.id = b.patient_id
        where (p.phone = ${phone} or b.booker_phone = ${phone})
          and not (b.source = 'site' and ((b.status in ('held', 'expired') and b.phone_verified_at is null)
            or exists (select 1 from sms_codes c where c.booking_id = b.id and c.phone = ${phone}))))
      or exists (select 1 from bookings b join patients p on p.id = b.patient_id
        where p.phone = ${phone} and b.booker_phone is not null and b.booker_phone <> ${phone})
      or exists (select 1 from patients p where p.phone = ${phone} and not exists (select 1 from bookings b where b.patient_id = p.id)) as clinic`;
  return r!;
}
