import "server-only";
import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/** Uploaded images live next to the database (or in UPLOAD_DIR), never in the repo. */
export const uploadDir = () => process.env.UPLOAD_DIR ?? path.join(path.dirname(process.env.DATABASE_PATH ?? "./data/vfc.db"), "uploads");

const NAME = /^(avatar|art)-\d+-[A-Za-z0-9_-]{12}\.jpg$/;
export const isMediaName = (name: string) => NAME.test(name);
export const mediaUrl = (name: string | null) => (name ? `/api/media/${name}` : null);

/** Re-encodes an image as a square JPEG (drops EXIF incl. location). Throws on non-images. */
export async function squareJpeg(input: Buffer, size: number): Promise<Buffer> {
  return sharp(input, { limitInputPixels: 40_000_000 }).rotate().resize(size, size, { fit: "cover", position: "attention" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
}

export async function saveMedia(kind: "avatar" | "art", memberId: number, data: Buffer): Promise<string> {
  const name = `${kind}-${memberId}-${randomBytes(9).toString("base64url")}.jpg`;
  await fs.mkdir(uploadDir(), { recursive: true });
  await fs.writeFile(path.join(uploadDir(), name), data);
  return name;
}

export async function readMedia(name: string): Promise<Buffer | null> {
  if (!isMediaName(name)) return null;
  return fs.readFile(path.join(uploadDir(), name)).catch(() => null);
}

export async function removeMedia(name: string | null) {
  if (name && isMediaName(name)) await fs.rm(path.join(uploadDir(), name), { force: true });
}
