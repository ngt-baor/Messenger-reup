// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { isInboxSwitcher } from '../messenger/site';

/** On messenger.com's icon column: 'collapsed' (icons only) or 'expanded' (icons and names). */
export const SWITCHER_STATE_ATTR = 'data-mui-switcher';

/** The column is 44px folded and 240px open. */
const FOLDED_BELOW = 100;

export interface InboxSwitcherController {
  sync(): void;
  destroy(): void;
}

/** Says whether messenger.com's icon column is folded, which decides how its rows answer the pointer. */
export function createInboxSwitcherController(doc: Document): InboxSwitcherController {
  let nav: HTMLElement | null = null;
  let observer: ResizeObserver | null = null;

  const mark = (): void => {
    const width = nav?.getBoundingClientRect().width;
    if (!width) return;
    nav!.setAttribute(SWITCHER_STATE_ATTR, width < FOLDED_BELOW ? 'collapsed' : 'expanded');
  };

  const detach = (): void => {
    observer?.disconnect();
    observer = null;
    nav?.removeAttribute(SWITCHER_STATE_ATTR);
    nav = null;
  };

  const sync = (): void => {
    if (nav?.isConnected && isInboxSwitcher(nav)) return;
    const found = Array.from(doc.querySelectorAll<HTMLElement>('[role="navigation"]')).find(
      isInboxSwitcher,
    );
    detach();
    if (!found || typeof ResizeObserver === 'undefined') return;
    nav = found;
    observer = new ResizeObserver(mark);
    observer.observe(nav);
  };

  return { sync, destroy: detach };
}
