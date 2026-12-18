import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
  NimiLocalAppTextTurnInput,
} from '@nimiplatform/sdk/app';
import {
  createId,
  getTodayIso,
  inferIllustrationFromSpecies,
} from '../hortus/careMath';
import {
  HEALTH_STATE_LABELS,
  HUMIDITY_LEVEL_LABELS,
  LIGHT_LEVEL_LABELS,
  type BotanicalIllustrationId,
  type HealthState,
  type HumidityLevel,
  type LightLevel,
  type Plant,
  type PlantLifespan,
  type PlantLocation,
  type PlantScheduleRow,
} from '../hortus/types';
import {
  guardNimiRuntime,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  type NimiRequireRuntimeBlockedResult,
} from './runtime';

export const BOTANIST_SLOT_ID = 'botanist';

export type CareSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export interface PlantDiagnosis {
  readonly headline: string;
  readonly urgency: 'low' | 'moderate' | 'high';
  readonly probableCauses: readonly string[];
  readonly immediateActions: readonly string[];
  readonly preventiveTips: readonly string[];
  readonly suggestedHealthState: HealthState;
  readonly suggestedWateringIntervalDays: number | null;
  readonly summaryNote: string;
}

export interface SeasonalAdjustment {
  readonly id: string;
  readonly plantId: string | null;
  readonly plantName: string;
  readonly recommendedWateringDays: number | null;
  readonly recommendedFertilizingDays: number | null;
  readonly lightAdvice: string;
  readonly actionTaskTitle: string;
  readonly rationale: string;
}

export interface SeasonalCarePlan {
  readonly seasonSummary: string;
  readonly adjustments: readonly SeasonalAdjustment[];
}

export interface ParsedPlantDraft {
  readonly name: string;
  readonly scientificName: string;
  readonly illustration: BotanicalIllustrationId;
  readonly locationId: string;
  readonly lightLevel: LightLevel;
  readonly humidity: HumidityLevel;
  readonly soilMix: string;
  readonly wateringIntervalDays: number;
  readonly fertilizingIntervalDays: number;
  readonly toxicToPets: boolean;
  readonly toxicityNote: string;
  readonly lifespan: PlantLifespan;
  readonly tags: readonly string[];
  readonly notes: string;
}

