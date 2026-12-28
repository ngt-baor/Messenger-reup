// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

/**
 * True in a content script that outlived its extension: after a reload or an update the old script
 * stays in the tab, but its runtime has no id and every call to the extension throws.
 */
export function isExtensionGone(): boolean {
  try {
    return typeof chrome !== 'undefined' && chrome.runtime !== undefined && !chrome.runtime.id;
  } catch {
    return true;
  }
}
