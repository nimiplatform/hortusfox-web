import {
  AlertTriangle,
  CalendarCog,
  Check,
  Flower2,
  HeartPulse,
  Plus,
  Sparkles,
  Square,
  Stethoscope,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AddPlantInput } from '../hortus/careMath';
import {
  HEALTH_STATE_LABELS,
  HUMIDITY_LEVEL_LABELS,
  LIGHT_LEVEL_LABELS,
  type HealthState,
  type HortusState,
  type PlantScheduleRow,
} from '../hortus/types';
import {
  BOTANIST_SLOT_ID,
  streamParsePlantDescription,
  streamPlantDiagnosis,
  streamSeasonalCarePlan,
  type CareSeason,
  type ParsedPlantDraft,
  type PlantDiagnosis,
  type SeasonalAdjustment,
  type SeasonalCarePlan,
} from '../nimi/botanist';

export type BotanistTab = 'doctor' | 'seasonal' | 'parser';

export interface AiBotanistDrawerProps {
  readonly open: boolean;
  readonly tab: BotanistTab;
  readonly initialPlantId?: string | null;
  readonly onChangeTab: (tab: BotanistTab) => void;
  readonly onClose: () => void;
  readonly state: HortusState;
  readonly schedules: readonly PlantScheduleRow[];
  readonly onApplyDiagnosis: (
    plantId: string,
    healthState: HealthState,
    summaryNote: string,
    wateringIntervalDays?: number | null,
  ) => void;
  readonly onApplySeasonalAdjustment: (adjustment: SeasonalAdjustment) => void;
  readonly onAddSeasonalTask: (adjustment: SeasonalAdjustment) => void;
  readonly onAddParsedPlant: (input: AddPlantInput) => void;
}

const SYMPTOM_CHIPS = [
  'Crispy brown leaf edges and curling tips',
  'Lower leaves turning yellow while soil feels damp',
  'Tiny webbing and speckled stippling under leaves',
  'Drooping foliage despite recent watering',
];

const SAMPLE_DESCRIPTION =
  'Just picked up a lush Boston Fern in a 15 cm hanging pot for the humid Study shelf. Likes filtered light, keep soil lightly moist (water every 4 days), pet-safe for our cat.';