export type DiagnosisOutcome =
  | { readonly status: 'completed'; readonly diagnosis: PlantDiagnosis; readonly rawText: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

export type SeasonalPlanOutcome =
  | { readonly status: 'completed'; readonly plan: SeasonalCarePlan; readonly rawText: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

export type PlantParseOutcome =
  | { readonly status: 'completed'; readonly draft: ParsedPlantDraft; readonly rawText: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

type RawStreamOutcome =
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'cancelled'; readonly partialText: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly partialText: string };

const VALID_HEALTH_STATES = new Set<HealthState>(
  Object.keys(HEALTH_STATE_LABELS) as HealthState[],
);
const VALID_LIGHT_LEVELS = new Set<LightLevel>(
  Object.keys(LIGHT_LEVEL_LABELS) as LightLevel[],
);
const VALID_HUMIDITY_LEVELS = new Set<HumidityLevel>(
  Object.keys(HUMIDITY_LEVEL_LABELS) as HumidityLevel[],
);
const VALID_ILLUSTRATIONS = new Set<BotanicalIllustrationId>([
  'monstera',
  'calathea',
  'fiddle-leaf',
  'pothos',
  'rosemary',
  'peace-lily',
  'fern',
  'succulent',
  'orchid',
  'herb',
  'generic',
]);

async function runBotanistTextStream(input: {
  readonly feature: string;
  readonly messages: NimiLocalAppTextMessage[];
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<RawStreamOutcome> {
  const guard = await guardNimiRuntime({
    feature: input.feature,
    action: 'ai',
    slotId: BOTANIST_SLOT_ID,
  });
  if (!guard.ok) {
    return { status: 'connection-required', blocked: guard };
  }

  const scope = guard.scope;
  if (scope.signal.aborted || input.signal?.aborted) {
    return { status: 'cancelled', partialText: '' };
  }

  let cancelled = false;
  let streamCancel: (() => Promise<void>) | null = null;
  const triggerCancel = () => {
    if (cancelled) return;
    cancelled = true;
    void streamCancel?.().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(triggerCancel);
  const onCallerAbort = () => triggerCancel();
  const onScopeAbort = () => triggerCancel();
  input.signal?.addEventListener('abort', onCallerAbort, { once: true });
  scope.signal.addEventListener('abort', onScopeAbort, { once: true });

  let accumulated = '';
  let sawTerminal = false;

  try {
    const turnInput: NimiLocalAppTextTurnInput = {
      selection: { slotId: BOTANIST_SLOT_ID },
      messages: input.messages,
      ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
      ...(input.maxTokens !== undefined ? { maxTokens: input.maxTokens } : {}),
    };

    const stream = await scope.client.ai.text.streamTurn(turnInput);
    streamCancel = () => stream.cancel();

    if (cancelled || scope.signal.aborted || input.signal?.aborted) {
      await stream.cancel().catch(() => undefined);
      return { status: 'cancelled', partialText: accumulated };
    }

    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (cancelled || scope.signal.aborted || input.signal?.aborted) {
        await stream.cancel().catch(() => undefined);
        return { status: 'cancelled', partialText: accumulated };
      }
      if (event.type === 'delta') {
        accumulated += event.text;
        input.onDelta?.(event.text, accumulated);
      } else if (event.type === 'completed') {
        sawTerminal = true;
        return { status: 'completed', text: accumulated };
      } else if (event.type === 'failed') {
        sawTerminal = true;
        const message = event.actionHint
          ? `${event.reasonCode}: ${event.actionHint}`
          : `AI Botanist failed (${event.reasonCode})`;
        return { status: 'failed', message, partialText: accumulated };
      }
    }

    if (!sawTerminal) {
      if (cancelled) {
        return { status: 'cancelled', partialText: accumulated };
      }
      if (accumulated.trim().length > 0) {
        return { status: 'completed', text: accumulated };
      }
      return {
        status: 'failed',
        message: 'Stream ended before returning botanical guidance.',
        partialText: accumulated,
      };
    }

    return { status: 'completed', text: accumulated };
  } catch (error) {
    if (cancelled || scope.signal.aborted || input.signal?.aborted) {
      return { status: 'cancelled', partialText: accumulated };
    }
    if (isNimiConnectionRequiredResult(error)) {
      return { status: 'connection-required', blocked: error };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
      partialText: accumulated,
    };
  } finally {
    unregister();
    input.signal?.removeEventListener('abort', onCallerAbort);
    scope.signal.removeEventListener('abort', onScopeAbort);
  }
}

export function extractJsonValue(rawText: string): unknown {
  const fencedMatches = [...rawText.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (const match of fencedMatches) {
    const body = match[1]?.trim();
    if (!body) continue;
    try {
      return JSON.parse(body);
    } catch {
      // Try next code block.
    }
  }

  const trimmed = rawText.trim();
  const objStart = trimmed.indexOf('{');
  const arrStart = trimmed.indexOf('[');
  const candidates: string[] = [];
  if (objStart >= 0 && trimmed.lastIndexOf('}') > objStart) {
    candidates.push(trimmed.slice(objStart, trimmed.lastIndexOf('}') + 1));
  }
  if (arrStart >= 0 && trimmed.lastIndexOf(']') > arrStart) {
    candidates.push(trimmed.slice(arrStart, trimmed.lastIndexOf(']') + 1));
  }
  candidates.sort((a, b) => b.length - a.length);

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try next candidate.
    }
  }
  return null;
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());
}

function normalizeHealthState(raw: unknown, fallback: HealthState): HealthState {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_') as HealthState;
  if (VALID_HEALTH_STATES.has(cleaned)) return cleaned;
  if (/overwater/.test(cleaned)) return 'overwatered';
  if (/rot/.test(cleaned)) return 'root_rot';
  if (/pest|mite|thrip|gnat|mealy|scale|aphid/.test(cleaned)) return 'pest_infestation';
  if (/wither|droop|crispy|dry|underwater/.test(cleaned)) return 'withering';
  if (/burn|scorch/.test(cleaned)) return 'sunburn';
  if (/frost|cold/.test(cleaned)) return 'frostbite';
  if (/nutri|defic|chloros|yellow/.test(cleaned)) return 'nutritional_deficiency';
  if (/infect|fung|mold|blight/.test(cleaned)) return 'infected';
  if (/shock|repot/.test(cleaned)) return 'transplant_shock';
  if (/good|healthy|ok|fine/.test(cleaned)) return 'in_good_standing';
  return fallback;
}

function normalizeLightLevel(raw: unknown): LightLevel {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '-') as LightLevel;
    if (VALID_LIGHT_LEVELS.has(cleaned)) return cleaned;
    if (/direct|full-sun|sunny|south/.test(cleaned)) return 'sunny';
    if (/bright|indirect/.test(cleaned)) return 'bright-indirect';
    if (/filter|diffus|medium/.test(cleaned)) return 'filtered';
    if (/half|partial|low-medium/.test(cleaned)) return 'half-shade';
    if (/shade|low|dark/.test(cleaned)) return 'full-shade';
  }
  return 'bright-indirect';
}

