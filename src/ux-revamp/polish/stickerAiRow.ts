// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { MODEL_DOWNLOAD_MB } from '../bgremoval/shared';
import { BackgroundRemovalFailure, type RemovalProgress } from '../bgremoval/client';
import { setSvgContent, sparkleIconSvg } from './stickerIcon';

/**
 * The row in the sticker editor that takes the background off the picture with the AI model. The
 * model is 44 MB and is downloaded once, only after the person agrees, so the row has four looks:
 * ready, asking for that agreement, working (with progress) and done (with undo).
 */

export interface AiRowOptions {
  doc: Document;
  /** True when the model is already on this device. */
  isReady: () => Promise<boolean>;
  /** Does the work. Reports progress and throws a BackgroundRemovalFailure when it cannot. */
  run: (download: boolean, onProgress: (progress: RemovalProgress) => void) => Promise<void>;
  /** Puts the plain-background result back. */
  undo: () => void;
  /** Tells the editor to lock or unlock its other controls while the model works. */
  onWorking: (working: boolean) => void;
  /** Says something to the person in the editor's status line. */
  say: (text: string) => void;
}

export interface AiRow {
  element: HTMLElement;
  /** Locks the row while the editor itself is busy or has no picture yet. */
  setDisabled: (disabled: boolean) => void;
  destroy: () => void;
}

export const AI_ROW_STYLES = `
.mui-se-ai {
  --se-ai-r: 12px;
  --se-ai-border: 1px;
  --se-ai-pad: 8px;
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  min-height: 46px;
  padding: var(--se-ai-pad) var(--se-ai-pad) var(--se-ai-pad) 12px;
  border: var(--se-ai-border) solid var(--se-line);
  border-radius: var(--se-ai-r);
  background: var(--se-btn);
  color: var(--se-text);
  overflow: hidden;
}
.mui-se-ai-icon { flex: none; display: inline-flex; color: var(--se-accent); }
.mui-se-ai-text { flex: 1; min-width: 0; font: 600 13px/1.3 system-ui, sans-serif; }
.mui-se-ai-text small { display: block; font-weight: 400; color: var(--se-sub); }
.mui-se-ai-actions { flex: none; display: flex; gap: 6px; }
.mui-se-ai-btn {
  box-sizing: border-box;
  height: 30px;
  padding: 0 12px;
  /* concentric with the row (its radius - its border - its padding), but never under half of it */
  border: 0;
  border-radius: max(
    calc(var(--se-ai-r) / 2),
    calc(var(--se-ai-r) - var(--se-ai-border) - var(--se-ai-pad))
  );
  background: var(--se-btn);
  color: var(--se-text);
  font: 600 13px/1 system-ui, sans-serif;
  cursor: pointer;
  transition: background-color 0.12s ease;
}
.mui-se-ai-btn:hover:not(:disabled) { background: var(--se-btn-hover); }
.mui-se-ai-btn[data-primary] { background: var(--se-accent); color: #fff; }
.mui-se-ai-btn[data-primary]:hover:not(:disabled) { background: var(--se-accent); filter: brightness(1.1); }
.mui-se-ai-btn:disabled { opacity: 0.5; cursor: default; }
.mui-se-ai-btn:focus-visible { outline: 2px solid var(--se-accent); outline-offset: 2px; }
.mui-se-ai-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: transparent; }
.mui-se-ai-fill { height: 100%; width: 0; background: var(--se-accent); transition: width 0.2s ease; }
html[data-mui-more-anim="off"] .mui-se-ai-btn,
html[data-mui-more-anim="off"] .mui-se-ai-fill { transition: none !important; }
`;

type State = 'ready' | 'asking' | 'working' | 'done';

function describe(error: unknown): string {
  if (error instanceof BackgroundRemovalFailure) {
    if (error.code === 'offline') {
      return 'Could not download the model. Check your connection and try again.';
    }
    if (error.code === 'needs-download') return 'The model has to be downloaded first.';
  }
  return 'Could not remove the background.';
}

