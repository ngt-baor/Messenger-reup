// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { isMessengerCom, MESSENGER_COM_ROUTE } from '../messenger/site';

export const ROUTE_BRIDGE_EVENT = 'mui-plus:route-change';

export function isMessengerMediaRoute(pathname: string): boolean {
  return (
    pathname === '/messenger_media' ||
    pathname.startsWith('/messenger_media/') ||
    pathname === '/messenger_video' ||
    pathname.startsWith('/messenger_video/')
  );
}

export function isMessagesRoute(pathname: string): boolean {
  if (isMessengerCom()) {
    return MESSENGER_COM_ROUTE.test(pathname) || isMessengerMediaRoute(pathname);
  }
  return (
    pathname === '/messages' || pathname.startsWith('/messages/') || isMessengerMediaRoute(pathname)
  );
}

export interface RouteGuardCallbacks {
  onEnter: (pathname: string) => void;
  onLeave: () => void;
  onRouteChange?: (pathname: string) => void;
  /**
   * True while Messenger's workspace is on screen. The extension then stays on whatever the address
   * says, because Facebook keeps Messenger under a post or photo dialog it opens over it.
   */
  isWorkspacePresent?: () => boolean;
}

export interface RouteGuard {
  start: () => void;
  stop: () => void;
  isActive: () => boolean;
}

/** Polls in a row without the workspace before an extension that stayed on for it lets go. */
const LEAVE_AFTER_MISSES = 3;

export function createRouteGuard(callbacks: RouteGuardCallbacks, pollMs = 250): RouteGuard {
  let started = false;
  let active = false;
  let lastPath = '';
  let origPushState: History['pushState'] | null = null;
  let origReplaceState: History['replaceState'] | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  let misses = 0;
  let lastOnRoute = false;

  const evaluate = (): void => {
    const currentPath = window.location.pathname;
    const pathChanged = currentPath !== lastPath || !started;
    lastPath = currentPath;

    const onRoute = isMessagesRoute(currentPath);
    let shouldBeActive = onRoute;
    if (!shouldBeActive && callbacks.isWorkspacePresent) {
      if (callbacks.isWorkspacePresent()) {
        misses = 0;
        shouldBeActive = true;
      } else if (active && !lastOnRoute && misses + 1 < LEAVE_AFTER_MISSES) {
        // Kept on only because the workspace was there. Facebook swaps parts of the page now and
        // then, so a moment's gap is not the end. Leaving a Messenger address is, at once.
        misses += 1;
        shouldBeActive = true;
      } else {
        misses = 0;
      }
    } else {
      misses = 0;
    }

    lastOnRoute = onRoute;

    if (shouldBeActive && !active) {
      active = true;
      callbacks.onEnter(currentPath);
    } else if (!shouldBeActive && active) {
      active = false;
      callbacks.onLeave();
    } else if (shouldBeActive && active && pathChanged) {
      callbacks.onRouteChange?.(currentPath);
    }
  };

  const onSignal = (): void => evaluate();

  return {
    start() {
      if (started) return;
      origPushState = window.history.pushState;
      origReplaceState = window.history.replaceState;

      window.history.pushState = function patchedPushState(...args) {
        const res = origPushState!.apply(this, args);
        evaluate();
        return res;
      };
      window.history.replaceState = function patchedReplaceState(...args) {
        const res = origReplaceState!.apply(this, args);
        evaluate();
        return res;
      };

      window.addEventListener('popstate', onSignal);
      window.addEventListener(ROUTE_BRIDGE_EVENT, onSignal);
      if (pollMs > 0) {
        pollTimer = setInterval(evaluate, pollMs);
      }

      lastPath = '';
      started = true;
      evaluate();
    },

    stop() {
      if (!started) return;
      if (origPushState) {
        window.history.pushState = origPushState;
        origPushState = null;
      }
      if (origReplaceState) {
        window.history.replaceState = origReplaceState;
        origReplaceState = null;
      }
      window.removeEventListener('popstate', onSignal);
      window.removeEventListener(ROUTE_BRIDGE_EVENT, onSignal);
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      started = false;
      active = false;
      misses = 0;
      lastOnRoute = false;
    },

    isActive() {
      return active;
    },
  };
}
