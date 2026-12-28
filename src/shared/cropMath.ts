// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

export interface CropParams {
  imgWidth: number;
  imgHeight: number;
  frameWidth: number;
  frameHeight: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export interface CropSourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function computeCoverScale(
  imgWidth: number,
  imgHeight: number,
  frameWidth: number,
  frameHeight: number,
): number {
  if (imgWidth <= 0 || imgHeight <= 0 || frameWidth <= 0 || frameHeight <= 0) {
    return 1;
  }
  return Math.max(frameWidth / imgWidth, frameHeight / imgHeight);
}

export function clampPanOffset(params: CropParams): { offsetX: number; offsetY: number } {
  const zoom = Math.max(1, params.zoom);
  const baseScale = computeCoverScale(
    params.imgWidth,
    params.imgHeight,
    params.frameWidth,
    params.frameHeight,
  );
  const effectiveScale = baseScale * zoom;
  const displayedW = params.imgWidth * effectiveScale;
  const displayedH = params.imgHeight * effectiveScale;

  const maxX = Math.max(0, (displayedW - params.frameWidth) / 2);
  const maxY = Math.max(0, (displayedH - params.frameHeight) / 2);

  const offsetX = Math.min(maxX, Math.max(-maxX, params.offsetX));
  const offsetY = Math.min(maxY, Math.max(-maxY, params.offsetY));

  return { offsetX, offsetY };
}

export function computeCropSourceRect(params: CropParams): CropSourceRect {
  const zoom = Math.max(1, params.zoom);
  const baseScale = computeCoverScale(
    params.imgWidth,
    params.imgHeight,
    params.frameWidth,
    params.frameHeight,
  );
  const effectiveScale = baseScale * zoom;
  const clamped = clampPanOffset(params);

  const displayedW = params.imgWidth * effectiveScale;
  const displayedH = params.imgHeight * effectiveScale;

  const leftInDisplayed = (displayedW - params.frameWidth) / 2 - clamped.offsetX;
  const topInDisplayed = (displayedH - params.frameHeight) / 2 - clamped.offsetY;

  const sw = Math.min(params.imgWidth, params.frameWidth / effectiveScale);
  const sh = Math.min(params.imgHeight, params.frameHeight / effectiveScale);
  const sx = Math.min(
    Math.max(0, leftInDisplayed / effectiveScale),
    Math.max(0, params.imgWidth - sw),
  );
  const sy = Math.min(
    Math.max(0, topInDisplayed / effectiveScale),
    Math.max(0, params.imgHeight - sh),
  );

  return { sx, sy, sw, sh };
}

export function renderCroppedDataUrl(
  img: HTMLImageElement,
  params: CropParams,
  outWidth = 680,
  outHeight = 1088,
  quality = 0.86,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return img.src;
  }

  const rect = computeCropSourceRect(params);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, outWidth, outHeight);
  return canvas.toDataURL('image/jpeg', quality);
}
