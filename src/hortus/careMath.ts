import {
  PROPAGATION_STAGE_ORDER,
  type BotanicalIllustrationId,
  type CareActionType,
  type CareDueStatus,
  type CareLogEntry,
  type CareTask,
  type CareTaskCategory,
  type CollectionSummary,
  type HealthState,
  type HortusState,
  type HumidityLevel,
  type LightLevel,
  type Plant,
  type PlantLifespan,
  type PlantLocation,
  type PlantScheduleRow,
  type PropagationEntry,
  type PropagationMedium,
  type PropagationStage,
  type ScheduledCareEvent,
} from './types';

let idCounter = 0;

export function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y
    && dt.getUTCMonth() === m - 1
    && dt.getUTCDate() === d
  );
}

export function parseIsoUtcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  return Date.UTC(y!, (m ?? 1) - 1, d ?? 1);
}

export function addDaysToIso(iso: string, days: number): string {
  const base = isValidIsoDate(iso) ? iso : getTodayIso();
  const ms = parseIsoUtcMs(base) + Math.trunc(days) * 86_400_000;
  const dt = new Date(ms);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffIsoDays(targetIso: string, fromIso: string): number {
  if (!isValidIsoDate(targetIso) || !isValidIsoDate(fromIso)) return 0;
  return Math.round((parseIsoUtcMs(targetIso) - parseIsoUtcMs(fromIso)) / 86_400_000);
}

export function formatRelativeDays(daysUntil: number | null): string {
  if (daysUntil === null) return 'Not scheduled';
  if (daysUntil < -1) return `${Math.abs(daysUntil)}d overdue`;
  if (daysUntil === -1) return '1d overdue';
  if (daysUntil === 0) return 'Due today';
  if (daysUntil === 1) return 'Tomorrow';
  return `In ${daysUntil}d`;
}

export function computeNextWateringDate(plant: Plant): string {
  const interval = Math.max(1, Math.round(plant.wateringIntervalDays || 7));
  return addDaysToIso(plant.lastWateredDate, interval);
}

export function computeNextFertilizingDate(plant: Plant): string | null {
  if (!plant.fertilizingIntervalDays || plant.fertilizingIntervalDays <= 0) {
    return null;
  }
  const interval = Math.max(1, Math.round(plant.fertilizingIntervalDays));
  const anchor = plant.lastFertilizedDate && isValidIsoDate(plant.lastFertilizedDate)
    ? plant.lastFertilizedDate
    : plant.acquiredDate;
  return addDaysToIso(anchor, interval);
}

export function classifyCareDueStatus(
  daysUntil: number | null,
  dueSoonDays: number = 2,
): CareDueStatus {
  if (daysUntil === null) return 'unscheduled';
  if (daysUntil < 0) return 'overdue';
  if (daysUntil === 0) return 'due-today';
  if (daysUntil <= dueSoonDays) return 'due-soon';
  return 'ok';
}

export function computePlantSchedule(
  plant: Plant,
  locations: readonly PlantLocation[],
  todayIso: string = getTodayIso(),
  dueSoonDays: number = 2,
): PlantScheduleRow {
  const locationName =
    locations.find((loc) => loc.id === plant.locationId)?.name ?? 'Unassigned';
  const nextWateringDate = computeNextWateringDate(plant);
  const daysUntilWatering = diffIsoDays(nextWateringDate, todayIso);
  const wateringStatus = classifyCareDueStatus(daysUntilWatering, dueSoonDays);

  const nextFertilizingDate = computeNextFertilizingDate(plant);
  const daysUntilFertilizing = nextFertilizingDate
    ? diffIsoDays(nextFertilizingDate, todayIso)
    : null;
  const fertilizingStatus = classifyCareDueStatus(daysUntilFertilizing, dueSoonDays);

  const isDueForWatering = wateringStatus === 'overdue' || wateringStatus === 'due-today';
  const isDueForFertilizing =
    fertilizingStatus === 'overdue' || fertilizingStatus === 'due-today';
  const needsAttention = plant.healthState !== 'in_good_standing';

  let urgencyScore = 0;
  if (wateringStatus === 'overdue') urgencyScore += 100 + Math.abs(daysUntilWatering) * 5;
  else if (wateringStatus === 'due-today') urgencyScore += 80;
  else if (wateringStatus === 'due-soon') urgencyScore += 35 - daysUntilWatering * 5;
  if (fertilizingStatus === 'overdue') urgencyScore += 45;
  else if (fertilizingStatus === 'due-today') urgencyScore += 30;
  if (needsAttention) urgencyScore += 50;

  return {
    plant,
    locationName,
    nextWateringDate,
    daysUntilWatering,
    wateringStatus,
    nextFertilizingDate,
    daysUntilFertilizing,
    fertilizingStatus,
    isDueForWatering,
    isDueForFertilizing,
    needsAttention,
    urgencyScore,
  };
}

export function computeAllPlantSchedules(
  state: HortusState,
  todayIso: string = getTodayIso(),
): PlantScheduleRow[] {
  return state.plants
    .map((plant) =>
      computePlantSchedule(plant, state.locations, todayIso, state.settings.dueSoonDays),
    )
    .sort((a, b) => {
      if (b.urgencyScore !== a.urgencyScore) return b.urgencyScore - a.urgencyScore;
      if (a.daysUntilWatering !== b.daysUntilWatering) {
        return a.daysUntilWatering - b.daysUntilWatering;
      }
      return a.plant.name.localeCompare(b.plant.name);
    });
}

export function computeCollectionSummary(
  rows: readonly PlantScheduleRow[],
  tasks: readonly CareTask[],
  propagations: readonly PropagationEntry[],
  todayIso: string = getTodayIso(),
): CollectionSummary {
  let overdueWateringCount = 0;
  let dueTodayWateringCount = 0;
  let dueForFertilizingCount = 0;
  let needsAttentionCount = 0;
  let petSafeCount = 0;

  for (const row of rows) {
    if (row.wateringStatus === 'overdue') overdueWateringCount += 1;
    if (row.wateringStatus === 'due-today') dueTodayWateringCount += 1;
    if (row.isDueForFertilizing) dueForFertilizingCount += 1;
    if (row.needsAttention) needsAttentionCount += 1;
    if (!row.plant.toxicToPets) petSafeCount += 1;
  }

  const overdueTasksCount = tasks.filter(
    (task) => !task.done && diffIsoDays(task.dueDate, todayIso) < 0,
  ).length;

  const activePropagationsCount = propagations.filter((p) => p.stage !== 'potted').length;

  return {
    totalPlants: rows.length,
    overdueWateringCount,
    dueTodayWateringCount,
    dueForWateringCount: overdueWateringCount + dueTodayWateringCount,
    dueForFertilizingCount,
    needsAttentionCount,
    petSafeCount,
    overdueTasksCount,
    activePropagationsCount,
  };
}

export function recordPlantCareAction(
  state: HortusState,
  plantId: string,
  action: CareActionType,
  note?: string,
  todayIso: string = getTodayIso(),
): HortusState {
  const defaultNoteMap: Record<CareActionType, string> = {
    water: 'Watered thoroughly until drainage ran clear.',
    fertilize: 'Applied diluted balanced liquid fertilizer.',
    repot: 'Repotted into fresh well-draining potting mix.',
    prune: 'Trimmed spent foliage and checked stem nodes.',
    mist: 'Misted foliage and checked leaf undersides.',
  };

  const plants = state.plants.map((plant) => {
    if (plant.id !== plantId) return plant;
    const entry: CareLogEntry = {
      id: createId('log'),
      date: todayIso,
      type: action,
      note: note?.trim() || defaultNoteMap[action],
    };

    return {
      ...plant,
      lastWateredDate: action === 'water' ? todayIso : plant.lastWateredDate,
      lastFertilizedDate: action === 'fertilize' ? todayIso : plant.lastFertilizedDate,
      lastRepottedDate: action === 'repot' ? todayIso : plant.lastRepottedDate,
      careLogs: [entry, ...plant.careLogs],
    };
  });

  return { ...state, plants };
}

export function waterAllDuePlants(
  state: HortusState,
  todayIso: string = getTodayIso(),
): { readonly state: HortusState; readonly wateredCount: number } {
  const schedules = computeAllPlantSchedules(state, todayIso);
  const dueIds = new Set(
    schedules.filter((row) => row.isDueForWatering).map((row) => row.plant.id),
  );
  if (dueIds.size === 0) {
    return { state, wateredCount: 0 };
  }

  let next = state;
  for (const id of dueIds) {
    next = recordPlantCareAction(
      next,
      id,
      'water',
      'Batch watered from due queue.',
      todayIso,
    );
  }
  return { state: next, wateredCount: dueIds.size };
}

export function addGrowthJournalEntry(
  state: HortusState,
  plantId: string,
  input: {
    readonly date?: string;
    readonly note: string;
    readonly heightCm?: number;
    readonly leafCount?: number;
    readonly photoDataUrl?: string;
    readonly photoCaption?: string;
    readonly type?: CareLogEntry['type'];
  },
  todayIso: string = getTodayIso(),
): HortusState {
  const cleanNote = input.note.trim();
  if (!cleanNote && !input.photoDataUrl) return state;

  const entry: CareLogEntry = {
    id: createId('log'),
    date: input.date && isValidIsoDate(input.date) ? input.date : todayIso,
    type: input.type ?? 'growth',
    note: cleanNote || input.photoCaption?.trim() || 'Logged growth photo.',
    ...(typeof input.heightCm === 'number' && Number.isFinite(input.heightCm) && input.heightCm > 0
      ? { heightCm: Math.round(input.heightCm * 10) / 10 }
      : {}),
    ...(typeof input.leafCount === 'number' && Number.isFinite(input.leafCount) && input.leafCount >= 0
      ? { leafCount: Math.round(input.leafCount) }
      : {}),
    ...(input.photoDataUrl ? { photoDataUrl: input.photoDataUrl } : {}),
    ...(input.photoCaption?.trim() ? { photoCaption: input.photoCaption.trim() } : {}),
  };

  return {
    ...state,
    plants: state.plants.map((plant) =>
      plant.id === plantId
        ? { ...plant, careLogs: [entry, ...plant.careLogs] }
        : plant,
    ),
  };
}

export function updatePlantHealthState(
  state: HortusState,
  plantId: string,
  healthState: HealthState,
  note?: string,
  todayIso: string = getTodayIso(),
): HortusState {
  const plants = state.plants.map((plant) => {
    if (plant.id !== plantId) return plant;
    const entry: CareLogEntry = {
      id: createId('log'),
      date: todayIso,
      type: note?.startsWith('[AI Botanist]') ? 'diagnosis' : 'health',
      note:
        note?.trim()
        || `Health status updated from ${plant.healthState.replace(/_/g, ' ')} to ${healthState.replace(/_/g, ' ')}.`,
    };
    return {
      ...plant,
      healthState,
      careLogs: [entry, ...plant.careLogs],
    };
  });
  return { ...state, plants };
}

export interface AddPlantInput {
  readonly name: string;
  readonly scientificName?: string;
  readonly illustration?: BotanicalIllustrationId;
  readonly locationId?: string;
  readonly healthState?: HealthState;
  readonly lightLevel?: LightLevel;
  readonly humidity?: HumidityLevel;
  readonly soilMix?: string;
  readonly wateringIntervalDays?: number;
  readonly fertilizingIntervalDays?: number;
  readonly lastWateredDate?: string;
  readonly lastFertilizedDate?: string | null;
  readonly lastRepottedDate?: string | null;
  readonly toxicToPets?: boolean;
  readonly toxicityNote?: string;
  readonly lifespan?: PlantLifespan;
  readonly acquiredDate?: string;
  readonly tags?: readonly string[];
  readonly notes?: string;
}

export function inferIllustrationFromSpecies(
  name: string,
  scientificName: string = '',
): BotanicalIllustrationId {
  const combined = `${name} ${scientificName}`.toLowerCase();
  if (/monstera|swiss cheese|deliciosa|adansonii/.test(combined)) return 'monstera';
  if (/calathea|goeppertia|maranta|prayer plant|orbifolia/.test(combined)) return 'calathea';
  if (/fiddle|lyrata|ficus|rubber/.test(combined)) return 'fiddle-leaf';
  if (/pothos|epipremnum|philodendron|scindapsus|ivy|string of/.test(combined)) return 'pothos';
  if (/rosemary|rosmarinus|lavender|thyme/.test(combined)) return 'rosemary';
  if (/peace lily|spathiphyllum|anthurium|calla/.test(combined)) return 'peace-lily';
  if (/fern|nephrolepis|adiantum|maidenhair|boston/.test(combined)) return 'fern';
  if (/succulent|cactus|echeveria|aloe|jade|crassula|haworthia|snake plant|sansevieria|zz plant|zamioculcas/.test(combined)) {
    return 'succulent';
  }
  if (/orchid|phalaenopsis|dendrobium/.test(combined)) return 'orchid';
  if (/basil|mint|parsley|cilantro|sage|oregano|herb/.test(combined)) return 'herb';
  return 'generic';
}

export function addPlantToCollection(
  state: HortusState,
  input: AddPlantInput,
  todayIso: string = getTodayIso(),
): { readonly state: HortusState; readonly plant: Plant } {
  const cleanName = input.name.trim() || 'Untitled Houseplant';
  const cleanScientific = input.scientificName?.trim() || '';
  const fallbackLocationId = state.locations[0]?.id ?? 'loc-living-room';
  const locationId =
    input.locationId && state.locations.some((loc) => loc.id === input.locationId)
      ? input.locationId
      : fallbackLocationId;
  const wateringIntervalDays = Math.max(
    1,
    Math.min(90, Math.round(input.wateringIntervalDays ?? 7)),
  );
  const fertilizingIntervalDays = Math.max(
    0,
    Math.min(365, Math.round(input.fertilizingIntervalDays ?? 30)),
  );
  const lastWateredDate =
    input.lastWateredDate && isValidIsoDate(input.lastWateredDate)
      ? input.lastWateredDate
      : todayIso;
  const acquiredDate =
    input.acquiredDate && isValidIsoDate(input.acquiredDate) ? input.acquiredDate : todayIso;

  const plant: Plant = {
    id: createId('plant'),
    name: cleanName,
    scientificName: cleanScientific,
    illustration:
      input.illustration ?? inferIllustrationFromSpecies(cleanName, cleanScientific),
    locationId,
    healthState: input.healthState ?? 'in_good_standing',
    lightLevel: input.lightLevel ?? 'bright-indirect',
    humidity: input.humidity ?? 'medium',
    soilMix: input.soilMix?.trim() || 'Well-draining indoor potting mix with perlite',
    wateringIntervalDays,
    fertilizingIntervalDays,
    lastWateredDate,
    lastFertilizedDate:
      input.lastFertilizedDate && isValidIsoDate(input.lastFertilizedDate)
        ? input.lastFertilizedDate
        : null,
    lastRepottedDate:
      input.lastRepottedDate && isValidIsoDate(input.lastRepottedDate)
        ? input.lastRepottedDate
        : null,
    toxicToPets: Boolean(input.toxicToPets),
    toxicityNote:
      input.toxicityNote?.trim()
      || (input.toxicToPets
        ? 'Keep out of reach of cats and dogs.'
        : 'Generally non-toxic to cats and dogs.'),
    lifespan: input.lifespan ?? 'perennial',
    acquiredDate,
    tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean),
    notes: input.notes?.trim() ?? '',
    careLogs: [
      {
        id: createId('log'),
        date: todayIso,
        type: 'growth',
        note: `Added ${cleanName} to collection.`,
      },
    ],
  };

  return {
    state: {
      ...state,
      plants: [plant, ...state.plants],
    },
    plant,
  };
}

