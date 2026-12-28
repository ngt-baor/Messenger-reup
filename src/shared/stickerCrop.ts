// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

/**
 * Geometry of the sticker editor's crop frame, which works like the sidebar background cropper: a
 * square frame stays put, the picture moves under it, and zooming scales the picture around the
 * middle of the frame. The part of the picture that is inside the frame when you press Add is what
 * becomes the sticker.
 *
 * The view is kept in picture pixels (which point of the picture is at the middle of the frame, and
 * how far it is zoomed) so it survives the frame being resized with the window.
 */

export interface Size {
  w: number;
  h: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FrameView {
  /** The picture pixel at the middle of the frame. */
  cx: number;
  cy: number;
  /** 1 shows the whole picture inside the frame; larger values zoom in. */
  zoom: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Screen pixels per picture pixel when the whole picture just fits the square frame. */
export function containScale(picture: Size, frame: number): number {
  if (picture.w <= 0 || picture.h <= 0 || frame <= 0) return 1;
  return Math.min(frame / picture.w, frame / picture.h);
}

/** Screen pixels per picture pixel at this zoom. */
export function scaleOf(picture: Size, frame: number, zoom: number): number {
  return containScale(picture, frame) * zoom;
}

/** The view that shows the whole picture. */
export function fullView(picture: Size): FrameView {
  return { cx: picture.w / 2, cy: picture.h / 2, zoom: MIN_ZOOM };
}

/**
 * Keeps the zoom in range and the frame over the picture: along a side where the picture is bigger
 * than the frame its edge cannot slide into the frame, and where it is smaller it stays centred.
 */
export function clampView(view: FrameView, picture: Size, frame: number): FrameView {
  const zoom = clamp(Number.isFinite(view.zoom) ? view.zoom : MIN_ZOOM, MIN_ZOOM, MAX_ZOOM);
  const scale = scaleOf(picture, frame, zoom);
  const half = frame / (2 * scale); // half the frame, in picture pixels
  const fit = (centre: number, length: number): number =>
    length <= half * 2 ? length / 2 : clamp(centre, half, length - half);
  return { cx: fit(view.cx, picture.w), cy: fit(view.cy, picture.h), zoom };
}

/** Moves the picture by (dx, dy) screen pixels from where the drag started. */
export function panView(
  start: FrameView,
  dx: number,
  dy: number,
  picture: Size,
  frame: number,
): FrameView {
  const scale = scaleOf(picture, frame, start.zoom);
  return clampView(
    { cx: start.cx - dx / scale, cy: start.cy - dy / scale, zoom: start.zoom },
    picture,
    frame,
  );
}

/** Changes the zoom around the middle of the frame. */
export function zoomView(view: FrameView, zoom: number, picture: Size, frame: number): FrameView {
  return clampView({ ...view, zoom }, picture, frame);
}

/** Where the picture is drawn inside the frame, in screen pixels from the frame's top left. */
export function placePicture(
  view: FrameView,
  picture: Size,
  frame: number,
): { x: number; y: number; w: number; h: number } {
  const scale = scaleOf(picture, frame, view.zoom);
  return {
    x: frame / 2 - view.cx * scale,
    y: frame / 2 - view.cy * scale,
    w: picture.w * scale,
    h: picture.h * scale,
  };
}

/** The part of the picture inside the frame, in whole picture pixels (never empty, never outside). */
export function visibleBounds(view: FrameView, picture: Size, frame: number): Bounds {
  const scale = scaleOf(picture, frame, view.zoom);
  const half = frame / (2 * scale);
  const x0 = clamp(Math.floor(view.cx - half), 0, Math.max(0, picture.w - 1));
  const y0 = clamp(Math.floor(view.cy - half), 0, Math.max(0, picture.h - 1));
  const x1 = clamp(Math.ceil(view.cx + half), x0 + 1, picture.w);
  const y1 = clamp(Math.ceil(view.cy + half), y0 + 1, picture.h);
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
