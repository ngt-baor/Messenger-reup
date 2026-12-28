// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { isMessagesRoute, isMessengerMediaRoute } from '../core/routeGuard';
import {
  isMessengerCovered,
  findActiveMainContainer,
  findInfoButton,
  findRightSidebarContainer,
  isInfoButtonElement,
  isInfoButtonOpen,
  isRightSidebarOpen,
} from '../messenger/domDetector';
import { isSidebarSlideEnabled, type PolishSettings } from '../../shared/settings';

export interface SidebarController {
  start: () => void;
  sync: () => { infoButtonFound: boolean; rightSidebarOpen: boolean };
  onRouteChange: () => void;
  destroy: () => void;
}

export interface SidebarStateOptions {
  getPreferredOpen?: () => boolean | null;
  onPreferredOpenChange?: (open: boolean) => void;
}

const SIDEBAR_ENTER_MS = 540;
const SIDEBAR_CLOSE_MS = 420;
/** After a close: time for the page to take the panel away before its share is let go. */
const MAIN_SETTLE_MS = 600;
const USER_OPEN_ANIM_WINDOW_MS = 1800;
const USER_CLICK_OPENS_WINDOW_MS = 1800;
const ENFORCE_SETTLE_MS = 220;
const ENFORCE_CLOSE_MS = 60;
const MAX_ENFORCE_ATTEMPTS = 2;
const FALLBACK_SIDEBAR_WIDTH = 360;
const FALLBACK_SIDEBAR_TOP = 56;

const NON_SURFACE_TAGS = new Set([
  'BUTTON',
  'A',
  'IMG',
  'SVG',
  'PATH',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'LABEL',
  'VIDEO',
  'CANVAS',
  'IFRAME',
]);

const NON_SURFACE_ROLES = new Set([
  'button',
  'link',
  'switch',
  'checkbox',
  'radio',
  'dialog',
  'menu',
  'menuitem',
  'tooltip',
  'img',
]);

function isOpaqueNeutralBg(bg: string): boolean {
  if (!bg || bg === 'transparent') return false;
  const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!match) return false;
  const alpha = match[4] !== undefined ? Number.parseFloat(match[4]) : 1;
  if (!Number.isFinite(alpha) || alpha < 0.5) return false;
  const r = Number.parseInt(match[1], 10);
  const g = Number.parseInt(match[2], 10);
  const b = Number.parseInt(match[3], 10);
  return Math.max(r, g, b) - Math.min(r, g, b) <= 24;
}

function isInteractiveOrOverlay(el: HTMLElement): boolean {
  if (NON_SURFACE_TAGS.has(el.tagName)) return true;
  const role = el.getAttribute('role');
  if (role && NON_SURFACE_ROLES.has(role)) return true;
  if (el.hasAttribute('data-mui-rs-item')) return true;
  return false;
}

function getNormalizedPath(): string {
  return (window.location.pathname || '').replace(/\/+$/, '');
}

