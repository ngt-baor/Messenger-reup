// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { createStickerStore, type StickerRecord, type StickerStore } from '../../shared/stickerStore';
import { isExtensionGone } from '../../shared/extensionContext';
import { findChatComposer } from './instantTypeController';
import { armStickerSwap } from '../content/stickerBridge';
import { encodeChatPicture, type EncodedSticker } from '../../shared/stickerImage';
import {
  createDefaultEditorDeps,
  createStickerEditor,
  STICKER_EDITOR_STYLES,
  type StickerEditor,
  type StickerEditorDeps,
} from './stickerEditor';
import { plusIconSvg, stickerLibraryIconSvg } from './stickerIcon';
import type { BackgroundRemoval } from '../bgremoval/client';

export interface StickerPickerOptions {
  isEnabled: () => boolean;
  /** Defaults to the IndexedDB store. Tests pass the in-memory one. */
  store?: StickerStore;
  /** In encrypted chats, send as a real sticker instead of a picture. Defaults to on. */
  isRealStickerEnabled?: () => boolean;
  /** Makes the small picture that goes out in chats without real stickers. Tests pass a stub. */
  encodeChatPicture?: (source: Blob) => Promise<Blob | null>;
  /** Decoding, encoding and drawing for the editor. Tests pass stubs because jsdom has no canvas. */
  editor?: StickerEditorDeps;
  /** Takes a picture's background off with the AI model. Without it the editor has no such row. */
  backgroundRemoval?: BackgroundRemoval;
}

export interface StickerPickerController {
  start: () => void;
  /** Re-reads the enabled switch and the DOM. Call after settings change. */
  sync: () => void;
  destroy: () => void;
}

export const STICKER_STYLE_ID = 'mui-sticker-styles';
export const STICKER_TAB_ATTR = 'data-mui-sticker-tab';
export const STICKER_PANEL_ATTR = 'data-mui-sticker-panel';
export const STICKER_HIDDEN_ATTR = 'data-mui-sticker-hidden';
const STICKER_DIM_ATTR = 'data-mui-sticker-dim';

/** Label of the composer's sticker button, in the languages the rest of the extension knows. */
export const STICKER_BUTTON_LABEL_RX =
  /(nhÃ£n dÃ¡n|sticker|pegatina|autocollant|aufkleber|figurinha|adesivo|stiker)/i;
const SEND_BUTTON_LABEL_RX = /nháº¥n enter Ä‘á»ƒ gá»­i|press enter to send/i;

const SESSION_MS = 8000;
const SYNC_DELAY_MS = 30;
const SEND_POLL_MS = 120;
const SEND_WAIT_MS = 5000;
const DEFAULT_PANEL_HEIGHT = 300;

const TEXT = {
  vi: {
    tab: 'Sticker cá»§a báº¡n',
    add: 'ThÃªm sticker',
    send: 'Gá»­i sticker',
    remove: 'XÃ³a sticker',
    removeConfirm: 'XÃ³a?',
    empty: 'ChÆ°a cÃ³ sticker nÃ o. Báº¥m dáº¥u + Ä‘á»ƒ thÃªm áº£nh.',
    failed: 'KhÃ´ng má»Ÿ Ä‘Æ°á»£c áº£nh nÃ y.',
    noComposer: 'HÃ£y má»Ÿ má»™t cuá»™c trÃ² chuyá»‡n trÆ°á»›c.',
    staged: 'Sticker Ä‘Ã£ vÃ o Ã´ soáº¡n tin, nháº¥n Enter Ä‘á»ƒ gá»­i.',
    unsupported: 'TrÃ¬nh duyá»‡t nÃ y khÃ´ng cho gá»­i áº£nh vÃ o Ã´ soáº¡n tin.',
    storageFailed: 'KhÃ´ng lÆ°u Ä‘Æ°á»£c sticker.',
    stickerFailed: 'KhÃ´ng gá»­i Ä‘Æ°á»£c sticker.',
    pictureChat: 'Cuá»™c trÃ² chuyá»‡n nÃ y khÃ´ng mÃ£ hÃ³a Ä‘áº§u cuá»‘i nÃªn sticker Ä‘Æ°á»£c gá»­i dáº¡ng áº£nh.',
    reload: 'Tiá»‡n Ã­ch vá»«a Ä‘Æ°á»£c cáº­p nháº­t. Táº£i láº¡i trang Ä‘á»ƒ dÃ¹ng sticker.',
  },
  en: {
    tab: 'Your stickers',
    add: 'Add sticker',
    send: 'Send sticker',
    remove: 'Delete sticker',
    removeConfirm: 'Delete?',
    empty: 'No stickers yet. Tap + to add a picture.',
    failed: "Couldn't open that picture.",
    noComposer: 'Open a conversation first.',
    staged: 'Sticker is in the message box, press Enter to send.',
    unsupported: "This browser can't put pictures in the message box.",
    storageFailed: "Couldn't save the sticker.",
    stickerFailed: "Couldn't send the sticker.",
    pictureChat: 'This chat is not end-to-end encrypted, so stickers are sent as pictures.',
    reload: 'The extension was updated. Reload this page to use your stickers.',
  },
} as const;

