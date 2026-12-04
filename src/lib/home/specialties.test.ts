import { describe, expect, it } from "vitest";
import { filterDoctors, specialties, specNames, type HomeDoctor } from "./specialties";

const doc = (id: number, surname: string, spec: string, services: string[], nearestAt: number | null = null, nearest = "нет мест"): HomeDoctor => ({
  id, surname, given: "Имя Отчество", spec, hasGroup: false, nearest, nearestAt,
  services: services.map((name, i) => ({ name, priceKopecks: 100000 + i })),
});

const doctors = [
  doc(1, "Морозов", "Терапевт", ["Консультация терапевта"], 2000, "завтра, 10:00"),
  doc(2, "Белова", "Терапевт", ["Консультация терапевта", "Повторный приём"], 1000, "завтра, 09:00"),
  doc(3, "Жаворонкова", "Кардиолог", ["Консультация кардиолога", "УЗИ сердца (ЭхоКГ)", "Холтер", "ЭКГ"]),
  doc(4, "Ушаков", "Оториноларинголог", ["Консультация"]),
  doc(5, "Аистов", "Аллерголог", ["Консультация"]),
];

describe("specialties", () => {
  it("идут в порядке прототипа, неизвестные — в конце", () => {
    expect(specNames(doctors)).toEqual(["Терапевт", "Кардиолог", "Оториноларинголог", "Аллерголог"]);
  });

  it("считает врачей и даёт подсказку: услуги, иначе ближайшее время", () => {
    const [ter, card, lor, allerg] = specialties(doctors);
    expect(ter).toMatchObject({ count: "2 врача", meta: "2 врача · ближайшее завтра, 09:00", icon: "steth" });
    expect(card).toMatchObject({ count: "1 врач", meta: "1 врач · УЗИ сердца (ЭхоКГ), Холтер", icon: "heart" });
    expect(lor).toMatchObject({ label: "ЛОР", meta: "1 врач", icon: "ear" });
    expect(allerg!.label).toBe("Аллерголог");
  });
});

describe("filterDoctors", () => {
  it("ищет по фамилии, услуге и специальности с учётом фильтра", () => {
    expect(filterDoctors(doctors, "Все", "белов").map(d => d.id)).toEqual([2]);
    expect(filterDoctors(doctors, "Все", "эхокг").map(d => d.id)).toEqual([3]);
    expect(filterDoctors(doctors, "Терапевт", "").map(d => d.id)).toEqual([1, 2]);
    expect(filterDoctors(doctors, "Кардиолог", "белов")).toEqual([]);
  });
});
