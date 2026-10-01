// Демо-стенд с настоящим СМС-шлюзом: в демо-данных у пациентов правдоподобные
// номера, и фон шлёт им напоминания. Чтобы СМС не уходили чужим людям,
// настоящий шлюз получает только номера из списка тестировщиков
// (DEMO_SMS_ALLOWLIST), остальные сообщения идут в лог.
import type { SmsSender } from "@/ports/sms";

export function guardDemoSms(real: SmsSender, fallback: SmsSender, allow: Set<string>): SmsSender {
  return {
    name: `${real.name}-demo`,
    send: (phone, text) => (allow.has(phone) ? real.send(phone, text) : fallback.send(phone, text)),
  };
}