export function updatePlantDetails(
  state: HortusState,
  plantId: string,
  patch: Partial<Omit<Plant, 'id' | 'careLogs'>>,
): HortusState {
  return {
    ...state,
    plants: state.plants.map((plant) => {
      if (plant.id !== plantId) return plant;
      return {
        ...plant,
        ...patch,
        wateringIntervalDays:
          patch.wateringIntervalDays !== undefined
            ? Math.max(1, Math.min(90, Math.round(patch.wateringIntervalDays)))
            : plant.wateringIntervalDays,
        fertilizingIntervalDays:
          patch.fertilizingIntervalDays !== undefined
            ? Math.max(0, Math.min(365, Math.round(patch.fertilizingIntervalDays)))
            : plant.fertilizingIntervalDays,
      };
    }),
  };
}

export function deletePlantFromCollection(
  state: HortusState,
  plantId: string,
): HortusState {
  return {
    ...state,
    plants: state.plants.filter((p) => p.id !== plantId),
    tasks: state.tasks.map((task) =>
      task.plantId === plantId ? { ...task, plantId: null } : task,
    ),
    propagations: state.propagations.map((prop) =>
      prop.parentPlantId === plantId ? { ...prop, parentPlantId: null } : prop,
    ),
  };
}

export function addLocation(
  state: HortusState,
  input: {
    readonly name: string;
    readonly lightExposure?: LightLevel;
    readonly ambientHumidity?: HumidityLevel;
    readonly temperatureC?: string;
    readonly indoor?: boolean;
    readonly notes?: string;
  },
): HortusState {
  const cleanName = input.name.trim();
  if (!cleanName) return state;
  const loc: PlantLocation = {
    id: createId('loc'),
    name: cleanName,
    lightExposure: input.lightExposure ?? 'bright-indirect',
    ambientHumidity: input.ambientHumidity ?? 'medium',
    temperatureC: input.temperatureC?.trim() || '20–22°C',
    indoor: input.indoor !== false,
    notes: input.notes?.trim() ?? '',
  };
  return {
    ...state,
    locations: [...state.locations, loc],
  };
}

