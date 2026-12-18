import { Sparkles, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { AddPlantInput } from '../hortus/careMath';
import {
  HUMIDITY_LEVEL_LABELS,
  LIGHT_LEVEL_LABELS,
  type BotanicalIllustrationId,
  type HumidityLevel,
  type LightLevel,
  type PlantLocation,
} from '../hortus/types';

export interface AddPlantModalProps {
  readonly open: boolean;
  readonly locations: readonly PlantLocation[];
  readonly onClose: () => void;
  readonly onAdd: (input: AddPlantInput) => void;
  readonly onOpenAiParser: () => void;
}

const ILLUSTRATION_OPTIONS: { value: BotanicalIllustrationId; label: string }[] = [
  { value: 'monstera', label: 'Monstera / Split-Leaf Aroid' },
  { value: 'calathea', label: 'Calathea / Prayer Plant' },
  { value: 'fiddle-leaf', label: 'Fiddle Leaf Fig / Ficus Tree' },
  { value: 'pothos', label: 'Pothos / Trailing Vine' },
  { value: 'rosemary', label: 'Rosemary / Mediterranean Shrub' },
  { value: 'peace-lily', label: 'Peace Lily / Flowering Foliage' },
  { value: 'fern', label: 'Fern / Feathery Fronds' },
  { value: 'succulent', label: 'Succulent / Rosette' },
  { value: 'orchid', label: 'Orchid / Epiphyte' },
  { value: 'herb', label: 'Culinary Herb' },
  { value: 'generic', label: 'General Houseplant' },
];

export function AddPlantModal({
  open,
  locations,
  onClose,
  onAdd,
  onOpenAiParser,
}: AddPlantModalProps) {
  const [name, setName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [locationId, setLocationId] = useState(locations[0]?.id ?? 'loc-living-room');
  const [illustration, setIllustration] = useState<BotanicalIllustrationId>('generic');
  const [lightLevel, setLightLevel] = useState<LightLevel>('bright-indirect');
  const [humidity, setHumidity] = useState<HumidityLevel>('medium');
  const [soilMix, setSoilMix] = useState('Well-draining indoor potting mix with perlite');
  const [wateringIntervalDays, setWateringIntervalDays] = useState(7);
  const [fertilizingIntervalDays, setFertilizingIntervalDays] = useState(30);
  const [toxicToPets, setToxicToPets] = useState(false);
  const [toxicityNote, setToxicityNote] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [notes, setNotes] = useState('');

  if (!open) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    onAdd({
      name: name.trim(),
      scientificName: scientificName.trim(),
      locationId,
      illustration,
      lightLevel,
      humidity,
      soilMix,
      wateringIntervalDays,
      fertilizingIntervalDays,
      toxicToPets,
      toxicityNote: toxicityNote.trim(),
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      notes: notes.trim(),
    });
    setName('');
    setScientificName('');
    setTagsText('');
    setNotes('');
    onClose();
  };

  return (
    <div
      data-testid="add-plant-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Add new plant"
    >
      <div className="hf-surface max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border shadow-xl">
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--hf-border)' }}
        >
          <div>
            <h2 className="text-lg font-semibold">Add Plant to Collection</h2>
            <p className="text-xs" style={{ color: 'var(--hf-muted)' }}>
              Set watering cadence, room light, and pet safety details.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add plant dialog"
            className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Quick link to AI Botanist Parser */}
          <div
            className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--hf-brand-soft)',
              borderColor: 'var(--hf-border)',
            }}
          >
            <span>Have a messy note or receipt description? Let AI Botanist fill the card.</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAiParser();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-semibold text-white"
              style={{ backgroundColor: 'var(--hf-brand)' }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Parse</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium">
              Common Name *
              <input
                type="text"
                required
                data-testid="plant-name-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Boston Fern"
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
            </label>

            <label className="block text-xs font-medium">
              Botanical (Scientific) Name
              <input
                type="text"
                data-testid="plant-scientific-input"
                value={scientificName}
                onChange={(e) => setScientificName(e.target.value)}
                placeholder="e.g., Nephrolepis exaltata"
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm italic"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium">
              Room / Location
              <select
                data-testid="plant-location-select"
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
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
              Botanical Illustration
              <select
                value={illustration}
                onChange={(e) => setIllustration(e.target.value as BotanicalIllustrationId)}
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              >
                {ILLUSTRATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block text-xs font-medium">
              Water Every (days)
              <input
                type="number"
                min={1}
                max={90}
                data-testid="plant-water-days-input"
                value={wateringIntervalDays}
                onChange={(e) =>
                  setWateringIntervalDays(Math.max(1, Number.parseInt(e.target.value, 10) || 7))
                }
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
            </label>

            <label className="block text-xs font-medium">
              Fertilize (days)
              <input
                type="number"
                min={0}
                max={365}
                value={fertilizingIntervalDays}
                onChange={(e) =>
                  setFertilizingIntervalDays(Math.max(0, Number.parseInt(e.target.value, 10) || 0))
                }
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
            </label>

            <label className="block text-xs font-medium">
              Light Preference
              <select
                value={lightLevel}
                onChange={(e) => setLightLevel(e.target.value as LightLevel)}
                className="mt-1 w-full rounded-xl border px-2.5 py-2 text-sm"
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
              Humidity
              <select
                value={humidity}
                onChange={(e) => setHumidity(e.target.value as HumidityLevel)}
                className="mt-1 w-full rounded-xl border px-2.5 py-2 text-sm"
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
          </div>

          <label className="block text-xs font-medium">
            Soil Mix
            <input
              type="text"
              value={soilMix}
              onChange={(e) => setSoilMix(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
              style={{
                backgroundColor: 'var(--hf-canvas)',
                borderColor: 'var(--hf-border)',
              }}
            />
          </label>

          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--hf-border)' }}>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                data-testid="plant-pet-toxic-checkbox"
                checked={toxicToPets}
                onChange={(e) => setToxicToPets(e.target.checked)}
                className="h-4 w-4 rounded accent-amber-600"
              />
              <span>Toxic to pets (cats / dogs)</span>
            </label>
            <input
              type="text"
              value={toxicityNote}
              onChange={(e) => setToxicityNote(e.target.value)}
              placeholder={
                toxicToPets
                  ? 'e.g., Sap irritates mouth — keep on elevated shelf'
                  : 'e.g., Non-toxic to cats and dogs'
              }
              className="mt-2 w-full rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--hf-canvas)',
                borderColor: 'var(--hf-border)',
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium">
              Tags (comma-separated)
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="aroid, humid, trailing"
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
            </label>
            <label className="block text-xs font-medium">
              Care Notes
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Watering cues, pot size, placement..."
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--hf-canvas)',
                  borderColor: 'var(--hf-border)',
                }}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border px-4 py-2 text-sm font-medium"
              style={{ borderColor: 'var(--hf-border)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="plant-save-btn"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-white"
              style={{ backgroundColor: 'var(--hf-brand)' }}
            >
              Save Plant
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
