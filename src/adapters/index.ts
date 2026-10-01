// src/adapters/index.ts
// Выбор адаптеров по переменным окружения. В разработке — заглушки: платёж
// через страницу-имитацию банка, СМС и чеки в лог. В production заглушки
// запрещены: запуск без настоящих ключей упадёт сразу, а не на первом пациенте.
// Исключение — демо-стенд: PAYMENT_PROVIDER=fake с явным ALLOW_DEMO_PAYMENTS=1,
// тогда и чеки остаются в логе, потому что настоящих денег нет.
import type { PaymentProvider } from "@/ports/payment";
import type { Fiscalizer } from "@/ports/fiscal";
import type { Notifier } from "@/ports/notify";
import type { Clock } from "@/ports/clock";
import type { SmsSender, CodeDelivery } from "@/ports/sms";
import { createFakePaymentProvider } from "./payment-fake";
import { createYooKassaProvider } from "./payment-yookassa";
import { logFiscalizer } from "./fiscal-log";
import { createAtolFiscalizer, type AtolOptions } from "./fiscal-atol";
import { logNotifier } from "./notify-log";
import { createSmtpNotifier } from "./notify-smtp";
import nodemailer from "nodemailer";
import { systemClock } from "./clock-system";
import { logSms } from "./sms-log";
import { createSmscSms } from "./sms-smsc";
import { createSmsruSms } from "./sms-smsru";
import { createUcallerSms } from "./sms-ucaller";
import { smsRuBalance } from "./sms-smsru";
import { demoSms, logDemoCode, type PhoneFacts } from "./sms-demo-guard";
import { parsePhoneList } from "@/lib/phone-allowlist";

/** deliverCode — доставка кодов подтверждения на демо-стенде; в бою и разработке — случайный код через sms. */
export type Adapters = { payment: PaymentProvider; fiscal: Fiscalizer; notify: Notifier; sms: SmsSender; deliverCode?: CodeDelivery; clock: Clock };
type Env = Record<string, string | undefined>;

const need = (env: Env, names: string[], what: string) => {
  const missing = names.filter(n => !env[n]);
  if (missing.length) throw new Error(`${what} требует ${missing.join(", ")}`);
};
const SNO = ["osn", "usn_income", "usn_income_outcome", "esn", "patent"] as const;
const VAT = ["none", "vat0", "vat5", "vat7", "vat10", "vat20"] as const;

const isDemoPayments = (env: Env) => (env.PAYMENT_PROVIDER || "fake") === "fake" && env.ALLOW_DEMO_PAYMENTS === "1";

function payment(env: Env, prod: boolean): PaymentProvider {
  const name = env.PAYMENT_PROVIDER || "fake";
  if (name === "fake") {
    if (prod && env.ALLOW_DEMO_PAYMENTS !== "1") throw new Error("PAYMENT_PROVIDER=fake запрещён в production без явного ALLOW_DEMO_PAYMENTS=1");
    return createFakePaymentProvider({ baseUrl: env.SITE_URL || "http://localhost:3000", secret: env.FAKE_PAYMENT_SECRET || "dev-secret" });
  }
  if (name === "yookassa") {
    if (!env.YOOKASSA_SHOP_ID || !env.YOOKASSA_SECRET_KEY) throw new Error("PAYMENT_PROVIDER=yookassa требует YOOKASSA_SHOP_ID и YOOKASSA_SECRET_KEY");
    if (prod && env.YOOKASSA_SECRET_KEY.startsWith("test_")) throw new Error("В production указан тестовый ключ ЮKassa (test_…)");
    return createYooKassaProvider({ shopId: env.YOOKASSA_SHOP_ID, secretKey: env.YOOKASSA_SECRET_KEY });
  }
  throw new Error(`Неизвестный PAYMENT_PROVIDER: ${name}`);
}

function loadSms(env: Env, name: string): SmsSender {
  if (name === "log") return logSms;
  if (name === "smsc") {
    if (!env.SMSC_API_KEY || !env.SMSC_SENDER) throw new Error("SMS_PROVIDER=smsc требует SMSC_API_KEY и SMSC_SENDER");
    return createSmscSms({ apiKey: env.SMSC_API_KEY, sender: env.SMSC_SENDER });
  }
  if (name === "smsru") {
    if (!env.SMSRU_API_ID || !env.SMSRU_SENDER) throw new Error("SMS_PROVIDER=smsru требует SMSRU_API_ID и SMSRU_SENDER");
    return createSmsruSms({ apiId: env.SMSRU_API_ID, sender: env.SMSRU_SENDER });
  }
  if (name === "ucaller") {
    if (!env.UCALLER_KEY || !env.UCALLER_SERVICE_ID) throw new Error("SMS_PROVIDER=ucaller требует UCALLER_KEY и UCALLER_SERVICE_ID");
    if (env.SMS_FALLBACK_PROVIDER !== "smsc" && env.SMS_FALLBACK_PROVIDER !== "smsru") {
      throw new Error("SMS_PROVIDER=ucaller требует SMS_FALLBACK_PROVIDER=smsc или smsru для обычных уведомлений");
    }
    return createUcallerSms({ key: env.UCALLER_KEY, serviceId: env.UCALLER_SERVICE_ID, client: env.UCALLER_CLIENT, fallback: loadSms(env, env.SMS_FALLBACK_PROVIDER) });
  }
  throw new Error(`Неизвестный SMS_PROVIDER: ${name}`);
}

