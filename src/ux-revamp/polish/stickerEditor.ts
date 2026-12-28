// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import {
  clampView,
  fullView,
  panView,
  placePicture,
  visibleBounds,
  zoomView,
  MAX_ZOOM,
  MIN_ZOOM,
  type FrameView,
  type Size,
} from '../../shared/stickerCrop';
import {
  decodeToPixels,
  encodePng,
  prepareLayers,
  renderSticker,
  rotateQuarter,
  type EncodedSticker,
  type PixelImage,
  type StickerLayers,
  type StickerMode,
} from '../../shared/stickerImage';
import {
  cutoutIconSvg,
  originalIconSvg,
  outlinedIconSvg,
  rotateLeftIconSvg,
  rotateRightIconSvg,
  setSvgContent,
} from './stickerIcon';
import { AI_ROW_STYLES, createAiRow, type AiRow } from './stickerAiRow';
import type { BackgroundRemoval, RemovalProgress } from '../bgremoval/client';

/**
 * The editor that opens after a picture is picked: a fixed frame the picture moves under (drag to
 * move, scroll or the slider to zoom, like the sidebar background cropper), rotate, and three looks
 * (original, no outline, outlined). Its text is English whatever language Messenger is in.
 */

export interface StickerEditorDeps {
  decode: (file: File) => Promise<PixelImage>;
  encode: (image: PixelImage) => Promise<EncodedSticker>;
  /** Draws the picture onto the frame canvas. Tests replace it because jsdom has no canvas. */
  paint: (canvas: HTMLCanvasElement, image: PixelImage) => void;
}

export function createDefaultEditorDeps(doc: Document): StickerEditorDeps {
  return {
    decode: (file) => decodeToPixels(file, doc),
    encode: (image) => encodePng(image, doc),
    paint: (canvas, image) => {
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx?.putImageData(
        new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
        0,
        0,
      );
    },
  };
}

export interface StickerEditorOptions {
  file: File;
  /** Shown as "1 of 3" when several pictures were picked at once. */
  position?: { index: number; total: number };
  onDone: (sticker: EncodedSticker) => void;
  onCancel: () => void;
  onError: (error: unknown) => void;
  /** Width the frame may use. Defaults to what fits in the dialog. */
  availableWidth?: () => number;
  /** Height the frame may use. Defaults to what fits in the dialog. */
  availableHeight?: () => number;
  /** Takes the background off with the AI model. Without it the editor has no such row. */
  backgroundRemoval?: BackgroundRemoval;
}

export interface StickerEditor {
  /** The full-screen overlay that holds the dialog. The caller appends it to the page. */
  element: HTMLElement;
  /** Updates the "1 of 3" in the title when more pictures join the queue. */
  setPosition: (position: { index: number; total: number }) => void;
  destroy: () => void;
}

export const MODE_LABELS: Record<StickerMode, string> = {
  original: 'Original',
  cutout: 'No outline',
  outlined: 'Outlined',
};

const MODE_ICONS: Record<StickerMode, () => string> = {
  original: () => originalIconSvg(32),
  cutout: () => cutoutIconSvg(32),
  outlined: () => outlinedIconSvg(32),
};

/** Dialog width, padding and the page margin around it. Keep in step with the styles below. */
const DIALOG_MAX_WIDTH = 520;
const DIALOG_PADDING = 20;
const PAGE_MARGIN = 24;
/** Height of everything in the dialog except the frame: header, controls, hint, styles, gaps. */
const DIALOG_CHROME_HEIGHT = 330;
/** What the background-removal row adds: its height and the gap above it. */
const AI_ROW_HEIGHT = 58;
const FRAME_MIN = 160;
const FRAME_MAX = 480;
/** Screen pixels an arrow key moves the picture, and how much + and - zoom. */
const NUDGE = 8;
const ZOOM_STEP = 0.25;
/** Events kept inside the dialog so Messenger's own pop-up does not see a click "outside" it. */
const CONTAINED_EVENTS = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'contextmenu',
  'focusin',
  'focusout',
  'keydown',
  'keyup',
  'wheel',
] as const;

