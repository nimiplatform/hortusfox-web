import {
  ArrowRight,
  Download,
  Flower2,
  MapPin,
  Plus,
  RotateCcw,
  Sprout,
  Sun,
  Trash2,
  Upload,
  Wind,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  HUMIDITY_LEVEL_LABELS,
  LIGHT_LEVEL_LABELS,
  PROPAGATION_MEDIUM_LABELS,
  PROPAGATION_STAGE_LABELS,
  PROPAGATION_STAGE_ORDER,
  type HortusState,
  type HumidityLevel,
  type LightLevel,
  type PlantScheduleRow,
  type PropagationMedium,
} from '../hortus/types';
import { BotanicalIllustration } from './BotanicalIllustration';

export interface LocationsPropagationViewProps {
  readonly state: HortusState;
  readonly schedules: readonly PlantScheduleRow[];
  readonly onOpenLocationInGrid: (locationId: string) => void;
  readonly onAddLocation: (input: {
    readonly name: string;
    readonly lightExposure: LightLevel;
    readonly ambientHumidity: HumidityLevel;
    readonly temperatureC: string;
    readonly indoor: boolean;
    readonly notes: string;
  }) => void;
  readonly onDeleteLocation: (locationId: string) => void;
  readonly onAddPropagation: (input: {
    readonly name: string;
    readonly parentPlantId: string | null;
    readonly locationId: string;
    readonly medium: PropagationMedium;
    readonly notes: string;
  }) => void;
  readonly onAdvancePropagation: (propagationId: string) => void;
  readonly onPotPropagation: (propagationId: string) => void;
  readonly onDeletePropagation: (propagationId: string) => void;
  readonly onExportBackup: () => void;
  readonly onImportBackup: (jsonText: string) => boolean;
  readonly onResetStarter: () => void;
}

