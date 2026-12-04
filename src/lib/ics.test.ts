import { describe, expect, it } from "vitest";
import { bookingIcs, icsHref } from "./ics";

describe("bookingIcs", () => {
  const ics = bookingIcs({
    uid: "1042@lotos", start: new Date("2026-12-04T04:40:00Z"), end: new Date("2026-12-04T05:10:00Z"), now: new Date("2026-12-03T10:00:00.123Z"),
    title: "Консультация терапевта · Морозов С. А.", location: "Еманжелинск, ул. Гагарина, 12А", description: "Приходите за 10 минут;\nвозьмите паспорт", url: "https://example.test/moya-zapis/x",
  });
  it("время в UTC без миллисекунд, строки через CRLF", () => {
    expect(ics).toContain("DTSTART:20261204T044000Z\r\n");
    expect(ics).toContain("DTEND:20261204T051000Z\r\n");
    expect(ics).toContain("DTSTAMP:20261203T100000Z\r\n");
  });
  it("экранирует запятые, точки с запятой и переводы строк", () => {
    expect(ics).toContain("LOCATION:Еманжелинск\\, ул. Гагарина\\, 12А");
    expect(ics).toContain("DESCRIPTION:Приходите за 10 минут\\;\\nвозьмите паспорт");
  });
  it("ссылка data: с типом календаря", () => {
    expect(icsHref(ics).startsWith("data:text/calendar;charset=utf-8,BEGIN%3AVCALENDAR")).toBe(true);
  });
});
