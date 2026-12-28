// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import {
  findActiveMainContainer,
  findActiveNavigation,
  findChatRowCards,
  isElementHiddenInDom,
} from '../messenger/domDetector';
import { createLeftSearchOverlayManager } from './leftSearchOverlay';
import { isInboxSwitcher, isMessengerCom, threadLinkSelector } from '../messenger/site';

export interface LeftSidebarControllerOptions {
  isCollapsed: () => boolean;
  /** When it returns false the rail snaps to its new width instead of running the glide. Default: true. */
  isAnimated?: () => boolean;
  onToggleCollapse: (nextCollapsed: boolean) => void;
}

export interface LeftSidebarController {
  start: () => void;
  sync: () => void;
  destroy: () => void;
}

// Vietnamese and English are verified; the rest are best-effort (see docs/LOCALES.md).
export const CHATS_HEADING_RX =
  /^(đoạn chat|chats?|discussions|conversas|conversaciones|unterhaltungen)$/i;
const SEARCH_LABEL_RX = /(tìm kiếm|search)/i;
const STATUS_NOISE_RX = /^(đang hoạt động|active now|hoạt động .+|active .+)$/i;
const LEFT_TRANSITION_MS = 460;
const FALLBACK_EXPANDED_WIDTH = 360;
/** A title's row is no taller than this; its siblings in a taller box are not beside it. */
const HEADER_MAX_H = 72;
const REQUESTS_PATH = /^(?:\/e2ee)?\/requests(?:\/|$)/;

type LeftAnimPhase = 'idle' | 'pre-collapse' | 'collapsing' | 'pre-expand' | 'expanding';

export function findLeftNavigation(doc: Document): HTMLElement | null {
  const navs = Array.from(doc.querySelectorAll<HTMLElement>('[role="navigation"]')).filter(
    (nav) =>
      !nav.closest('[role="banner"], [role="main"]') &&
      !isElementHiddenInDom(nav) &&
      !isInboxSwitcher(nav),
  );
  for (const nav of navs) {
    // Links in rows: messenger.com's icon column links to chats too, and is not the list
    if (
      nav.querySelector(threadLinkSelector('[role="row"]')) ||
      CHATS_HEADING_RX.test(nav.getAttribute('aria-label') ?? '')
    ) {
      return nav;
    }
  }
  for (const nav of navs) {
    if (findChatsHeading(nav) || findSearchElements(nav)) {
      return nav;
    }
  }
  return findActiveNavigation(doc);
}

function holdsAnotherNavigation(wrapper: HTMLElement, nav: HTMLElement): boolean {
  return Array.from(wrapper.querySelectorAll('[role="navigation"]')).some(
    (other) => other !== nav && !nav.contains(other),
  );
}

function findChatsHeading(nav: HTMLElement): HTMLElement | null {
  const headings = Array.from(nav.querySelectorAll<HTMLElement>('h1, h2, [role="heading"]'));
  for (const h of headings) {
    if (CHATS_HEADING_RX.test(h.textContent?.trim() ?? '')) {
      return h;
    }
  }
  const spans = Array.from(nav.querySelectorAll<HTMLElement>('span, div'));
  for (const el of spans) {
    if (el.children.length === 0 && CHATS_HEADING_RX.test(el.textContent?.trim() ?? '')) {
      return el;
    }
  }
  return null;
}

/** The list's title, which also holds its fold button: "Chats", or that of a side list. */
function findListHeading(nav: HTMLElement): HTMLElement | null {
  return (
    findChatsHeading(nav) ??
    nav.querySelector<HTMLElement>('h1') ??
    nav.querySelector<HTMLElement>('h2')
  );
}

function findSearchElements(nav: HTMLElement): {
  input: HTMLInputElement;
  wrap: HTMLElement;
} | null {
  const inputs = Array.from(
    nav.querySelectorAll<HTMLInputElement>(
      'input[type="search"], input[type="text"], input[role="combobox"]',
    ),
  );
  const input =
    inputs.find((inp) => {
      const lbl = `${inp.getAttribute('aria-label') ?? ''} ${inp.getAttribute('placeholder') ?? ''}`;
      return SEARCH_LABEL_RX.test(lbl);
    }) ?? inputs[0];

  if (!input) return null;

  const label = input.closest<HTMLElement>('label');
  if (label && nav.contains(label)) {
    return { input, wrap: label };
  }

  let wrap: HTMLElement = input.parentElement ?? input;
  while (wrap.parentElement && wrap.parentElement !== nav && !wrap.querySelector('svg')) {
    wrap = wrap.parentElement;
  }
  return { input, wrap };
}

function hasMeaningfulText(el: Element): boolean {
  const leaves = Array.from(el.querySelectorAll('span, div, h1, h2, h3, h4, p, abbr'));
  if (leaves.length === 0) {
    const txt = el.textContent?.trim() ?? '';
    return txt.length > 0 && !STATUS_NOISE_RX.test(txt);
  }
  for (const leaf of leaves) {
    if (leaf.children.length > 0) continue;
    const txt = leaf.textContent?.trim() ?? '';
    if (txt.length > 0 && !STATUS_NOISE_RX.test(txt)) return true;
  }
  return false;
}

