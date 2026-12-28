// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { createModelFetch, isModelStored, NeedsDownloadError, type ModelStore } from './modelStore';
import type { BgErrorCode, ModelManifest } from './shared';

/** The part of `@imgly/background-removal` that is used. Tests stand in for it. */
export type RemoveBackground = (
  image: Blob,
  config: {
    publicPath: string;
    model: 'isnet' | 'isnet_fp16' | 'isnet_quint8';
    output: { format: 'image/png' };
    progress: (key: string, current: number, total: number) => void;
  },
) => Promise<Blob>;

export interface RunnerDeps {
  store: ModelStore;
  manifest: ModelManifest;
  fetchFn: typeof fetch;
  removeBackground: RemoveBackground;
  /** Where the library finds resources.json. */
  publicPath: string;
}

export interface RunProgress {
  phase: 'download' | 'run';
  done: number;
  total: number;
}

export class BackgroundRemovalError extends Error {
  constructor(
    readonly code: BgErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'BackgroundRemovalError';
  }
}

export interface Runner {
  /** The fetch the library must use, so the model comes from the store. */
  modelFetch: typeof fetch;
  isReady: () => Promise<boolean>;
  run: (
    image: Blob,
    options: { download: boolean; onProgress: (progress: RunProgress) => void },
  ) => Promise<Blob>;
}

function toError(error: unknown): BackgroundRemovalError {
  if (error instanceof BackgroundRemovalError) return error;
  if (error instanceof NeedsDownloadError) {
    return new BackgroundRemovalError('needs-download', error.message);
  }
  const message = error instanceof Error ? error.message : String(error);
  // fetch rejects with a TypeError when the network is down
  if (error instanceof TypeError && /fetch|network|load failed/i.test(message)) {
    return new BackgroundRemovalError('offline', message);
  }
  return new BackgroundRemovalError('failed', message);
}

export function createRunner(deps: RunnerDeps): Runner {
  let mayDownload = false;
  const modelFetch = createModelFetch({
    store: deps.store,
    manifest: deps.manifest,
    fetchFn: deps.fetchFn,
    mayDownload: () => mayDownload,
  });
  let queue: Promise<unknown> = Promise.resolve();

  const isReady = (): Promise<boolean> => isModelStored(deps.store, deps.manifest);

  const runNow = async (
    image: Blob,
    options: { download: boolean; onProgress: (progress: RunProgress) => void },
  ): Promise<Blob> => {
    mayDownload = options.download;
    try {
      if (!options.download && !(await isReady())) throw new NeedsDownloadError();
      const model = deps.manifest.key.replace('/models/', '') as 'isnet_quint8';
      return await deps.removeBackground(image, {
        publicPath: deps.publicPath,
        model,
        output: { format: 'image/png' },
        progress: (key, current, total) => {
          if (key.startsWith('fetch:/models/')) {
            options.onProgress({ phase: 'download', done: current, total });
          } else if (key.startsWith('compute:')) {
            options.onProgress({ phase: 'run', done: current, total });
          }
        },
      });
    } catch (error) {
      throw toError(error);
    } finally {
      mayDownload = false;
    }
  };

  return {
    modelFetch,
    isReady,
    // one picture at a time: the model uses a lot of memory
    run: (image, options) => {
      const next = queue.then(() => runNow(image, options));
      queue = next.catch(() => undefined);
      return next;
    },
  };
}
