import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface HortusFoxTestPlant {
  id: number;
  name: string;
  scientific_name?: string;
  location: number;
  last_watered?: string;
  notes?: string;
  health_state?: string;
}

export interface HortusFoxTestLog {
  id: number;
  plant: number;
  content: string;
  created_at: string;
}

export interface HortusFoxTestTask {
  id: number;
  title: string;
  description?: string;
  due_date?: string;
  done: number;
  plant?: number;
}

export interface HortusFoxTestInventoryItem {
  id: number;
  name: string;
  description?: string;
  amount: number;
  group_ident?: string;
}

export interface HortusFoxTestServerHandle {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly observedRequests: Array<{
    readonly method: string;
    readonly url: string;
    readonly query: string;
    readonly formBody: Record<string, string>;
  }>;
  readonly close: () => Promise<void>;
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

export async function startHortusFoxTestServer(
  apiKey = 'hf_test_secret_api_key_2026',
): Promise<HortusFoxTestServerHandle> {
  let nextPlantId = 10;
  let nextLogId = 100;
  let nextTaskId = 200;

  const locations = [
    { id: 1, name: 'South Sunroom', active: 1 },
    { id: 2, name: 'Herb Balcony', active: 1 },
  ];

  const plants: HortusFoxTestPlant[] = [
    {
      id: 1,
      name: 'Ficus Elastica',
      scientific_name: 'Ficus elastica',
      location: 1,
      last_watered: '2026-12-20',
      health_state: 'in_good_standing',
      notes: 'Bright indirect light',
    },
  ];

  const logs: HortusFoxTestLog[] = [
    {
      id: 1,
      plant: 1,
      content: 'Wiped dust from leaves and checked soil moisture.',
      created_at: '2026-12-20 09:00:00',
    },
  ];

  const tasks: HortusFoxTestTask[] = [
    {
      id: 1,
      title: 'Mist Ficus foliage',
      description: 'Use filtered water',
      due_date: '2026-12-25',
      done: 0,
      plant: 1,
    },
  ];

  const inventory: HortusFoxTestInventoryItem[] = [
    {
      id: 1,
      name: 'Perlite 5L Bag',
      description: 'Aeration amendment',
      amount: 3,
      group_ident: 'substrate',
    },
  ];

  const observedRequests: HortusFoxTestServerHandle['observedRequests'] = [];

  const server: Server = createServer(async (req, res) => {
    const method = (req.method ?? 'GET').toUpperCase();
    const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    const rawBody = await readBody(req);
    const params = new URLSearchParams(rawBody);
    const formObj: Record<string, string> = {};
    for (const [k, v] of params.entries()) {
      formObj[k] = v;
    }

    observedRequests.push({
      method,
      url: parsedUrl.pathname,
      query: parsedUrl.search,
      formBody: formObj,
    });

    // Strict verification: API token must arrive in POST form body, NEVER URL query string.
    if (method !== 'POST' || parsedUrl.searchParams.has('token')) {
      sendJson(res, 403, { code: 403, msg: 'Token must be sent via POST form body only' });
      return;
    }

    if (params.get('token') !== apiKey) {
      sendJson(res, 403, { code: 403, msg: 'Invalid API token' });
      return;
    }

    const pathname = parsedUrl.pathname;

    if (pathname === '/api/locations/list') {
      const includePlants = params.get('include_plants') === '1' || params.get('include_plants') === 'true';
      const list = locations.map((loc) =>
        includePlants
          ? { ...loc, plant_count: plants.filter((p) => p.location === loc.id).length }
          : loc,
      );
      sendJson(res, 200, { code: 200, list });
      return;
    }

    if (pathname === '/api/plants/list') {
      const rawLocation = params.get('location');
      const locationFilter = rawLocation ? Number(rawLocation) : 0;
      if (!Number.isSafeInteger(locationFilter) || locationFilter <= 0) {
        sendJson(res, 200, { code: 500, msg: 'Invalid location ID: ' });
        return;
      }
      const list = plants.filter((p) => p.location === locationFilter);
      sendJson(res, 200, { code: 200, list });
      return;
    }

    if (pathname === '/api/plants/search') {
      const expr = (params.get('expression') ?? '').trim().toLowerCase();
      const matched = plants.filter(
        (p) =>
          p.name.toLowerCase().includes(expr) ||
          (p.scientific_name ?? '').toLowerCase().includes(expr),
      );
      sendJson(res, 200, { code: 200, list: matched });
      return;
    }

    if (pathname === '/api/plants/get') {
      const id = Number(params.get('plant'));
      const found = plants.find((p) => p.id === id) ?? null;
      if (!found) {
        sendJson(res, 404, { code: 404, msg: 'Plant not found' });
        return;
      }
      sendJson(res, 200, { code: 200, data: { default: found, custom: [] } });
      return;
    }

    if (pathname === '/api/plants/add') {
      const name = (params.get('name') ?? '').trim();
      const location = Number(params.get('location') ?? 1);
      const id = nextPlantId++;
      plants.push({
        id,
        name,
        location,
        health_state: 'in_good_standing',
      });
      sendJson(res, 200, { code: 200, plant: id });
      return;
    }

    if (pathname === '/api/plants/update') {
      const id = Number(params.get('plant'));
      const attr = params.get('attribute') ?? '';
      const val = params.get('value') ?? '';
      const found = plants.find((p) => p.id === id);
      if (!found) {
        sendJson(res, 404, { code: 404, msg: 'Plant not found' });
        return;
      }
      if (attr === 'last_watered') found.last_watered = val;
      if (attr === 'notes') found.notes = val;
      sendJson(res, 200, { code: 200, msg: 'Updated' });
      return;
    }

    if (pathname === '/api/plants/remove') {
      const id = Number(params.get('plant'));
      const idx = plants.findIndex((p) => p.id === id);
      if (idx === -1) {
        sendJson(res, 404, { code: 404, msg: 'Plant not found' });
        return;
      }
      plants.splice(idx, 1);
      sendJson(res, 200, { code: 200, msg: 'Removed' });
      return;
    }

    if (pathname === '/api/plants/log/fetch') {
      const plantId = Number(params.get('plant'));
      sendJson(res, 200, { code: 200, log: logs.filter((l) => l.plant === plantId) });
      return;
    }

    if (pathname === '/api/plants/log/add') {
      const plantId = Number(params.get('plant'));
      const content = (params.get('content') ?? '').trim();
      const logid = nextLogId++;
      logs.push({
        id: logid,
        plant: plantId,
        content,
        created_at: '2026-12-23 12:00:00',
      });
      sendJson(res, 200, { code: 200, logid });
      return;
    }

    if (pathname === '/api/tasks/fetch') {
      const done = Number(params.get('done') ?? 0);
      sendJson(res, 200, { code: 200, data: tasks.filter((t) => t.done === done) });
      return;
    }

    if (pathname === '/api/tasks/add') {
      const title = (params.get('title') ?? '').trim();
      const description = params.get('description') ?? '';
      const due_date = params.get('due_date') ?? undefined;
      const plant = params.get('plant') ? Number(params.get('plant')) : undefined;
      const id = nextTaskId++;
      tasks.push({ id, title, description, due_date, done: 0, plant });
      sendJson(res, 200, { code: 200, item: id });
      return;
    }

    if (pathname === '/api/inventory/fetch') {
      sendJson(res, 200, { code: 200, data: inventory });
      return;
    }

    if (pathname === '/api/inventory/amount/inc' || pathname === '/api/inventory/amount/dec') {
      const rawItem = params.get('item');
      const id = rawItem ? Number(rawItem) : 0;
      const item = inventory.find((i) => i.id === id);
      if (!item) {
        sendJson(res, 200, { code: 500, msg: 'Invalid item: ' });
        return;
      }
      item.amount = Math.max(0, item.amount + (pathname.endsWith('/inc') ? 1 : -1));
      sendJson(res, 200, { code: 200, amount: item.amount });
      return;
    }

    sendJson(res, 404, { code: 404, msg: `Unknown HortusFox test route: ${pathname}` });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    apiKey,
    observedRequests,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