type Strings = (typeof TEXT)['vi'] | (typeof TEXT)['en'];

export const STICKER_STYLES = `
[${STICKER_HIDDEN_ATTR}] { display: none !important; }

[${STICKER_TAB_ATTR}] {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  align-items: flex-start;
  justify-content: center;
  vertical-align: top;
  box-sizing: border-box;
  /* Measured from a real pack tab when the tab is mounted; these are the fallbacks. */
  width: var(--mui-st-w, 40px);
  height: var(--mui-st-h, 40px);
  padding: 0;
  cursor: pointer;
  color: var(--secondary-icon, #b0b3b8);
  outline: none;
  transition: color 0.12s ease;
}
[${STICKER_TAB_ATTR}] .mui-st-tabicon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: var(--mui-st-vh, 100%);
}
[${STICKER_TAB_ATTR}]:hover { color: var(--primary-icon, #e4e6eb); }
[${STICKER_TAB_ATTR}]:focus-visible { box-shadow: inset 0 0 0 2px var(--accent, #0866ff); border-radius: 8px; }
[${STICKER_TAB_ATTR}][aria-selected="true"] { color: var(--primary-icon, #e4e6eb); }
[${STICKER_TAB_ATTR}][aria-selected="true"]::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: calc(var(--mui-st-vh, 100%) - 3px);
  height: 3px;
  border-radius: 3px 3px 0 0;
  background: var(--accent, #0866ff);
}
[${STICKER_DIM_ATTR}] { opacity: 0.45; }

[${STICKER_PANEL_ATTR}] {
  box-sizing: border-box;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  padding: 6px 10px 10px;
  color: var(--primary-text, inherit);
}
[${STICKER_PANEL_ATTR}][data-dragging="true"] { outline: 2px dashed var(--accent, #0866ff); outline-offset: -4px; }

.mui-st-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.mui-st-add,
.mui-st-cell {
  position: relative;
  aspect-ratio: 1 / 1;
  min-width: 0;
  border-radius: 12px;
}
.mui-st-add {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  padding: 0;
  cursor: pointer;
  color: var(--primary-icon, #e4e6eb);
  background: var(--secondary-button-background, rgba(128, 128, 128, 0.24));
  transition: background-color 0.12s ease;
}
.mui-st-add:hover { background: var(--hover-overlay, rgba(128, 128, 128, 0.34)); }
.mui-st-item {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: 6px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  cursor: pointer;
  transition: background-color 0.12s ease;
}
.mui-st-item:hover { background: var(--hover-overlay, rgba(128, 128, 128, 0.2)); }
.mui-st-item img {
  display: block;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  pointer-events: none;
}
.mui-st-add:focus-visible,
.mui-st-item:focus-visible,
.mui-st-del:focus-visible { outline: 2px solid var(--accent, #0866ff); outline-offset: -2px; }
.mui-st-del {
  position: absolute;
  top: 3px;
  right: 3px;
  display: none;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 11px;
  background: rgba(0, 0, 0, 0.66);
  color: #fff;
  font: 600 12px/1 system-ui, sans-serif;
  cursor: pointer;
}
.mui-st-cell:hover .mui-st-del,
.mui-st-cell:focus-within .mui-st-del { display: inline-flex; }
.mui-st-del[data-armed="true"] { padding: 0 8px; background: #e41e3f; }
.mui-st-hint {
  margin: 10px 0 0;
  text-align: center;
  font-size: 12px;
  line-height: 1.3;
  color: var(--secondary-text, #8a8d91);
}
.mui-st-empty,
.mui-st-status {
  margin: 12px 0 0;
  text-align: center;
  font-size: 13px;
  line-height: 1.3;
  color: var(--secondary-text, #8a8d91);
}
.mui-st-status:empty { display: none; }

html[data-mui-more-anim="off"] [${STICKER_TAB_ATTR}],
html[data-mui-more-anim="off"] .mui-st-add,
html[data-mui-more-anim="off"] .mui-st-item { transition: none !important; }
`;

const ALL_STYLES = STICKER_STYLES + STICKER_EDITOR_STYLES;

function strings(doc: Document): Strings {
  const lang = (doc.documentElement?.lang || '').toLowerCase();
  return lang.startsWith('vi') ? TEXT.vi : TEXT.en;
}

function isButtonLike(el: Element): boolean {
  return el.tagName === 'BUTTON' || el.getAttribute('role') === 'button';
}

