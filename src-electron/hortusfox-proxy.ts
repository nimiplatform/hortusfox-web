import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const HORTUSFOX_PROXY_PREFIX = '/_hortusfox_proxy';
export const HORTUSFOX_USER_CONFIRMED_HEADER = 'x-hortusfox-user-confirmed';
export const HORTUSFOX_CONFIRM_ACTION_HEADER = 'x-hortusfox-confirm-action';
export const DEFAULT_HORTUSFOX_URL = 'http://127.0.0.1:8080';

const MAX_REDIRECT_HOPS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const ALLOWED_METHODS = new Set(['POST']);

const METHOD_OVERRIDE_HEADERS = [
  'x-http-method-override',
  'x-http-method',
  'x-method-override',
] as const;
const METHOD_OVERRIDE_QUERY_KEYS = new Set(['_method', 'method']);

const CREDENTIAL_QUERY_KEYS = new Set([
  'access_token',
  'api_key',
  'apikey',
  'auth',
  'key',
  'password',
  'secret',
  'session',
  'token',
]);

const STRIPPED_RESPONSE_HEADERS = new Set([
  'clear-site-data',
  'connection',
  'content-security-policy',
  'content-security-policy-report-only',
  'keep-alive',
  'location',
  'proxy-authenticate',
  'proxy-authorization',
  'set-cookie',
  'set-cookie2',
  'strict-transport-security',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'x-frame-options',
]);

const BLOCKED_METADATA_HOSTS = new Set([
  '0.0.0.0',
  '100.100.100.200',
  '169.254.169.254',
  '169.254.170.2',
  '::',
  '[::]',
  '[::ffff:169.254.169.254]',
  '[::ffff:a9fe:a9fe]',
  '[::ffff:a9fe:aa02]',
  '[fd00:ec2::254]',
  'fd00:ec2::254',
  'instance-data',
  'metadata',
  'metadata.google.internal',
  'hortusfox.invalid',
]);

const STANDARD_ALLOWED_ROUTES = new Set([
  '/api/locations/list',
  '/api/locations/info',
  '/api/plants/list',
  '/api/plants/get',
  '/api/plants/search',
  '/api/plants/add',
  '/api/plants/update',
  '/api/plants/log/fetch',
  '/api/plants/log/add',
  '/api/plants/log/edit',
  '/api/tasks/fetch',
  '/api/tasks/add',
  '/api/tasks/edit',
  '/api/inventory/fetch',
  '/api/inventory/add',
  '/api/inventory/edit',
  '/api/inventory/amount/inc',
  '/api/inventory/amount/dec',
  '/api/calendar/fetch',
  '/api/calendar/add',
]);

const DESTRUCTIVE_GUARDED_ROUTES = new Map<string, string>([
  ['/api/plants/remove', 'remove-plant'],
  ['/api/plants/log/remove', 'remove-log'],
  ['/api/tasks/remove', 'remove-task'],
  ['/api/inventory/remove', 'remove-inventory'],
  ['/api/location/remove', 'remove-location'],
  ['/api/calendar/remove', 'remove-calendar'],
]);

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return true;
  if (BLOCKED_METADATA_HOSTS.has(normalized)) return true;
  if (normalized.endsWith('.invalid')) return true;
  if (normalized.startsWith('169.254.')) return true;
  if (
    normalized.startsWith('[fe80:') ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('[::ffff:a9fe:')
  ) {
    return true;
  }
  return false;
}

async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  await mkdir(dir, { mode: 0o700, recursive: true });
  const suffix = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  const tempPath = `${filePath}.tmp-${suffix}`;
  try {
    await writeFile(tempPath, content, { encoding: 'utf8', mode: 0o600 });
    await rename(tempPath, filePath);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export class HortusFoxProxyValidationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'HortusFoxProxyValidationError';
    this.statusCode = statusCode;
  }
}

export interface HortusFoxSecretCipher {
  readonly isAvailable: () => boolean;
  readonly encrypt: (plaintext: string) => string;
  readonly decrypt: (ciphertext: string) => string;
}

export type HortusFoxReconnectReason =
  | 'legacy-plaintext-purged'
  | 'encryption-unavailable'
  | 'session-only-reconnect';

export interface HortusFoxReconnectHint {
  readonly serverUrl: string;
  readonly label: string;
  readonly reason: HortusFoxReconnectReason;
}

export interface HortusFoxConnectionProfile {
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly apiKey: string;
  readonly label: string;
  readonly updatedAt: string;
  readonly sessionOnly: boolean;
}