export function AiBotanistDrawer({
  open,
  tab,
  initialPlantId,
  onChangeTab,
  onClose,
  state,
  schedules,
  onApplyDiagnosis,
  onApplySeasonalAdjustment,
  onAddSeasonalTask,
  onAddParsedPlant,
}: AiBotanistDrawerProps) {
  const defaultPlantId =
    initialPlantId
    || state.plants.find((p) => p.healthState !== 'in_good_standing')?.id
    || state.plants[0]?.id
    || '';

  // Tab 1: Plant Doctor
  const [selectedPlantId, setSelectedPlantId] = useState(defaultPlantId);
  const [symptoms, setSymptoms] = useState(
    'Two older outer leaves have crispy brown margins after a dry week indoors.',
  );
  const [doctorBusy, setDoctorBusy] = useState(false);
  const [doctorRaw, setDoctorRaw] = useState('');
  const [diagnosis, setDiagnosis] = useState<PlantDiagnosis | null>(null);
  const [doctorApplied, setDoctorApplied] = useState(false);

  // Tab 2: Seasonal Care
  const [season, setSeason] = useState<CareSeason>('winter');
  const [envNote, setEnvNote] = useState(
    'Central heating running indoors (~40% RH) with shorter daylight hours.',
  );
  const [seasonalBusy, setSeasonalBusy] = useState(false);
  const [seasonalRaw, setSeasonalRaw] = useState('');
  const [seasonalPlan, setSeasonalPlan] = useState<SeasonalCarePlan | null>(null);
  const [appliedSeasonIds, setAppliedSeasonIds] = useState<Record<string, boolean>>({});
  const [taskedSeasonIds, setTaskedSeasonIds] = useState<Record<string, boolean>>({});

  // Tab 3: Plant Parser
  const [description, setDescription] = useState('');
  const [parserBusy, setParserBusy] = useState(false);
  const [parserRaw, setParserRaw] = useState('');
  const [draft, setDraft] = useState<ParsedPlantDraft | null>(null);
  const [draftAdded, setDraftAdded] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (initialPlantId && state.plants.some((p) => p.id === initialPlantId)) {
      setSelectedPlantId(initialPlantId);
      setDoctorApplied(false);
    }
  }, [initialPlantId, state.plants]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.activeElement?.tagName.toUpperCase() === 'NIMI-SHELL') return;
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const anyBusy = doctorBusy || seasonalBusy || parserBusy;

  const stopActive = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  if (!open) return null;

  const selectedPlant =
    state.plants.find((p) => p.id === selectedPlantId) ?? state.plants[0] ?? null;
  const selectedLocation = selectedPlant
    ? state.locations.find((l) => l.id === selectedPlant.locationId) ?? null
    : null;

  const handleRunDiagnosis = async () => {
    if (!selectedPlant || !symptoms.trim()) return;
    stopActive();
    const controller = new AbortController();
    abortRef.current = controller;
    setDoctorBusy(true);
    setErrorMessage('');
    setDoctorRaw('');
    setDiagnosis(null);
    setDoctorApplied(false);

    const outcome = await streamPlantDiagnosis({
      plant: selectedPlant,
      location: selectedLocation,
      symptoms,
      signal: controller.signal,
      onDelta: (_d, acc) => setDoctorRaw(acc),
    });

    setDoctorBusy(false);
    if (abortRef.current === controller) abortRef.current = null;

    if (outcome.status === 'completed') {
      setDiagnosis(outcome.diagnosis);
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
    // Note: on 'connection-required', <nimi-shell> slides out Nimi Center automatically.
  };

  const handleRunSeasonal = async () => {
    stopActive();
    const controller = new AbortController();
    abortRef.current = controller;
    setSeasonalBusy(true);
    setErrorMessage('');
    setSeasonalRaw('');
    setSeasonalPlan(null);
    setAppliedSeasonIds({});
    setTaskedSeasonIds({});

    const outcome = await streamSeasonalCarePlan({
      schedules,
      plants: state.plants,
      season,
      hemisphere: state.settings.hemisphere,
      environmentNote: envNote,
      signal: controller.signal,
      onDelta: (_d, acc) => setSeasonalRaw(acc),
    });

    setSeasonalBusy(false);
    if (abortRef.current === controller) abortRef.current = null;

    if (outcome.status === 'completed') {
      setSeasonalPlan(outcome.plan);
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
  };

  const handleRunParser = async () => {
    if (!description.trim()) return;
    stopActive();
    const controller = new AbortController();
    abortRef.current = controller;
    setParserBusy(true);
    setErrorMessage('');
    setParserRaw('');
    setDraft(null);
    setDraftAdded(false);

    const outcome = await streamParsePlantDescription({
      description,
      locations: state.locations,
      signal: controller.signal,
      onDelta: (_d, acc) => setParserRaw(acc),
    });

    setParserBusy(false);
    if (abortRef.current === controller) abortRef.current = null;

    if (outcome.status === 'completed') {
      setDraft(outcome.draft);
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
  };

  return (
    <div
      data-testid="ai-botanist-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="AI Botanist and Plant Doctor"
    >
      <div className="hf-surface flex h-full w-full max-w-xl flex-col border-l shadow-2xl">
        {/* Header with on-demand <nimi-model-pill slot-id="botanist" /> */}
        <div
          className="border-b px-5 py-4"
          style={{ borderColor: 'var(--hf-border)' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" style={{ color: 'var(--hf-brand)' }} />
                <h2 className="text-base font-bold">AI Botanist &amp; Plant Doctor</h2>
              </div>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--hf-muted)' }}>
                On-demand horticultural guidance routed through your Nimi Runtime. AI outputs are advisory and stay in-app.
              </p>
            </div>
            <button
              type="button"
              data-testid="botanist-close-btn"
              onClick={() => {
                stopActive();
                onClose();
              }}
              aria-label="Close AI Botanist"
              className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/5"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Model selector pill mounted ONLY inside this on-demand drawer */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <nimi-model-pill slot-id={BOTANIST_SLOT_ID} />
            {anyBusy && (
              <button
                type="button"
                data-testid="botanist-stop-btn"
                onClick={stopActive}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium text-red-600 dark:text-red-400"
                style={{ borderColor: 'var(--hf-border)' }}
              >
                <Square className="h-3 w-3" /> Stop
              </button>
            )}
          </div>

          {/* Tabs */}
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl border p-1 text-xs" style={{ borderColor: 'var(--hf-border)' }}>
            <button
              type="button"
              data-testid="botanist-tab-doctor"
              onClick={() => onChangeTab('doctor')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-medium ${
                tab === 'doctor' ? 'text-white' : ''
              }`}
              style={
                tab === 'doctor'
                  ? { backgroundColor: 'var(--hf-brand)' }
                  : { color: 'var(--hf-muted)' }
              }
            >
              <Stethoscope className="h-3.5 w-3.5" /> Plant Doctor
            </button>
            <button
              type="button"
              data-testid="botanist-tab-seasonal"
              onClick={() => onChangeTab('seasonal')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-medium ${
                tab === 'seasonal' ? 'text-white' : ''
              }`}
              style={
                tab === 'seasonal'
                  ? { backgroundColor: 'var(--hf-brand)' }
                  : { color: 'var(--hf-muted)' }
              }
            >
              <CalendarCog className="h-3.5 w-3.5" /> Seasonal Care
            </button>
            <button
              type="button"
              data-testid="botanist-tab-parser"
              onClick={() => onChangeTab('parser')}
              className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-medium ${
                tab === 'parser' ? 'text-white' : ''
              }`}
              style={
                tab === 'parser'
                  ? { backgroundColor: 'var(--hf-brand)' }
                  : { color: 'var(--hf-muted)' }
              }
            >
              <Flower2 className="h-3.5 w-3.5" /> Plant Parser
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {errorMessage && (
            <div className="hf-badge-overdue flex items-start gap-2 rounded-xl border p-3 text-xs">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* TAB 1: PLANT DOCTOR */}
          {tab === 'doctor' && (
            <div className="space-y-4">
              {state.plants.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--hf-muted)' }}>
                  Add at least one plant to diagnose symptoms against its species and watering history.
                </p>
              ) : (
                <>
                  <label className="block text-xs font-medium">
                    Select Plant to Inspect
                    <select
                      data-testid="doctor-plant-select"
                      value={selectedPlant?.id ?? ''}
                      onChange={(e) => {
                        setSelectedPlantId(e.target.value);
                        setDiagnosis(null);
                        setDoctorApplied(false);
                      }}
                      className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--hf-canvas)',
                        borderColor: 'var(--hf-border)',
                      }}
                    >
                      {state.plants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({HEALTH_STATE_LABELS[p.healthState]})
                        </option>
                      ))}
                    </select>
                  </label>

                  {selectedPlant && (
                    <div className="hf-surface-muted rounded-xl border p-3 text-xs">
                      <div className="font-semibold">
                        Grounded Context: {selectedPlant.name}
                        {selectedPlant.scientificName ? ` (${selectedPlant.scientificName})` : ''}
                      </div>
                      <div className="mt-1 space-y-0.5" style={{ color: 'var(--hf-muted)' }}>
                        <div>
                          Room: {selectedLocation?.name ?? 'Unknown'} · Light:{' '}
                          {LIGHT_LEVEL_LABELS[selectedPlant.lightLevel]} · Humidity:{' '}
                          {HUMIDITY_LEVEL_LABELS[selectedPlant.humidity]}
                        </div>
                        <div>
                          Watering: every {selectedPlant.wateringIntervalDays}d (last{' '}
                          {selectedPlant.lastWateredDate}) · Logs: {selectedPlant.careLogs.length}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="block text-xs font-medium">
                      Observed Leaf, Stem, Soil, or Pest Symptoms
                      <textarea
                        rows={3}
                        data-testid="doctor-symptoms-input"
                        value={symptoms}
                        onChange={(e) => setSymptoms(e.target.value)}
                        placeholder="Describe leaf discoloration, spots, pests, drooping, or soil odor..."
                        className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                        style={{
                          backgroundColor: 'var(--hf-canvas)',
                          borderColor: 'var(--hf-border)',
                        }}
                      />
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {SYMPTOM_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setSymptoms(chip)}
                          className="rounded-full border px-2.5 py-1 text-[11px] hover:opacity-80"
                          style={{
                            borderColor: 'var(--hf-border)',
                            color: 'var(--hf-muted)',
                          }}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="doctor-run-btn"
                    disabled={doctorBusy || !symptoms.trim() || !selectedPlant}
                    onClick={handleRunDiagnosis}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    style={{ backgroundColor: 'var(--hf-brand)' }}
                  >
                    <HeartPulse className="h-4 w-4" />
                    <span>{doctorBusy ? 'Analyzing plant symptoms...' : 'Diagnose Symptoms'}</span>
                  </button>

                  {doctorBusy && doctorRaw && (
                    <pre className="hf-surface-muted max-h-40 overflow-auto rounded-xl border p-3 text-[11px] whitespace-pre-wrap">
                      {doctorRaw}
                    </pre>
                  )}

                  {diagnosis && selectedPlant && (
                    <div
                      data-testid="doctor-result"
                      className="hf-surface space-y-3 rounded-2xl border p-4 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold">{diagnosis.headline}</h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            diagnosis.urgency === 'high'
                              ? 'hf-badge-overdue'
                              : diagnosis.urgency === 'moderate'
                                ? 'hf-badge-today'
                                : 'hf-badge-soon'
                          }`}
                        >
                          {diagnosis.urgency} urgency
                        </span>
                      </div>

                      <div className="text-xs">
                        <div className="font-semibold">Probable Causes</div>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4" style={{ color: 'var(--hf-muted)' }}>
                          {diagnosis.probableCauses.map((cause, idx) => (
                            <li key={idx}>{cause}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="text-xs">
                        <div className="font-semibold">Immediate Care Steps</div>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                          {diagnosis.immediateActions.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ol>
                      </div>

                      {diagnosis.preventiveTips.length > 0 && (
                        <div className="text-xs">
                          <div className="font-semibold">Preventive Tips</div>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4" style={{ color: 'var(--hf-muted)' }}>
                            {diagnosis.preventiveTips.map((tip, idx) => (
                              <li key={idx}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div
                        className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs"
                        style={{ borderColor: 'var(--hf-border)' }}
                      >
                        <div>
                          Suggested status:{' '}
                          <strong>{HEALTH_STATE_LABELS[diagnosis.suggestedHealthState]}</strong>
                          {diagnosis.suggestedWateringIntervalDays
                            ? ` · Water every ${diagnosis.suggestedWateringIntervalDays}d`
                            : ''}
                        </div>
                        <button
                          type="button"
                          data-testid="doctor-apply-btn"
                          disabled={doctorApplied}
                          onClick={() => {
                            onApplyDiagnosis(
                              selectedPlant.id,
                              diagnosis.suggestedHealthState,
                              `[AI Botanist] ${diagnosis.summaryNote}`,
                              diagnosis.suggestedWateringIntervalDays,
                            );
                            setDoctorApplied(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold text-white disabled:opacity-60"
                          style={{ backgroundColor: 'var(--hf-brand)' }}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>
                            {doctorApplied ? 'Applied to Plant Log' : 'Apply Status & Log'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 2: SEASONAL CARE */}
          {tab === 'seasonal' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium">
                  Upcoming / Current Season
                  <select
                    data-testid="seasonal-select"
                    value={season}
                    onChange={(e) => setSeason(e.target.value as CareSeason)}
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-sm capitalize"
                    style={{
                      backgroundColor: 'var(--hf-canvas)',
                      borderColor: 'var(--hf-border)',
                    }}
                  >
                    <option value="spring">Spring (Active Growth)</option>
                    <option value="summer">Summer (Peak Heat &amp; Light)</option>
                    <option value="autumn">Autumn (Transition)</option>
                    <option value="winter">Winter (Dormancy &amp; Dry Heat)</option>
                  </select>
                </label>

                <div className="hf-surface-muted flex flex-col justify-center rounded-xl border px-3 py-2 text-xs">
                  <span className="font-semibold">{state.plants.length} Plants Analyzed</span>
                  <span style={{ color: 'var(--hf-muted)' }}>
                    Hemisphere: {state.settings.hemisphere}
                  </span>
                </div>
              </div>

              <label className="block text-xs font-medium">
                Indoor Climate &amp; Window Notes
                <textarea
                  rows={2}
                  data-testid="seasonal-notes-input"
                  value={envNote}
                  onChange={(e) => setEnvNote(e.target.value)}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--hf-canvas)',
                    borderColor: 'var(--hf-border)',
                  }}
                />
              </label>

              <button
                type="button"
                data-testid="seasonal-run-btn"
                disabled={seasonalBusy || state.plants.length === 0}
                onClick={handleRunSeasonal}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--hf-brand)' }}
              >
                <CalendarCog className="h-4 w-4" />
                <span>
                  {seasonalBusy ? 'Generating seasonal plan...' : 'Generate Seasonal Care Plan'}
                </span>
              </button>

              {seasonalBusy && seasonalRaw && (
                <pre className="hf-surface-muted max-h-40 overflow-auto rounded-xl border p-3 text-[11px] whitespace-pre-wrap">
                  {seasonalRaw}
                </pre>
              )}

              {seasonalPlan && (
                <div data-testid="seasonal-result" className="space-y-3">
                  <div className="hf-surface-muted rounded-xl border p-3 text-xs leading-relaxed">
                    {seasonalPlan.seasonSummary}
                  </div>
                  {seasonalPlan.adjustments.map((adj) => (
                    <div
                      key={adj.id}
                      className="hf-surface space-y-2 rounded-2xl border p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-sm">{adj.plantName}</strong>
                        <span style={{ color: 'var(--hf-brand)' }} className="font-semibold">
                          {adj.recommendedWateringDays
                            ? `Water every ${adj.recommendedWateringDays}d`
                            : 'Keep interval'}
                          {adj.recommendedFertilizingDays !== null
                            ? adj.recommendedFertilizingDays === 0
                              ? ' · Pause feed'
                              : ` · Feed ${adj.recommendedFertilizingDays}d`
                            : ''}
                        </span>
                      </div>
                      <p style={{ color: 'var(--hf-muted)' }}>{adj.rationale}</p>
                      <p>
                        <strong>Light / Humidity:</strong> {adj.lightAdvice}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {adj.plantId && (
                          <button
                            type="button"
                            disabled={appliedSeasonIds[adj.id]}
                            onClick={() => {
                              onApplySeasonalAdjustment(adj);
                              setAppliedSeasonIds((prev) => ({ ...prev, [adj.id]: true }));
                            }}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold text-white disabled:opacity-55"
                            style={{ backgroundColor: 'var(--hf-brand)' }}
                          >
                            <Check className="h-3 w-3" />
                            {appliedSeasonIds[adj.id] ? 'Schedule Updated' : 'Apply Interval'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={taskedSeasonIds[adj.id]}
                          onClick={() => {
                            onAddSeasonalTask(adj);
                            setTaskedSeasonIds((prev) => ({ ...prev, [adj.id]: true }));
                          }}
                          className="hf-surface-muted inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold disabled:opacity-55"
                        >
                          <Plus className="h-3 w-3" />
                          {taskedSeasonIds[adj.id] ? 'Task Added' : `Add Task: ${adj.actionTaskTitle.slice(0, 28)}`}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: NATURAL-LANGUAGE PLANT PARSER */}
          {tab === 'parser' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium" htmlFor="hf-parser-input">
                    Describe a New Plant in Natural Language
                  </label>
                  <button
                    type="button"
                    onClick={() => setDescription(SAMPLE_DESCRIPTION)}
                    className="text-[11px] font-medium hover:underline"
                    style={{ color: 'var(--hf-brand)' }}
                  >
                    Load Example
                  </button>
                </div>
                <textarea
                  id="hf-parser-input"
                  rows={4}
                  data-testid="parser-description-input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g., Bought a String of Pearls in terracotta for the sunny balcony shelf, water every 12 days, toxic to cats..."
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--hf-canvas)',
                    borderColor: 'var(--hf-border)',
                  }}
                />
              </div>

              <button
                type="button"
                data-testid="parser-run-btn"
                disabled={parserBusy || !description.trim()}
                onClick={handleRunParser}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: 'var(--hf-brand)' }}
              >
                <Sparkles className="h-4 w-4" />
                <span>{parserBusy ? 'Parsing plant card...' : 'Parse into Plant Card'}</span>
              </button>

              {parserBusy && parserRaw && (
                <pre className="hf-surface-muted max-h-40 overflow-auto rounded-xl border p-3 text-[11px] whitespace-pre-wrap">
                  {parserRaw}
                </pre>
              )}

              {draft && (
                <div
                  data-testid="parser-draft-card"
                  className="hf-surface space-y-3 rounded-2xl border p-4 text-xs shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold">{draft.name}</h3>
                      {draft.scientificName && (
                        <p className="italic" style={{ color: 'var(--hf-muted)' }}>
                          {draft.scientificName}
                        </p>
                      )}
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        draft.toxicToPets ? 'hf-badge-today' : 'hf-badge-soon'
                      }`}
                    >
                      {draft.toxicToPets ? 'Toxic to pets' : 'Pet-safe'}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2">
                    <div className="hf-surface-muted rounded-lg border p-2">
                      <dt style={{ color: 'var(--hf-muted)' }}>Room</dt>
                      <dd className="font-semibold">
                        {state.locations.find((l) => l.id === draft.locationId)?.name ?? 'Living Room'}
                      </dd>
                    </div>
                    <div className="hf-surface-muted rounded-lg border p-2">
                      <dt style={{ color: 'var(--hf-muted)' }}>Schedule</dt>
                      <dd className="font-semibold">
                        Water {draft.wateringIntervalDays}d · Feed {draft.fertilizingIntervalDays}d
                      </dd>
                    </div>
                    <div className="hf-surface-muted rounded-lg border p-2">
                      <dt style={{ color: 'var(--hf-muted)' }}>Light</dt>
                      <dd className="font-semibold">{LIGHT_LEVEL_LABELS[draft.lightLevel]}</dd>
                    </div>
                    <div className="hf-surface-muted rounded-lg border p-2">
                      <dt style={{ color: 'var(--hf-muted)' }}>Humidity</dt>
                      <dd className="font-semibold">{HUMIDITY_LEVEL_LABELS[draft.humidity]}</dd>
                    </div>
                  </dl>

                  <p>
                    <strong>Soil:</strong> {draft.soilMix}
                  </p>
                  {draft.notes && (
                    <p style={{ color: 'var(--hf-muted)' }}>{draft.notes}</p>
                  )}

                  <button
                    type="button"
                    data-testid="parser-add-collection-btn"
                    disabled={draftAdded}
                    onClick={() => {
                      onAddParsedPlant(draft);
                      setDraftAdded(true);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    style={{ backgroundColor: 'var(--hf-brand)' }}
                  >
                    {draftAdded ? (
                      <>
                        <Check className="h-4 w-4" /> Added to Collection
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" /> Add to Collection
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