/** Что известно о номере на демо-стенде; без базы — ничего: настоящие СМС только списку. */
type Facts = (phone: string) => Promise<PhoneFacts>;
const noFacts: Facts = async () => ({ proven: false, clinic: true });

/** Остаток на счёте шлюза: известен только у SMS.ru, у остальных считаем, что деньги есть. */
const balanceOf = (env: Env, name: string) =>
  name === "smsru" ? () => smsRuBalance({ apiId: env.SMSRU_API_ID! }) : async () => Number.POSITIVE_INFINITY;

function sms(env: Env, prod: boolean, facts: Facts): Pick<Adapters, "sms" | "deliverCode"> {
  const name = env.SMS_PROVIDER || "log";
  if (prod && name === "log") throw new Error("SMS_PROVIDER=log запрещён в production: коды уходили бы в лог, а не пациентам");
  const real = loadSms(env, name);
  if (env.APP_MODE !== "demo") return { sms: real };
  if (name === "log") return { sms: logSms, deliverCode: logDemoCode(logSms) };
  // Демо-стенд: в демо-данных чужие номера — правила в sms-demo-guard.ts.
  return demoSms({ real, log: logSms, allow: parsePhoneList(env.DEMO_SMS_ALLOWLIST), balance: balanceOf(env, name), facts });
}

function fiscal(env: Env, prod: boolean): Fiscalizer {
  const name = env.FISCALIZER || "log";
  if (name === "log") {
    if (prod && !isDemoPayments(env)) throw new Error("FISCALIZER=log запрещён в production: чеки по 54-ФЗ обязательны");
    return logFiscalizer;
  }
  if (name === "atol") {
    need(env, ["ATOL_LOGIN", "ATOL_PASSWORD", "ATOL_GROUP", "ATOL_INN", "ATOL_SNO", "ATOL_COMPANY_EMAIL"], "FISCALIZER=atol");
    const sno = env.ATOL_SNO as AtolOptions["sno"];
    if (!(SNO as readonly string[]).includes(sno)) throw new Error(`ATOL_SNO: одно из ${SNO.join(", ")}`);
    const vat = (env.ATOL_VAT || "none") as AtolOptions["vat"];
    if (!(VAT as readonly string[]).includes(vat)) throw new Error(`ATOL_VAT: одно из ${VAT.join(", ")}`);
    return createAtolFiscalizer({
      baseUrl: env.ATOL_URL || "https://online.atol.ru/possystem/v5",
      login: env.ATOL_LOGIN!, password: env.ATOL_PASSWORD!, groupCode: env.ATOL_GROUP!, inn: env.ATOL_INN!, sno, vat,
      companyEmail: env.ATOL_COMPANY_EMAIL!, paymentAddress: env.ATOL_PAYMENT_ADDRESS || env.SITE_URL || "",
    });
  }
  throw new Error(`Неизвестный FISCALIZER: ${name}`);
}

function notify(env: Env): Notifier {
  const name = env.NOTIFIER || "log";
  if (name === "log") return logNotifier;
  if (name === "smtp") {
    if (!env.SMTP_URL || !env.MAIL_FROM) throw new Error("NOTIFIER=smtp требует SMTP_URL и MAIL_FROM");
    return createSmtpNotifier({ transport: nodemailer.createTransport(env.SMTP_URL), from: env.MAIL_FROM });
  }
  throw new Error(`Неизвестный NOTIFIER: ${name}`);
}

export function loadAdapters(env: Env, o: { phoneFacts?: Facts } = {}): Adapters {
  // Демо-стенд — production-сборка с заглушками (APP_MODE=demo, см. lib/demo.ts).
  const prod = env.NODE_ENV === "production" && env.APP_MODE !== "demo";
  return { payment: payment(env, prod), ...sms(env, prod, o.phoneFacts ?? noFacts), fiscal: fiscal(env, prod), notify: notify(env), clock: systemClock };
}
