// Список номеров через запятую из переменной окружения → множество в формате +7XXXXXXXXXX.
// Без импортов: им пользуются и адаптеры, и сценарии.
export function parsePhoneList(raw: string | undefined): Set<string> {
  const out = new Set<string>();
  for (const part of (raw ?? "").split(/[,;\n]+/)) {
    let d = part.replace(/\D/g, "");
    if (d.length === 10) d = `7${d}`;
    if (d.length === 11 && (d[0] === "7" || d[0] === "8")) out.add(`+7${d.slice(1)}`);
  }
  return out;
}
