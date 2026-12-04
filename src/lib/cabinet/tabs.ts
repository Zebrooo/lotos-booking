// Вкладки личного кабинета и разбор ?tab= из адреса — общее для сервера и браузера.
export type CabinetTab = "overview" | "visits" | "docs" | "pays" | "profile";
export const CABINET_TABS: readonly CabinetTab[] = ["overview", "visits", "docs", "pays", "profile"];
export const cabinetTab = (x: unknown): CabinetTab | null => CABINET_TABS.find(t => t === x) ?? null;
