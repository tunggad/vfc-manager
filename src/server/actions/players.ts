"use server";

import { getCurrentMember } from "../auth";
import { getPlayer, publicPlayer, type PlayerView } from "../players";

/**
 * Profile data for the player fly-in. Same data as the player page; never includes social scores.
 * Visitors who are not signed in get the public view (no height, weight or photos).
 */
export async function loadPlayer(id: number): Promise<PlayerView | null> {
  if (!Number.isInteger(id)) return null;
  const p = getPlayer(id);
  if (!p) return null;
  return (await getCurrentMember()) ? p : publicPlayer(p);
}