export function LocationsPropagationView({
  state,
  schedules,
  onOpenLocationInGrid,
  onAddLocation,
  onDeleteLocation,
  onAddPropagation,
  onAdvancePropagation,
  onPotPropagation,
  onDeletePropagation,
  onExportBackup,
  onImportBackup,
  onResetStarter,
}: LocationsPropagationViewProps) {
  // New Location form
  const [locName, setLocName] = useState('');
  const [locLight, setLocLight] = useState<LightLevel>('bright-indirect');
  const [locHumidity, setLocHumidity] = useState<HumidityLevel>('medium');
  const [locTemp, setLocTemp] = useState('20–22°C');
  const [locIndoor, setLocIndoor] = useState(true);
  const [locNotes, setLocNotes] = useState('');

  // New Propagation form
  const [propName, setPropName] = useState('');
  const [propParentId, setPropParentId] = useState('');
  const [propLocationId, setPropLocationId] = useState(state.locations[0]?.id ?? '');
  const [propMedium, setPropMedium] = useState<PropagationMedium>('water');
  const [propNotes, setPropNotes] = useState('');

  const [backupNotice, setBackupNotice] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddLocationSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!locName.trim()) return;
    onAddLocation({
      name: locName.trim(),
      lightExposure: locLight,
      ambientHumidity: locHumidity,
      temperatureC: locTemp.trim() || '20–22°C',
      indoor: locIndoor,
      notes: locNotes.trim(),
    });
    setLocName('');
    setLocNotes('');
  };

  const handleAddPropSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!propName.trim() && !propParentId) return;
    onAddPropagation({
      name: propName.trim(),
      parentPlantId: propParentId || null,
      locationId: propLocationId || state.locations[0]?.id || 'loc-study',
      medium: propMedium,
      notes: propNotes.trim(),
    });
    setPropName('');
    setPropNotes('');
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = onImportBackup(text);
    setBackupNotice(
      ok
        ? `Restored collection from ${file.name}.`
        : 'Could not import file — expected a valid HortusFox JSON backup.',
    );
    event.target.value = '';
  };

  return (
    <div data-testid="locations-view" className="space-y-8">
      {/* Locations / Rooms Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Rooms &amp; Microclimates</h2>
            <p className="text-xs" style={{ color: 'var(--hf-muted)' }}>
              Organize plants by room light, humidity, and temperature — click a room to filter My Plants.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {state.locations.map((loc) => {
            const roomRows = schedules.filter((r) => r.plant.locationId === loc.id);
            const dueCount = roomRows.filter((r) => r.isDueForWatering).length;
            const alertCount = roomRows.filter((r) => r.needsAttention).length;

            return (
              <div
                key={loc.id}
                data-testid={`location-card-${loc.id}`}
                className="hf-surface flex flex-col justify-between rounded-2xl border p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenLocationInGrid(loc.id)}
                      className="flex items-center gap-1.5 text-left text-base font-semibold hover:underline"
                    >
                      <MapPin className="h-4 w-4 shrink-0" style={{ color: 'var(--hf-brand)' }} />
                      <span>{loc.name}</span>
                    </button>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--hf-brand-soft)',
                        color: 'var(--hf-brand)',
                      }}
                    >
                      {loc.indoor ? 'Indoor' : 'Outdoor'}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]" style={{ color: 'var(--hf-muted)' }}>
                    <span className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5" style={{ borderColor: 'var(--hf-border)' }}>
                      <Sun className="h-3 w-3" /> {LIGHT_LEVEL_LABELS[loc.lightExposure]}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5" style={{ borderColor: 'var(--hf-border)' }}>
                      <Wind className="h-3 w-3" /> {HUMIDITY_LEVEL_LABELS[loc.ambientHumidity]}
                    </span>
                    <span className="rounded-md border px-2 py-0.5" style={{ borderColor: 'var(--hf-border)' }}>
                      {loc.temperatureC}
                    </span>
                  </div>

                  {loc.notes && (
                    <p className="mt-2.5 text-xs leading-relaxed" style={{ color: 'var(--hf-muted)' }}>
                      {loc.notes}
                    </p>
                  )}
                </div>

                <div
                  className="mt-4 flex items-center justify-between border-t pt-3 text-xs"
                  style={{ borderColor: 'var(--hf-border)' }}
                >
                  <button
                    type="button"
                    onClick={() => onOpenLocationInGrid(loc.id)}
                    className="font-medium hover:underline"
                    style={{ color: 'var(--hf-brand)' }}
                  >
                    {roomRows.length} plant{roomRows.length === 1 ? '' : 's'}
                    {dueCount > 0 ? ` · ${dueCount} due` : ''}
                    {alertCount > 0 ? ` · ${alertCount} alert` : ''}
                  </button>

                  {state.locations.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteLocation(loc.id)}
                      aria-label={`Delete location ${loc.name}`}
                      className="rounded-md p-1 opacity-60 hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Location inline form */}
        <form
          onSubmit={handleAddLocationSubmit}
          className="hf-surface grid grid-cols-1 gap-2.5 rounded-2xl border p-4 sm:grid-cols-2 lg:grid-cols-6"
        >
          <input
            type="text"
            data-testid="location-name-input"
            value={locName}
            onChange={(e) => setLocName(e.target.value)}
            placeholder="New room name (e.g., Kitchen Sill)"
            className="rounded-xl border px-3 py-2 text-sm lg:col-span-2"
            style={{ backgroundColor: 'var(--hf-canvas)', borderColor: 'var(--hf-border)' }}
          />
          <select
            aria-label="Room light exposure"
            value={locLight}
            onChange={(e) => setLocLight(e.target.value as LightLevel)}
            className="rounded-xl border px-2.5 py-2 text-xs"
            style={{ backgroundColor: 'var(--hf-canvas)', borderColor: 'var(--hf-border)' }}
          >
            {(Object.keys(LIGHT_LEVEL_LABELS) as LightLevel[]).map((k) => (
              <option key={k} value={k}>
                {LIGHT_LEVEL_LABELS[k]}
              </option>
            ))}
          </select>
          <select
            aria-label="Room humidity"
            value={locHumidity}
            onChange={(e) => setLocHumidity(e.target.value as HumidityLevel)}
            className="rounded-xl border px-2.5 py-2 text-xs"
            style={{ backgroundColor: 'var(--hf-canvas)', borderColor: 'var(--hf-border)' }}
          >
            {(Object.keys(HUMIDITY_LEVEL_LABELS) as HumidityLevel[]).map((k) => (
              <option key={k} value={k}>
                {HUMIDITY_LEVEL_LABELS[k]}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={locTemp}
              onChange={(e) => setLocTemp(e.target.value)}
              placeholder="20–22°C"
              className="w-24 rounded-xl border px-2.5 py-2 text-xs"
              style={{ backgroundColor: 'var(--hf-canvas)', borderColor: 'var(--hf-border)' }}
            />
            <label className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={locIndoor}
                onChange={(e) => setLocIndoor(e.target.checked)}
              />
              Indoor
            </label>
          </div>
          <button
            type="submit"
            data-testid="location-add-btn"
            className="inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--hf-brand)' }}
          >
            <Plus className="h-4 w-4" /> Add Room
          </button>
        </form>
      </section>

      {/* Propagation Tracker Section */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Propagation Station</h2>
          <p className="text-xs" style={{ color: 'var(--hf-muted)' }}>
            Follow stem and node cuttings from fresh cut through rooting, then pot them directly into My Plants.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {state.propagations.map((prop) => {
            const stageIdx = PROPAGATION_STAGE_ORDER.indexOf(prop.stage);
            const locNameLabel =
              state.locations.find((l) => l.id === prop.locationId)?.name ?? 'Indoor';

            return (
              <div
                key={prop.id}
                data-testid={`propagation-card-${prop.id}`}
                className="hf-surface flex gap-4 rounded-2xl border p-4 shadow-xs"
              >
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border" style={{ borderColor: 'var(--hf-border)' }}>
                  <BotanicalIllustration kind={prop.illustration} label={prop.name} />
                </div>

                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold">{prop.name}</h3>
                      <p className="text-xs" style={{ color: 'var(--hf-muted)' }}>
                        {PROPAGATION_MEDIUM_LABELS[prop.medium]} · {locNameLabel} · started {prop.startedDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeletePropagation(prop.id)}
                      aria-label={`Remove propagation ${prop.name}`}
                      className="rounded-md p-1 opacity-60 hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Stage progress bar */}
                  <div className="mt-2.5 flex items-center gap-1">
                    {PROPAGATION_STAGE_ORDER.map((stage, i) => (
                      <div
                        key={stage}
                        title={PROPAGATION_STAGE_LABELS[stage]}
                        className="h-1.5 flex-1 rounded-full"
                        style={{
                          backgroundColor:
                            i <= stageIdx ? 'var(--hf-brand)' : 'var(--hf-border)',
                        }}
                      />
                    ))}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className="font-semibold" style={{ color: 'var(--hf-brand)' }}>
                      Stage: {PROPAGATION_STAGE_LABELS[prop.stage]}
                    </span>
                    {prop.rootLengthCm !== null && (
                      <span style={{ color: 'var(--hf-muted)' }}>
                        Roots: ~{prop.rootLengthCm} cm
                      </span>
                    )}
                  </div>

                  {prop.notes && (
                    <p className="mt-1.5 text-xs" style={{ color: 'var(--hf-muted)' }}>
                      {prop.notes}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {prop.stage !== 'potted' && prop.stage !== 'ready-to-pot' && (
                      <button
                        type="button"
                        data-testid={`propagation-advance-${prop.id}`}
                        onClick={() => onAdvancePropagation(prop.id)}
                        className="hf-surface-muted inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                      >
                        <span>Advance Stage</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}

                    {prop.stage !== 'potted' && (
                      <button
                        type="button"
                        data-testid={`propagation-pot-${prop.id}`}
                        onClick={() => onPotPropagation(prop.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold text-white"
                        style={{ backgroundColor: 'var(--hf-brand)' }}
                      >
                        <Flower2 className="h-3.5 w-3.5" />
                        <span>Pot as New Plant</span>
                      </button>
                    )}

                    {prop.stage === 'potted' && (
                      <span className="hf-badge-soon inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold">
                        <Sprout className="h-3.5 w-3.5" /> Added to My Plants
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Propagation form */}
        <form
          onSubmit={handleAddPropSubmit}
          className="hf-surface grid grid-cols-1 gap-2.5 rounded-2xl border p-4 sm:grid-cols-2 lg:grid-cols-6"
        >
          <input
            type="text"
            data-testid="propagation-name-input"
            value={propName}
            onChange={(e) => setPropName(e.target.value)}
            placeholder="Cutting name (or pick parent)"
            className="rounded-xl border px-3 py-2 text-sm lg:col-span-2"
            style={{ backgroundColor: 'var(--hf-canvas)', borderColor: 'var(--hf-border)' }}
          />
          <select
            aria-label="Parent plant"
            value={propParentId}
            onChange={(e) => setPropParentId(e.target.value)}
            className="rounded-xl border px-2.5 py-2 text-xs"
            style={{ backgroundColor: 'var(--hf-canvas)', borderColor: 'var(--hf-border)' }}
          >
            <option value="">Independent Cutting</option>
            {state.plants.map((p) => (
              <option key={p.id} value={p.id}>
                From: {p.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Propagation medium"
            value={propMedium}
            onChange={(e) => setPropMedium(e.target.value as PropagationMedium)}
            className="rounded-xl border px-2.5 py-2 text-xs"
            style={{ backgroundColor: 'var(--hf-canvas)', borderColor: 'var(--hf-border)' }}
          >
            {(Object.keys(PROPAGATION_MEDIUM_LABELS) as PropagationMedium[]).map((k) => (
              <option key={k} value={k}>
                {PROPAGATION_MEDIUM_LABELS[k]}
              </option>
            ))}
          </select>
          <select
            aria-label="Propagation location"
            value={propLocationId}
            onChange={(e) => setPropLocationId(e.target.value)}
            className="rounded-xl border px-2.5 py-2 text-xs"
            style={{ backgroundColor: 'var(--hf-canvas)', borderColor: 'var(--hf-border)' }}
          >
            {state.locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            data-testid="propagation-add-btn"
            className="inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--hf-brand)' }}
          >
            <Sprout className="h-4 w-4" /> Start Cutting
          </button>
        </form>
      </section>

      {/* Local Backup & Restore */}
      <section className="hf-surface flex flex-col gap-3 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold">Local Backup &amp; Restore</h3>
          <p className="text-xs" style={{ color: 'var(--hf-muted)' }}>
            All plants, growth logs, tasks, and cuttings stay locally in your browser. Export or restore a JSON snapshot anytime.
          </p>
          {backupNotice && (
            <p className="mt-1 text-xs font-medium" style={{ color: 'var(--hf-brand)' }}>
              {backupNotice}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-export-backup"
            onClick={() => {
              onExportBackup();
              setBackupNotice('Exported HortusFox JSON backup.');
            }}
            className="hf-surface-muted inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          <button
            type="button"
            data-testid="btn-import-backup"
            onClick={() => importInputRef.current?.click()}
            className="hf-surface-muted inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
          >
            <Upload className="h-3.5 w-3.5" /> Import JSON
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="sr-only"
          />
          <button
            type="button"
            data-testid="btn-reset-starter"
            onClick={() => {
              onResetStarter();
              setBackupNotice('Reset to starter botanical collection.');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400"
            style={{ borderColor: 'var(--hf-border)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Starter Plants
          </button>
        </div>
      </section>
    </div>
  );
}