export interface HortusFoxPublicConnectionProfile {
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly label: string;
  readonly hasApiKey: true;
  readonly updatedAt: string;
  readonly sessionOnly: boolean;
}

export interface HortusFoxConnectionTestResult {
  readonly ok: boolean;
  readonly statusCode: number;
  readonly serverUrl?: string;
  readonly serverOrigin?: string;
  readonly locationCount?: number;
  readonly plantCount?: number;
  readonly error?: string;
}

export interface ParsedHortusFoxProxyTarget {
  readonly targetOrigin: string;
  readonly targetUrl: URL;
  readonly canonicalPathSegments: readonly string[];
  readonly canonicalPathname: string;
  readonly rawRestPathname: string;
}

export interface HortusFoxProxyHandlerOptions {
  readonly allowlist: HortusFoxOriginAllowlist;
  readonly activeServerUrl?: string | null;
  readonly getActiveApiKeyForOrigin?: (origin: string) => string | null;
  readonly getActiveServerBasePath?: (origin: string) => string | null;
  /** Defaults strictly to `false` (fail-closed destructive/admin guard). */
  readonly isDestructiveUnlocked?: () => boolean;
  readonly fetchImpl?: typeof fetch;
  readonly rendererOrigin: string;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

export function isHortusFoxProxyPathname(pathname: string): boolean {
  return (
    pathname === HORTUSFOX_PROXY_PREFIX ||
    pathname.startsWith(`${HORTUSFOX_PROXY_PREFIX}/`)
  );
}

export function parseCanonicalPathSegments(rawPathname: string): readonly string[] {
  if (typeof rawPathname !== 'string' || hasControlChars(rawPathname)) {
    throw new HortusFoxProxyValidationError('Proxy target path contains control characters.', 400);
  }
  if (rawPathname.includes('\\')) {
    throw new HortusFoxProxyValidationError('Proxy target path contains forbidden characters.', 400);
  }
  const trimmedStart = rawPathname.startsWith('/') ? rawPathname.slice(1) : rawPathname;
  if (trimmedStart === '') return [];
  const rawSegments = trimmedStart.split('/');
  const canonical: string[] = [];
  for (let i = 0; i < rawSegments.length; i += 1) {
    const rawSegment = rawSegments[i] ?? '';
    if (rawSegment === '') {
      if (i === rawSegments.length - 1) continue;
      throw new HortusFoxProxyValidationError('Proxy target path contains empty segments.', 400);
    }
    if (/%2f|%5c|%00/iu.test(rawSegment)) {
      throw new HortusFoxProxyValidationError(
        'Proxy target path contains encoded path separators or NUL bytes.',
        400,
      );
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(rawSegment);
    } catch {
      throw new HortusFoxProxyValidationError('Proxy target path has invalid percent-encoding.', 400);
    }
    if (
      decoded.includes('\0') ||
      hasControlChars(decoded) ||
      decoded.includes('/') ||
      decoded.includes('\\') ||
      decoded === '.' ||
      decoded === '..' ||
      /%2f|%5c|%00|%2e/iu.test(decoded)
    ) {
      throw new HortusFoxProxyValidationError(
        'Proxy target path traversal or control sequence is forbidden.',
        400,
      );
    }
    canonical.push(decoded);
  }
  return canonical;
}

function buildCanonicalPathname(segments: readonly string[]): string {
  if (segments.length === 0) return '/';
  return `/${segments.map((s) => encodeURIComponent(s)).join('/')}`;
}

export function validateHortusFoxServerOrigin(rawUrl: string): string {
  if (typeof rawUrl !== 'string') {
    throw new HortusFoxProxyValidationError('HortusFox server URL must be a string.');
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || hasControlChars(trimmed)) {
    throw new HortusFoxProxyValidationError('HortusFox server URL is empty or invalid.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new HortusFoxProxyValidationError(
      'HortusFox server URL must be a valid http:// or https:// URL.',
    );
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new HortusFoxProxyValidationError(
      'Only http:// and https:// HortusFox URLs are allowed.',
    );
  }
  if (parsed.username || parsed.password) {
    throw new HortusFoxProxyValidationError(
      'Server URL must not embed credentials; enter your API key separately.',
    );
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new HortusFoxProxyValidationError(
      `Host "${parsed.hostname}" is blocked by security policy.`,
      403,
    );
  }
  if (isHortusFoxProxyPathname(parsed.pathname)) {
    throw new HortusFoxProxyValidationError('Server URL cannot target the local proxy path.');
  }
  return parsed.origin;
}

export function normalizeHortusFoxServerUrl(rawUrl: string): string {
  const origin = validateHortusFoxServerOrigin(rawUrl);
  const parsed = new URL(rawUrl.trim());
  if (parsed.search || parsed.hash) {
    throw new HortusFoxProxyValidationError(
      'Server URL must not contain query parameters or hash fragments.',
    );
  }
  const canonicalSegments = parseCanonicalPathSegments(parsed.pathname);
  const subpath = canonicalSegments.length > 0 ? buildCanonicalPathname(canonicalSegments) : '';
  return `${origin}${subpath}`;
}

export function validateHortusFoxApiKey(rawKey: unknown): string {
  if (typeof rawKey !== 'string') {
    throw new HortusFoxProxyValidationError('HortusFox API key is required.');
  }
  const trimmed = rawKey.trim();
  if (!trimmed || trimmed.length > 1024 || hasControlChars(trimmed)) {
    throw new HortusFoxProxyValidationError(
      'HortusFox API key must be non-empty and free of control characters.',
    );
  }
  return trimmed;
}

export function toPublicConnectionProfile(
  profile: HortusFoxConnectionProfile,
): HortusFoxPublicConnectionProfile {
  return {
    serverUrl: profile.serverUrl,
    serverOrigin: profile.serverOrigin,
    label: profile.label,
    hasApiKey: true,
    updatedAt: profile.updatedAt,
    sessionOnly: profile.sessionOnly,
  };
}

export class HortusFoxOriginAllowlist {
  private readonly origins = new Set<string>();
  private readonly storageFilePath: string | null;

