// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { isMessagesRoute, isMessengerMediaRoute, ROUTE_BRIDGE_EVENT } from '../core/routeGuard';
import { isElementCssOrAttrHidden } from '../messenger/domDetector';

export interface MediaLightboxOptions {
  isEnabled: () => boolean;
}

export interface MediaLightboxController {
  start: () => void;
  sync: () => void;
  destroy: () => void;
}

export const LIGHTBOX_MODAL_ID = 'mui-lightbox-modal';
export const MEDIA_CONTROLS_ID = 'mui-media-controls';

const MIN_SCALE = 1;
const NATIVE_MAX_SCALE = 4;
const ZOOM_STEP = 0.4;

function isElementVisible(el: HTMLElement): boolean {
  if (isElementCssOrAttrHidden(el)) return false;
  const style = window.getComputedStyle(el);
  return style.opacity !== '0';
}

function isNativeImageVisible(el: HTMLElement): boolean {
  if (isElementCssOrAttrHidden(el)) return false;
  const style = window.getComputedStyle(el);
  // Allow opacity 0 -> 1 fade-in for media-vc-image or images inside Facebook's "Media viewer" dialog
  if (
    style.opacity === '0' &&
    el.getAttribute('data-visualcompletion') !== 'media-vc-image' &&
    !el.closest('[role="dialog"]')
  ) {
    return false;
  }
  return true;
}

function isEditableElement(node: EventTarget | Element | null): boolean {
  if (!(node instanceof HTMLElement)) return false;
  const tag = node.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (node.isContentEditable || node.getAttribute('contenteditable') === 'true') return true;
  return Boolean(node.closest('[contenteditable="true"], [role="textbox"], [role="combobox"]'));
}

