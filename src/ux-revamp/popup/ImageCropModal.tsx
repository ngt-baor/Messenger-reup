// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { useRef, useState } from 'preact/hooks';
import type { FunctionComponent } from 'preact';
import {
  clampPanOffset,
  computeCoverScale,
  renderCroppedDataUrl,
  type CropParams,
} from '../../shared/cropMath';
import type { SidebarBackground } from '../../shared/settings';

export const CROP_FRAME_WIDTH = 200;
export const CROP_FRAME_HEIGHT = 320;

export interface ImageCropModalProps {
  title?: string;
  imageSrc: string;
  initialDim?: number;
  initialBlur?: number;
  onCancel: () => void;
  onApply: (bg: SidebarBackground) => void;
}

export const ImageCropModal: FunctionComponent<ImageCropModalProps> = ({
  title = 'Cắt ảnh nền',
  imageSrc,
  initialDim = 0.4,
  initialBlur = 0,
  onCancel,
  onApply,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const [imgSize, setImgSize] = useState({ width: CROP_FRAME_WIDTH, height: CROP_FRAME_HEIGHT });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dimOpacity, setDimOpacity] = useState(initialDim);
  const [blurPx, setBlurPx] = useState(initialBlur);
  const [dragging, setDragging] = useState(false);
  const [unreadable, setUnreadable] = useState(false);

  const buildParams = (nextZoom = zoom, nextOx = offset.x, nextOy = offset.y): CropParams => ({
    imgWidth: imgSize.width,
    imgHeight: imgSize.height,
    frameWidth: CROP_FRAME_WIDTH,
    frameHeight: CROP_FRAME_HEIGHT,
    zoom: nextZoom,
    offsetX: nextOx,
    offsetY: nextOy,
  });

  const clamped = clampPanOffset(buildParams());
  const baseScale = computeCoverScale(
    imgSize.width,
    imgSize.height,
    CROP_FRAME_WIDTH,
    CROP_FRAME_HEIGHT,
  );
  const displayedW = imgSize.width * baseScale * zoom;
  const displayedH = imgSize.height * baseScale * zoom;

  const handleImageLoad = (e: Event): void => {
    const el = e.currentTarget as HTMLImageElement;
    const width = el.naturalWidth || CROP_FRAME_WIDTH;
    const height = el.naturalHeight || CROP_FRAME_HEIGHT;
    setImgSize({ width, height });
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const updateZoom = (rawZoom: number): void => {
    const nextZoom = Math.min(3, Math.max(1, Math.round(rawZoom * 100) / 100));
    const nextClamped = clampPanOffset({
      ...buildParams(nextZoom, offset.x, offset.y),
    });
    setZoom(nextZoom);
    setOffset({ x: nextClamped.offsetX, y: nextClamped.offsetY });
  };

  const handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    const target = e.currentTarget as HTMLElement;
    if (typeof target.setPointerCapture === 'function') {
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure in synthetic test environments
      }
    }
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: clamped.offsetX, oy: clamped.offsetY };
    setDragging(true);
  };

  const handlePointerMove = (e: PointerEvent): void => {
    const start = dragStartRef.current;
    if (!start) return;
    const nextClamped = clampPanOffset(
      buildParams(zoom, start.ox + (e.clientX - start.x), start.oy + (e.clientY - start.y)),
    );
    setOffset({ x: nextClamped.offsetX, y: nextClamped.offsetY });
  };

  const handlePointerUp = (): void => {
    dragStartRef.current = null;
    setDragging(false);
  };

  const handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    updateZoom(zoom - e.deltaY * 0.0015);
  };

  const handleApply = (): void => {
    const imgEl = imgRef.current;
    let dataUrl = imageSrc;
    if (imgEl) {
      try {
        dataUrl = renderCroppedDataUrl(imgEl, buildParams(zoom, clamped.offsetX, clamped.offsetY));
      } catch {
        setUnreadable(true);
        return;
      }
    }
    onApply(blurPx > 0 ? { dataUrl, dimOpacity, blurPx } : { dataUrl, dimOpacity });
  };

  return (
    <div class="popup-root crop-root">
      <header class="popup-header">
        <div>
          <h1 class="popup-title">{title}</h1>
          <div class="popup-subtitle">Kéo để chỉnh vị trí · Cuộn chuột để phóng to/thu nhỏ</div>
        </div>
        <button type="button" class="ghost-btn" onClick={onCancel}>
          Quay lại
        </button>
      </header>

      <div class="crop-workspace">
        <div class="crop-stage-wrap">
          <div
            class={`crop-frame ${dragging ? 'dragging' : ''}`}
            style={{ width: `${CROP_FRAME_WIDTH}px`, height: `${CROP_FRAME_HEIGHT}px` }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Sidebar background crop preview"
              class="crop-image"
              draggable={false}
              onLoad={handleImageLoad}
              onError={() => setUnreadable(true)}
              style={{
                width: `${displayedW}px`,
                height: `${displayedH}px`,
                transform: `translate(calc(-50% + ${clamped.offsetX}px), calc(-50% + ${clamped.offsetY}px))`,
              }}
            />
            <div
              class="crop-scrim-preview"
              style={{
                backgroundColor: `rgba(0, 0, 0, ${dimOpacity})`,
                backdropFilter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
                WebkitBackdropFilter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
              }}
            />
            <div class="crop-grid" aria-hidden="true" />
          </div>
        </div>

        <div class="crop-side">
          <section class="panel crop-controls">
            <label class="range-row">
              <div class="range-header">
                <span class="row-label">Thu phóng</span>
                <span class="row-value">{Math.round(zoom * 100)}%</span>
              </div>
              <input
                type="range"
                aria-label="Thu phóng"
                min="1"
                max="3"
                step="0.05"
                value={zoom}
                onInput={(e) => updateZoom(Number((e.currentTarget as HTMLInputElement).value))}
              />
            </label>

            <label class="range-row">
              <div class="range-header">
                <span class="row-label">Lớp phủ tối</span>
                <span class="row-value">{Math.round(dimOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                aria-label="Lớp phủ tối"
                min="0"
                max="0.75"
                step="0.05"
                value={dimOpacity}
                onInput={(e) => setDimOpacity(Number((e.currentTarget as HTMLInputElement).value))}
              />
            </label>

            <label class="range-row">
              <div class="range-header">
                <span class="row-label">Làm mờ kính</span>
                <span class="row-value">{blurPx}px</span>
              </div>
              <input
                type="range"
                aria-label="Làm mờ kính"
                min="0"
                max="16"
                step="1"
                value={blurPx}
                onInput={(e) => setBlurPx(Number((e.currentTarget as HTMLInputElement).value))}
              />
            </label>
          </section>

          {unreadable && (
            <p class="crop-error" role="alert">
              Không thể mở ảnh này. Vui lòng chọn ảnh JPG hoặc PNG khác.
            </p>
          )}

          <div class="crop-actions">
            <button type="button" class="secondary-btn" onClick={onCancel}>
              Hủy
            </button>
            <button type="button" class="primary-btn" disabled={unreadable} onClick={handleApply}>
              Áp dụng hình nền
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
