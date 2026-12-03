"use server";

import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { members } from "@/db/schema";
import { routing } from "@/i18n/routing";
import { getCurrentMember } from "../auth";

/** Remembers the chosen language for logged-in members (used after login). */
export async function saveLocale(locale: string) {
  const me = await getCurrentMember();
  if (!me || !routing.locales.includes(locale as never)) return;
  getDb().update(members).set({ locale: locale as "vi" | "de" }).where(eq(members.id, me.id)).run();
}
