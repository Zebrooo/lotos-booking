import { describe, it, expect } from "vitest";
import { loadAdapters } from "./index";

const PROD = {
  NODE_ENV: "production", PAYMENT_PROVIDER: "yookassa", YOOKASSA_SHOP_ID: "123456", YOOKASSA_SECRET_KEY: "live_x",
  SMS_PROVIDER: "smsru", SMSRU_API_ID: "KEY", SMSRU_SENDER: "LOTOS_EMAN", FISCALIZER: "atol", ATOL_LOGIN: "l", ATOL_PASSWORD: "p", ATOL_GROUP: "group1",
  ATOL_INN: "7449000000", ATOL_SNO: "usn_income", ATOL_COMPANY_EMAIL: "kassa@lotos74.ru", SITE_URL: "https://zapis.lotos74.ru",
};

describe("loadAdapters", () => {
  it("в разработке заглушки по умолчанию", () => {
    const a = loadAdapters({ NODE_ENV: "development" });
    expect(a.payment.name).toBe("fake");
    expect(a.fiscal.name).toBe("log");
    expect(a.notify.name).toBe("log");
  });
  it("пустые значения в .env — как незаданные", () => {
    const a = loadAdapters({ NODE_ENV: "development", PAYMENT_PROVIDER: "", FISCALIZER: "", NOTIFIER: "" });
    expect([a.payment.name, a.fiscal.name, a.notify.name]).toEqual(["fake", "log", "log"]);
  });
  it("СМС: заглушка в лог по умолчанию, в production запрещена", () => {
    expect(loadAdapters({ NODE_ENV: "development" }).sms.name).toBe("log");
    expect(() => loadAdapters({ ...PROD, SMS_PROVIDER: "log" })).toThrow(/SMS_PROVIDER/);
  });
  it("SMSC требует API-ключ и зарегистрированное имя отправителя", () => {
    expect(() => loadAdapters({ NODE_ENV: "development", SMS_PROVIDER: "smsc" })).toThrow(/SMSC_API_KEY/);
    const a = loadAdapters({ NODE_ENV: "development", SMS_PROVIDER: "smsc", SMSC_API_KEY: "key", SMSC_SENDER: "LOTOS" });
    expect(a.sms.name).toBe("smsc");
  });
  it("SMS.ru требует API-ключ и зарегистрированное имя отправителя", () => {
    expect(() => loadAdapters({ NODE_ENV: "development", SMS_PROVIDER: "smsru" })).toThrow(/SMSRU_API_ID/);
    const a = loadAdapters({ NODE_ENV: "development", SMS_PROVIDER: "smsru", SMSRU_API_ID: "key", SMSRU_SENDER: "LOTOS_EMAN" });
    expect(a.sms.name).toBe("smsru");
  });
  it("uCaller требует ключи и явный резервный провайдер уведомлений", () => {
    expect(() => loadAdapters({ NODE_ENV: "development", SMS_PROVIDER: "ucaller" })).toThrow(/UCALLER_KEY/);
    expect(() => loadAdapters({ NODE_ENV: "development", SMS_PROVIDER: "ucaller", UCALLER_KEY: "key", UCALLER_SERVICE_ID: "service" })).toThrow(/SMS_FALLBACK_PROVIDER/);
    const a = loadAdapters({ NODE_ENV: "development", SMS_PROVIDER: "ucaller", UCALLER_KEY: "key", UCALLER_SERVICE_ID: "service", SMS_FALLBACK_PROVIDER: "smsc", SMSC_API_KEY: "key", SMSC_SENDER: "LOTOS" });
    expect(a.sms.name).toBe("ucaller");
  });
  it("заглушка платежей в production запрещена без явного разрешения", () => {
    expect(() => loadAdapters({ NODE_ENV: "production", PAYMENT_PROVIDER: "fake" })).toThrow(/PAYMENT_PROVIDER=fake/);
    const a = loadAdapters({ NODE_ENV: "production", PAYMENT_PROVIDER: "fake", ALLOW_DEMO_PAYMENTS: "1", SMS_PROVIDER: "smsc", SMSC_API_KEY: "key", SMSC_SENDER: "LOTOS" });
    expect(a.payment.name).toBe("fake");
  });
  it("почта через SMTP требует SMTP_URL и MAIL_FROM", () => {
    expect(() => loadAdapters({ NODE_ENV: "development", NOTIFIER: "smtp" })).toThrow(/SMTP_URL/);
    const a = loadAdapters({ NODE_ENV: "development", NOTIFIER: "smtp", SMTP_URL: "smtp://127.0.0.1:2525", MAIL_FROM: "zapis@example.ru" });
    expect(a.notify.name).toBe("smtp");
  });
  it("неизвестный поставщик — ошибка", () => {
    expect(() => loadAdapters({ NODE_ENV: "development", PAYMENT_PROVIDER: "nobody" })).toThrow(/PAYMENT_PROVIDER/);
  });
  it("боевой набор: ЮKassa, SMS.ru, АТОЛ Онлайн", () => {
    const a = loadAdapters(PROD);
    expect([a.payment.name, a.sms.name, a.fiscal.name]).toEqual(["yookassa", "smsru", "atol"]);
  });
  it("касса-заглушка в production запрещена: чеки обязательны по 54-ФЗ", () => {
    expect(() => loadAdapters({ ...PROD, FISCALIZER: "log" })).toThrow(/FISCALIZER=log/);
  });
  it("каждому адаптеру — свои ключи; нет ключа — понятная ошибка при запуске", () => {
    expect(() => loadAdapters({ ...PROD, YOOKASSA_SECRET_KEY: "" })).toThrow(/YOOKASSA_SHOP_ID и YOOKASSA_SECRET_KEY/);
    expect(() => loadAdapters({ ...PROD, SMSRU_API_ID: "" })).toThrow(/SMSRU_API_ID/);
    expect(() => loadAdapters({ ...PROD, ATOL_INN: "" })).toThrow(/ATOL_INN/);
    expect(() => loadAdapters({ ...PROD, ATOL_SNO: "envd" })).toThrow(/ATOL_SNO/);
  });
  it("тестовые ключи ЮKassa в production запрещены", () => {
    expect(() => loadAdapters({ ...PROD, YOOKASSA_SECRET_KEY: "test_abc" })).toThrow(/тестовый ключ/);
  });
  it("демо-стенд в production: имитация оплаты по явному флагу, чеки тогда в логе", () => {
    const demo = { ...PROD, PAYMENT_PROVIDER: "fake", FISCALIZER: "log", ALLOW_DEMO_PAYMENTS: "1" };
    expect(loadAdapters(demo).fiscal.name).toBe("log");
    expect(() => loadAdapters({ ...demo, ALLOW_DEMO_PAYMENTS: "0" })).toThrow(/ALLOW_DEMO_PAYMENTS/);
  });
  it("демо-стенд: production-сборка с заглушками только при явном APP_MODE=demo", () => {
    const a = loadAdapters({ NODE_ENV: "production", APP_MODE: "demo" });
    expect([a.payment.name, a.sms.name, a.fiscal.name]).toEqual(["fake", "log", "log"]);
    expect(() => loadAdapters({ NODE_ENV: "production", APP_MODE: "live" })).toThrow(/PAYMENT_PROVIDER=fake/);
  });
  it("демо-стенд: коды доставляет адаптер — 2604 в лог, с SMS.ru — по правилам демо", () => {
    expect(loadAdapters({ NODE_ENV: "production", APP_MODE: "demo" }).deliverCode).toBeTypeOf("function");
    const a = loadAdapters({ NODE_ENV: "production", APP_MODE: "demo", SMS_PROVIDER: "smsru", SMSRU_API_ID: "KEY", SMSRU_SENDER: "LOTOS_EMAN" });
    expect(a.sms.name).toBe("smsru-demo");
    expect(a.deliverCode).toBeTypeOf("function");
    expect(loadAdapters(PROD).deliverCode).toBeUndefined();
    expect(loadAdapters({ NODE_ENV: "development" }).deliverCode).toBeUndefined();
  });
});
