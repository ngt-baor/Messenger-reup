// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { isMessengerCovered, isElementCssOrAttrHidden } from '../messenger/domDetector';
import type { PolishSettings } from '../../shared/settings';
import { threadLinkSelector } from '../messenger/site';

export interface ContextMenuController {
  start: () => void;
  destroy: () => void;
}

const REACT_BUTTON_PATTERNS = [
  /bÃ y tá» cáº£m xÃºc/i,
  /tháº£ cáº£m xÃºc/i,
  /chá»n cáº£m xÃºc/i,
  /biá»ƒu tÆ°á»£ng cáº£m xÃºc/i,
  /cáº£m xÃºc/i,
  /\breact\b/i,
  /add reaction/i,
  /choose a reaction/i,
];

const REPLY_BUTTON_PATTERNS = [/^tráº£ lá»i$/i, /^reply$/i, /tráº£ lá»i tin nháº¯n/i, /reply to/i];
const MORE_BUTTON_PATTERNS = [/^xem thÃªm$/i, /^thÃªm$/i, /^more$/i, /^khÃ¡c$/i, /more actions/i];
const THREE_DOTS_PATTERNS = [/menu/i, /tÃ¹y chá»n/i, /thÃªm/i, /more/i, /options/i, /actions/i];

const EMOTE_PICKER_LABEL_RX =
  /bÃ y tá» cáº£m xÃºc|chá»n cáº£m xÃºc|react|haha|buá»“n|pháº«n ná»™|thÆ°Æ¡ng thÆ°Æ¡ng|yÃªu thÃ­ch|thÃ­ch|wow|angry|sad|love|care|like|ðŸ‘|â¤ï¸|ðŸ˜†|ðŸ˜®|ðŸ˜¢|ðŸ˜ /i;

const STRICT_PICKER_CONTAINER_LABEL_RX =
  /bÃ y tá» cáº£m xÃºc|chá»n cáº£m xÃºc|choose a reaction|add reaction|react to|messages reactions/i;

const GHOST_EXIT_MS = 135;
const PENDING_GHOST_MAX_WAIT_MS = 80;
const REOPEN_DELAY_MS = 32;
const RIGHT_DOWN_CONTEXT_TTL_MS = 500;
const MAX_MESSAGE_ANCESTOR_DEPTH = 16;
/** How long the page may take to show the popup of a right-click. */
const PLACE_WAIT_MS = 1000;
const CURSOR_GAP = 8;

interface MenuTargetRef {
  trigger: HTMLElement | null;
  container: HTMLElement | null;
}

interface RightDownSnapshot extends MenuTargetRef {
  hadOpenPopover: boolean;
  at: number;
}

/** Where the right-click was, and how its popup sits around that point. */
interface Cursor {
  x: number;
  y: number;
  /** A chat's menu hangs from the cursor by a corner; the reaction picker sits centred above it. */
  kind: 'corner' | 'above';
}

interface PendingExitGhost {
  source: HTMLElement;
  clone: HTMLElement;
  ownerContainer: HTMLElement | null;
  observer: MutationObserver | null;
  discardTimer: ReturnType<typeof setTimeout>;
}

function isEditableElement(target: Element | null): boolean {
  if (!target) return false;
  return Boolean(target.closest('input, textarea, [contenteditable="true"], [role="textbox"]'));
}

function hasSelectedText(): boolean {
  try {
    return (window.getSelection?.()?.toString().trim().length ?? 0) > 0;
  } catch {
    return false;
  }
}

function getButtonLabel(el: Element): string {
  return `${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('title') ?? ''}`.trim();
}

function matchesAny(el: Element, patterns: readonly RegExp[]): boolean {
  const aria = (el.getAttribute('aria-label') ?? '').trim();
  const title = (el.getAttribute('title') ?? '').trim();
  return (
    (aria.length > 0 && patterns.some((rx) => rx.test(aria))) ||
    (title.length > 0 && patterns.some((rx) => rx.test(title)))
  );
}

/**
 * A message that already has reactions carries a pill under its bubble that opens the "who reacted"
 * list. Its label also mentions reactions, so it must never be mistaken for the "add a reaction" button.
 */
const REACTION_SUMMARY_PATTERNS = [
  /\bxem\b/i,
  /\bngÆ°á»i\b/i,
  /Ä‘Ã£ (bÃ y tá»|tháº£)/i,
  /\d+\s*(cáº£m xÃºc|reactions?)/i,
  /\bsee\b/i,
  /who reacted/i,
  /\breacted\b/i,
  /\breactions\b/i,
  /\bpeople\b/i,
];

function isReactionSummaryButton(btn: Element): boolean {
  // The real picker trigger opens a menu; the summary pill opens a dialog.
  if (btn.getAttribute('aria-haspopup') === 'dialog') return true;
  return matchesAny(btn, REACTION_SUMMARY_PATTERNS);
}

/** The button that opens the reaction picker (not the list of who reacted). */
function isReactPickerButton(btn: Element): boolean {
  return matchesAny(btn, REACT_BUTTON_PATTERNS) && !isReactionSummaryButton(btn);
}

function dispatchHoverSignals(el: HTMLElement | null): void {
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const cx = rect.width > 0 ? rect.left + rect.width / 2 : 0;
  const cy = rect.height > 0 ? rect.top + rect.height / 2 : 0;
  const opts: MouseEventInit = { bubbles: true, cancelable: true, clientX: cx, clientY: cy };
  el.dispatchEvent(new MouseEvent('pointerover', opts));
  el.dispatchEvent(new MouseEvent('pointerenter', { bubbles: false, clientX: cx, clientY: cy }));
  el.dispatchEvent(new MouseEvent('pointermove', opts));
  el.dispatchEvent(new MouseEvent('mouseover', opts));
  el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false, clientX: cx, clientY: cy }));
  el.dispatchEvent(new MouseEvent('mousemove', opts));
}

function isPopoverVisible(el: HTMLElement, doc: Document): boolean {
  if (!el.isConnected) return false;
  // Catches ancestor [hidden] (e.g. Facebook hides emote picker portal wrapper via hidden="")
  // as well as display:none / visibility:hidden anywhere up the ancestor chain.
  if (isElementCssOrAttrHidden(el)) return false;

  const style = window.getComputedStyle(el);
  if (style.opacity === '0') return false;

  // In real browsers (where document.body has layout dimensions), reject 0x0 menu stubs.
  const bodyW = doc.body?.getBoundingClientRect().width ?? 0;
  if (bodyW > 0) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) {
      return false;
    }
  }
  return true;
}

