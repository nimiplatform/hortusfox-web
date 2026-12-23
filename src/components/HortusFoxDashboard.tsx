import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Droplets,
  Leaf,
  Lock,
  LogOut,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  addPlant,
  addPlantCareLog,
  addTask,
  adjustInventoryAmount,
  fetchPlantLogs,
  getPlantDetail,
  removePlant,
  searchPlants,
  updatePlantAttribute,
} from '../hortusfox/api';
import type {
  HortusFoxConnectionInfo,
  HortusFoxLiveSnapshot,
  HortusFoxPlant,
  HortusFoxPlantLogEntry,
} from '../hortusfox/types';

interface HortusFoxDashboardProps {
  readonly connection: HortusFoxConnectionInfo;
  readonly snapshot: HortusFoxLiveSnapshot | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly destructiveUnlocked: boolean;
  readonly onRefresh: (locationId?: number | null) => Promise<void>;
  readonly onToggleDestructiveUnlock: (next: boolean) => Promise<void>;
  readonly onDisconnect: () => Promise<void>;
  readonly onOpenBotanist: (plant: HortusFoxPlant | null, logs: readonly HortusFoxPlantLogEntry[]) => void;
}

type TabKey = 'plants' | 'tasks' | 'inventory';

export function HortusFoxDashboard({
  connection,
  snapshot,
  loading,
  error,
  destructiveUnlocked,
  onRefresh,
  onToggleDestructiveUnlock,
  onDisconnect,
  onOpenBotanist,
}: HortusFoxDashboardProps) {
  const [tab, setTab] = useState<TabKey>('plants');
  const [locationFilter, setLocationFilter] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<readonly HortusFoxPlant[] | null>(null);
  const [selectedPlant, setSelectedPlant] = useState<HortusFoxPlant | null>(null);
  const [plantLogs, setPlantLogs] = useState<readonly HortusFoxPlantLogEntry[]>([]);
  const [newLogText, setNewLogText] = useState('');
  const [newPlantName, setNewPlantName] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const visiblePlants = searchResults ?? snapshot?.plants ?? [];
  const activePlant = selectedPlant ?? visiblePlants[0] ?? null;

  useEffect(() => {
    if (!activePlant) {
      setPlantLogs([]);
      return;
    }
    let cancelled = false;
    void Promise.all([
      getPlantDetail(connection.proxyBaseUrl, activePlant.id).catch(() => null),
      fetchPlantLogs(connection.proxyBaseUrl, activePlant.id).catch(() => []),
    ]).then(([detail, logs]) => {
      if (cancelled) return;
      if (detail?.plant) setSelectedPlant(detail.plant);
      setPlantLogs(logs);
    });
    return () => {
      cancelled = true;
    };
  }, [activePlant?.id, connection.proxyBaseUrl]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setActionError(null);
    try {
      const hits = await searchPlants(connection.proxyBaseUrl, q);
      setSearchResults(hits);
      setSelectedPlant(hits[0] ?? null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Plant search failed.');
    }
  };

  const handleAddPlant = async (e: React.FormEvent) => {
    e.preventDefault();
    const locId = locationFilter ?? snapshot?.locations[0]?.id;
    if (!newPlantName.trim() || !locId) return;
    setActionError(null);
    try {
      const id = await addPlant(connection.proxyBaseUrl, {
        name: newPlantName.trim(),
        location: locId,
      });
      setNewPlantName('');
      setNotice(`Created plant #${id} on HortusFox.`);
      setSearchResults(null);
      await onRefresh(locationFilter);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create plant.');
    }
  };

  const handleWaterNow = async (plant: HortusFoxPlant) => {
    setActionError(null);
    const today = new Date().toISOString().slice(0, 10);
    try {
      await updatePlantAttribute(connection.proxyBaseUrl, {
        plantId: plant.id,
        attribute: 'last_watered',
        value: today,
      });
      await addPlantCareLog(connection.proxyBaseUrl, plant.id, `Watered on ${today}`);
      const logs = await fetchPlantLogs(connection.proxyBaseUrl, plant.id);
      setPlantLogs(logs);
      setNotice(`Logged watering for ${plant.name} (${today}).`);
      await onRefresh(locationFilter);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to log watering.');
    }
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlant || !newLogText.trim()) return;
    setActionError(null);
    try {
      await addPlantCareLog(connection.proxyBaseUrl, activePlant.id, newLogText.trim());
      setNewLogText('');
      const logs = await fetchPlantLogs(connection.proxyBaseUrl, activePlant.id);
      setPlantLogs(logs);
      setNotice(`Saved care journal entry for ${activePlant.name}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add care log.');
    }
  };

  const handleRemovePlant = async (plant: HortusFoxPlant) => {
    if (!destructiveUnlocked) {
      setActionError('Blocked: unlock destructive removals in the safety bar first.');
      return;
    }
    if (!window.confirm(`Permanently remove "${plant.name}" from HortusFox?`)) return;
    setActionError(null);
    try {
      await removePlant(connection.proxyBaseUrl, plant.id);
      setSelectedPlant(null);
      setNotice(`Removed plant "${plant.name}".`);
      await onRefresh(locationFilter);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove plant.');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setActionError(null);
    try {
      await addTask(connection.proxyBaseUrl, {
        title: newTaskTitle.trim(),
        plantId: activePlant?.id,
      });
      setNewTaskTitle('');
      setNotice('Created care task on HortusFox.');
      await onRefresh(locationFilter);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add task.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-4 text-slate-900 dark:bg-[#090d16] dark:text-slate-100 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold">HortusFox · {connection.label}</h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {connection.serverOrigin}
                {snapshot ? ` · Synced ${snapshot.syncedAtIso}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setSearchResults(null);
                void onRefresh(locationFilter);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenBotanist(activePlant, plantLogs)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Botanist</span>
            </button>
            <button
              type="button"
              onClick={() => void onDisconnect()}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-rose-500/10 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Disconnect</span>
            </button>
          </div>
        </header>

        {/* Fail-Closed Destructive Guard Bar */}
        <section
          aria-label="Destructive Removal Safety Guard"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs ${
            destructiveUnlocked
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {destructiveUnlocked ? (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            ) : (
              <Lock className="h-4 w-4 shrink-0" />
            )}
            <span>
              {destructiveUnlocked
                ? 'Destructive Removals UNLOCKED — plant/task/log removals still require per-action confirmation.'
                : 'Care Mode (Fail-Closed Removals Locked) — browsing, watering logs, and care tasks work normally; destructive removals & admin routes are blocked.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void onToggleDestructiveUnlock(!destructiveUnlocked)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-current/25 px-3 py-1 font-semibold hover:bg-black/5 dark:hover:bg-white/5"
          >
            {destructiveUnlocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            <span>{destructiveUnlocked ? 'Relock Removals' : 'Unlock Removals'}</span>
          </button>
        </section>

        {(error || actionError) && (
          <div role="alert" className="rounded-2xl bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
            {actionError || error}
          </div>
        )}
        {notice && (
          <div role="status" className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        )}

        <nav className="flex flex-wrap items-center gap-2">
          {[
            { id: 'plants' as const, label: `Plants (${snapshot?.plants.length ?? 0})`, icon: Leaf },
            { id: 'tasks' as const, label: `Care Tasks (${snapshot?.tasks.length ?? 0})`, icon: CheckSquare },
            { id: 'inventory' as const, label: `Inventory (${snapshot?.inventory.length ?? 0})`, icon: Package },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {tab === 'plants' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={(e) => void handleSearch(e)} className="flex flex-1 gap-2 min-w-[220px]">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search HortusFox plants…"
                  className="flex-1 rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-2xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>Search</span>
                </button>
              </form>

              <select
                aria-label="Filter by location"
                value={locationFilter ?? ''}
                onChange={(e) => {
                  const next = e.target.value ? Number(e.target.value) : null;
                  setLocationFilter(next);
                  setSearchResults(null);
                  void onRefresh(next);
                }}
                className="rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">All Locations ({snapshot?.locations.length ?? 0})</option>
                {(snapshot?.locations ?? []).map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.4fr]">
              <section className="space-y-2.5 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <form onSubmit={(e) => void handleAddPlant(e)} className="flex gap-2">
                  <input
                    type="text"
                    value={newPlantName}
                    onChange={(e) => setNewPlantName(e.target.value)}
                    placeholder="Add new plant name…"
                    className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="submit"
                    disabled={!newPlantName.trim() || !(locationFilter ?? snapshot?.locations[0]?.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </form>

                {visiblePlants.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    No plants returned by HortusFox server.
                  </p>
                ) : (
                  visiblePlants.map((plant) => (
                    <button
                      key={plant.id}
                      type="button"
                      onClick={() => setSelectedPlant(plant)}
                      className={`flex w-full items-center justify-between rounded-2xl border p-3 text-left text-xs transition ${
                        activePlant?.id === plant.id
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div>
                        <div className="font-bold">{plant.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {plant.scientific_name || `Plant #${plant.id}`}
                        </div>
                      </div>
                      {plant.last_watered && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-sky-600 dark:text-sky-400">
                          <Droplets className="h-3 w-3" />
                          {plant.last_watered}
                        </span>
                      )}
                    </button>
                  ))
                )}
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                {activePlant ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold">{activePlant.name}</h2>
                        <p className="text-xs text-slate-500">
                          {activePlant.scientific_name || 'Species unspecified'}
                          {activePlant.last_watered ? ` · Last watered ${activePlant.last_watered}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleWaterNow(activePlant)}
                          className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          <Droplets className="h-3.5 w-3.5" />
                          <span>Log Watering</span>
                        </button>
                        <button
                          type="button"
                          disabled={!destructiveUnlocked}
                          onClick={() => void handleRemovePlant(activePlant)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 px-3 py-1.5 text-xs font-semibold text-rose-600 disabled:opacity-40 dark:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>

                    {activePlant.notes && (
                      <div className="rounded-2xl bg-slate-50 p-3 text-xs dark:bg-slate-950">
                        {activePlant.notes}
                      </div>
                    )}

                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Care Journal ({plantLogs.length})
                      </h3>
                      <form onSubmit={(e) => void handleAddLog(e)} className="flex gap-2">
                        <input
                          type="text"
                          value={newLogText}
                          onChange={(e) => setNewLogText(e.target.value)}
                          placeholder="Add care note (fertilized, pruned, repotted)…"
                          className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-950"
                        />
                        <button
                          type="submit"
                          disabled={!newLogText.trim()}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                        >
                          Save Log
                        </button>
                      </form>
                      <ul className="space-y-1.5">
                        {plantLogs.map((entry) => (
                          <li
                            key={entry.id}
                            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                          >
                            <div>{entry.content}</div>
                            {entry.created_at && (
                              <div className="mt-0.5 text-[10px] text-slate-500">
                                {entry.created_at}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : (
                  <p className="py-12 text-center text-xs text-slate-500">
                    Select a plant to view its live HortusFox profile and care journal.
                  </p>
                )}
              </section>
            </div>
          </div>
        )}

        {tab === 'tasks' && (
          <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <form onSubmit={(e) => void handleAddTask(e)} className="flex gap-2">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Create a new HortusFox care task…"
                className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs outline-none dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={!newTaskTitle.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Task</span>
              </button>
            </form>
            {(snapshot?.tasks ?? []).length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No open care tasks.</p>
            ) : (
              <ul className="space-y-2">
                {snapshot!.tasks.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <div className="font-bold">{t.title}</div>
                      {t.description && <div className="text-[11px] text-slate-500">{t.description}</div>}
                    </div>
                    {t.due_date && (
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] dark:bg-slate-800">
                        Due {t.due_date}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'inventory' && (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              <MapPin className="h-3.5 w-3.5" />
              <span>Supplies &amp; Inventory</span>
            </div>
            {(snapshot?.inventory ?? []).length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No inventory items found.</p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {snapshot!.inventory.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                  >
                    <div>
                      <div className="font-bold">{item.name}</div>
                      <div className="text-[11px] text-slate-500">Qty: {item.amount}</div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await adjustInventoryAmount(connection.proxyBaseUrl, item.id, -1);
                          await onRefresh(locationFilter);
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1 font-bold dark:border-slate-700"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adjustInventoryAmount(connection.proxyBaseUrl, item.id, 1);
                          await onRefresh(locationFilter);
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1 font-bold dark:border-slate-700"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
