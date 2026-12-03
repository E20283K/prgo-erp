import path from "path";
import fs from "fs/promises";
import { createHash, randomUUID } from "crypto";
import sharp from "sharp";

/**
 * Machine photos. An upload is stored shrunk to WebP next to a small thumbnail; screens that
 * show a machine as a tile (operator terminal) get the thumbnail URL instead of the photo.
 * Photos saved before this (full-size files or base64 data URLs) get their thumbnail on first use.
 */

const PUBLIC_DIR = path.join(process.cwd(), "public");
const UPLOAD_DIR = path.join(PUBLIC_DIR, "uploads", "machines");
const UPLOAD_URL = "/uploads/machines/";
const THUMB_CACHE_DIR = path.join(PUBLIC_DIR, "cache", "machine-thumbs");
const THUMB_CACHE_URL = "/cache/machine-thumbs/";

/** Long side of the stored photo: enough for the full-screen preview. */
const PHOTO_MAX_PX = 1600;
/** Box the thumbnail fits in: the terminal shows it at ~112px, doubled for dense screens. */
const THUMB_MAX_PX = 256;

const toPhoto = (input: Buffer) =>
  sharp(input, { failOn: "none" })
    .rotate()
    .resize(PHOTO_MAX_PX, PHOTO_MAX_PX, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

const toThumb = (input: Buffer) =>
  sharp(input, { failOn: "none" })
    .rotate()
    .resize(THUMB_MAX_PX, THUMB_MAX_PX, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 75 })
    .toBuffer();

const thumbNameOf = (photoName: string) => photoName.replace(/\.[^.]+$/, "") + ".thumb.webp";

/** Stores an uploaded photo shrunk to WebP, with its thumbnail; returns the photo URL. */
export async function saveMachineImage(input: Buffer): Promise<string> {
  const photo = await toPhoto(input);
  const thumb = await toThumb(photo);
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const name = `machine-${randomUUID()}.webp`;
  await fs.writeFile(path.join(UPLOAD_DIR, name), photo);
  await fs.writeFile(path.join(UPLOAD_DIR, thumbNameOf(name)), thumb);
  return UPLOAD_URL + name;
}

const exists = (p: string) =>
  fs.stat(p).then(
    (s) => s.isFile(),
    () => false,
  );

async function writeThumb(target: string, read: () => Promise<Buffer>) {
  if (await exists(target)) return;
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, await toThumb(await read()));
}

const resolved = new Map<string, Promise<string>>();

async function buildThumbUrl(imageUrl: string): Promise<string> {
  if (imageUrl.startsWith(UPLOAD_URL)) {
    const name = path.basename(decodeURIComponent(imageUrl.slice(UPLOAD_URL.length)));
    const thumbName = thumbNameOf(name);
    await writeThumb(path.join(UPLOAD_DIR, thumbName), () => fs.readFile(path.join(UPLOAD_DIR, name)));
    return UPLOAD_URL + thumbName;
  }
  const dataUrl = /^data:image\/[a-z0-9.+-]+;base64,/i.exec(imageUrl);
  if (dataUrl) {
    const thumbName = createHash("sha1").update(imageUrl).digest("hex") + ".webp";
    await writeThumb(path.join(THUMB_CACHE_DIR, thumbName), async () =>
      Buffer.from(imageUrl.slice(dataUrl[0].length), "base64"),
    );
    return THUMB_CACHE_URL + thumbName;
  }
  return imageUrl;
}

/**
 * Thumbnail URL for a machine photo; the photo URL itself when no thumbnail can be made.
 * Results are kept for the life of the process, so a polled screen pays the cost once.
 */
export async function machineThumbUrl(imageUrl: string | null | undefined): Promise<string | null> {
  if (!imageUrl) return null;
  const key = imageUrl.startsWith("data:") ? createHash("sha1").update(imageUrl).digest("hex") : imageUrl;
  let pending = resolved.get(key);
  if (!pending) {
    pending = buildThumbUrl(imageUrl).catch((error) => {
      console.error("machineThumbUrl:", error);
      resolved.delete(key);
      return imageUrl;
    });
    resolved.set(key, pending);
  }
  return pending;
}
