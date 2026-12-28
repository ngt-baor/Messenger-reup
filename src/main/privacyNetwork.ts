import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPrivacyPatchScript,
  buildPrivacyWorkerPatchScript,
  extractMessengerRequestInfo,
  registerPrivacyScriptForNewDocuments,
  shouldBlockMessengerRequest,
  shouldBlockMessengerWebSocketSend,
  type PrivacyConfig,
} from '../shared/privacy';
import { IPC_CHANNELS } from '../shared/ipcContracts';
import { parseUrlOrNull } from './security';

const MAX_PRIVACY_WEBSOCKET_SAMPLES = 160;

const privacyRequestSessions = new WeakSet<Electron.Session>();
const privacyProtectedContents = new Map<number, Electron.WebContents>();
const privacyOperationQueues = new Map<number, Promise<unknown>>();
const privacyScriptIdentifiers = new Map<number, string>();
const routeBridgeIdentifiers = new Map<number, string>();
const privacyNetworkDebuggerContents = new Set<number>();
const privacyNetworkDebuggerCleanups = new Map<number, () => void>();
const privacyDebuggerOwnedContents = new Set<number>();
const privacyNetworkDebuggerOwnedContents = new Set<number>();
const privacyWebSocketUrlsByContents = new Map<number, Map<string, string>>();
const privacyWorkerSessionsByContents = new Map<number, Set<string>>();

let privacyDebugStream: fs.WriteStream | null = null;
let privacyWebSocketSampleCount = 0;
let cachedRouteBridgeSource: string | null = null;

function getRouteBridgeSource(): string {
  if (cachedRouteBridgeSource !== null) return cachedRouteBridgeSource;
  try {
    const filePath = path.join(__dirname, '../ux-revamp/route-bridge.js');
    cachedRouteBridgeSource = fs.readFileSync(filePath, 'utf8');
  } catch {
    cachedRouteBridgeSource = '';
  }
  return cachedRouteBridgeSource;
}

function getPrivacyDebugStream(): fs.WriteStream | null {
  if (!privacyDebugStream) {
    try {
      const logPath = path.join(app.getPath('userData'), 'privacy-debug.log');
      privacyDebugStream = fs.createWriteStream(logPath, { flags: 'w' });
    } catch {
      return null;
    }
  }
  return privacyDebugStream;
}

export function privacyDebugLog(msg: string): void {
  const stream = getPrivacyDebugStream();
  if (stream) stream.write(`[${new Date().toISOString()}] ${msg}\n`);
}

function isPrivacyHostUrl(url: string): boolean {
  const parsed = parseUrlOrNull(url);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();
  return (
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'messenger.com' ||
    host.endsWith('.messenger.com')
  );
}

function decodeCdpWebSocketPayload(frame: { payloadData?: string; opcode?: number } = {}): unknown {
  const payloadData = frame.payloadData || '';
  if (frame.opcode === 2) {
    try {
      return Buffer.from(payloadData, 'base64');
    } catch {
      return payloadData;
    }
  }
  return payloadData;
}

export class PrivacyController {
  private getSettings: () => { blockSeen: boolean; blockTyping: boolean };
  private isAway: () => boolean;

  constructor(
    getSettings: () => { blockSeen: boolean; blockTyping: boolean },
    isAway: () => boolean,
  ) {
    this.getSettings = getSettings;
    this.isAway = isAway;
  }

  getEffectivePrivacyConfig(): PrivacyConfig {
    const s = this.getSettings();
    return {
      blockSeen: !!s.blockSeen || this.isAway(),
      blockTyping: !!s.blockTyping,
    };
  }

  isPrivacyProtectionEnabled(config: PrivacyConfig = this.getEffectivePrivacyConfig()): boolean {
    const s = this.getSettings();
    return !!(s.blockSeen || s.blockTyping) && !!(config.blockSeen || config.blockTyping);
  }

  setupSessionRequestBlocker(sess: Electron.Session): void {
    if (!sess || privacyRequestSessions.has(sess)) return;
    privacyRequestSessions.add(sess);

    privacyDebugLog('=== Privacy request blocker installed ===');

    sess.webRequest.onBeforeRequest(
      { urls: ['*://*.facebook.com/*', '*://*.messenger.com/*'] },
      (details, callback) => {
        const body = (details.uploadData || [])
          .map((part) => {
            if (part.bytes) return part.bytes.toString('utf8');
            if (part.blobUUID) return `[blobUUID:${part.blobUUID}]`;
            return '';
          })
          .join('');

        const privSettings = this.getEffectivePrivacyConfig();
        const shouldBlock = shouldBlockMessengerRequest(details.url, body, privSettings);
        const debugInfo = extractMessengerRequestInfo(details.url, body, privSettings);

        if (debugInfo.isInteresting || shouldBlock) {
          privacyDebugLog(
            `[${shouldBlock ? 'BLOCKED' : 'ALLOWED'}] URL=${details.url.substring(0, 150)}\n` +
              `  Settings: blockSeen=${privSettings.blockSeen} blockTyping=${privSettings.blockTyping}\n` +
              `  FriendlyName: ${debugInfo.friendlyName || 'N/A'} | DocId: ${debugInfo.docId || 'N/A'}\n` +
              `  BodyLength: ${debugInfo.textLength}\n`,
          );
        }

        callback({ cancel: shouldBlock });
      },
    );
  }