/** Finds the composer's sticker button from a click target, or null. */
export function findStickerButtonFromTarget(
  doc: Document,
  target: EventTarget | null,
): HTMLElement | null {
  let curr = target instanceof Element ? target : null;
  while (curr && curr !== doc.body && curr !== doc.documentElement) {
    if (isButtonLike(curr)) {
      const label = curr.getAttribute('aria-label') ?? curr.getAttribute('title') ?? '';
      if (label && STICKER_BUTTON_LABEL_RX.test(label) && curr.closest('[role="main"]')) {
        return curr as HTMLElement;
      }
    }
    curr = curr.parentElement;
  }
  return null;
}

function nativeTabs(list: Element): HTMLElement[] {
  return Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]')).filter(
    (t) => !t.hasAttribute(STICKER_TAB_ATTR),
  );
}

function looksLikeStickerBody(el: Element): boolean {
  return (
    el.querySelectorAll('img').length >= 3 ||
    el.querySelector('[role="grid"], [role="listbox"], [role="tabpanel"]') !== null
  );
}

/** Walks up from the tab row to the element whose next sibling is the grid of stickers. */
function findHeader(doc: Document, tablist: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = tablist;
  for (let depth = 0; depth < 6 && node && node !== doc.body; depth++) {
    const next: Element | null = node.nextElementSibling;
    if (next && !next.hasAttribute(STICKER_PANEL_ATTR) && looksLikeStickerBody(next)) return node;
    node = node.parentElement;
  }
  return null;
}

function rectOf(el: Element): DOMRect | null {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

interface PickerSpot {
  tablist: HTMLElement;
  header: HTMLElement;
}

/** The row of sticker packs inside the open picker, or null. */
export function findStickerPickerSpot(
  doc: Document,
  anchor: HTMLElement | null,
): PickerSpot | null {
  const lists = new Set<HTMLElement>(doc.querySelectorAll<HTMLElement>('[role="tablist"]'));
  // Some builds drop the tablist role and leave bare tabs: treat their shared parent as the row.
  for (const tab of doc.querySelectorAll<HTMLElement>('[role="tab"]')) {
    const parent = tab.parentElement;
    if (parent && !parent.closest('[role="tablist"]')) lists.add(parent);
  }
  const anchorRect = anchor ? rectOf(anchor) : null;

  for (const list of lists) {
    if (list.closest('[role="navigation"], [role="banner"]')) continue;
    if (nativeTabs(list).length === 0) continue;
    const rect = rectOf(list);
    // The sticker picker opens above the composer; a tab row below the button is some other widget.
    if (anchorRect && rect && rect.bottom > anchorRect.top + 12) continue;
    const header = findHeader(doc, list);
    if (header) return { tablist: list, header };
  }
  return null;
}

function createFileTransfer(win: Window & typeof globalThis, file: File): DataTransfer | null {
  const Ctor = (win as unknown as { DataTransfer?: typeof DataTransfer }).DataTransfer;
  if (!Ctor) return null;
  try {
    const transfer = new Ctor();
    transfer.items.add(file);
    return transfer;
  } catch {
    return null;
  }
}

function createPasteEvent(win: Window & typeof globalThis, transfer: DataTransfer): Event {
  const Clip = (win as unknown as { ClipboardEvent?: typeof ClipboardEvent }).ClipboardEvent;
  if (Clip) {
    try {
      const event = new Clip('paste', { bubbles: true, cancelable: true, clipboardData: transfer });
      if (event.clipboardData) return event;
    } catch {
      // fall through to the plain event
    }
  }
  const event = new win.Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: transfer });
  return event;
}

/** Rounded whole pixels of a measured box, or null when the element is not laid out. */
function measure(el: Element | null | undefined): { w: number; h: number } | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { w: Math.round(r.width), h: Math.round(r.height) } : null;
}

const ICON_SIZE_DEFAULT = 20;

/** The icon holder: sized like the pictures on the neighbouring pack tabs. */
function buildTabIcon(tablist: HTMLElement): HTMLElement {
  const sample = nativeTabs(tablist).find((t) => t.querySelector('img'));
  const img = measure(sample?.querySelector('img'));
  const size = img ? Math.min(28, Math.max(16, Math.max(img.w, img.h))) : ICON_SIZE_DEFAULT;
  const holder = tablist.ownerDocument.createElement('span');
  holder.className = 'mui-st-tabicon';
  holder.innerHTML = stickerLibraryIconSvg(size);
  return holder;
}

interface TabSize {
  w: number;
  /** Height of a real pack tab (taller than the row shows). */
  h: number;
  /** Height of the part of the row that is actually visible. */
  vh: number;
}

/**
 * Messenger lays its pack tabs out itself (absolutely positioned, taller than the row it shows), so
 * measure a real tab and the visible row instead of guessing.
 */
