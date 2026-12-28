import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp' },
  safeStorage: { isEncryptionAvailable: () => false },
}));
import {
  buildPartitionName,
  getOtherService,
  getServiceHomeUrl,
  migrateProfiles,
  normalizeService,
  SERVICE_DISCORD,
  SERVICE_MESSENGER,
} from '../src/shared/serviceModel';
import {
  shouldBlockMessengerRequest,
  shouldBlockMessengerWebSocketSend,
  sanitizeMessengerWebSocketPayload,
} from '../src/shared/privacy';
import { hashPinScrypt, verifyPin } from '../src/main/security';
import { findStickerButtonFromTarget } from '../src/ux-revamp/polish/stickerPickerController';
import { setSvgContent, stickerLibraryIconSvg } from '../src/ux-revamp/polish/stickerIcon';

describe('Unified Core: serviceModel', () => {
  it('normalizes services and partitions', () => {
    expect(normalizeService('discord')).toBe(SERVICE_DISCORD);
    expect(normalizeService('unknown')).toBe(SERVICE_MESSENGER);
    expect(getOtherService('discord')).toBe(SERVICE_MESSENGER);
    expect(getServiceHomeUrl('discord')).toBe('https://discord.com/app');
    expect(buildPartitionName('42', 'discord')).toBe('persist:discord_42');
    expect(buildPartitionName('42', 'messenger')).toBe('persist:nick_42');
  });

  it('migrates legacy profiles without service field', () => {
    const { profiles, changed } = migrateProfiles([
      { id: '1', name: 'Old Nick', partition: 'persist:nick_1' },
    ]);
    expect(changed).toBe(true);
    expect(profiles[0].service).toBe(SERVICE_MESSENGER);
  });
});

describe('Unified Core: privacy', () => {
  it('blocks seen & typing requests when enabled', () => {
    expect(
      shouldBlockMessengerRequest(
        'https://www.facebook.com/api/graphql/',
        'fb_api_req_friendly_name=LSThreadMarkRead',
        { blockSeen: true, blockTyping: false },
      ),
    ).toBe(true);
    expect(
      shouldBlockMessengerRequest(
        'https://www.facebook.com/ajax/messaging/typ.php',
        '',
        { blockSeen: false, blockTyping: true },
      ),
    ).toBe(true);
  });

  it('sanitizes Lightspeed WebSocket typing frames', () => {
    const url = 'wss://gateway.facebook.com/ws/lightspeed';
    const frame = JSON.stringify({ is_typing: 1, send_message: true });
    expect(shouldBlockMessengerWebSocketSend(url, frame, { blockTyping: true })).toBe(false);
    const sanitized = sanitizeMessengerWebSocketPayload(url, frame, { blockTyping: true });
    expect(sanitized).toContain('"is_typing":0');
  });
});

describe('Unified Core: scrypt PIN security', () => {
  it('hashes and verifies PIN with scrypt', () => {
    const hash = hashPinScrypt('1234');
    expect(hash.startsWith('scrypt:')).toBe(true);
    expect(verifyPin('1234', hash)).toEqual({ valid: true, needsUpgrade: false });
    expect(verifyPin('9999', hash)).toEqual({ valid: false, needsUpgrade: false });
  });
});

describe('Unified Core: Vietnamese sticker picker & TrustedHTML-safe SVG', () => {
  it('matches Vietnamese sticker button aria-label and mounts SVG via DOMParser', () => {
    document.body.innerHTML =
      '<div role="main"><button aria-label="Chọn nhãn dán"><svg></svg></button></div>';
    const svgChild = document.querySelector('button svg');
    const matched = findStickerButtonFromTarget(document, svgChild);
    expect(matched?.getAttribute('aria-label')).toBe('Chọn nhãn dán');

    const holder = document.createElement('span');
    setSvgContent(holder, stickerLibraryIconSvg(24));
    expect(holder.querySelector('svg')).not.toBeNull();
  });
});
