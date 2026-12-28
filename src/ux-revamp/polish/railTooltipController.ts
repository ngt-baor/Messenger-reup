// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { isInboxSwitcher, threadLinkSelector } from '../messenger/site';
export interface RailTooltipOptions {
  isEnabled: () => boolean;
}

export interface RailTooltipController {
  start: () => void;
  sync: () => void;
  hide: () => void;
  destroy: () => void;
}

export const RAIL_TOOLTIP_ID = 'mui-rail-tooltip';

const ONLINE_RX = /^(đang hoạt động|active now)$/i;
const STATUS_SKIP_RX =
  /^(đang hoạt động|active now|đã tắt thông báo|muted|chưa đọc|unread|đánh dấu là chưa đọc|mark as unread)$/i;
const PUNCT_ONLY_RX = /^[·•.,\-–—\s]+$/;

export interface RailRowPreview {
  name: string;
  snippet: string;
  isOnline: boolean;
  isUnread: boolean;
}

function isEmojiImage(img: HTMLImageElement): boolean {
  const src = img.getAttribute('src') ?? img.src ?? '';
  if (/emoji\.php|images\/emoji/i.test(src)) return true;
  const alt = (img.getAttribute('alt') ?? '').trim();
  if (!alt || alt.length > 12 || /[a-zA-Z0-9]/.test(alt)) return false;
  const w = Number(img.getAttribute('width') ?? 0);
  const h = Number(img.getAttribute('height') ?? 0);
  if ((w > 0 && w <= 24) || (h > 0 && h <= 24)) return true;
  const rect = img.getBoundingClientRect();
  return rect.width > 0 && rect.width <= 24 && rect.height > 0 && rect.height <= 24;
}

function readTextWithEmojis(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.nodeValue ?? '';
  }
  if (node instanceof HTMLImageElement) {
    return isEmojiImage(node) ? (node.getAttribute('alt') ?? '') : '';
  }
  if (!(node instanceof Element)) return '';
  let out = '';
  for (const child of Array.from(node.childNodes)) {
    out += readTextWithEmojis(child);
  }
  return out;
}

function hasDirectNonWhitespaceText(el: Element): boolean {
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE && (child.nodeValue ?? '').trim().length > 0) {
      return true;
    }
  }
  return false;
}

function isAtomicEmojiTextRun(el: HTMLElement): boolean {
  if (el.children.length === 0) return false;
  // Never treat wrappers containing block/interactive elements or non-emoji images (e.g. avatars) as a single text run
  if (el.querySelector('div, a, button, p, ul, ol, li, svg, [role]')) return false;

  const imgs = Array.from(el.querySelectorAll<HTMLImageElement>('img'));
  if (imgs.length === 0) return false;
  if (imgs.some((img) => !isEmojiImage(img))) return false;

  // Match either `<span dir="auto">Name <span><img alt="🏳️‍🌈"/></span></span>`
  // or a `<div>` with direct text + emoji spans (never an outer multi-line wrapper)
  if (el.tagName === 'SPAN') return true;
  return hasDirectNonWhitespaceText(el);
}

function collectRowTextEntries(
  anchor: HTMLAnchorElement,
): Array<{ el: HTMLElement; text: string }> {
  const nodes = Array.from(anchor.querySelectorAll<HTMLElement>('span, div'));
  const consumed: HTMLElement[] = [];
  const entries: Array<{ el: HTMLElement; text: string }> = [];

  for (const el of nodes) {
    if (consumed.some((parent) => parent.contains(el))) continue;

    if (el.children.length === 0 || isAtomicEmojiTextRun(el)) {
      const text = readTextWithEmojis(el).replace(/\s+/g, ' ').trim();
      if (text.length > 0) {
        consumed.push(el);
        entries.push({ el, text });
      }
    }
  }

  return entries;
}

