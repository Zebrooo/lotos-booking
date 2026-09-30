// Приём СМС банка для сверки оплат: POST /api/bank/incoming
// Authorization: Bearer <BANK_INBOX_TOKEN>; тело — JSON {"text": "...", "receivedAt": "..."} или простой текст.
import { app } from "@/lib/app";
import { handleBankInbox } from "@/lib/bank/inbox";

export async function POST(req: Request) {
  const { sql, adapters } = app();
  const r = await handleBankInbox(sql, adapters.clock, process.env.BANK_INBOX_TOKEN || undefined, req);
  return Response.json(r.body, { status: r.status });
}