  trackContents(contents: Electron.WebContents): void {
    if (!contents || contents.isDestroyed() || privacyProtectedContents.has(contents.id)) return;
    privacyProtectedContents.set(contents.id, contents);
    contents.once('destroyed', () => {
      privacyNetworkDebuggerCleanups.get(contents.id)?.();
      privacyProtectedContents.delete(contents.id);
      privacyOperationQueues.delete(contents.id);
      privacyScriptIdentifiers.delete(contents.id);
      routeBridgeIdentifiers.delete(contents.id);
      privacyNetworkDebuggerContents.delete(contents.id);
      privacyNetworkDebuggerCleanups.delete(contents.id);
      privacyDebuggerOwnedContents.delete(contents.id);
      privacyNetworkDebuggerOwnedContents.delete(contents.id);
      privacyWorkerSessionsByContents.delete(contents.id);
      privacyWebSocketUrlsByContents.delete(contents.id);
    });
  }

  private enqueueOperation<T>(
    contents: Electron.WebContents,
    operation: () => Promise<T>,
  ): Promise<T | null> {
    if (!contents || contents.isDestroyed()) return Promise.resolve(null);
    const contentsId = contents.id;
    const previous = privacyOperationQueues.get(contentsId) || Promise.resolve();
    const current = previous.catch(() => undefined).then(operation);
    privacyOperationQueues.set(contentsId, current);
    const clearQueue = () => {
      if (privacyOperationQueues.get(contentsId) === current) {
        privacyOperationQueues.delete(contentsId);
      }
    };
    current.then(clearQueue, clearQueue);
    return current;
  }

  /**
   * Ensure MAIN-world route bridge is registered on new documents for UX Revamp SPA routing.
   */
  async ensureRouteBridge(contents: Electron.WebContents): Promise<void> {
    if (!contents || contents.isDestroyed()) return;
    if (routeBridgeIdentifiers.has(contents.id)) return;
    const source = getRouteBridgeSource();
    if (!source) return;

    const debuggerApi = contents.debugger;
    try {
      if (!debuggerApi.isAttached()) {
        debuggerApi.attach('1.3');
        privacyDebuggerOwnedContents.add(contents.id);
      }
      await debuggerApi.sendCommand('Page.enable');
      const res = await debuggerApi.sendCommand('Page.addScriptToEvaluateOnNewDocument', {
        source,
      });
      if (res?.identifier) {
        routeBridgeIdentifiers.set(contents.id, res.identifier);
      }
    } catch (err) {
      privacyDebugLog(`[CDP] Route bridge install failed: ${(err as Error).message}`);
    }
  }

  private async setupNetworkDebugger(contents: Electron.WebContents): Promise<boolean> {
    if (!contents || contents.isDestroyed()) return false;
    const debuggerApi = contents.debugger;
    if (!debuggerApi) return false;

    if (privacyNetworkDebuggerContents.has(contents.id)) {
      let isAttached = false;
      try {
        isAttached = debuggerApi.isAttached();
      } catch {
        // ignore
      }
      if (isAttached) return true;
      privacyNetworkDebuggerCleanups.get(contents.id)?.();
    }

    const workerSessions = new Set<string>();
    const websocketUrls = new Map<string, string>();
    privacyWorkerSessionsByContents.set(contents.id, workerSessions);
    privacyWebSocketUrlsByContents.set(contents.id, websocketUrls);
    privacyNetworkDebuggerContents.add(contents.id);

    let cleanedUp = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let onDebuggerMessage: any = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let onDebuggerDetach: any = null;

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      privacyNetworkDebuggerContents.delete(contents.id);
      if (privacyNetworkDebuggerCleanups.get(contents.id) === cleanup) {
        privacyNetworkDebuggerCleanups.delete(contents.id);
      }
      privacyNetworkDebuggerOwnedContents.delete(contents.id);
      privacyWorkerSessionsByContents.delete(contents.id);
      privacyWebSocketUrlsByContents.delete(contents.id);
      workerSessions.clear();
      websocketUrls.clear();
      try {
        if (onDebuggerMessage) debuggerApi.removeListener('message', onDebuggerMessage);
      } catch {
        // ignore
      }
      try {
        if (onDebuggerDetach) debuggerApi.removeListener('detach', onDebuggerDetach);
      } catch {
        // ignore
      }
    };

