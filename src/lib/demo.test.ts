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
  it("на демо-стенде код доставляет адаптер, в разработке — случайный через СМС", () => {
    set({ NODE_ENV: "production", APP_MODE: "demo", SMS_CODE_PEPPER: "p" });
    const deliverCode = async () => ({ ok: true as const, code: DEMO_CODE, via: "log" });
    expect(codeDeps({ ...a, deliverCode }).deliver).toBe(deliverCode);
    set({ NODE_ENV: "development", APP_MODE: "" });
    expect(codeDeps(a)).not.toHaveProperty("deliver");
  });
  it("в бою без соли для кодов запуск падает", () => {
    set({ NODE_ENV: "production", APP_MODE: "", SMS_CODE_PEPPER: "" });
    expect(() => codeDeps(a)).toThrow(/SMS_CODE_PEPPER/);
  });
});
