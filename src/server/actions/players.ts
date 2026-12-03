"use server";

import { requireMember } from "../auth";
import { getPlayer, type PlayerView } from "../players";

/** Profile data for the player fly-in. Same data as the player page; never includes social scores. */
export async function loadPlayer(id: number): Promise<PlayerView | null> {
  await requireMember();
  if (!Number.isInteger(id)) return null;
  const p = getPlayer(id);
  return p;
}
