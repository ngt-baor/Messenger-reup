// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

/**
 * Pure pixel helpers that turn a picked photo into a sticker: drop a plain background, trim the empty
 * margin and add the white outline Messenger stickers have. They work on `{ data, width, height }`
 * (the shape of ImageData) so they run the same in tests and in the browser.
 */

export interface PixelImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Longest side of the final sticker, outline included. */
export const STICKER_OUTPUT_MAX = 512;

const ALPHA_VISIBLE = 8;
const BACKGROUND_TOLERANCE = 38;
const CORNER_SPREAD = 44;

export function createPixelImage(width: number, height: number): PixelImage {
  return { data: new Uint8ClampedArray(width * height * 4), width, height };
}

function colourDistance(d: Uint8ClampedArray, i: number, r: number, g: number, b: number): number {
  const dr = d[i] - r;
  const dg = d[i + 1] - g;
  const db = d[i + 2] - b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/** True when a noticeable part of the picture is already see-through (a PNG cut-out, for example). */
export function hasTransparency(img: PixelImage): boolean {
  const { data, width, height } = img;
  const total = width * height;
  if (total === 0) return false;
  let clear = 0;
  for (let p = 0; p < total; p++) {
    if (data[p * 4 + 3] < 200) clear++;
  }
  return clear / total > 0.02;
}

function cornerColour(img: PixelImage, cx: number, cy: number): [number, number, number] {
  const { data, width, height } = img;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      const x = Math.min(width - 1, Math.max(0, cx + dx * (cx === 0 ? 1 : -1)));
      const y = Math.min(height - 1, Math.max(0, cy + dy * (cy === 0 ? 1 : -1)));
      const i = (y * width + x) * 4;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      n++;
    }
  }
  return [r / n, g / n, b / n];
}

/**
 * Makes a plain background see-through. It only acts when the four corners share one colour and the
 * picture has no transparency yet, then floods inward from the border so colours of the same value
 * inside the subject are kept. Returns true when something was removed.
 */
