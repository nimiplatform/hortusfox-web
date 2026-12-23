// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  encodeHortusFoxProxyBaseUrl,
  handleHortusFoxProxyRequest,
  HORTUSFOX_CONFIRM_ACTION_HEADER,
  HORTUSFOX_USER_CONFIRMED_HEADER,
  HortusFoxConnectionStore,
  HortusFoxOriginAllowlist,
  testHortusFoxConnection,
  type HortusFoxSecretCipher,
} from '../src-electron/hortusfox-proxy';
import { createHortusFoxSessionLifecycleHandlers } from '../src-electron/hortusfox-session-lifecycle';
import {
  addPlant,
  addPlantCareLog,
  addTask,
  adjustInventoryAmount,
  fetchHortusFoxSnapshot,
  fetchPlantLogs,
  getPlantDetail,
  removePlant,
  searchPlants,
  updatePlantAttribute,
} from '../src/hortusfox/api';
import { startHortusFoxTestServer, type HortusFoxTestServerHandle } from './hortusfox-test-server';

function createMockCipher(available = true): HortusFoxSecretCipher {
  return {
    isAvailable: () => available,
    encrypt: (plaintext) => `enc::${Buffer.from(plaintext, 'utf8').toString('base64')}`,
    decrypt: (ciphertext) => {
      if (!ciphertext.startsWith('enc::')) throw new Error('bad ciphertext');
      return Buffer.from(ciphertext.slice(5), 'base64').toString('utf8');
    },
  };
}