function isReactionPopoverDialog(el: HTMLElement): boolean {
  // Never mistake Messenger's inline message hover toolbar or composer bar inside [role="main"] for a floating popover.
  if (el.closest('[role="main"], [role="row"], [role="grid"], [role="navigation"]')) return false;
  if (el.getAttribute('aria-modal') === 'true') return false;
  if (el.getAttribute('data-mui-emote-popover') === 'true') return true;

  const rect = el.getBoundingClientRect();
  if (rect.height > 140 || rect.width > 480) return false;

  const label = getButtonLabel(el);
  if (STRICT_PICKER_CONTAINER_LABEL_RX.test(label)) return true;

  const buttons = Array.from(
    el.querySelectorAll<HTMLElement>(
      'button, [role="button"], [role="menuitem"], [role="menuitemradio"]',
    ),
  );
  if (buttons.length >= 4 && buttons.length <= 12) {
    const emojiMatches = buttons.filter((b) =>
      EMOTE_PICKER_LABEL_RX.test(getButtonLabel(b)),
    ).length;
    if (emojiMatches >= 4) return true;
  }

  return false;
}

function findShownPopups(doc: Document): HTMLElement[] {
  return Array.from(
    doc.querySelectorAll<HTMLElement>(
      '[role="menu"], [role="dialog"], [role="toolbar"], [data-mui-emote-popover="true"]',
    ),
  ).filter(
    (el) =>
      el.isConnected &&
      !el.closest('[data-mui-popover-ghost="true"]') &&
      !isElementCssOrAttrHidden(el),
  );
}

/** The layer the page positions a popup by. A popup that sits in the chat or the list has none. */
function findPopupLayer(popup: HTMLElement, doc: Document): HTMLElement | null {
  for (let el: HTMLElement | null = popup; el && el !== doc.body; el = el.parentElement) {
    if (el.matches('[role="main"], [role="navigation"]')) return null;
    const position = doc.defaultView?.getComputedStyle(el).position;
    if (position === 'absolute' || position === 'fixed') {
      return el.closest('[role="main"], [role="navigation"]') ? null : el;
    }
  }
  return null;
}

/** Top left corner for a popup of this size, and the point of it that faces the cursor. */
function placeAtCursor(cursor: Cursor, width: number, height: number, view: Window) {
  const fit = (value: number, size: number, room: number): number =>
    Math.max(CURSOR_GAP, Math.min(value, room - CURSOR_GAP - size));
  if (cursor.kind === 'above') {
    const fitsAbove = cursor.y - CURSOR_GAP - height >= CURSOR_GAP;
    return {
      left: fit(cursor.x - width / 2, width, view.innerWidth),
      top: fitsAbove ? cursor.y - CURSOR_GAP - height : cursor.y + CURSOR_GAP,
      originX: 0.5,
      originY: fitsAbove ? 1 : 0,
    };
  }
  const flipX = cursor.x + width > view.innerWidth - CURSOR_GAP;
  const flipY = cursor.y + height > view.innerHeight - CURSOR_GAP;
  return {
    left: fit(flipX ? cursor.x - width : cursor.x, width, view.innerWidth),
    top: fit(flipY ? cursor.y - height : cursor.y, height, view.innerHeight),
    originX: flipX ? 1 : 0,
    originY: flipY ? 1 : 0,
  };
}

export function findOpenContextPopovers(doc: Document): HTMLElement[] {
  const results: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();

  // 1. All visible [role="menu"] popovers (emote pickers, message 3-dots menus, conversation "..." menus)
  for (const menu of Array.from(doc.querySelectorAll<HTMLElement>('[role="menu"]'))) {
    if (menu.closest('[data-mui-popover-ghost="true"]')) continue;
    if (!isPopoverVisible(menu, doc)) continue;
    if (seen.has(menu)) continue;
    seen.add(menu);
    results.push(menu);
  }

  // 2. Compact floating reaction pickers rendered as [role="dialog"] / [role="toolbar"] outside [role="main"] & [role="navigation"]
  for (const dlg of Array.from(
    doc.querySelectorAll<HTMLElement>('[role="dialog"], [role="toolbar"]'),
  )) {
    if (dlg.closest('[data-mui-popover-ghost="true"]')) continue;
    if (!isPopoverVisible(dlg, doc)) continue;
    if (!isReactionPopoverDialog(dlg)) continue;
    if (seen.has(dlg)) continue;
    seen.add(dlg);
    results.push(dlg);
  }

  // Deduplicate nested popovers (e.g. FB nests [role="menu"][aria-label="More actions"] inside an outer [role="menu"],
  // or [role="toolbar"] inside [role="dialog"]) so strictly one outer popover is animated/tracked.
  return results.filter((el) => !results.some((other) => other !== el && other.contains(el)));
}

function findExpandedMenuTriggers(doc: Document): HTMLElement[] {
  const candidates = Array.from(
    doc.querySelectorAll<HTMLElement>(
      '[role="button"][aria-expanded="true"][aria-haspopup="menu"], button[aria-expanded="true"][aria-haspopup="menu"]',
    ),
  );
  return candidates.filter(
    (btn) =>
      btn.isConnected &&
      !btn.closest('[data-mui-popover-ghost="true"]') &&
      !btn.closest('[role="banner"]'),
  );
}

function findThreadRowContainer(el: Element | null): HTMLElement | null {
  if (!el) return null;
  const nav = el.closest<HTMLElement>('[role="navigation"]');
  if (!nav) return null;
  const row =
    el.closest<HTMLElement>('[role="row"]') ??
    el.closest<HTMLElement>('[data-mui-chat-card="true"]');
  if (!row || !nav.contains(row)) return null;
  if (!row.querySelector(threadLinkSelector())) return null;
  return row;
}

function findThreadMenuButton(row: HTMLElement): HTMLElement | null {
  const buttons = Array.from(row.querySelectorAll<HTMLElement>('button, [role="button"]')).filter(
    (btn) => !btn.closest(threadLinkSelector()),
  );
  if (buttons.length === 0) return null;

  // Never guess: the other buttons of a row include "Delete"
  return (
    buttons.find(
      (btn) => btn.getAttribute('aria-haspopup') === 'menu' || matchesAny(btn, THREE_DOTS_PATTERNS),
    ) ?? null
  );
}

