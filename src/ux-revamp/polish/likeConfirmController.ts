// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { findChatComposer } from './instantTypeController';

export interface LikeConfirmOptions {
  isEnabled: () => boolean;
}

export interface LikeConfirmController {
  start: () => void;
  onRouteChange: () => void;
  destroy: () => void;
}

export const LIKE_CONFIRM_PILL_ID = 'mui-like-confirm-pill';
const ARM_TIMEOUT_MS = 1600;
const HOLD_TO_GROW_MS = 240;

const EXCLUDE_LABEL_RX =
  /nhấn enter để gửi|press enter to send|chọn biểu tượng cảm xúc|choose an emoji|bày tỏ cảm xúc|react/i;

const QUICK_LIKE_LABEL_PATTERNS = [
  /gửi\s+(?:một\s+)?lượt thích/i,
  /send\s+(?:a\s+)?like/i,
  /^gửi\s+biểu tượng cảm xúc$/i,
  /^send\s+(?:an?\s+)?emoji$/i,
  /^(?:gửi|send)\s+(?:a\s+|an\s+|một\s+)?(?:\p{Extended_Pictographic}|👍|❤|♥)/iu,
];

export function isQuickLikeButton(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.tagName !== 'BUTTON' && el.getAttribute('role') !== 'button') return false;
  const label = (el.getAttribute('aria-label') ?? el.getAttribute('title') ?? '').trim();
  if (!label) return false;
  if (EXCLUDE_LABEL_RX.test(label)) return false;
  return QUICK_LIKE_LABEL_PATTERNS.some((rx) => rx.test(label));
}

function findQuickLikeButtonFromTarget(
  doc: Document,
  target: EventTarget | null,
): HTMLElement | null {
  let curr = target instanceof Element ? target : null;
  while (curr && curr !== doc.body && curr !== doc.documentElement) {
    if (isQuickLikeButton(curr)) {
      const btn = curr as HTMLElement;
      // Scope strictly to the chat composer area inside [role="main"], never message rows or dialogs
      if (!btn.closest('[role="main"]')) return null;
      if (btn.closest('[role="dialog"], [role="menu"], [role="grid"]')) return null;
      return btn;
    }
    curr = curr.parentElement;
  }
  return null;
}

