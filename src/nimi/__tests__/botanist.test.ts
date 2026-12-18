import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStarterHortusState } from '../../hortus/starterData';
import {
  BOTANIST_SLOT_ID,
  buildDiagnosisMessages,
  parseDiagnosisOutput,
  parsePlantCardOutput,
  parseSeasonalCareOutput,
  streamParsePlantDescription,
  streamPlantDiagnosis,
} from '../botanist';
import {
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  setRequireRuntimeOverride,
  type NimiRequireRuntimeResult,
} from '../runtime';

const TODAY = '2026-05-15';

function makeMockTextStream(chunks: string[]) {
  let cancelled = false;
  return {
    get wasCancelled() {
      return cancelled;
    },
    cancel: vi.fn(async () => {
      cancelled = true;
    }),
    async *[Symbol.asyncIterator]() {
      for (const text of chunks) {
        if (cancelled) return;
        yield { type: 'delta' as const, text };
      }
      if (!cancelled) {
        yield { type: 'completed' as const };
      }
    },
  };
}

describe('HortusFox AI Botanist & Plant Doctor', () => {
  afterEach(() => {
    setRequireRuntimeOverride(null);
  });

  it('grounds Plant Doctor prompts with species, room microclimate, soil, and recent watering logs', () => {
    const state = createStarterHortusState(TODAY);
    const calathea = state.plants.find((p) => p.id === 'plant-calathea')!;
    const study = state.locations.find((l) => l.id === calathea.locationId)!;

    const messages = buildDiagnosisMessages({
      plant: calathea,
      location: study,
      symptoms: 'Crispy brown edges on outer leaves',
      todayIso: TODAY,
    });

    expect(messages).toHaveLength(2);
    expect(messages[1]?.text).toContain('Calathea Orbifolia (Goeppertia orbifolia)');
    expect(messages[1]?.text).toContain('Study');
    expect(messages[1]?.text).toContain('distilled water');
    expect(messages[1]?.text).toContain('Crispy brown edges on outer leaves');
  });

  it('parses structured JSON Plant Doctor output and plain-text fallbacks', () => {
    const jsonRaw = `\`\`\`json
    {
      "headline": "Low Humidity & Tap Fluoride Leaf Margin Burn",
      "urgency": "moderate",
      "probableCauses": ["Indoor humidity dropped below 50%", "Mineral buildup on leaf tips"],
      "immediateActions": ["Flush soil with distilled water", "Place closer to Study humidifier"],
      "preventiveTips": ["Keep RH above 60%"],
      "suggestedHealthState": "withering",
      "suggestedWateringIntervalDays": 4,
      "summaryNote": "Low humidity leaf scorch; flush with distilled water and raise RH."
    }
    \`\`\``;

    const parsed = parseDiagnosisOutput(jsonRaw, 'in_good_standing');
    expect(parsed.headline).toContain('Low Humidity');
    expect(parsed.urgency).toBe('moderate');
    expect(parsed.suggestedHealthState).toBe('withering');
    expect(parsed.suggestedWateringIntervalDays).toBe(4);
    expect(parsed.immediateActions).toHaveLength(2);

    const fallback = parseDiagnosisOutput(
      'Possible Root Rot\n- Soil stayed soggy too long\n- Trim mushy brown roots\n- Repot into airy bark mix',
      'in_good_standing',
    );
    expect(fallback.headline).toBe('Possible Root Rot');
    expect(fallback.suggestedHealthState).toBe('root_rot');
    expect(fallback.immediateActions.length).toBeGreaterThan(0);
  });

  it('parses natural-language plant descriptions into structured Plant Cards', () => {
    const state = createStarterHortusState(TODAY);
    const rawJson = JSON.stringify({
      name: 'String of Pearls',
      scientificName: 'Curio rowleyanus',
      illustration: 'succulent',
      locationName: 'Balcony',
      lightLevel: 'sunny',
      humidity: 'low',
      soilMix: 'Gritty cactus & pumice mix',
      wateringIntervalDays: 12,
      fertilizingIntervalDays: 45,
      toxicToPets: true,
      toxicityNote: 'Toxic to cats and dogs if ingested.',
      lifespan: 'perennial',
      tags: ['trailing', 'succulent'],
      notes: 'Let pearls slightly soften before soaking.',
    });

    const draft = parsePlantCardOutput(rawJson, state.locations, 'String of pearls on balcony');
    expect(draft.name).toBe('String of Pearls');
    expect(draft.scientificName).toBe('Curio rowleyanus');
    expect(draft.locationId).toBe('loc-balcony');
    expect(draft.illustration).toBe('succulent');
    expect(draft.wateringIntervalDays).toBe(12);
    expect(draft.toxicToPets).toBe(true);

    // Heuristic fallback when model replies with plain prose
    const fallbackDraft = parsePlantCardOutput(
      'Boston Fern prefers filtered light in the Study, water every 4 days, pet-safe.',
      state.locations,
      'Got a Boston Fern for the Study, water every 4 days, non-toxic to cats.',
    );
    expect(fallbackDraft.locationId).toBe('loc-study');
    expect(fallbackDraft.wateringIntervalDays).toBe(4);
    expect(fallbackDraft.toxicToPets).toBe(false);
    expect(fallbackDraft.illustration).toBe('fern');
  });

  it('parses seasonal care adjustments and matches existing plants', () => {
    const state = createStarterHortusState(TODAY);
    const raw = JSON.stringify({
      seasonSummary: 'Winter lowers evaporation; extend intervals and pause feeding.',
      adjustments: [
        {
          plantName: 'Monstera Deliciosa',
          recommendedWateringDays: 11,
          recommendedFertilizingDays: 0,
          lightAdvice: 'Move 30 cm closer to south-east bay window.',
          actionTaskTitle: 'Wipe Monstera leaves for winter light',
          rationale: 'Cooler soil dries slower in winter.',
        },
      ],
    });
    const plan = parseSeasonalCareOutput(raw, state.plants);
    expect(plan.adjustments).toHaveLength(1);
    expect(plan.adjustments[0]?.plantId).toBe('plant-monstera');
    expect(plan.adjustments[0]?.recommendedWateringDays).toBe(11);
    expect(plan.adjustments[0]?.recommendedFertilizingDays).toBe(0);
  });

  it('streams via the botanist slot and fails closed with connection-required when disconnected', async () => {
    const state = createStarterHortusState(TODAY);

    setRequireRuntimeOverride(async () => ({
      ok: false,
      reason: 'Connect Nimi PC to run AI Botanist.',
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
    } as unknown as NimiRequireRuntimeResult));

    const blocked = await streamParsePlantDescription({
      description: 'New orchid for Bedroom Sill',
      locations: state.locations,
    });
    expect(blocked.status).toBe('connection-required');

    // Now simulate connected Nimi Runtime scope
    const mockStream = makeMockTextStream([
      '{"name":"Moth Orchid","scientificName":"Phalaenopsis aphrodite",',
      '"illustration":"orchid","locationName":"Bedroom Sill","wateringIntervalDays":9,"toxicToPets":false}',
    ]);
    const streamTurn = vi.fn(async () => mockStream);
    const scopeController = new AbortController();

    setRequireRuntimeOverride(async (opts) => {
      expect(opts?.slotId).toBe(BOTANIST_SLOT_ID);
      return {
        ok: true,
        scope: {
          signal: scopeController.signal,
          client: {
            ai: {
              text: { streamTurn },
            },
          },
        },
      } as unknown as NimiRequireRuntimeResult;
    });

    const deltas: string[] = [];
    const okResult = await streamParsePlantDescription({
      description: 'New Moth Orchid for Bedroom Sill',
      locations: state.locations,
      onDelta: (d) => deltas.push(d),
    });

    expect(streamTurn).toHaveBeenCalledTimes(1);
    expect(okResult.status).toBe('completed');
    if (okResult.status === 'completed') {
      expect(okResult.draft.name).toBe('Moth Orchid');
      expect(okResult.draft.locationId).toBe('loc-bedroom');
      expect(okResult.draft.illustration).toBe('orchid');
      expect(okResult.draft.toxicToPets).toBe(false);
    }
    expect(deltas.length).toBe(2);

    // Diagnosis also respects immediate caller abort
    const aborted = new AbortController();
    aborted.abort();
    const cancelledOutcome = await streamPlantDiagnosis({
      plant: state.plants[0]!,
      location: state.locations[0]!,
      symptoms: 'Yellow spots',
      signal: aborted.signal,
    });
    expect(cancelledOutcome.status).toBe('cancelled');
  });
});