export function deleteLocation(state: HortusState, locationId: string): HortusState {
  if (state.locations.length <= 1) return state;
  const remaining = state.locations.filter((loc) => loc.id !== locationId);
  const fallbackId = remaining[0]!.id;
  return {
    ...state,
    locations: remaining,
    plants: state.plants.map((plant) =>
      plant.locationId === locationId ? { ...plant, locationId: fallbackId } : plant,
    ),
    propagations: state.propagations.map((prop) =>
      prop.locationId === locationId ? { ...prop, locationId: fallbackId } : prop,
    ),
  };
}

export function addCareTask(
  state: HortusState,
  input: {
    readonly title: string;
    readonly description?: string;
    readonly plantId?: string | null;
    readonly locationId?: string | null;
    readonly dueDate?: string;
    readonly recurringDays?: number | null;
    readonly category?: CareTaskCategory;
  },
  todayIso: string = getTodayIso(),
): HortusState {
  const title = input.title.trim();
  if (!title) return state;
  const task: CareTask = {
    id: createId('task'),
    title,
    description: input.description?.trim() ?? '',
    plantId: input.plantId ?? null,
    locationId: input.locationId ?? null,
    dueDate: input.dueDate && isValidIsoDate(input.dueDate) ? input.dueDate : todayIso,
    recurringDays:
      typeof input.recurringDays === 'number' && input.recurringDays > 0
        ? Math.round(input.recurringDays)
        : null,
    category: input.category ?? 'seasonal',
    done: false,
    completedDate: null,
  };
  return {
    ...state,
    tasks: [task, ...state.tasks],
  };
}

