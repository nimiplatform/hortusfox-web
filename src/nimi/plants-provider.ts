import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import {
  computeAllPlantSchedules,
  computeCollectionSummary,
  getTodayIso,
} from '../hortus/careMath';
import { loadHortusState } from '../hortus/storage';
import type {
  CareDueStatus,
  HealthState,
  HortusState,
} from '../hortus/types';

export const HORTUSFOX_PLANTS_INTEGRATION_ID = 'io.github.nimiplatform.hortusfox.plants.v1';
export const HORTUSFOX_PLANTS_DISPLAY_NAME = 'HortusFox · Houseplant Care';
export const HORTUSFOX_LIST_DUE_CARE_OP = 'plants.list_due_care';

export type DueCareFilterType = 'all' | 'watering' | 'fertilizing';

export interface ListDueCareInput {
  readonly withinDays?: number;
  readonly locationName?: string;
  readonly careType?: DueCareFilterType;
  readonly includeOverdue?: boolean;
}

export interface ExportedDueCarePlant {
  readonly plantId: string;
  readonly name: string;
  readonly scientificName: string;
  readonly locationName: string;
  readonly healthState: HealthState;
  readonly toxicToPets: boolean;
  readonly wateringStatus: CareDueStatus;
  readonly nextWateringDate: string;
  readonly daysUntilWatering: number;
  readonly fertilizingStatus: CareDueStatus;
  readonly nextFertilizingDate: string | null;
  readonly daysUntilFertilizing: number | null;
  readonly careActionsDue: readonly ('water' | 'fertilize')[];
}

export interface ListDueCareOutput {
  readonly asOfDate: string;
  readonly withinDays: number;
  readonly careType: DueCareFilterType;
  readonly duePlants: readonly ExportedDueCarePlant[];
  readonly collectionSummary: {
    readonly totalPlants: number;
    readonly overdueWateringCount: number;
    readonly dueTodayWateringCount: number;
    readonly dueForWateringCount: number;
    readonly dueForFertilizingCount: number;
    readonly needsAttentionCount: number;
  };
}

const LIST_DUE_CARE_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    withinDays: { type: 'integer', minimum: 0, maximum: 365 },
    locationName: { type: 'string', maxLength: 80 },
    careType: { type: 'string', enum: ['all', 'watering', 'fertilizing'] },
    includeOverdue: { type: 'boolean' },
  },
});

const EXPORTED_DUE_PLANT_SCHEMA = {
  type: 'object',
  properties: {
    plantId: { type: 'string' },
    name: { type: 'string' },
    scientificName: { type: 'string' },
    locationName: { type: 'string' },
    healthState: { type: 'string' },
    toxicToPets: { type: 'boolean' },
    wateringStatus: { type: 'string' },
    nextWateringDate: { type: 'string' },
    daysUntilWatering: { type: 'integer' },
    fertilizingStatus: { type: 'string' },
    nextFertilizingDate: { type: ['string', 'null'] },
    daysUntilFertilizing: { type: ['integer', 'null'] },
    careActionsDue: {
      type: 'array',
      items: { type: 'string', enum: ['water', 'fertilize'] },
    },
  },
  required: [
    'plantId',
    'name',
    'scientificName',
    'locationName',
    'healthState',
    'toxicToPets',
    'wateringStatus',
    'nextWateringDate',
    'daysUntilWatering',
    'fertilizingStatus',
    'nextFertilizingDate',
    'daysUntilFertilizing',
    'careActionsDue',
  ],
};

const LIST_DUE_CARE_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    asOfDate: { type: 'string' },
    withinDays: { type: 'integer' },
    careType: { type: 'string', enum: ['all', 'watering', 'fertilizing'] },
    duePlants: { type: 'array', items: EXPORTED_DUE_PLANT_SCHEMA },
    collectionSummary: {
      type: 'object',
      properties: {
        totalPlants: { type: 'integer' },
        overdueWateringCount: { type: 'integer' },
        dueTodayWateringCount: { type: 'integer' },
        dueForWateringCount: { type: 'integer' },
        dueForFertilizingCount: { type: 'integer' },
        needsAttentionCount: { type: 'integer' },
      },
      required: [
        'totalPlants',
        'overdueWateringCount',
        'dueTodayWateringCount',
        'dueForWateringCount',
        'dueForFertilizingCount',
        'needsAttentionCount',
      ],
    },
  },
  required: ['asOfDate', 'withinDays', 'careType', 'duePlants', 'collectionSummary'],
});

export const HORTUSFOX_PLANTS_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: HORTUSFOX_LIST_DUE_CARE_OP,
      displayName: 'List plants due for watering or fertilizing',
      description:
        'Returns houseplants in HortusFox that are overdue or due for watering and/or fertilizing within N days, with room, health state, and pet-safety metadata.',
      inputSchemaJson: LIST_DUE_CARE_INPUT_SCHEMA,
      outputSchemaJson: LIST_DUE_CARE_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

function matchesWindow(
  daysUntil: number | null,
  withinDays: number,
  includeOverdue: boolean,
): boolean {
  if (daysUntil === null) return false;
  if (daysUntil < 0) return includeOverdue;
  return daysUntil <= withinDays;
}