function normalizeHumidityLevel(raw: unknown): HumidityLevel {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase();
    if (VALID_HUMIDITY_LEVELS.has(cleaned as HumidityLevel)) {
      return cleaned as HumidityLevel;
    }
    if (/high|humid|tropical|60|70|80/.test(cleaned)) return 'high';
    if (/low|dry|arid|desert|30|35/.test(cleaned)) return 'low';
  }
  return 'medium';
}

function normalizeKey(text: string): string {
  return text.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function matchLocationId(
  hint: string | undefined,
  locations: readonly PlantLocation[],
): string {
  if (hint && hint.trim()) {
    const direct = locations.find((loc) => loc.id === hint.trim());
    if (direct) return direct.id;
    const needle = normalizeKey(hint);
    const exact = locations.find((loc) => normalizeKey(loc.name) === needle);
    if (exact) return exact.id;
    const partial = locations.find((loc) => {
      const key = normalizeKey(loc.name);
      return key.includes(needle) || needle.includes(key);
    });
    if (partial) return partial.id;
  }
  return locations[0]?.id ?? 'loc-living-room';
}

// ---------------------------------------------------------------------------
// 1. AI Plant Doctor (Symptom Diagnosis)
// ---------------------------------------------------------------------------

export function buildDiagnosisMessages(input: {
  readonly plant: Plant;
  readonly location: PlantLocation | null;
  readonly symptoms: string;
  readonly todayIso?: string;
}): NimiLocalAppTextMessage[] {
  const todayIso = input.todayIso ?? getTodayIso();
  const recentLogs = input.plant.careLogs
    .slice(0, 6)
    .map((log) => `- ${log.date} [${log.type}]: ${log.note}`)
    .join('\n');

  const systemPrompt = [
    'You are HortusFox AI Botanist & Plant Doctor, a practical horticultural specialist.',
    'Diagnose leaf, root, soil, or pest symptoms using the exact plant species, room light/humidity, soil mix, and recent watering/care history provided.',
    'Respond ONLY with a single JSON object matching this schema (no prose outside JSON):',
    '{',
    '  "headline": "Concise diagnosis headline (<= 70 chars)",',
    '  "urgency": "low" | "moderate" | "high",',
    '  "probableCauses": ["Cause 1 grounded in species/log", "Cause 2"],',
    '  "immediateActions": ["Concrete step 1", "Concrete step 2", "Concrete step 3"],',
    '  "preventiveTips": ["Long-term tip 1", "Long-term tip 2"],',
    '  "suggestedHealthState": "in_good_standing | overwatered | withering | pest_infestation | nutritional_deficiency | sunburn | root_rot | infected | transplant_shock | frostbite",',
    '  "suggestedWateringIntervalDays": 7,',
    '  "summaryNote": "1-sentence care log summary starting with probable cause and top action."',
    '}',
  ].join('\n');

  const userPrompt = [
    `Date: ${todayIso}`,
    `Plant: ${input.plant.name} (${input.plant.scientificName || 'species unspecified'})`,
    `Room / Location: ${input.location ? `${input.location.name} (${LIGHT_LEVEL_LABELS[input.location.lightExposure]}, ${HUMIDITY_LEVEL_LABELS[input.location.ambientHumidity]}, ${input.location.temperatureC})` : 'Unknown'}`,
    `Plant Preferences: Light=${LIGHT_LEVEL_LABELS[input.plant.lightLevel]}, Humidity=${HUMIDITY_LEVEL_LABELS[input.plant.humidity]}, Soil=${input.plant.soilMix}`,
    `Schedule: Water every ${input.plant.wateringIntervalDays}d (last watered ${input.plant.lastWateredDate}); Fertilize every ${input.plant.fertilizingIntervalDays}d (last ${input.plant.lastFertilizedDate ?? 'never'})`,
    `Current Health State: ${HEALTH_STATE_LABELS[input.plant.healthState]}`,
    `Pet Safety: ${input.plant.toxicToPets ? `Toxic to pets (${input.plant.toxicityNote})` : 'Pet-safe'}`,
    recentLogs ? `Recent Care Log:\n${recentLogs}` : 'Recent Care Log: none recorded yet.',
    `Observed Symptoms:\n${input.symptoms.trim()}`,
  ].join('\n');

  return [
    { role: 'system', text: systemPrompt },
    { role: 'user', text: userPrompt },
  ];
}

export function parseDiagnosisOutput(
  rawText: string,
  fallbackHealthState: HealthState = 'withering',
): PlantDiagnosis {
  const parsed = extractJsonValue(rawText);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const rec = parsed as Record<string, unknown>;
    const headline =
      typeof rec.headline === 'string' && rec.headline.trim()
        ? rec.headline.trim()
        : 'Botanical Care Assessment';
    const rawUrgency = typeof rec.urgency === 'string' ? rec.urgency.toLowerCase() : 'moderate';
    const urgency: PlantDiagnosis['urgency'] =
      rawUrgency === 'low' || rawUrgency === 'high' ? rawUrgency : 'moderate';
    const probableCauses = normalizeStringList(rec.probableCauses);
    const immediateActions = normalizeStringList(rec.immediateActions);
    const preventiveTips = normalizeStringList(rec.preventiveTips);
    const suggestedHealthState = normalizeHealthState(
      rec.suggestedHealthState,
      fallbackHealthState,
    );
    const rawInterval =
      typeof rec.suggestedWateringIntervalDays === 'number'
        ? rec.suggestedWateringIntervalDays
        : Number.parseInt(String(rec.suggestedWateringIntervalDays ?? ''), 10);
    const suggestedWateringIntervalDays =
      Number.isFinite(rawInterval) && rawInterval >= 1 && rawInterval <= 60
        ? Math.round(rawInterval)
        : null;
    const summaryNote =
      typeof rec.summaryNote === 'string' && rec.summaryNote.trim()
        ? rec.summaryNote.trim()
        : `${headline}: ${immediateActions[0] ?? 'Monitor moisture and light carefully.'}`;

    return {
      headline,
      urgency,
      probableCauses: probableCauses.length > 0 ? probableCauses : [headline],
      immediateActions:
        immediateActions.length > 0
          ? immediateActions
          : ['Inspect root moisture and leaf undersides before watering again.'],
      preventiveTips,
      suggestedHealthState,
      suggestedWateringIntervalDays,
      summaryNote,
    };
  }

  // Fallback for plain text / markdown responses.
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*|\*\*/g, '').trim())
    .filter(Boolean);
  const headline = lines[0]?.slice(0, 80) || 'Botanical Symptom Assessment';
  const bullets = lines
    .slice(1)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean);

  return {
    headline,
    urgency: 'moderate',
    probableCauses: bullets.slice(0, 2).length > 0 ? bullets.slice(0, 2) : [headline],
    immediateActions:
      bullets.slice(2, 5).length > 0
        ? bullets.slice(2, 5)
        : bullets.slice(0, 3).length > 0
          ? bullets.slice(0, 3)
          : ['Check top soil moisture, drainage, and leaf undersides.'],
    preventiveTips: bullets.slice(5, 7),
    suggestedHealthState: normalizeHealthState(rawText, fallbackHealthState),
    suggestedWateringIntervalDays: null,
    summaryNote: headline,
  };
}

