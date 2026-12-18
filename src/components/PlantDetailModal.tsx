import {
  AlertTriangle,
  Camera,
  Droplets,
  HeartPulse,
  MapPin,
  PawPrint,
  Scissors,
  ShieldAlert,
  Shovel,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { formatRelativeDays } from '../hortus/careMath';
import {
  HEALTH_STATE_LABELS,
  HUMIDITY_LEVEL_LABELS,
  LIGHT_LEVEL_LABELS,
  type CareActionType,
  type CareLogType,
  type HealthState,
  type HumidityLevel,
  type LightLevel,
  type Plant,
  type PlantLocation,
  type PlantScheduleRow,
} from '../hortus/types';
import { BotanicalIllustration } from './BotanicalIllustration';

export interface PlantDetailModalProps {
  readonly row: PlantScheduleRow | null;
  readonly locations: readonly PlantLocation[];
  readonly onClose: () => void;
  readonly onQuickCare: (plantId: string, action: CareActionType) => void;
  readonly onUpdatePlant: (
    plantId: string,
    patch: Partial<Omit<Plant, 'id' | 'careLogs'>>,
  ) => void;
  readonly onUpdateHealth: (plantId: string, healthState: HealthState) => void;
  readonly onAddGrowthEntry: (
    plantId: string,
    entry: {
      readonly note: string;
      readonly heightCm?: number;
      readonly leafCount?: number;
      readonly photoDataUrl?: string;
      readonly photoCaption?: string;
    },
  ) => void;
  readonly onDeletePlant: (plantId: string) => void;
  readonly onAskBotanist: (plantId: string) => void;
}

const LOG_TYPE_LABEL: Record<CareLogType, string> = {
  water: 'Watered',
  fertilize: 'Fertilized',
  repot: 'Repotted',
  prune: 'Pruned',
  mist: 'Misted',
  health: 'Health Note',
  growth: 'Growth Log',
  diagnosis: 'AI Botanist',
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read photo'));
    reader.readAsDataURL(file);
  });
}

