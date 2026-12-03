import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { testDb, truncateAll } from "./helpers";
import type { Sql } from "@/lib/db/client";
import { ingestBankMessage, handleBankInbox } from "@/lib/bank/inbox";

let sql: Sql;
beforeAll(() => { sql = testDb(); });
afterAll(async () => { await sql.end(); });
beforeEach(async () => { await truncateAll(sql); });

const now = new Date("2026-09-24T09:32:00Z");
const clock = { now: () => now };
const req = (body: string, headers: Record<string, string> = {}) => new Request("http://x/api/bank/incoming", { method: "POST", body, headers });

describe("поступления из банка", () => {
  it("СМС о зачислении сохраняется один раз; списание — нет", async () => {
    expect(await ingestBankMessage(sql, clock, { text: "900: Зачисление 400р от ГОРЕЛОВ Д.Ю. Баланс 15250.50р", source: "sms" })).toMatchObject({ stored: true });
    expect(await ingestBankMessage(sql, clock, { text: "900: Зачисление 400р от ГОРЕЛОВ Д.Ю. Баланс 15250.50р", source: "sms" })).toEqual({ stored: false, reason: "уже есть" });
    expect(await ingestBankMessage(sql, clock, { text: "Покупка 400р Магнит", source: "sms" })).toEqual({ stored: false, reason: "не зачисление" });
    expect(await sql`select amount_kopecks, source, received_at from bank_incoming`).toEqual([{ amountKopecks: 40000, source: "sms", receivedAt: now }]);
  });

  it("ручной ввод из CRM: без слова «зачисление», кто внёс — в аудите", async () => {
    await sql`insert into admins (email, password_hash, full_name) values ('a@x', 'x', 'А')`;
    const [a] = await sql<{ id: number }[]>`select id from admins`;
    expect(await ingestBankMessage(sql, clock, { text: "400р Гаврилова Н. П. 13:51", source: "manual", adminId: a!.id })).toMatchObject({ stored: true });
    expect(await sql`select action from audit`).toEqual([{ action: "bank_manual" }]);
    expect(await ingestBankMessage(sql, clock, { text: "  ", source: "manual", adminId: a!.id })).toEqual({ stored: false, reason: "нет суммы" });
  });

  it("адрес для пересылки: без ключа в настройках — выключен; чужой ключ — 401; JSON и простой текст", async () => {
    expect((await handleBankInbox(sql, clock, undefined, req("x"))).status).toBe(404);
    expect((await handleBankInbox(sql, clock, "secret-key-123", req("x", { authorization: "Bearer wrong" }))).status).toBe(401);
    const ok = await handleBankInbox(sql, clock, "secret-key-123", req(JSON.stringify({ text: "Зачисление 400р от ИВАНОВ И.", receivedAt: "2026-09-24T09:30:00Z" }), { authorization: "Bearer secret-key-123", "content-type": "application/json" }));
    expect(ok).toMatchObject({ status: 200 });
    const plain = await handleBankInbox(sql, clock, "secret-key-123", req("Вам перевели 400 руб. через СБП", { authorization: "Bearer secret-key-123", "content-type": "text/plain" }));
    expect(plain).toMatchObject({ status: 200 });
    const skip = await handleBankInbox(sql, clock, "secret-key-123", req(JSON.stringify({ message: "Код 1234" }), { authorization: "Bearer secret-key-123", "content-type": "application/json" }));
    expect(skip).toEqual({ status: 200, body: { stored: false, reason: "не зачисление" } });
    const rows = await sql<{ receivedAt: Date }[]>`select received_at from bank_incoming order by id`;
    expect(rows.map(r => r.receivedAt.toISOString())).toEqual(["2026-09-24T09:30:00.000Z", now.toISOString()]);
  });
});
