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
    expect(codeDeps(a).genCode?.()).toBe(DEMO_CODE);
    set({ NODE_ENV: "development", APP_MODE: "" });
    expect(codeDeps(a).genCode).toBeUndefined();
  });
  it("в бою без соли для кодов запуск падает", () => {
    set({ NODE_ENV: "production", APP_MODE: "", SMS_CODE_PEPPER: "" });
    expect(() => codeDeps(a)).toThrow(/SMS_CODE_PEPPER/);
  });
});