  constructor(storageFilePath: string | null = null, initialUrls: readonly string[] = []) {
    this.storageFilePath = storageFilePath;
    for (const rawUrl of initialUrls) {
      try {
        this.origins.add(validateHortusFoxServerOrigin(rawUrl));
      } catch {
        // Ignore invalid initial entries.
      }
    }
  }

  isAllowed(origin: string): boolean {
    try {
      return this.origins.has(validateHortusFoxServerOrigin(origin));
    } catch {
      return false;
    }
  }

  list(): readonly string[] {
    return [...this.origins].sort();
  }

  async load(): Promise<void> {
    if (!this.storageFilePath) return;
    try {
      const raw = await readFile(this.storageFilePath, 'utf8');
      const parsed = JSON.parse(raw) as { origins?: unknown };
      this.origins.clear();
      if (Array.isArray(parsed?.origins)) {
        for (const item of parsed.origins) {
          if (typeof item === 'string') {
            try {
              this.origins.add(validateHortusFoxServerOrigin(item));
            } catch {
              // Skip invalid entries.
            }
          }
        }
      }
    } catch {
      this.origins.clear();
    }
  }

  async syncOrigins(rawUrls: readonly string[]): Promise<readonly string[]> {
    const next = new Set<string>();
    for (const item of rawUrls) {
      if (typeof item === 'string' && item.trim()) {
        next.add(validateHortusFoxServerOrigin(item));
      }
    }
    this.origins.clear();
    for (const origin of next) this.origins.add(origin);
    await this.persist();
    return this.list();
  }

  async clear(): Promise<void> {
    this.origins.clear();
    if (this.storageFilePath) {
      await rm(this.storageFilePath, { force: true }).catch(() => undefined);
    }
  }

  private async persist(): Promise<void> {
    if (!this.storageFilePath) return;
    await writeFileAtomic(
      this.storageFilePath,
      `${JSON.stringify({ origins: this.list() }, null, 2)}\n`,
    );
  }
}

interface StoredConnectionFilePayload {
  readonly serverUrl?: unknown;
  readonly serverOrigin?: unknown;
  readonly label?: unknown;
  readonly apiKey?: unknown;
  readonly apiKeyEncrypted?: unknown;
  readonly updatedAt?: unknown;
}

export class HortusFoxConnectionStore {
  private profile: HortusFoxConnectionProfile | null = null;
  private reconnectHint: HortusFoxReconnectHint | null = null;
  private readonly storageFilePath: string | null;
  private readonly allowlist: HortusFoxOriginAllowlist;
  private readonly cipher?: HortusFoxSecretCipher;

  constructor(
    storageFilePath: string | null,
    allowlist: HortusFoxOriginAllowlist,
    cipher?: HortusFoxSecretCipher,
  ) {
    this.storageFilePath = storageFilePath;
    this.allowlist = allowlist;
    this.cipher = cipher;
  }

  private async writeDiskPayload(payload: Record<string, unknown>): Promise<void> {
    if (!this.storageFilePath) return;
    await writeFileAtomic(this.storageFilePath, `${JSON.stringify(payload, null, 2)}\n`);
  }

