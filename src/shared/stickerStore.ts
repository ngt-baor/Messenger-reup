// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

/**
 * Where the custom stickers live: in the extension's own storage, so facebook.com and messenger.com
 * show the same ones (with "unlimitedStorage", as they are pictures). Up to 1.2.4 they were in each
 * site's IndexedDB; those are copied over once per site and left where they were.
 */

export interface StickerRecord {
  id: string;
  blob: Blob;
  width: number;
  height: number;
  createdAt: number;
}

export interface StickerStore {
  /** Newest first. */
  list: () => Promise<StickerRecord[]>;
  add: (input: { blob: Blob; width: number; height: number }) => Promise<StickerRecord>;
  remove: (id: string) => Promise<void>;
}

export const STICKER_DB_NAME = 'mui_stickers';
export const STICKER_DB_VERSION = 1;
export const STICKER_STORE_NAME = 'stickers';
/** Stops a runaway import from filling the disk. */
export const STICKER_LIMIT = 300;

function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fall through
  }
  return `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  });
}

function sortNewestFirst(records: StickerRecord[]): StickerRecord[] {
  return [...records].sort((a, b) => b.createdAt - a.createdAt);
}

export function createIndexedDbStickerStore(
  factory: IDBFactory | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB,
): StickerStore {
  // Electron global sticker store via servicePreload -> Main Process userData/stickers
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const electronStickers = typeof window !== 'undefined' ? (window as any).messengerApp?.stickers : null;
  if (electronStickers) {
    return {
      async list() {
        const items = (await electronStickers.list()) as Array<{
          id: string;
          dataBase64: string;
          mime: string;
          width: number;
          height: number;
          createdAt: number;
        }>;
        return items.map((item) => {
          const binary = atob(item.dataBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          return {
            id: item.id,
            blob: new Blob([bytes], { type: item.mime || 'image/png' }),
            width: item.width,
            height: item.height,
            createdAt: item.createdAt,
          };
        });
      },
      async add(input) {
        const buf = await input.blob.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const saved = (await electronStickers.add({
          dataBase64: btoa(binary),
          mime: input.blob.type || 'image/png',
          width: input.width,
          height: input.height,
        })) as { id: string; width: number; height: number; createdAt: number };
        return {
          id: saved.id,
          blob: input.blob,
          width: saved.width,
          height: saved.height,
          createdAt: saved.createdAt,
        };
      },
      async remove(id) {
        await electronStickers.remove(id);
      },
    };
  }

  let dbPromise: Promise<IDBDatabase> | null = null;

  const open = (): Promise<IDBDatabase> => {
    if (!factory) return Promise.reject(new Error('IndexedDB is not available'));
    if (!dbPromise) {
      dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        const request = factory.open(STICKER_DB_NAME, STICKER_DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STICKER_STORE_NAME)) {
            db.createObjectStore(STICKER_STORE_NAME, { keyPath: 'id' });
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          // Another tab upgrading or the browser closing the connection: reopen on next use.
          db.onclose = () => {
            dbPromise = null;
          };
          db.onversionchange = () => {
            db.close();
            dbPromise = null;
          };
          resolve(db);
        };
        request.onerror = () => {
          dbPromise = null;
          reject(request.error ?? new Error('Could not open the sticker database'));
        };
      });
    }
    return dbPromise;
  };

  return {
    async list() {
      const db = await open();
      const tx = db.transaction(STICKER_STORE_NAME, 'readonly');
      const records = await requestToPromise(
        tx.objectStore(STICKER_STORE_NAME).getAll() as IDBRequest<StickerRecord[]>,
      );
      return sortNewestFirst(records);
    },

    async add({ blob, width, height }) {
      const db = await open();
      const count = await requestToPromise(
        db.transaction(STICKER_STORE_NAME, 'readonly').objectStore(STICKER_STORE_NAME).count(),
      );
      if (count >= STICKER_LIMIT) throw new Error('Sticker limit reached');
      const record: StickerRecord = { id: newId(), blob, width, height, createdAt: Date.now() };
      const tx = db.transaction(STICKER_STORE_NAME, 'readwrite');
      tx.objectStore(STICKER_STORE_NAME).put(record);
      await transactionDone(tx);
      return record;
    },

    async remove(id) {
      const db = await open();
      const tx = db.transaction(STICKER_STORE_NAME, 'readwrite');
      tx.objectStore(STICKER_STORE_NAME).delete(id);
      await transactionDone(tx);
    },
  };
}

/** Same contract as the real store, kept in memory. For tests and for pages without IndexedDB. */
export function createMemoryStickerStore(initial: StickerRecord[] = []): StickerStore {
  const records = new Map<string, StickerRecord>(initial.map((r) => [r.id, r]));
  let clock = initial.reduce((max, r) => Math.max(max, r.createdAt), 0);
  return {
    async list() {
      return sortNewestFirst([...records.values()]);
    },
    async add({ blob, width, height }) {
      if (records.size >= STICKER_LIMIT) throw new Error('Sticker limit reached');
      // Strictly increasing so "newest first" stays deterministic when two adds share a millisecond.
      clock = Math.max(clock + 1, Date.now());
      const record: StickerRecord = { id: newId(), blob, width, height, createdAt: clock };
      records.set(record.id, record);
      return record;
    },
    async remove(id) {
      records.delete(id);
    },
  };
}

type StorageArea = {
  get: (keys: string | string[]) => Promise<Record<string, unknown>>;
  set: (values: Record<string, unknown>) => Promise<void>;
  remove: (keys: string | string[]) => Promise<void>;
};

interface StoredSticker {
  data: string;
  width: number;
  height: number;
  createdAt: number;
}

// Only the raster formats a sticker can be. Matched in full: the type goes into a data: address
const IMPORT_TYPE_RX = /^image\/(png|webp|jpeg|gif)$/;
/** A 512px sticker is well under this. */
const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

// The old library is in the site's storage, which the page's own scripts can write as well
function isImportable(record: StickerRecord | null | undefined): record is StickerRecord {
  if (!record) return false;
  const { blob, width, height, createdAt } = record;
  return (
    // Not instanceof: Firefox hands the content script blobs from another realm
    typeof blob?.type === 'string' &&
    IMPORT_TYPE_RX.test(blob.type) &&
    blob.size <= IMPORT_MAX_BYTES &&
    [width, height, createdAt].every((n) => Number.isFinite(n))
  );
}

const INDEX_KEY = 'mui_sticker_index';
const itemKey = (id: string): string => `mui_sticker:${id}`;

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the picture'));
    reader.readAsDataURL(blob);
  });
}

// Decoded by hand: the page's policy may refuse to fetch a data: address
function fromDataUrl(url: string): Blob {
  const marker = url.indexOf(';base64,');
  const type = url.slice('data:'.length, marker);
  const binary = atob(url.slice(marker + ';base64,'.length));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

export function createSharedStickerStore(
  area: StorageArea,
  legacy: StickerStore,
  site: string,
): StickerStore {
  const migratedKey = `mui_sticker_migrated:${site}`;

  const ids = async (): Promise<string[]> =>
    ((await area.get(INDEX_KEY))[INDEX_KEY] as string[] | undefined) ?? [];

  const stored = async (): Promise<Array<[string, StoredSticker]>> => {
    const list = await ids();
    const items = list.length > 0 ? await area.get(list.map(itemKey)) : {};
    return list.flatMap((id) => {
      const item = items[itemKey(id)] as StoredSticker | undefined;
      return item ? [[id, item] as [string, StoredSticker]] : [];
    });
  };

  // One change at a time, so two quick adds cannot write over each other's entry
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work);
    queue = next.catch(() => undefined);
    return next;
  };

  const put = async (id: string, item: StoredSticker): Promise<void> => {
    const list = await ids();
    await area.set({ [itemKey(id)]: item, [INDEX_KEY]: [...list.filter((x) => x !== id), id] });
  };

  let migrated = false;
  const migrate = async (): Promise<void> => {
    if (migrated) return;
    if (!(await area.get(migratedKey))[migratedKey]) {
      let old: StickerRecord[];
      try {
        old = await legacy.list();
      } catch {
        return; // try again next time
      }
      const have = new Set((await stored()).map(([, item]) => item.data));
      for (const record of old) {
        if (have.size >= STICKER_LIMIT) break;
        if (!isImportable(record)) continue;
        let data: string;
        try {
          data = await toDataUrl(record.blob);
        } catch {
          continue; // one unreadable picture must not hold back the rest
        }
        if (have.has(data)) continue;
        have.add(data);
        const { width, height, createdAt } = record;
        await put(newId(), { data, width, height, createdAt });
      }
      await area.set({ [migratedKey]: true });
    }
    migrated = true;
  };

  return {
    list: () =>
      inTurn(async () => {
        await migrate();
        const records = (await stored()).flatMap(([id, { data, width, height, createdAt }]) => {
          try {
            return [{ id, blob: fromDataUrl(data), width, height, createdAt }];
          } catch {
            return []; // one unreadable entry must not hide the rest
          }
        });
        return sortNewestFirst(records);
      }),
    add: ({ blob, width, height }) =>
      inTurn(async () => {
        await migrate();
        const all = await stored();
        if (all.length >= STICKER_LIMIT) throw new Error('Sticker limit reached');
        // Strictly increasing, so "newest first" holds for adds within the same millisecond
        const createdAt = Math.max(Date.now(), ...all.map(([, item]) => item.createdAt + 1));
        const id = newId();
        await put(id, { data: await toDataUrl(blob), width, height, createdAt });
        return { id, blob, width, height, createdAt };
      }),
    remove: (id) =>
      inTurn(async () => {
        const list = await ids();
        await area.set({ [INDEX_KEY]: list.filter((x) => x !== id) });
        await area.remove(itemKey(id));
      }),
  };
}

/** The library the extension uses; a page without the extension's storage keeps its own. */
export function createStickerStore(): StickerStore {
  const own = createIndexedDbStickerStore();
  const area = typeof chrome === 'undefined' ? undefined : chrome.storage?.local;
  if (!area) return own;
  return createSharedStickerStore(
    area as unknown as StorageArea,
    own,
    window.location.hostname.replace(/^www\./, ''),
  );
}