export function extractRailRowPreview(anchor: HTMLAnchorElement): RailRowPreview {
  let isOnline = false;
  let isUnread = false;

  const ariaNodes = [anchor, ...Array.from(anchor.querySelectorAll<HTMLElement>('[aria-label]'))];
  for (const node of ariaNodes) {
    const lbl = node.getAttribute('aria-label') ?? '';
    if (!lbl) continue;
    if (/đang hoạt động|active now/i.test(lbl)) {
      isOnline = true;
    }
    if (/chưa đọc|unread/i.test(lbl)) {
      isUnread = true;
    }
  }

  const leaves = collectRowTextEntries(anchor);

  let name = '';
  let nameEl: HTMLElement | null = null;
  const snippetParts: string[] = [];

  for (const { el, text } of leaves) {
    if (ONLINE_RX.test(text)) {
      isOnline = true;
      continue;
    }
    if (STATUS_SKIP_RX.test(text) || PUNCT_ONLY_RX.test(text)) {
      continue;
    }
    if (!name) {
      name = text;
      nameEl = el;
      continue;
    }
    if (text === name) continue;
    if (!snippetParts.includes(text) && snippetParts.length < 2) {
      snippetParts.push(text);
    }
  }

  if (!isUnread && nameEl) {
    const weight = window.getComputedStyle(nameEl).fontWeight;
    const numeric = Number.parseInt(weight, 10);
    if (weight === 'bold' || (Number.isFinite(numeric) && numeric >= 600)) {
      isUnread = true;
    }
  }

  const snippet = snippetParts
    .join(' · ')
    .replace(/\s*·\s*·\s*/g, ' · ')
    .trim();

  return { name, snippet, isOnline, isUnread };
}

