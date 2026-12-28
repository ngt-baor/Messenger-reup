// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

/** Messenger has two homes: under /messages on facebook.com, and at the root of messenger.com. */

export function isMessengerCom(hostname: string = window.location.hostname): boolean {
  return hostname === 'messenger.com' || hostname.endsWith('.messenger.com');
}

/** Where messenger.com shows conversations. Its sign-in, call and legal pages are not among them. */
export const MESSENGER_COM_ROUTE = /^\/(?:t|e2ee|c|new|marketplace|requests|archived)(?:\/|$)/;

// Requests, the archive and Marketplace keep their chats one level down, encrypted ones deeper still
const FACEBOOK_THREAD_LINKS = ['a[href*="/messages/"][href*="/t/"]', 'a[href*="/messages/c/"]'];
const MESSENGER_COM_THREAD_LINKS = [
  'a[href^="/t/"]:not([href="/t/"])',
  'a[href^="/e2ee/"][href*="/t/"]',
  'a[href^="/marketplace/t/"]',
  'a[href^="/requests/t/"]',
  'a[href^="/archived/t/"]',
  'a[href^="/c/"][href*="/t/"]',
];

/** Links to a conversation; `within` is a selector they have to sit inside. */
export function threadLinkSelector(within = ''): string {
  const links = isMessengerCom() ? MESSENGER_COM_THREAD_LINKS : FACEBOOK_THREAD_LINKS;
  return links.map((link) => (within ? `${within} ${link}` : link)).join(', ');
}

/** The path of the conversation a link or address points at, or '' when it is not one. */
export function threadPath(href: string): string {
  const folder = '(?:\\/e2ee)?(?:\\/(?:marketplace|requests|archived))?\\/t\\/[^/?#]+';
  const pattern = isMessengerCom()
    ? new RegExp(`^${folder}|^\\/c\\/[^/?#]+\\/t\\/[^/?#]+`)
    : new RegExp(`\\/messages${folder}`);
  return href.match(pattern)?.[0] ?? '';
}

/**
 * messenger.com's left-most column (Chats, Marketplace, Requests, Archive). It has the navigation
 * role like the chat list beside it, and when widened it even says "Chats".
 */
export function isInboxSwitcher(nav: Element): boolean {
  return (
    isMessengerCom() &&
    Boolean(nav.querySelector('a[href^="/requests"]')) &&
    Boolean(nav.querySelector('a[href^="/archived"]')) &&
    !nav.querySelector('[role="row"]')
  );
}
