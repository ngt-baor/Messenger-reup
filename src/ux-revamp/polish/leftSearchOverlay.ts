// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { isMessengerCovered } from '../messenger/domDetector';
export interface LeftSearchOverlayContext {
  doc: Document;
  nav: HTMLElement;
  main: HTMLElement;
  searchWrap: HTMLElement | null;
  searchInput: HTMLInputElement | null;
  bottomGap: number;
  radius: string;
  isCollapsed?: boolean;
  /** The list's width once open: while it is still opening it measures narrower than its results. */
  expandedWidth?: number;
}

export interface LeftSearchOverlayManager {
  sync: (ctx: LeftSearchOverlayContext) => boolean;
  exitSearch: (
    doc: Document,
    nav: HTMLElement,
    searchWrap: HTMLElement | null,
    searchInput: HTMLInputElement | null,
  ) => boolean;
  clearPanel: (doc: Document) => void;
  resetPageScroll: (doc: Document) => void;
  clear: (doc: Document) => void;
}

// Vietnamese and English are verified; the rest are best-effort (see docs/LOCALES.md).
export const SEARCH_BACK_BTN_RX =
  /(quay lại|đóng tìm kiếm|back|close search|exit search|atrás|volver|cerrar búsqueda|retour|fermer la recherche|zurück|suche schlie|voltar|fechar pesquisa|indietro|chiudi ricerca|kembali|tutup pencarian)/i;
const SEARCH_SECTION_HEADING_RX =
  /^(nội dung tìm kiếm mới đây|tìm kiếm gần đây|danh bạ của bạn|kết quả tìm kiếm|tìm kiếm tin nhắn|tin nhắn|nhóm chat|khác|recent searches|more people|contacts|people|group chats|messages|search messages)/i;

function isVisible(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  return true;
}

function isExcludedContext(el: HTMLElement): boolean {
  return Boolean(
    el.closest('[role="banner"], [role="main"], [data-mui-right-sidebar="true"], [role="dialog"]'),
  );
}

function findSearchBackButton(
  nav: HTMLElement,
  searchWrap: HTMLElement | null,
): HTMLElement | null {
  const scope = searchWrap?.parentElement?.parentElement ?? nav;
  const searchRect = searchWrap?.getBoundingClientRect() ?? null;
  const btns = Array.from(scope.querySelectorAll<HTMLElement>('button, [role="button"]'));

  // 1. Semantic label match (Vietnamese & English)
  for (const btn of btns) {
    if (btn.closest('[role="grid"], [role="row"]')) continue;
    if (searchWrap && (btn === searchWrap || searchWrap.contains(btn))) continue;
    const label = (btn.getAttribute('aria-label') ?? btn.getAttribute('title') ?? '').trim();
    if (label && SEARCH_BACK_BTN_RX.test(label) && isVisible(btn)) {
      return btn;
    }
  }

  // 2. Locale-independent geometric match: icon button directly to the left of the search pill
  if (searchWrap && searchRect && searchRect.width > 0) {
    const row = searchWrap.parentElement;
    if (row && row !== nav) {
      for (const btn of btns) {
        if (!row.contains(btn) && !row.parentElement?.contains(btn)) continue;
        if (btn === searchWrap || searchWrap.contains(btn)) continue;
        if (btn.closest('[role="grid"], [role="row"], [data-mui-left-header-bar="true"]')) continue;
        if (!isVisible(btn)) continue;
        const br = btn.getBoundingClientRect();
        if (
          br.width >= 20 &&
          br.width <= 52 &&
          br.right <= searchRect.left + 8 &&
          Math.abs(br.top + br.height / 2 - (searchRect.top + searchRect.height / 2)) <= 20
        ) {
          return btn;
        }
      }
    }
  }

  return null;
}

function hasBackSearchButton(nav: HTMLElement, searchWrap: HTMLElement | null): boolean {
  return findSearchBackButton(nav, searchWrap) !== null;
}