export function selectDueCarePlants(
  state: HortusState,
  input: ListDueCareInput = {},
  todayIso: string = getTodayIso(),
): ListDueCareOutput {
  const rawWithin =
    typeof input.withinDays === 'number' && Number.isFinite(input.withinDays)
      ? Math.trunc(input.withinDays)
      : state.settings.dueSoonDays;
  const withinDays = Math.max(0, Math.min(365, rawWithin));
  const includeOverdue = input.includeOverdue !== false;
  const careType: DueCareFilterType =
    input.careType === 'watering' || input.careType === 'fertilizing'
      ? input.careType
      : 'all';
  const locationNeedle = input.locationName?.trim().toLowerCase() ?? '';

  const allSchedules = computeAllPlantSchedules(state, todayIso);
  const summary = computeCollectionSummary(
    allSchedules,
    state.tasks,
    state.propagations,
    todayIso,
  );

  const duePlants: ExportedDueCarePlant[] = [];
  for (const row of allSchedules) {
    if (locationNeedle && row.locationName.toLowerCase() !== locationNeedle) {
      continue;
    }

    const wateringMatch =
      (careType === 'all' || careType === 'watering')
      && matchesWindow(row.daysUntilWatering, withinDays, includeOverdue);
    const fertilizingMatch =
      (careType === 'all' || careType === 'fertilizing')
      && matchesWindow(row.daysUntilFertilizing, withinDays, includeOverdue);

    if (!wateringMatch && !fertilizingMatch) continue;

    const careActionsDue: ('water' | 'fertilize')[] = [];
    if (wateringMatch) careActionsDue.push('water');
    if (fertilizingMatch) careActionsDue.push('fertilize');

    duePlants.push({
      plantId: row.plant.id,
      name: row.plant.name,
      scientificName: row.plant.scientificName,
      locationName: row.locationName,
      healthState: row.plant.healthState,
      toxicToPets: row.plant.toxicToPets,
      wateringStatus: row.wateringStatus,
      nextWateringDate: row.nextWateringDate,
      daysUntilWatering: row.daysUntilWatering,
      fertilizingStatus: row.fertilizingStatus,
      nextFertilizingDate: row.nextFertilizingDate,
      daysUntilFertilizing: row.daysUntilFertilizing,
      careActionsDue,
    });
  }

  return {
    asOfDate: todayIso,
    withinDays,
    careType,
    duePlants,
    collectionSummary: {
      totalPlants: summary.totalPlants,
      overdueWateringCount: summary.overdueWateringCount,
      dueTodayWateringCount: summary.dueTodayWateringCount,
      dueForWateringCount: summary.dueForWateringCount,
      dueForFertilizingCount: summary.dueForFertilizingCount,
      needsAttentionCount: summary.needsAttentionCount,
    },
  };
}

export function dispatchHortusPlantsOperation(
  readState: () => HortusState,
  operation: string,
  inputJson: string,
  todayIso: string = getTodayIso(),
): unknown {
  const parsed = inputJson ? (JSON.parse(inputJson) as unknown) : {};
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('HORTUSFOX_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === HORTUSFOX_LIST_DUE_CARE_OP) {
    return selectDueCarePlants(
      readState(),
      {
        withinDays: typeof obj.withinDays === 'number' ? obj.withinDays : undefined,
        locationName: typeof obj.locationName === 'string' ? obj.locationName : undefined,
        careType:
          obj.careType === 'watering' || obj.careType === 'fertilizing' || obj.careType === 'all'
            ? obj.careType
            : undefined,
        includeOverdue:
          typeof obj.includeOverdue === 'boolean' ? obj.includeOverdue : undefined,
      },
      todayIso,
    );
  }

  throw new Error('HORTUSFOX_UNSUPPORTED_OPERATION');
}

export async function serveHortusPlantsScope(
  provider: NimiAppIntegrationProvider,
  readState: () => HortusState,
  signal: AbortSignal,
  options: { readonly todayIso?: () => string } = {},
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: HORTUSFOX_PLANTS_INTEGRATION_ID,
    displayName: HORTUSFOX_PLANTS_DISPLAY_NAME,
    skill:
      'Inspect HortusFox houseplants that are overdue or due soon for watering and fertilizing across household rooms.',
    operations: [...HORTUSFOX_PLANTS_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25_000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('HORTUSFOX_TARGET_MISMATCH');
          }
          const payload = dispatchHortusPlantsOperation(
            readState,
            call.operation,
            call.inputJson,
            options.todayIso?.() ?? getTodayIso(),
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^HORTUSFOX_[A-Z_]+$/.test(cause.message)
              ? cause.message
              : 'HORTUSFOX_OPERATION_FAILED';
        }
        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Passively attaches to `<nimi-shell>` and registers `io.github.nimiplatform.hortusfox.plants.v1`
 * whenever a connected Runtime scope is active. Unregisters cleanly on disconnect/revoke,
 * renders zero intrusive UI, and never opens Nimi Center automatically.
 */
export function attachHortusPlantsProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly readState?: () => HortusState;
  } = {},
): () => void {
  const readState = options.readState ?? loadHortusState;
  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const candidate = (
      scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
    ).integration;
    if (
      !candidate
      || typeof candidate.registerProvider !== 'function'
      || typeof candidate.pollProvider !== 'function'
      || typeof candidate.completeProvider !== 'function'
      || typeof candidate.unregisterProvider !== 'function'
    ) {
      return;
    }
    const provider = candidate as NimiAppIntegrationProvider;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveHortusPlantsScope(provider, readState, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