  async load(): Promise<HortusFoxConnectionProfile | null> {
    if (!this.storageFilePath) {
      await this.allowlist.syncOrigins(this.profile ? [this.profile.serverOrigin] : []);
      return this.profile;
    }

    let raw: string;
    try {
      raw = await readFile(this.storageFilePath, 'utf8');
    } catch {
      this.profile = null;
      this.reconnectHint = null;
      await this.allowlist.syncOrigins([]);
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as StoredConnectionFilePayload | null;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Invalid HortusFox connection payload.');
      }
      const serverUrl = normalizeHortusFoxServerUrl(
        typeof parsed.serverUrl === 'string' ? parsed.serverUrl : '',
      );
      const serverOrigin = new URL(serverUrl).origin;
      const rawLabel = typeof parsed.label === 'string' ? parsed.label.trim() : '';
      const label =
        rawLabel && !hasControlChars(rawLabel) ? rawLabel.slice(0, 80) : new URL(serverUrl).host;
      const updatedAt =
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()
          ? parsed.updatedAt.trim()
          : new Date().toISOString();

      const hasLegacyPlaintext =
        typeof parsed.apiKey === 'string' && parsed.apiKey.trim().length > 0;
      const hasEncryptedField =
        typeof parsed.apiKeyEncrypted === 'string' && parsed.apiKeyEncrypted.trim().length > 0;

      let apiKey: string | null = null;
      if (hasEncryptedField && this.cipher?.isAvailable()) {
        try {
          apiKey = validateHortusFoxApiKey(
            this.cipher.decrypt((parsed.apiKeyEncrypted as string).trim()),
          );
        } catch {
          apiKey = null;
        }
      }

      if (apiKey) {
        if (hasLegacyPlaintext || 'apiKey' in parsed) {
          await this.writeDiskPayload({
            serverUrl,
            serverOrigin,
            label,
            apiKeyEncrypted: (parsed.apiKeyEncrypted as string).trim(),
            updatedAt,
          });
        }
        this.profile = { serverUrl, serverOrigin, apiKey, label, updatedAt, sessionOnly: false };
        this.reconnectHint = null;
        await this.allowlist.syncOrigins([serverOrigin]);
        return this.profile;
      }

      this.profile = null;
      if (hasLegacyPlaintext || 'apiKey' in parsed) {
        await this.writeDiskPayload({ serverUrl, serverOrigin, label, updatedAt });
        this.reconnectHint = { serverUrl, label, reason: 'legacy-plaintext-purged' };
      } else if (hasEncryptedField) {
        this.reconnectHint = { serverUrl, label, reason: 'encryption-unavailable' };
      } else {
        this.reconnectHint = { serverUrl, label, reason: 'session-only-reconnect' };
      }
      await this.allowlist.syncOrigins([]);
      return null;
    } catch {
      if (raw.includes('apiKey')) {
        await rm(this.storageFilePath, { force: true }).catch(() => undefined);
      }
      this.profile = null;
      this.reconnectHint = null;
      await this.allowlist.syncOrigins([]);
      return null;
    }
  }

  get(): HortusFoxConnectionProfile | null {
    return this.profile;
  }

  getPublicProfile(): HortusFoxPublicConnectionProfile | null {
    return this.profile ? toPublicConnectionProfile(this.profile) : null;
  }

  getReconnectHint(): HortusFoxReconnectHint | null {
    return this.reconnectHint;
  }

  getBasePathnameForOrigin(origin: string): string | null {
    if (!this.profile) return null;
    try {
      if (validateHortusFoxServerOrigin(origin) !== this.profile.serverOrigin) return null;
      return new URL(this.profile.serverUrl).pathname;
    } catch {
      return null;
    }
  }

  getApiKeyForOrigin(origin: string): string | null {
    if (!this.profile) return null;
    try {
      if (validateHortusFoxServerOrigin(origin) !== this.profile.serverOrigin) return null;
    } catch {
      return null;
    }
    return this.profile.apiKey;
  }