export function PlantDetailModal({
  row,
  locations,
  onClose,
  onQuickCare,
  onUpdatePlant,
  onUpdateHealth,
  onAddGrowthEntry,
  onDeletePlant,
  onAskBotanist,
}: PlantDetailModalProps) {
  const [logNote, setLogNote] = useState('');
  const [heightInput, setHeightInput] = useState('');
  const [leafInput, setLeafInput] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [photoCaption, setPhotoCaption] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!row) return null;
  const { plant } = row;

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPhotoDataUrl(dataUrl);
      if (!photoCaption) {
        setPhotoCaption(file.name.replace(/\.[^.]+$/, ''));
      }
    } catch {
      // Ignore file read errors cleanly.
    }
  };

  const handleSubmitGrowthLog = (event: FormEvent) => {
    event.preventDefault();
    if (!logNote.trim() && !photoDataUrl) return;
    const heightCm = heightInput.trim() ? Number.parseFloat(heightInput) : undefined;
    const leafCount = leafInput.trim() ? Number.parseInt(leafInput, 10) : undefined;
    onAddGrowthEntry(plant.id, {
      note: logNote.trim(),
      heightCm,
      leafCount,
      photoDataUrl,
      photoCaption: photoCaption.trim() || undefined,
    });
    setLogNote('');
    setHeightInput('');
    setLeafInput('');
    setPhotoDataUrl(undefined);
    setPhotoCaption('');
  };

  return (
    <div
      data-testid="plant-detail-panel"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${plant.name} details`}
    >
      <div className="hf-surface flex h-full w-full max-w-2xl flex-col border-l shadow-2xl">
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 border-b px-6 py-4"
          style={{ borderColor: 'var(--hf-border)' }}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold leading-tight">{plant.name}</h2>
              {row.needsAttention && (
                <span className="hf-badge-overdue inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold">
                  <AlertTriangle className="h-3 w-3" />
                  {HEALTH_STATE_LABELS[plant.healthState]}
                </span>
              )}
            </div>
            {plant.scientificName && (
              <p className="mt-0.5 text-sm italic" style={{ color: 'var(--hf-muted)' }}>
                {plant.scientificName}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close plant details"
            className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Hero illustration + quick care bar */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
            <div className="overflow-hidden rounded-2xl border sm:col-span-2" style={{ borderColor: 'var(--hf-border)' }}>
              <BotanicalIllustration
                kind={plant.illustration}
                label={plant.name}
                className="h-44 w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-between gap-3 sm:col-span-3">
              {/* Pet toxicity banner */}
              <div
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                  plant.toxicToPets ? 'hf-badge-today' : 'hf-badge-soon'
                }`}
              >
                {plant.toxicToPets ? (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <PawPrint className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div>
                  <div className="font-semibold">
                    {plant.toxicToPets ? 'Toxic to Pets' : 'Pet-Safe Houseplant'}
                  </div>
                  <div className="mt-0.5 opacity-90">{plant.toxicityNote}</div>
                </div>
              </div>

              {/* Next care schedule */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="hf-surface-muted rounded-xl border p-2.5">
                  <div style={{ color: 'var(--hf-muted)' }}>Next Watering</div>
                  <div className="mt-0.5 font-semibold">
                    {formatRelativeDays(row.daysUntilWatering)}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--hf-muted)' }}>
                    {row.nextWateringDate} (last {plant.lastWateredDate})
                  </div>
                </div>
                <div className="hf-surface-muted rounded-xl border p-2.5">
                  <div style={{ color: 'var(--hf-muted)' }}>Next Fertilizing</div>
                  <div className="mt-0.5 font-semibold">
                    {formatRelativeDays(row.daysUntilFertilizing)}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--hf-muted)' }}>
                    {row.nextFertilizingDate ?? 'Paused'}
                  </div>
                </div>
              </div>

              {/* Quick care actions */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid="detail-water-btn"
                  onClick={() => onQuickCare(plant.id, 'water')}
                  className="hf-badge-water inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  <Droplets className="h-3.5 w-3.5" />
                  Water
                </button>
                <button
                  type="button"
                  data-testid="detail-fertilize-btn"
                  onClick={() => onQuickCare(plant.id, 'fertilize')}
                  className="hf-badge-soon inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Fertilize
                </button>
                <button
                  type="button"
                  data-testid="detail-repot-btn"
                  onClick={() => onQuickCare(plant.id, 'repot')}
                  className="hf-surface-muted inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                >
                  <Shovel className="h-3.5 w-3.5" />
                  Repot
                </button>
                <button
                  type="button"
                  onClick={() => onQuickCare(plant.id, 'prune')}
                  className="hf-surface-muted inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                >
                  <Scissors className="h-3.5 w-3.5" />
                  Prune
                </button>
                <button
                  type="button"
                  data-testid="detail-ask-botanist-btn"
                  onClick={() => onAskBotanist(plant.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--hf-brand)' }}
                >
                  <HeartPulse className="h-3.5 w-3.5" />
                  Ask AI Botanist
                </button>
              </div>
            </div>
          </div>

          {/* Editable Care Profile */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Care Preferences &amp; Status</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium">
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--hf-muted)' }}>
                  <MapPin className="h-3.5 w-3.5" /> Room / Location
                </span>
                <select
                  value={plant.locationId}
                  onChange={(e) =>
                    onUpdatePlant(plant.id, { locationId: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--hf-canvas)',
                    borderColor: 'var(--hf-border)',
                  }}
                >
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium">
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--hf-muted)' }}>
                  <HeartPulse className="h-3.5 w-3.5" /> Health State
                </span>
                <select
                  data-testid="detail-health-select"
                  value={plant.healthState}
                  onChange={(e) =>
                    onUpdateHealth(plant.id, e.target.value as HealthState)
                  }
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--hf-canvas)',
                    borderColor: 'var(--hf-border)',
                  }}
                >
                  {(Object.keys(HEALTH_STATE_LABELS) as HealthState[]).map((key) => (
                    <option key={key} value={key}>
                      {HEALTH_STATE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium">
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--hf-muted)' }}>
                  <Sun className="h-3.5 w-3.5" /> Light Level
                </span>
                <select
                  value={plant.lightLevel}
                  onChange={(e) =>
                    onUpdatePlant(plant.id, { lightLevel: e.target.value as LightLevel })
                  }
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--hf-canvas)',
                    borderColor: 'var(--hf-border)',
                  }}
                >
                  {(Object.keys(LIGHT_LEVEL_LABELS) as LightLevel[]).map((key) => (
                    <option key={key} value={key}>
                      {LIGHT_LEVEL_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium">
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--hf-muted)' }}>
                  <Wind className="h-3.5 w-3.5" /> Humidity Preference
                </span>
                <select
                  value={plant.humidity}
                  onChange={(e) =>
                    onUpdatePlant(plant.id, { humidity: e.target.value as HumidityLevel })
                  }
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--hf-canvas)',
                    borderColor: 'var(--hf-border)',
                  }}
                >
                  {(Object.keys(HUMIDITY_LEVEL_LABELS) as HumidityLevel[]).map((key) => (
                    <option key={key} value={key}>
                      {HUMIDITY_LEVEL_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium">
                <span style={{ color: 'var(--hf-muted)' }}>Watering Interval (days)</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  data-testid="detail-watering-interval-input"
                  value={plant.wateringIntervalDays}
                  onChange={(e) =>
                    onUpdatePlant(plant.id, {
                      wateringIntervalDays: Math.max(
                        1,
                        Number.parseInt(e.target.value, 10) || 1,
                      ),
                    })
                  }
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--hf-canvas)',
                    borderColor: 'var(--hf-border)',
                  }}
                />
              </label>

              <label className="block text-xs font-medium">
                <span style={{ color: 'var(--hf-muted)' }}>Fertilizing Interval (days, 0=off)</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={plant.fertilizingIntervalDays}
                  onChange={(e) =>
                    onUpdatePlant(plant.id, {
                      fertilizingIntervalDays: Math.max(
                        0,
                        Number.parseInt(e.target.value, 10) || 0,
                      ),
                    })
                  }
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--hf-canvas)',
                    borderColor: 'var(--hf-border)',
                  }}
                />
              </label>
            </div>

            <label className="block text-xs font-medium">
              <span style={{ color: 'var(--hf-muted)' }}>Soil Mix</span>
              <input
                type="text"
                value={plant.soilMix}
                onChange={(e) => onUpdatePlant(plant.id, { soilMix: e.target.value })}
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
            </label>

            <label className="block text-xs font-medium">
              <span style={{ color: 'var(--hf-muted)' }}>Care Notes</span>
              <textarea
                rows={2}
                value={plant.notes}
                onChange={(e) => onUpdatePlant(plant.id, { notes: e.target.value })}
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
            </label>
          </section>

          {/* Growth Photo & Note Log composer */}
          <section
            className="hf-surface-muted space-y-3 rounded-2xl border p-4"
          >
            <div className="flex items-center gap-2">
              <Sprout className="h-4 w-4" style={{ color: 'var(--hf-brand)' }} />
              <h3 className="text-sm font-semibold">Add Growth Journal &amp; Photo Log</h3>
            </div>

            <form onSubmit={handleSubmitGrowthLog} className="space-y-3">
              <textarea
                rows={2}
                data-testid="growth-log-note-input"
                value={logNote}
                onChange={(e) => setLogNote(e.target.value)}
                placeholder="Log new leaf growth, root checks, soil dryness, or blooming milestones..."
                className="w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--hf-surface)',
                  borderColor: 'var(--hf-border)',
                }}
              />

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  data-testid="growth-log-height-input"
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  placeholder="Height (cm)"
                  className="rounded-xl border px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--hf-surface)',
                    borderColor: 'var(--hf-border)',
                  }}
                />
                <input
                  type="number"
                  min={0}
                  value={leafInput}
                  onChange={(e) => setLeafInput(e.target.value)}
                  placeholder="Leaf count"
                  className="rounded-xl border px-3 py-1.5 text-xs"
                  style={{
                    backgroundColor: 'var(--hf-surface)',
                    borderColor: 'var(--hf-border)',
                  }}
                />
                <label className="col-span-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium sm:col-span-1"
                  style={{
                    backgroundColor: 'var(--hf-surface)',
                    borderColor: 'var(--hf-border)',
                  }}
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{photoDataUrl ? 'Change Photo' : 'Attach Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    data-testid="growth-log-photo-input"
                    onChange={handlePhotoChange}
                    className="sr-only"
                  />
                </label>
              </div>

              {photoDataUrl && (
                <div className="flex items-center gap-3 rounded-xl border p-2" style={{ backgroundColor: 'var(--hf-surface)', borderColor: 'var(--hf-border)' }}>
                  <img
                    src={photoDataUrl}
                    alt={photoCaption || 'Uploaded growth preview'}
                    className="h-14 w-14 rounded-lg object-cover"
                  />
                  <input
                    type="text"
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="Photo caption"
                    className="flex-1 rounded-lg border px-2.5 py-1 text-xs"
                    style={{ borderColor: 'var(--hf-border)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl(undefined);
                      setPhotoCaption('');
                    }}
                    className="rounded-md px-2 py-1 text-xs opacity-70 hover:opacity-100"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  data-testid="growth-log-submit-btn"
                  disabled={!logNote.trim() && !photoDataUrl}
                  className="rounded-xl px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                  style={{ backgroundColor: 'var(--hf-brand)' }}
                >
                  Log Growth Entry
                </button>
              </div>
            </form>
          </section>

          {/* Care History Timeline */}
          <section data-testid="care-history-timeline" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Care &amp; Growth Timeline ({plant.careLogs.length})
              </h3>
              {plant.lastRepottedDate && (
                <span className="text-xs" style={{ color: 'var(--hf-muted)' }}>
                  Last repotted {plant.lastRepottedDate}
                </span>
              )}
            </div>

            <ol className="space-y-2.5">
              {plant.careLogs.map((entry) => (
                <li
                  key={entry.id}
                  className="hf-surface rounded-xl border p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="rounded-md px-2 py-0.5 font-semibold"
                      style={{
                        backgroundColor: 'var(--hf-brand-soft)',
                        color: 'var(--hf-brand)',
                      }}
                    >
                      {LOG_TYPE_LABEL[entry.type]}
                    </span>
                    <div className="flex items-center gap-2" style={{ color: 'var(--hf-muted)' }}>
                      {entry.heightCm !== undefined && <span>{entry.heightCm} cm</span>}
                      {entry.leafCount !== undefined && <span>{entry.leafCount} leaves</span>}
                      <span>{entry.date}</span>
                    </div>
                  </div>
                  <p className="mt-1.5 leading-relaxed">{entry.note}</p>
                  {entry.photoDataUrl && (
                    <figure className="mt-2">
                      <img
                        src={entry.photoDataUrl}
                        alt={entry.photoCaption || `${plant.name} growth log`}
                        className="max-h-48 rounded-lg border object-cover"
                        style={{ borderColor: 'var(--hf-border)' }}
                      />
                      {entry.photoCaption && (
                        <figcaption className="mt-1 text-[11px]" style={{ color: 'var(--hf-muted)' }}>
                          {entry.photoCaption}
                        </figcaption>
                      )}
                    </figure>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>

        {/* Footer danger zone */}
        <div
          className="flex items-center justify-between border-t px-6 py-3"
          style={{ borderColor: 'var(--hf-border)' }}
        >
          {confirmDelete ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-red-600 dark:text-red-400">
                Remove {plant.name}?
              </span>
              <button
                type="button"
                onClick={() => {
                  onDeletePlant(plant.id);
                  onClose();
                }}
                className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border px-2.5 py-1"
                style={{ borderColor: 'var(--hf-border)' }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Plant
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border px-4 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--hf-border)' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