export function removePlainBackground(
  img: PixelImage,
  tolerance: number = BACKGROUND_TOLERANCE,
): boolean {
  const { data, width, height } = img;
  if (width < 4 || height < 4) return false;
  if (hasTransparency(img)) return false;

  const corners = [
    cornerColour(img, 0, 0),
    cornerColour(img, width - 1, 0),
    cornerColour(img, 0, height - 1),
    cornerColour(img, width - 1, height - 1),
  ];
  const bg: [number, number, number] = [
    corners.reduce((s, c) => s + c[0], 0) / 4,
    corners.reduce((s, c) => s + c[1], 0) / 4,
    corners.reduce((s, c) => s + c[2], 0) / 4,
  ];
  for (const c of corners) {
    const dr = c[0] - bg[0];
    const dg = c[1] - bg[1];
    const db = c[2] - bg[2];
    if (Math.sqrt(dr * dr + dg * dg + db * db) > CORNER_SPREAD) return false;
  }

  const total = width * height;
  const seen = new Uint8Array(total);
  const stack: number[] = [];
  const push = (x: number, y: number): void => {
    const p = y * width + x;
    if (seen[p]) return;
    if (colourDistance(data, p * 4, bg[0], bg[1], bg[2]) > tolerance) return;
    seen[p] = 1;
    stack.push(p);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length > 0) {
    const p = stack.pop() as number;
    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }

  let removed = 0;
  for (let p = 0; p < total; p++) {
    if (seen[p]) removed++;
  }
  // A "background" that swallows almost everything, or almost nothing, was a wrong guess.
  if (removed < total * 0.04 || removed > total * 0.96) return false;

  // Soften the one-pixel rim next to the removed area so the cut-out edge is not jagged.
  const rim: number[] = [];
  for (let p = 0; p < total; p++) {
    if (seen[p]) continue;
    const x = p % width;
    const y = (p - x) / width;
    if (
      (x > 0 && seen[p - 1]) ||
      (x < width - 1 && seen[p + 1]) ||
      (y > 0 && seen[p - width]) ||
      (y < height - 1 && seen[p + width])
    ) {
      rim.push(p);
    }
  }
  for (let p = 0; p < total; p++) {
    if (seen[p]) data[p * 4 + 3] = 0;
  }
  for (const p of rim) data[p * 4 + 3] = Math.min(data[p * 4 + 3], 150);
  return true;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Smallest box holding every visible pixel, or null when the picture is empty. */
export function contentBounds(img: PixelImage): Bounds | null {
  const { data, width, height } = img;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > ALPHA_VISIBLE) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Copies a region into a new picture, padded with `pad` transparent pixels on every side. */
export function cropWithPadding(img: PixelImage, box: Bounds, pad: number): PixelImage {
  const out = createPixelImage(box.width + pad * 2, box.height + pad * 2);
  for (let y = 0; y < box.height; y++) {
    const from = ((box.y + y) * img.width + box.x) * 4;
    const to = ((y + pad) * out.width + pad) * 4;
    out.data.set(img.data.subarray(from, from + box.width * 4), to);
  }
  return out;
}

/** Radius of the white outline for a sticker whose longest side is `longest` pixels. */
export function outlineRadiusFor(longest: number): number {
  return Math.max(3, Math.round(longest * 0.022));
}

/**
 * Draws a white outline `radius` pixels thick around everything visible. The picture must already have
 * at least `radius` transparent pixels of margin on each side (see `cropWithPadding`).
 */
export function addOutline(img: PixelImage, radius: number): PixelImage {
  const { data, width, height } = img;
  const out = createPixelImage(width, height);
  const mask = new Uint8Array(width * height);
  const visible = (x: number, y: number): boolean => data[(y * width + x) * 4 + 3] > ALPHA_VISIBLE;

  const offsets: Array<[number, number]> = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) offsets.push([dx, dy]);
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!visible(x, y)) continue;
      const onEdge =
        x === 0 ||
        y === 0 ||
        x === width - 1 ||
        y === height - 1 ||
        !visible(x - 1, y) ||
        !visible(x + 1, y) ||
        !visible(x, y - 1) ||
        !visible(x, y + 1);
      if (!onEdge) {
        mask[y * width + x] = 1;
        continue;
      }
      for (const [dx, dy] of offsets) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height) mask[ny * width + nx] = 1;
      }
    }
  }

  for (let p = 0; p < width * height; p++) {
    const i = p * 4;
    const srcA = data[i + 3] / 255;
    const outlineA = mask[p] ? 1 : 0;
    // The picture over a white outline: result alpha = a + (1 - a) * outline.
    const a = srcA + (1 - srcA) * outlineA;
    if (a <= 0) continue;
    for (let c = 0; c < 3; c++) {
      out.data[i + c] = Math.round((data[i + c] * srcA + 255 * (1 - srcA) * outlineA) / a);
    }
    out.data[i + 3] = Math.round(a * 255);
  }
  return out;
}