  async save(input: {
    readonly serverUrl: string;
    readonly apiKey: string;
    readonly label?: string;
  }): Promise<HortusFoxConnectionProfile> {
    const serverUrl = normalizeHortusFoxServerUrl(input.serverUrl);
    const serverOrigin = new URL(serverUrl).origin;
    const apiKey = validateHortusFoxApiKey(input.apiKey);
    const rawLabel = typeof input.label === 'string' ? input.label.trim() : '';
    const label =
      rawLabel && !hasControlChars(rawLabel) ? rawLabel.slice(0, 80) : new URL(serverUrl).host;

    let encryptedKey: string | null = null;
    if (this.cipher?.isAvailable()) {
      try {
        const candidate = this.cipher.encrypt(apiKey);
        if (typeof candidate === 'string' && candidate.trim()) {
          encryptedKey = candidate.trim();
        }
      } catch {
        encryptedKey = null;
      }
    }
    const sessionOnly = encryptedKey === null;

    const next: HortusFoxConnectionProfile = {
      serverUrl,
      serverOrigin,
      apiKey,
      label,
      updatedAt: new Date().toISOString(),
      sessionOnly,
    };

    this.profile = next;
    this.reconnectHint = null;
    try {
      if (this.storageFilePath) {
        await this.writeDiskPayload({
          serverUrl: next.serverUrl,
          serverOrigin: next.serverOrigin,
          label: next.label,
          ...(encryptedKey ? { apiKeyEncrypted: encryptedKey } : {}),
          updatedAt: next.updatedAt,
        });
      }
      await this.allowlist.syncOrigins([serverOrigin]);
    } catch (error) {
      this.profile = null;
      await this.allowlist.clear().catch(() => undefined);
      throw error;
    }
    return next;
  }

  async clear(): Promise<void> {
    this.profile = null;
    this.reconnectHint = null;
    await this.allowlist.clear();
    if (this.storageFilePath) {
      await rm(this.storageFilePath, { force: true }).catch(() => undefined);
    }
  }
}

export function encodeHortusFoxProxyBaseUrl(rawServerUrl: string, proxyOrigin: string): string {
  const trimmed = rawServerUrl.trim();
  const normalizedProxyOrigin = new URL(proxyOrigin).origin;
  const existingPrefix = `${normalizedProxyOrigin}${HORTUSFOX_PROXY_PREFIX}/`;
  if (trimmed.startsWith(existingPrefix)) return trimmed.replace(/\/+$/u, '');

  const normalizedServerUrl = normalizeHortusFoxServerUrl(trimmed);
  const parsed = new URL(normalizedServerUrl);
  const scheme = parsed.protocol === 'https:' ? 'https' : 'http';
  const hostSegment = parsed.hostname.includes(':')
    ? encodeURIComponent(parsed.host)
    : parsed.host;
  const cleanSubpath = parsed.pathname.replace(/\/+$/u, '');
  const subpath = cleanSubpath === '/' ? '' : cleanSubpath;
  return `${normalizedProxyOrigin}${HORTUSFOX_PROXY_PREFIX}/${scheme}/${hostSegment}${subpath}`;
}

