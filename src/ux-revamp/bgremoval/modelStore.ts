// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import type { ModelManifest } from './shared';

/**
 * The model is data, not code, so it is fetched the first time it is needed and kept on this
 * device. It comes in 4 MB pieces named after their SHA-256, which is also how each piece is
 * checked before it is kept.
 */

export class NeedsDownloadError extends Error {
  constructor() {
    super('The background-removal model has not been downloaded yet');
    this.name = 'NeedsDownloadError';
  }
}

export interface ModelStore {
  get: (url: string) => Promise<Blob | null>;
  put: (url: string, blob: Blob) => Promise<void>;
}

export function chunkUrl(manifest: ModelManifest, hash: string): string {
  return new URL(hash, manifest.base).toString();
}

export function chunkUrls(manifest: ModelManifest): string[] {
  return manifest.chunks.map((c) => chunkUrl(manifest, c.hash));
}

export async function isModelStored(store: ModelStore, manifest: ModelManifest): Promise<boolean> {
  for (const url of chunkUrls(manifest)) {
    if (!(await store.get(url))) return false;
  }
  return true;
}

export async function sha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface ModelFetchOptions {
  store: ModelStore;
  manifest: ModelManifest;
  /** The browser's own fetch, for everything that is not a piece of the model. */
  fetchFn: typeof fetch;
  /** Whether a piece that is not stored yet may be downloaded. Read on every call. */
  mayDownload: () => boolean;
}

/**
 * A `fetch` for the model library: a piece of the model comes from the store, or is downloaded,
 * checked against its name and stored; anything else goes to the real fetch.
 */
export function createModelFetch(options: ModelFetchOptions): typeof fetch {
  const { store, manifest, fetchFn, mayDownload } = options;
  const hashByUrl = new Map(manifest.chunks.map((c) => [chunkUrl(manifest, c.hash), c.hash]));

  return async (input, init) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const hash = hashByUrl.get(url);
    if (!hash) return fetchFn(input, init);

    const kept = await store.get(url);
    if (kept) return new Response(kept);
    if (!mayDownload()) throw new NeedsDownloadError();

    const response = await fetchFn(url);
    if (!response.ok) throw new Error(`Could not download the model (${response.status})`);
    const blob = await response.blob();
    if ((await sha256Hex(blob)) !== hash) {
      throw new Error('A downloaded piece of the model did not match its checksum');
    }
    await store.put(url, blob);
    return new Response(blob);
  };
}

/** A store in the browser's Cache Storage, which survives restarts and holds large files. */
export function createCacheStore(
  name: string,
  caches: CacheStorage = globalThis.caches,
): ModelStore {
  return {
    async get(url) {
      const hit = await (await caches.open(name)).match(url);
      return hit ? hit.blob() : null;
    },
    async put(url, blob) {
      await (await caches.open(name)).put(url, new Response(blob));
    },
  };
}