function isAlignedWithLeftSearch(
  el: HTMLElement,
  navRect: DOMRect,
  searchRect: DOMRect | null,
): boolean {
  const rect = el.getBoundingClientRect();
  // Unmeasured JSDOM fallback: accept if element is connected and not excluded
  if (rect.width === 0 && rect.height === 0 && navRect.width === 0) {
    return true;
  }
  if (rect.width < 120 || rect.height < 24) return false;
  if (navRect.width > 0) {
    if (Math.abs(rect.left - navRect.left) > 56) return false;
    if (rect.width > navRect.width + 72) return false;
  }
  if (searchRect && searchRect.height > 0) {
    if (rect.top < searchRect.top - 12) return false;
  }
  return true;
}

function findAriaControlledElement(
  doc: Document,
  searchInput: HTMLInputElement | null,
  searchWrap: HTMLElement | null,
): HTMLElement | null {
  const candidates: Array<Element | null> = [
    searchInput,
    searchInput?.closest('[role="combobox"]') ?? null,
    searchWrap,
  ];
  for (const node of candidates) {
    if (!node) continue;
    for (const attr of ['aria-controls', 'aria-owns']) {
      const rawIds = node.getAttribute(attr);
      if (!rawIds) continue;
      for (const id of rawIds.trim().split(/\s+/)) {
        if (!id) continue;
        const target = doc.getElementById(id);
        if (target && isVisible(target) && !isExcludedContext(target)) {
          return target;
        }
      }
    }
  }
  return null;
}

/** The list's box, at least as wide as it is going to be. */
function listRect(ctx: LeftSearchOverlayContext): DOMRect {
  const rect = ctx.nav.getBoundingClientRect();
  const width = ctx.expandedWidth ?? 0;
  if (rect.width === 0 || rect.width >= width) return rect;
  return new DOMRect(rect.x, rect.y, width, rect.height);
}

function findSearchAnchor(ctx: LeftSearchOverlayContext): HTMLElement | null {
  const { doc, nav, searchWrap, searchInput } = ctx;
  const navRect = listRect(ctx);
  const searchRect = searchWrap?.getBoundingClientRect() ?? null;

  // Strategy 1: Direct WAI-ARIA combobox linkage (aria-controls / aria-owns)
  const ariaTarget = findAriaControlledElement(doc, searchInput, searchWrap);
  if (ariaTarget && isAlignedWithLeftSearch(ariaTarget, navRect, searchRect)) {
    return ariaTarget;
  }

  // Strategy 2: Any visible [role="listbox"] horizontally aligned under the left search input
  const listboxes = Array.from(doc.querySelectorAll<HTMLElement>('[role="listbox"]'));
  for (const lb of listboxes) {
    if (isExcludedContext(lb) || !isVisible(lb)) continue;
    if (isAlignedWithLeftSearch(lb, navRect, searchRect)) {
      return lb;
    }
  }

  // Strategy 3: Active search mode (focused / expanded / Back button visible) -> match search headings
  const isSearchActive =
    searchInput?.getAttribute('aria-expanded') === 'true' ||
    (searchInput !== null && doc.activeElement === searchInput) ||
    (searchInput !== null && searchInput.value.trim().length > 0) ||
    hasBackSearchButton(nav, searchWrap);

  if (!isSearchActive) return null;

  // Check any visible [role="option"] aligned below left search (covers live typed results without listbox role)
  const options = Array.from(doc.querySelectorAll<HTMLElement>('[role="option"]'));
  for (const opt of options) {
    if (isExcludedContext(opt) || !isVisible(opt)) continue;
    if (opt.closest('[role="grid"]')) continue;
    const listParent = opt.parentElement;
    if (listParent && isAlignedWithLeftSearch(listParent, navRect, searchRect)) {
      return listParent;
    }
  }

  const headings = Array.from(doc.querySelectorAll<HTMLElement>('h2, h3, h4, span, div'));
  for (const el of headings) {
    if (el.children.length > 1) continue;
    const text = el.textContent?.trim() ?? '';
    if (!text || text.length > 42 || !SEARCH_SECTION_HEADING_RX.test(text)) continue;
    if (isExcludedContext(el) || !isVisible(el)) continue;
    if (el.closest('[role="grid"]')) continue;
    const container = el.parentElement?.parentElement ?? el.parentElement;
    if (container && isAlignedWithLeftSearch(container, navRect, searchRect)) {
      return container;
    }
  }

  return null;
}