describe('HortusFox real protocol, safeStorage custody, proxy POST body injection, and safety guards', () => {
  let server: HortusFoxTestServerHandle;
  let tempDir: string;
  const rendererOrigin = 'http://127.0.0.1:4449';

  beforeAll(async () => {
    server = await startHortusFoxTestServer('hf_live_secret_token_9911');
    tempDir = await mkdtemp(path.join(os.tmpdir(), 'hortusfox-companion-test-'));
  });

  afterAll(async () => {
    await server.close();
    await rm(tempDir, { recursive: true, force: true });
  });

  it('encrypts API key with safeStorage cipher, purges legacy plaintext apiKey, and handles session-only fallback', async () => {
    const connFile = path.join(tempDir, 'connection.json');
    const allowFile = path.join(tempDir, 'allowlist.json');
    const allowlist = new HortusFoxOriginAllowlist(allowFile);
    const cipher = createMockCipher(true);
    const store = new HortusFoxConnectionStore(connFile, allowlist, cipher);

    const saved = await store.save({
      serverUrl: server.baseUrl,
      apiKey: server.apiKey,
      label: 'Sunroom Greenhouse',
    });
    expect(saved.sessionOnly).toBe(false);

    const diskRaw = await readFile(connFile, 'utf8');
    expect(diskRaw).not.toContain(server.apiKey);
    expect(diskRaw).toContain('apiKeyEncrypted');

    const reloaded = new HortusFoxConnectionStore(connFile, allowlist, cipher);
    const loaded = await reloaded.load();
    expect(loaded?.apiKey).toBe(server.apiKey);
    expect(reloaded.getPublicProfile()?.hasApiKey).toBe(true);

    // Simulate legacy plaintext apiKey file -> must be purged and produce reconnect hint
    const legacyFile = path.join(tempDir, 'legacy-connection.json');
    await writeFile(
      legacyFile,
      JSON.stringify({ serverUrl: server.baseUrl, apiKey: 'plaintext_legacy_key', label: 'Old' }),
      'utf8',
    );
    const legacyStore = new HortusFoxConnectionStore(legacyFile, allowlist, cipher);
    const legacyLoaded = await legacyStore.load();
    expect(legacyLoaded).toBeNull();
    expect(legacyStore.getReconnectHint()?.reason).toBe('legacy-plaintext-purged');
    const purgedRaw = await readFile(legacyFile, 'utf8');
    expect(purgedRaw).not.toContain('plaintext_legacy_key');

    // Unavailable OS safeStorage -> stays sessionOnly in memory without writing secret to disk
    const sessionFile = path.join(tempDir, 'session-only.json');
    const sessionStore = new HortusFoxConnectionStore(sessionFile, allowlist, createMockCipher(false));
    const sessionSaved = await sessionStore.save({
      serverUrl: server.baseUrl,
      apiKey: server.apiKey,
    });
    expect(sessionSaved.sessionOnly).toBe(true);
    const sessionDisk = await readFile(sessionFile, 'utf8');
    expect(sessionDisk).not.toContain(server.apiKey);
  });

  it('validates live connection, rejects bad credentials, and blocks SSRF metadata hosts', async () => {
    const okResult = await testHortusFoxConnection({
      serverUrl: server.baseUrl,
      apiKey: server.apiKey,
    });
    expect(okResult.ok).toBe(true);
    expect(okResult.locationCount).toBe(2);
    expect(okResult.plantCount).toBe(1);

    const badKey = await testHortusFoxConnection({
      serverUrl: server.baseUrl,
      apiKey: 'wrong_token',
    });
    expect(badKey.ok).toBe(false);
    expect(badKey.statusCode).toBe(403);

    const ssrf = await testHortusFoxConnection({
      serverUrl: 'http://169.254.169.254',
      apiKey: server.apiKey,
    });
    expect(ssrf.ok).toBe(false);
    expect(ssrf.statusCode).toBe(403);
  });

  it('injects API key strictly in POST form body (never URL query), strips spoofed renderer token, and completes real CRUD lifecycle', async () => {
    const allowlist = new HortusFoxOriginAllowlist(null, [server.baseUrl]);
    const proxyBaseUrl = encodeHortusFoxProxyBaseUrl(server.baseUrl, rendererOrigin);
    let destructiveUnlocked = false;

    const proxyFetch: typeof fetch = (input, init) => {
      const req = input instanceof Request ? input : new Request(String(input), init);
      return handleHortusFoxProxyRequest(req, {
        allowlist,
        activeServerUrl: server.baseUrl,
        getActiveApiKeyForOrigin: (origin) =>
          origin === new URL(server.baseUrl).origin ? server.apiKey : null,
        isDestructiveUnlocked: () => destructiveUnlocked,
        rendererOrigin,
      });
    };

    const beforeCount = server.observedRequests.length;

    // GET request must be blocked fail-closed (no token in query strings)
    const getBlocked = await proxyFetch(`${proxyBaseUrl}/api/plants/list?token=leak`, {
      method: 'GET',
    });
    expect(getBlocked.status).toBe(403);

    // Even if renderer attempts to spoof token in form body, proxy overrides with safeStorage key
    const spoofAttempt = await proxyFetch(`${proxyBaseUrl}/api/locations/list`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: 'spoofed_from_renderer', only_active: '1' }).toString(),
    });
    expect(spoofAttempt.status).toBe(200);

    const initialSnapshot = await fetchHortusFoxSnapshot(proxyBaseUrl, null, proxyFetch);
    expect(initialSnapshot.locations).toHaveLength(2);
    expect(initialSnapshot.plants).toHaveLength(1);
    expect(initialSnapshot.tasks).toHaveLength(1);
    expect(initialSnapshot.inventory[0]?.amount).toBe(3);

    // Verify zero proxied requests carried query parameters and all carried the real safeStorage POST form token
    const proxiedRequests = server.observedRequests.slice(beforeCount);
    expect(proxiedRequests.length).toBeGreaterThanOrEqual(5);
    expect(proxiedRequests.every((r) => r.query === '' && r.formBody.token === server.apiKey)).toBe(
      true,
    );

    // Create -> Search -> Detail -> Watering update -> Care log -> Task -> Inventory increment
    const newId = await addPlant(
      proxyBaseUrl,
      { name: 'Rosemary Bush', location: 2 },
      proxyFetch,
    );
    expect(newId).toBeGreaterThan(1);

    const searchRes = await searchPlants(proxyBaseUrl, 'rosemary', proxyFetch);
    expect(searchRes.some((p) => p.id === newId)).toBe(true);

    await updatePlantAttribute(
      proxyBaseUrl,
      { plantId: newId, attribute: 'last_watered', value: '2026-12-23' },
      proxyFetch,
    );
    const detail = await getPlantDetail(proxyBaseUrl, newId, proxyFetch);
    expect(detail.plant?.last_watered).toBe('2026-12-23');

    const logId = await addPlantCareLog(
      proxyBaseUrl,
      newId,
      'Watered thoroughly and pruned woody tips.',
      proxyFetch,
    );
    expect(logId).toBeGreaterThan(0);
    const plantLogs = await fetchPlantLogs(proxyBaseUrl, newId, proxyFetch);
    expect(plantLogs.some((l) => l.content.includes('pruned woody tips'))).toBe(true);

    const taskId = await addTask(
      proxyBaseUrl,
      { title: 'Check Rosemary drainage', dueDate: '2026-12-28', plantId: newId },
      proxyFetch,
    );
    expect(taskId).toBeGreaterThan(0);

    await adjustInventoryAmount(proxyBaseUrl, 1, 1, proxyFetch);
    const afterSnap = await fetchHortusFoxSnapshot(proxyBaseUrl, null, proxyFetch);
    expect(afterSnap.inventory[0]?.amount).toBe(4);

    // Fail-closed safety guard: destructive plant removal blocked while locked
    await expect(removePlant(proxyBaseUrl, newId, proxyFetch)).rejects.toThrow(/403|locked|safety/iu);

    // Even when unlocked, missing explicit confirmation headers must still return 403
    destructiveUnlocked = true;
    const missingConfirmRes = await proxyFetch(`${proxyBaseUrl}/api/plants/remove`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ plant: String(newId) }).toString(),
    });
    expect(missingConfirmRes.status).toBe(403);

    // Unconditionally forbidden admin/backup routes remain blocked even when destructive unlocked
    for (const forbidden of ['/api/backup/import', '/api/attribute/schema/add']) {
      const forbiddenRes = await proxyFetch(`${proxyBaseUrl}${forbidden}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          [HORTUSFOX_USER_CONFIRMED_HEADER]: 'true',
          [HORTUSFOX_CONFIRM_ACTION_HEADER]: 'remove-plant',
        },
        body: '',
      });
      expect(forbiddenRes.status).toBe(403);
    }

    // Unlocked + explicit confirmation headers allows removing the plant
    await removePlant(proxyBaseUrl, newId, proxyFetch);
    const postDeleteSnap = await fetchHortusFoxSnapshot(proxyBaseUrl, null, proxyFetch);
    expect(postDeleteSnap.plants.some((p) => p.id === newId)).toBe(false);
  });

  it('relocks safety, clears credentials, and resets renderer on session invalidation', async () => {
    const order: string[] = [];
    const handlers = createHortusFoxSessionLifecycleHandlers({
      onRelockSafety: () => order.push('relock'),
      onClearCredentials: async () => {
        order.push('clear');
      },
      resetRenderer: () => order.push('reset'),
    });

    handlers.onSessionInvalidated();
    await vi.waitFor(() => {
      expect(order).toEqual(['relock', 'clear', 'reset']);
    });
  });
});