function measureNeighbourTab(tablist: HTMLElement): TabSize | null {
  const tabs = nativeTabs(tablist);
  const sample = tabs.find((t) => t.querySelector('img')) ?? tabs[0];
  const box = measure(sample);
  if (!box) return null;
  const row = measure(tablist);
  return { w: box.w, h: box.h, vh: row ? Math.min(box.h, row.h) : box.h };
}

interface RowSpot {
  parent: HTMLElement;
  /** The child of `parent` that holds the pack tabs; the sticker tab goes right before it. */
  before: HTMLElement;
}

/**
 * The flex row that holds the pack tabs next to other controls (the "+" button). A tab placed in
 * that row before the pack tabs is the first one on screen, and Messenger re-flows its own tabs
 * around it. Null when the row cannot be recognised.
 */
function findRowSpot(doc: Document, tablist: HTMLElement, header: HTMLElement): RowSpot | null {
  const view = doc.defaultView;
  if (!view) return null;
  let node: HTMLElement = tablist;
  for (let depth = 0; depth < 6; depth++) {
    const parent = node.parentElement;
    if (!parent || parent === doc.body || !header.contains(parent)) return null;
    if (parent.children.length >= 2) {
      const style = view.getComputedStyle(parent);
      if (
        style.display.includes('flex') &&
        (!style.flexDirection || style.flexDirection.startsWith('row'))
      ) {
        return { parent, before: node };
      }
    }
    node = parent;
  }
  return null;
}

/** True when something in the tab's row sticks out past the row or past the picker. */
function rowOverflows(m: { tab: HTMLElement; header: HTMLElement }): boolean {
  const row = m.tab.parentElement;
  if (!row) return false;
  const rowBox = row.getBoundingClientRect();
  if (rowBox.width <= 0) return false;
  const popup = (m.header.closest('[role="dialog"]') ?? m.header).getBoundingClientRect();
  const limit = Math.min(rowBox.right, popup.width > 0 ? popup.right : rowBox.right) + 1;
  for (const child of Array.from(row.children)) {
    const box = child.getBoundingClientRect();
    if (box.width > 0 && box.right > limit) return true;
  }
  return false;
}

interface Mount {
  tablist: HTMLElement;
  header: HTMLElement;
  tab: HTMLElement;
  panel: HTMLElement | null;
  hidden: HTMLElement[];
  active: boolean;
  urls: string[];
  renderToken: number;
  editor: StickerEditor | null;
  /** Pictures waiting for their turn in the editor. */
  queue: File[];
  queueIndex: number;
  queueTotal: number;
  /** Shown under the grid once the queue is done (for example "couldn't open that picture"). */
  notice: string;
  removeArmed: { id: string; timer: ReturnType<typeof setTimeout> } | null;
  onListClick: (event: Event) => void;
  size: TabSize | null;
  rowSpot: RowSpot | null;
  /** The pack tabs' wrapper, narrowed by our tab's width, with what to put back. */
  shrunk: { el: HTMLElement; width: string; priority: string; flex: string } | null;
  timers: Array<ReturnType<typeof setTimeout>>;
}