    const installWorkerPrivacyPatch = async (sessionId: string) => {
      if (!sessionId || cleanedUp) return;
      try {
        workerSessions.add(sessionId);
        await debuggerApi.sendCommand('Runtime.enable', {}, sessionId);
        await debuggerApi.sendCommand(
          'Runtime.evaluate',
          { expression: buildPrivacyWorkerPatchScript(this.getEffectivePrivacyConfig()) },
          sessionId,
        );
      } catch {
        // ignore
      } finally {
        try {
          await debuggerApi.sendCommand('Runtime.runIfWaitingForDebugger', {}, sessionId);
        } catch {
          // ignore
        }
      }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    onDebuggerMessage = async (_event: unknown, method: string, params: any = {}) => {
      if (cleanedUp) return;
      const privacySettings = this.getEffectivePrivacyConfig();

      if (method === 'Target.attachedToTarget') {
        const type = params.targetInfo?.type || '';
        if (type.includes('worker')) {
          void installWorkerPrivacyPatch(params.sessionId);
        } else if (params.sessionId) {
          debuggerApi
            .sendCommand('Runtime.runIfWaitingForDebugger', {}, params.sessionId)
            .catch(() => undefined);
        }
        return;
      }

      if (method === 'Target.detachedFromTarget') {
        if (params.sessionId) workerSessions.delete(params.sessionId);
        return;
      }

      if (method === 'Network.webSocketCreated') {
        if (params.requestId && params.url) websocketUrls.set(params.requestId, params.url);
        return;
      }

      if (method === 'Network.webSocketClosed') {
        if (params.requestId) websocketUrls.delete(params.requestId);
        return;
      }

      if (method === 'Network.webSocketFrameSent') {
        const url = websocketUrls.get(params.requestId) || 'wss://unknown';
        const payload = decodeCdpWebSocketPayload(params.response);
        const debugInfo = extractMessengerRequestInfo(url, payload, privacySettings);
        const wsShouldBlock = shouldBlockMessengerWebSocketSend(url, payload, privacySettings);
        const shouldSample =
          (privacySettings.blockSeen || privacySettings.blockTyping) &&
          privacyWebSocketSampleCount < MAX_PRIVACY_WEBSOCKET_SAMPLES;

        if (debugInfo.isInteresting || wsShouldBlock || shouldSample) {
          privacyWebSocketSampleCount += 1;
          privacyDebugLog(
            `[CDP WS ${wsShouldBlock ? 'MATCH_WS_BLOCK_RULE' : 'SENT'}] URL=${String(url).substring(0, 180)}`,
          );
        }
        return;
      }

      if (method === 'Network.requestWillBeSent') {
        const request = params.request || {};
        if (!request.url || !isPrivacyHostUrl(request.url)) return;
        if (request.method && request.method !== 'POST') return;
        const debugInfo = extractMessengerRequestInfo(
          request.url,
          request.postData || '',
          privacySettings,
        );
        if (debugInfo.isInteresting || debugInfo.shouldBlock) {
          privacyDebugLog(
            `[CDP HTTP ${debugInfo.shouldBlock ? 'MATCH_BLOCK_RULE' : 'OBSERVED'}] URL=${String(request.url).substring(0, 150)}`,
          );
        }
      }
    };

    onDebuggerDetach = () => {
      privacyScriptIdentifiers.delete(contents.id);
      routeBridgeIdentifiers.delete(contents.id);
      privacyDebuggerOwnedContents.delete(contents.id);
      cleanup();
    };

    privacyNetworkDebuggerCleanups.set(contents.id, cleanup);
    try {
      debuggerApi.on('message', onDebuggerMessage);
      debuggerApi.on('detach', onDebuggerDetach);
      await debuggerApi.sendCommand('Network.enable');
      privacyNetworkDebuggerOwnedContents.add(contents.id);
      return true;
    } catch {
      cleanup();
      return false;
    }
  }

