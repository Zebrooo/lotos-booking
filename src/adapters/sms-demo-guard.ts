// Демо-стенд с настоящим СМС-шлюзом. В демо-данных у пациентов правдоподобные
// номера, а в CRM тестировщики вбивают выдуманные — чужим людям СМС слать нельзя.
// Код подтверждения уходит по-настоящему на номер, который посетитель ввёл сам
// и которого нет у пациентов клиники (демо-данные, записи из CRM). Остальные
// сообщения — согласия, напоминания, чеки — только номерам, чей владелец уже
// ввёл настоящий код. Номера из DEMO_SMS_ALLOWLIST получают всё. Пока на счёте
// шлюза пусто, всё идёт в лог, а код — 2604, как без шлюза.
import { randomInt } from "node:crypto";
import type { SmsSender, CodeDelivery } from "@/ports/sms";
import { DEMO_CODE } from "@/lib/demo";

/** proven — владелец номера вводил настоящий код; clinic — номер есть у пациентов клиники. */
export type PhoneFacts = { proven: boolean; clinic: boolean };

export type DemoSmsOptions = {
  real: SmsSender; log: SmsSender; allow: Set<string>;
  /** Остаток на счёте шлюза, ₽. */
  balance: () => Promise<number>;
  facts: (phone: string) => Promise<PhoneFacts>;
  now?: () => number;
};

/** Ниже этого остатка СМС не отправить: стоимость одного — несколько рублей. */
export const MIN_BALANCE_RUB = 10;

/** Код через лог: на экране кода подскажем 2604. */
export const logDemoCode = (log: SmsSender): CodeDelivery => async (phone, text) => {
  const r = await log.send(phone, text(DEMO_CODE));
  return r.ok ? { ok: true, code: DEMO_CODE, via: log.name } : r;
};

const masked = (phone: string) => `${phone.slice(0, 5)}***${phone.slice(-2)}`;

export function demoSms(o: DemoSmsOptions): { sms: SmsSender; deliverCode: CodeDelivery } {
  const now = o.now ?? Date.now;
  // Каждая настоящая СМС — строкой в журнале: без неё не понять, ушло ли что-то.
  const real: SmsSender = {
    name: o.real.name,
    async send(phone, text) {
      const r = await o.real.send(phone, text);
      if (r.ok) console.info(`[демо-СМС] ${masked(phone)}: отправлено, ${o.real.name} ${r.messageId}`);
      else console.warn(`[демо-СМС] ${masked(phone)}: шлюз не отправил (${r.error})`);
      return r;
    },
  };
  // Остаток спрашиваем не чаще раза в минуту; когда деньги есть — раз в пять минут.
  let funds: { ok: boolean; until: number } | null = null;
  async function funded(): Promise<boolean> {
    if (funds && funds.until > now()) return funds.ok;
    const ok = await o.balance().then(b => b >= MIN_BALANCE_RUB, () => false);
    funds = { ok, until: now() + (ok ? 300_000 : 60_000) };
    return ok;
  }
  const viaLog = logDemoCode(o.log);

  const sms: SmsSender = {
    name: `${o.real.name}-demo`,
    async send(phone, text) {
      const toReal = (await funded()) && (o.allow.has(phone) || (await o.facts(phone)).proven);
      return (toReal ? real : o.log).send(phone, text);
    },
  };

  const deliverCode: CodeDelivery = async (phone, text) => {
    if (!(await funded())) return viaLog(phone, text);
    if (!o.allow.has(phone)) {
      const f = await o.facts(phone);
      if (f.clinic && !f.proven) return viaLog(phone, text);
    }
    // Настоящий код не совпадает с демо-кодом: иначе подошёл бы и чужому.
    let code = DEMO_CODE;
    while (code === DEMO_CODE) code = String(randomInt(0, 10_000)).padStart(4, "0");
    const r = await real.send(phone, text(code));
    if (r.ok) return { ok: true, code, via: o.real.name };
    // Шлюз отказал (нет одобренного имени отправителя, кончились деньги, номер
    // не принят): демо не должно вставать.
    funds = null;
    console.warn(`[демо-СМС] ${masked(phone)}: код ${DEMO_CODE} — в лог`);
    return viaLog(phone, text);
  };

  return { sms, deliverCode };
}
