import {
  AlertTriangle,
  Droplets,
  Flower2,
  HeartPulse,
  MapPin,
  PawPrint,
  Search,
  ShieldAlert,
  Shovel,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatRelativeDays } from '../hortus/careMath';
import {
  HEALTH_STATE_LABELS,
  LIGHT_LEVEL_LABELS,
  type CareActionType,
  type CollectionSummary,
  type HealthState,
  type PlantLocation,
  type PlantScheduleRow,
} from '../hortus/types';
import { BotanicalIllustration } from './BotanicalIllustration';

export type CareFilterMode =
  | 'all'
  | 'due-watering'
  | 'due-fertilizing'
  | 'overdue'
  | 'pet-safe';

export interface PlantsGridViewProps {
  readonly rows: readonly PlantScheduleRow[];
  readonly locations: readonly PlantLocation[];
  readonly summary: CollectionSummary;
  readonly initialLocationId?: string;
  readonly onClearInitialLocation?: () => void;
  readonly onQuickCare: (plantId: string, action: CareActionType) => void;
  readonly onWaterAllDue: () => void;
  readonly onSelectPlant: (plantId: string) => void;
  readonly onOpenAddPlant: () => void;
  readonly onDiagnosePlant: (plantId: string) => void;
}

export function PlantsGridView({
  rows,
  locations,
  summary,
  initialLocationId,
  onClearInitialLocation,
  onQuickCare,
  onWaterAllDue,
  onSelectPlant,
  onOpenAddPlant,
  onDiagnosePlant,
}: PlantsGridViewProps) {
  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState<string>(initialLocationId || 'all');
  const [healthFilter, setHealthFilter] = useState<'all' | 'needs-attention' | HealthState>('all');
  const [careFilter, setCareFilter] = useState<CareFilterMode>('all');

  const activeLocationFilter = initialLocationId || locationFilter;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (activeLocationFilter !== 'all' && row.plant.locationId !== activeLocationFilter) {
        return false;
      }
      if (healthFilter === 'needs-attention' && !row.needsAttention) {
        return false;
      }
      if (
        healthFilter !== 'all'
        && healthFilter !== 'needs-attention'
        && row.plant.healthState !== healthFilter
      ) {
        return false;
      }
      if (careFilter === 'due-watering' && !row.isDueForWatering) return false;
      if (careFilter === 'due-fertilizing' && !row.isDueForFertilizing) return false;
      if (
        careFilter === 'overdue'
        && row.wateringStatus !== 'overdue'
        && row.fertilizingStatus !== 'overdue'
      ) {
        return false;
      }
      if (careFilter === 'pet-safe' && row.plant.toxicToPets) return false;

      if (q) {
        const hay = [
          row.plant.name,
          row.plant.scientificName,
          row.locationName,
          row.plant.notes,
          ...row.plant.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, activeLocationFilter, healthFilter, careFilter]);

  const handleLocationChange = (next: string) => {
    if (onClearInitialLocation && initialLocationId) {
      onClearInitialLocation();
    }
    setLocationFilter(next);
  };

  const resetAllFilters = () => {
    setSearch('');
    handleLocationChange('all');
    setHealthFilter('all');
    setCareFilter('all');
  };

  return (
    <div data-testid="plants-grid-view" className="space-y-6">
      {/* Calm botanical KPI summary strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          data-testid="summary-card-total"
          onClick={resetAllFilters}
          className="hf-surface flex items-center justify-between rounded-2xl border p-4 text-left shadow-xs transition-shadow hover:shadow-md"
        >
          <div>
            <div className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--hf-muted)' }}>
              My Plants
            </div>
            <div className="mt-1 text-2xl font-bold">{summary.totalPlants}</div>
            <div className="mt-0.5 text-xs" style={{ color: 'var(--hf-muted)' }}>
              {summary.petSafeCount} pet-safe · {locations.length} rooms
            </div>
          </div>
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--hf-brand-soft)', color: 'var(--hf-brand)' }}
          >
            <Flower2 className="h-5 w-5" />
          </span>
        </button>

        <button
          type="button"
          data-testid="summary-card-due-water"
          onClick={() => {
            setHealthFilter('all');
            setCareFilter(careFilter === 'due-watering' ? 'all' : 'due-watering');
          }}
          className={`hf-surface flex items-center justify-between rounded-2xl border p-4 text-left shadow-xs transition-shadow hover:shadow-md ${
            careFilter === 'due-watering' ? 'ring-2 ring-emerald-600/60' : ''
          }`}
        >
          <div>
            <div className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--hf-muted)' }}>
              Due for Watering
            </div>
            <div className="mt-1 text-2xl font-bold">{summary.dueForWateringCount}</div>
            <div className="mt-0.5 text-xs" style={{ color: 'var(--hf-muted)' }}>
              {summary.overdueWateringCount} overdue · {summary.dueTodayWateringCount} today
            </div>
          </div>
          <span className="hf-badge-water flex h-10 w-10 items-center justify-center rounded-xl">
            <Droplets className="h-5 w-5" />
          </span>
        </button>

        <button
          type="button"
          data-testid="summary-card-due-fertilize"
          onClick={() => {
            setHealthFilter('all');
            setCareFilter(careFilter === 'due-fertilizing' ? 'all' : 'due-fertilizing');
          }}
          className={`hf-surface flex items-center justify-between rounded-2xl border p-4 text-left shadow-xs transition-shadow hover:shadow-md ${
            careFilter === 'due-fertilizing' ? 'ring-2 ring-emerald-600/60' : ''
          }`}
        >
          <div>
            <div className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--hf-muted)' }}>
              Due for Fertilizing
            </div>
            <div className="mt-1 text-2xl font-bold">{summary.dueForFertilizingCount}</div>
            <div className="mt-0.5 text-xs" style={{ color: 'var(--hf-muted)' }}>
              Seasonal feeding tracker
            </div>
          </div>
          <span className="hf-badge-soon flex h-10 w-10 items-center justify-center rounded-xl">
            <Sparkles className="h-5 w-5" />
          </span>
        </button>

        <button
          type="button"
          data-testid="summary-card-attention"
          onClick={() => {
            setCareFilter('all');
            setHealthFilter(healthFilter === 'needs-attention' ? 'all' : 'needs-attention');
          }}
          className={`hf-surface flex items-center justify-between rounded-2xl border p-4 text-left shadow-xs transition-shadow hover:shadow-md ${
            healthFilter === 'needs-attention' ? 'ring-2 ring-amber-500/70' : ''
          }`}
        >
          <div>
            <div className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--hf-muted)' }}>
              Needs Attention
            </div>
            <div className="mt-1 text-2xl font-bold">{summary.needsAttentionCount}</div>
            <div className="mt-0.5 text-xs" style={{ color: 'var(--hf-muted)' }}>
              {summary.needsAttentionCount > 0 ? 'Health monitoring active' : 'All plants healthy'}
            </div>
          </div>
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              summary.needsAttentionCount > 0 ? 'hf-badge-today' : 'hf-badge-soon'
            }`}
          >
            <HeartPulse className="h-5 w-5" />
          </span>
        </button>
      </section>

      {/* Filter toolbar + Water All Due */}
      <section className="hf-surface flex flex-col gap-3 rounded-2xl border p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[210px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--hf-muted)' }}
            />
            <input
              type="search"
              data-testid="filter-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search species, scientific name, tags..."
              className="w-full rounded-xl border py-2 pr-3 pl-9 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              style={{
                backgroundColor: 'var(--hf-canvas)',
                borderColor: 'var(--hf-border)',
                color: 'var(--hf-text)',
              }}
            />
          </div>

          <select
            aria-label="Filter by location"
            data-testid="filter-location"
            value={activeLocationFilter}
            onChange={(e) => handleLocationChange(e.target.value)}
            className="rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            style={{
              backgroundColor: 'var(--hf-canvas)',
              borderColor: 'var(--hf-border)',
              color: 'var(--hf-text)',
            }}
          >
            <option value="all">All Rooms ({rows.length})</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by health status"
            data-testid="filter-health"
            value={healthFilter}
            onChange={(e) =>
              setHealthFilter(e.target.value as 'all' | 'needs-attention' | HealthState)
            }
            className="rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            style={{
              backgroundColor: 'var(--hf-canvas)',
              borderColor: 'var(--hf-border)',
              color: 'var(--hf-text)',
            }}
          >
            <option value="all">All Health States</option>
            <option value="needs-attention">Needs Attention Only</option>
            {(Object.keys(HEALTH_STATE_LABELS) as HealthState[]).map((key) => (
              <option key={key} value={key}>
                {HEALTH_STATE_LABELS[key]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by care schedule"
            data-testid="filter-care"
            value={careFilter}
            onChange={(e) => setCareFilter(e.target.value as CareFilterMode)}
            className="rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            style={{
              backgroundColor: 'var(--hf-canvas)',
              borderColor: 'var(--hf-border)',
              color: 'var(--hf-text)',
            }}
          >
            <option value="all">All Care Schedules</option>
            <option value="due-watering">Due for Watering</option>
            <option value="due-fertilizing">Due for Fertilizing</option>
            <option value="overdue">Overdue Only</option>
            <option value="pet-safe">Pet-Safe Only</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          {summary.dueForWateringCount > 0 && (
            <button
              type="button"
              data-testid="btn-water-all-due"
              onClick={onWaterAllDue}
              className="hf-badge-water inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-opacity hover:opacity-90"
            >
              <Droplets className="h-4 w-4" />
              <span>Water All Due ({summary.dueForWateringCount})</span>
            </button>
          )}
        </div>
      </section>

      {/* Plant cards grid */}
      {filteredRows.length === 0 ? (
        <div className="hf-surface flex flex-col items-center justify-center rounded-2xl border px-6 py-14 text-center">
          <Flower2 className="h-10 w-10 opacity-40" style={{ color: 'var(--hf-brand)' }} />
          <h3 className="mt-3 text-base font-semibold">No plants match these filters</h3>
          <p className="mt-1 max-w-md text-sm" style={{ color: 'var(--hf-muted)' }}>
            Try clearing your search or room filters, or add a new houseplant to your indoor garden.
          </p>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={resetAllFilters}
              className="rounded-xl border px-4 py-2 text-sm font-medium"
              style={{ borderColor: 'var(--hf-border)' }}
            >
              Clear Filters
            </button>
            <button
              type="button"
              onClick={onOpenAddPlant}
              className="rounded-xl px-4 py-2 text-sm font-medium text-white"
              style={{ backgroundColor: 'var(--hf-brand)' }}
            >
              Add Plant
            </button>
          </div>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredRows.map((row) => {
            const { plant } = row;
            const waterBadgeClass =
              row.wateringStatus === 'overdue'
                ? 'hf-badge-overdue'
                : row.wateringStatus === 'due-today'
                  ? 'hf-badge-today'
                  : row.wateringStatus === 'due-soon'
                    ? 'hf-badge-soon'
                    : 'hf-surface-muted';

            return (
              <article
                key={plant.id}
                data-testid={`plant-card-${plant.id}`}
                className="hf-surface group flex flex-col overflow-hidden rounded-2xl border shadow-xs transition-all hover:shadow-md"
              >
                {/* Crisp inline SVG botanical art */}
                <button
                  type="button"
                  data-testid={`plant-open-detail-${plant.id}`}
                  onClick={() => onSelectPlant(plant.id)}
                  className="relative block h-40 w-full overflow-hidden text-left focus:outline-none"
                >
                  <BotanicalIllustration
                    kind={plant.illustration}
                    label={`${plant.name} (${plant.scientificName || 'houseplant'})`}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />

                  {/* Room chip */}
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-xs">
                    <MapPin className="h-3 w-3" />
                    {row.locationName}
                  </span>

                  {/* Pet toxicity / safety chip */}
                  <span
                    className={`absolute top-3 right-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium backdrop-blur-xs ${
                      plant.toxicToPets
                        ? 'bg-amber-900/75 text-amber-100'
                        : 'bg-emerald-900/70 text-emerald-100'
                    }`}
                    title={plant.toxicityNote}
                  >
                    {plant.toxicToPets ? (
                      <>
                        <ShieldAlert className="h-3 w-3" />
                        <span>Toxic to pets</span>
                      </>
                    ) : (
                      <>
                        <PawPrint className="h-3 w-3" />
                        <span>Pet-safe</span>
                      </>
                    )}
                  </span>

                  {/* Health warning ribbon if not in good standing */}
                  {row.needsAttention && (
                    <span className="absolute right-3 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-red-700/90 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                      <AlertTriangle className="h-3 w-3" />
                      {HEALTH_STATE_LABELS[plant.healthState]}
                    </span>
                  )}
                </button>

                {/* Body */}
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectPlant(plant.id)}
                      className="text-left focus:outline-none"
                    >
                      <h3 className="text-base font-semibold leading-snug hover:underline">
                        {plant.name}
                      </h3>
                      {plant.scientificName && (
                        <p
                          className="text-xs italic"
                          style={{ color: 'var(--hf-muted)' }}
                        >
                          {plant.scientificName}
                        </p>
                      )}
                    </button>
                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px]"
                      style={{
                        borderColor: 'var(--hf-border)',
                        color: 'var(--hf-muted)',
                      }}
                    >
                      <Sun className="h-3 w-3" />
                      {LIGHT_LEVEL_LABELS[plant.lightLevel]}
                    </span>
                  </div>

                  {/* Watering & Fertilizing schedule pills */}
                  <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium ${waterBadgeClass}`}
                    >
                      <Droplets className="h-3.5 w-3.5" />
                      <span>Water: {formatRelativeDays(row.daysUntilWatering)}</span>
                    </span>
                    {row.nextFertilizingDate && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 ${
                          row.isDueForFertilizing ? 'hf-badge-today font-medium' : 'hf-surface-muted'
                        }`}
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Feed: {formatRelativeDays(row.daysUntilFertilizing)}</span>
                      </span>
                    )}
                  </div>

                  {/* Quick note preview */}
                  {plant.notes && (
                    <p
                      className="mt-2.5 line-clamp-2 text-xs leading-relaxed"
                      style={{ color: 'var(--hf-muted)' }}
                    >
                      {plant.notes}
                    </p>
                  )}

                  {/* Quick 1-click care action bar */}
                  <div
                    className="mt-auto flex flex-wrap items-center gap-1.5 border-t pt-3"
                    style={{ borderColor: 'var(--hf-border)', marginTop: '0.85rem' }}
                  >
                    <button
                      type="button"
                      data-testid={`plant-water-btn-${plant.id}`}
                      onClick={() => onQuickCare(plant.id, 'water')}
                      className="hf-badge-water inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-85"
                    >
                      <Droplets className="h-3.5 w-3.5" />
                      <span>Water</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`plant-fertilize-btn-${plant.id}`}
                      onClick={() => onQuickCare(plant.id, 'fertilize')}
                      className="hf-badge-soon inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-85"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Fertilize</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`plant-repot-btn-${plant.id}`}
                      onClick={() => onQuickCare(plant.id, 'repot')}
                      className="hf-surface-muted inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-85"
                      title="Log repotting"
                    >
                      <Shovel className="h-3.5 w-3.5" />
                      <span>Repot</span>
                    </button>

                    {row.needsAttention && (
                      <button
                        type="button"
                        onClick={() => onDiagnosePlant(plant.id)}
                        className="hf-badge-today inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium"
                        title="Diagnose symptoms with AI Botanist"
                      >
                        <HeartPulse className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
