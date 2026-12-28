// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import * as ort from 'onnxruntime-web';
import { removeBackground } from '@imgly/background-removal';
import model from './model.json';
import { blobToBase64, fromBase64 } from './base64';
import { createCacheStore } from './modelStore';
import { BackgroundRemovalError, createRunner, type RemoveBackground } from './runner';
import { BG_PORT_NAME, type BgEvent, type BgRequest, type ModelManifest } from './shared';

/**
 * The page that runs the background-removal model. It is an extension page, so the browser lets it
 * compile WebAssembly and start a worker, which Facebook's own page does not.
 */

const MODEL_CACHE = 'mui-bg-model-v1';
/** The page closes itself after this long without work, to give the model's memory back. */
const IDLE_CLOSE_MS = 120_000;

// The library hands onnxruntime blob URLs for its WebAssembly files, which an extension page's
// script policy refuses. These two files are shipped inside the extension (see the build script),
// so their addresses are pinned and the library's own are ignored.
const resolveAssetUrl = (rel: string): string => {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(rel);
  }
  return new URL(rel, window.location.href).href;
};

const ortBase = resolveAssetUrl('ort/');
Object.defineProperty(ort.env.wasm, 'wasmPaths', {
  configurable: true,
  get: () => ({
    mjs: `${ortBase}ort-wasm-simd-threaded.mjs`,
    wasm: `${ortBase}ort-wasm-simd-threaded.wasm`,
  }),
  set: () => undefined,
});

const realFetch = globalThis.fetch.bind(globalThis);
const runner = createRunner({
  store: createCacheStore(MODEL_CACHE),
  manifest: model as ModelManifest,
  fetchFn: realFetch,
  removeBackground: removeBackground as unknown as RemoveBackground,
  publicPath: resolveAssetUrl('bg/'),
});
globalThis.fetch = runner.modelFetch;

let idleTimer: ReturnType<typeof setTimeout> | null = null;
const armIdleClose = (): void => {
  if (idleTimer !== null) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => window.close(), IDLE_CLOSE_MS);
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const electronWorkerBridge = typeof window !== 'undefined' ? (window as any).bgWorkerBridge : null;

if (electronWorkerBridge) {
  electronWorkerBridge.onRequest(
    (req: { id: number; op: 'status' | 'remove'; image?: string; download?: boolean }) => {
      armIdleClose();
      void (async () => {
        try {
          if (req.op === 'status') {
            electronWorkerBridge.sendEvent({
              id: req.id,
              type: 'status',
              cached: await runner.isReady(),
            });
            return;
          }
          const result = await runner.run(fromBase64(req.image || '', 'image/png'), {
            download: !!req.download,
            onProgress: (p) => electronWorkerBridge.sendEvent({ id: req.id, type: 'progress', ...p }),
          });
          electronWorkerBridge.sendEvent({
            id: req.id,
            type: 'done',
            image: await blobToBase64(result),
          });
        } catch (error) {
          const failure =
            error instanceof BackgroundRemovalError
              ? error
              : new BackgroundRemovalError('failed', String(error));
          electronWorkerBridge.sendEvent({
            id: req.id,
            type: 'error',
            code: failure.code,
            message: failure.message,
          });
        } finally {
          armIdleClose();
        }
      })();
    },
  );
} else if (typeof chrome !== 'undefined' && chrome.runtime?.onConnect) {
  chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== BG_PORT_NAME || port.sender?.id !== chrome.runtime.id) return;
  const send = (event: BgEvent): void => {
    try {
      port.postMessage(event);
    } catch {
      // the tab went away
    }
  };

  port.onMessage.addListener((request: BgRequest) => {
    armIdleClose();
    void (async () => {
      try {
        if (request.op === 'status') {
          send({ type: 'status', cached: await runner.isReady() });
          return;
        }
        const result = await runner.run(fromBase64(request.image, 'image/png'), {
          download: request.download,
          onProgress: (p) => send({ type: 'progress', ...p }),
        });
        send({ type: 'done', image: await blobToBase64(result) });
      } catch (error) {
        const failure =
          error instanceof BackgroundRemovalError
            ? error
            : new BackgroundRemovalError('failed', String(error));
        send({ type: 'error', code: failure.code, message: failure.message });
      } finally {
        armIdleClose();
      }
    })();
  });
});
}

armIdleClose();