function hasBlurFilterInChain(el: HTMLElement, stopAt: HTMLElement | null): boolean {
  let curr: HTMLElement | null = el;
  for (let depth = 0; depth < 6 && curr; depth++) {
    const filter = window.getComputedStyle(curr).filter || curr.style.filter || '';
    if (/blur\(/i.test(filter)) return true;
    if (curr === stopAt || curr.tagName === 'BODY') break;
    curr = curr.parentElement;
  }
  return false;
}

function isFullViewportCoverBackdrop(
  img: HTMLImageElement,
  rect: DOMRect,
  vw: number,
  vh: number,
): boolean {
  // Never mistake our own actively zoomed/panned lightbox photo for a full-viewport backdrop!
  if (img.getAttribute('data-mui-lightbox-img') === 'true') {
    return false;
  }
  // Facebook's blurred ambient backdrop bleeds negatively outside the viewport (e.g. x=-40, y=-42)
  if (rect.left <= -8 && rect.top <= -8 && rect.width >= vw && rect.height >= vh) {
    return true;
  }
  const style = window.getComputedStyle(img);
  if (rect.width >= vw * 0.94 && rect.height >= vh * 0.94 && style.objectFit === 'cover') {
    return true;
  }
  if (rect.width >= vw * 0.96 && rect.height >= vh * 0.96 && style.pointerEvents === 'none') {
    return true;
  }
  return false;
}

/** True when an ancestor of the photo covers the window, as the overlay of a full-screen viewer does. */
function isInsideViewportOverlay(img: HTMLElement, vw: number, vh: number): boolean {
  let curr: HTMLElement | null = img.parentElement;
  for (let depth = 0; depth < 18 && curr && curr !== curr.ownerDocument.body; depth++) {
    const r = curr.getBoundingClientRect();
    if (r.width >= vw * 0.95 && r.height >= vh * 0.95) return true;
    curr = curr.parentElement;
  }
  return false;
}

/**
 * Finds the exact full-resolution foreground photo on Facebook's own photo viewer, strictly
 * rejecting blurred ambient backdrops and thumbnails. That is the /messenger_media* page of group
 * chats and channels, and in a conversation the full-screen overlay Messenger opens over it (which
 * has no address of its own, no dialog role and, in encrypted chats, a `blob:` photo). The overlay
 * is told apart by its shape (a photo outside the chat that sits in a window-sized layer), not by
 * any label, so it does not depend on the language.
 */
export function findNativeMediaViewerImage(doc: Document): HTMLImageElement | null {
  const path = window.location.pathname;
  const onMediaRoute = isMessengerMediaRoute(path);
  if (!onMediaRoute && !isMessagesRoute(path)) return null;

  const vw = doc.documentElement?.clientWidth || window.innerWidth || 1280;
  const vh = doc.documentElement?.clientHeight || window.innerHeight || 800;

  // Nothing to zoom while the viewer is showing a video
  const videos = Array.from(doc.querySelectorAll<HTMLVideoElement>('video'));
  for (const video of videos) {
    if (
      video.closest(
        `[role="navigation"], [role="banner"], [data-mui-right-sidebar="true"], [role="grid"], #${MEDIA_CONTROLS_ID}`,
      )
    ) {
      continue;
    }
    // In a conversation the videos of the chat are on screen behind the viewer: only one inside
    // the viewer's own layer means the viewer is showing a video
    if (!onMediaRoute && video.closest('[role="main"]')) continue;
    if (!isElementVisible(video)) continue;
    const vr = video.getBoundingClientRect();
    if (vr.width < 160 || vr.height < 120) continue;
    if (!onMediaRoute && !isInsideViewportOverlay(video, vw, vh)) continue;
    return null;
  }

  const rawImgs = Array.from(doc.querySelectorAll<HTMLImageElement>('img'));
  const candidates: Array<{ img: HTMLImageElement; rect: DOMRect }> = [];

  for (const img of rawImgs) {
    if (
      img.closest(
        `[role="navigation"], [role="banner"], [data-mui-right-sidebar="true"], [role="grid"], [role="row"], #${MEDIA_CONTROLS_ID}`,
      )
    ) {
      continue;
    }
    if (!onMediaRoute) {
      // In a conversation, the photos in the chat itself are not the viewer
      if (img.closest('[role="main"]')) continue;
      if (img.complete && img.naturalWidth > 0 && img.naturalWidth < 200) continue;
    }
    if (!isNativeImageVisible(img)) continue;
    // Facebook marks parts of the page aria-hidden that are plainly on screen (Messenger's own viewer
    // sits under one), so on a conversation the layout below decides, not that attribute.
    if (onMediaRoute && img.closest('[aria-hidden="true"]')) continue;
    if (hasBlurFilterInChain(img, null)) continue;

    const src = img.currentSrc || img.src || '';
    if (!src || src.startsWith('data:image/svg')) continue;

    const rect = img.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      if (rect.width < 120 || rect.height < 120) continue;
      if (rect.top > vh * 0.78 && rect.height < 160) continue;
      if (isFullViewportCoverBackdrop(img, rect, vw, vh)) continue;
      if (!onMediaRoute && !isInsideViewportOverlay(img, vw, vh)) continue;
      candidates.push({ img, rect });
      continue;
    }

    const bodyHasLayout = (doc.body?.getBoundingClientRect().width ?? 0) > 0;
    if (
      img.getAttribute('data-visualcompletion') === 'media-vc-image' ||
      (!bodyHasLayout && Number(img.getAttribute('width') ?? 0) >= 120)
    ) {
      candidates.push({ img, rect });
    }
  }

  if (candidates.length === 0) return null;

  const candidateSet = new Set(candidates.map((c) => c.img));
  let best: { img: HTMLImageElement; score: number } | null = null;

  for (const { img, rect } of candidates) {
    let score = 0;
    if (img.getAttribute('data-mui-lightbox-img') === 'true') score += 350;
    if (img.getAttribute('data-visualcompletion') === 'media-vc-image') score += 500;
    if (img.closest('[role="dialog"]')) score += 300;
    if (window.getComputedStyle(img).pointerEvents !== 'none') score += 100;

    if (rect.width > 0 && rect.height > 0) {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (Math.abs(cx - vw / 2) < vw * 0.25 && Math.abs(cy - vh / 2) < vh * 0.25) {
        score += 220;
      }
      if (typeof doc.elementsFromPoint === 'function') {
        const sx = Math.min(vw - 2, Math.max(2, Math.round(cx)));
        const sy = Math.min(vh - 2, Math.max(2, Math.round(cy)));
        const stack = doc.elementsFromPoint(sx, sy);
        const myIdx = stack.indexOf(img);
        if (myIdx !== -1) {
          let anotherAbove = false;
          for (let i = 0; i < myIdx; i++) {
            const above = stack[i];
            if (above instanceof HTMLImageElement && candidateSet.has(above)) {
              anotherAbove = true;
              break;
            }
          }
          score += anotherAbove ? -800 : 1000 - Math.min(200, myIdx * 20);
        }
      }
      const areaRatio = Math.min(1, (rect.width * rect.height) / Math.max(1, vw * vh));
      score += Math.round(areaRatio * 180);
    }

    if (!best || score > best.score) {
      best = { img, score };
    }
  }

  return best?.img ?? null;
}

