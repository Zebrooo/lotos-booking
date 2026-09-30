// src/ports/fiscal.ts
// Облачная касса: безналичные чеки по записи. Чек уходит покупателю на
// телефон (СМС от ОФД) или на почту — если указана, ОФД шлёт только на неё.
export type ReceiptRequest = {
  receiptId: number; bookingId: number; kind: "advance" | "settle" | "refund";
  amountKopecks: number; phone: string | null; email: string | null;
  /** Название услуги — предмет расчёта. */
  description: string;
};
export type ReceiptResult = { ok: true; externalId: string } | { ok: false; error: string };
/** Данные фискализации: номер ФН, номер ФД, фискальный признак, ссылка на чек у ОФД. */
export type FiscalData = { fn: string; fd: number; fp: number; ofdUrl?: string; at?: string };
export type ReceiptReport = { state: "done"; fiscal: FiscalData } | { state: "wait" } | { state: "fail"; error: string };

export interface Fiscalizer {
  readonly name: string;
  send(r: ReceiptRequest): Promise<ReceiptResult>;
  /** Результат фискализации принятого чека. У кассы-заглушки его нет. */
  report?(externalId: string): Promise<ReceiptReport>;
}
