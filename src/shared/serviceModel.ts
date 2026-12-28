export const SERVICE_MESSENGER = 'messenger' as const;
export const SERVICE_DISCORD = 'discord' as const;

export type ServiceType = typeof SERVICE_MESSENGER | typeof SERVICE_DISCORD;

export const MESSENGER_URL = 'https://www.facebook.com/messages';
export const DISCORD_URL = 'https://discord.com/app';

export const MESSENGER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6261.156 Safari/537.36';
export const DISCORD_USER_AGENT = MESSENGER_USER_AGENT;

export const DISCORD_APP_HOSTS = [
  'discord.com',
  'discordapp.com',
  'discordapp.net',
  'discord.gg',
  'discord.media',
  'discord.co',
  'discordstatus.com',
  'cdn.discordapp.com',
  'media.discordapp.net',
  'gateway.discord.gg',
  'status.discord.com',
  'latency.discord.media',
] as const;

export const DISCORD_AUX_HOSTS = [
  'hcaptcha.com',
  'newassets.hcaptcha.com',
  'recaptcha.net',
  'gstatic.com',
] as const;

export interface ProfileRecord {
  id: string;
  name: string;
  service: ServiceType;
  partition: string;
  avatar: string | null;
}

export interface LastProfileByService {
  messenger: string | null;
  discord: string | null;
}

export function normalizeService(service: unknown): ServiceType {
  return service === SERVICE_DISCORD ? SERVICE_DISCORD : SERVICE_MESSENGER;
}

export function getOtherService(service: unknown): ServiceType {
  return normalizeService(service) === SERVICE_DISCORD ? SERVICE_MESSENGER : SERVICE_DISCORD;
}

export function getServiceHomeUrl(service: unknown): string {
  return normalizeService(service) === SERVICE_DISCORD ? DISCORD_URL : MESSENGER_URL;
}

export function getServiceUserAgent(service: unknown): string {
  return normalizeService(service) === SERVICE_DISCORD ? DISCORD_USER_AGENT : MESSENGER_USER_AGENT;
}

export function hostMatchesAllowlist(hostname: string, allowlist: readonly string[]): boolean {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host) return false;
  return allowlist.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

export function isDiscordHost(hostname = ''): boolean {
  return hostMatchesAllowlist(hostname, DISCORD_APP_HOSTS);
}

export function isDiscordAuxHost(hostname = ''): boolean {
  return hostMatchesAllowlist(hostname, DISCORD_AUX_HOSTS);
}

export function buildPartitionName(id: string | number, service: unknown): string {
  const sid = String(id || '');
  const svc = normalizeService(service);
  return svc === SERVICE_DISCORD ? `persist:discord_${sid}` : `persist:nick_${sid}`;
}

export function normalizeProfile(profile: unknown): ProfileRecord | null {
  if (!profile || typeof profile !== 'object') return null;
  const raw = profile as Record<string, unknown>;
  const id = raw.id != null ? String(raw.id) : '';
  if (!id) return null;
  const service = normalizeService(raw.service);
  const partition =
    typeof raw.partition === 'string' && raw.partition
      ? raw.partition
      : buildPartitionName(id, service);
  return {
    id,
    name:
      typeof raw.name === 'string' && raw.name
        ? raw.name
        : service === SERVICE_DISCORD
          ? 'Discord'
          : 'Nick',
    service,
    partition,
    avatar: typeof raw.avatar === 'string' && raw.avatar ? raw.avatar : null,
  };
}

export function migrateProfiles(list: unknown): { profiles: ProfileRecord[]; changed: boolean } {
  if (!Array.isArray(list)) return { profiles: [], changed: true };
  let changed = false;
  const profiles = list
    .map((raw) => {
      const r = raw as Record<string, unknown> | null;
      const beforeService = r && r.service;
      const beforePartition = r && r.partition;
      const next = normalizeProfile(raw);
      if (!next) {
        changed = true;
        return null;
      }
      if (!beforeService || beforeService !== next.service || !beforePartition) changed = true;
      return next;
    })
    .filter((p): p is ProfileRecord => p !== null);
  return { profiles, changed };
}

export function normalizeLastProfileByService(raw: unknown = {}): LastProfileByService {
  const last = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    messenger: last.messenger != null ? String(last.messenger) : null,
    discord: last.discord != null ? String(last.discord) : null,
  };
}

export interface MultiServiceSettingsBase {
  activeService?: ServiceType;
  exclusiveService?: boolean;
  lastProfileByService?: LastProfileByService;
  [key: string]: unknown;
}

export function applyMultiServiceSettings<T extends MultiServiceSettingsBase>(
  raw: Partial<T> = {},
  base: T = {} as T,
): T & {
  activeService: ServiceType;
  exclusiveService: boolean;
  lastProfileByService: LastProfileByService;
} {
  const exclusiveDefault = base.exclusiveService !== undefined ? !!base.exclusiveService : true;
  return {
    ...base,
    ...raw,
    activeService: normalizeService(raw.activeService ?? base.activeService ?? SERVICE_MESSENGER),
    exclusiveService:
      raw.exclusiveService !== undefined ? !!raw.exclusiveService : exclusiveDefault,
    lastProfileByService: normalizeLastProfileByService(
      raw.lastProfileByService ?? base.lastProfileByService,
    ),
  };
}

export function profilesForService(profiles: ProfileRecord[], service: unknown): ProfileRecord[] {
  const svc = normalizeService(service);
  if (!Array.isArray(profiles)) return [];
  return profiles.filter((p) => p && normalizeService(p.service) === svc);
}

export function pickProfileIdForService(
  profiles: ProfileRecord[],
  service: unknown,
  lastProfileByService: Partial<LastProfileByService> = {},
): string | null {
  const list = profilesForService(profiles, service);
  if (list.length === 0) return null;
  const preferred = lastProfileByService[normalizeService(service)];
  if (preferred && list.some((p) => p.id === preferred)) return preferred;
  return list[0].id;
}