export function toggleCareTaskDone(
  state: HortusState,
  taskId: string,
  todayIso: string = getTodayIso(),
): HortusState {
  const target = state.tasks.find((t) => t.id === taskId);
  if (!target) return state;

  const markingDone = !target.done;
  const updatedTasks: CareTask[] = state.tasks.map((task) => {
    if (task.id !== taskId) return task;
    return {
      ...task,
      done: markingDone,
      completedDate: markingDone ? todayIso : null,
    };
  });

  // If a recurring task is completed, automatically queue the next occurrence.
  if (markingDone && target.recurringDays && target.recurringDays > 0) {
    updatedTasks.unshift({
      ...target,
      id: createId('task'),
      dueDate: addDaysToIso(todayIso, target.recurringDays),
      done: false,
      completedDate: null,
    });
  }

  return {
    ...state,
    tasks: updatedTasks,
  };
}

export function deleteCareTask(state: HortusState, taskId: string): HortusState {
  return {
    ...state,
    tasks: state.tasks.filter((task) => task.id !== taskId),
  };
}

export function addPropagationEntry(
  state: HortusState,
  input: {
    readonly name: string;
    readonly scientificName?: string;
    readonly parentPlantId?: string | null;
    readonly locationId?: string;
    readonly medium?: PropagationMedium;
    readonly notes?: string;
  },
  todayIso: string = getTodayIso(),
): HortusState {
  const parent = input.parentPlantId
    ? state.plants.find((p) => p.id === input.parentPlantId) ?? null
    : null;
  const name = input.name.trim() || (parent ? `${parent.name} Cutting` : '');
  if (!name) return state;
  const scientificName = input.scientificName?.trim() || parent?.scientificName || '';
  const locationId =
    input.locationId && state.locations.some((loc) => loc.id === input.locationId)
      ? input.locationId
      : parent?.locationId ?? state.locations[0]?.id ?? 'loc-study';

  const entry: PropagationEntry = {
    id: createId('prop'),
    name,
    scientificName,
    illustration: parent?.illustration ?? inferIllustrationFromSpecies(name, scientificName),
    parentPlantId: parent?.id ?? null,
    locationId,
    medium: input.medium ?? 'water',
    stage: 'cutting',
    startedDate: todayIso,
    lastWaterChangeDate: input.medium === 'water' || !input.medium ? todayIso : null,
    rootLengthCm: null,
    notes: input.notes?.trim() || 'Fresh node cutting placed in propagation vessel.',
    pottedPlantId: null,
  };

  return {
    ...state,
    propagations: [entry, ...state.propagations],
  };
}