export const STICKER_EDITOR_STYLES = `${AI_ROW_STYLES}
.mui-se-overlay {
  --se-bg: #242526;
  --se-text: #e4e6eb;
  --se-sub: #b0b3b8;
  --se-btn: rgba(255, 255, 255, 0.1);
  --se-btn-hover: rgba(255, 255, 255, 0.18);
  --se-accent: #2d88ff;
  --se-line: rgba(255, 255, 255, 0.22);
  /* One radius for the dialog, one for what sits near its corners: outer 20, padding 20, so the
     inner corners use half the outer radius (the floor in the concentric radius rule). */
  --se-r: 20px;
  --se-r-in: calc(var(--se-r) / 2);
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: ${PAGE_MARGIN}px;
  background: rgba(0, 0, 0, 0.62);
  font-family: system-ui, sans-serif;
}
html[data-mui-theme="light"] .mui-se-overlay {
  --se-bg: #ffffff;
  --se-text: #050505;
  --se-sub: #65676b;
  --se-btn: rgba(0, 0, 0, 0.06);
  --se-btn-hover: rgba(0, 0, 0, 0.12);
  --se-accent: #0866ff;
  --se-line: rgba(0, 0, 0, 0.2);
}
.mui-se {
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-sizing: border-box;
  width: min(100%, ${DIALOG_MAX_WIDTH}px);
  max-height: 100%;
  overflow: auto;
  padding: ${DIALOG_PADDING}px;
  border-radius: var(--se-r);
  background: var(--se-bg);
  color: var(--se-text);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
  outline: none;
}
.mui-se-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 40px; }
.mui-se-titles { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; }
.mui-se-title { text-align: center; font: 600 17px/1.2 system-ui, sans-serif; color: var(--se-text); }
.mui-se-sub { font-size: 12px; line-height: 1.2; color: var(--se-sub); }
.mui-se-text {
  border: 0;
  border-radius: var(--se-r-in);
  padding: 9px 14px;
  background: transparent;
  color: var(--se-sub);
  font: 600 15px/1 system-ui, sans-serif;
  cursor: pointer;
}
.mui-se-text:hover:not(:disabled) { background: var(--se-btn); }
.mui-se-text:disabled { opacity: 0.5; cursor: default; }
.mui-se-primary { color: var(--se-accent); }
.mui-se-stagewrap { display: flex; justify-content: center; }
.mui-se-frame {
  position: relative;
  overflow: hidden;
  border-radius: var(--se-r-in);
  background: repeating-conic-gradient(#8c8c8c 0% 25%, #b4b4b4 0% 50%) 50% / 16px 16px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  cursor: grab;
  user-select: none;
  touch-action: none;
  outline: none;
}
.mui-se-frame[data-dragging="true"] { cursor: grabbing; }
.mui-se-frame:focus-visible { box-shadow: 0 0 0 2px var(--se-accent), 0 8px 24px rgba(0, 0, 0, 0.35); }
.mui-se-canvas { position: absolute; display: block; max-width: none; pointer-events: none; }
.mui-se-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px var(--se-line);
  background-image:
    linear-gradient(to right, transparent 33.1%, rgba(255, 255, 255, 0.34) 33.3%, transparent 33.5%, transparent 66.4%, rgba(255, 255, 255, 0.34) 66.6%, transparent 66.8%),
    linear-gradient(to bottom, transparent 33.1%, rgba(255, 255, 255, 0.34) 33.3%, transparent 33.5%, transparent 66.4%, rgba(255, 255, 255, 0.34) 66.6%, transparent 66.8%);
}
.mui-se-loading { display: flex; align-items: center; justify-content: center; min-height: 160px; font-size: 14px; color: var(--se-sub); }
.mui-se-controls { display: flex; align-items: center; gap: 14px; }
.mui-se-tools { display: flex; gap: 8px; }
.mui-se-tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border: 0;
  border-radius: 12px;
  background: var(--se-btn);
  color: var(--se-text);
  cursor: pointer;
}
.mui-se-tool:hover:not(:disabled) { background: var(--se-btn-hover); }
.mui-se-tool:disabled { opacity: 0.5; cursor: default; }
.mui-se-zoom { flex: 1; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.mui-se-zoom-head { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; color: var(--se-sub); }
.mui-se-zoom-input { width: 100%; margin: 0; accent-color: var(--se-accent); cursor: pointer; }
.mui-se-zoom-input:disabled { opacity: 0.5; cursor: default; }
.mui-se-hint { min-height: 18px; margin: 0; text-align: center; font-size: 13px; line-height: 1.3; color: var(--se-sub); }
.mui-se-modes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  width: min(100%, 372px);
  margin: 0 auto;
}
.mui-se-mode {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  box-sizing: border-box;
  aspect-ratio: 1 / 1;
  min-width: 0;
  padding: 8px;
  border: 2px solid transparent;
  border-radius: 14px;
  background: var(--se-btn);
  color: var(--se-sub);
  font: 600 13px/1.15 system-ui, sans-serif;
  text-align: center;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}
.mui-se-mode:hover:not(:disabled) { background: var(--se-btn-hover); }
.mui-se-mode[aria-checked="true"] { border-color: var(--se-accent); color: var(--se-text); }
.mui-se-mode:disabled { opacity: 0.5; cursor: default; }
.mui-se-mode:focus-visible,
.mui-se-tool:focus-visible,
.mui-se-text:focus-visible { outline: 2px solid var(--se-accent); outline-offset: 2px; }
html[data-mui-more-anim="off"] .mui-se-mode { transition: none !important; }
`;