export function createLikeConfirmController(
  doc: Document,
  options: LikeConfirmOptions,
): LikeConfirmController {
  let started = false;
  let armedBtn: HTMLElement | null = null;
  let armTimer: ReturnType<typeof setTimeout> | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let pressDownBtn: HTMLElement | null = null;
  let pressDownAt = 0;
  let holdBypassActive = false;
  let pillEl: HTMLDivElement | null = null;

  const clearHoldTracking = (): void => {
    if (holdTimer !== null) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    pressDownBtn = null;
    pressDownAt = 0;
    holdBypassActive = false;
  };

  const ensurePill = (): HTMLDivElement => {
    if (pillEl && pillEl.isConnected) return pillEl;
    doc.getElementById(LIKE_CONFIRM_PILL_ID)?.remove();
    const el = doc.createElement('div');
    el.id = LIKE_CONFIRM_PILL_ID;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('data-visible', 'false');
    (doc.body ?? doc.documentElement)?.appendChild(el);
    pillEl = el;
    return el;
  };

  const disarm = (): void => {
    if (armTimer !== null) {
      clearTimeout(armTimer);
      armTimer = null;
    }
    if (armedBtn) {
      armedBtn.removeAttribute('data-mui-like-armed');
      armedBtn = null;
    }
    if (pillEl) {
      pillEl.setAttribute('data-visible', 'false');
    }
  };

  const armButton = (btn: HTMLElement): void => {
    disarm();
    armedBtn = btn;
    btn.setAttribute('data-mui-like-armed', 'true');

    const label = btn.getAttribute('aria-label') ?? btn.getAttribute('title') ?? '';
    const isVi = /gửi|thích|biểu tượng/i.test(label);
    const pill = ensurePill();
    pill.textContent = isVi ? 'Bấm lần nữa để gửi' : 'Click again to send';

    const rect = btn.getBoundingClientRect();
    const viewportW = doc.documentElement?.clientWidth || window.innerWidth || 1280;
    const viewportH = doc.documentElement?.clientHeight || window.innerHeight || 800;

    if (rect.width > 0 && rect.height > 0) {
      const rightPx = Math.max(12, Math.round(viewportW - rect.right));
      const bottomPx = Math.max(12, Math.round(viewportH - rect.top + 8));
      pill.style.right = `${rightPx}px`;
      pill.style.bottom = `${bottomPx}px`;
    } else {
      pill.style.right = '24px';
      pill.style.bottom = '64px';
    }
    pill.setAttribute('data-visible', 'true');

    armTimer = setTimeout(() => {
      disarm();
    }, ARM_TIMEOUT_MS);
  };

  // Track press-and-hold duration so holding the quick-like button bypasses confirmation
  // and lets Facebook's native growing big-like animation & send work seamlessly!
  const onPointerDownCapture = (event: MouseEvent): void => {
    if (!options.isEnabled()) return;
    if (event.button !== 0) return;

    const btn = findQuickLikeButtonFromTarget(doc, event.target);
    if (!btn) {
      clearHoldTracking();
      return;
    }

    clearHoldTracking();
    pressDownBtn = btn;
    pressDownAt = Date.now();
    holdTimer = setTimeout(() => {
      holdTimer = null;
      if (pressDownBtn === btn) {
        holdBypassActive = true;
        disarm();
      }
    }, HOLD_TO_GROW_MS);
  };

  const onPointerCancel = (): void => {
    clearHoldTracking();
  };

  const onClickCapture = (event: MouseEvent): void => {
    if (!options.isEnabled()) {
      disarm();
      clearHoldTracking();
      return;
    }

    const btn = findQuickLikeButtonFromTarget(doc, event.target);
    if (!btn) {
      if (armedBtn) disarm();
      clearHoldTracking();
      return;
    }

    const isLongHold =
      pressDownBtn === btn &&
      (holdBypassActive || (pressDownAt > 0 && Date.now() - pressDownAt >= HOLD_TO_GROW_MS));
    clearHoldTracking();

    // Holding the like button -> bypass confirmation and send the grown big-like natively!
    if (isLongHold) {
      disarm();
      return;
    }

    // Never interfere if the user has text typed in the composer
    const composer = findChatComposer(doc);
    if (composer && (composer.textContent?.trim().length ?? 0) > 0) {
      disarm();
      return;
    }

    // Second quick click while armed -> allow native send cleanly!
    if (armedBtn === btn) {
      disarm();
      return;
    }

    // First quick click -> block accidental send and arm confirmation pill
    event.preventDefault();
    event.stopImmediatePropagation();
    armButton(btn);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!armedBtn) return;
    const pressesArmedBtn =
      (event.key === 'Enter' || event.key === ' ') &&
      event.target instanceof Node &&
      armedBtn.contains(event.target);
    if (!pressesArmedBtn) {
      disarm();
      return;
    }
    // Holding the key repeats the click; only a separate press may confirm
    if (event.repeat) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };

  return {
    start() {
      if (started) return;
      started = true;
      doc.addEventListener('pointerdown', onPointerDownCapture, true);
      doc.addEventListener('mousedown', onPointerDownCapture, true);
      doc.addEventListener('pointercancel', onPointerCancel, true);
      doc.addEventListener('click', onClickCapture, true);
      doc.addEventListener('keydown', onKeyDown, true);
    },

    onRouteChange() {
      disarm();
      clearHoldTracking();
    },

    destroy() {
      if (started) {
        doc.removeEventListener('pointerdown', onPointerDownCapture, true);
        doc.removeEventListener('mousedown', onPointerDownCapture, true);
        doc.removeEventListener('pointercancel', onPointerCancel, true);
        doc.removeEventListener('click', onClickCapture, true);
        doc.removeEventListener('keydown', onKeyDown, true);
        started = false;
      }
      disarm();
      clearHoldTracking();
      pillEl?.remove();
      pillEl = null;
    },
  };
}
