// Событие для календаря телефона (кнопка «В календарь» на экране «Готово»):
// iCalendar-файл одной записи, отдаётся ссылкой data: без отдельного адреса.
export type IcsEvent = { uid: string; start: Date; end: Date; title: string; location: string; description: string; url: string; now: Date };

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function bookingIcs(e: IcsEvent): string {
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lotos//Booking//RU", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${stamp(e.now)}`, `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`,
    `SUMMARY:${esc(e.title)}`, `LOCATION:${esc(e.location)}`, `DESCRIPTION:${esc(e.description)}`, `URL:${e.url}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}

export const icsHref = (ics: string) => `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