export function createSidebarController(
  doc: Document,
  getSettings: () => PolishSettings,
  stateOptions?: SidebarStateOptions,
): SidebarController {
  let started = false;
  let boundInfoBtn: HTMLElement | null = null;
  let trackedSidebar: HTMLElement | null = null;
  let trackedCard: HTMLElement | null = null;
  let bypassNextClick = false;
  let closingInFlight = false;
  let pendingUserOpenAnim = false;
  let localPreferredOpen: boolean | null = null;
  let lastKnownPath = getNormalizedPath();
  let enforceAttempts = 0;
  // The saved preference only follows the "i" button. When another control (e.g. search in chat) opens
  // the sidebar, these let it stay open for the current thread instead of being closed as an auto-open.
  let lastControlClickAt: number | null = null;
  let userOpenedInThread = false;

  let enterSettleTimer: ReturnType<typeof setTimeout> | null = null;
  let exitDispatchTimer: ReturnType<typeof setTimeout> | null = null;
  let userOpenAnimTimer: ReturnType<typeof setTimeout> | null = null;
  let enforceTimer: ReturnType<typeof setTimeout> | null = null;
  let metricsRaf: number | null = null;
  let fastMountObserver: MutationObserver | null = null;
  let resizeObserver: ResizeObserver | null = null;
  const taggedItems = new Set<HTMLElement>();
  const taggedSurfaces = new Set<HTMLElement>();
  // messenger.com makes room for the panel by dividing the row between the chat list and the chat
  // anew, in one step. The chat's share is remembered without the panel, and eased while "i" moves it
  let closedMainShare: { grow: string; basis: string } | null = null;
  let easedMain: HTMLElement | null = null;
  let mainEaseTimer: ReturnType<typeof setTimeout> | null = null;

  const rememberClosedShare = (): void => {
    const main = findActiveMainContainer(doc);
    // Not while it is still moving: that would remember a point on the way
    if (!main || easedMain || (main.getAnimations?.().length ?? 0) > 0) return;
    // A panel that is still loading has its room before it can be seen
    if (isInfoButtonOpen(findInfoButton(doc)) === true) return;
    const style = doc.defaultView?.getComputedStyle(main);
    if (style) closedMainShare = { grow: style.flexGrow, basis: style.flexBasis };
  };

  const stopEasingMain = (): void => {
    if (mainEaseTimer !== null) {
      clearTimeout(mainEaseTimer);
      mainEaseTimer = null;
    }
    easedMain?.removeAttribute('data-mui-main-flex');
    easedMain?.style.removeProperty('--mui-main-grow');
    easedMain?.style.removeProperty('--mui-main-basis');
    easedMain = null;
  };

  const easeMain = (closing: boolean): void => {
    stopEasingMain();
    const main = findActiveMainContainer(doc);
    if (!main) return;
    if (!closing) rememberClosedShare();
    easedMain = main;
    // The panel leaves the page only after sliding out, so the chat is given its share back now
    if (closing && closedMainShare) {
      main.style.setProperty('--mui-main-grow', closedMainShare.grow);
      main.style.setProperty('--mui-main-basis', closedMainShare.basis);
      main.setAttribute('data-mui-main-flex', 'closed');
    } else {
      main.setAttribute('data-mui-main-flex', 'moving');
    }
    mainEaseTimer = setTimeout(
      stopEasingMain,
      closing ? SIDEBAR_CLOSE_MS + MAIN_SETTLE_MS : USER_OPEN_ANIM_WINDOW_MS,
    );
  };

  const getPreferredOpen = (): boolean | null => {
    const external = stateOptions?.getPreferredOpen?.();
    if (typeof external === 'boolean') return external;
    return localPreferredOpen;
  };

  const setPreferredOpen = (next: boolean, persist = true): void => {
    localPreferredOpen = next;
    if (persist) {
      stateOptions?.onPreferredOpenChange?.(next);
    }
  };

  const forgetUserOpen = (): void => {
    lastControlClickAt = null;
    userOpenedInThread = false;
  };

  const noteControlClick = (target: EventTarget | null): void => {
    if (!(target instanceof Element)) return;
    if (!target.closest('button, a, [role="button"], [role="link"], [role="menuitem"]')) return;
    if (target.closest('[role="navigation"]')) return;
    // A sidebar that is already there was not opened by this click
    if (findRightSidebarContainer(doc)) return;
    lastControlClickAt = Date.now();
  };

  /** Call only while a sidebar is mounted. */
  const isUserOpened = (): boolean => {
    if (
      lastControlClickAt !== null &&
      Date.now() - lastControlClickAt <= USER_CLICK_OPENS_WINDOW_MS
    ) {
      userOpenedInThread = true;
    }
    return userOpenedInThread;
  };

  const clearPendingUserOpenAnim = (): void => {
    pendingUserOpenAnim = false;
    if (userOpenAnimTimer !== null) {
      clearTimeout(userOpenAnimTimer);
      userOpenAnimTimer = null;
    }
  };

  const armPendingUserOpenAnim = (): void => {
    clearPendingUserOpenAnim();
    pendingUserOpenAnim = true;
    userOpenAnimTimer = setTimeout(() => {
      userOpenAnimTimer = null;
      pendingUserOpenAnim = false;
    }, USER_OPEN_ANIM_WINDOW_MS);
  };

  const cancelEnforce = (): void => {
    if (enforceTimer !== null) {
      clearTimeout(enforceTimer);
      enforceTimer = null;
    }
  };

  const clearTaggedItems = (): void => {
    for (const el of taggedItems) {
      el.removeAttribute('data-mui-rs-item');
    }
    taggedItems.clear();
  };

  const clearTaggedSurfaces = (): void => {
    for (const el of taggedSurfaces) {
      el.removeAttribute('data-mui-rs-surface');
    }
    taggedSurfaces.clear();
    if (trackedCard) {
      trackedCard.removeAttribute('data-mui-rs-card');
      trackedCard = null;
    }
  };

  const syncRightSidebarItems = (sidebar: HTMLElement): void => {
    const candidates = Array.from(
      sidebar.querySelectorAll<HTMLElement>('button, [role="button"], a[href]'),
    );
    const nextItems = new Set<HTMLElement>();

    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      const isSmallCircle =
        (rect.width > 0 && rect.width <= 68 && rect.height <= 68) ||
        (rect.width === 0 && (el.textContent?.trim().length ?? 0) <= 3);

      const kind = isSmallCircle ? 'circle' : 'row';

      // Skip nested non-circle links/buttons inside an already-tagged row
      if (kind === 'row') {
        const parentTaggedRow = el.parentElement?.closest<HTMLElement>('[data-mui-rs-item="row"]');
        if (parentTaggedRow && nextItems.has(parentTaggedRow)) continue;
      }

      nextItems.add(el);
      if (el.getAttribute('data-mui-rs-item') !== kind) {
        el.setAttribute('data-mui-rs-item', kind);
      }
    }

    for (const old of taggedItems) {
      if (!nextItems.has(old)) {
        old.removeAttribute('data-mui-rs-item');
      }
    }
    taggedItems.clear();
    nextItems.forEach((el) => taggedItems.add(el));
  };

  const stopFastMountObserver = (): void => {
    fastMountObserver?.disconnect();
    fastMountObserver = null;
  };

  const measureSidebarWidth = (sidebar: HTMLElement): number => {
    // Measure natural unconstrained width (before pre-enter/closing constraints!)
    const rect = sidebar.getBoundingClientRect();
    const scrollW = sidebar.scrollWidth;
    const computed = window.getComputedStyle(sidebar);
    const computedW = Number.parseFloat(computed.width);
    const computedMinW = Number.parseFloat(computed.minWidth);
    const computedBasis = Number.parseFloat(computed.flexBasis);

    const candidates = [rect.width, scrollW, computedW, computedMinW, computedBasis].filter(
      (n) => Number.isFinite(n) && n >= 220 && n <= 600,
    );
    if (candidates.length > 0) {
      return Math.round(Math.max(...candidates));
    }

    const existing = Number.parseInt(
      sidebar.style.getPropertyValue('--mui-rs-col-width') ||
        sidebar.style.getPropertyValue('--mui-rs-width'),
      10,
    );
    if (!Number.isNaN(existing) && existing >= 220) return existing;
    return FALLBACK_SIDEBAR_WIDTH;
  };

  const measureSidebarTop = (sidebar: HTMLElement): number => {
    const rect = sidebar.getBoundingClientRect();
    if (rect.top >= 0 && rect.top < 200) {
      return Math.round(rect.top);
    }
    const topBarMode = doc.documentElement?.getAttribute('data-mui-topbar');
    if (topBarMode === 'hidden' || topBarMode === 'auto-hide') {
      return 0;
    }
    const banner = doc.querySelector<HTMLElement>('[role="banner"]');
    const bannerRect = banner?.getBoundingClientRect();
    if (bannerRect && bannerRect.bottom > 0 && bannerRect.bottom < 200) {
      return Math.round(bannerRect.bottom);
    }
    return FALLBACK_SIDEBAR_TOP;
  };

  const findVisualCardElement = (sidebar: HTMLElement): HTMLElement => {
    const outerRect = sidebar.getBoundingClientRect();
    const hasMeasuredBox = outerRect.width >= 120 && outerRect.height >= 120;

    if (!hasMeasuredBox) {
      // Fallback for JSDOM / unmeasured layouts: walk single-child chain up to depth 8
      let curr: HTMLElement = sidebar;
      for (let depth = 0; depth < 8; depth++) {
        const style = window.getComputedStyle(curr);
        const radius = Number.parseFloat(style.borderRadius || '0');
        if (
          (Number.isFinite(radius) && radius >= 4) ||
          curr.getAttribute('data-mui-rs-card') === 'true'
        ) {
          return curr;
        }
        const children = Array.from(curr.children).filter(
          (c): c is HTMLElement => c instanceof HTMLElement && !isInteractiveOrOverlay(c),
        );
        if (children.length !== 1) break;
        curr = children[0];
      }
      return sidebar;
    }

    // Bounded BFS to locate the real visual card even in deeply nested Community / Broadcast Channels
    // where Facebook wraps the rounded card inside 5-10 container divs with inset padding.
    let bestRounded: HTMLElement | null = null;
    let bestOpaque: HTMLElement | null = null;
    const queue: Array<{ el: HTMLElement; depth: number }> = [{ el: sidebar, depth: 0 }];
    let visited = 0;

    while (queue.length > 0 && visited < 120) {
      const item = queue.shift()!;
      visited += 1;
      const { el, depth } = item;

      const rect = el.getBoundingClientRect();
      const isMajorBox =
        el === sidebar ||
        (rect.width >= outerRect.width * 0.72 && rect.height >= outerRect.height * 0.72);
      if (!isMajorBox) continue;

      const style = window.getComputedStyle(el);
      const radius = Number.parseFloat(style.borderRadius || '0');
      const hasRadius = Number.isFinite(radius) && radius >= 4;
      const hasOpaque = isOpaqueNeutralBg(style.backgroundColor);
      const wasCard = el.getAttribute('data-mui-rs-card') === 'true';

      if (hasRadius) {
        bestRounded = el;
      } else if (hasOpaque || wasCard) {
        bestOpaque = el;
      }

      if (depth >= 10) continue;

      for (const child of Array.from(el.children)) {
        if (!(child instanceof HTMLElement)) continue;
        if (isInteractiveOrOverlay(child)) continue;
        queue.push({ el: child, depth: depth + 1 });
      }
    }

    return bestRounded ?? bestOpaque ?? sidebar;
  };

  const syncSidebarSurfaces = (sidebar: HTMLElement, visualCard: HTMLElement): void => {
    if (trackedCard && trackedCard !== visualCard) {
      trackedCard.removeAttribute('data-mui-rs-card');
    }
    trackedCard = visualCard;
    if (visualCard.getAttribute('data-mui-rs-card') !== 'true') {
      visualCard.setAttribute('data-mui-rs-card', 'true');
    }

    const nextSurfaces = new Set<HTMLElement>();

    // 1. Every structural wrapper between visualCard and sidebar becomes transparent
    let ancestor = visualCard.parentElement;
    while (ancestor && ancestor !== sidebar && sidebar.contains(ancestor)) {
      if (!isInteractiveOrOverlay(ancestor)) {
        nextSurfaces.add(ancestor);
      }
      ancestor = ancestor.parentElement;
    }

    // 2. Wide opaque neutral structural descendants inside sidebar (handles deep channel wrappers)
    const cardRect = visualCard.getBoundingClientRect();
    const hasMeasuredCard = cardRect.width >= 120;
    const queue: Array<{ el: HTMLElement; depth: number }> = [{ el: sidebar, depth: 0 }];
    let visited = 0;

    while (queue.length > 0 && visited < 260) {
      const { el, depth } = queue.shift()!;
      visited += 1;

      if (el !== sidebar && el !== visualCard) {
        const wasTagged = el.getAttribute('data-mui-rs-surface') === 'true';
        const style = window.getComputedStyle(el);
        const isOpaque = isOpaqueNeutralBg(style.backgroundColor);

        if (wasTagged || isOpaque) {
          if (!hasMeasuredCard) {
            nextSurfaces.add(el);
          } else {
            const rect = el.getBoundingClientRect();
            if (rect.width >= cardRect.width * 0.55 && rect.height >= 24) {
              nextSurfaces.add(el);
            }
          }
        }
      }

      if (depth >= 14) continue;
      for (const child of Array.from(el.children)) {
        if (!(child instanceof HTMLElement)) continue;
        if (isInteractiveOrOverlay(child)) continue;
        queue.push({ el: child, depth: depth + 1 });
      }
    }

    for (const el of nextSurfaces) {
      if (el.getAttribute('data-mui-rs-surface') !== 'true') {
        el.setAttribute('data-mui-rs-surface', 'true');
      }
    }
    for (const old of taggedSurfaces) {
      if (!nextSurfaces.has(old)) {
        old.removeAttribute('data-mui-rs-surface');
      }
    }
    taggedSurfaces.clear();
    nextSurfaces.forEach((el) => taggedSurfaces.add(el));
  };

  const syncSidebarMetrics = (sidebar: HTMLElement): void => {
    const state = sidebar.getAttribute('data-mui-sidebar-state');
    const isAnimating =
      state === 'pre-enter' || state === 'entering' || state === 'pre-close' || state === 'closing';

    if (isAnimating) return;

    const visualCard = findVisualCardElement(sidebar);
    syncSidebarSurfaces(sidebar, visualCard);

    const cardRect = visualCard.getBoundingClientRect();
    const sidebarRect = sidebar.getBoundingClientRect();
    const hasCardBox = cardRect.width >= 200 && cardRect.height >= 200;
    const hasSidebarBox = sidebarRect.width >= 200 && sidebarRect.height >= 200;
    const activeRect = hasCardBox ? cardRect : sidebarRect;
    const hasValidBox = activeRect.width >= 200 && activeRect.height >= 200;

    const toPx = (v: number): number => Number(v.toFixed(2));
    const colWidthPx = measureSidebarWidth(sidebar);
    const widthPx =
      activeRect.width >= 200 && activeRect.width <= 600 ? toPx(activeRect.width) : colWidthPx;
    const topPx =
      hasValidBox && activeRect.top >= 0 && activeRect.top < 200
        ? toPx(activeRect.top)
        : measureSidebarTop(sidebar);

    // Use layout viewport (clientWidth/clientHeight), NEVER window.innerWidth (which includes
    // browser scrollbars and shifts `right` leftward by ~16px!).
    const viewportW = doc.documentElement?.clientWidth || window.innerWidth;
    const viewportH = doc.documentElement?.clientHeight || window.innerHeight;
    const rightPx = hasValidBox ? Math.max(0, toPx(viewportW - activeRect.right)) : 0;
    const bottomPx = hasValidBox ? Math.max(0, toPx(viewportH - activeRect.bottom)) : 0;
    const computedRadius = window.getComputedStyle(visualCard).borderRadius;

    const insetTop =
      hasCardBox && hasSidebarBox ? Math.max(0, Math.round(cardRect.top - sidebarRect.top)) : 0;
    const insetRight =
      hasCardBox && hasSidebarBox ? Math.max(0, Math.round(sidebarRect.right - cardRect.right)) : 0;
    const insetBottom =
      hasCardBox && hasSidebarBox
        ? Math.max(0, Math.round(sidebarRect.bottom - cardRect.bottom))
        : 0;
    const insetLeft =
      hasCardBox && hasSidebarBox ? Math.max(0, Math.round(cardRect.left - sidebarRect.left)) : 0;

    sidebar.style.setProperty('--mui-rs-col-width', `${colWidthPx}px`);
    sidebar.style.setProperty('--mui-rs-width', `${widthPx}px`);
    sidebar.style.setProperty('--mui-rs-top', `${topPx}px`);
    sidebar.style.setProperty('--mui-rs-right', `${rightPx}px`);
    sidebar.style.setProperty('--mui-rs-bottom', `${bottomPx}px`);
    sidebar.style.setProperty('--mui-rs-inset-top', `${insetTop}px`);
    sidebar.style.setProperty('--mui-rs-inset-right', `${insetRight}px`);
    sidebar.style.setProperty('--mui-rs-inset-bottom', `${insetBottom}px`);
    sidebar.style.setProperty('--mui-rs-inset-left', `${insetLeft}px`);
    if (computedRadius && computedRadius !== '0px') {
      sidebar.style.setProperty('--mui-rs-radius', computedRadius);
    } else {
      sidebar.style.setProperty('--mui-rs-radius', '12px');
    }
  };

  const stopResizeObserver = (): void => {
    resizeObserver?.disconnect();
    resizeObserver = null;
  };

  const observeSidebarBox = (sidebar: HTMLElement): void => {
    stopResizeObserver();
    if (typeof ResizeObserver === 'undefined') return;
    resizeObserver = new ResizeObserver(() => {
      if (trackedSidebar === sidebar && sidebar.isConnected) {
        syncSidebarMetrics(sidebar);
      }
    });
    resizeObserver.observe(sidebar);
    const visualCard = findVisualCardElement(sidebar);
    if (visualCard !== sidebar) {
      resizeObserver.observe(visualCard);
    }
    const main = findActiveMainContainer(doc);
    if (main && main !== sidebar) {
      resizeObserver.observe(main);
    }
  };

  const clearSidebarMetrics = (sidebar: HTMLElement): void => {
    sidebar.removeAttribute('data-mui-right-sidebar');
    sidebar.removeAttribute('data-mui-sidebar-state');
    sidebar.removeAttribute('data-mui-rs-suppress');
    sidebar.style.removeProperty('--mui-rs-col-width');
    sidebar.style.removeProperty('--mui-rs-width');
    sidebar.style.removeProperty('--mui-rs-top');
    sidebar.style.removeProperty('--mui-rs-right');
    sidebar.style.removeProperty('--mui-rs-bottom');
    sidebar.style.removeProperty('--mui-rs-inset-top');
    sidebar.style.removeProperty('--mui-rs-inset-right');
    sidebar.style.removeProperty('--mui-rs-inset-bottom');
    sidebar.style.removeProperty('--mui-rs-inset-left');
    sidebar.style.removeProperty('--mui-rs-radius');
  };

  const onWindowResize = (): void => {
    if (trackedSidebar && trackedSidebar.isConnected) {
      syncSidebarMetrics(trackedSidebar);
    }
  };

  const attachSidebarElement = (sidebar: HTMLElement, animateEnter: boolean): void => {
    const changed = trackedSidebar !== sidebar;
    if (trackedSidebar && changed) {
      clearSidebarMetrics(trackedSidebar);
      clearTaggedSurfaces();
    }

    trackedSidebar = sidebar;
    sidebar.removeAttribute('data-mui-rs-suppress');
    // Set data-mui-right-sidebar BEFORE measuring so margin-left: 12px is already applied in layout!
    sidebar.setAttribute('data-mui-right-sidebar', 'true');
    syncSidebarMetrics(sidebar);
    if (changed) {
      observeSidebarBox(sidebar);
      if (typeof requestAnimationFrame === 'function') {
        if (metricsRaf !== null) cancelAnimationFrame(metricsRaf);
        metricsRaf = requestAnimationFrame(() => {
          metricsRaf = null;
          if (trackedSidebar === sidebar && sidebar.isConnected) {
            syncSidebarMetrics(sidebar);
          }
        });
      }
    }

    if (animateEnter && isSidebarSlideEnabled(getSettings())) {
      // 1. Set collapsed start state with transition: none
      sidebar.setAttribute('data-mui-sidebar-state', 'pre-enter');
      // 2. Force synchronous reflow so the browser commits the 0px start frame
      void sidebar.offsetWidth;
      // 3. Transition smoothly from 0px -> exact natural widthPx (zero end pop!)
      sidebar.setAttribute('data-mui-sidebar-state', 'entering');

      if (enterSettleTimer !== null) clearTimeout(enterSettleTimer);
      enterSettleTimer = setTimeout(() => {
        enterSettleTimer = null;
        if (
          trackedSidebar === sidebar &&
          sidebar.getAttribute('data-mui-sidebar-state') === 'entering'
        ) {
          sidebar.setAttribute('data-mui-sidebar-state', 'open');
          syncSidebarMetrics(sidebar);
        }
      }, SIDEBAR_ENTER_MS);
    } else if (!sidebar.getAttribute('data-mui-sidebar-state')) {
      sidebar.setAttribute('data-mui-sidebar-state', 'open');
    }
  };

  const startFastMountObserver = (): void => {
    stopFastMountObserver();
    if (!doc.body) return;
    fastMountObserver = new MutationObserver(() => {
      const found = findRightSidebarContainer(doc);
      if (found) {
        stopFastMountObserver();
        const shouldAnimate = pendingUserOpenAnim;
        clearPendingUserOpenAnim();
        attachSidebarElement(found, shouldAnimate);
        syncRightSidebarItems(found);
      }
    });
    fastMountObserver.observe(doc.body, { childList: true, subtree: true });
  };

  const triggerNativeInfoToggle = (btn: HTMLElement): void => {
    bypassNextClick = true;
    try {
      btn.click();
    } finally {
      bypassNextClick = false;
    }
  };

  const runEnforceDesiredState = (): void => {
    enforceTimer = null;
    if (!started || closingInFlight || pendingUserOpenAnim) return;
    if (isMessengerCovered(doc)) return;

    const btn = findInfoButton(doc);
    if (!btn || !btn.isConnected || btn.getAttribute('aria-disabled') === 'true') return;

    const desired = getPreferredOpen();
    const currentlyOpen = isRightSidebarOpen(doc);

    if (desired === null) {
      // Capture initial baseline state without modifying the UI
      setPreferredOpen(currentlyOpen, false);
      return;
    }

    if (currentlyOpen && !desired && isUserOpened()) return;

    if (currentlyOpen === desired) {
      if (desired && trackedSidebar) {
        trackedSidebar.removeAttribute('data-mui-rs-suppress');
      }
      return;
    }

    if (enforceAttempts >= MAX_ENFORCE_ATTEMPTS) {
      // Safety valve: never keep a sidebar permanently invisible if FB refused to toggle it
      const existing = findRightSidebarContainer(doc);
      existing?.removeAttribute('data-mui-rs-suppress');
      return;
    }

    enforceAttempts += 1;
    // Programmatic toggle to keep user's open/closed state across threads WITHOUT animating
    clearPendingUserOpenAnim();
    triggerNativeInfoToggle(btn);
  };

  const scheduleEnforce = (delayMs: number): void => {
    if (enforceTimer !== null) return;
    enforceTimer = setTimeout(runEnforceDesiredState, delayMs);
  };

  const handleThreadSwitch = (): void => {
    const currentPath = getNormalizedPath();
    if (isMessengerMediaRoute(currentPath)) return;
    // A post or photo dialog over Messenger changes the address without changing the conversation
    if (!isMessagesRoute(currentPath)) return;
    if (currentPath === lastKnownPath) return;
    lastKnownPath = currentPath;
    enforceAttempts = 0;
    forgetUserOpen();
    clearPendingUserOpenAnim();
    stopFastMountObserver();
    stopEasingMain();
    // enterSettleTimer keeps running: Facebook may reuse the same sidebar for the new thread, and only
    // that timer moves it from "entering" to "open". It is a no-op if the sidebar was replaced.
    if (exitDispatchTimer !== null) {
      clearTimeout(exitDispatchTimer);
      exitDispatchTimer = null;
    }
    closingInFlight = false;
    cancelEnforce();
    scheduleEnforce(ENFORCE_SETTLE_MS);
  };

  const findClickedInfoButton = (target: EventTarget | null): HTMLElement | null => {
    if (!(target instanceof Element)) return null;
    // Never treat any click inside the right sidebar (such as the "ThÃ´ng tin vá» Ä‘oáº¡n chat" / "Chat info"
    // accordion row) as the chat header "(i)" info toggle button!
    if (
      target.closest('[data-mui-right-sidebar="true"]') ||
      (trackedSidebar && trackedSidebar.contains(target))
    ) {
      return null;
    }
    const currentSidebar = findRightSidebarContainer(doc);
    if (currentSidebar && currentSidebar.contains(target)) {
      return null;
    }

    let curr: Element | null = target;
    while (curr && curr !== doc.body && curr !== doc.documentElement) {
      if (
        curr.getAttribute('data-mui-info-btn') === 'true' ||
        ((curr.tagName === 'BUTTON' || curr.getAttribute('role') === 'button') &&
          isInfoButtonElement(curr))
      ) {
        return curr as HTMLElement;
      }
      curr = curr.parentElement;
    }
    return null;
  };

  // Document-level capture delegation ensures clicks are ALWAYS caught even if Facebook React
  // swaps the "i" button DOM node between open and closed states!
  const onDocumentClickCapture = (event: MouseEvent): void => {
    const clickedInfoBtn = findClickedInfoButton(event.target);
    if (!clickedInfoBtn) {
      noteControlClick(event.target);
      return;
    }

    if (bypassNextClick) {
      bypassNextClick = false;
      return;
    }

    const settings = getSettings();
    if (!settings.enabled) return;

    if (closingInFlight) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    const sidebar = findRightSidebarContainer(doc);
    const currentlyOpen =
      Boolean(sidebar && isRightSidebarOpen(doc)) || isInfoButtonOpen(clickedInfoBtn) === true;

    // Record user's explicit open/closed intent (works even when sidebarAnimation is disabled)
    lastKnownPath = getNormalizedPath();
    enforceAttempts = 0;
    forgetUserOpen();
    cancelEnforce();
    setPreferredOpen(!currentlyOpen, true);

    if (!isSidebarSlideEnabled(settings)) {
      sidebar?.removeAttribute('data-mui-rs-suppress');
      return;
    }

    if (sidebar && currentlyOpen) {
      event.preventDefault();
      event.stopImmediatePropagation();

      closingInFlight = true;
      easeMain(true);
      const colWidthPx = measureSidebarWidth(sidebar);
      sidebar.style.setProperty('--mui-rs-col-width', `${colWidthPx}px`);
      sidebar.setAttribute('data-mui-right-sidebar', 'true');
      sidebar.removeAttribute('data-mui-rs-suppress');
      // 1. Pin current natural width with transition: none
      sidebar.setAttribute('data-mui-sidebar-state', 'pre-close');
      // 2. Force reflow so transition starts cleanly from full colWidthPx
      void sidebar.offsetWidth;
      // 3. Glide smoothly down to 0px
      sidebar.setAttribute('data-mui-sidebar-state', 'closing');

      if (exitDispatchTimer !== null) clearTimeout(exitDispatchTimer);
      exitDispatchTimer = setTimeout(() => {
        exitDispatchTimer = null;
        closingInFlight = false;
        const btn = clickedInfoBtn.isConnected ? clickedInfoBtn : findInfoButton(doc);
        if (btn && isRightSidebarOpen(doc)) {
          triggerNativeInfoToggle(btn);
        }
      }, SIDEBAR_CLOSE_MS);
      return;
    }

    // Explicit user open: arm enter animation & observe DOM so it triggers on first mounted frame
    easeMain(false);
    armPendingUserOpenAnim();
    startFastMountObserver();
  };

  const sync = (): { infoButtonFound: boolean; rightSidebarOpen: boolean } => {
    const currentPath = getNormalizedPath();
    if (
      !isMessengerMediaRoute(currentPath) &&
      isMessagesRoute(currentPath) &&
      currentPath !== lastKnownPath
    ) {
      handleThreadSwitch();
    }

    const btn = findInfoButton(doc);
    if (boundInfoBtn && boundInfoBtn !== btn) {
      boundInfoBtn.removeAttribute('data-mui-info-btn');
    }
    boundInfoBtn = btn;
    if (btn && btn.getAttribute('data-mui-info-btn') !== 'true') {
      btn.setAttribute('data-mui-info-btn', 'true');
    }

    const desired = getPreferredOpen();
    const sidebar = findRightSidebarContainer(doc);

    if (!sidebar) {
      clearTaggedItems();
      clearTaggedSurfaces();
      stopResizeObserver();
      if (trackedSidebar) {
        clearSidebarMetrics(trackedSidebar);
        trackedSidebar = null;
      }

      rememberClosedShare();

      if (desired === null && btn) {
        scheduleEnforce(ENFORCE_SETTLE_MS);
      } else if (
        desired === true &&
        btn &&
        !closingInFlight &&
        !pendingUserOpenAnim &&
        enforceAttempts < MAX_ENFORCE_ATTEMPTS
      ) {
        scheduleEnforce(ENFORCE_SETTLE_MS);
      }

      return { infoButtonFound: Boolean(btn), rightSidebarOpen: false };
    }

    // If user wants the right sidebar CLOSED, suppress any FB-auto-opened sidebar immediately
    // (zero flash!) and close it cleanly via native toggle.
    if (
      desired === false &&
      !isUserOpened() &&
      !closingInFlight &&
      !pendingUserOpenAnim &&
      btn &&
      enforceAttempts < MAX_ENFORCE_ATTEMPTS
    ) {
      sidebar.setAttribute('data-mui-right-sidebar', 'true');
      sidebar.setAttribute('data-mui-rs-suppress', 'true');
      scheduleEnforce(ENFORCE_CLOSE_MS);
      return { infoButtonFound: Boolean(btn), rightSidebarOpen: false };
    }

    if (desired === null && btn) {
      scheduleEnforce(ENFORCE_SETTLE_MS);
    }

    // ONLY play enter animation when explicitly triggered by clicking "i", NEVER on thread switch!
    const isNewSidebar = sidebar !== trackedSidebar;
    const shouldAnimateEnter = isNewSidebar && pendingUserOpenAnim;
    if (shouldAnimateEnter) {
      clearPendingUserOpenAnim();
    }

    attachSidebarElement(sidebar, shouldAnimateEnter);
    syncRightSidebarItems(sidebar);
    return { infoButtonFound: Boolean(btn), rightSidebarOpen: true };
  };

  return {
    start() {
      if (!started) {
        started = true;
        lastKnownPath = getNormalizedPath();
        doc.addEventListener('click', onDocumentClickCapture, true);
        window.addEventListener('resize', onWindowResize, { passive: true });
      }
      sync();
    },

    sync,

    onRouteChange() {
      handleThreadSwitch();
    },

    destroy() {
      if (started) {
        doc.removeEventListener('click', onDocumentClickCapture, true);
        window.removeEventListener('resize', onWindowResize);
        started = false;
      }
      clearPendingUserOpenAnim();
      forgetUserOpen();
      cancelEnforce();
      stopFastMountObserver();
      stopResizeObserver();
      stopEasingMain();
      if (enterSettleTimer !== null) {
        clearTimeout(enterSettleTimer);
        enterSettleTimer = null;
      }
      if (exitDispatchTimer !== null) {
        clearTimeout(exitDispatchTimer);
        exitDispatchTimer = null;
      }
      if (metricsRaf !== null) {
        cancelAnimationFrame(metricsRaf);
        metricsRaf = null;
      }
      closingInFlight = false;
      if (boundInfoBtn) {
        boundInfoBtn.removeAttribute('data-mui-info-btn');
        boundInfoBtn = null;
      }
      if (trackedSidebar) {
        clearSidebarMetrics(trackedSidebar);
        trackedSidebar = null;
      }
      clearTaggedSurfaces();
      clearTaggedItems();
    },
  };
}