export function createAiRow(options: AiRowOptions): AiRow {
  const { doc } = options;
  let state: State = 'ready';
  let disabled = false;
  let destroyed = false;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    return node;
  };
  const button = (label: string, primary = false): HTMLButtonElement => {
    const b = el('button', 'mui-se-ai-btn');
    b.type = 'button';
    b.textContent = label;
    if (primary) b.setAttribute('data-primary', '');
    return b;
  };

  const row = el('div', 'mui-se-ai');
  const icon = el('span', 'mui-se-ai-icon');
  setSvgContent(icon, sparkleIconSvg(20));
  const text = el('div', 'mui-se-ai-text');
  text.setAttribute('aria-live', 'polite');
  const actions = el('div', 'mui-se-ai-actions');
  const bar = el('div', 'mui-se-ai-bar');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', 'Background removal progress');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  const fill = el('div', 'mui-se-ai-fill');
  bar.appendChild(fill);
  row.append(icon, text, actions, bar);
  row.setAttribute('data-state', state);

  const setText = (title: string, detail?: string): void => {
    text.textContent = title;
    if (detail) {
      const small = el('small');
      small.textContent = detail;
      text.appendChild(small);
    }
  };

  const setProgress = (fraction: number | null): void => {
    bar.hidden = fraction === null;
    if (fraction === null) return;
    const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    fill.style.width = `${percent}%`;
    bar.setAttribute('aria-valuenow', String(percent));
  };

  const show = (next: State): void => {
    state = next;
    row.setAttribute('data-state', next);
    actions.textContent = '';
    setProgress(null);
    if (next === 'ready') {
      setText('Remove background', 'Uses an AI model that runs on your device');
      const go = button('Remove', true);
      go.setAttribute('data-act', 'remove');
      go.disabled = disabled;
      go.addEventListener('click', () => void start());
      actions.appendChild(go);
    } else if (next === 'asking') {
      setText(
        'Download the model first?',
        `${MODEL_DOWNLOAD_MB} MB, once. It stays on this device.`,
      );
      const yes = button('Download', true);
      yes.setAttribute('data-act', 'download');
      const no = button('Not now');
      no.setAttribute('data-act', 'not-now');
      yes.addEventListener('click', () => void work(true));
      no.addEventListener('click', () => show('ready'));
      actions.append(no, yes);
      yes.focus({ preventScroll: true });
    } else if (next === 'done') {
      setText('Background removed');
      const undo = button('Undo');
      undo.setAttribute('data-act', 'undo');
      undo.disabled = disabled;
      undo.addEventListener('click', () => {
        options.undo();
        show('ready');
      });
      actions.appendChild(undo);
    }
  };

  const start = async (): Promise<void> => {
    if (disabled || state !== 'ready') return;
    const ready = await options.isReady().catch(() => false);
    if (destroyed) return;
    if (ready) await work(false);
    else show('asking');
  };

  const work = async (download: boolean): Promise<void> => {
    show('working');
    setText(download ? 'Downloading the model…' : 'Removing the background…');
    setProgress(0);
    options.onWorking(true);
    options.say('');
    try {
      await options.run(download, (p) => {
        if (destroyed) return;
        if (p.phase === 'download') {
          const mb = Math.round(p.done / 1_000_000);
          setText('Downloading the model…', `${mb} of ${MODEL_DOWNLOAD_MB} MB`);
          setProgress(p.total > 0 ? p.done / p.total : 0);
        } else {
          setText('Removing the background…');
          setProgress(p.total > 0 ? p.done / p.total : 0);
        }
      });
      if (destroyed) return;
      show('done');
    } catch (error) {
      if (destroyed) return;
      show('ready');
      options.say(describe(error));
    } finally {
      if (!destroyed) options.onWorking(false);
    }
  };

  show('ready');

  return {
    element: row,
    setDisabled(next) {
      disabled = next;
      for (const b of actions.querySelectorAll<HTMLButtonElement>('button')) {
        if (state !== 'asking') b.disabled = next;
      }
    },
    destroy() {
      destroyed = true;
    },
  };
}