export function parseHortusFoxProxyRequestUrl(
  requestUrl: URL,
  activeServerUrl?: string | null,
): ParsedHortusFoxProxyTarget {
  if (hasControlChars(requestUrl.href)) {
    throw new HortusFoxProxyValidationError('Proxy request URL contains control characters.');
  }
  const prefixWithSlash = `${HORTUSFOX_PROXY_PREFIX}/`;
  if (!requestUrl.pathname.startsWith(prefixWithSlash)) {
    throw new HortusFoxProxyValidationError('Invalid HortusFox proxy path prefix.');
  }
  const remainder = requestUrl.pathname.slice(prefixWithSlash.length);
  const segments = remainder.split('/');
  const schemeSegment = segments[0] ?? '';
  const rawHostSegment = segments[1] ?? '';

  if (schemeSegment !== 'http' && schemeSegment !== 'https') {
    if (!activeServerUrl) {
      throw new HortusFoxProxyValidationError('No HortusFox server is currently configured.', 403);
    }
    const normalizedBase = normalizeHortusFoxServerUrl(activeServerUrl);
    const baseParsed = new URL(normalizedBase);
    const baseSegments = parseCanonicalPathSegments(baseParsed.pathname);
    const rawRestPathname = `/${remainder}`;
    const restSegments = parseCanonicalPathSegments(rawRestPathname);
    const canonicalPathSegments = [...baseSegments, ...restSegments];
    const canonicalPathname = buildCanonicalPathname(canonicalPathSegments);
    const targetUrl = new URL(baseParsed.origin);
    targetUrl.pathname = canonicalPathname;
    targetUrl.search = '';
    return {
      targetOrigin: baseParsed.origin,
      targetUrl,
      canonicalPathSegments,
      canonicalPathname,
      rawRestPathname:
        baseSegments.length > 0
          ? `${buildCanonicalPathname(baseSegments)}${rawRestPathname}`
          : rawRestPathname,
    };
  }

  if (!rawHostSegment) {
    throw new HortusFoxProxyValidationError('Proxy host segment is missing.');
  }
  let decodedHost: string;
  try {
    decodedHost = decodeURIComponent(rawHostSegment);
  } catch {
    throw new HortusFoxProxyValidationError('Proxy host segment has invalid percent-encoding.');
  }
  if (!decodedHost || hasControlChars(decodedHost) || /[\\/?#@\s]/u.test(decodedHost)) {
    throw new HortusFoxProxyValidationError('Proxy host segment contains forbidden characters.');
  }
  let candidateBase: URL;
  try {
    candidateBase = new URL(`${schemeSegment}://${decodedHost}`);
  } catch {
    throw new HortusFoxProxyValidationError('Proxy host is not a valid origin.');
  }
  if (candidateBase.host.toLowerCase() !== decodedHost.toLowerCase() || candidateBase.pathname !== '/') {
    throw new HortusFoxProxyValidationError('Proxy host failed canonical verification.');
  }

  const targetOrigin = validateHortusFoxServerOrigin(candidateBase.origin);
  const restSegments = segments.slice(2);
  const rawRestPathname = restSegments.length > 0 ? `/${restSegments.join('/')}` : '/';
  const canonicalPathSegments = parseCanonicalPathSegments(rawRestPathname);
  const canonicalPathname = buildCanonicalPathname(canonicalPathSegments);
  const targetUrl = new URL(targetOrigin);
  targetUrl.pathname = canonicalPathname;
  // Never pass query strings to HortusFox API — all params + token travel strictly in POST body
  targetUrl.search = '';
  if (targetUrl.origin !== targetOrigin) {
    throw new HortusFoxProxyValidationError('Resolved target URL escaped target origin.', 403);
  }
  return { targetOrigin, targetUrl, canonicalPathSegments, canonicalPathname, rawRestPathname };
}

function assertNoMethodOverrideSmuggling(headers: Headers, url: URL): void {
  for (const headerName of METHOD_OVERRIDE_HEADERS) {
    if (headers.has(headerName)) {
      throw new HortusFoxProxyValidationError(
        `HTTP method override header "${headerName}" is forbidden by HortusFox safety policy.`,
        403,
      );
    }
  }
  for (const key of url.searchParams.keys()) {
    if (METHOD_OVERRIDE_QUERY_KEYS.has(key.trim().toLowerCase())) {
      throw new HortusFoxProxyValidationError(
        `HTTP method override query parameter "${key}" is forbidden by HortusFox safety policy.`,
        403,
      );
    }
  }
}

export function enforceHortusFoxSafetyPolicy(
  method: string,
  rawOrCanonicalPathname: string,
  headers: Headers,
  options: {
    readonly configuredBasePathname?: string;
    readonly destructiveUnlocked: boolean;
  },
): void {
  const normalizedMethod = method.toUpperCase();
  if (normalizedMethod !== 'POST') {
    throw new HortusFoxProxyValidationError(
      'HortusFox companion proxy strictly uses POST form bodies so API keys never appear in URL query strings.',
      403,
    );
  }
  const segments = parseCanonicalPathSegments(rawOrCanonicalPathname);
  const baseSegments = parseCanonicalPathSegments(options.configuredBasePathname ?? '/');
  const matchesBase =
    segments.length >= baseSegments.length && baseSegments.every((seg, i) => segments[i] === seg);
  if (!matchesBase) {
    throw new HortusFoxProxyValidationError(
      'Request path is outside the configured HortusFox server base path.',
      403,
    );
  }

  const relPath = buildCanonicalPathname(segments.slice(baseSegments.length));
  if (STANDARD_ALLOWED_ROUTES.has(relPath)) {
    return;
  }

  const expectedAction = DESTRUCTIVE_GUARDED_ROUTES.get(relPath);
  if (expectedAction) {
    if (!options.destructiveUnlocked) {
      throw new HortusFoxProxyValidationError(
        `Blocked by fail-closed HortusFox safety guard: destructive route "${relPath}" is locked until explicitly unlocked.`,
        403,
      );
    }
    if (
      headers.get(HORTUSFOX_USER_CONFIRMED_HEADER) !== 'true' ||
      headers.get(HORTUSFOX_CONFIRM_ACTION_HEADER) !== expectedAction
    ) {
      throw new HortusFoxProxyValidationError(
        `Destructive HortusFox "${expectedAction}" action requires explicit user confirmation headers.`,
        403,
      );
    }
    return;
  }

  throw new HortusFoxProxyValidationError(
    `HortusFox route "${relPath}" is blocked by companion security policy (admin/backup routes are forbidden).`,
    403,
  );
}

export async function handleHortusFoxProxyRequest(
  request: Request,
  options: HortusFoxProxyHandlerOptions,
): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const secFetchSite = request.headers.get('sec-fetch-site');
  const requestOrigin = request.headers.get('origin');
  if (
    secFetchSite === 'cross-site' ||
    (requestOrigin !== null && requestOrigin !== options.rendererOrigin)
  ) {
    return Response.json(
      { error: 'Cross-origin access to HortusFox proxy is forbidden.' },
      { status: 403 },
    );
  }

  const method = request.method.toUpperCase();
  if (method === 'OPTIONS') return new Response(null, { status: 204 });
  if (!ALLOWED_METHODS.has(method)) {
    return Response.json(
      { error: 'HortusFox proxy only accepts POST requests to keep API keys out of URLs.' },
      { status: 403 },
    );
  }

  const requestUrl = new URL(request.url);
  try {
    assertNoMethodOverrideSmuggling(request.headers, requestUrl);
  } catch (error) {
    const status = error instanceof HortusFoxProxyValidationError ? error.statusCode : 403;
    return Response.json({ error: error instanceof Error ? error.message : 'Forbidden.' }, { status });
  }

  let parsedTarget: ParsedHortusFoxProxyTarget;
  try {
    parsedTarget = parseHortusFoxProxyRequestUrl(requestUrl, options.activeServerUrl);
  } catch (error) {
    const status = error instanceof HortusFoxProxyValidationError ? error.statusCode : 400;
    return Response.json({ error: error instanceof Error ? error.message : 'Invalid URL.' }, { status });
  }

  if (!options.allowlist.isAllowed(parsedTarget.targetOrigin)) {
    return Response.json({ error: 'Target HortusFox host origin is not authorized.' }, { status: 403 });
  }

  let configuredBasePathname = '/';
  if (options.activeServerUrl !== undefined) {
    if (!options.activeServerUrl) {
      return Response.json({ error: 'No HortusFox server is currently connected.' }, { status: 403 });
    }
    const parsedActive = new URL(normalizeHortusFoxServerUrl(options.activeServerUrl));
    if (parsedActive.origin !== parsedTarget.targetOrigin) {
      return Response.json({ error: 'Target origin does not match active HortusFox server.' }, { status: 403 });
    }
    configuredBasePathname = parsedActive.pathname;
  } else if (options.getActiveServerBasePath) {
    const bp = options.getActiveServerBasePath(parsedTarget.targetOrigin);
    if (bp === null) {
      return Response.json({ error: 'Target origin does not match active HortusFox server.' }, { status: 403 });
    }
    configuredBasePathname = bp;
  }

  const apiKey = options.getActiveApiKeyForOrigin?.(parsedTarget.targetOrigin) ?? null;
  if (!apiKey) {
    return Response.json({ error: 'No active HortusFox API key available. Connect first.' }, { status: 401 });
  }

  const destructiveUnlocked = options.isDestructiveUnlocked?.() === true;
  try {
    enforceHortusFoxSafetyPolicy(method, parsedTarget.rawRestPathname, request.headers, {
      configuredBasePathname,
      destructiveUnlocked,
    });
  } catch (error) {
    const status = error instanceof HortusFoxProxyValidationError ? error.statusCode : 403;
    return Response.json({ error: error instanceof Error ? error.message : 'Forbidden.' }, { status });
  }

  // Parse incoming body (JSON or form-urlencoded) and inject `token=<apiKey>` strictly in POST form body
  const rawBody = await request.text();
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  const formParams = new URLSearchParams();
  if (rawBody.trim()) {
    if (contentType.includes('application/json')) {
      try {
        const obj = JSON.parse(rawBody) as Record<string, unknown>;
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          for (const [k, v] of Object.entries(obj)) {
            if (CREDENTIAL_QUERY_KEYS.has(k.toLowerCase()) || v === undefined || v === null) continue;
            formParams.set(k, String(v));
          }
        }
      } catch {
        return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
      }
    } else {
      const incoming = new URLSearchParams(rawBody);
      for (const [k, v] of incoming.entries()) {
        if (CREDENTIAL_QUERY_KEYS.has(k.toLowerCase())) continue;
        formParams.set(k, v);
      }
    }
  }
  formParams.set('token', apiKey);

  const forwardedHeaders = new Headers({
    accept: 'application/json',
    'accept-encoding': 'identity',
    'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
  });

  let currentUrl = new URL(parsedTarget.targetUrl.toString());
  const timeoutMs = options.timeoutMs ?? 20_000;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    let upstreamRes: Response;
    try {
      upstreamRes = await fetchImpl(currentUrl.toString(), {
        method: 'POST',
        headers: forwardedHeaders,
        body: formParams.toString(),
        redirect: 'manual',
        signal: controller.signal,
      });
    } catch (error) {
      return Response.json(
        {
          error:
            error instanceof Error
              ? `Failed to reach HortusFox server: ${error.message}`
              : 'Failed to reach HortusFox server.',
        },
        { status: 502 },
      );
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }

    if (REDIRECT_STATUSES.has(upstreamRes.status)) {
      const location = upstreamRes.headers.get('location');
      if (!location || hop === MAX_REDIRECT_HOPS) {
        return Response.json({ error: 'HortusFox upstream returned an unsupported redirect.' }, { status: 502 });
      }
      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
        validateHortusFoxServerOrigin(nextUrl.origin);
      } catch {
        return Response.json({ error: 'HortusFox upstream redirect target is forbidden.' }, { status: 502 });
      }
      if (nextUrl.origin !== parsedTarget.targetOrigin) {
        return Response.json({ error: 'Cross-origin redirects from HortusFox are blocked.' }, { status: 502 });
      }
      nextUrl.search = '';
      currentUrl = nextUrl;
      continue;
    }

    const outHeaders = new Headers();
    upstreamRes.headers.forEach((value, key) => {
      if (!STRIPPED_RESPONSE_HEADERS.has(key.toLowerCase())) {
        outHeaders.set(key, value);
      }
    });
    outHeaders.set('cache-control', 'no-store');
    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: outHeaders,
    });
  }

  return Response.json({ error: 'Too many redirects from HortusFox upstream.' }, { status: 502 });
}