export function advancePropagationStage(
  state: HortusState,
  propagationId: string,
  todayIso: string = getTodayIso(),
): HortusState {
  return {
    ...state,
    propagations: state.propagations.map((entry) => {
      if (entry.id !== propagationId) return entry;
      const idx = PROPAGATION_STAGE_ORDER.indexOf(entry.stage);
      if (idx < 0 || idx >= PROPAGATION_STAGE_ORDER.length - 1) return entry;
      const nextStage: PropagationStage = PROPAGATION_STAGE_ORDER[idx + 1]!;
      const nextRootLength =
        nextStage === 'rooting'
          ? Math.max(entry.rootLengthCm ?? 0, 1.5)
          : nextStage === 'ready-to-pot'
            ? Math.max(entry.rootLengthCm ?? 0, 5)
            : entry.rootLengthCm;
      return {
        ...entry,
        stage: nextStage,
        rootLengthCm: nextRootLength,
        lastWaterChangeDate: entry.medium === 'water' ? todayIso : entry.lastWaterChangeDate,
      };
    }),
  };
}

export function potPropagationAsPlant(
  state: HortusState,
  propagationId: string,
  todayIso: string = getTodayIso(),
): { readonly state: HortusState; readonly plant: Plant | null } {
  const entry = state.propagations.find((p) => p.id === propagationId);
  if (!entry || entry.pottedPlantId) {
    return { state, plant: null };
  }
  const parent = entry.parentPlantId
    ? state.plants.find((p) => p.id === entry.parentPlantId) ?? null
    : null;

  const added = addPlantToCollection(
    state,
    {
      name: entry.name.replace(/\s+cutting$/i, '').trim() || entry.name,
      scientificName: entry.scientificName || parent?.scientificName,
      illustration: entry.illustration,
      locationId: entry.locationId,
      lightLevel: parent?.lightLevel ?? 'bright-indirect',
      humidity: parent?.humidity ?? 'medium',
      soilMix: parent?.soilMix ?? 'Airy indoor potting mix with perlite',
      wateringIntervalDays: parent?.wateringIntervalDays ?? 7,
      fertilizingIntervalDays: parent?.fertilizingIntervalDays ?? 30,
      lastWateredDate: todayIso,
      lastRepottedDate: todayIso,
      toxicToPets: parent?.toxicToPets ?? false,
      toxicityNote: parent?.toxicityNote,
      tags: ['propagated', ...(parent?.tags.slice(0, 2) ?? [])],
      notes: `Potted from propagation started ${entry.startedDate} (${entry.medium}). ${entry.notes}`.trim(),
    },
    todayIso,
  );

  const propagations = added.state.propagations.map((item) =>
    item.id === propagationId
      ? { ...item, stage: 'potted' as const, pottedPlantId: added.plant.id }
      : item,
  );

  return {
    state: {
      ...added.state,
      propagations,
    },
    plant: added.plant,
  };
}

