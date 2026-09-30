// Какие чеки уходят в облачную кассу, а какие пробивает регистратура.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { testDb, truncateAll } from "./helpers";
import type { Sql } from "@/lib/db/client";
import type { Fiscalizer, ReceiptRequest } from "@/ports/fiscal";
import { seedDemoV2 } from "../../scripts/seed-demo-v2.ts";
import { crmBookings } from "@/lib/crm/data";
import { recordCash, staffDone, markArrived, reconcile, staffCancel, giveManualRefund } from "@/lib/crm/actions";
import { sendPendingReceipts, checkReceipts } from "@/lib/jobs/sweeps";

let sql: Sql;
beforeAll(() => { sql = testDb(); });
afterAll(async () => { await sql.end(); });
beforeEach(async () => { await truncateAll(sql); });

const now = new Date("2026-09-24T09:32:00Z");
const clock = { now: () => now };
function capture(report?: Fiscalizer["report"]): Fiscalizer & { sent: ReceiptRequest[] } {
  const sent: ReceiptRequest[] = [];
  return { name: "atol", sent, send: async r => { sent.push(r); return { ok: true, externalId: `uuid-${r.receiptId}` }; }, report };
}
async function seeded() {
  await seedDemoV2(sql, now, { staffPassword: "x" });
  const [admin] = await sql<{ id: number }[]>`select id from admins where role = 'admin'`;
  const all = await crmBookings(sql, clock, { from: "2026-09-24", to: "2026-09-25" });
  return { adminId: admin!.id, by: (n: string) => all.find(b => b.patientFull === n)! };
}
const receiptsOf = (id: number) => sql<{ kind: string; issuer: string; status: string; provider: string | null }[]>`
  select kind, issuer, status, provider from receipts where booking_id = ${id} order by id`;

describe("кто пробивает чек", () => {
  it("наличные на стойке и зачёт при оказании — касса регистратуры; в облачную кассу не уходят", async () => {
    const { adminId, by } = await seeded();
    const b = by("Юсупов Ринат Маратович");
    await recordCash(sql, clock, { bookingId: b.id, adminId });
    await markArrived(sql, clock, { bookingId: b.id, adminId });
    await staffDone(sql, clock, { bookingId: b.id, adminId });
    expect(await receiptsOf(b.id)).toEqual([
      { kind: "advance", issuer: "desk", status: "sent", provider: "desk" },
      { kind: "settle", issuer: "desk", status: "sent", provider: "desk" }]);
    const fiscal = capture();
    await sendPendingReceipts(sql, fiscal);
    expect(fiscal.sent.filter(r => r.bookingId === b.id)).toEqual([]);
  });

  it("сверенный перевод — облачная касса, чек на телефон; возврат наличными — регистратура", async () => {
    const { adminId, by } = await seeded();
    const b = by("Горелов Денис Юрьевич");
    const [inc] = await sql<{ id: number }[]>`select id from bank_incoming where text like '%ГОРЕЛОВ%'`;
    await reconcile(sql, clock, { incomingId: inc!.id, bookingId: b.id, adminId });
    expect(await receiptsOf(b.id)).toEqual([{ kind: "advance", issuer: "online", status: "pending", provider: null }]);
    const fiscal = capture();
    await sendPendingReceipts(sql, fiscal);
    expect(fiscal.sent.find(r => r.bookingId === b.id)).toMatchObject({ kind: "advance", amountKopecks: 40000, phone: "+79519127340", description: "Консультация эндокринолога" });

    const c = by("Ефимова Валентина Ивановна");
    await staffCancel(sql, clock, { bookingId: c.id, initiator: "clinic", adminId });
    await giveManualRefund(sql, clock, { bookingId: c.id, adminId });
    expect((await receiptsOf(c.id)).map(r => [r.kind, r.issuer])).toEqual([["advance", "desk"], ["refund", "desk"]]);
  });

  it("проверка облачных чеков: фискальные данные сохраняются, отказ кассы виден", async () => {
    const { adminId, by } = await seeded();
    const [inc] = await sql<{ id: number }[]>`select id from bank_incoming where text like '%ГОРЕЛОВ%'`;
    const g = by("Горелов Денис Юрьевич");
    await reconcile(sql, clock, { incomingId: inc!.id, bookingId: g.id, adminId });
    const [inc2] = await sql<{ id: number }[]>`select id from bank_incoming where text like '%НИНА%'`;
    const n = by("Гаврилова Нина Петровна");
    await reconcile(sql, clock, { incomingId: inc2!.id, bookingId: n.id, adminId });
    const fiscal = capture(async uuid => uuid.endsWith(String((await receiptIdOf(g.id))))
      ? { state: "done", fiscal: { fn: "7281440500141372", fd: 133, fp: 3449555941, ofdUrl: "https://ofd.example/r/133" } }
      : { state: "fail", error: "Неверный ИНН" });
    await sendPendingReceipts(sql, fiscal);
    expect(await checkReceipts(sql, fiscal, clock)).toBe(2);
    const [rg] = await sql<{ status: string; fiscal: { ofdUrl: string } }[]>`select status, fiscal from receipts where booking_id = ${g.id}`;
    expect(rg).toMatchObject({ status: "sent", fiscal: { ofdUrl: "https://ofd.example/r/133" } });
    const [rn] = await sql<{ status: string; lastError: string }[]>`select status, last_error from receipts where booking_id = ${n.id}`;
    expect(rn).toEqual({ status: "failed", lastError: "Неверный ИНН" });
    expect(await checkReceipts(sql, fiscal, clock)).toBe(0);
  });
});
const receiptIdOf = async (bookingId: number) => (await sql<{ id: number }[]>`select id from receipts where booking_id = ${bookingId}`)[0]!.id;
