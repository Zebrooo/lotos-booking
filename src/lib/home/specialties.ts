// Главная: специальности считаются из списка врачей, поиск идёт в браузере.
// Чистые функции — одинаково работают на сервере и в клиентском компоненте.
import { plural } from "@/lib/format";

export type HomeDoctor = {
  id: number; surname: string; given: string; spec: string; hasGroup: boolean;
  /** Подпись ближайшего времени («завтра, 09:00») и момент в мс; null — мест нет. */
  nearest: string; nearestAt: number | null;
  services: { name: string; priceKopecks: number }[];
};

export type SpecIcon = "steth" | "heart" | "drop" | "brain" | "flower" | "kidney" | "ear" | "eye";
export type Specialty = { name: string; label: string; icon: SpecIcon; count: string; meta: string };

export const SPEC_ORDER = ["Терапевт", "Кардиолог", "Эндокринолог", "Невролог", "Гинеколог", "Уролог", "Оториноларинголог", "Офтальмолог"];
const ICONS: Record<string, SpecIcon> = {
  "Терапевт": "steth", "Кардиолог": "heart", "Эндокринолог": "drop", "Невролог": "brain",
  "Гинеколог": "flower", "Уролог": "kidney", "Оториноларинголог": "ear", "Офтальмолог": "eye",
};
/** Короткие подписи для карточек: полное название не помещается в две колонки телефона. */
const LABELS: Record<string, string> = { "Оториноларинголог": "ЛОР" };

export const specLabel = (spec: string) => LABELS[spec] ?? spec;
export const doctorsWord = (n: number) => `${n} ${plural(n, "врач", "врача", "врачей")}`;

/** Специальности в порядке прототипа, остальные — по алфавиту. */
export function specNames(doctors: Pick<HomeDoctor, "spec">[]): string[] {
  const known = new Set(doctors.map(d => d.spec).filter(Boolean));
  return [...SPEC_ORDER.filter(s => known.has(s)), ...[...known].filter(s => !SPEC_ORDER.includes(s)).sort((a, b) => a.localeCompare(b, "ru"))];
}

const isConsult = (name: string) => /консультац|при[её]м/i.test(name);

/**
 * Карточки специальностей: число врачей и подсказка — до двух услуг кроме
 * консультации, а если их нет — ближайшее свободное время.
 */
export function specialties(doctors: HomeDoctor[]): Specialty[] {
  return specNames(doctors).map(name => {
    const list = doctors.filter(d => d.spec === name);
    const extra = [...new Set(list.flatMap(d => d.services.map(s => s.name)).filter(n => !isConsult(n)))].slice(0, 2);
    const soonest = list.filter(d => d.nearestAt != null).sort((a, b) => a.nearestAt! - b.nearestAt!)[0];
    const hint = extra.length ? extra.join(", ") : soonest ? `ближайшее ${soonest.nearest}` : "";
    const count = doctorsWord(list.length);
    return { name, label: specLabel(name), icon: ICONS[name] ?? "steth", count, meta: hint ? `${count} · ${hint}` : count };
  });
}

/** Поиск по фамилии, имени, специальности и услугам; spec — фильтр («Все» — без него). */
export function filterDoctors<T extends Pick<HomeDoctor, "surname" | "given" | "spec" | "services">>(doctors: T[], spec: string, q: string): T[] {
  const needle = q.trim().toLowerCase();
  return doctors.filter(d => (spec === "Все" || d.spec === spec) && (!needle
    || `${d.surname} ${d.given}`.toLowerCase().includes(needle) || d.spec.toLowerCase().includes(needle)
    || d.services.some(s => s.name.toLowerCase().includes(needle))));
}
