export type LightLevel =
  | 'sunny'
  | 'bright-indirect'
  | 'filtered'
  | 'half-shade'
  | 'full-shade';

export type HumidityLevel = 'low' | 'medium' | 'high';

export type HealthState =
  | 'in_good_standing'
  | 'overwatered'
  | 'withering'
  | 'pest_infestation'
  | 'nutritional_deficiency'
  | 'sunburn'
  | 'root_rot'
  | 'infected'
  | 'transplant_shock'
  | 'frostbite';

export type BotanicalIllustrationId =
  | 'monstera'
  | 'calathea'
  | 'fiddle-leaf'
  | 'pothos'
  | 'rosemary'
  | 'peace-lily'
  | 'fern'
  | 'succulent'
  | 'orchid'
  | 'herb'
  | 'generic';

export type CareDueStatus = 'overdue' | 'due-today' | 'due-soon' | 'ok' | 'unscheduled';

export type CareActionType = 'water' | 'fertilize' | 'repot' | 'prune' | 'mist';

export type CareLogType = CareActionType | 'health' | 'growth' | 'diagnosis';

export type PlantLifespan = 'perennial' | 'annual' | 'biennial';

export interface CareLogEntry {
  readonly id: string;
  readonly date: string; // YYYY-MM-DD
  readonly type: CareLogType;
  readonly note: string;
  readonly heightCm?: number;
  readonly leafCount?: number;
  readonly photoDataUrl?: string;
  readonly photoCaption?: string;
}

export interface Plant {
  readonly id: string;
  readonly name: string;
  readonly scientificName: string;
  readonly illustration: BotanicalIllustrationId;
  readonly locationId: string;
  readonly healthState: HealthState;
  readonly lightLevel: LightLevel;
  readonly humidity: HumidityLevel;
  readonly soilMix: string;
  readonly wateringIntervalDays: number;
  readonly fertilizingIntervalDays: number;
  readonly lastWateredDate: string; // YYYY-MM-DD
  readonly lastFertilizedDate: string | null; // YYYY-MM-DD
  readonly lastRepottedDate: string | null; // YYYY-MM-DD
  readonly toxicToPets: boolean;
  readonly toxicityNote: string;
  readonly lifespan: PlantLifespan;
  readonly acquiredDate: string; // YYYY-MM-DD
  readonly tags: readonly string[];
  readonly notes: string;
  readonly careLogs: readonly CareLogEntry[];
}

export interface PlantLocation {
  readonly id: string;
  readonly name: string;
  readonly lightExposure: LightLevel;
  readonly ambientHumidity: HumidityLevel;
  readonly temperatureC: string;
  readonly indoor: boolean;
  readonly notes: string;
}

export type CareTaskCategory =
  | 'watering'
  | 'fertilizing'
  | 'repotting'
  | 'pruning'
  | 'inspection'
  | 'seasonal';

export interface CareTask {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly plantId: string | null;
  readonly locationId: string | null;
  readonly dueDate: string; // YYYY-MM-DD
  readonly recurringDays: number | null;
  readonly category: CareTaskCategory;
  readonly done: boolean;
  readonly completedDate: string | null;
}

export type PropagationStage =
  | 'cutting'
  | 'callusing'
  | 'rooting'
  | 'ready-to-pot'
  | 'potted';

export type PropagationMedium =
  | 'water'
  | 'sphagnum-moss'
  | 'perlite'
  | 'soil'
  | 'leca';

export interface PropagationEntry {
  readonly id: string;
  readonly name: string;
  readonly scientificName: string;
  readonly illustration: BotanicalIllustrationId;
  readonly parentPlantId: string | null;
  readonly locationId: string;
  readonly medium: PropagationMedium;
  readonly stage: PropagationStage;
  readonly startedDate: string; // YYYY-MM-DD
  readonly lastWaterChangeDate: string | null;
  readonly rootLengthCm: number | null;
  readonly notes: string;
  readonly pottedPlantId: string | null;
}

export interface HortusSettings {
  readonly dueSoonDays: number;
  readonly theme: 'auto' | 'light' | 'dark';
  readonly hemisphere: 'northern' | 'southern';
}

export interface HortusState {
  readonly version: 1;
  readonly plants: readonly Plant[];
  readonly locations: readonly PlantLocation[];
  readonly tasks: readonly CareTask[];
  readonly propagations: readonly PropagationEntry[];
  readonly settings: HortusSettings;
}

export interface PlantScheduleRow {
  readonly plant: Plant;
  readonly locationName: string;
  readonly nextWateringDate: string;
  readonly daysUntilWatering: number;
  readonly wateringStatus: CareDueStatus;
  readonly nextFertilizingDate: string | null;
  readonly daysUntilFertilizing: number | null;
  readonly fertilizingStatus: CareDueStatus;
  readonly isDueForWatering: boolean;
  readonly isDueForFertilizing: boolean;
  readonly needsAttention: boolean;
  readonly urgencyScore: number;
}

export interface CollectionSummary {
  readonly totalPlants: number;
  readonly overdueWateringCount: number;
  readonly dueTodayWateringCount: number;
  readonly dueForWateringCount: number;
  readonly dueForFertilizingCount: number;
  readonly needsAttentionCount: number;
  readonly petSafeCount: number;
  readonly overdueTasksCount: number;
  readonly activePropagationsCount: number;
}

export type ScheduledEventKind = 'water' | 'fertilize' | 'task';

export interface ScheduledCareEvent {
  readonly id: string;
  readonly kind: ScheduledEventKind;
  readonly title: string;
  readonly subtitle: string;
  readonly dueDate: string;
  readonly daysUntil: number;
  readonly status: CareDueStatus;
  readonly plantId: string | null;
  readonly locationName: string;
  readonly taskId?: string;
}

export const HEALTH_STATE_LABELS: Record<HealthState, string> = {
  in_good_standing: 'In Good Standing',
  overwatered: 'Overwatered',
  withering: 'Withering',
  pest_infestation: 'Pest Infestation',
  nutritional_deficiency: 'Nutritional Deficiency',
  sunburn: 'Sunburn',
  root_rot: 'Root Rot',
  infected: 'Infected',
  transplant_shock: 'Transplant Shock',
  frostbite: 'Frostbite',
};

export const LIGHT_LEVEL_LABELS: Record<LightLevel, string> = {
  sunny: 'Direct Sun',
  'bright-indirect': 'Bright Indirect',
  filtered: 'Filtered Light',
  'half-shade': 'Half-Shade',
  'full-shade': 'Full Shade',
};

export const HUMIDITY_LEVEL_LABELS: Record<HumidityLevel, string> = {
  low: 'Low (30–40%)',
  medium: 'Medium (45–55%)',
  high: 'High (60–75%+)',
};

export const PROPAGATION_STAGE_ORDER: readonly PropagationStage[] = [
  'cutting',
  'callusing',
  'rooting',
  'ready-to-pot',
  'potted',
];

export const PROPAGATION_STAGE_LABELS: Record<PropagationStage, string> = {
  cutting: 'Fresh Cutting',
  callusing: 'Callusing',
  rooting: 'Rooting',
  'ready-to-pot': 'Ready to Pot',
  potted: 'Potted',
};

export const PROPAGATION_MEDIUM_LABELS: Record<PropagationMedium, string> = {
  water: 'Water Jar',
  'sphagnum-moss': 'Sphagnum Moss',
  perlite: 'Perlite',
  soil: 'Aroid / Propagation Soil',
  leca: 'LECA Clay Pebbles',
};