function findReactButtonInContainer(container: ParentNode): HTMLElement | null {
  const buttons = Array.from(container.querySelectorAll<HTMLElement>('button, [role="button"]'));

  const pickers = buttons.filter(isReactPickerButton);
  if (pickers.length > 0) {
    return pickers.find((btn) => btn.getAttribute('aria-haspopup') === 'menu') ?? pickers[0];
  }

  for (const btn of buttons) {
    if (!matchesAny(btn, REPLY_BUTTON_PATTERNS)) continue;
    const toolbar =
      btn.closest<HTMLElement>('[role="toolbar"]') ??
      btn.parentElement?.parentElement ??
      btn.parentElement;
    if (!toolbar) continue;
    const siblings = Array.from(toolbar.querySelectorAll<HTMLElement>('button, [role="button"]'));
    for (const sib of siblings) {
      if (sib === btn) continue;
      if (matchesAny(sib, REPLY_BUTTON_PATTERNS) || matchesAny(sib, MORE_BUTTON_PATTERNS)) continue;
      if (isReactionSummaryButton(sib)) continue;
      if (getButtonLabel(sib).match(/gá»­i|send|Ä‘Ã­nh kÃ¨m|attach|gá»i|call|thÃ´ng tin|info/i)) continue;
      return sib;
    }
  }

  return null;
}

/**
 * The "add reaction" button under a message that already has reactions. messenger.com community
 * chats leave no react button in such a message's hover bar, so this is the only way in.
 */
function findAddReactionButton(container: HTMLElement): HTMLElement | null {
  const buttons = Array.from(
    container.querySelectorAll<HTMLElement>('button[aria-haspopup="dialog"], [role="button"]'),
  );
  // It sits in one row with the reaction counts, each an emoji picture and a number
  const hasCountBeside = (btn: HTMLElement): boolean => {
    let row: HTMLElement | null = btn.parentElement;
    for (let up = 0; row && row !== container && up < 4; up++, row = row.parentElement) {
      const counted = Array.from(row.querySelectorAll<HTMLElement>('button, [role="button"]')).some(
        (el) => el.querySelector('img') && /^\d+$/.test(el.textContent?.trim() ?? ''),
      );
      if (counted) return true;
    }
    return false;
  };
  return (
    buttons.find(
      (btn) =>
        btn.getAttribute('aria-haspopup') === 'dialog' &&
        matchesAny(btn, REACT_BUTTON_PATTERNS) &&
        !btn.querySelector('img') &&
        hasCountBeside(btn),
    ) ?? null
  );
}

/** Buttons whose popup is open, or still on its way: the page marks them before the popup exists. */
function findExpandedPopupTriggers(doc: Document): HTMLElement[] {
  return Array.from(
    doc.querySelectorAll<HTMLElement>(
      '[aria-expanded="true"][aria-haspopup="menu"], [aria-expanded="true"][aria-haspopup="dialog"]',
    ),
  ).filter(
    (btn) =>
      btn.closest('[role="main"], [role="navigation"]') &&
      !btn.closest(
        '[role="banner"], [role="dialog"], [role="menu"], [data-mui-popover-ghost="true"]',
      ),
  );
}

function findMessageContainer(main: HTMLElement, target: Element): HTMLElement | null {
  // Priority 1: [role="article"] / <article> (E2EE Messenger wraps each message bubble + its Message actions toolbar here)
  const article = target.closest<HTMLElement>('[role="article"], article');
  if (article && main.contains(article) && !article.querySelector('[role="textbox"]')) {
    return article;
  }

  // Priority 2: Classic / group Messenger message row
  const row = target.closest<HTMLElement>('[role="row"], [role="listitem"]');
  if (row && main.contains(row) && !row.querySelector('[role="textbox"]')) {
    return row;
  }

  // Priority 3: Facebook's messages_table wrapper
  const table = target.closest<HTMLElement>('[data-scope="messages_table"]');
  if (table && main.contains(table) && !table.querySelector('[role="textbox"]')) {
    return table;
  }

  // Priority 4: Walk up to 16 levels for unlabelled wrappers containing a single message's hover actions
  let curr: HTMLElement | null = target instanceof HTMLElement ? target : target.parentElement;
  let depth = 0;
  while (curr && curr !== main && depth < MAX_MESSAGE_ANCESTOR_DEPTH) {
    if (curr.querySelector('[role="textbox"]')) break;
    const replyBtns = Array.from(
      curr.querySelectorAll<HTMLElement>('button, [role="button"]'),
    ).filter((b) => matchesAny(b, REPLY_BUTTON_PATTERNS));
    if (replyBtns.length > 1) break;
    if (findReactButtonInContainer(curr)) {
      return curr;
    }
    curr = curr.parentElement;
    depth++;
  }

  return null;
}

function findMessageReactButtonForTarget(
  main: HTMLElement,
  target: Element,
  clientY: number,
  msgContainer: HTMLElement | null,
): HTMLElement | null {
  if (msgContainer && main.contains(msgContainer)) {
    const inContainer = findReactButtonInContainer(msgContainer);
    if (inContainer) return inContainer;
  }

  // Walk up to 16 levels (E2EE message text sits 11+ levels below [data-scope="messages_table"] / [role="article"])
  if (!msgContainer) {
    let curr: HTMLElement | null = target instanceof HTMLElement ? target : target.parentElement;
    let depth = 0;
    while (curr && curr !== main && depth < MAX_MESSAGE_ANCESTOR_DEPTH) {
      if (curr.querySelector('[role="textbox"]')) break;
      const replyBtns = Array.from(
        curr.querySelectorAll<HTMLElement>('button, [role="button"]'),
      ).filter((b) => matchesAny(b, REPLY_BUTTON_PATTERNS));
      if (replyBtns.length > 1) break;
      const found = findReactButtonInContainer(curr);
      if (found) return found;
      curr = curr.parentElement;
      depth++;
    }
  }

  // Coordinate proximity fallback: ONLY match a React button that does NOT belong to a different message container
  if (clientY > 0) {
    const allButtons = Array.from(main.querySelectorAll<HTMLElement>('button, [role="button"]'));
    let bestBtn: HTMLElement | null = null;
    let bestDist = 56;

    for (const btn of allButtons) {
      if (!isReactPickerButton(btn)) continue;
      if (msgContainer) {
        const btnContainer = findMessageContainer(main, btn);
        if (btnContainer && btnContainer !== msgContainer) continue;
      }
      const rect = btn.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const midY = rect.top + rect.height / 2;
      const dist = Math.abs(midY - clientY);
      if (dist < bestDist) {
        bestDist = dist;
        bestBtn = btn;
      }
    }
    if (bestBtn) return bestBtn;
  }

  return null;
}

function resolveTriggerContainer(btn: HTMLElement | null): HTMLElement | null {
  if (!btn || !btn.isConnected) return null;
  const threadRow = findThreadRowContainer(btn);
  if (threadRow) return threadRow;

  const main = btn.closest<HTMLElement>('[role="main"]');
  if (main) return findMessageContainer(main, btn);

  return null;
}

