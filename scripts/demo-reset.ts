// scripts/demo-reset.ts — только для демо-стенда (APP_MODE=demo): очищает данные
// и заново наполняет демо-клинику на сегодня. Запускается раз в сутки, иначе
// через пару дней «сегодня» в CRM опустеет. Схема и миграции не трогаются.
import postgres from "postgres";
import { seedDemoV2 } from "./seed-demo-v2.ts";

if (process.env.APP_MODE !== "demo") {
  console.error("demo-reset работает только при APP_MODE=demo: на боевом стенде он стёр бы данные пациентов");
  process.exit(1);
}
const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL не задан"); process.exit(1); }
const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  const tables = await sql<{ t: string }[]>`select quote_ident(tablename) as t from pg_tables
    where schemaname = 'public' and tablename not in ('schema_migrations', 'settings')`;
  await sql.unsafe(`truncate ${tables.map(r => r.t).join(", ")} restart identity cascade`);
  await sql`update settings set online_booking_paused = false, paused_at = null, paused_by = null, paused_reason = null, paused_comment = null`;
  await seedDemoV2(sql, new Date(), { staffPassword: process.env.DEMO_STAFF_PASSWORD || "lotos-demo" });
  console.info("демо-данные пересозданы на сегодня");
} finally {
  await sql.end();
}
