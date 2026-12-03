export type SmsResult = { ok: true; messageId: string } | { ok: false; error: string };
export interface SmsSender {
  readonly name: string;
  send(phone: string, text: string): Promise<SmsResult>;
}

/**
 * Доставка кода подтверждения: сама выбирает код и шлюз. via — имя шлюза,
 * которым код ушёл («log» — заглушка: СМС никуда не отправлялось).
 */
export type CodeDelivery = (phone: string, text: (code: string) => string) =>
  Promise<{ ok: true; code: string; via: string } | { ok: false; error: string }>;