function findClickedMenuTrigger(target: Element | null): HTMLElement | null {
  if (!target) return null;
  const btn = target.closest<HTMLElement>('button, [role="button"]');
  if (!btn || btn.closest('[role="banner"]')) return null;

  if (
    btn.getAttribute('aria-haspopup') === 'menu' ||
    btn.getAttribute('aria-expanded') === 'true' ||
    matchesAny(btn, REACT_BUTTON_PATTERNS) ||
    matchesAny(btn, MORE_BUTTON_PATTERNS) ||
    matchesAny(btn, THREE_DOTS_PATTERNS)
  ) {
    return btn;
  }
  return null;
}

function isInsideChatHeaderOrComposer(main: HTMLElement, target: Element): boolean {
  if (target.closest('header')) return true;
  if (target.closest('[data-mui-info-btn="true"]')) return true;

  const infoBtn = main.querySelector<HTMLElement>('[data-mui-info-btn="true"]');
  if (infoBtn) {
    let hdr: HTMLElement | null = infoBtn.parentElement;
    while (hdr && hdr !== main) {
      if (hdr.contains(target) && !hdr.querySelector('[role="textbox"]')) {
        const rect = hdr.getBoundingClientRect();
        if (rect.height > 0 && rect.height <= 90) return true;
      }
      hdr = hdr.parentElement;
    }
  }

  const composer = main.querySelector<HTMLElement>('[role="textbox"][contenteditable="true"]');
  if (composer) {
    let compBar: HTMLElement | null = composer.parentElement;
    while (compBar && compBar !== main) {
      if (compBar.contains(target)) {
        const rect = compBar.getBoundingClientRect();
        if (rect.height > 0 && rect.height <= 120) return true;
      }
      compBar = compBar.parentElement;
    }
  }

  return false;
}

function collectMessageHoverTargets(
  main: HTMLElement,
  target: Element,
  msgContainer: HTMLElement | null,
): HTMLElement[] {
  const targets: HTMLElement[] = [];
  let curr: HTMLElement | null = target instanceof HTMLElement ? target : target.parentElement;
  let depth = 0;
  while (curr && curr !== main && depth < MAX_MESSAGE_ANCESTOR_DEPTH) {
    targets.push(curr);
    if (curr === msgContainer) break;
    const role = curr.getAttribute('role');
    if (role === 'article' || role === 'row' || role === 'listitem') break;
    curr = curr.parentElement;
    depth++;
  }
  if (msgContainer && !targets.includes(msgContainer)) {
    targets.push(msgContainer);
  }
  return targets;
}

function isSameMenuTarget(
  prev: MenuTargetRef,
  next: MenuTargetRef,
  isMessageContext: boolean,
): boolean {
  // If both triggers are live in DOM, compare triggers directly so switching between
  // message 3-dots ("More") and emote picker ("React") on the same message is treated as DIFFERENT.
  if (prev.trigger && next.trigger) {
    return prev.trigger === next.trigger;
  }

  // If the previously open menu belonged to a message 3-dots ("More") button (not React),
  // right-clicking that message wants to open the emote picker, not just cancel.
  if (
    isMessageContext &&
    prev.trigger &&
    !matchesAny(prev.trigger, REACT_BUTTON_PATTERNS) &&
    matchesAny(prev.trigger, MORE_BUTTON_PATTERNS)
  ) {
    return false;
  }

  if (prev.container && next.container && prev.container === next.container) {
    return true;
  }
  if (prev.container && next.trigger && prev.container.contains(next.trigger)) {
    return true;
  }
  if (prev.trigger && next.container && next.container.contains(prev.trigger)) {
    return true;
  }
  return false;
}

function copyThemeCssVariables(source: HTMLElement, target: HTMLElement): void {
  const style = source.style;
  for (let i = 0; i < style.length; i++) {
    const prop = style.item(i);
    if (prop.startsWith('--')) {
      target.style.setProperty(prop, style.getPropertyValue(prop));
    }
  }
}