export function createRailTooltipController(
  doc: Document,
  options: RailTooltipOptions,
): RailTooltipController {
  let started = false;
  let tooltipEl: HTMLDivElement | null = null;
  let onlineDotEl: HTMLSpanElement | null = null;
  let nameEl: HTMLSpanElement | null = null;
  let unreadDotEl: HTMLSpanElement | null = null;
  let snippetEl: HTMLDivElement | null = null;
  let activeTarget: HTMLElement | null = null;

  const isCollapsedAndSettled = (): boolean => {
    const root = doc.documentElement;
    if (!root) return false;
    if (root.getAttribute('data-mui-left-collapsed') !== 'true') return false;
    const anim = root.getAttribute('data-mui-left-anim');
    return !anim || anim === 'idle';
  };

  const ensureTooltipDom = (): HTMLDivElement => {
    if (tooltipEl && tooltipEl.isConnected) return tooltipEl;

    doc.getElementById(RAIL_TOOLTIP_ID)?.remove();

    const el = doc.createElement('div');
    el.id = RAIL_TOOLTIP_ID;
    el.setAttribute('role', 'tooltip');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('data-visible', 'false');

    const titleRow = doc.createElement('div');
    titleRow.className = 'mui-rt-title-row';

    const online = doc.createElement('span');
    online.className = 'mui-rt-online';
    online.hidden = true;

    const name = doc.createElement('span');
    name.className = 'mui-rt-name';

    const unread = doc.createElement('span');
    unread.className = 'mui-rt-unread';
    unread.hidden = true;

    titleRow.appendChild(online);
    titleRow.appendChild(name);
    titleRow.appendChild(unread);

    const snippet = doc.createElement('div');
    snippet.className = 'mui-rt-snippet';
    snippet.hidden = true;

    el.appendChild(titleRow);
    el.appendChild(snippet);

    (doc.body ?? doc.documentElement)?.appendChild(el);

    tooltipEl = el;
    onlineDotEl = online;
    nameEl = name;
    unreadDotEl = unread;
    snippetEl = snippet;
    return el;
  };

  const hide = (): void => {
    activeTarget = null;
    if (!tooltipEl) return;
    tooltipEl.setAttribute('data-visible', 'false');
    tooltipEl.setAttribute('aria-hidden', 'true');
  };

  const showForTarget = (target: HTMLElement, nav: HTMLElement, preview: RailRowPreview): void => {
    if (!preview.name) {
      hide();
      return;
    }

    const tip = ensureTooltipDom();
    activeTarget = target;

    if (nameEl) nameEl.textContent = preview.name;
    if (onlineDotEl) onlineDotEl.hidden = !preview.isOnline;
    if (unreadDotEl) unreadDotEl.hidden = !preview.isUnread;
    if (snippetEl) {
      if (preview.snippet) {
        snippetEl.textContent = preview.snippet;
        snippetEl.hidden = false;
      } else {
        snippetEl.textContent = '';
        snippetEl.hidden = true;
      }
    }

    const navRect = nav.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const anchorRight = navRect.right > 0 ? navRect.right : targetRect.right;
    const leftPx = Math.round(anchorRight + 10);
    const viewportH = doc.documentElement?.clientHeight || window.innerHeight || 800;
    const rawTop = Math.round(targetRect.top + targetRect.height / 2);
    const clampedTop = Math.min(Math.max(28, rawTop), Math.max(28, viewportH - 28));

    tip.style.left = `${leftPx}px`;
    tip.style.top = `${clampedTop}px`;
    tip.setAttribute('data-visible', 'true');
    tip.setAttribute('aria-hidden', 'false');
  };

  const resolveHoverTarget = (
    rawTarget: EventTarget | null,
  ): { target: HTMLElement; nav: HTMLElement; preview: RailRowPreview } | null => {
    if (!(rawTarget instanceof Element)) return null;
    const nav = rawTarget.closest<HTMLElement>(
      '[data-mui-left-surface="true"], [role="navigation"]',
    );
    // messenger.com's icon column has its own labels
    if (!nav || isInboxSwitcher(nav)) return null;

    // 1. Conversation row avatar
    const anchor = rawTarget.closest<HTMLAnchorElement>(threadLinkSelector());
    if (anchor && nav.contains(anchor)) {
      const card = anchor.closest<HTMLElement>('[data-mui-chat-card="true"]') ?? anchor;
      return { target: card, nav, preview: extractRailRowPreview(anchor) };
    }

    // 2. Collapsed search pill button
    const searchWrap = rawTarget.closest<HTMLElement>('[data-mui-left-search-wrap="true"]');
    if (searchWrap && nav.contains(searchWrap)) {
      const input = searchWrap.querySelector<HTMLInputElement>('input');
      const label =
        input?.getAttribute('placeholder') ||
        input?.getAttribute('aria-label') ||
        'Tìm kiếm trên Messenger';
      return {
        target: searchWrap,
        nav,
        preview: { name: label, snippet: '', isOnline: false, isUnread: false },
      };
    }

    // 3. Collapsed expand button ("Đoạn chat" / "Chats")
    const heading = rawTarget.closest<HTMLElement>('[data-mui-chats-heading="true"]');
    if (heading && nav.contains(heading)) {
      const isEnglish = /^chats$/i.test(heading.textContent?.trim() ?? '');
      return {
        target: heading,
        nav,
        preview: {
          name: isEnglish ? 'Expand chats' : 'Mở rộng đoạn chat',
          snippet: '',
          isOnline: false,
          isUnread: false,
        },
      };
    }

    return null;
  };

  const onMouseOver = (event: MouseEvent): void => {
    if (!options.isEnabled() || !isCollapsedAndSettled()) {
      hide();
      return;
    }

    const resolved = resolveHoverTarget(event.target);
    if (!resolved) {
      if (activeTarget) hide();
      return;
    }

    showForTarget(resolved.target, resolved.nav, resolved.preview);
  };

  const onMouseOut = (event: MouseEvent): void => {
    if (!activeTarget) return;
    const related = event.relatedTarget as Node | null;
    if (related && activeTarget.contains(related)) return;
    const nextResolved = resolveHoverTarget(related);
    if (!nextResolved) {
      hide();
    }
  };

  const onDismiss = (): void => {
    if (activeTarget) hide();
  };

  return {
    start() {
      if (started) return;
      started = true;
      doc.addEventListener('mouseover', onMouseOver, true);
      doc.addEventListener('mouseout', onMouseOut, true);
      doc.addEventListener('pointerdown', onDismiss, true);
      doc.addEventListener('contextmenu', onDismiss, true);
      doc.addEventListener('scroll', onDismiss, true);
      window.addEventListener('blur', onDismiss);
    },

    sync() {
      if (!options.isEnabled() || !isCollapsedAndSettled()) {
        hide();
      } else if (activeTarget && !activeTarget.isConnected) {
        hide();
      }
    },

    hide,

    destroy() {
      if (started) {
        doc.removeEventListener('mouseover', onMouseOver, true);
        doc.removeEventListener('mouseout', onMouseOut, true);
        doc.removeEventListener('pointerdown', onDismiss, true);
        doc.removeEventListener('contextmenu', onDismiss, true);
        doc.removeEventListener('scroll', onDismiss, true);
        window.removeEventListener('blur', onDismiss);
        started = false;
      }
      activeTarget = null;
      tooltipEl?.remove();
      tooltipEl = null;
      onlineDotEl = null;
      nameEl = null;
      unreadDotEl = null;
      snippetEl = null;
    },
  };
}