export async function testHortusFoxConnection(input: {
  readonly serverUrl: string;
  readonly apiKey: string;
  readonly fetchImpl?: typeof fetch;
}): Promise<HortusFoxConnectionTestResult> {
  const fetchImpl = input.fetchImpl ?? globalThis.fetch;
  let serverUrl: string;
  let apiKey: string;
  try {
    serverUrl = normalizeHortusFoxServerUrl(input.serverUrl);
    apiKey = validateHortusFoxApiKey(input.apiKey);
  } catch (error) {
    return {
      ok: false,
      statusCode: error instanceof HortusFoxProxyValidationError ? error.statusCode : 400,
      error: error instanceof Error ? error.message : 'Invalid HortusFox settings.',
    };
  }

  const serverOrigin = new URL(serverUrl).origin;
  const body = new URLSearchParams({ token: apiKey }).toString();
  const headers = {
    accept: 'application/json',
    'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
  };

  try {
    const [locRes, plantRes] = await Promise.all([
      fetchImpl(`${serverUrl}/api/locations/list`, {
        method: 'POST',
        headers,
        body,
        redirect: 'manual',
      }),
      fetchImpl(`${serverUrl}/api/plants/list`, {
        method: 'POST',
        headers,
        body: new URLSearchParams({ token: apiKey, limit: '20' }).toString(),
        redirect: 'manual',
      }),
    ]);

    if (locRes.status === 403 || locRes.status === 401) {
      return {
        ok: false,
        statusCode: locRes.status,
        error: `HortusFox rejected the API key (HTTP ${locRes.status}).`,
      };
    }

    const locPayload = (await locRes.json().catch(() => null)) as {
      code?: number;
      list?: unknown[];
      msg?: string;
    } | null;

    if (!locRes.ok || (typeof locPayload?.code === 'number' && locPayload.code !== 200)) {
      return {
        ok: false,
        statusCode: locPayload?.code ?? locRes.status,
        error: locPayload?.msg || `HortusFox /api/locations/list returned HTTP ${locRes.status}.`,
      };
    }

    const plantPayload = plantRes.ok
      ? ((await plantRes.json().catch(() => null)) as { list?: unknown[] } | null)
      : null;

    return {
      ok: true,
      statusCode: locRes.status,
      serverUrl,
      serverOrigin,
      locationCount: Array.isArray(locPayload?.list) ? locPayload.list.length : 0,
      plantCount: Array.isArray(plantPayload?.list) ? plantPayload.list.length : 0,
    };
  } catch (error) {
    return {
      ok: false,
      statusCode: 0,
      error:
        error instanceof Error
          ? `Could not connect to HortusFox server: ${error.message}`
          : 'Could not connect to HortusFox server.',
    };
  }
}