function resolveSearchPanelShell(
  anchor: HTMLElement,
  ctx: LeftSearchOverlayContext,
): HTMLElement | null {
  const { doc, nav, main, searchWrap, searchInput } = ctx;
  const navRect = listRect(ctx);
  const maxWidth = navRect.width > 0 ? navRect.width + 64 : 460;

  let shell: HTMLElement = anchor;
  let curr: HTMLElement | null = anchor.parentElement;

  while (curr && curr !== doc.body && curr !== doc.documentElement) {
    if (curr === nav || curr === main || curr.contains(main)) break;
    if (curr.contains(nav)) break;
    if (searchWrap && curr.contains(searchWrap)) break;
    if (searchInput && curr.contains(searchInput)) break;
    if (curr.getAttribute('role') === 'banner' || curr.querySelector('[role="banner"]')) break;
    if (curr.id && curr.id.startsWith('mount_0_0')) break;

    const style = window.getComputedStyle(curr);
    // Stop before zero-size portal root wrappers (e.g., __fb-dark-mode)
    if (curr.classList.contains('__fb-dark-mode') || curr.classList.contains('__fb-light-mode')) {
      break;
    }

    const rect = curr.getBoundingClientRect();
    if (rect.width > maxWidth) break;
    if (navRect.width > 0 && rect.width < 120) {
      // Skip display:contents or 0x0 anchor wrappers without promoting them to `shell`
      curr = curr.parentElement;
      continue;
    }

    const isPositionedPortalLayer = style.position === 'absolute' || style.position === 'fixed';
    const hasOwnCardSurface =
      (style.backgroundColor &&
        style.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
        style.backgroundColor !== 'transparent') ||
      (style.boxShadow && style.boxShadow !== 'none') ||
      style.overflowY === 'auto' ||
      style.overflowY === 'scroll' ||
      isPositionedPortalLayer;

    if (hasOwnCardSurface || rect.width > 0) {
      shell = curr;
    }

    // If we reached the positioned contextual layer container itself, keep `shell` and stop
    if (isPositionedPortalLayer) {
      break;
    }

    curr = curr.parentElement;
  }

  if (shell === nav || shell === doc.body || shell.contains(main)) {
    return null;
  }
  return shell;
}

/** True when the box is a scroll container (overflow hidden, auto or scroll) on either axis. */
function canScroll(el: HTMLElement): boolean {
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (!style) return false;
  const scrolls = (value: string): boolean =>
    value === 'hidden' || value === 'auto' || value === 'scroll';
  const values = [style.overflowX, style.overflowY, ...(style.overflow || '').split(/\s+/)];
  return values.some(scrolls);
}

function findWorkspaceLockAncestors(
  doc: Document,
  nav: HTMLElement,
  main: HTMLElement,
): Set<HTMLElement> {
  const result = new Set<HTMLElement>();
  if (nav === main || nav.contains(main) || main.contains(nav)) {
    return result;
  }
  // Find Lowest Common Ancestor (LCA) of nav and main
  const navAncestors = new Set<HTMLElement>();
  let curr: HTMLElement | null = nav.parentElement;
  while (curr && curr !== doc.body && curr !== doc.documentElement) {
    navAncestors.add(curr);
    curr = curr.parentElement;
  }

  let lca: HTMLElement | null = main.parentElement;
  while (lca && lca !== doc.body && lca !== doc.documentElement) {
    if (navAncestors.has(lca)) break;
    lca = lca.parentElement;
  }

  if (!lca || lca === doc.body || lca === doc.documentElement) {
    return result;
  }

  let node: HTMLElement | null = lca;
  while (node && node !== doc.body && node !== doc.documentElement) {
    if (
      node.getAttribute('role') !== 'dialog' &&
      node.getAttribute('role') !== 'menu' &&
      node.getAttribute('role') !== 'banner'
    ) {
      result.add(node);
    }
    if (node.id && node.id.startsWith('mount_0_0')) break;
    node = node.parentElement;
  }

  return result;
}

