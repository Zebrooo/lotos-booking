import { describe, it, expect, afterEach } from "vitest";
import { codeDeps, isDemo, isLive, DEMO_CODE } from "./demo";

const a = { sms: { name: "log", send: async () => ({ ok: true as const, messageId: "1" }) }, clock: { now: () => new Date() } };
const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });
const set = (env: Record<string, string | undefined>) => { process.env = { ...saved, ...env } as NodeJS.ProcessEnv; };

describe("демо-режим", () => {
  it("боевой режим — production без APP_MODE=demo", () => {
    expect(isLive({ NODE_ENV: "production" })).toBe(true);
    expect(isLive({ NODE_ENV: "production", APP_MODE: "demo" })).toBe(false);
    expect(isDemo({ APP_MODE: "demo" })).toBe(true);
  });
  it("в демо код из СМС постоянный, в разработке — случайный", () => {
    set({ NODE_ENV: "production", APP_MODE: "demo", SMS_CODE_PEPPER: "p" });
    expect(codeDeps(a).genCode?.("+79990000000")).toBe(DEMO_CODE);
    set({ NODE_ENV: "development", APP_MODE: "" });
    expect(codeDeps(a).genCode).toBeUndefined();
  });
  it("в бою без соли для кодов запуск падает", () => {
    set({ NODE_ENV: "production", APP_MODE: "", SMS_CODE_PEPPER: "" });
    expect(() => codeDeps(a)).toThrow(/SMS_CODE_PEPPER/);
  });
  it("с настоящим шлюзом тестировщику — случайный код, остальным — 2604", () => {
    set({ NODE_ENV: "production", APP_MODE: "demo", SMS_CODE_PEPPER: "p", SMS_PROVIDER: "smsru", DEMO_SMS_ALLOWLIST: "+79001234567" });
    const gen = codeDeps(a).genCode!;
    expect(gen("+79124412017")).toBe(DEMO_CODE);
    const codes = new Set(Array.from({ length: 20 }, () => gen("+79001234567")));
    expect(codes.size).toBeGreaterThan(1);
    expect([...codes].every(c => /^\d{4}$/.test(c))).toBe(true);
  });
});
