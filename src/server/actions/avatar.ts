"use server";

import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLog, members } from "@/db/schema";
import { matchCatalog, VFC_KITS, type Jersey, type VfcKit } from "@/domain/jersey";
import { aiStatus, drawPortrait, readLoveWithAi } from "../ai";
import { requireMember } from "../auth";
import { readMedia, removeMedia, saveMedia, squareJpeg } from "../media";
import { tooManyAttempts } from "../rate-limit";
import { ART_ACTION, artQuota } from "../art-quota";

export type AvatarResult = { ok?: true; error?: string };
export type LoveResult = AvatarResult & { label?: string; recognized?: boolean };

/** The browser crops to a 1024 px JPEG (~150–500 KB). */
const MAX_UPLOAD = 2.5 * 1024 * 1024;
/** Attempts per day, failed ones included (protects the API budget); successes are limited per week. */
const ART_PER_DAY = 6;
const drawing = new Set<number>();

function files(memberId: number) {
  return getDb().select({ avatar: members.avatarFile, art: members.cardArtFile }).from(members).where(eq(members.id, memberId)).get();
}

export async function uploadAvatar(form: FormData): Promise<AvatarResult> {
  const me = await requireMember();
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "photoInvalid" };
  if (file.size > MAX_UPLOAD) return { error: "photoTooLarge" };
  let jpeg: Buffer;
  try {
    jpeg = await squareJpeg(Buffer.from(await file.arrayBuffer()), 1024);
  } catch {
    return { error: "photoInvalid" };
  }
  const old = files(me.id);
  const name = await saveMedia("avatar", me.id, jpeg);
  // a new face makes the old portrait wrong
  getDb().update(members).set({ avatarFile: name, cardArtFile: null, cardArtAt: null }).where(eq(members.id, me.id)).run();
  await removeMedia(old?.avatar ?? null);
  await removeMedia(old?.art ?? null);
  return { ok: true };
}

export async function removeAvatar(): Promise<AvatarResult> {
  const me = await requireMember();
  const old = files(me.id);
  getDb().update(members).set({ avatarFile: null, cardArtFile: null, cardArtAt: null }).where(eq(members.id, me.id)).run();
  await removeMedia(old?.avatar ?? null);
  await removeMedia(old?.art ?? null);
  return { ok: true };
}

/** Saves "who I love" and the VFC kit; finds the jersey (built-in list first, then the AI). */
export async function saveLove(input: { text: string; kit: VfcKit }): Promise<LoveResult> {
  const me = await requireMember();
  const text = typeof input?.text === "string" ? input.text.trim().replace(/\s+/g, " ") : "";
  if (text.length > 120) return { error: "loveTooLong" };
  const kit: VfcKit = input?.kit === "red" ? "red" : "white";
  const jersey: Jersey | null = text ? (matchCatalog(text) ?? (await readLoveWithAi(text))) : null;
  const before = JSON.stringify(me.jersey ?? VFC_KITS[me.vfcKit]);
  const after = JSON.stringify(jersey ?? VFC_KITS[kit]);
  const old = files(me.id);
  const changed = before !== after;
  getDb()
    .update(members)
    .set({ loveText: text || null, jersey, vfcKit: kit, ...(changed ? { cardArtFile: null, cardArtAt: null } : {}) })
    .where(eq(members.id, me.id))
    .run();
  if (changed) await removeMedia(old?.art ?? null);
  return { ok: true, label: jersey?.label, recognized: text ? !!jersey : undefined };
}

/** Lets the AI draw the card portrait from the photo and the jersey. */
export async function drawCardArt(): Promise<AvatarResult> {
  const me = await requireMember();
  if (!aiStatus().image) return { error: "aiOff" };
  if (!me.avatarFile) return { error: "noPhoto" };
  if (drawing.has(me.id)) return { error: "aiBusy" };
  if (artQuota(me.id).left === 0) return { error: "aiWeekLimit" };
  if (tooManyAttempts(`art:${me.id}`, ART_PER_DAY, 24 * 3600_000)) return { error: "aiLimit" };
  drawing.add(me.id);
  try {
    const photo = await readMedia(me.avatarFile);
    if (!photo) return { error: "noPhoto" };
    const art = await squareJpeg(await drawPortrait(photo, me.jersey ?? VFC_KITS[me.vfcKit]), 1024);
    const now = files(me.id);
    // the photo may have changed meanwhile: then this portrait is outdated
    if (now?.avatar !== me.avatarFile) return { error: "aiFailed" };
    const name = await saveMedia("art", me.id, art);
    getDb().transaction((tx) => {
      tx.update(members).set({ cardArtFile: name, cardArtAt: new Date() }).where(eq(members.id, me.id)).run();
      tx.insert(auditLog).values({ actorId: me.id, action: ART_ACTION, payload: { jersey: (me.jersey ?? VFC_KITS[me.vfcKit]).label } }).run();
    });
    await removeMedia(now?.art ?? null);
    return { ok: true };
  } catch (e) {
    console.warn("[ai] portrait:", (e as Error).message);
    return { error: "aiFailed" };
  } finally {
    drawing.delete(me.id);
  }
}
