// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { installStickerBridge } from './stickerBridge';

(function installRouteBridge() {
  const EVENT_NAME = 'mui-plus:route-change';
  const FLAG = '__muiPlusRouteBridgeInstalled';
  const win = window as unknown as Record<string, unknown>;
  if (win[FLAG]) return;
  win[FLAG] = true;

  const notify = (): void => {
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  };

  const origPush = history.pushState;
  const origReplace = history.replaceState;

  history.pushState = function wrappedPush(...args) {
    const res = origPush.apply(this, args);
    notify();
    return res;
  };
  history.replaceState = function wrappedReplace(...args) {
    const res = origReplace.apply(this, args);
    notify();
    return res;
  };

  window.addEventListener('hashchange', notify);
  const nav = (window as unknown as { navigation?: EventTarget }).navigation;
  if (nav && typeof nav.addEventListener === 'function') {
    nav.addEventListener('navigatesuccess', notify);
  }
})();

installStickerBridge();