export function createLeftSearchOverlayManager(): LeftSearchOverlayManager {
  let activePanel: HTMLElement | null = null;
  let activeNav: HTMLElement | null = null;
  const taggedInners = new Set<HTMLElement>();
  const lockedAncestors = new Set<HTMLElement>();

  const clearPanel = (doc: Document): void => {
    if (activePanel) {
      activePanel.removeAttribute('data-mui-search-panel');
      activePanel.style.removeProperty('--mui-search-max-h');
      activePanel.style.removeProperty('--mui-search-width');
      activePanel.style.removeProperty('--mui-search-radius');
      activePanel = null;
    }
    for (const inner of taggedInners) {
      inner.removeAttribute('data-mui-search-inner');
    }
    taggedInners.clear();
    if (activeNav) {
      activeNav.removeAttribute('data-mui-left-search-open');
      activeNav = null;
    }
    doc.documentElement?.removeAttribute('data-mui-left-search-open');
  };

  const resetPageScroll = (doc: Document): void => {
    if (doc.documentElement && doc.documentElement.scrollTop !== 0) {
      doc.documentElement.scrollTop = 0;
    }
    if (doc.body && doc.body.scrollTop !== 0) {
      doc.body.scrollTop = 0;
    }
    for (const el of lockedAncestors) {
      if (el.isConnected && el.scrollTop !== 0) {
        el.scrollTop = 0;
      }
    }
  };

  const syncScrollLocks = (doc: Document, nav: HTMLElement, main: HTMLElement): void => {
    const nextLocked = findWorkspaceLockAncestors(doc, nav, main);
    const banner = doc.querySelector<HTMLElement>('[role="banner"]');
    const topBarMode = doc.documentElement?.getAttribute('data-mui-topbar');
    const topBarCollapsed = topBarMode === 'hidden' || topBarMode === 'auto-hide';

    // Only a box that can scroll needs locking. Facebook leaves the boxes around its workspace at
    // overflow: visible and lets the page below the top bar spill out of them (they are 100vh minus
    // the bar tall, and what sits inside starts under the bar). Clipping those cuts off the bottom
    // of the chat, composer included.
    // Facebook switches some of these boxes to overflow: hidden while a post dialog is open and back
    // to visible when it closes, so the answer is asked again every time. A box that is locked reads
    // as clipped through our own rule, so its lock is lifted for the moment it takes to look.
    const wasLocked = new Map<HTMLElement, string>();
    for (const el of nextLocked) {
      const lock = el.getAttribute('data-mui-workspace-lock');
      if (lock !== null) {
        wasLocked.set(el, lock);
        el.removeAttribute('data-mui-workspace-lock');
      }
    }
    const scrollable = new Set<HTMLElement>();
    for (const el of nextLocked) if (canScroll(el)) scrollable.add(el);
    for (const [el, lock] of wasLocked) {
      if (scrollable.has(el)) el.setAttribute('data-mui-workspace-lock', lock);
    }
    for (const el of Array.from(nextLocked)) {
      if (!scrollable.has(el)) nextLocked.delete(el);
    }

    for (const el of nextLocked) {
      const containsBanner = Boolean(banner && (el === banner || el.contains(banner)));
      const rectTop = Math.round(el.getBoundingClientRect().top);
      const lockType =
        !topBarCollapsed && !containsBanner && rectTop >= 40 && rectTop <= 80
          ? 'below-banner'
          : 'full';
      if (el.getAttribute('data-mui-workspace-lock') !== lockType) {
        el.setAttribute('data-mui-workspace-lock', lockType);
      }
    }
    for (const old of lockedAncestors) {
      if (!nextLocked.has(old)) {
        old.removeAttribute('data-mui-workspace-lock');
      }
    }
    lockedAncestors.clear();
    nextLocked.forEach((el) => lockedAncestors.add(el));
    resetPageScroll(doc);
  };

  const exitSearch = (
    doc: Document,
    nav: HTMLElement,
    searchWrap: HTMLElement | null,
    searchInput: HTMLInputElement | null,
  ): boolean => {
    const backBtn = findSearchBackButton(nav, searchWrap);
    const isOpen =
      Boolean(backBtn) ||
      Boolean(activePanel && activePanel.isConnected) ||
      searchInput?.getAttribute('aria-expanded') === 'true' ||
      (searchInput !== null && doc.activeElement === searchInput) ||
      nav.getAttribute('data-mui-left-search-open') === 'true';

    if (!isOpen || isMessengerCovered(doc)) return false;

    if (backBtn) {
      backBtn.click();
    }
    if (searchInput) {
      searchInput.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          code: 'Escape',
          keyCode: 27,
          which: 27,
          bubbles: true,
          cancelable: true,
        }),
      );
      searchInput.blur();
    }
    clearPanel(doc);
    return true;
  };

  return {
    sync(ctx: LeftSearchOverlayContext): boolean {
      const { doc, nav, main, searchWrap, searchInput, bottomGap, radius, isCollapsed } = ctx;
      syncScrollLocks(doc, nav, main);

      if (isCollapsed) {
        exitSearch(doc, nav, searchWrap, searchInput);
        clearPanel(doc);
        return false;
      }

      const anchor = findSearchAnchor(ctx);
      if (!anchor) {
        clearPanel(doc);
        return false;
      }

      const shell = resolveSearchPanelShell(anchor, ctx);
      if (!shell) {
        clearPanel(doc);
        return false;
      }

      if (activePanel && activePanel !== shell) {
        clearPanel(doc);
      }

      activePanel = shell;
      activeNav = nav;

      const viewportH = doc.documentElement?.clientHeight || window.innerHeight || 800;
      const navRect = listRect(ctx);
      const searchRect = searchWrap?.getBoundingClientRect() ?? null;
      const panelRect = shell.getBoundingClientRect();

      const fallbackTop =
        searchRect && searchRect.bottom > 0
          ? Math.round(searchRect.bottom)
          : navRect.top > 0
            ? Math.round(navRect.top + 100)
            : 156;
      const panelTop =
        panelRect.top > 0 && (navRect.top === 0 || panelRect.top >= navRect.top + 36)
          ? Math.round(panelRect.top)
          : fallbackTop;

      const navBottom =
        navRect.height >= 200 && navRect.bottom > panelTop + 80
          ? Math.min(Math.round(navRect.bottom), Math.round(viewportH - bottomGap))
          : Math.round(viewportH - bottomGap);

      const maxH = Math.max(160, navBottom - panelTop);
      const targetW = navRect.width >= 200 ? Math.round(navRect.width) : 360;

      shell.setAttribute('data-mui-search-panel', 'true');
      shell.style.setProperty('--mui-search-max-h', `${maxH}px`);
      shell.style.setProperty('--mui-search-width', `${targetW}px`);
      shell.style.setProperty('--mui-search-radius', radius || '12px');

      // Tag intermediate wrapper divs between shell and anchor so nested fixed heights / double scrollbars collapse cleanly
      const nextInners = new Set<HTMLElement>();
      let walk: HTMLElement | null = anchor;
      while (walk && walk !== shell && shell.contains(walk)) {
        nextInners.add(walk);
        walk = walk.parentElement;
      }
      // Also check direct child wrappers that have an internal scrollbar or excessive min-height
      for (const child of Array.from(shell.children)) {
        if (child instanceof HTMLElement) {
          nextInners.add(child);
        }
      }

      for (const el of nextInners) {
        if (el.getAttribute('data-mui-search-inner') !== 'true') {
          el.setAttribute('data-mui-search-inner', 'true');
        }
      }
      for (const old of taggedInners) {
        if (!nextInners.has(old)) {
          old.removeAttribute('data-mui-search-inner');
        }
      }
      taggedInners.clear();
      nextInners.forEach((el) => taggedInners.add(el));

      nav.setAttribute('data-mui-left-search-open', 'true');
      doc.documentElement?.setAttribute('data-mui-left-search-open', 'true');
      return true;
    },

    exitSearch,

    clearPanel,

    resetPageScroll,

    clear(doc: Document): void {
      clearPanel(doc);
      for (const el of lockedAncestors) {
        el.removeAttribute('data-mui-workspace-lock');
      }
      lockedAncestors.clear();
    },
  };
}
