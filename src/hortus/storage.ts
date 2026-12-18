import { createStarterHortusState } from './starterData';
import type { HortusState } from './types';

export const HORTUS_STORAGE_KEY = 'hortusfox:nimi:v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function validateHortusState(raw: unknown): HortusState | null {
  if (!isRecord(raw)) return null;
  if (raw.version !== 1) return null;
  if (!Array.isArray(raw.plants) || !Array.isArray(raw.locations)) return null;
  if (!Array.isArray(raw.tasks) || !Array.isArray(raw.propagations)) return null;
  if (!isRecord(raw.settings)) return null;

  return {
    version: 1,
    plants: raw.plants as HortusState['plants'],
    locations: raw.locations as HortusState['locations'],
    tasks: raw.tasks as HortusState['tasks'],
    propagations: raw.propagations as HortusState['propagations'],
    settings: {
      dueSoonDays:
        typeof raw.settings.dueSoonDays === 'number' && Number.isFinite(raw.settings.dueSoonDays)
          ? Math.max(1, Math.min(14, Math.round(raw.settings.dueSoonDays)))
          : 2,
      theme:
        raw.settings.theme === 'light' || raw.settings.theme === 'dark'
          ? raw.settings.theme
          : 'auto',
      hemisphere: raw.settings.hemisphere === 'southern' ? 'southern' : 'northern',
    },
  };
}

export function loadHortusState(): HortusState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createStarterHortusState();
  }
  try {
    const raw = window.localStorage.getItem(HORTUS_STORAGE_KEY);
    if (!raw) {
      const starter = createStarterHortusState();
      saveHortusState(starter);
      return starter;
    }
    const parsed = JSON.parse(raw) as unknown;
    const valid = validateHortusState(parsed);
    if (valid && valid.locations.length > 0) {
      return valid;
    }
  } catch {
    // Fall back to starter state when localStorage is unavailable or corrupt.
  }
  const starter = createStarterHortusState();
  saveHortusState(starter);
  return starter;
}

export function saveHortusState(state: HortusState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(HORTUS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully.
  }
}

export function exportHortusJson(state: HortusState): string {
  return JSON.stringify(state, null, 2);
}

export function importHortusJson(jsonText: string): HortusState | null {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    return validateHortusState(parsed);
  } catch {
    return null;
  }
}

export function resetHortusState(): HortusState {
  const starter = createStarterHortusState();
  saveHortusState(starter);
  return starter;
}