export function createStickerEditor(
  doc: Document,
  options: StickerEditorOptions,
  deps: StickerEditorDeps = createDefaultEditorDeps(doc),
): StickerEditor {
  let base: PixelImage | null = null;
  let turns = 0;
  let mode: StickerMode = 'outlined';
  const layersCache = new Map<number, StickerLayers>();
  /** The picture with its background taken off by the AI model, turned like `base` (turn 0). */
  let aiCutout: PixelImage | null = null;
  let aiWorking = false;
  let aiRow: AiRow | null = null;
  /** Size of the picture being shown, and of the square frame it moves under. */
  let pic: Size = { w: 1, h: 1 };
  let frameSize = FRAME_MIN;
  let view: FrameView = fullView(pic);
  let busy = false;
  let destroyed = false;
  let drag: { startX: number; startY: number; start: FrameView } | null = null;

  const el = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
  ): HTMLElementTagNameMap[K] => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    return node;
  };

  const iconButton = (label: string, html: string): HTMLButtonElement => {
    const b = el('button', 'mui-se-tool');
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    setSvgContent(b, html);
    return b;
  };

  // ---- DOM -------------------------------------------------------------------------------------

  const win = doc.defaultView ?? window;
  const overlay = el('div', 'mui-se-overlay');
  const root = el('div', 'mui-se');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Edit sticker');
  root.tabIndex = -1;
  overlay.appendChild(root);
  const previousFocus = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;

  const head = el('div', 'mui-se-head');
  const cancel = el('button', 'mui-se-text');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  cancel.setAttribute('data-act', 'cancel');
  const titles = el('div', 'mui-se-titles');
  const title = el('span', 'mui-se-title');
  const subtitle = el('span', 'mui-se-sub');
  subtitle.textContent = 'Drag to move · Scroll to zoom';
  titles.append(title, subtitle);
  const setTitle = (position?: { index: number; total: number }): void => {
    title.textContent =
      position && position.total > 1
        ? `Edit sticker (${position.index} of ${position.total})`
        : 'Edit sticker';
  };
  setTitle(options.position);
  const done = el('button', 'mui-se-text mui-se-primary');
  done.type = 'button';
  done.textContent = 'Add';
  done.setAttribute('data-act', 'done');
  done.disabled = true;
  head.append(cancel, titles, done);

  const stageWrap = el('div', 'mui-se-stagewrap');
  const loading = el('div', 'mui-se-loading');
  loading.textContent = 'Loading picture…';
  stageWrap.appendChild(loading);

  const frame = el('div', 'mui-se-frame');
  frame.tabIndex = 0;
  frame.setAttribute('role', 'group');
  frame.setAttribute(
    'aria-label',
    'Picture frame. Drag to move the picture, scroll to zoom. Arrow keys move it, plus and minus zoom.',
  );
  const canvas = el('canvas', 'mui-se-canvas');
  const grid = el('div', 'mui-se-grid');
  grid.setAttribute('aria-hidden', 'true');
  frame.append(canvas, grid);

  const controls = el('div', 'mui-se-controls');
  const tools = el('div', 'mui-se-tools');
  const rotateLeft = iconButton('Rotate left', rotateLeftIconSvg(20));
  rotateLeft.setAttribute('data-act', 'rotate-left');
  const rotateRight = iconButton('Rotate right', rotateRightIconSvg(20));
  rotateRight.setAttribute('data-act', 'rotate-right');
  tools.append(rotateLeft, rotateRight);

  const zoomWrap = el('label', 'mui-se-zoom');
  const zoomHead = el('span', 'mui-se-zoom-head');
  const zoomLabel = el('span');
  zoomLabel.textContent = 'Zoom';
  const zoomValue = el('span', 'mui-se-zoom-value');
  zoomValue.textContent = '100%';
  zoomHead.append(zoomLabel, zoomValue);
  const zoomInput = el('input', 'mui-se-zoom-input');
  zoomInput.type = 'range';
  zoomInput.min = String(MIN_ZOOM);
  zoomInput.max = String(MAX_ZOOM);
  zoomInput.step = '0.05';
  zoomInput.value = String(MIN_ZOOM);
  zoomInput.disabled = true; // until the picture has arrived
  zoomInput.setAttribute('aria-label', 'Zoom');
  zoomWrap.append(zoomHead, zoomInput);
  controls.append(tools, zoomWrap);

  const hint = el('p', 'mui-se-hint');
  hint.setAttribute('role', 'status');
  hint.setAttribute('aria-live', 'polite');

  const modes = el('div', 'mui-se-modes');
  modes.setAttribute('role', 'radiogroup');
  modes.setAttribute('aria-label', 'Sticker style');
  const modeButtons = new Map<StickerMode, HTMLButtonElement>();
  for (const id of ['original', 'cutout', 'outlined'] as const) {
    const b = el('button', 'mui-se-mode');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('data-mode', id);
    setSvgContent(b, MODE_ICONS[id](), MODE_LABELS[id]);
    b.disabled = true;
    modeButtons.set(id, b);
    modes.appendChild(b);
  }

  const runAi = async (
    download: boolean,
    onProgress: (progress: RemovalProgress) => void,
  ): Promise<void> => {
    const removal = options.backgroundRemoval;
    if (!removal || !base) return;
    const input = (await deps.encode(base)).blob;
    const result = await removal.remove(input, { download, onProgress });
    if (destroyed) return;
    const picture = await deps.decode(new File([result], 'cutout.png', { type: 'image/png' }));
    if (destroyed) return;
    if (picture.width !== base.width || picture.height !== base.height) {
      throw new Error('The cut-out does not match the picture');
    }
    aiCutout = picture;
    layersCache.clear();
    if (mode === 'original') mode = 'outlined';
    syncModeButtons();
    layout(false);
    hint.textContent = 'Adjust the crop, or pick a style.';
  };

  if (options.backgroundRemoval) {
    aiRow = createAiRow({
      doc,
      isReady: () => options.backgroundRemoval!.isReady(),
      run: runAi,
      undo: () => {
        aiCutout = null;
        layersCache.clear();
        layout(false);
      },
      onWorking: (working) => {
        aiWorking = working;
        setBusy(working);
      },
      say: (text) => {
        hint.textContent = text;
      },
    });
    aiRow.setDisabled(true);
  }

  root.append(head, stageWrap, controls, hint, ...(aiRow ? [aiRow.element] : []), modes);

  // ---- state helpers ---------------------------------------------------------------------------

  const syncModeButtons = (): void => {
    for (const [id, b] of modeButtons) {
      b.setAttribute('aria-checked', String(id === mode));
      b.tabIndex = id === mode ? 0 : -1;
    }
  };

  const currentLayers = (): StickerLayers | null => {
    if (!base) return null;
    let layers = layersCache.get(turns);
    if (!layers) {
      layers = prepareLayers(rotateQuarter(base, turns));
      if (aiCutout) {
        layers = { ...layers, cutout: rotateQuarter(aiCutout, turns), cutoutWorked: true };
      }
      layersCache.set(turns, layers);
    }
    return layers;
  };

  const shownPicture = (layers: StickerLayers): PixelImage =>
    mode === 'original' ? layers.original : layers.cutout;

  /** Draws the picture where the current view puts it and updates the zoom controls. */
  const positionPicture = (): void => {
    const at = placePicture(view, pic, frameSize);
    canvas.style.left = `${at.x}px`;
    canvas.style.top = `${at.y}px`;
    canvas.style.width = `${at.w}px`;
    canvas.style.height = `${at.h}px`;
    zoomInput.value = String(view.zoom);
    zoomValue.textContent = `${Math.round(view.zoom * 100)}%`;
  };

  const setView = (next: FrameView): void => {
    view = next;
    positionPicture();
  };

  const setZoom = (zoom: number): void => {
    if (busy || !base) return;
    setView(zoomView(view, Math.round(zoom * 100) / 100, pic, frameSize));
  };

  const updateHint = (layers: StickerLayers): void => {
    hint.textContent =
      mode !== 'original' && !layers.cutoutWorked
        ? 'No plain background found, so the whole crop is kept.'
        : '';
  };

  const layout = (resetView: boolean): void => {
    const layers = currentLayers();
    if (!layers) return;
    const picture = shownPicture(layers);
    const dialogWidth = Math.min(win.innerWidth - PAGE_MARGIN * 2, DIALOG_MAX_WIDTH);
    const availableW = options.availableWidth?.() ?? dialogWidth - DIALOG_PADDING * 2;
    const availableH =
      options.availableHeight?.() ??
      Math.min(
        FRAME_MAX,
        Math.max(
          FRAME_MIN,
          win.innerHeight - PAGE_MARGIN * 2 - DIALOG_CHROME_HEIGHT - (aiRow ? AI_ROW_HEIGHT : 0),
        ),
      );
    pic = { w: picture.width, h: picture.height };
    frameSize = Math.max(120, Math.floor(Math.min(availableW, availableH, FRAME_MAX)));
    frame.style.width = `${frameSize}px`;
    frame.style.height = `${frameSize}px`;
    deps.paint(canvas, picture);
    view = resetView ? fullView(pic) : clampView(view, pic, frameSize);
    positionPicture();
    updateHint(layers);
  };

  const setBusy = (next: boolean): void => {
    busy = next;
    const off = next || !base;
    done.disabled = off;
    rotateLeft.disabled = off;
    rotateRight.disabled = off;
    zoomInput.disabled = off;
    for (const b of modeButtons.values()) b.disabled = off;
    aiRow?.setDisabled(off && !aiWorking);
  };

  const setMode = (next: StickerMode): void => {
    if (busy || !base || next === mode) return;
    mode = next;
    syncModeButtons();
    layout(false);
  };

  const rotate = (delta: number): void => {
    if (busy || !base) return;
    turns = (((turns + delta) % 4) + 4) % 4;
    layout(true);
  };

  const finish = async (): Promise<void> => {
    const layers = currentLayers();
    if (busy || !layers) return;
    setBusy(true);
    hint.textContent = 'Making sticker…';
    try {
      const bounds = visibleBounds(view, pic, frameSize);
      const rendered = renderSticker(layers, bounds, mode);
      if (!rendered) {
        hint.textContent = 'Nothing is left in this crop. Try Original, or crop a bigger area.';
        return;
      }
      const sticker = await deps.encode(rendered);
      if (destroyed) return;
      options.onDone(sticker);
    } catch (error) {
      if (!destroyed) options.onError(error);
    } finally {
      if (!destroyed) setBusy(false);
    }
  };

  // ---- events ----------------------------------------------------------------------------------

  cancel.addEventListener('click', () => options.onCancel());
  done.addEventListener('click', () => void finish());
  rotateLeft.addEventListener('click', () => rotate(-1));
  rotateRight.addEventListener('click', () => rotate(1));

  for (const [id, b] of modeButtons) b.addEventListener('click', () => setMode(id));
  modes.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const order: StickerMode[] = ['original', 'cutout', 'outlined'];
    const at = order.indexOf(mode);
    const next = order[(at + (event.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length];
    event.preventDefault();
    setMode(next);
    modeButtons.get(next)?.focus();
  });

  zoomInput.addEventListener('input', () => setZoom(Number(zoomInput.value)));

  // A drag listens on the window, so letting go anywhere (outside the dialog, outside the page) ends it.
  const onWindowMove = (event: PointerEvent): void => {
    if (!drag) return;
    // The button was released somewhere we never heard about (another window, a menu).
    if (event.buttons === 0 && event.pointerType === 'mouse') {
      endDrag();
      return;
    }
    setView(
      panView(drag.start, event.clientX - drag.startX, event.clientY - drag.startY, pic, frameSize),
    );
  };
  const onWindowEnd = (): void => endDrag();

  function endDrag(): void {
    drag = null;
    win.removeEventListener('pointermove', onWindowMove, true);
    win.removeEventListener('pointerup', onWindowEnd, true);
    win.removeEventListener('pointercancel', onWindowEnd, true);
    win.removeEventListener('blur', onWindowEnd);
    frame.removeAttribute('data-dragging');
  }

  frame.addEventListener('pointerdown', (event) => {
    if (busy || !base || event.button !== 0) return;
    endDrag();
    drag = { startX: event.clientX, startY: event.clientY, start: view };
    win.addEventListener('pointermove', onWindowMove, true);
    win.addEventListener('pointerup', onWindowEnd, true);
    win.addEventListener('pointercancel', onWindowEnd, true);
    win.addEventListener('blur', onWindowEnd);
    frame.setAttribute('data-dragging', 'true');
    frame.focus({ preventScroll: true });
    event.preventDefault();
  });

  frame.addEventListener(
    'wheel',
    (event) => {
      if (busy || !base) return;
      event.preventDefault();
      setZoom(view.zoom * Math.exp(-event.deltaY * 0.0015));
    },
    { passive: false },
  );

  frame.addEventListener('keydown', (event) => {
    if (busy || !base) return;
    const move: Record<string, [number, number]> = {
      ArrowLeft: [-NUDGE, 0],
      ArrowRight: [NUDGE, 0],
      ArrowUp: [0, -NUDGE],
      ArrowDown: [0, NUDGE],
    };
    const step = move[event.key];
    if (step) {
      event.preventDefault();
      event.stopPropagation();
      setView(panView(view, step[0], step[1], pic, frameSize));
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      event.stopPropagation();
      setZoom(view.zoom + ZOOM_STEP);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      event.stopPropagation();
      setZoom(view.zoom - ZOOM_STEP);
    }
  });

  for (const type of CONTAINED_EVENTS) overlay.addEventListener(type, (e) => e.stopPropagation());

  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!busy || aiWorking) options.onCancel();
      return;
    }
    if (event.key !== 'Tab') return;
    // Keep Tab inside the dialog.
    const focusable = Array.from(
      root.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex]:not([tabindex="-1"])'),
    );
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const at = doc.activeElement;
    if (event.shiftKey && (at === first || at === root)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && at === last) {
      event.preventDefault();
      first.focus();
    }
  });

  const onResize = (): void => {
    if (base && !destroyed) layout(false);
  };
  win.addEventListener('resize', onResize);

  // ---- start -----------------------------------------------------------------------------------

  setTimeout(() => {
    if (!destroyed && !root.contains(doc.activeElement)) root.focus();
  }, 0);

  syncModeButtons();
  deps
    .decode(options.file)
    .then((picture) => {
      if (destroyed) return;
      base = picture;
      stageWrap.textContent = '';
      stageWrap.appendChild(frame);
      setBusy(false);
      layout(true);
    })
    .catch((error: unknown) => {
      if (!destroyed) options.onError(error);
    });

  return {
    element: overlay,
    setPosition: setTitle,
    destroy() {
      destroyed = true;
      aiRow?.destroy();
      endDrag();
      win.removeEventListener('resize', onResize);
      const hadFocus = root.contains(doc.activeElement);
      overlay.remove();
      if (hadFocus && previousFocus?.isConnected) previousFocus.focus();
    },
  };
}
