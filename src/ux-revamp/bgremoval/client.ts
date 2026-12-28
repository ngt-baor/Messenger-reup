// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { blobToBase64, fromBase64 } from './base64';
import {
  BG_PORT_NAME,
  MSG_BG_ENSURE,
  type BgErrorCode,
  type BgEvent,
  type BgRequest,
} from './shared';

/** What the Messenger tab uses to take the background off a picture. */

export class BackgroundRemovalFailure extends Error {
  constructor(
    readonly code: BgErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'BackgroundRemovalFailure';
  }
}

export interface RemovalProgress {
  phase: 'download' | 'run';
  done: number;
  total: number;
}

export interface BackgroundRemoval {
  /** True when the model is already on this device, so no download has to be agreed to. */
  isReady: () => Promise<boolean>;
  /** The same picture as a PNG with a see-through background. */
  remove: (
    image: Blob,
    options: { download: boolean; onProgress?: (progress: RemovalProgress) => void },
  ) => Promise<Blob>;
}

type Runtime = Pick<typeof chrome.runtime, 'sendMessage' | 'connect'>;

export function createBackgroundRemoval(runtime: Runtime = chrome.runtime): BackgroundRemoval {
  // Electron native bridge via servicePreload -> Main -> Hidden BrowserWindow
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const electronBg = typeof window !== 'undefined' ? (window as any).messengerApp?.bgRemoval : null;
  if (electronBg) {
    return {
      async isReady() {
        try {
          const res = (await electronBg.status()) as { cached?: boolean };
          return !!res?.cached;
        } catch {
          return false;
        }
      },
      async remove(image, options) {
        const unsub = electronBg.onProgress
          ? electronBg.onProgress((p: RemovalProgress) => options.onProgress?.(p))
          : null;
        try {
          const base64 = await blobToBase64(image);
          const res = (await electronBg.run(base64, options.download)) as {
            ok?: boolean;
            image?: string;
            code?: BgErrorCode;
            message?: string;
          };
          if (!res?.ok || !res.image) {
            throw new BackgroundRemovalFailure(
              res?.code || 'failed',
              res?.message || 'The background remover failed',
            );
          }
          return fromBase64(res.image, 'image/png');
        } finally {
          if (typeof unsub === 'function') unsub();
        }
      },
    };
  }

  const ensurePage = async (): Promise<void> => {
    let answer: { ok?: boolean } | undefined;
    try {
      answer = (await runtime.sendMessage({ type: MSG_BG_ENSURE })) as { ok?: boolean } | undefined;
    } catch {
      answer = undefined;
    }
    if (!answer?.ok) {
      throw new BackgroundRemovalFailure('failed', 'The background remover could not start');
    }
  };

  /** One request on its own port; resolves with the first event the caller accepts. */
  const ask = async <T extends BgEvent>(
    request: BgRequest,
    pick: (event: BgEvent) => T | null,
    onProgress?: (progress: RemovalProgress) => void,
  ): Promise<T> => {
    await ensurePage();
    return new Promise<T>((resolve, reject) => {
      const port = runtime.connect({ name: BG_PORT_NAME });
      let settled = false;
      const finish = (action: () => void): void => {
        if (settled) return;
        settled = true;
        try {
          port.disconnect();
        } catch {
          // already closed
        }
        action();
      };
      port.onMessage.addListener((event: BgEvent) => {
        if (event.type === 'progress') {
          onProgress?.({ phase: event.phase, done: event.done, total: event.total });
          return;
        }
        if (event.type === 'error') {
          finish(() => reject(new BackgroundRemovalFailure(event.code, event.message)));
          return;
        }
        const picked = pick(event);
        if (picked) finish(() => resolve(picked));
      });
      port.onDisconnect.addListener(() =>
        finish(() =>
          reject(new BackgroundRemovalFailure('failed', 'The background remover stopped')),
        ),
      );
      port.postMessage(request);
    });
  };

  return {
    async isReady() {
      try {
        const answer = await ask({ op: 'status' }, (e) => (e.type === 'status' ? e : null));
        return answer.cached;
      } catch {
        return false;
      }
    },
    async remove(image, options) {
      const done = await ask(
        { op: 'run', image: await blobToBase64(image), download: options.download },
        (e) => (e.type === 'done' ? e : null),
        options.onProgress,
      );
      return fromBase64(done.image, 'image/png');
    },
  };
}