/** Size that fits inside `max` on the longest side, never larger than the original. */
export function fitWithin(width: number, height: number, max: number): [number, number] {
  const longest = Math.max(width, height);
  if (longest <= max) return [width, height];
  const scale = max / longest;
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

/** The three looks the editor offers. */
export type StickerMode = 'original' | 'cutout' | 'outlined';

export const STICKER_MODES: readonly StickerMode[] = ['original', 'cutout', 'outlined'];

/** Turns the picture by quarter turns clockwise (negative turns go anticlockwise). */
export function rotateQuarter(img: PixelImage, turns: number): PixelImage {
  const t = ((Math.round(turns) % 4) + 4) % 4;
  if (t === 0)
    return { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
  const swap = t % 2 === 1;
  const out = createPixelImage(swap ? img.height : img.width, swap ? img.width : img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      let nx: number;
      let ny: number;
      if (t === 1) {
        nx = img.height - 1 - y;
        ny = x;
      } else if (t === 2) {
        nx = img.width - 1 - x;
        ny = img.height - 1 - y;
      } else {
        nx = y;
        ny = img.width - 1 - x;
      }
      const from = (y * img.width + x) * 4;
      const to = (ny * out.width + nx) * 4;
      out.data[to] = img.data[from];
      out.data[to + 1] = img.data[from + 1];
      out.data[to + 2] = img.data[from + 2];
      out.data[to + 3] = img.data[from + 3];
    }
  }
  return out;
}

/** Copies a box out of a picture. The box is clamped to the picture. */
export function cropPixels(img: PixelImage, box: Bounds): PixelImage {
  const x = Math.min(img.width - 1, Math.max(0, Math.round(box.x)));
  const y = Math.min(img.height - 1, Math.max(0, Math.round(box.y)));
  const width = Math.min(img.width - x, Math.max(1, Math.round(box.width)));
  const height = Math.min(img.height - y, Math.max(1, Math.round(box.height)));
  return cropWithPadding(img, { x, y, width, height }, 0);
}

export interface StickerLayers {
  /** The picture as it is. */
  original: PixelImage;
  /** The same picture with a plain background made see-through (equal to `original` if there is none). */
  cutout: PixelImage;
  /** False when no plain background was found, so `cutout` is no different from `original`. */
  cutoutWorked: boolean;
}

export function prepareLayers(picture: PixelImage): StickerLayers {
  const cutout: PixelImage = {
    data: new Uint8ClampedArray(picture.data),
    width: picture.width,
    height: picture.height,
  };
  const cutoutWorked = removePlainBackground(cutout);
  return { original: picture, cutout, cutoutWorked };
}

/**
 * Builds the final sticker: crop the chosen box, then keep it as it is (original), trim it to the
 * subject (cutout) or trim it and draw the white outline (outlined). Null when nothing visible is left.
 */
export function renderSticker(
  layers: StickerLayers,
  crop: Bounds,
  mode: StickerMode,
): PixelImage | null {
  if (mode === 'original') return cropPixels(layers.original, crop);
  const cropped = cropPixels(layers.cutout, crop);
  const box = contentBounds(cropped);
  if (!box) return null;
  if (mode === 'cutout') return cropWithPadding(cropped, box, 0);
  const radius = outlineRadiusFor(Math.max(box.width, box.height));
  return addOutline(cropWithPadding(cropped, box, radius + 1), radius);
}

// ---- browser only ------------------------------------------------------------------------------

/** Decodes a picked file into pixels no larger than `maxSide` on the longest side. */
export async function decodeToPixels(
  file: Blob,
  doc: Document = document,
  maxSide: number = STICKER_OUTPUT_MAX,
): Promise<PixelImage> {
  let source: CanvasImageSource;
  let width: number;
  let height: number;
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
  } else {
    const url = URL.createObjectURL(file);
    try {
      const el = new Image();
      el.decoding = 'async';
      el.src = url;
      await el.decode();
      source = el;
      width = el.naturalWidth;
      height = el.naturalHeight;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const [w, h] = fitWithin(width, height, maxSide);
  const canvas = doc.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available');
  ctx.drawImage(source, 0, 0, w, h);
  const raw = ctx.getImageData(0, 0, w, h);
  return { data: raw.data, width: w, height: h };
}

export interface EncodedSticker {
  blob: Blob;
  width: number;
  height: number;
}

/** Encodes pixels as a PNG that fits in 512 pixels. */
export async function encodePng(
  image: PixelImage,
  doc: Document = document,
): Promise<EncodedSticker> {
  const canvas = doc.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
    0,
    0,
  );
  let out = canvas;
  let [width, height] = [image.width, image.height];
  if (Math.max(width, height) > STICKER_OUTPUT_MAX) {
    [width, height] = fitWithin(width, height, STICKER_OUTPUT_MAX);
    const scaled = doc.createElement('canvas');
    scaled.width = width;
    scaled.height = height;
    const sctx = scaled.getContext('2d');
    if (!sctx) throw new Error('Canvas is not available');
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(canvas, 0, 0, width, height);
    out = scaled;
  }
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not encode the sticker');
  return { blob, width, height };
}

/**
 * The size a sticker is shown at in a chat that cannot send real stickers. Messenger draws a
 * picture at its own pixel size up to about 177, and a real sticker at 128, so 128 matches.
 */
export const CHAT_PICTURE_MAX = 128;

/**
 * Re-encodes a sticker as a small WebP for chats that only take pictures. Messenger keeps the
 * transparent background of a WebP and shows it without a bubble, at its own size. Returns null when
 * the browser cannot encode WebP, so the caller sends the original.
 */
export async function encodeChatPicture(
  source: Blob,
  doc: Document = document,
  maxSide: number = CHAT_PICTURE_MAX,
): Promise<Blob | null> {
  const pixels = await decodeToPixels(source, doc, maxSide);
  const canvas = doc.createElement('canvas');
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height),
    0,
    0,
  );
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', 0.95),
  );
  return blob && blob.type === 'image/webp' ? blob : null;
}