export function createMediaLightboxController(
  doc: Document,
  options: MediaLightboxOptions,
): MediaLightboxController {
  let started = false;

  // The zoom and rotate rail on Facebook's own photo viewer: the /messenger_media page of group
  // chats, and the full-screen overlay Messenger opens in encrypted chats and in 1:1 chats.
  let nativeImg: HTMLImageElement | null = null;
  let nativeRailEl: HTMLDivElement | null = null;
  let nativeZoomLabelEl: HTMLSpanElement | null = null;
  let lastNativeSrc = '';
  let lastNativeSearch = '';
  const nativeRetryTimers = new Set<ReturnType<typeof setTimeout>>();

  const clearNativeRetries = (): void => {
    for (const t of nativeRetryTimers) clearTimeout(t);
    nativeRetryTimers.clear();
  };

  const scheduleNativeRetries = (): void => {
    if (nativeRetryTimers.size > 0) return;
    for (const delay of [120, 320, 700, 1400]) {
      const t = setTimeout(() => {
        nativeRetryTimers.delete(t);
        if (options.isEnabled() && viewerMayBeOpen()) sync();
      }, delay);
      nativeRetryTimers.add(t);
    }
  };

  /** The viewer can only be Messenger's on the media page or in a conversation (not on a post's photo). */
  const viewerMayBeOpen = (): boolean =>
    isMessengerMediaRoute(window.location.pathname) || isMessagesRoute(window.location.pathname);

  // Zoom, rotate and pan of the photo
  let scale = 1;
  let rotation = 0;
  let panX = 0;
  let panY = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOriginPanX = 0;
  let dragOriginPanY = 0;
  let cachedOrigin: { x: number; y: number } | null = null;
  let lastPointerX: number | null = null;
  let lastPointerY: number | null = null;
  let lastPointerOverMedia = false;

  const roundPan = (v: number): number => {
    const r = Math.round(v * 10) / 10;
    return Object.is(r, -0) ? 0 : r;
  };

  const clampPan = (nx: number, ny: number, targetScale: number): { x: number; y: number } => {
    if (targetScale <= 1) return { x: 0, y: 0 };
    const vw = doc.documentElement?.clientWidth || window.innerWidth || 1280;
    const vh = doc.documentElement?.clientHeight || window.innerHeight || 800;
    const maxPanX = Math.round(vw * 0.65 * targetScale);
    const maxPanY = Math.round(vh * 0.65 * targetScale);
    return {
      x: Math.min(maxPanX, Math.max(-maxPanX, roundPan(nx))),
      y: Math.min(maxPanY, Math.max(-maxPanY, roundPan(ny))),
    };
  };

  const getActiveImageOrigin = (): { x: number; y: number } => {
    const vw = doc.documentElement?.clientWidth || window.innerWidth || 1280;
    const vh = doc.documentElement?.clientHeight || window.innerHeight || 800;
    const activeImg = nativeImg;
    if (scale === 1 && panX === 0 && panY === 0) {
      if (activeImg && activeImg.isConnected) {
        const rect = activeImg.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          cachedOrigin = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          };
          return cachedOrigin;
        }
      }
      cachedOrigin = null;
      return { x: vw / 2, y: vh / 2 };
    }
    if (cachedOrigin) return cachedOrigin;
    if (activeImg && activeImg.isConnected) {
      const rect = activeImg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return {
          x: rect.left + rect.width / 2 - panX,
          y: rect.top + rect.height / 2 - panY,
        };
      }
    }
    return { x: vw / 2, y: vh / 2 };
  };

  const createBtn = (
    label: string,
    text: string,
    title: string,
    className: string,
    onClick: () => void,
  ): HTMLButtonElement => {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.setAttribute('aria-label', label);
    btn.title = title;
    btn.textContent = text;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    });
    return btn;
  };

  // Assigning textContent always emits a childList mutation, even for identical text. This runs on
  // every sync(), and the page observer turns mutations into new syncs, so unchanged text must be skipped.
  const setText = (el: HTMLElement | null, text: string): void => {
    if (el && el.textContent !== text) el.textContent = text;
  };

  const updateZoomLabels = (): void => {
    setText(nativeZoomLabelEl, `${Math.round(scale * 100)}%`);
  };

  const applyTransform = (animate = true): void => {
    if (nativeImg) {
      const normalizedRot = ((rotation % 360) + 360) % 360;
      const isIdentity = scale === 1 && normalizedRot === 0 && panX === 0 && panY === 0;
      if (isIdentity) {
        nativeImg.style.removeProperty('transform');
        nativeImg.style.removeProperty('transform-origin');
        nativeImg.style.removeProperty('transition');
        nativeImg.setAttribute('data-mui-lightbox-zoomed', 'false');
      } else {
        nativeImg.style.transformOrigin = 'center center';
        nativeImg.style.transition =
          animate && !dragging ? 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
        nativeImg.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${scale}) rotate(${rotation}deg)`;
        nativeImg.setAttribute('data-mui-lightbox-zoomed', scale > 1 ? 'true' : 'false');
      }
      if (dragging) {
        nativeImg.setAttribute('data-mui-lightbox-dragging', 'true');
      } else {
        nativeImg.removeAttribute('data-mui-lightbox-dragging');
      }
    }
    updateZoomLabels();
  };

  const resetTransform = (animate = true): void => {
    scale = 1;
    rotation = 0;
    panX = 0;
    panY = 0;
    dragging = false;
    cachedOrigin = null;
    applyTransform(animate);
  };

  const setZoom = (
    rawScale: number,
    animate = true,
    focalClientX?: number,
    focalClientY?: number,
  ): void => {
    const prevScale = scale;
    const clamped = Math.min(
      NATIVE_MAX_SCALE,
      Math.max(MIN_SCALE, Math.round(rawScale * 100) / 100),
    );
    const nextScale = clamped < 1.03 ? 1 : clamped;

    let nextPanX = panX;
    let nextPanY = panY;
    if (nextScale <= 1) {
      nextPanX = 0;
      nextPanY = 0;
      cachedOrigin = null;
    } else if (
      typeof focalClientX === 'number' &&
      typeof focalClientY === 'number' &&
      prevScale > 0 &&
      nextScale !== prevScale
    ) {
      const origin = getActiveImageOrigin();
      const dx = focalClientX - origin.x;
      const dy = focalClientY - origin.y;
      const ratio = nextScale / prevScale;
      nextPanX = dx - (dx - panX) * ratio;
      nextPanY = dy - (dy - panY) * ratio;
    }

    scale = nextScale;
    const clampedPan = clampPan(nextPanX, nextPanY, scale);
    panX = clampedPan.x;
    panY = clampedPan.y;
    applyTransform(animate);
  };

  const rotateBy = (deltaDeg: number): void => {
    rotation += deltaDeg;
    applyTransform(true);
  };

  const setSvgIcon = (btn: HTMLButtonElement, kind: 'zoom-in' | 'zoom-out' | 'rotate'): void => {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const addPath = (d: string): void => {
      const p = doc.createElementNS(svgNS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    };

    if (kind === 'zoom-in') {
      addPath('M12 5v14');
      addPath('M5 12h14');
    } else if (kind === 'zoom-out') {
      addPath('M5 12h14');
    } else {
      addPath('M21 12a9 9 0 1 1-2.64-6.36');
      addPath('M21 3v6h-6');
    }

    btn.textContent = '';
    btn.appendChild(svg);
  };

  const buildControlRail = (): { rail: HTMLDivElement; zoomLabel: HTMLSpanElement } => {
    const rail = doc.createElement('div');
    rail.id = MEDIA_CONTROLS_ID;
    rail.setAttribute('role', 'toolbar');
    rail.setAttribute('aria-orientation', 'vertical');
    rail.setAttribute('aria-label', 'Photo viewer controls');

    const zoomInBtn = createBtn('Zoom in', '', 'Zoom in (+)', 'mui-ml-btn', () =>
      setZoom(scale + ZOOM_STEP),
    );
    setSvgIcon(zoomInBtn, 'zoom-in');

    const zoomLabel = doc.createElement('span');
    zoomLabel.className = 'mui-ml-zoom';
    zoomLabel.textContent = '100%';

    const zoomOutBtn = createBtn('Zoom out', '', 'Zoom out (-)', 'mui-ml-btn', () =>
      setZoom(scale - ZOOM_STEP),
    );
    setSvgIcon(zoomOutBtn, 'zoom-out');

    const sep = doc.createElement('span');
    sep.className = 'mui-ml-sep';
    sep.setAttribute('aria-hidden', 'true');

    const rotRightBtn = createBtn('Rotate 90 degrees', '', 'Rotate 90° (R)', 'mui-ml-btn', () =>
      rotateBy(90),
    );
    setSvgIcon(rotRightBtn, 'rotate');

    rail.append(zoomInBtn, zoomLabel, zoomOutBtn, sep, rotRightBtn);
    return { rail, zoomLabel };
  };

  // --- Mode B helpers (Native /messenger_media*) ---
  const releaseNativeImage = (): void => {
    if (nativeImg) {
      nativeImg.style.removeProperty('transform');
      nativeImg.style.removeProperty('transform-origin');
      nativeImg.style.removeProperty('transition');
      nativeImg.removeAttribute('data-mui-lightbox-img');
      nativeImg.removeAttribute('data-mui-lightbox-zoomed');
      nativeImg.removeAttribute('data-mui-lightbox-dragging');
      nativeImg = null;
    }
    lastNativeSrc = '';
    lastNativeSearch = '';
    scale = 1;
    rotation = 0;
    panX = 0;
    panY = 0;
    dragging = false;
    cachedOrigin = null;
  };

  const removeNativeRail = (): void => {
    nativeRailEl?.remove();
    nativeRailEl = null;
    nativeZoomLabelEl = null;
    doc.getElementById(MEDIA_CONTROLS_ID)?.remove();
  };

  const ensureNativeRail = (): void => {
    if (nativeRailEl && nativeRailEl.isConnected) {
      updateZoomLabels();
      return;
    }
    removeNativeRail();
    const { rail, zoomLabel } = buildControlRail();
    (doc.body ?? doc.documentElement)?.appendChild(rail);
    nativeRailEl = rail;
    nativeZoomLabelEl = zoomLabel;
    updateZoomLabels();
  };

  // --- Shared Document Event Handlers ---
  const isNativeInteractiveControl = (target: Element): boolean =>
    Boolean(
      target.closest(
        `#${MEDIA_CONTROLS_ID}, button, [role="button"], a, [role="navigation"], [role="menu"]`,
      ),
    );

  const isOverNativeImg = (target: Element | null, clientX: number, clientY: number): boolean => {
    if (!nativeImg || !target || isNativeInteractiveControl(target)) return false;
    if (target === nativeImg || nativeImg.contains(target)) return true;
    const r = nativeImg.getBoundingClientRect();
    return (
      r.width > 0 &&
      r.height > 0 &&
      clientX >= r.left &&
      clientX <= r.right &&
      clientY >= r.top &&
      clientY <= r.bottom
    );
  };

  const onNativeWheelCapture = (event: WheelEvent): void => {
    if (!options.isEnabled() || !nativeImg || !nativeImg.isConnected) return;
    if (!viewerMayBeOpen()) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!isOverNativeImg(target, event.clientX, event.clientY)) return;
    event.preventDefault();
    event.stopPropagation();
    const factor = 1 - event.deltaY * 0.0018;
    setZoom(scale * factor, false, event.clientX, event.clientY);
  };

  const onNativeDblClickCapture = (event: MouseEvent): void => {
    if (!options.isEnabled() || !nativeImg || !nativeImg.isConnected) return;
    if (!viewerMayBeOpen()) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!isOverNativeImg(target, event.clientX, event.clientY)) return;
    event.preventDefault();
    event.stopPropagation();
    setZoom(scale > 1.05 ? 1 : 2, true, event.clientX, event.clientY);
  };

  const onNativePointerDownCapture = (event: PointerEvent): void => {
    if (!options.isEnabled() || !nativeImg || !nativeImg.isConnected) return;
    if (event.button !== 0 || scale <= 1) return;
    if (!viewerMayBeOpen()) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!isOverNativeImg(target, event.clientX, event.clientY)) return;
    event.preventDefault();
    dragging = true;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    dragOriginPanX = panX;
    dragOriginPanY = panY;
    applyTransform(false);
  };

  const onDragStartCapture = (event: DragEvent): void => {
    if (nativeImg && event.target === nativeImg && scale > 1) {
      event.preventDefault();
    }
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (nativeImg && nativeImg.isConnected) {
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      const target = event.target instanceof Element ? event.target : null;
      lastPointerOverMedia = isOverNativeImg(target, event.clientX, event.clientY);
    }
    if (!dragging || !nativeImg) return;
    const next = clampPan(
      dragOriginPanX + event.clientX - dragStartX,
      dragOriginPanY + event.clientY - dragStartY,
      scale,
    );
    panX = next.x;
    panY = next.y;
    applyTransform(false);
  };

  const onWindowResize = (): void => {
    cachedOrigin = null;
  };

  const onPointerUp = (): void => {
    if (!dragging) return;
    dragging = false;
    applyTransform(false);
  };

  const onKeyDownCapture = (event: KeyboardEvent): void => {
    // Keyboard shortcuts on Facebook's own photo viewer
    if (!options.isEnabled() || !nativeImg || !nativeImg.isConnected) return;
    if (!viewerMayBeOpen()) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (isEditableElement(doc.activeElement) || isEditableElement(event.target)) return;

    if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      rotateBy(event.shiftKey ? -90 : 90);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      setZoom(
        scale + ZOOM_STEP,
        true,
        lastPointerOverMedia ? (lastPointerX ?? undefined) : undefined,
        lastPointerOverMedia ? (lastPointerY ?? undefined) : undefined,
      );
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      setZoom(
        scale - ZOOM_STEP,
        true,
        lastPointerOverMedia ? (lastPointerX ?? undefined) : undefined,
        lastPointerOverMedia ? (lastPointerY ?? undefined) : undefined,
      );
    } else if (event.key === '0') {
      event.preventDefault();
      resetTransform(true);
    }
  };

  const sync = (): void => {
    if (!options.isEnabled() || !viewerMayBeOpen()) {
      clearNativeRetries();
      releaseNativeImage();
      removeNativeRail();
      return;
    }

    const found = findNativeMediaViewerImage(doc);
    if (!found) {
      releaseNativeImage();
      removeNativeRail();
      // The media page loads its photo a moment after the address changes. The overlay in a
      // conversation does not need this: its photo arriving is a change of the page, which syncs.
      if (isMessengerMediaRoute(window.location.pathname)) scheduleNativeRetries();
      return;
    }

    clearNativeRetries();

    const currentSrc = found.currentSrc || found.src || '';
    const currentSearch = window.location.search || '';
    const mediaChanged =
      found !== nativeImg || currentSrc !== lastNativeSrc || currentSearch !== lastNativeSearch;

    if (found !== nativeImg) {
      releaseNativeImage();
      nativeImg = found;
      nativeImg.setAttribute('data-mui-lightbox-img', 'true');
    }

    if (mediaChanged) {
      lastNativeSrc = currentSrc;
      lastNativeSearch = currentSearch;
      resetTransform(false);
    }

    ensureNativeRail();
  };

  const onRouteSignal = (): void => {
    sync();
  };

  const onImageLoadCapture = (event: Event): void => {
    if (!options.isEnabled() || !(event.target instanceof HTMLImageElement)) return;
    // A photo in the chat itself finishing loading is not the viewer: leave it
    if (!isMessengerMediaRoute(window.location.pathname) && event.target.closest('[role="main"]')) {
      return;
    }
    if (viewerMayBeOpen()) sync();
  };

  const onTransitionEndCapture = (event: Event): void => {
    if (!options.isEnabled() || nativeImg) return;
    if (event.target instanceof HTMLImageElement && viewerMayBeOpen()) sync();
  };

  return {
    start() {
      if (!started) {
        started = true;
        doc.addEventListener('wheel', onNativeWheelCapture, { capture: true, passive: false });
        doc.addEventListener('dblclick', onNativeDblClickCapture, true);
        doc.addEventListener('pointerdown', onNativePointerDownCapture, true);
        doc.addEventListener('dragstart', onDragStartCapture, true);
        doc.addEventListener('keydown', onKeyDownCapture, true);
        doc.addEventListener('load', onImageLoadCapture, true);
        doc.addEventListener('transitionend', onTransitionEndCapture, true);
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('resize', onWindowResize);
        window.addEventListener('popstate', onRouteSignal);
        window.addEventListener(ROUTE_BRIDGE_EVENT, onRouteSignal);
      }
      sync();
    },

    sync,

    destroy() {
      clearNativeRetries();
      if (started) {
        doc.removeEventListener('wheel', onNativeWheelCapture, true);
        doc.removeEventListener('dblclick', onNativeDblClickCapture, true);
        doc.removeEventListener('pointerdown', onNativePointerDownCapture, true);
        doc.removeEventListener('dragstart', onDragStartCapture, true);
        doc.removeEventListener('keydown', onKeyDownCapture, true);
        doc.removeEventListener('load', onImageLoadCapture, true);
        doc.removeEventListener('transitionend', onTransitionEndCapture, true);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('resize', onWindowResize);
        window.removeEventListener('popstate', onRouteSignal);
        window.removeEventListener(ROUTE_BRIDGE_EVENT, onRouteSignal);
        started = false;
      }
      releaseNativeImage();
      removeNativeRail();
    },
  };
}
