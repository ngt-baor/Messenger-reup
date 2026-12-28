// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

/**
 * What the Messenger tab and the offscreen page that runs the background-removal model say to each
 * other. The model needs WebAssembly and a worker, which Facebook's page policy does not allow, so
 * it runs in an extension page of its own and the tab talks to it over a port.
 */

export const BG_PORT_NAME = 'mui-bg-removal';
/** Asks the background worker to make sure the offscreen page exists. */
export const MSG_BG_ENSURE = 'MUI_BG_ENSURE';

/** Size of the model download, for the question that asks before fetching it. */
export const MODEL_DOWNLOAD_MB = 44;

export type BgRequest =
  | { op: 'status' }
  | {
      op: 'run';
      /** The picture as base64 PNG: ports carry JSON, not binary. */
      image: string;
      /** False when the person has not agreed to the download yet. */
      download: boolean;
    };

export type BgErrorCode = 'needs-download' | 'offline' | 'failed';

export type BgEvent =
  | { type: 'status'; cached: boolean }
  | { type: 'progress'; phase: 'download' | 'run'; done: number; total: number }
  | { type: 'done'; image: string }
  | { type: 'error'; code: BgErrorCode; message: string };

export interface ModelManifest {
  key: string;
  size: number;
  mime: string;
  base: string;
  chunks: { hash: string; offsets: [number, number] }[];
}