export function deletePropagation(
  state: HortusState,
  propagationId: string,
): HortusState {
  return {
    ...state,
    propagations: state.propagations.filter((p) => p.id !== propagationId),
  };
}

export function buildScheduledCareEvents(
  state: HortusState,
  todayIso: string = getTodayIso(),
  upcomingHorizonDays: number = 14,
): {
  readonly overdue: readonly ScheduledCareEvent[];
  readonly dueToday: readonly ScheduledCareEvent[];
  readonly upcoming: readonly ScheduledCareEvent[];
  readonly all: readonly ScheduledCareEvent[];
} {
  const schedules = computeAllPlantSchedules(state, todayIso);
  const events: ScheduledCareEvent[] = [];

  for (const row of schedules) {
    if (row.daysUntilWatering <= upcomingHorizonDays) {
      events.push({
        id: `water-${row.plant.id}`,
        kind: 'water',
        title: `Water ${row.plant.name}`,
        subtitle: `Every ${row.plant.wateringIntervalDays}d · ${row.locationName}`,
        dueDate: row.nextWateringDate,
        daysUntil: row.daysUntilWatering,
        status: row.wateringStatus,
        plantId: row.plant.id,
        locationName: row.locationName,
      });
    }
    if (
      row.nextFertilizingDate
      && row.daysUntilFertilizing !== null
      && row.daysUntilFertilizing <= upcomingHorizonDays
    ) {
      events.push({
        id: `fert-${row.plant.id}`,
        kind: 'fertilize',
        title: `Fertilize ${row.plant.name}`,
        subtitle: `Every ${row.plant.fertilizingIntervalDays}d · ${row.locationName}`,
        dueDate: row.nextFertilizingDate,
        daysUntil: row.daysUntilFertilizing,
        status: row.fertilizingStatus,
        plantId: row.plant.id,
        locationName: row.locationName,
      });
    }
  }

  for (const task of state.tasks) {
    if (task.done) continue;
    const daysUntil = diffIsoDays(task.dueDate, todayIso);
    if (daysUntil > upcomingHorizonDays) continue;
    const plant = task.plantId
      ? state.plants.find((p) => p.id === task.plantId) ?? null
      : null;
    const loc =
      state.locations.find((l) => l.id === (task.locationId ?? plant?.locationId))?.name
      ?? 'Collection';
    events.push({
      id: `task-${task.id}`,
      kind: 'task',
      title: task.title,
      subtitle: plant ? `${plant.name} · ${loc}` : loc,
      dueDate: task.dueDate,
      daysUntil,
      status: classifyCareDueStatus(daysUntil, state.settings.dueSoonDays),
      plantId: task.plantId,
      locationName: loc,
      taskId: task.id,
    });
  }

  events.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    return a.title.localeCompare(b.title);
  });

  return {
    overdue: events.filter((e) => e.daysUntil < 0),
    dueToday: events.filter((e) => e.daysUntil === 0),
    upcoming: events.filter((e) => e.daysUntil > 0),
    all: events,
  };
}

export interface CalendarCell {
  readonly iso: string;
  readonly dayOfMonth: number;
  readonly inCurrentMonth: boolean;
}

export function buildMonthCalendarGrid(year: number, monthIndex0: number): CalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex0, 1));
  const startWeekday = firstOfMonth.getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const cells: CalendarCell[] = [];

  const firstIso = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-01`;
  for (let i = startWeekday - 1; i >= 0; i -= 1) {
    const iso = addDaysToIso(firstIso, -(i + 1));
    cells.push({
      iso,
      dayOfMonth: Number.parseInt(iso.slice(8, 10), 10),
      inCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    const iso = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ iso, dayOfMonth: d, inCurrentMonth: true });
  }

  while (cells.length % 7 !== 0) {
    const lastIso = cells[cells.length - 1]!.iso;
    const nextIso = addDaysToIso(lastIso, 1);
    cells.push({
      iso: nextIso,
      dayOfMonth: Number.parseInt(nextIso.slice(8, 10), 10),
      inCurrentMonth: false,
    });
  }

  return cells;
}
