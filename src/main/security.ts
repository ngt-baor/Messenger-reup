import { app, safeStorage } from 'electron';
import crypto from 'node:crypto';
import path from 'node:path';
import { isDiscordAuxHost, isDiscordHost } from '../shared/serviceModel';

const MESSENGER_HOSTS = ['facebook.com', 'messenger.com', 'fbcdn.net'];
const LEGACY_PIN_SALT = '_messlo_salt_2026';

export function hashPinScrypt(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string): { valid: boolean; needsUpgrade: boolean } {
  if (!storedHash || typeof pin !== 'string') {
    return { valid: false, needsUpgrade: false };
  }
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const [, salt, expectedHex] = parts;
    const derived = crypto.scryptSync(pin, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return { valid: false, needsUpgrade: false };
    return { valid: crypto.timingSafeEqual(derived, expected), needsUpgrade: false };
  }
  // Legacy SHA-256 migration support
  const legacyHash = crypto.createHash('sha256').update(pin + LEGACY_PIN_SALT).digest('hex');
  const valid = legacyHash === storedHash;
  return { valid, needsUpgrade: valid };
}

export function encryptSensitiveString(plain: string): string {
  if (!plain) return '';
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const buf = safeStorage.encryptString(plain);
      return `safe:${buf.toString('base64')}`;
    }
  } catch {
    // fallback if OS keychain unavailable
  }
  return `plain:${plain}`;
}

export function decryptSensitiveString(stored: string): string {
  if (!stored) return '';
  if (stored.startsWith('safe:')) {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        const buf = Buffer.from(stored.slice(5), 'base64');
        return safeStorage.decryptString(buf);
      }
    } catch {
      return '';
    }
  }
  if (stored.startsWith('plain:')) {
    return stored.slice(6);
  }
  return stored;
}

export function parseUrlOrNull(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

export function isAllowedHttpsHost(url: string, hosts: readonly string[]): boolean {
  if (!url) return false;
  const parsed = parseUrlOrNull(url);
  if (!parsed || parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  return hosts.some((allowedHost) => host === allowedHost || host.endsWith(`.${allowedHost}`));
}

export function isMessengerUrl(url: string): boolean {
  if (!url) return false;
  if (url === 'about:blank' || url.startsWith('about:blank#')) return true;
  return isAllowedHttpsHost(url, MESSENGER_HOSTS);
}

export function isDiscordUrl(url: string): boolean {
  if (!url) return false;
  if (url === 'about:blank' || url.startsWith('about:blank#')) return true;
  try {
    const host = new URL(url).hostname;
    return isDiscordHost(host);
  } catch {
    return false;
  }
}

export function isDiscordAuxUrl(url: string): boolean {
  if (!url) return false;
  try {
    return isDiscordAuxHost(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function isTrustedPermissionUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    return isMessengerUrl(url) || isDiscordHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function isOAuthPopupUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'accounts.google.com' || host.endsWith('.accounts.google.com')) return true;
    if (host === 'appleid.apple.com' || host.endsWith('.appleid.apple.com')) return true;
    const isGoogleHost = host === 'google.com' || host.endsWith('.google.com');
    if (isGoogleHost) {
      return /^\/(oauth2|accounts|signin)(\/|$)/.test(parsed.pathname);
    }
    return false;
  } catch {
    return false;
  }
}

export function isInAppPopupUrl(url: string): boolean {
  return isMessengerUrl(url) || isDiscordUrl(url) || isDiscordAuxUrl(url) || isOAuthPopupUrl(url);
}

export function isMessengerLoginCompleteUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const isFacebookHost = host === 'facebook.com' || host.endsWith('.facebook.com');
    const isMessengerHost = host === 'messenger.com' || host.endsWith('.messenger.com');
    if (!isFacebookHost && !isMessengerHost) return false;

    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    if (isMessengerHost) {
      return pathname === '/' || pathname.startsWith('/t') || pathname.startsWith('/messages');
    }
    return pathname === '/' || pathname.startsWith('/messages');
  } catch {
    return false;
  }
}

export function isExternalWebUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeDownloadPath(
  filePath: string,
  completedDownloadPaths: Set<string>,
): boolean {
  if (!filePath || typeof filePath !== 'string') return false;
  try {
    const resolvedFile = path.resolve(filePath);
    const resolvedDownloads = path.resolve(app.getPath('downloads'));
    return (
      completedDownloadPaths.has(resolvedFile) ||
      resolvedFile === resolvedDownloads ||
      resolvedFile.startsWith(`${resolvedDownloads}${path.sep}`)
    );
  } catch {
    return false;
  }
}
