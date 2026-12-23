import type {
  HortusFoxInventoryItem,
  HortusFoxLiveSnapshot,
  HortusFoxLocation,
  HortusFoxPlant,
  HortusFoxPlantLogEntry,
  HortusFoxTask,
} from './types';

export const USER_CONFIRMED_HEADER = 'x-hortusfox-user-confirmed';
export const CONFIRM_ACTION_HEADER = 'x-hortusfox-confirm-action';

export class HortusFoxApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'HortusFoxApiError';
    this.status = status;
  }
}

async function postHortusFox<T extends { code?: number; msg?: string; error?: string }>(
  proxyBaseUrl: string,
  apiPath: string,
  params: Record<string, string | number | boolean | undefined> = {},
  options: {
    readonly headers?: Record<string, string>;
    readonly fetchImpl?: typeof fetch;
  } = {},
): Promise<T> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const base = proxyBaseUrl.replace(/\/+$/u, '');
  const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;

  const form = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) form.set(k, String(v));
  }

  const res = await fetchImpl(`${base}${cleanPath}`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
      ...options.headers,
    },
    body: form.toString(),
  });

  const text = await res.text();
  let parsed: T | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as T;
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    throw new HortusFoxApiError(
      parsed?.error || parsed?.msg || `HortusFox API returned HTTP ${res.status}`,
      res.status,
    );
  }
  if (parsed && typeof parsed.code === 'number' && parsed.code !== 200) {
    throw new HortusFoxApiError(
      parsed.msg || parsed.error || `HortusFox API returned code ${parsed.code}`,
      parsed.code,
    );
  }
  return (parsed ?? {}) as T;
}

export async function listLocations(
  proxyBaseUrl: string,
  fetchImpl?: typeof fetch,
): Promise<HortusFoxLocation[]> {
  const res = await postHortusFox<{ code?: number; list?: HortusFoxLocation[] }>(
    proxyBaseUrl,
    '/api/locations/list',
    { only_active: 1, include_plants: 1 },
    { fetchImpl },
  );
  return Array.isArray(res.list) ? res.list : [];
}

async function listPlantsForLocation(
  proxyBaseUrl: string,
  locationId: number,
  fetchImpl?: typeof fetch,
): Promise<HortusFoxPlant[]> {
  const res = await postHortusFox<{ code?: number; list?: HortusFoxPlant[] }>(
    proxyBaseUrl,
    '/api/plants/list',
    {
      location: locationId,
      limit: 100,
    },
    { fetchImpl },
  );
  return Array.isArray(res.list) ? res.list : [];
}

async function listPlantsAcrossLocations(
  proxyBaseUrl: string,
  locations: readonly HortusFoxLocation[],
  fetchImpl?: typeof fetch,
): Promise<HortusFoxPlant[]> {
  if (locations.length === 0) return [];
  const batches = await Promise.all(
    locations.map((loc) => listPlantsForLocation(proxyBaseUrl, loc.id, fetchImpl)),
  );
  const byId = new Map<number, HortusFoxPlant>();
  for (const batch of batches) {
    for (const plant of batch) {
      byId.set(plant.id, plant);
    }
  }
  return [...byId.values()];
}

export async function listPlants(
  proxyBaseUrl: string,
  locationId?: number | null,
  fetchImpl?: typeof fetch,
): Promise<HortusFoxPlant[]> {
  if (typeof locationId === 'number' && Number.isFinite(locationId) && locationId > 0) {
    return listPlantsForLocation(proxyBaseUrl, locationId, fetchImpl);
  }
  const locations = await listLocations(proxyBaseUrl, fetchImpl);
  return listPlantsAcrossLocations(proxyBaseUrl, locations, fetchImpl);
}

export async function searchPlants(
  proxyBaseUrl: string,
  expression: string,
  fetchImpl?: typeof fetch,
): Promise<HortusFoxPlant[]> {
  const res = await postHortusFox<{
    code?: number;
    list?: HortusFoxPlant[];
  }>(proxyBaseUrl, '/api/plants/search', { expression: expression.trim() }, { fetchImpl });
  return Array.isArray(res.list) ? res.list : [];
}

export async function getPlantDetail(
  proxyBaseUrl: string,
  plantId: number,
  fetchImpl?: typeof fetch,
): Promise<{
  readonly plant: HortusFoxPlant | null;
  readonly customAttributes: readonly Record<string, unknown>[];
}> {
  const res = await postHortusFox<{
    code?: number;
    data?: { default?: HortusFoxPlant | null; custom?: Record<string, unknown>[] };
  }>(proxyBaseUrl, '/api/plants/get', { plant: plantId }, { fetchImpl });
  return {
    plant: res.data?.default ?? null,
    customAttributes: Array.isArray(res.data?.custom) ? res.data.custom : [],
  };
}