export function createContextMenuController(
  doc: Document,
  getSettings: () => PolishSettings,
): ContextMenuController {
  let started = false;
  let isSyntheticTrigger = false;
  let isSyntheticEscape = false;

  let lastOpenedTriggerBtn: HTMLElement | null = null;
  let lastOpenedTargetContainer: HTMLElement | null = null;
  let pendingSameTriggerCloseBtn: HTMLElement | null = null;
  let rightDownSnapshot: RightDownSnapshot | null = null;
  let popoverTagObserver: MutationObserver | null = null;

  const pendingOpenTimers = new Set<ReturnType<typeof setTimeout>>();
  const pendingCleanupTimers = new Set<ReturnType<typeof setTimeout>>();
  const activeRevealedAnchors = new Set<HTMLElement>();
  const activeGhosts = new Map<HTMLElement, HTMLElement | null>();
  const pendingExitGhosts = new Map<HTMLElement, PendingExitGhost>();

  const placedPopups = new Set<() => void>();

  /**
   * Moves the popup that a right-click opens from beside its button to the cursor, and lets it go
   * once it closes: the page may show the same layer again from another button.
   */
  const followToCursor = (cursor: Cursor, before: Set<HTMLElement>): void => {
    const view = doc.defaultView;
    if (!view) return;
    const deadline = Date.now() + PLACE_WAIT_MS;
    let popup: HTMLElement | null = null;
    let layer: HTMLElement | null = null;
    let frame = 0;
    let dx = 0;
    let dy = 0;

    const release = (): void => {
      view.cancelAnimationFrame(frame);
      placedPopups.delete(release);
      layer?.removeAttribute('data-mui-at-cursor');
      layer?.style.removeProperty('--mui-cursor-dx');
      layer?.style.removeProperty('--mui-cursor-dy');
      popup?.style.removeProperty('transform-origin');
      popup = null;
      layer = null;
    };

    const find = (): void => {
      popup =
        findShownPopups(doc).find(
          (el) =>
            !before.has(el) && (el.getAttribute('role') === 'menu' || isReactionPopoverDialog(el)),
        ) ?? null;
      layer = popup && findPopupLayer(popup, doc);
    };

    const place = (): void => {
      if (!popup) find();
      else if (!popup.isConnected || isElementCssOrAttrHidden(popup)) return release();
      if (!popup || !layer) return;

      const rect = popup.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      // Its own size: the rect is scaled while the popup is still popping in
      const width = popup.offsetWidth || rect.width;
      const height = popup.offsetHeight || rect.height;
      const to = placeAtCursor(cursor, width, height, view);
      popup.style.setProperty(
        'transform-origin',
        `${to.originX * 100}% ${to.originY * 100}%`,
        'important',
      );
      dx += to.left - (rect.left + (rect.width - width) * to.originX);
      dy += to.top - (rect.top + (rect.height - height) * to.originY);
      layer.style.setProperty('--mui-cursor-dx', `${Math.round(dx * 10) / 10}px`);
      layer.style.setProperty('--mui-cursor-dy', `${Math.round(dy * 10) / 10}px`);
      layer.setAttribute('data-mui-at-cursor', 'true');
    };

    const tick = (): void => {
      place();
      if (!placedPopups.has(release)) return;
      if (!popup && Date.now() > deadline) return release();
      frame = view.requestAnimationFrame(tick);
    };

    placedPopups.add(release);
    // Before the first paint of a popup mounted by the click itself
    queueMicrotask(() => {
      if (placedPopups.has(release)) place();
    });
    frame = view.requestAnimationFrame(tick);
  };

  const clearOpenTimers = (): void => {
    for (const t of pendingOpenTimers) clearTimeout(t);
    pendingOpenTimers.clear();
  };

  const cancelPendingGhost = (source: HTMLElement): void => {
    const entry = pendingExitGhosts.get(source);
    if (!entry) return;
    pendingExitGhosts.delete(source);
    clearTimeout(entry.discardTimer);
    entry.observer?.disconnect();
  };

  const clearGhosts = (): void => {
    for (const source of Array.from(pendingExitGhosts.keys())) {
      cancelPendingGhost(source);
    }
    for (const g of activeGhosts.keys()) g.remove();
    activeGhosts.clear();
  };

  const clearGhostsForContainer = (container: HTMLElement | null): void => {
    if (!container) return;
    for (const [ghost, owner] of Array.from(activeGhosts.entries())) {
      if (owner === container) {
        activeGhosts.delete(ghost);
        ghost.remove();
      }
    }
  };

  const clearAllTimers = (): void => {
    clearOpenTimers();
    for (const t of pendingCleanupTimers) clearTimeout(t);
    pendingCleanupTimers.clear();
  };

  const clearRevealedAnchors = (): void => {
    for (const el of activeRevealedAnchors) {
      el.removeAttribute('data-mui-temp-reveal');
    }
    activeRevealedAnchors.clear();
  };

  const revealHiddenAncestors = (btn: HTMLElement): void => {
    clearRevealedAnchors();
    let curr: HTMLElement | null = btn;
    while (curr && curr !== doc.body && curr !== doc.documentElement) {
      if (curr.getAttribute('data-mui-left-hide-collapsed') === 'true') {
        curr.setAttribute('data-mui-temp-reveal', 'true');
        activeRevealedAnchors.add(curr);
      }
      if (curr.getAttribute('role') === 'row') break;
      curr = curr.parentElement;
    }
    if (activeRevealedAnchors.size > 0) {
      void btn.offsetWidth;
    }
  };

  const createGhostClone = (popover: HTMLElement): HTMLElement | null => {
    const rect = popover.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    // Prefer true unscaled layout dimensions when available so closing mid-enter-animation
    // never squeezes flex items inside the horizontal reaction pill.
    const layoutW = popover.offsetWidth > 0 ? popover.offsetWidth : rect.width;
    const layoutH = popover.offsetHeight > 0 ? popover.offsetHeight : rect.height;
    const left = rect.left + (rect.width - layoutW) / 2;
    const top = rect.top + (rect.height - layoutH) / 2;

    const clone = popover.cloneNode(true) as HTMLElement;
    clone.removeAttribute('id');
    clone.removeAttribute('role');
    clone.removeAttribute('data-mui-emote-popover');
    clone.setAttribute('data-mui-popover-ghost', 'true');
    clone.setAttribute('aria-hidden', 'true');

    if (popover.getAttribute('aria-orientation') === 'horizontal') {
      clone.setAttribute('data-mui-ghost-origin', 'bottom');
    }

    // Preserve Facebook's theme class (__fb-dark-mode / __fb-light-mode) and inline theme CSS variables
    // so CSS vars (--popover-background, --primary-icon, etc.) stay identical when mounted on document.body.
    const themeHost = popover.closest<HTMLElement>('.__fb-dark-mode, .__fb-light-mode');
    if (themeHost) {
      if (themeHost.classList.contains('__fb-dark-mode')) {
        clone.classList.add('__fb-dark-mode');
      } else if (themeHost.classList.contains('__fb-light-mode')) {
        clone.classList.add('__fb-light-mode');
      }
      copyThemeCssVariables(themeHost, clone);
    }

    // Strip ids, roles, and animation markers on descendants so ghosts never replay pop-in or affect a11y
    for (const node of Array.from(
      clone.querySelectorAll<HTMLElement>('[id], [role], [data-mui-emote-popover]'),
    )) {
      node.removeAttribute('id');
      node.removeAttribute('role');
      node.removeAttribute('data-mui-emote-popover');
    }

    const computed = window.getComputedStyle(popover);
    clone.style.setProperty('box-sizing', 'border-box', 'important');
    clone.style.setProperty('left', `${Number(left.toFixed(2))}px`, 'important');
    clone.style.setProperty('top', `${Number(top.toFixed(2))}px`, 'important');
    clone.style.setProperty('right', 'auto', 'important');
    clone.style.setProperty('bottom', 'auto', 'important');
    clone.style.setProperty('width', `${Number(layoutW.toFixed(2))}px`, 'important');
    clone.style.setProperty('height', `${Number(layoutH.toFixed(2))}px`, 'important');
    clone.style.setProperty('transform', 'none', 'important');
    clone.style.setProperty('animation', 'none', 'important');
    if (computed.backgroundColor && computed.backgroundColor !== 'rgba(0, 0, 0, 0)') {
      clone.style.backgroundColor = computed.backgroundColor;
    }
    if (computed.borderRadius) clone.style.borderRadius = computed.borderRadius;
    if (computed.boxShadow) clone.style.boxShadow = computed.boxShadow;

    return clone;
  };

  const playExitGhost = (clone: HTMLElement, ownerContainer: HTMLElement | null): void => {
    (doc.body ?? doc.documentElement)?.appendChild(clone);
    activeGhosts.set(clone, ownerContainer);

    void clone.offsetWidth;
    clone.setAttribute('data-mui-ghost-out', 'true');

    const cleanupTimer = setTimeout(() => {
      pendingCleanupTimers.delete(cleanupTimer);
      activeGhosts.delete(clone);
      clone.remove();
    }, GHOST_EXIT_MS);
    pendingCleanupTimers.add(cleanupTimer);
  };

  // Mount ghost ONLY once the real popover is detached or hidden (e.g. p3[hidden=""]),
  // guaranteeing zero overlap frame and zero late zombie pop-back!
  const flushPendingExitGhosts = (): void => {
    if (pendingExitGhosts.size === 0) return;
    for (const [source, entry] of Array.from(pendingExitGhosts.entries())) {
      if (!source.isConnected || !isPopoverVisible(source, doc)) {
        cancelPendingGhost(source);
        playExitGhost(entry.clone, entry.ownerContainer);
      }
    }
  };

  const queueExitGhost = (
    popover: HTMLElement,
    ownerContainer: HTMLElement | null = null,
  ): void => {
    if (pendingExitGhosts.has(popover)) return;
    const clone = createGhostClone(popover);
    if (!clone) return;

    const resolvedOwner =
      ownerContainer ??
      resolveTriggerContainer(findExpandedMenuTriggers(doc)[0] ?? lastOpenedTriggerBtn) ??
      lastOpenedTargetContainer;

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => {
        if (!pendingExitGhosts.has(popover)) return;
        if (!popover.isConnected || !isPopoverVisible(popover, doc)) {
          cancelPendingGhost(popover);
          playExitGhost(clone, resolvedOwner);
        }
      });

      // Watch both DOM detachment (right-click / outside left-click) AND ancestor hidden/style/class
      // mutations (Facebook hides the emote picker's portal wrapper via hidden="" on Escape / React re-click!).
      if (doc.body) {
        observer.observe(doc.body, { childList: true, subtree: true });
      }
      let anc: HTMLElement | null = popover;
      while (anc && anc !== doc.body && anc !== doc.documentElement) {
        observer.observe(anc, {
          attributes: true,
          attributeFilter: ['hidden', 'style', 'class', 'aria-hidden'],
        });
        anc = anc.parentElement;
      }
    }

    // Strict discard-only TTL: if the popover didn't actually close within 80ms,
    // silently drop the snapshot â€” NEVER play a delayed zombie ghost!
    const discardTimer = setTimeout(() => {
      cancelPendingGhost(popover);
    }, PENDING_GHOST_MAX_WAIT_MS);

    pendingExitGhosts.set(popover, {
      source: popover,
      clone,
      ownerContainer: resolvedOwner,
      observer,
      discardTimer,
    });
  };

  const dispatchEscapeToClose = (popovers: HTMLElement[]): void => {
    // Facebook's own outside click closes its menus there; our Escape would close the post too
    if (isMessengerCovered(doc)) return;
    isSyntheticEscape = true;
    try {
      const escInit: KeyboardEventInit = {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true,
      };
      for (const pop of popovers) {
        pop.dispatchEvent(new KeyboardEvent('keydown', escInit));
      }
      // Only dispatch Escape to activeElement if it belongs to one of the open popovers
      // (never blast global Escape onto document.body unnecessarily, which can trigger Messenger scroll-to-bottom).
      const active = doc.activeElement;
      if (active && popovers.some((p) => p.contains(active))) {
        active.dispatchEvent(new KeyboardEvent('keydown', escInit));
      }
      const stillOpen = popovers.some((p) => isPopoverVisible(p, doc));
      if (stillOpen) {
        doc.body?.dispatchEvent(new KeyboardEvent('keydown', escInit));
      }
    } finally {
      isSyntheticEscape = false;
    }
  };

  const dismissOpenPopovers = (animate = true): boolean => {
    const openPopovers = findOpenContextPopovers(doc);
    if (openPopovers.length === 0) {
      clearRevealedAnchors();
      return false;
    }

    if (animate) {
      for (const pop of openPopovers) {
        queueExitGhost(pop);
      }
    }

    // Strictly idempotent close via Escape ONLY â€” NEVER call prevTrigger.click() as a fallback!
    // Trigger buttons are toggles (!open), so clicking one while Escape or Facebook's native
    // outside-click handler is also closing the menu causes double-toggle re-open bugs.
    dispatchEscapeToClose(openPopovers);
    clearRevealedAnchors();
    lastOpenedTriggerBtn = null;
    lastOpenedTargetContainer = null;

    if (animate) {
      flushPendingExitGhosts();
    }

    return true;
  };

  /** Closes every popup but `keep`'s by pressing the button that opened it. */
  const closeOtherPopups = (keep: HTMLElement | null): void => {
    for (const btn of findExpandedPopupTriggers(doc)) {
      if (btn === keep) continue;
      isSyntheticTrigger = true;
      try {
        btn.click();
      } finally {
        isSyntheticTrigger = false;
      }
    }
  };

  // Once the page has taken in the current click or Escape, so a button is never toggled twice
  const closeOtherPopupsSoon = (keep: HTMLElement | null): void => {
    const timer = setTimeout(() => {
      pendingCleanupTimers.delete(timer);
      closeOtherPopups(keep);
    }, REOPEN_DELAY_MS);
    pendingCleanupTimers.add(timer);
  };

  // Hover signals leave a message's action bar showing until the page is told the pointer left
  let hovered: HTMLElement[] = [];
  const releaseHover = (next: Element | null): void => {
    const targets = hovered.filter((el) => el.isConnected);
    if (targets.length === 0 || (next && targets[targets.length - 1].contains(next))) return;
    hovered = [];
    const away: MouseEventInit = { bubbles: true, relatedTarget: doc.body };
    targets[0].dispatchEvent(new MouseEvent('pointerout', away));
    targets[0].dispatchEvent(new MouseEvent('mouseout', away));
    for (const el of targets) {
      el.dispatchEvent(new MouseEvent('pointerleave', { relatedTarget: doc.body }));
      el.dispatchEvent(new MouseEvent('mouseleave', { relatedTarget: doc.body }));
    }
  };

  const clickTriggerToOpen = (
    btn: HTMLElement,
    targetContainer: HTMLElement | null = null,
    cursor: Cursor | null = null,
  ): void => {
    if (!btn.isConnected) return;
    closeOtherPopups(btn);
    // Ground-truth guard: never click a trigger whose menu is already open (prevents inverted open->close toggles!)
    if (btn.getAttribute('aria-expanded') === 'true') {
      lastOpenedTriggerBtn = btn;
      lastOpenedTargetContainer = targetContainer ?? resolveTriggerContainer(btn);
      return;
    }

    const resolvedContainer = targetContainer ?? resolveTriggerContainer(btn);
    clearGhostsForContainer(resolvedContainer);
    revealHiddenAncestors(btn);
    lastOpenedTriggerBtn = btn;
    lastOpenedTargetContainer = resolvedContainer;

    const before = cursor ? new Set(findShownPopups(doc)) : null;
    isSyntheticTrigger = true;
    try {
      // Plain click() only â€” dispatching fake pointerdown/pointerup triggers Facebook's global
      // outside-pointerdown dismiss handlers right before click and causes open/close flicker races.
      btn.click();
    } finally {
      isSyntheticTrigger = false;
    }
    if (cursor && before) followToCursor(cursor, before);
  };

  const scheduleFindAndClick = (
    hoverTargets: Array<HTMLElement | null>,
    finder: (lastTry?: boolean) => HTMLElement | null,
    initialDelayMs = 0,
    targetContainer: HTMLElement | null = null,
    cursor: Cursor | null = null,
  ): void => {
    const runNow = (): void => {
      const immediate = finder();
      if (immediate) {
        clickTriggerToOpen(immediate, targetContainer, cursor);
        return;
      }

      for (const t of hoverTargets) dispatchHoverSignals(t);

      const attempt = (delayMs: number, isFinal: boolean): void => {
        const timer = setTimeout(() => {
          pendingOpenTimers.delete(timer);
          const found = finder(isFinal);
          if (found) {
            clickTriggerToOpen(found, targetContainer, cursor);
          } else if (!isFinal) {
            for (const t of hoverTargets) dispatchHoverSignals(t);
            attempt(80, true);
          }
        }, delayMs);
        pendingOpenTimers.add(timer);
      };

      attempt(35, false);
    };

    if (initialDelayMs > 0) {
      const delayTimer = setTimeout(() => {
        pendingOpenTimers.delete(delayTimer);
        runNow();
      }, initialDelayMs);
      pendingOpenTimers.add(delayTimer);
    } else {
      runNow();
    }
  };

  const consumeRightClickContext = (): {
    hadPriorPopover: boolean;
    trigger: HTMLElement | null;
    container: HTMLElement | null;
  } => {
    const openNow =
      findOpenContextPopovers(doc).length > 0 || findExpandedPopupTriggers(doc).length > 0;
    const recentRightDown =
      rightDownSnapshot !== null &&
      rightDownSnapshot.hadOpenPopover &&
      Date.now() - rightDownSnapshot.at < RIGHT_DOWN_CONTEXT_TTL_MS;

    let trigger: HTMLElement | null = null;
    let container: HTMLElement | null = null;

    if (openNow) {
      const liveExpanded = findExpandedPopupTriggers(doc)[0] ?? lastOpenedTriggerBtn;
      trigger = liveExpanded;
      container = resolveTriggerContainer(liveExpanded) ?? lastOpenedTargetContainer;
    } else if (recentRightDown && rightDownSnapshot) {
      trigger = rightDownSnapshot.trigger;
      container = rightDownSnapshot.container;
    }

    rightDownSnapshot = null;
    return {
      hadPriorPopover: openNow || recentRightDown,
      trigger,
      container,
    };
  };

  const isFeatureOn = (): boolean => {
    const settings = getSettings();
    return settings.enabled && settings.rightClickMenus;
  };

  const onDismissKeyDown = (event: KeyboardEvent): void => {
    if (!isFeatureOn()) return;
    if (isSyntheticEscape || event.key !== 'Escape') return;
    const openPopovers = findOpenContextPopovers(doc);
    for (const pop of openPopovers) {
      queueExitGhost(pop);
    }
    clearRevealedAnchors();
    lastOpenedTriggerBtn = null;
    lastOpenedTargetContainer = null;
    queueMicrotask(() => flushPendingExitGhosts());
  };

  const onDocumentPointerDownCapture = (event: MouseEvent): void => {
    if (isSyntheticTrigger || !isFeatureOn()) return;

    const target = event.target instanceof Element ? event.target : null;
    const openPopovers = findOpenContextPopovers(doc);

    // 1. Right-click down: snapshot open menu owner BEFORE Facebook's native mousedown closes/detaches it
    if (event.button === 2) {
      pendingSameTriggerCloseBtn = null;
      if (
        openPopovers.length > 0 &&
        (!target || !openPopovers.some((pop) => pop.contains(target)))
      ) {
        const ownerTrigger = findExpandedMenuTriggers(doc)[0] ?? lastOpenedTriggerBtn;
        const ownerContainer = resolveTriggerContainer(ownerTrigger) ?? lastOpenedTargetContainer;
        rightDownSnapshot = {
          hadOpenPopover: true,
          trigger: ownerTrigger,
          container: ownerContainer,
          at: Date.now(),
        };
        for (const pop of openPopovers) {
          queueExitGhost(pop);
        }
      } else {
        rightDownSnapshot = null;
      }
      return;
    }

    if (event.button !== 0) return;

    const clickedTrigger = findClickedMenuTrigger(target);

    // 2. No open popovers -> just track manual trigger clicks cleanly
    if (openPopovers.length === 0) {
      pendingSameTriggerCloseBtn = null;
      if (clickedTrigger) {
        lastOpenedTriggerBtn = clickedTrigger;
        lastOpenedTargetContainer = resolveTriggerContainer(clickedTrigger);
        // Its popup is not there to be seen yet, but another's may still be on the way
        if (!clickedTrigger.closest('[role="dialog"], [role="menu"]')) {
          closeOtherPopupsSoon(clickedTrigger);
        }
      }
      return;
    }

    // 3. Clicking INSIDE an open popover (e.g. picking an emoji or menu action) -> do not interfere
    if (target && openPopovers.some((pop) => pop.contains(target))) {
      pendingSameTriggerCloseBtn = null;
      const t = setTimeout(() => {
        pendingCleanupTimers.delete(t);
        clearRevealedAnchors();
      }, 120);
      pendingCleanupTimers.add(t);
      return;
    }

    // 4. Left-clicking an ALREADY-EXPANDED trigger (e.g. React button with aria-expanded="true")
    // -> NEVER dispatch Escape on pointerdown (which would close on pointerdown then reopen on click!).
    // Queue short-lived (80ms discard-only) exit ghost to catch mousedown-close, AND remember it
    // for click-capture in case the user holds the mouse button >80ms before releasing.
    const isSameExpandedTrigger = Boolean(
      clickedTrigger &&
      (clickedTrigger.getAttribute('aria-expanded') === 'true' ||
        clickedTrigger === lastOpenedTriggerBtn),
    );
    if (isSameExpandedTrigger && clickedTrigger) {
      pendingSameTriggerCloseBtn = clickedTrigger;
      for (const pop of openPopovers) {
        queueExitGhost(pop);
      }
      clearRevealedAnchors();
      lastOpenedTriggerBtn = null;
      lastOpenedTargetContainer = null;
      return;
    }

    // 5. Clicking ANYWHERE outside (empty space, another chat/message, or a DIFFERENT trigger)
    // -> Close currently open popover cleanly with single-menu enforcement while letting the click proceed.
    pendingSameTriggerCloseBtn = null;
    dismissOpenPopovers(true);
    if (clickedTrigger) {
      lastOpenedTriggerBtn = clickedTrigger;
      lastOpenedTargetContainer = resolveTriggerContainer(clickedTrigger);
    }
  };

  // Capture left-clicks on an already-expanded trigger at the exact click moment (t=0ms before React closes it)
  // so exit ghosts play frame-synchronously even on slow mouse holds, and never fire if the user drags off.
  const onDocumentClickCapture = (event: MouseEvent): void => {
    if (isSyntheticTrigger || !isFeatureOn() || event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    const clickedTrigger = findClickedMenuTrigger(target);
    const matchesPendingSame =
      pendingSameTriggerCloseBtn !== null && clickedTrigger === pendingSameTriggerCloseBtn;
    pendingSameTriggerCloseBtn = null;

    if (!clickedTrigger) return;
    if (clickedTrigger.getAttribute('aria-expanded') !== 'true' && !matchesPendingSame) return;

    const openPopovers = findOpenContextPopovers(doc);
    for (const pop of openPopovers) {
      queueExitGhost(pop);
    }
    clearRevealedAnchors();
    lastOpenedTriggerBtn = null;
    lastOpenedTargetContainer = null;
  };

  const onContextMenuCapture = (event: MouseEvent): void => {
    if (!isFeatureOn()) return;

    // Power-user escape hatch: Shift + Right-Click always shows native browser context menu
    if (event.shiftKey) return;

    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    // The keyboard's menu key has no cursor to open at
    const cursorAt = (kind: Cursor['kind']): Cursor | null =>
      event.clientX > 0 || event.clientY > 0 ? { x: event.clientX, y: event.clientY, kind } : null;

    // Preserve native menu on text inputs / composer and inside already-open dialogs/menus
    if (isEditableElement(target)) return;
    if (target.closest('[role="dialog"], [role="menu"]')) return;

    // 1. Right-click on a left-sidebar conversation row -> toggle/open native "..." menu
    const threadRow = findThreadRowContainer(target);
    if (threadRow) {
      event.preventDefault();
      event.stopPropagation();

      clearOpenTimers();
      const prior = consumeRightClickContext();
      const nextDots = findThreadMenuButton(threadRow);
      const sameTarget =
        prior.hadPriorPopover &&
        isSameMenuTarget(prior, { trigger: nextDots, container: threadRow }, false);

      const dismissedNow = dismissOpenPopovers(true);
      flushPendingExitGhosts();
      if (sameTarget) {
        lastOpenedTriggerBtn = null;
        lastOpenedTargetContainer = null;
        closeOtherPopupsSoon(null);
        return;
      }

      releaseHover(threadRow);
      hovered = [threadRow];
      const anchor = threadRow.querySelector<HTMLElement>(threadLinkSelector());
      scheduleFindAndClick(
        [threadRow, anchor],
        () => findThreadMenuButton(threadRow),
        dismissedNow || prior.hadPriorPopover ? REOPEN_DELAY_MS : 0,
        threadRow,
        cursorAt('corner'),
      );
      return;
    }

    // 2. Right-click on a message inside [role="main"] -> toggle/open native emote/reaction picker
    const main = target.closest<HTMLElement>('[role="main"]');
    if (main) {
      if (hasSelectedText()) return;
      if (isInsideChatHeaderOrComposer(main, target)) return;

      const msgContainer = findMessageContainer(main, target);
      const nextReactBtn = findMessageReactButtonForTarget(
        main,
        target,
        event.clientY,
        msgContainer,
      );
      const isMessageSurface = Boolean(
        msgContainer ||
        nextReactBtn ||
        target.closest(
          '[role="row"], [role="listitem"], [data-scope="messages_table"], [role="article"], article, [dir="auto"], [role="presentation"], img, video, svg',
        ),
      );
      if (!isMessageSurface) return;

      event.preventDefault();
      event.stopPropagation();

      clearOpenTimers();
      const prior = consumeRightClickContext();
      const sameTarget =
        prior.hadPriorPopover &&
        isSameMenuTarget(prior, { trigger: nextReactBtn, container: msgContainer }, true);

      const dismissedNow = dismissOpenPopovers(true);
      flushPendingExitGhosts();
      if (sameTarget) {
        lastOpenedTriggerBtn = null;
        lastOpenedTargetContainer = null;
        closeOtherPopupsSoon(null);
        return;
      }

      const hoverTargets = collectMessageHoverTargets(main, target, msgContainer);
      releaseHover(target);
      hovered = hoverTargets;
      scheduleFindAndClick(
        hoverTargets,
        (lastTry) =>
          findMessageReactButtonForTarget(main, target, event.clientY, msgContainer) ??
          (lastTry && msgContainer ? findAddReactionButton(msgContainer) : null),
        dismissedNow || prior.hadPriorPopover ? REOPEN_DELAY_MS : 0,
        msgContainer,
        cursorAt('above'),
      );
    }
  };

  // Tag compact fallback reaction dialogs/toolbars (outside [role="main"]) for enter animation
  const onPopoverTagMutations = (mutations: MutationRecord[]): void => {
    if (!isFeatureOn()) return;
    for (const mut of mutations) {
      for (const node of Array.from(mut.addedNodes)) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.getAttribute('data-mui-popover-ghost') === 'true') continue;
        if (node.closest('[data-mui-popover-ghost="true"]')) continue;

        const candidates = [
          node,
          ...Array.from(node.querySelectorAll<HTMLElement>('[role="dialog"], [role="toolbar"]')),
        ];
        for (const el of candidates) {
          const role = el.getAttribute('role');
          if ((role === 'dialog' || role === 'toolbar') && isReactionPopoverDialog(el)) {
            if (el.parentElement?.closest('[data-mui-emote-popover="true"]')) continue;
            if (el.getAttribute('data-mui-emote-popover') !== 'true') {
              el.setAttribute('data-mui-emote-popover', 'true');
            }
          }
        }
      }
    }
  };

  return {
    start() {
      if (started) return;
      started = true;
      doc.addEventListener('contextmenu', onContextMenuCapture, true);
      window.addEventListener('keydown', onDismissKeyDown, true);
      doc.addEventListener('pointerdown', onDocumentPointerDownCapture, true);
      doc.addEventListener('click', onDocumentClickCapture, true);
      if (doc.body && typeof MutationObserver !== 'undefined') {
        popoverTagObserver = new MutationObserver(onPopoverTagMutations);
        popoverTagObserver.observe(doc.body, { childList: true, subtree: true });
      }
    },

    destroy() {
      if (started) {
        doc.removeEventListener('contextmenu', onContextMenuCapture, true);
        window.removeEventListener('keydown', onDismissKeyDown, true);
        doc.removeEventListener('pointerdown', onDocumentPointerDownCapture, true);
        doc.removeEventListener('click', onDocumentClickCapture, true);
        started = false;
      }
      popoverTagObserver?.disconnect();
      popoverTagObserver = null;
      lastOpenedTriggerBtn = null;
      lastOpenedTargetContainer = null;
      pendingSameTriggerCloseBtn = null;
      rightDownSnapshot = null;
      clearAllTimers();
      for (const release of Array.from(placedPopups)) release();
      clearGhosts();
      clearRevealedAnchors();
      hovered = [];
    },
  };
}