function parsePxValue(raw: string | null | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  // Reject percentage/relative units (e.g. "100%" inside FB's 16px SVG <image> must NEVER parse as 100px!)
  if (!/^\d+(?:\.\d+)?(?:px)?$/i.test(trimmed)) return 0;
  const num = Number.parseFloat(trimmed);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function measureVisualSize(el: Element): number {
  const rect = el.getBoundingClientRect();
  if (rect.width > 0) return rect.width;
  const styleW = parsePxValue((el as HTMLElement).style?.width);
  if (styleW > 0) return styleW;
  const attrW = parsePxValue(el.getAttribute('width'));
  if (attrW > 0) return attrW;
  const styleH = parsePxValue((el as HTMLElement).style?.height);
  if (styleH > 0) return styleH;
  const attrH = parsePxValue(el.getAttribute('height'));
  if (attrH > 0) return attrH;
  return 0;
}

function findAvatarBox(anchor: HTMLAnchorElement): HTMLElement | null {
  // Collect BOTH <svg><image> masked avatars AND <img> avatars in document order,
  // measuring ONLY the outer <svg> or <img> (never inner <image width="100%">!).
  const candidates: Array<{ el: Element; size: number }> = [];
  const seenSvgs = new Set<Element>();

  for (const node of Array.from(anchor.querySelectorAll('svg, img'))) {
    if (node.tagName.toLowerCase() === 'svg') {
      if (!node.querySelector('image') || seenSvgs.has(node)) continue;
      seenSvgs.add(node);
      candidates.push({ el: node, size: measureVisualSize(node) });
    } else {
      candidates.push({ el: node, size: measureVisualSize(node) });
    }
  }

  if (candidates.length === 0) return null;

  // Prefer the largest real rendered pixel size (e.g. 56px main avatar vs 16px Seen mini-avatar);
  // ties preserve document order so the leading main avatar always wins.
  let best = candidates[0];
  for (const cand of candidates) {
    if (cand.size > best.size) {
      best = cand;
    }
  }

  const mediaEl = best.el;

  // Walk up from mediaEl to include the green online dot & group dual-avatar wrapper,
  // stopping right before any ancestor that also contains conversation name/snippet text!
  let box: HTMLElement | null = mediaEl instanceof HTMLElement ? mediaEl : mediaEl.parentElement;

  while (box && box.parentElement && box.parentElement !== anchor) {
    const parent = box.parentElement;
    if (hasMeaningfulText(parent)) {
      break;
    }
    box = parent;
  }

  return box;
}

function collectKeepSpine(root: HTMLElement, targets: HTMLElement[]): Set<HTMLElement> {
  const spine = new Set<HTMLElement>([root]);
  for (const target of targets) {
    let curr: HTMLElement | null = target;
    while (curr && curr !== root && root.contains(curr)) {
      spine.add(curr);
      curr = curr.parentElement;
    }
  }
  return spine;
}

function hideEverythingOutsideSpine(
  root: HTMLElement,
  targets: HTMLElement[],
  nextHidden: Set<HTMLElement>,
  verticalPreserveContainer?: HTMLElement | null,
  nextFaded?: Set<HTMLElement>,
): void {
  const targetSet = new Set(targets);
  const spine = collectKeepSpine(root, targets);
  for (const container of spine) {
    if (targetSet.has(container) && container !== root) continue;
    const preserveVertical =
      Boolean(nextFaded) &&
      Boolean(verticalPreserveContainer) &&
      (container === verticalPreserveContainer || container.contains(verticalPreserveContainer!));

    for (const child of Array.from(container.children)) {
      if (child instanceof HTMLElement && !spine.has(child)) {
        if (preserveVertical && nextFaded) {
          nextFaded.add(child);
        } else {
          nextHidden.add(child);
        }
      }
    }
  }
}

export function createLeftSidebarController(
  doc: Document,
  options: LeftSidebarControllerOptions,
): LeftSidebarController {
  let boundHeading: HTMLElement | null = null;
  let boundSearchWrap: HTMLElement | null = null;
  let boundSearchInput: HTMLInputElement | null = null;
  let trackedNav: HTMLElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafId: number | null = null;
  let resizeBound = false;

  const taggedCols = new Set<HTMLElement>();
  const taggedHidden = new Set<HTMLElement>();
  const taggedFaded = new Set<HTMLElement>();
  const taggedHeaderRows = new Set<HTMLElement>();
  const taggedSearchRows = new Set<HTMLElement>();
  const taggedChatFlex = new Set<HTMLElement>();
  const taggedAvatarBoxes = new Set<HTMLElement>();
  const taggedLeads = new Set<HTMLElement>();
  const searchOverlay = createLeftSearchOverlayManager();

  let lastLayoutReady = false;
  let lastBottomGap = 16;
  let lastCardRadius = '12px';
  let searchOverlayRaf: number | null = null;
  let prevAppliedCollapsed: boolean | null = null;
  let animPhase: LeftAnimPhase = 'idle';
  let cachedExpandedWidth = FALLBACK_EXPANDED_WIDTH;
  let cachedExpandedGridOffsetY: number | null = null;
  let cachedGridBasePaddingTop = 0;
  let animTimer: ReturnType<typeof setTimeout> | null = null;

  const isAnimated = (): boolean => options.isAnimated?.() ?? true;

  const clearAnimTimers = (): void => {
    if (animTimer !== null) {
      clearTimeout(animTimer);
      animTimer = null;
    }
  };

  const setAnimPhase = (next: LeftAnimPhase): void => {
    animPhase = next;
    doc.documentElement?.setAttribute('data-mui-left-anim', next);
  };

  const updateCachedExpandedWidth = (): void => {
    if (!trackedNav) return;
    const w = Math.round(trackedNav.getBoundingClientRect().width);
    if (w >= 240 && w <= 520) {
      cachedExpandedWidth = w;
    }
    doc.documentElement?.style.setProperty('--mui-ls-expanded-width', `${cachedExpandedWidth}px`);
  };

  const applyCollapsedAttr = (ready: boolean): void => {
    lastLayoutReady = ready;
    const effectiveCollapsed = ready && options.isCollapsed();

    if (!ready) {
      clearAnimTimers();
      prevAppliedCollapsed = null;
      animPhase = 'idle';
      doc.documentElement?.setAttribute('data-mui-left-collapsed', 'false');
      doc.documentElement?.setAttribute('data-mui-left-anim', 'idle');
      return;
    }

    // First ready sync (cold load): snap immediately to saved state with no animation
    if (prevAppliedCollapsed === null) {
      prevAppliedCollapsed = effectiveCollapsed;
      doc.documentElement?.setAttribute(
        'data-mui-left-collapsed',
        effectiveCollapsed ? 'true' : 'false',
      );
      setAnimPhase('idle');
      if (!effectiveCollapsed) {
        updateCachedExpandedWidth();
      } else {
        doc.documentElement?.style.setProperty(
          '--mui-ls-expanded-width',
          `${cachedExpandedWidth}px`,
        );
      }
      return;
    }

    if (prevAppliedCollapsed === effectiveCollapsed) {
      if (!effectiveCollapsed && animPhase === 'idle') {
        updateCachedExpandedWidth();
      }
      return;
    }

    prevAppliedCollapsed = effectiveCollapsed;
    clearAnimTimers();

    if (!effectiveCollapsed) {
      // EXPANDING:
      // Reset any collapsed Y-compensation before expanding so grid returns cleanly to native flow
      trackedNav?.style.removeProperty('--mui-ls-grid-y-offset');
      doc.documentElement?.style.setProperty('--mui-ls-expanded-width', `${cachedExpandedWidth}px`);
      doc.documentElement?.setAttribute('data-mui-left-collapsed', 'false');
      if (!isAnimated()) {
        // Animations off: land on the expanded layout now and measure it straight away
        setAnimPhase('idle');
        if (trackedNav && trackedNav.isConnected) {
          syncLeftSurfaceMetrics(trackedNav);
          syncExpandedComponentMetrics(trackedNav);
        }
        return;
      }
      // Lay the list out open once, before anything is painted, to learn where this opening ends:
      // it may never have been open on this page, or the window changed since. Guessing made it
      // run past its width and come back
      doc.documentElement?.setAttribute('data-mui-left-anim', 'still');
      if (trackedNav?.isConnected) {
        animPhase = 'idle';
        void trackedNav.offsetWidth;
        syncExpandedComponentMetrics(trackedNav);
      }
      // 1. Pin start frame at 92px with inner content unlocked at full --mui-ls-expanded-width
      //    (clipped cleanly by overflow: hidden so text renders immediately with zero reflow!)
      setAnimPhase('pre-expand');
      if (trackedNav) {
        void trackedNav.offsetWidth;
      }
      // 2. Glide sidebar width & clip-path wallpaper smoothly 92px -> expandedWidth
      setAnimPhase('expanding');

      animTimer = setTimeout(() => {
        animTimer = null;
        // Hand the width back to the page's own layout with transitions off. Left on, flex-basis
        // and max-width each glide back by themselves, and the list swells and shrinks again
        doc.documentElement?.setAttribute('data-mui-left-anim', 'still');
        void trackedNav?.offsetWidth;
        setAnimPhase('idle');
        if (trackedNav && trackedNav.isConnected) {
          syncLeftSurfaceMetrics(trackedNav);
          syncExpandedComponentMetrics(trackedNav);
          // Sized against a list that was still opening; nothing else may change to ask again
          scheduleSearchOverlaySync();
        }
      }, LEFT_TRANSITION_MS);
    } else {
      // COLLAPSING:
      // 0. If Messenger Search is open, exit search cleanly so the search panel & Back button
      //    never get squished inside the 92px collapsed rail!
      if (trackedNav) {
        searchOverlay.exitSearch(doc, trackedNav, boundSearchWrap, boundSearchInput);
      }
      // 1. Capture exact current expanded width & pin 1 frame with transition: none
      updateCachedExpandedWidth();
      if (!isAnimated()) {
        // Animations off: land on the collapsed rail now and measure it straight away
        doc.documentElement?.setAttribute('data-mui-left-collapsed', 'true');
        setAnimPhase('idle');
        if (trackedNav && trackedNav.isConnected) {
          syncLeftSurfaceMetrics(trackedNav);
          syncCollapsedGridYCompensation(trackedNav);
        }
        return;
      }
      doc.documentElement?.setAttribute('data-mui-left-collapsed', 'false');
      setAnimPhase('pre-collapse');
      if (trackedNav) {
        void trackedNav.offsetWidth;
      }
      // 2. Glide sidebar width & clip-path wallpaper smoothly expandedWidth -> 92px
      //    while inner content stays width-locked and text fades out cleanly
      doc.documentElement?.setAttribute('data-mui-left-collapsed', 'true');
      setAnimPhase('collapsing');

      animTimer = setTimeout(() => {
        animTimer = null;
        setAnimPhase('idle');
        if (trackedNav && trackedNav.isConnected) {
          syncLeftSurfaceMetrics(trackedNav);
          syncCollapsedGridYCompensation(trackedNav);
        }
      }, LEFT_TRANSITION_MS);
    }
  };

  const onHeadingClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    const next = !options.isCollapsed();
    if (next && trackedNav) {
      searchOverlay.exitSearch(doc, trackedNav, boundSearchWrap, boundSearchInput);
    }
    options.onToggleCollapse(next);
    applyCollapsedAttr(lastLayoutReady);
  };

  const scheduleSearchOverlaySync = (): void => {
    if (!trackedNav || !trackedNav.isConnected) return;
    const run = (): void => {
      searchOverlayRaf = null;
      const main = findActiveMainContainer(doc);
      if (!trackedNav || !trackedNav.isConnected || !main) return;
      searchOverlay.sync({
        doc,
        nav: trackedNav,
        main,
        searchWrap: boundSearchWrap,
        searchInput: boundSearchInput,
        bottomGap: lastBottomGap,
        radius: lastCardRadius,
        isCollapsed: options.isCollapsed(),
        expandedWidth: cachedExpandedWidth,
      });
    };
    if (typeof requestAnimationFrame === 'function') {
      if (searchOverlayRaf !== null) cancelAnimationFrame(searchOverlayRaf);
      searchOverlayRaf = requestAnimationFrame(run);
    } else {
      run();
    }
  };

  const onSearchInputActivity = (): void => {
    searchOverlay.resetPageScroll(doc);
    scheduleSearchOverlaySync();
  };

  const onSearchWrapClick = (): void => {
    if (options.isCollapsed()) {
      options.onToggleCollapse(false);
      applyCollapsedAttr(lastLayoutReady);
      if (boundSearchInput) {
        boundSearchInput.focus();
        queueMicrotask(() => boundSearchInput?.focus());
      }
    }
    searchOverlay.resetPageScroll(doc);
    scheduleSearchOverlaySync();
  };

  const onWindowScroll = (): void => {
    searchOverlay.resetPageScroll(doc);
  };

  const unbindHeading = (): void => {
    if (!boundHeading) return;
    boundHeading.parentElement?.removeAttribute('data-mui-left-header-bar');
    boundHeading.removeEventListener('click', onHeadingClick);
    boundHeading.removeAttribute('data-mui-chats-heading');
    boundHeading.removeAttribute('title');
    boundHeading = null;
  };

  const unbindSearch = (): void => {
    if (boundSearchWrap) {
      boundSearchWrap.removeEventListener('click', onSearchWrapClick, true);
      boundSearchWrap.removeAttribute('data-mui-left-search-wrap');
      boundSearchWrap = null;
    }
    if (boundSearchInput) {
      boundSearchInput.removeEventListener('focus', onSearchInputActivity);
      boundSearchInput.removeEventListener('input', onSearchInputActivity);
      boundSearchInput.removeEventListener('blur', onSearchInputActivity);
      boundSearchInput.removeAttribute('data-mui-left-search-input');
      boundSearchInput = null;
    }
  };

  const findRoundedCard = (root: HTMLElement | null): HTMLElement | null => {
    if (!root) return null;
    const outerRect = root.getBoundingClientRect();
    let curr: HTMLElement = root;
    for (let depth = 0; depth < 4; depth++) {
      const style = window.getComputedStyle(curr);
      const radius = Number.parseFloat(style.borderRadius || '0');
      if (Number.isFinite(radius) && radius >= 4) {
        return curr;
      }
      const children = Array.from(curr.children).filter(
        (c): c is HTMLElement => c instanceof HTMLElement,
      );
      if (children.length === 0) break;
      const largeChild = children.find((c) => {
        const cr = c.getBoundingClientRect();
        return (
          outerRect.width > 0 &&
          cr.width >= outerRect.width - 48 &&
          cr.height >= outerRect.height - 48
        );
      });
      if (!largeChild) break;
      curr = largeChild;
    }
    return null;
  };

  const measureReferenceCardGeometry = (
    bannerBottom: number,
    viewportH: number,
  ): { topGap: number; bottomGap: number; leftGap: number; radius: string } => {
    const rightSidebar = doc.querySelector<HTMLElement>('[data-mui-right-sidebar="true"]');
    const main = findActiveMainContainer(doc);
    const refCard = findRoundedCard(rightSidebar) ?? findRoundedCard(main);
    // messenger.com's columns are already cards: keep the page's own spacing (16px from the
    // icon column, nothing above or below)
    if (isMessengerCom()) {
      const radius = refCard ? window.getComputedStyle(refCard).borderRadius : '';
      return {
        topGap: 0,
        bottomGap: 0,
        leftGap: 16,
        radius: radius && radius !== '0px' ? radius : '12px',
      };
    }

    if (refCard) {
      const rect = refCard.getBoundingClientRect();
      if (rect.width >= 200 && rect.height >= 200) {
        const rawTop = Math.round(rect.top - bannerBottom);
        const rawBottom = Math.round(viewportH - rect.bottom);
        const topGap = rawTop >= 4 && rawTop <= 28 ? rawTop : 16;
        const bottomGap = rawBottom >= 4 && rawBottom <= 28 ? rawBottom : 16;
        const computedRadius = window.getComputedStyle(refCard).borderRadius;
        const radius = computedRadius && computedRadius !== '0px' ? computedRadius : '12px';
        return { topGap, bottomGap, leftGap: 12, radius };
      }
    }

    return { topGap: 16, bottomGap: 16, leftGap: 12, radius: '12px' };
  };

  const syncLeftSurfaceMetrics = (nav: HTMLElement): void => {
    const topBarMode = doc.documentElement?.getAttribute('data-mui-topbar');
    const topBarCollapsed = topBarMode === 'hidden' || topBarMode === 'auto-hide';
    const banner = doc.querySelector<HTMLElement>('[role="banner"]');
    const bannerRect = banner?.getBoundingClientRect();
    // Where there is no Facebook bar at all, none may be reserved for one
    const bannerBottom =
      topBarCollapsed || isMessengerCom()
        ? 0
        : bannerRect && bannerRect.bottom > 0 && bannerRect.bottom < 200
          ? Math.round(bannerRect.bottom)
          : 56;
    const viewportH = doc.documentElement?.clientHeight || window.innerHeight;
    const refGeom = measureReferenceCardGeometry(bannerBottom, viewportH);
    lastBottomGap = refGeom.bottomGap;
    lastCardRadius = refGeom.radius;

    nav.style.setProperty('--mui-banner-h', `${bannerBottom}px`);
    nav.style.setProperty('--mui-ls-card-top-gap', `${refGeom.topGap}px`);
    nav.style.setProperty('--mui-ls-card-bottom-gap', `${refGeom.bottomGap}px`);
    nav.style.setProperty('--mui-ls-card-left-gap', `${refGeom.leftGap}px`);
    nav.style.setProperty('--mui-ls-card-radius', refGeom.radius);

    const rect = nav.getBoundingClientRect();
    const hasValidBox = rect.width >= 60 && rect.height >= 200;
    const toPx = (v: number): number => Number(v.toFixed(2));
    const leftPx = hasValidBox ? Math.max(0, toPx(rect.left)) : refGeom.leftGap;
    const topPx = hasValidBox && rect.top >= 0 ? toPx(rect.top) : bannerBottom + refGeom.topGap;
    const widthPx = hasValidBox ? toPx(rect.width) : 348;
    const heightPx = hasValidBox
      ? toPx(rect.height)
      : Math.max(200, viewportH - bannerBottom - refGeom.topGap - refGeom.bottomGap);

    nav.style.setProperty('--mui-ls-left', `${leftPx}px`);
    nav.style.setProperty('--mui-ls-top', `${topPx}px`);
    nav.style.setProperty('--mui-ls-width', `${widthPx}px`);
    nav.style.setProperty('--mui-ls-height', `${heightPx}px`);
    nav.style.setProperty('--mui-ls-radius', refGeom.radius);
  };

  const syncExpandedComponentMetrics = (nav: HTMLElement): void => {
    // Only capture baseline component geometry when expanded and settled
    if (options.isCollapsed() || animPhase !== 'idle') return;

    const navRect = nav.getBoundingClientRect();
    if (navRect.width >= 240 && navRect.width <= 520) {
      cachedExpandedWidth = Number(navRect.width.toFixed(2));
      doc.documentElement?.style.setProperty('--mui-ls-expanded-width', `${cachedExpandedWidth}px`);
    }

    // Lock header row height so swapping "Đoạn chat" <-> "»" causes 0px vertical shift
    if (boundHeading?.parentElement) {
      boundHeading.parentElement.setAttribute('data-mui-left-header-bar', 'true');
      const hdrH = Math.round(boundHeading.parentElement.getBoundingClientRect().height);
      if (hdrH >= 28 && hdrH <= 72) {
        nav.style.setProperty('--mui-ls-header-h', `${hdrH}px`);
      }
    }

    // Lock search pill width, height, and SVG left offset for silky px-to-px morphing
    if (boundSearchWrap) {
      const sRect = boundSearchWrap.getBoundingClientRect();
      const searchH = Math.round(sRect.height);
      const searchW = Math.round(sRect.width);
      if (searchH >= 28 && searchH <= 56) {
        nav.style.setProperty('--mui-ls-search-h', `${searchH}px`);
      }
      if (searchW >= 140 && searchW <= 480) {
        nav.style.setProperty('--mui-ls-search-w', `${searchW}px`);
      }
      const searchSvg = boundSearchWrap.querySelector('svg');
      if (searchSvg && sRect.width > 0) {
        const svgLeft = Math.round(searchSvg.getBoundingClientRect().left - sRect.left);
        if (svgLeft >= 4 && svgLeft <= 32) {
          nav.style.setProperty('--mui-ls-search-svg-left', `${svgLeft}px`);
        }
      }
      if (boundSearchInput && sRect.width > 0) {
        const inputLeft = Math.round(boundSearchInput.getBoundingClientRect().left - sRect.left);
        if (inputLeft >= 24 && inputLeft <= 64) {
          nav.style.setProperty('--mui-ls-search-input-left', `${inputLeft}px`);
        }
      }
    }

    // Lock exact height of every faded vertical block (filter tabs, banners) so collapsing
    // NEVER shrinks the vertical space above [role="grid"] by even 1px!
    for (const el of taggedFaded) {
      const fh = el.getBoundingClientRect().height;
      if (fh > 0 && fh <= 240) {
        el.style.setProperty('--mui-ls-fade-h', `${fh}px`);
      }
    }

    // Record exact expanded Y-offset of [role="grid"] relative to nav as a zero-shift safety net
    const grid = nav.querySelector<HTMLElement>('[role="grid"]');
    if (grid && navRect.height >= 200) {
      const gridRect = grid.getBoundingClientRect();
      if (gridRect.height > 0) {
        cachedExpandedGridOffsetY = gridRect.top - navRect.top;
        const basePt = Number.parseFloat(window.getComputedStyle(grid).paddingTop || '0');
        cachedGridBasePaddingTop = Number.isFinite(basePt) ? basePt : 0;
        nav.style.setProperty('--mui-ls-grid-base-pt', `${cachedGridBasePaddingTop}px`);
        nav.style.removeProperty('--mui-ls-grid-y-offset');
      }
    }

    // Measure exact expanded conversation row height & avatar horizontal centerline
    const firstAvatar = nav.querySelector<HTMLElement>('[data-mui-avatar-box="true"]');
    if (firstAvatar) {
      const avRect = firstAvatar.getBoundingClientRect();
      if (avRect.width >= 36 && avRect.width <= 72 && navRect.width >= 200) {
        const relCenterX = Math.round(avRect.left - navRect.left + avRect.width / 2);
        const clampedCenterX = Math.min(52, Math.max(36, relCenterX));
        nav.style.setProperty('--mui-ls-center-x', `${clampedCenterX}px`);
      }

      const card = firstAvatar.closest<HTMLElement>('[data-mui-chat-card="true"]');
      const cardH = card ? Math.round(card.getBoundingClientRect().height) : 0;
      if (cardH >= 56 && cardH <= 96) {
        nav.style.setProperty('--mui-ls-card-h', `${cardH}px`);
      }

      const row = firstAvatar.closest<HTMLElement>('[role="row"]');
      if (row) {
        const rowH = Math.round(row.getBoundingClientRect().height);
        if (rowH >= 60 && rowH <= 96) {
          nav.style.setProperty('--mui-ls-row-h', `${rowH}px`);
          if (!cardH || cardH < 56) {
            nav.style.setProperty('--mui-ls-card-h', `${rowH}px`);
          }
        }
      }
    }
  };

  const syncCollapsedGridYCompensation = (nav: HTMLElement): void => {
    if (!options.isCollapsed() || animPhase !== 'idle' || cachedExpandedGridOffsetY === null) {
      return;
    }
    const grid = nav.querySelector<HTMLElement>('[role="grid"]');
    if (!grid) return;
    const navRect = nav.getBoundingClientRect();
    const gridRect = grid.getBoundingClientRect();
    if (navRect.height < 200 || gridRect.height <= 0) return;

    const currentOffsetY = gridRect.top - navRect.top;
    // padding-top shifts grid's children (rows/avatars) WITHOUT changing gridRect.top itself,
    // so (cachedExpandedGridOffsetY - currentOffsetY) is always exact and idempotent across syncs!
    const missingY = Math.round((cachedExpandedGridOffsetY - currentOffsetY) * 100) / 100;
    if (missingY > 0.5 && missingY <= 120) {
      nav.style.setProperty('--mui-ls-grid-y-offset', `${missingY}px`);
    } else if (missingY <= 0.5) {
      nav.style.removeProperty('--mui-ls-grid-y-offset');
    }
  };

  const clearLeftSurface = (): void => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (trackedNav) {
      trackedNav.removeAttribute('data-mui-left-surface');
      trackedNav.style.removeProperty('--mui-banner-h');
      trackedNav.style.removeProperty('--mui-ls-card-top-gap');
      trackedNav.style.removeProperty('--mui-ls-card-bottom-gap');
      trackedNav.style.removeProperty('--mui-ls-card-left-gap');
      trackedNav.style.removeProperty('--mui-ls-card-radius');
      trackedNav.style.removeProperty('--mui-ls-left');
      trackedNav.style.removeProperty('--mui-ls-top');
      trackedNav.style.removeProperty('--mui-ls-width');
      trackedNav.style.removeProperty('--mui-ls-height');
      trackedNav.style.removeProperty('--mui-ls-radius');
      trackedNav.style.removeProperty('--mui-ls-header-h');
      trackedNav.style.removeProperty('--mui-ls-search-h');
      trackedNav.style.removeProperty('--mui-ls-search-w');
      trackedNav.style.removeProperty('--mui-ls-search-svg-left');
      trackedNav.style.removeProperty('--mui-ls-search-input-left');
      trackedNav.style.removeProperty('--mui-ls-row-h');
      trackedNav.style.removeProperty('--mui-ls-card-h');
      trackedNav.style.removeProperty('--mui-ls-center-x');
      trackedNav.style.removeProperty('--mui-ls-grid-base-pt');
      trackedNav.style.removeProperty('--mui-ls-grid-y-offset');
      trackedNav = null;
    }
  };

  const onWindowResize = (): void => {
    if (trackedNav && trackedNav.isConnected) {
      syncLeftSurfaceMetrics(trackedNav);
      scheduleSearchOverlaySync();
    }
  };

  const attachLeftSurface = (nav: HTMLElement): void => {
    const changed = trackedNav !== nav;
    if (changed) {
      clearLeftSurface();
      trackedNav = nav;
      nav.setAttribute('data-mui-left-surface', 'true');
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          if (
            animPhase === 'pre-collapse' ||
            animPhase === 'collapsing' ||
            animPhase === 'pre-expand' ||
            animPhase === 'expanding'
          ) {
            return;
          }
          if (trackedNav === nav && nav.isConnected) {
            syncLeftSurfaceMetrics(nav);
            // The page narrows the list by itself (the info panel): its wallpaper is sized by this
            if (!options.isCollapsed()) updateCachedExpandedWidth();
          }
        });
        resizeObserver.observe(nav);
      }
    }
    syncLeftSurfaceMetrics(nav);
    if (changed && typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (trackedNav === nav && nav.isConnected) {
          syncLeftSurfaceMetrics(nav);
        }
      });
    }
  };

  const clearTrackedTags = (): void => {
    if (searchOverlayRaf !== null) {
      cancelAnimationFrame(searchOverlayRaf);
      searchOverlayRaf = null;
    }
    searchOverlay.clear(doc);
    clearLeftSurface();
    for (const el of taggedCols) el.removeAttribute('data-mui-left-column');
    for (const el of taggedHidden) el.removeAttribute('data-mui-left-hide-collapsed');
    for (const el of taggedFaded) {
      el.removeAttribute('data-mui-left-fade-collapsed');
      el.style.removeProperty('--mui-ls-fade-h');
    }
    for (const el of taggedHeaderRows) el.removeAttribute('data-mui-left-header-row');
    for (const el of taggedSearchRows) el.removeAttribute('data-mui-left-search-row');
    for (const el of taggedChatFlex) el.removeAttribute('data-mui-chat-flex');
    for (const el of taggedAvatarBoxes) el.removeAttribute('data-mui-avatar-box');
    for (const el of taggedLeads) el.removeAttribute('data-mui-left-lead');
    taggedLeads.clear();
    taggedCols.clear();
    taggedHidden.clear();
    taggedFaded.clear();
    taggedHeaderRows.clear();
    taggedSearchRows.clear();
    taggedChatFlex.clear();
    taggedAvatarBoxes.clear();
  };

  const sync = (): void => {
    const nav = findLeftNavigation(doc);
    const main = findActiveMainContainer(doc);
    const grid = nav?.querySelector<HTMLElement>('[role="grid"]') ?? null;
    const chatRows = nav ? findChatRowCards(doc) : [];
    const heading = nav ? findListHeading(nav) : null;
    const search = nav ? findSearchElements(nav) : null;
    const layoutReady = Boolean(
      nav && main && (grid || chatRows.length > 0 || (heading && search)),
    );

    // Guard against Facebook cold-load / skeleton transitions where [role="navigation"] mounts
    // BEFORE [role="main"] or [role="grid"]: NEVER tag page roots or hide containers until ready!
    if (!layoutReady || !nav || !main) {
      clearTrackedTags();
      applyCollapsedAttr(false);
      return;
    }

    attachLeftSurface(nav);
    applyCollapsedAttr(true);

    const nextCols = new Set<HTMLElement>();
    const nextHidden = new Set<HTMLElement>();
    const nextFaded = new Set<HTMLElement>();
    const nextHeaderRows = new Set<HTMLElement>();
    const nextSearchRows = new Set<HTMLElement>();
    const nextChatFlex = new Set<HTMLElement>();
    const nextAvatarBoxes = new Set<HTMLElement>();

    // 1. Tag [role="navigation"] and left-column wrappers strictly below [role="main"]'s common parent
    //    and strictly excluding #mount_0_0_*, banner containers, and full-page (>520px) wrappers!
    let curr: HTMLElement | null = nav;
    while (curr && curr !== doc.body && curr !== doc.documentElement) {
      if (curr === main || curr.contains(main)) break;
      if (curr.getAttribute('role') === 'banner' || curr.querySelector('[role="banner"]')) break;
      if (curr.id && curr.id.startsWith('mount_0_0')) break;
      const rectW = curr.getBoundingClientRect().width;
      if (curr !== nav && rectW > 520) break;
      // messenger.com: the wrapper that also holds the icon column is not the chat list's own
      if (curr !== nav && isMessengerCom() && holdsAnotherNavigation(curr, nav)) break;
      nextCols.add(curr);
      curr = curr.parentElement;
    }

    // 2. Bind "Đoạn chat" / "Chats" heading
    if (heading) {
      if (boundHeading !== heading) {
        unbindHeading();
        boundHeading = heading;
        heading.setAttribute('data-mui-chats-heading', 'true');
        heading.addEventListener('click', onHeadingClick);
      }
      // Tag heading ancestors up to nav (stopping before any container that also holds search/grid)
      let hdr: HTMLElement | null = heading.parentElement;
      while (hdr && hdr !== nav && (!grid || !hdr.contains(grid))) {
        nextHeaderRows.add(hdr);
        hdr = hdr.parentElement;
      }
    }

    // 3. Bind Search pill container
    if (search) {
      if (boundSearchWrap !== search.wrap || boundSearchInput !== search.input) {
        unbindSearch();
        boundSearchWrap = search.wrap;
        boundSearchInput = search.input;
        search.wrap.setAttribute('data-mui-left-search-wrap', 'true');
        search.input.setAttribute('data-mui-left-search-input', 'true');
        search.wrap.addEventListener('click', onSearchWrapClick, true);
        search.input.addEventListener('focus', onSearchInputActivity);
        search.input.addEventListener('input', onSearchInputActivity);
        search.input.addEventListener('blur', onSearchInputActivity);
      }
      let sRow: HTMLElement | null = search.wrap.parentElement;
      while (
        sRow &&
        sRow !== nav &&
        (!grid || !sRow.contains(grid)) &&
        (!heading || !sRow.contains(heading))
      ) {
        nextSearchRows.add(sRow);
        sRow = sRow.parentElement;
      }
    }

    // 4. STRICT WHITELIST scoped strictly inside `nav` (NEVER above `nav`, so [role="main"] can NEVER be hidden!):
    // Vertical siblings sharing the column with `grid` fade in-place (locking avatar Y positions),
    // while horizontal siblings (header action buttons) hide completely.
    const navKeepTargets = [heading, search?.wrap ?? null, grid].filter((el): el is HTMLElement =>
      Boolean(el),
    );
    if (navKeepTargets.length > 0 && grid) {
      hideEverythingOutsideSpine(
        nav,
        navKeepTargets,
        nextHidden,
        grid.parentElement ?? nav,
        nextFaded,
      );
    }

    // A back button ahead of the title would push the button that widens the list out of the rail
    const nextLeads = new Set<HTMLElement>();
    for (let node = heading; node && node !== nav; node = node.parentElement) {
      const row = node.parentElement;
      if (!row || row.getBoundingClientRect().height > HEADER_MAX_H) continue;
      for (
        let before = node.previousElementSibling;
        before;
        before = before.previousElementSibling
      ) {
        if (before instanceof HTMLElement && nextHidden.has(before)) nextLeads.add(before);
      }
    }
    // messenger.com's icon column already leads back to the chats from message requests
    const leadState =
      isMessengerCom() && REQUESTS_PATH.test(doc.location.pathname) ? 'gone' : 'true';
    for (const el of nextLeads) el.setAttribute('data-mui-left-lead', leadState);
    for (const old of taggedLeads)
      if (!nextLeads.has(old)) old.removeAttribute('data-mui-left-lead');
    taggedLeads.clear();
    nextLeads.forEach((e) => taggedLeads.add(e));

    // 5. STRICT WHITELIST inside each conversation row:
    // Keep ONLY the avatar box (SVG or IMG + online dot); hide EVERY text/mute/seen/"..." sibling!
    for (const ref of chatRows) {
      const avatarBox = findAvatarBox(ref.anchor);
      if (!avatarBox) continue;

      nextAvatarBoxes.add(avatarBox);
      const rowContainer = ref.anchor.closest<HTMLElement>('[role="row"]') ?? ref.card;
      hideEverythingOutsideSpine(rowContainer, [avatarBox], nextHidden);

      if (avatarBox.parentElement) {
        nextChatFlex.add(avatarBox.parentElement);
      }
    }

    // Apply all tags cleanly and strip stale tags
    for (const el of nextCols) {
      if (el.getAttribute('data-mui-left-column') !== 'true') {
        el.setAttribute('data-mui-left-column', 'true');
      }
    }
    for (const el of nextHidden) {
      if (el.getAttribute('data-mui-left-hide-collapsed') !== 'true') {
        el.setAttribute('data-mui-left-hide-collapsed', 'true');
      }
    }
    for (const el of nextFaded) {
      if (el.getAttribute('data-mui-left-fade-collapsed') !== 'true') {
        el.setAttribute('data-mui-left-fade-collapsed', 'true');
      }
    }
    for (const el of nextHeaderRows) {
      if (el.getAttribute('data-mui-left-header-row') !== 'true') {
        el.setAttribute('data-mui-left-header-row', 'true');
      }
    }
    for (const el of nextSearchRows) {
      if (el.getAttribute('data-mui-left-search-row') !== 'true') {
        el.setAttribute('data-mui-left-search-row', 'true');
      }
    }
    for (const el of nextChatFlex) {
      if (el.getAttribute('data-mui-chat-flex') !== 'true') {
        el.setAttribute('data-mui-chat-flex', 'true');
      }
    }
    for (const el of nextAvatarBoxes) {
      if (el.getAttribute('data-mui-avatar-box') !== 'true') {
        el.setAttribute('data-mui-avatar-box', 'true');
      }
    }

    for (const old of taggedCols)
      if (!nextCols.has(old)) old.removeAttribute('data-mui-left-column');
    for (const old of taggedHidden)
      if (!nextHidden.has(old)) old.removeAttribute('data-mui-left-hide-collapsed');
    for (const old of taggedFaded)
      if (!nextFaded.has(old)) old.removeAttribute('data-mui-left-fade-collapsed');
    for (const old of taggedHeaderRows)
      if (!nextHeaderRows.has(old)) old.removeAttribute('data-mui-left-header-row');
    for (const old of taggedSearchRows)
      if (!nextSearchRows.has(old)) old.removeAttribute('data-mui-left-search-row');
    for (const old of taggedChatFlex)
      if (!nextChatFlex.has(old)) old.removeAttribute('data-mui-chat-flex');
    for (const old of taggedAvatarBoxes)
      if (!nextAvatarBoxes.has(old)) old.removeAttribute('data-mui-avatar-box');

    taggedCols.clear();
    nextCols.forEach((e) => taggedCols.add(e));
    taggedHidden.clear();
    nextHidden.forEach((e) => taggedHidden.add(e));
    taggedFaded.clear();
    nextFaded.forEach((e) => taggedFaded.add(e));
    taggedHeaderRows.clear();
    nextHeaderRows.forEach((e) => taggedHeaderRows.add(e));
    taggedSearchRows.clear();
    nextSearchRows.forEach((e) => taggedSearchRows.add(e));
    taggedChatFlex.clear();
    nextChatFlex.forEach((e) => taggedChatFlex.add(e));
    taggedAvatarBoxes.clear();
    nextAvatarBoxes.forEach((e) => taggedAvatarBoxes.add(e));

    // Lock outer workspace scroll containers & constrain/theme any open Messenger search dropdown
    // (if collapsed, auto-exits any active search mode while keeping outer scroll locks intact)
    const isSearchOpen = searchOverlay.sync({
      doc,
      nav,
      main,
      searchWrap: boundSearchWrap,
      searchInput: boundSearchInput,
      bottomGap: lastBottomGap,
      radius: lastCardRadius,
      isCollapsed: options.isCollapsed(),
      expandedWidth: cachedExpandedWidth,
    });

    // Capture exact live expanded geometry AFTER avatar boxes, heading, faded bars, and search wrap are tagged
    // (skip while search is open so the narrowed search-with-back-button pill doesn't corrupt collapse metrics)
    if (!isSearchOpen) {
      syncExpandedComponentMetrics(nav);
      syncCollapsedGridYCompensation(nav);
    }
  };

  return {
    start() {
      if (!resizeBound) {
        resizeBound = true;
        window.addEventListener('resize', onWindowResize, { passive: true });
        window.addEventListener('scroll', onWindowScroll, { passive: true });
      }
      sync();
    },

    sync,

    destroy() {
      clearAnimTimers();
      prevAppliedCollapsed = null;
      animPhase = 'idle';
      if (resizeBound) {
        window.removeEventListener('resize', onWindowResize);
        window.removeEventListener('scroll', onWindowScroll);
        resizeBound = false;
      }
      unbindHeading();
      unbindSearch();
      clearTrackedTags();
      doc.documentElement?.removeAttribute('data-mui-left-collapsed');
      doc.documentElement?.removeAttribute('data-mui-left-anim');
      doc.documentElement?.removeAttribute('data-mui-left-search-open');
      doc.documentElement?.style.removeProperty('--mui-ls-expanded-width');
    },
  };
}