export async function addPlant(
  proxyBaseUrl: string,
  input: { readonly name: string; readonly location: number },
  fetchImpl?: typeof fetch,
): Promise<number> {
  const res = await postHortusFox<{ code?: number; plant?: number | string }>(
    proxyBaseUrl,
    '/api/plants/add',
    { name: input.name.trim(), location: input.location },
    { fetchImpl },
  );
  return Number(res.plant ?? 0);
}

export async function updatePlantAttribute(
  proxyBaseUrl: string,
  input: { readonly plantId: number; readonly attribute: string; readonly value: string },
  fetchImpl?: typeof fetch,
): Promise<void> {
  await postHortusFox(
    proxyBaseUrl,
    '/api/plants/update',
    { plant: input.plantId, attribute: input.attribute, value: input.value },
    { fetchImpl },
  );
}

export async function fetchPlantLogs(
  proxyBaseUrl: string,
  plantId: number,
  fetchImpl?: typeof fetch,
): Promise<HortusFoxPlantLogEntry[]> {
  const res = await postHortusFox<{ code?: number; log?: HortusFoxPlantLogEntry[] }>(
    proxyBaseUrl,
    '/api/plants/log/fetch',
    { plant: plantId, limit: 25 },
    { fetchImpl },
  );
  return Array.isArray(res.log) ? res.log : [];
}

export async function addPlantCareLog(
  proxyBaseUrl: string,
  plantId: number,
  content: string,
  fetchImpl?: typeof fetch,
): Promise<number> {
  const res = await postHortusFox<{ code?: number; logid?: number | string }>(
    proxyBaseUrl,
    '/api/plants/log/add',
    { plant: plantId, content: content.trim() },
    { fetchImpl },
  );
  return Number(res.logid ?? 0);
}

export async function fetchTasks(
  proxyBaseUrl: string,
  done = false,
  fetchImpl?: typeof fetch,
): Promise<HortusFoxTask[]> {
  const res = await postHortusFox<{ code?: number; data?: HortusFoxTask[] }>(
    proxyBaseUrl,
    '/api/tasks/fetch',
    { done: done ? 1 : 0, limit: 100 },
    { fetchImpl },
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function addTask(
  proxyBaseUrl: string,
  input: {
    readonly title: string;
    readonly description?: string;
    readonly dueDate?: string;
    readonly plantId?: number;
  },
  fetchImpl?: typeof fetch,
): Promise<number> {
  const res = await postHortusFox<{ code?: number; item?: number | string }>(
    proxyBaseUrl,
    '/api/tasks/add',
    {
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      ...(input.dueDate ? { due_date: input.dueDate } : {}),
      ...(input.plantId ? { plant: input.plantId } : {}),
    },
    { fetchImpl },
  );
  return Number(res.item ?? 0);
}

export async function fetchInventory(
  proxyBaseUrl: string,
  fetchImpl?: typeof fetch,
): Promise<HortusFoxInventoryItem[]> {
  const res = await postHortusFox<{ code?: number; data?: HortusFoxInventoryItem[] }>(
    proxyBaseUrl,
    '/api/inventory/fetch',
    {},
    { fetchImpl },
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function adjustInventoryAmount(
  proxyBaseUrl: string,
  itemId: number,
  delta: 1 | -1,
  fetchImpl?: typeof fetch,
): Promise<void> {
  await postHortusFox(
    proxyBaseUrl,
    delta > 0 ? '/api/inventory/amount/inc' : '/api/inventory/amount/dec',
    { item: itemId },
    { fetchImpl },
  );
}

/** Guarded destructive mutation: requires safety unlock + explicit confirmation headers. */
export async function removePlant(
  proxyBaseUrl: string,
  plantId: number,
  fetchImpl?: typeof fetch,
): Promise<void> {
  await postHortusFox(
    proxyBaseUrl,
    '/api/plants/remove',
    { plant: plantId },
    {
      headers: {
        [USER_CONFIRMED_HEADER]: 'true',
        [CONFIRM_ACTION_HEADER]: 'remove-plant',
      },
      fetchImpl,
    },
  );
}

export async function fetchHortusFoxSnapshot(
  proxyBaseUrl: string,
  locationId?: number | null,
  fetchImpl?: typeof fetch,
): Promise<HortusFoxLiveSnapshot> {
  const [locations, tasks, inventory] = await Promise.all([
    listLocations(proxyBaseUrl, fetchImpl),
    fetchTasks(proxyBaseUrl, false, fetchImpl),
    fetchInventory(proxyBaseUrl, fetchImpl),
  ]);
  const plants =
    typeof locationId === 'number' && Number.isFinite(locationId) && locationId > 0
      ? await listPlantsForLocation(proxyBaseUrl, locationId, fetchImpl)
      : await listPlantsAcrossLocations(proxyBaseUrl, locations, fetchImpl);
  return {
    locations,
    plants,
    tasks,
    inventory,
    syncedAtIso: new Date().toISOString(),
  };
}
