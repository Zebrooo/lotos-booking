import { describe, it, expect } from "vitest";
import { parseBankCredit } from "./parse";

describe("сумма зачисления из СМС банка", () => {
  it("зачисления и входящие переводы — сумма до баланса", () => {
    expect(parseBankCredit("900: Зачисление 400р от ГОРЕЛОВ Д.Ю. Баланс 15250.50р")).toEqual({ credit: true, amountKopecks: 40000 });
    expect(parseBankCredit("Перевод от НИНА ПЕТРОВНА Г. на сумму 400.00 RUB. Баланс: 12 000,00 RUB")).toEqual({ credit: true, amountKopecks: 40000 });
    expect(parseBankCredit("СЧЁТ1234 12:05 зачисление 1 200,50р Баланс 5 000р")).toEqual({ credit: true, amountKopecks: 120050 });
    expect(parseBankCredit("Поступление 400 ₽ по СБП от Ивана И.")).toEqual({ credit: true, amountKopecks: 40000 });
    expect(parseBankCredit("Вам перевели 400 руб. через СБП")).toEqual({ credit: true, amountKopecks: 40000 });
  });
  it("списания, покупки и сообщения без суммы — не поступления", () => {
    expect(parseBankCredit("Покупка 400р Магнит Баланс 1000р")).toEqual({ credit: false, reason: "не зачисление" });
    expect(parseBankCredit("Списание 400р по договору")).toEqual({ credit: false, reason: "не зачисление" });
    expect(parseBankCredit("Зачисление на счёт. Подробности в приложении")).toEqual({ credit: false, reason: "нет суммы" });
    expect(parseBankCredit("Код подтверждения 1234")).toEqual({ credit: false, reason: "не зачисление" });
  });
  it("ручной ввод без слова «зачисление» — берём первую сумму", () => {
    expect(parseBankCredit("400р Гаврилова Н. П. 13:51", { requireCredit: false })).toEqual({ credit: true, amountKopecks: 40000 });
  });
});
