export interface HortusFoxConnectionInfo {
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly proxyBaseUrl: string;
  readonly label: string;
  readonly hasApiKey: true;
  readonly updatedAt: string;
  readonly sessionOnly: boolean;
}

export interface HortusFoxReconnectHint {
  readonly serverUrl: string;
  readonly label: string;
  readonly reason:
    | 'legacy-plaintext-purged'
    | 'encryption-unavailable'
    | 'session-only-reconnect';
}

export interface HortusFoxSafetyState {
  readonly destructiveUnlocked: boolean;
}

export interface HortusFoxConnectionTestResult {
  readonly ok: boolean;
  readonly statusCode: number;
  readonly serverUrl?: string;
  readonly serverOrigin?: string;
  readonly locationCount?: number;
  readonly plantCount?: number;
  readonly error?: string;
}

export interface HortusFoxHostBridge {
  readonly getConnection: () => Promise<HortusFoxConnectionInfo | null>;
  readonly getReconnectHint: () => Promise<HortusFoxReconnectHint | null>;
  readonly getSafetyState: () => Promise<HortusFoxSafetyState>;
  readonly setDestructiveUnlocked: (unlocked: boolean) => Promise<HortusFoxSafetyState>;
  readonly testConnection: (input: {
    readonly serverUrl: string;
    readonly apiKey: string;
  }) => Promise<HortusFoxConnectionTestResult>;
  readonly saveConnection: (input: {
    readonly serverUrl: string;
    readonly apiKey: string;
    readonly label?: string;
  }) => Promise<HortusFoxConnectionInfo>;
  readonly disconnect: () => Promise<{ readonly ok: boolean }>;
}

export interface HortusFoxLocation {
  readonly id: number;
  readonly name: string;
  readonly active?: number | boolean;
  readonly plant_count?: number;
}

export interface HortusFoxPlant {
  readonly id: number;
  readonly name: string;
  readonly scientific_name?: string | null;
  readonly location?: number | null;
  readonly last_watered?: string | null;
  readonly last_repotted?: string | null;
  readonly last_fertilised?: string | null;
  readonly notes?: string | null;
  readonly health_state?: string | null;
  readonly tags?: string | null;
}

export interface HortusFoxPlantLogEntry {
  readonly id: number;
  readonly plant: number;
  readonly content: string;
  readonly created_at?: string | null;
}

export interface HortusFoxTask {
  readonly id: number;
  readonly title: string;
  readonly description?: string | null;
  readonly due_date?: string | null;
  readonly done?: number | boolean;
  readonly plant_id?: number | null;
}

export interface HortusFoxInventoryItem {
  readonly id: number;
  readonly name: string;
  readonly description?: string | null;
  readonly amount: number;
  readonly group_ident?: string | null;
}

export interface HortusFoxLiveSnapshot {
  readonly locations: readonly HortusFoxLocation[];
  readonly plants: readonly HortusFoxPlant[];
  readonly tasks: readonly HortusFoxTask[];
  readonly inventory: readonly HortusFoxInventoryItem[];
  readonly syncedAtIso: string;
}
