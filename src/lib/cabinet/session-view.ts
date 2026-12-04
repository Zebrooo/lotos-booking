// Чтение сессии кабинета в серверных компонентах: cookie → телефон → владелец.
import { cache } from "react";
import { app } from "@/lib/app";
import { phoneBySession, cabinetOwner, type CabinetOwner } from "./session";
import { readSessionCookie } from "./cookie";
import { cabinetBrief, type CabinetBrief } from "./data";

export async function currentPhone(): Promise<string | null> {
  const token = await readSessionCookie();
  if (!token) return null;
  const { sql, adapters } = app();
  return phoneBySession(sql, adapters.clock, token);
}

export async function currentOwner(): Promise<CabinetOwner | null> {
  const phone = await currentPhone();
  if (!phone) return null;
  const { sql, adapters } = app();
  return cabinetOwner(sql, adapters.clock, phone);
}

/** Буква имени для кружка в шапке; null — пациент не вошёл. */
export async function currentPatientInitial(): Promise<string | null> {
  return (await currentOwner())?.initial ?? null;
}

/**
 * Лёгкая сводка вошедшего пациента (владелец, число новых документов, ближайшая
 * запись) — для шапки, нижнего меню и главной. Кэш React на запрос: шапка и
 * страница делят один результат, повторных запросов нет.
 */
export const currentBrief = cache(async (): Promise<CabinetBrief | null> => {
  const phone = await currentPhone();
  if (!phone) return null;
  const { sql, adapters } = app();
  return cabinetBrief(sql, adapters.clock, phone);
});
