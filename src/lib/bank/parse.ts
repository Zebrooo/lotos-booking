// Сумма зачисления из СМС банка. Формат СМС у каждого банка свой, поэтому
// разбор нарочно простой: слово-признак зачисления и первая сумма после
// него — сумма баланса идёт позже. Списания и покупки отбрасываем.
const CREDIT = /(зачислен|поступлен|пополнен|входящий перевод|перевод от|вам перевели|получен перевод)/i;
const DEBIT = /(списан|покупка|оплата товар|снятие|выдача налич)/i;
// «\b» в JS не видит границу у кириллицы — после «р» проверяем, что дальше не буква.
const AMOUNT = /(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)(?:[.,](\d{1,2}))?\s?(?:руб|р(?![а-яё])|₽|rub(?![a-z]))/i;

export type BankCredit = { credit: true; amountKopecks: number } | { credit: false; reason: string };

export function parseBankCredit(text: string, opts: { requireCredit?: boolean } = {}): BankCredit {
  const requireCredit = opts.requireCredit ?? true;
  const kw = CREDIT.exec(text);
  if (requireCredit && (!kw || DEBIT.test(text.slice(0, kw.index)))) return { credit: false, reason: "не зачисление" };
  const from = kw ? kw.index : 0;
  const m = AMOUNT.exec(text.slice(from)) ?? (requireCredit ? null : AMOUNT.exec(text));
  if (!m) return { credit: false, reason: "нет суммы" };
  const rub = Number(m[1]!.replace(/[ \u00a0]/g, ""));
  const kop = m[2] ? Number(m[2].padEnd(2, "0")) : 0;
  const amountKopecks = rub * 100 + kop;
  return amountKopecks > 0 ? { credit: true, amountKopecks } : { credit: false, reason: "нет суммы" };
}