export async function streamPlantDiagnosis(input: {
  readonly plant: Plant;
  readonly location: PlantLocation | null;
  readonly symptoms: string;
  readonly todayIso?: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<DiagnosisOutcome> {
  const messages = buildDiagnosisMessages(input);
  const result = await runBotanistTextStream({
    feature: 'AI Plant Doctor Diagnosis',
    messages,
    temperature: 0.35,
    maxTokens: 1200,
    signal: input.signal,
    onDelta: input.onDelta,
  });

  if (result.status !== 'completed') return result;

  return {
    status: 'completed',
    diagnosis: parseDiagnosisOutput(result.text, input.plant.healthState),
    rawText: result.text,
  };
}

// ---------------------------------------------------------------------------
// 2. Seasonal Care Adjustments
// ---------------------------------------------------------------------------

export function buildSeasonalCareMessages(input: {
  readonly schedules: readonly PlantScheduleRow[];
  readonly season: CareSeason;
  readonly hemisphere: 'northern' | 'southern';
  readonly environmentNote: string;
}): NimiLocalAppTextMessage[] {
  const plantLines = input.schedules
    .slice(0, 12)
    .map(
      (row) =>
        `- ${row.plant.name} (${row.plant.scientificName || 'houseplant'}): room=${row.locationName}, light=${row.plant.lightLevel}, humidity=${row.plant.humidity}, waterEvery=${row.plant.wateringIntervalDays}d, fertilizeEvery=${row.plant.fertilizingIntervalDays}d, health=${row.plant.healthState}`,
    )
    .join('\n');

  const systemPrompt = [
    'You are HortusFox Seasonal Care Planner.',
    'Recommend realistic seasonal adjustments to watering intervals, fertilizing cadence, and window placement for the provided plants.',
    'Respond ONLY with a single JSON object matching this schema:',
    '{',
    '  "seasonSummary": "1-2 sentence overview of seasonal shifts for this collection.",',
    '  "adjustments": [',
    '    {',
    '      "plantName": "Exact plant name",',
    '      "recommendedWateringDays": 10,',
    '      "recommendedFertilizingDays": 45,',
    '      "lightAdvice": "Concise light/humidity tip",',
    '      "actionTaskTitle": "Short actionable care task",',
    '      "rationale": "Why this seasonal tweak helps"',
    '    }',
    '  ]',
    '}',
  ].join('\n');

  const userPrompt = [
    `Season: ${input.season} (${input.hemisphere} hemisphere)`,
    input.environmentNote.trim()
      ? `Home climate note: ${input.environmentNote.trim()}`
      : 'Home climate note: Standard heated/cooled indoor home.',
    `Plants in collection:\n${plantLines || '- No plants listed'}`,
  ].join('\n\n');

  return [
    { role: 'system', text: systemPrompt },
    { role: 'user', text: userPrompt },
  ];
}

export function parseSeasonalCareOutput(
  rawText: string,
  plants: readonly Plant[],
): SeasonalCarePlan {
  const parsed = extractJsonValue(rawText);
  const rec =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;

  const seasonSummary =
    typeof rec?.seasonSummary === 'string' && rec.seasonSummary.trim()
      ? rec.seasonSummary.trim()
      : 'Seasonal schedule tailored to changing daylight and indoor humidity.';

  const rawAdjustments = Array.isArray(parsed)
    ? parsed
    : Array.isArray(rec?.adjustments)
      ? (rec.adjustments as unknown[])
      : [];

  const adjustments: SeasonalAdjustment[] = [];
  for (const item of rawAdjustments) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawName = typeof obj.plantName === 'string' ? obj.plantName.trim() : '';
    if (!rawName) continue;
    const needle = normalizeKey(rawName);
    const matched =
      plants.find((p) => normalizeKey(p.name) === needle)
      ?? plants.find((p) => {
        const key = normalizeKey(p.name);
        return key.includes(needle) || needle.includes(key);
      })
      ?? null;

    const waterRaw =
      typeof obj.recommendedWateringDays === 'number'
        ? obj.recommendedWateringDays
        : Number.parseInt(String(obj.recommendedWateringDays ?? ''), 10);
    const recommendedWateringDays =
      Number.isFinite(waterRaw) && waterRaw >= 1 && waterRaw <= 90
        ? Math.round(waterRaw)
        : null;

    const fertRaw =
      typeof obj.recommendedFertilizingDays === 'number'
        ? obj.recommendedFertilizingDays
        : Number.parseInt(String(obj.recommendedFertilizingDays ?? ''), 10);
    const recommendedFertilizingDays =
      Number.isFinite(fertRaw) && fertRaw >= 0 && fertRaw <= 365
        ? Math.round(fertRaw)
        : null;

    adjustments.push({
      id: createId('season'),
      plantId: matched?.id ?? null,
      plantName: matched?.name ?? rawName,
      recommendedWateringDays,
      recommendedFertilizingDays,
      lightAdvice:
        typeof obj.lightAdvice === 'string' && obj.lightAdvice.trim()
          ? obj.lightAdvice.trim()
          : 'Keep foliage clean and monitor top soil dryness.',
      actionTaskTitle:
        typeof obj.actionTaskTitle === 'string' && obj.actionTaskTitle.trim()
          ? obj.actionTaskTitle.trim()
          : `Seasonal check for ${matched?.name ?? rawName}`,
      rationale:
        typeof obj.rationale === 'string' && obj.rationale.trim()
          ? obj.rationale.trim()
          : 'Adjusted for seasonal daylight and evaporation shifts.',
    });
  }

  return {
    seasonSummary,
    adjustments,
  };
}

export async function streamSeasonalCarePlan(input: {
  readonly schedules: readonly PlantScheduleRow[];
  readonly plants: readonly Plant[];
  readonly season: CareSeason;
  readonly hemisphere: 'northern' | 'southern';
  readonly environmentNote: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<SeasonalPlanOutcome> {
  const messages = buildSeasonalCareMessages(input);
  const result = await runBotanistTextStream({
    feature: 'AI Seasonal Care Planner',
    messages,
    temperature: 0.4,
    maxTokens: 1300,
    signal: input.signal,
    onDelta: input.onDelta,
  });

  if (result.status !== 'completed') return result;

  return {
    status: 'completed',
    plan: parseSeasonalCareOutput(result.text, input.plants),
    rawText: result.text,
  };
}

// ---------------------------------------------------------------------------
// 3. Natural-Language Plant Description -> Structured Plant Card Parser
// ---------------------------------------------------------------------------

export function buildPlantParserMessages(input: {
  readonly description: string;
  readonly locations: readonly PlantLocation[];
}): NimiLocalAppTextMessage[] {
  const locationNames = input.locations.map((loc) => loc.name).join(', ');

  const systemPrompt = [
    'You are HortusFox Botanical Plant Card Parser.',
    'Convert a user’s natural-language plant description into a structured HortusFox Plant Card.',
    `Choose locationName from the user's rooms when mentioned: ${locationNames}.`,
    'Infer accurate botanical (scientific) name, pet toxicity, light, humidity, soil mix, and realistic watering/fertilizing intervals in days.',
    'Respond ONLY with a single JSON object matching this exact schema:',
    '{',
    '  "name": "Common plant name",',
    '  "scientificName": "Latin binomial name",',
    '  "illustration": "monstera | calathea | fiddle-leaf | pothos | rosemary | peace-lily | fern | succulent | orchid | herb | generic",',
    '  "locationName": "Living Room",',
    '  "lightLevel": "sunny | bright-indirect | filtered | half-shade | full-shade",',
    '  "humidity": "low | medium | high",',
    '  "soilMix": "Recommended potting mix",',
    '  "wateringIntervalDays": 7,',
    '  "fertilizingIntervalDays": 30,',
    '  "toxicToPets": true,',
    '  "toxicityNote": "Brief pet safety note",',
    '  "lifespan": "perennial | annual | biennial",',
    '  "tags": ["tag1", "tag2"],',
    '  "notes": "Helpful concise care notes"',
    '}',
  ].join('\n');

  return [
    { role: 'system', text: systemPrompt },
    { role: 'user', text: `Plant description:\n${input.description.trim()}` },
  ];
}

export function parsePlantCardOutput(
  rawText: string,
  locations: readonly PlantLocation[],
  originalDescription: string = '',
): ParsedPlantDraft {
  const parsed = extractJsonValue(rawText);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const rec = parsed as Record<string, unknown>;
    const name =
      typeof rec.name === 'string' && rec.name.trim()
        ? rec.name.trim()
        : inferFallbackPlantName(originalDescription);
    const scientificName =
      typeof rec.scientificName === 'string' ? rec.scientificName.trim() : '';
    const rawIllustration =
      typeof rec.illustration === 'string'
        ? (rec.illustration.trim().toLowerCase() as BotanicalIllustrationId)
        : 'generic';
    const illustration = VALID_ILLUSTRATIONS.has(rawIllustration)
      ? rawIllustration
      : inferIllustrationFromSpecies(name, scientificName);
    const locationHint =
      typeof rec.locationName === 'string'
        ? rec.locationName
        : typeof rec.locationId === 'string'
          ? rec.locationId
          : undefined;
    const locationId = matchLocationId(locationHint, locations);
    const lightLevel = normalizeLightLevel(rec.lightLevel);
    const humidity = normalizeHumidityLevel(rec.humidity);
    const soilMix =
      typeof rec.soilMix === 'string' && rec.soilMix.trim()
        ? rec.soilMix.trim()
        : 'Well-draining indoor potting mix with perlite';

    const waterRaw =
      typeof rec.wateringIntervalDays === 'number'
        ? rec.wateringIntervalDays
        : Number.parseInt(String(rec.wateringIntervalDays ?? '7'), 10);
    const wateringIntervalDays =
      Number.isFinite(waterRaw) && waterRaw >= 1 && waterRaw <= 90
        ? Math.round(waterRaw)
        : 7;

    const fertRaw =
      typeof rec.fertilizingIntervalDays === 'number'
        ? rec.fertilizingIntervalDays
        : Number.parseInt(String(rec.fertilizingIntervalDays ?? '30'), 10);
    const fertilizingIntervalDays =
      Number.isFinite(fertRaw) && fertRaw >= 0 && fertRaw <= 365
        ? Math.round(fertRaw)
        : 30;

    const toxicToPets = Boolean(rec.toxicToPets);
    const toxicityNote =
      typeof rec.toxicityNote === 'string' && rec.toxicityNote.trim()
        ? rec.toxicityNote.trim()
        : toxicToPets
          ? 'Keep out of reach of cats and dogs.'
          : 'Generally non-toxic to cats and dogs.';
    const rawLifespan = typeof rec.lifespan === 'string' ? rec.lifespan.toLowerCase() : 'perennial';
    const lifespan: PlantLifespan =
      rawLifespan === 'annual' || rawLifespan === 'biennial' ? rawLifespan : 'perennial';
    const tags = normalizeStringList(rec.tags).slice(0, 6);
    const notes =
      typeof rec.notes === 'string' && rec.notes.trim()
        ? rec.notes.trim()
        : originalDescription.trim();

    return {
      name,
      scientificName,
      illustration,
      locationId,
      lightLevel,
      humidity,
      soilMix,
      wateringIntervalDays,
      fertilizingIntervalDays,
      toxicToPets,
      toxicityNote,
      lifespan,
      tags,
      notes,
    };
  }

  // Deterministic heuristic fallback when output is plain text
  const source = `${rawText}\n${originalDescription}`;
  const name = inferFallbackPlantName(originalDescription || rawText);
  const waterMatch = source.match(/every\s+(\d{1,2})\s*days?/i);
  const wateringIntervalDays = waterMatch
    ? Math.max(1, Math.min(90, Number.parseInt(waterMatch[1]!, 10)))
    : 7;
  const toxicToPets =
    /\btoxic\b/i.test(source) && !/\bnon[-\s]?toxic\b|\bpet[-\s]?safe\b/i.test(source);
  const matchedLoc = locations.find((loc) =>
    source.toLowerCase().includes(loc.name.toLowerCase()),
  );

  return {
    name,
    scientificName: '',
    illustration: inferIllustrationFromSpecies(name),
    locationId: matchedLoc?.id ?? locations[0]?.id ?? 'loc-living-room',
    lightLevel: normalizeLightLevel(source),
    humidity: normalizeHumidityLevel(source),
    soilMix: 'Well-draining indoor potting mix with perlite',
    wateringIntervalDays,
    fertilizingIntervalDays: 30,
    toxicToPets,
    toxicityNote: toxicToPets
      ? 'Keep out of reach of cats and dogs.'
      : 'Generally non-toxic to cats and dogs.',
    lifespan: 'perennial',
    tags: [],
    notes: originalDescription.trim() || rawText.trim(),
  };
}

function inferFallbackPlantName(description: string): string {
  const cleaned = description.trim();
  if (!cleaned) return 'New Houseplant';
  const match = cleaned.match(
    /(?:bought|got|new|a|an)\s+(?:variegated\s+|baby\s+|potted\s+)?([A-Z][a-z]+(?:\s+[A-Za-z]+){0,2})/,
  );
  if (match?.[1]) return match[1].trim();
  return cleaned.split(/[,.!;\n]/)[0]!.trim().slice(0, 48) || 'New Houseplant';
}

export async function streamParsePlantDescription(input: {
  readonly description: string;
  readonly locations: readonly PlantLocation[];
  readonly signal?: AbortSignal;
  readonly onDelta?: (delta: string, accumulated: string) => void;
}): Promise<PlantParseOutcome> {
  const messages = buildPlantParserMessages(input);
  const result = await runBotanistTextStream({
    feature: 'AI Plant Description Parser',
    messages,
    temperature: 0.25,
    maxTokens: 900,
    signal: input.signal,
    onDelta: input.onDelta,
  });

  if (result.status !== 'completed') return result;

  return {
    status: 'completed',
    draft: parsePlantCardOutput(result.text, input.locations, input.description),
    rawText: result.text,
  };
}