  private async disableNow(contents: Electron.WebContents): Promise<null> {
    if (!contents) return null;
    const contentsId = contents.id;
    const debuggerApi = contents.debugger;
    const scriptIdentifier = privacyScriptIdentifiers.get(contentsId);
    const networkEnabled = privacyNetworkDebuggerOwnedContents.has(contentsId);
    let isAttached = false;

    try {
      isAttached = !contents.isDestroyed() && !!debuggerApi?.isAttached();
    } catch {
      // ignore
    }

    if (isAttached && scriptIdentifier) {
      try {
        await debuggerApi.sendCommand('Page.removeScriptToEvaluateOnNewDocument', {
          identifier: scriptIdentifier,
        });
      } catch {
        // ignore
      }
    }

    if (isAttached && networkEnabled) {
      try {
        await debuggerApi.sendCommand('Network.disable');
      } catch {
        // ignore
      }
    }

    privacyNetworkDebuggerCleanups.get(contentsId)?.();
    privacyScriptIdentifiers.delete(contentsId);
    privacyNetworkDebuggerOwnedContents.delete(contentsId);
    return null;
  }

  private async enableNow(
    contents: Electron.WebContents,
    privacySettings: PrivacyConfig,
  ): Promise<string | null> {
    if (!contents || contents.isDestroyed()) return null;
    const contentsId = contents.id;
    const debuggerApi = contents.debugger;
    let attachedByPrivacy = false;

    try {
      const previousIdentifier = privacyScriptIdentifiers.get(contentsId) || null;
      if (!debuggerApi.isAttached()) {
        debuggerApi.attach('1.3');
        attachedByPrivacy = true;
        privacyDebuggerOwnedContents.add(contentsId);
      }

      await this.setupNetworkDebugger(contents);
      if (!debuggerApi.isAttached()) {
        throw new Error('Debugger detached before privacy script registration');
      }

      const identifier = await registerPrivacyScriptForNewDocuments(
        debuggerApi,
        privacySettings,
        previousIdentifier,
      );
      if (identifier) {
        privacyScriptIdentifiers.set(contentsId, identifier);
      }
      return identifier;
    } catch {
      if (attachedByPrivacy || privacyDebuggerOwnedContents.has(contentsId)) {
        await this.disableNow(contents);
      } else {
        privacyNetworkDebuggerCleanups.get(contentsId)?.();
        privacyScriptIdentifiers.delete(contentsId);
      }
      return null;
    }
  }

  private async reconcileNow(
    contents: Electron.WebContents,
    privacySettings: PrivacyConfig,
  ): Promise<string | null> {
    if (!this.isPrivacyProtectionEnabled(privacySettings)) {
      return this.disableNow(contents);
    }
    return this.enableNow(contents, privacySettings);
  }

  private async updateWorkers(
    contents: Electron.WebContents,
    privacySettings: PrivacyConfig,
  ): Promise<void> {
    if (!contents || contents.isDestroyed()) return;
    const workerSessions = privacyWorkerSessionsByContents.get(contents.id);
    if (!workerSessions || workerSessions.size === 0) return;

    await Promise.all(
      [...workerSessions].map(async (sessionId) => {
        try {
          await contents.debugger.sendCommand(
            'Runtime.evaluate',
            { expression: buildPrivacyWorkerPatchScript(privacySettings) },
            sessionId,
          );
        } catch {
          // ignore
        }
      }),
    );
  }

  private async applyNow(
    contents: Electron.WebContents,
    privacySettings: PrivacyConfig,
  ): Promise<string | null> {
    const shouldEnable = this.isPrivacyProtectionEnabled(privacySettings);
    if (!shouldEnable) {
      await this.updateWorkers(contents, privacySettings);
    }
    const identifier = await this.reconcileNow(contents, privacySettings);
    if (!contents || contents.isDestroyed()) return identifier;

    if (shouldEnable) {
      await this.updateWorkers(contents, privacySettings);
    }
    try {
      contents.send(IPC_CHANNELS.EVT_PRIVACY_UPDATED, privacySettings);
    } catch {
      // ignore
    }
    try {
      await contents.executeJavaScript(buildPrivacyPatchScript(privacySettings));
    } catch {
      // ignore
    }
    return identifier;
  }

  async prepareContents(contents: Electron.WebContents): Promise<void> {
    if (!contents || contents.isDestroyed()) return;
    this.trackContents(contents);
    if (!contents.getURL()) {
      await contents.loadURL('about:blank').catch(() => undefined);
    }
    await this.ensureRouteBridge(contents);
    const privacySettings = this.getEffectivePrivacyConfig();
    await this.enqueueOperation(contents, () => this.reconcileNow(contents, privacySettings));
  }

  updateAllPages(): Promise<unknown[]> {
    const privacySettings = this.getEffectivePrivacyConfig();
    const updates: Promise<unknown>[] = [];
    privacyProtectedContents.forEach((contents, contentsId) => {
      if (!contents || contents.isDestroyed()) {
        privacyProtectedContents.delete(contentsId);
        return;
      }
      updates.push(
        this.enqueueOperation(contents, () => this.applyNow(contents, privacySettings)),
      );
    });
    return Promise.all(updates);
  }
}