export function createStickerPickerController(
  doc: Document,
  options: StickerPickerOptions,
): StickerPickerController {
  const win = doc.defaultView ?? window;
  const store = options.store ?? createStickerStore();
  const editorDeps = options.editor ?? createDefaultEditorDeps(doc);

  let started = false;
  let observer: MutationObserver | null = null;
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  const followUps = new Set<ReturnType<typeof setTimeout>>();
  let sessionUntil = 0;
  let anchor: HTMLElement | null = null;
  let mount: Mount | null = null;
  let sending = false;

  const styleEl = (): void => {
    let el = doc.getElementById(STICKER_STYLE_ID) as HTMLStyleElement | null;
    if (!el) {
      el = doc.createElement('style');
      el.id = STICKER_STYLE_ID;
      (doc.head ?? doc.documentElement).appendChild(el);
    }
    if (el.textContent !== ALL_STYLES) el.textContent = ALL_STYLES;
  };

  const setStatus = (text: string): void => {
    const el = mount?.panel?.querySelector('.mui-st-status');
    if (el) el.textContent = text;
  };

  const revokeUrls = (m: Mount): void => {
    for (const url of m.urls) URL.revokeObjectURL(url);
    m.urls = [];
  };

  // ---- sending ------------------------------------------------------------------------------

  const composerHasText = (composer: HTMLElement): boolean =>
    (composer.textContent ?? '').replace(/\u200b/g, '').trim().length > 0;

  const findSendButton = (): HTMLElement | null => {
    const main = doc.querySelector('[role="main"]');
    if (!main) return null;
    for (const el of main.querySelectorAll<HTMLElement>('[aria-label]')) {
      if (!isButtonLike(el)) continue;
      if (el.getAttribute('aria-disabled') === 'true') continue;
      if (SEND_BUTTON_LABEL_RX.test(el.getAttribute('aria-label') ?? '')) return el;
    }
    return null;
  };

  const waitAndClickSend = (): Promise<boolean> =>
    new Promise((resolve) => {
      const startedAt = Date.now();
      const tick = (): void => {
        const button = findSendButton();
        if (button) {
          button.click();
          resolve(true);
          return;
        }
        if (Date.now() - startedAt >= SEND_WAIT_MS) {
          resolve(false);
          return;
        }
        setTimeout(tick, SEND_POLL_MS);
      };
      setTimeout(tick, SEND_POLL_MS);
    });

  const isEncryptedThread = (): boolean => win.location.pathname.includes('/e2ee/');

  /** A sticker tile of the pack Messenger shows under ours: still in the page, only hidden. */
  const findNativeStickerTile = (m: Mount): HTMLElement | null => {
    for (const body of m.hidden) {
      for (const el of body.querySelectorAll<HTMLElement>('[role="button"][aria-label]')) {
        if (el.querySelector('img')) return el;
      }
    }
    return null;
  };

  /**
   * Sends the picture as a real sticker in an encrypted chat: arms the bridge so Messenger's own
   * download of a sticker is answered with our picture, then taps a native sticker. Returns true when
   * it took over the send, false when the caller should send a plain picture instead.
   */
  const sendAsRealSticker = async (record: StickerRecord): Promise<boolean> => {
    const m = mount;
    if (!m?.active) return false;
    if (!(options.isRealStickerEnabled?.() ?? true) || !isEncryptedThread()) return false;
    const tile = findNativeStickerTile(m);
    if (!tile) return false;
    const swap = await armStickerSwap(win, record.blob);
    if (!swap) return false;
    tile.click();
    if (await swap.swapped) {
      setStatus('');
    } else {
      swap.cancel();
      setStatus(strings(doc).stickerFailed);
    }
    // The tap has happened, so never also paste the picture: that could send it twice.
    return true;
  };

  /** A small WebP keeps its transparency in chats; the original PNG is the fallback. */
  const makeChatPicture = async (blob: Blob): Promise<{ blob: Blob; ext: string }> => {
    try {
      const encode = options.encodeChatPicture ?? ((b: Blob) => encodeChatPicture(b, doc));
      const small = await encode(blob);
      if (small) return { blob: small, ext: 'webp' };
    } catch (error) {
      console.warn('[mui-plus] could not make the chat picture', error);
    }
    return { blob, ext: 'png' };
  };

  const sendSticker = async (record: StickerRecord): Promise<void> => {
    if (sending) return;
    const t = strings(doc);
    const composer = findChatComposer(doc);
    if (!composer) {
      setStatus(t.noComposer);
      return;
    }
    const hadText = composerHasText(composer);
    sending = true;
    try {
      if (await sendAsRealSticker(record)) return;
      const picture = await makeChatPicture(record.blob);
      const file = new win.File([picture.blob], `sticker-${record.id}.${picture.ext}`, {
        type: picture.blob.type || 'image/png',
        lastModified: Date.now(),
      });
      const transfer = createFileTransfer(win, file);
      if (!transfer) {
        setStatus(t.unsupported);
        return;
      }
      composer.focus();
      composer.dispatchEvent(createPasteEvent(win, transfer));
      // Never send somebody's half-typed sentence along with the sticker.
      const sent = hadText ? false : await waitAndClickSend();
      setStatus(sent ? '' : t.staged);
    } finally {
      sending = false;
    }
  };

  // ---- adding and removing ------------------------------------------------------------------

  const closeEditor = (m: Mount): void => {
    m.editor?.destroy();
    m.editor = null;
  };

  const finishQueue = (m: Mount): void => {
    closeEditor(m);
    m.queue = [];
    void renderPanel();
  };

  const openNextEditor = (m: Mount): void => {
    const panel = m.panel;
    if (!panel || mount !== m) return;
    const file = m.queue.shift();
    if (!file) {
      finishQueue(m);
      return;
    }
    closeEditor(m);
    m.queueIndex += 1;
    const editor = createStickerEditor(
      doc,
      {
        file,
        position: { index: m.queueIndex, total: m.queueTotal },
        backgroundRemoval: options.backgroundRemoval,
        onDone: (sticker) => void saveEdited(m, sticker),
        onCancel: () => finishQueue(m),
        onError: (error) => {
          console.warn('[mui] picture could not be opened', error);
          m.notice = strings(doc).failed;
          openNextEditor(m);
        },
      },
      editorDeps,
    );
    m.editor = editor;
    // A dialog in the middle of the page, not inside the small pop-up.
    (doc.body ?? doc.documentElement).appendChild(editor.element);
  };

  async function saveEdited(m: Mount, sticker: EncodedSticker): Promise<void> {
    try {
      await store.add(sticker);
    } catch (error) {
      if (!isExtensionGone()) console.warn('[mui] sticker could not be saved', error);
      m.notice = strings(doc).storageFailed;
      finishQueue(m);
      return;
    }
    if (mount !== m) return;
    openNextEditor(m);
  }

  /** Opens the editor dialog for each picked picture in turn. */
  const addFiles = (files: File[]): void => {
    const m = mount;
    if (!m?.active || !m.panel) return;
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) return;
    const busy = m.editor !== null;
    if (!busy) {
      m.queueIndex = 0;
      m.queueTotal = 0;
      m.notice = '';
    }
    m.queue.push(...images);
    m.queueTotal += images.length;
    if (busy) m.editor?.setPosition({ index: m.queueIndex, total: m.queueTotal });
    else openNextEditor(m);
  };

  const removeSticker = async (id: string): Promise<void> => {
    try {
      await store.remove(id);
    } catch (error) {
      if (!isExtensionGone()) console.warn('[mui] sticker could not be removed', error);
      setStatus(strings(doc).storageFailed);
    }
    if (mount?.active) await renderPanel();
  };

  // ---- panel --------------------------------------------------------------------------------

  const clearArmed = (m: Mount): void => {
    if (m.removeArmed) {
      clearTimeout(m.removeArmed.timer);
      m.removeArmed = null;
    }
  };

  async function renderPanel(): Promise<void> {
    const m = mount;
    if (!m?.panel || m.editor) return;
    const token = ++m.renderToken;
    const t = strings(doc);
    let records: StickerRecord[] = [];
    try {
      records = await store.list();
    } catch (error) {
      // Not a fault to report: the panel says what to do
      if (!isExtensionGone()) console.warn('[mui] stickers could not be read', error);
    }
    if (mount !== m || !m.panel || token !== m.renderToken) return;

    const statusText = m.notice || (m.panel.querySelector('.mui-st-status')?.textContent ?? '');
    m.notice = '';
    revokeUrls(m);
    clearArmed(m);
    m.panel.textContent = '';

    if (isExtensionGone()) {
      const notice = doc.createElement('p');
      notice.className = 'mui-st-empty';
      notice.textContent = t.reload;
      m.panel.appendChild(notice);
      return;
    }

    const grid = doc.createElement('div');
    grid.className = 'mui-st-grid';

    const add = doc.createElement('button');
    add.type = 'button';
    add.className = 'mui-st-add';
    add.setAttribute('aria-label', t.add);
    add.title = t.add;
    add.innerHTML = plusIconSvg(32);
    grid.appendChild(add);

    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.hidden = true;
    input.setAttribute('data-mui-sticker-input', 'true');
    add.addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      const picked = Array.from(input.files ?? []);
      input.value = '';
      addFiles(picked);
    });

    for (const record of records) {
      const cell = doc.createElement('div');
      cell.className = 'mui-st-cell';

      const item = doc.createElement('button');
      item.type = 'button';
      item.className = 'mui-st-item';
      item.setAttribute('aria-label', t.send);
      item.title = t.send;
      const img = doc.createElement('img');
      const url = URL.createObjectURL(record.blob);
      m.urls.push(url);
      img.src = url;
      img.alt = '';
      img.draggable = false;
      item.appendChild(img);
      item.addEventListener('click', () => void sendSticker(record));

      const del = doc.createElement('button');
      del.type = 'button';
      del.className = 'mui-st-del';
      del.setAttribute('aria-label', t.remove);
      del.title = t.remove;
      del.textContent = 'Ã—';
      del.addEventListener('click', (event) => {
        event.stopPropagation();
        if (m.removeArmed?.id === record.id) {
          clearArmed(m);
          void removeSticker(record.id);
          return;
        }
        clearArmed(m);
        for (const other of grid.querySelectorAll('.mui-st-del[data-armed="true"]')) {
          other.removeAttribute('data-armed');
          other.textContent = 'Ã—';
        }
        del.setAttribute('data-armed', 'true');
        del.textContent = t.removeConfirm;
        m.removeArmed = {
          id: record.id,
          timer: setTimeout(() => {
            del.removeAttribute('data-armed');
            del.textContent = 'Ã—';
            m.removeArmed = null;
          }, 2000),
        };
      });

      cell.append(item, del);
      grid.appendChild(cell);
    }

    m.panel.appendChild(grid);
    m.panel.appendChild(input);
    if (!isEncryptedThread()) {
      const hint = doc.createElement('p');
      hint.className = 'mui-st-hint';
      hint.textContent = t.pictureChat;
      m.panel.appendChild(hint);
    }
    if (records.length === 0) {
      const empty = doc.createElement('p');
      empty.className = 'mui-st-empty';
      empty.textContent = t.empty;
      m.panel.appendChild(empty);
    }
    const status = doc.createElement('p');
    status.className = 'mui-st-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = statusText;
    m.panel.appendChild(status);
  }

  const buildPanel = (m: Mount, height: number): HTMLElement => {
    const panel = doc.createElement('div');
    panel.setAttribute(STICKER_PANEL_ATTR, 'true');
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-label', strings(doc).tab);
    panel.style.height = `${height}px`;
    panel.addEventListener('dragover', (event) => {
      if (!event.dataTransfer?.types?.includes('Files')) return;
      event.preventDefault();
      panel.setAttribute('data-dragging', 'true');
    });
    panel.addEventListener('dragleave', () => panel.removeAttribute('data-dragging'));
    panel.addEventListener('drop', (event) => {
      panel.removeAttribute('data-dragging');
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      event.preventDefault();
      addFiles(files);
    });
    m.panel = panel;
    return panel;
  };

  // ---- tab and mount ------------------------------------------------------------------------

  const siblingsAfter = (header: HTMLElement, panel: HTMLElement | null): HTMLElement[] => {
    const out: HTMLElement[] = [];
    for (let el = header.nextElementSibling; el; el = el.nextElementSibling) {
      if (el !== panel && el instanceof HTMLElement) out.push(el);
    }
    return out;
  };

  const activate = (m: Mount): void => {
    if (m.active) return;
    const body = siblingsAfter(m.header, m.panel);
    const measured = body[0]?.getBoundingClientRect().height ?? 0;
    const height =
      measured > 0 ? Math.min(560, Math.max(200, Math.round(measured))) : DEFAULT_PANEL_HEIGHT;
    for (const el of body) el.setAttribute(STICKER_HIDDEN_ATTR, 'true');
    m.hidden = body;
    const panel = m.panel ?? buildPanel(m, height);
    if (!panel.isConnected) m.header.insertAdjacentElement('afterend', panel);
    m.active = true;
    m.tab.setAttribute('aria-selected', 'true');
    for (const tab of nativeTabs(m.tablist)) {
      if (tab.getAttribute('aria-selected') === 'true') tab.setAttribute(STICKER_DIM_ATTR, 'true');
    }
    void renderPanel();
  };

  const deactivate = (m: Mount): void => {
    if (!m.active) return;
    m.active = false;
    for (const el of m.hidden) el.removeAttribute(STICKER_HIDDEN_ATTR);
    m.hidden = [];
    closeEditor(m);
    m.queue = [];
    m.panel?.remove();
    m.panel = null;
    clearArmed(m);
    revokeUrls(m);
    m.renderToken++;
    m.tab.setAttribute('aria-selected', 'false');
    for (const el of m.tablist.querySelectorAll(`[${STICKER_DIM_ATTR}]`)) {
      el.removeAttribute(STICKER_DIM_ATTR);
    }
  };

  /** Writes the measured size on the tab. In the row it is as tall as the visible row. */
  const applySize = (m: Mount): void => {
    if (!m.size) return;
    const inRow = m.rowSpot !== null;
    m.tab.style.setProperty('--mui-st-w', `${m.size.w}px`);
    m.tab.style.setProperty('--mui-st-h', `${inRow ? m.size.vh : m.size.h}px`);
    m.tab.style.setProperty('--mui-st-vh', `${m.size.vh}px`);
  };

  const insertTab = (m: Mount): void => {
    const spot = m.rowSpot;
    if (spot && spot.before.isConnected && spot.before.parentElement === spot.parent) {
      spot.parent.insertBefore(m.tab, spot.before);
      return;
    }
    const first = nativeTabs(m.tablist)[0];
    const parent = first?.parentElement ?? m.tablist;
    parent.insertBefore(m.tab, first ?? null);
  };

  const restoreShrunk = (m: Mount): void => {
    const shrunk = m.shrunk;
    if (!shrunk) return;
    if (shrunk.width) shrunk.el.style.setProperty('width', shrunk.width, shrunk.priority);
    else shrunk.el.style.removeProperty('width');
    if (shrunk.flex) shrunk.el.style.setProperty('flex', shrunk.flex);
    else shrunk.el.style.removeProperty('flex');
    m.shrunk = null;
  };

  /**
   * If putting the tab first made the row overflow, first narrow the pack tabs by our tab's width (a
   * fixed-width list has a free slot we are taking), and if that is not enough go back to the free
   * slot inside the tab list.
   */
  const verifyPlacement = (m: Mount): void => {
    if (mount !== m || !m.rowSpot || !m.tab.isConnected) return;
    if (!rowOverflows(m)) return;
    const wrapper = m.rowSpot.before;
    const width = wrapper.getBoundingClientRect().width;
    if (!m.shrunk && m.size && width > m.size.w) {
      m.shrunk = {
        el: wrapper,
        width: wrapper.style.getPropertyValue('width'),
        priority: wrapper.style.getPropertyPriority('width'),
        flex: wrapper.style.getPropertyValue('flex'),
      };
      wrapper.style.setProperty('width', `${Math.round(width - m.size.w)}px`, 'important');
      wrapper.style.setProperty('flex', '0 0 auto');
      return;
    }
    restoreShrunk(m);
    m.rowSpot = null;
    applySize(m);
    insertTab(m);
  };

  const teardownMount = (): void => {
    const m = mount;
    if (!m) return;
    deactivate(m);
    m.tablist.removeEventListener('click', m.onListClick, true);
    for (const timer of m.timers) clearTimeout(timer);
    restoreShrunk(m);
    m.tab.remove();
    mount = null;
  };

  const mountAt = (spot: PickerSpot): void => {
    const t = strings(doc);
    const tab = doc.createElement('div');
    tab.setAttribute('role', 'tab');
    tab.setAttribute(STICKER_TAB_ATTR, 'true');
    tab.setAttribute('aria-selected', 'false');
    tab.setAttribute('aria-label', t.tab);
    tab.title = t.tab;
    tab.tabIndex = 0;
    tab.append(buildTabIcon(spot.tablist));
    const m: Mount = {
      tablist: spot.tablist,
      header: spot.header,
      tab,
      panel: null,
      hidden: [],
      active: false,
      urls: [],
      renderToken: 0,
      editor: null,
      queue: [],
      queueIndex: 0,
      queueTotal: 0,
      notice: '',
      removeArmed: null,
      onListClick: (event: Event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target || tab.contains(target)) return;
        if (target.closest('[role="tab"]')) deactivate(m);
      },
      size: measureNeighbourTab(spot.tablist),
      rowSpot: findRowSpot(doc, spot.tablist, spot.header),
      shrunk: null,
      timers: [],
    };
    mount = m;
    applySize(m);
    insertTab(m);
    // Messenger re-flows its tabs a moment after the new neighbour appears; check the result then.
    for (const delay of [150, 450, 900]) m.timers.push(setTimeout(() => verifyPlacement(m), delay));
    tab.addEventListener('click', () => (m.active ? deactivate(m) : activate(m)));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (m.active) deactivate(m);
      else activate(m);
    });
    spot.tablist.addEventListener('click', m.onListClick, true);
  };

  const runSync = (): void => {
    if (!started) return;
    if (!options.isEnabled()) {
      teardownMount();
      return;
    }
    if (mount) {
      if (!mount.header.isConnected || !mount.tablist.isConnected) {
        teardownMount();
        return;
      }
      // React may redraw the row and drop our tab: put it back.
      if (!mount.tab.isConnected) insertTab(mount);
      return;
    }
    if (Date.now() > sessionUntil) return;
    const spot = findStickerPickerSpot(doc, anchor);
    if (spot) mountAt(spot);
  };

  const scheduleSync = (): void => {
    if (!started) return;
    if (!mount && Date.now() > sessionUntil) return;
    if (syncTimer !== null) return;
    syncTimer = setTimeout(() => {
      syncTimer = null;
      runSync();
    }, SYNC_DELAY_MS);
  };

  const onClickCapture = (event: MouseEvent): void => {
    if (!options.isEnabled()) return;
    const button = findStickerButtonFromTarget(doc, event.target);
    if (!button) return;
    anchor = button;
    sessionUntil = Date.now() + SESSION_MS;
    // The picker mounts a moment after the click; check a few times in case no mutation is seen.
    for (const delay of [60, 200, 500, 1000]) {
      const id = setTimeout(() => {
        followUps.delete(id);
        runSync();
      }, delay);
      followUps.add(id);
    }
  };

  return {
    start() {
      if (started) return;
      started = true;
      styleEl();
      doc.addEventListener('click', onClickCapture, true);
      observer = new MutationObserver(scheduleSync);
      observer.observe(doc.body ?? doc.documentElement, { childList: true, subtree: true });
      runSync();
    },

    sync() {
      if (!started) return;
      runSync();
    },

    destroy() {
      if (!started) return;
      started = false;
      doc.removeEventListener('click', onClickCapture, true);
      observer?.disconnect();
      observer = null;
      if (syncTimer !== null) clearTimeout(syncTimer);
      syncTimer = null;
      for (const id of followUps) clearTimeout(id);
      followUps.clear();
      teardownMount();
      doc.getElementById(STICKER_STYLE_ID)?.remove();
      anchor = null;
      sessionUntil = 0;
    },
  };
}
