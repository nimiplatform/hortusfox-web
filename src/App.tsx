import { useEffect, useMemo, useRef, useState } from 'react';
import { AddPlantModal } from './components/AddPlantModal';
import { AiBotanistDrawer, type BotanistTab } from './components/AiBotanistDrawer';
import { CareCalendarView } from './components/CareCalendarView';
import { LocationsPropagationView } from './components/LocationsPropagationView';
import { PlantDetailModal } from './components/PlantDetailModal';
import { PlantsGridView } from './components/PlantsGridView';
import { TopNav, type HortusTab } from './components/TopNav';
import {
  addCareTask,
  addGrowthJournalEntry,
  addLocation,
  addPlantToCollection,
  addPropagationEntry,
  advancePropagationStage,
  computeAllPlantSchedules,
  computeCollectionSummary,
  deleteCareTask,
  deleteLocation,
  deletePlantFromCollection,
  deletePropagation,
  getTodayIso,
  potPropagationAsPlant,
  recordPlantCareAction,
  toggleCareTaskDone,
  updatePlantDetails,
  updatePlantHealthState,
  waterAllDuePlants,
  type AddPlantInput,
} from './hortus/careMath';
import {
  exportHortusJson,
  importHortusJson,
  loadHortusState,
  resetHortusState,
  saveHortusState,
} from './hortus/storage';
import type {
  CareActionType,
  HealthState,
  HortusState,
  Plant,
} from './hortus/types';
import type { SeasonalAdjustment } from './nimi/botanist';
import { attachHortusPlantsProvider } from './nimi/plants-provider';
import {
  abortAllActiveNimiOperations,
  startPassiveNimiLifecycleObserver,
} from './nimi/runtime';

export interface AppProps {
  readonly initialState?: HortusState;
  readonly todayIso?: string;
}

export function App({ initialState, todayIso }: AppProps = {}) {
  const [state, setState] = useState<HortusState>(() => initialState ?? loadHortusState());
  const [activeTab, setActiveTab] = useState<HortusTab>('plants');
  const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
  const [roomJumpLocationId, setRoomJumpLocationId] = useState<string>('');
  const [addPlantOpen, setAddPlantOpen] = useState(false);
  const [botanistOpen, setBotanistOpen] = useState(false);
  const [botanistTab, setBotanistTab] = useState<BotanistTab>('doctor');
  const [botanistPlantId, setBotanistPlantId] = useState<string | null>(null);
  const [toast, setToast] = useState<string>('');

  const stateRef = useRef<HortusState>(state);
  stateRef.current = state;

  const effectiveToday = todayIso ?? getTodayIso();

  // Persist to localStorage on changes
  useEffect(() => {
    saveHortusState(state);
  }, [state]);

  // Apply light/dark/auto theme cleanly
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark =
        typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldBeDark =
        state.settings.theme === 'dark'
        || (state.settings.theme === 'auto' && prefersDark);
      root.classList.toggle('dark', shouldBeDark);
    };
    apply();

    if (
      state.settings.theme === 'auto'
      && typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
    ) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    return undefined;
  }, [state.settings.theme]);

  // Passive Nimi lifecycle observer + passive cross-app plants provider
  useEffect(() => {
    const stopLifecycle = startPassiveNimiLifecycleObserver();
    const stopProvider = attachHortusPlantsProvider({
      readState: () => stateRef.current,
    });
    return () => {
      abortAllActiveNimiOperations();
      stopProvider();
      stopLifecycle();
    };
  }, []);

  // Auto-dismiss transient feedback toast
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const schedules = useMemo(
    () => computeAllPlantSchedules(state, effectiveToday),
    [state, effectiveToday],
  );

  const summary = useMemo(
    () =>
      computeCollectionSummary(
        schedules,
        state.tasks,
        state.propagations,
        effectiveToday,
      ),
    [schedules, state.tasks, state.propagations, effectiveToday],
  );

  const selectedPlantRow = useMemo(
    () => schedules.find((r) => r.plant.id === selectedPlantId) ?? null,
    [schedules, selectedPlantId],
  );

  const showNotice = (msg: string) => {
    setToast(msg);
  };

  const handleQuickCare = (plantId: string, action: CareActionType) => {
    const plant = state.plants.find((p) => p.id === plantId);
    setState((prev) =>
      recordPlantCareAction(prev, plantId, action, undefined, effectiveToday),
    );
    if (plant) {
      const verb =
        action === 'water'
          ? 'Watered'
          : action === 'fertilize'
            ? 'Fertilized'
            : action === 'repot'
              ? 'Repotted'
              : action === 'prune'
                ? 'Pruned'
                : 'Misted';
      showNotice(`${verb} ${plant.name} — schedule updated.`);
    }
  };

  const handleWaterAllDue = () => {
    const res = waterAllDuePlants(state, effectiveToday);
    if (res.wateredCount > 0) {
      setState(res.state);
      showNotice(
        `Watered ${res.wateredCount} due plant${res.wateredCount === 1 ? '' : 's'}.`,
      );
    }
  };

  const handleAddPlant = (input: AddPlantInput) => {
    const added = addPlantToCollection(state, input, effectiveToday);
    setState(added.state);
    showNotice(`Added ${added.plant.name} to My Plants.`);
  };

  const handleUpdatePlant = (
    plantId: string,
    patch: Partial<Omit<Plant, 'id' | 'careLogs'>>,
  ) => {
    setState((prev) => updatePlantDetails(prev, plantId, patch));
  };

  const handleUpdateHealth = (plantId: string, healthState: HealthState) => {
    setState((prev) =>
      updatePlantHealthState(prev, plantId, healthState, undefined, effectiveToday),
    );
  };

  const handleApplyDiagnosis = (
    plantId: string,
    healthState: HealthState,
    summaryNote: string,
    wateringIntervalDays?: number | null,
  ) => {
    setState((prev) => {
      let next = updatePlantHealthState(
        prev,
        plantId,
        healthState,
        summaryNote,
        effectiveToday,
      );
      if (wateringIntervalDays && wateringIntervalDays > 0) {
        next = updatePlantDetails(next, plantId, { wateringIntervalDays });
      }
      return next;
    });
    showNotice('Applied AI Botanist diagnosis to plant care log.');
  };

  const handleApplySeasonalAdjustment = (adj: SeasonalAdjustment) => {
    if (!adj.plantId) return;
    setState((prev) =>
      updatePlantDetails(prev, adj.plantId!, {
        ...(adj.recommendedWateringDays !== null
          ? { wateringIntervalDays: adj.recommendedWateringDays }
          : {}),
        ...(adj.recommendedFertilizingDays !== null
          ? { fertilizingIntervalDays: adj.recommendedFertilizingDays }
          : {}),
      }),
    );
    showNotice(`Updated seasonal schedule for ${adj.plantName}.`);
  };

  const handleAddSeasonalTask = (adj: SeasonalAdjustment) => {
    setState((prev) =>
      addCareTask(
        prev,
        {
          title: adj.actionTaskTitle,
          description: `${adj.lightAdvice} — ${adj.rationale}`,
          plantId: adj.plantId,
          dueDate: effectiveToday,
          category: 'seasonal',
        },
        effectiveToday,
      ),
    );
    showNotice(`Added seasonal care task for ${adj.plantName}.`);
  };

  const handleCycleTheme = () => {
    setState((prev) => {
      const order: readonly HortusState['settings']['theme'][] = ['auto', 'light', 'dark'];
      const idx = order.indexOf(prev.settings.theme);
      const nextTheme = order[(idx + 1) % order.length]!;
      return {
        ...prev,
        settings: { ...prev.settings, theme: nextTheme },
      };
    });
  };

  const handleExportBackup = () => {
    const json = exportHortusJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hortusfox-backup-${effectiveToday}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (jsonText: string): boolean => {
    const parsed = importHortusJson(jsonText);
    if (!parsed) return false;
    setState(parsed);
    setSelectedPlantId(null);
    return true;
  };

  const dueCareBadge =
    summary.dueForWateringCount + summary.dueForFertilizingCount + summary.overdueTasksCount;

  return (
    <div className="min-h-screen pb-14">
      <TopNav
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'plants') setRoomJumpLocationId('');
        }}
        dueCareCount={dueCareBadge}
        activePropagationsCount={summary.activePropagationsCount}
        theme={state.settings.theme}
        onCycleTheme={handleCycleTheme}
        onOpenAddPlant={() => setAddPlantOpen(true)}
        onOpenBotanist={() => {
          setBotanistPlantId(selectedPlantId);
          setBotanistOpen(true);
        }}
      />

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {activeTab === 'plants' && (
          <PlantsGridView
            rows={schedules}
            locations={state.locations}
            summary={summary}
            initialLocationId={roomJumpLocationId}
            onClearInitialLocation={() => setRoomJumpLocationId('')}
            onQuickCare={handleQuickCare}
            onWaterAllDue={handleWaterAllDue}
            onSelectPlant={(id) => setSelectedPlantId(id)}
            onOpenAddPlant={() => setAddPlantOpen(true)}
            onDiagnosePlant={(id) => {
              setBotanistPlantId(id);
              setBotanistTab('doctor');
              setBotanistOpen(true);
            }}
          />
        )}

        {activeTab === 'calendar' && (
          <CareCalendarView
            state={state}
            todayIso={effectiveToday}
            onQuickCare={handleQuickCare}
            onToggleTask={(taskId) =>
              setState((prev) => toggleCareTaskDone(prev, taskId, effectiveToday))
            }
            onAddTask={(input) => {
              setState((prev) => addCareTask(prev, input, effectiveToday));
              showNotice(`Added care task: ${input.title}`);
            }}
            onDeleteTask={(taskId) =>
              setState((prev) => deleteCareTask(prev, taskId))
            }
            onSelectPlant={(id) => setSelectedPlantId(id)}
          />
        )}

        {activeTab === 'locations' && (
          <LocationsPropagationView
            state={state}
            schedules={schedules}
            onOpenLocationInGrid={(locId) => {
              setRoomJumpLocationId(locId);
              setActiveTab('plants');
            }}
            onAddLocation={(input) => {
              setState((prev) => addLocation(prev, input));
              showNotice(`Added room: ${input.name}`);
            }}
            onDeleteLocation={(locId) =>
              setState((prev) => deleteLocation(prev, locId))
            }
            onAddPropagation={(input) => {
              setState((prev) => addPropagationEntry(prev, input, effectiveToday));
              showNotice('Started new propagation cutting.');
            }}
            onAdvancePropagation={(propId) => {
              setState((prev) => advancePropagationStage(prev, propId, effectiveToday));
              showNotice('Advanced propagation stage.');
            }}
            onPotPropagation={(propId) => {
              const res = potPropagationAsPlant(state, propId, effectiveToday);
              setState(res.state);
              if (res.plant) {
                showNotice(`Potted ${res.plant.name} into My Plants!`);
              }
            }}
            onDeletePropagation={(propId) =>
              setState((prev) => deletePropagation(prev, propId))
            }
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetStarter={() => {
              setState(resetHortusState());
              setSelectedPlantId(null);
            }}
          />
        )}
      </main>

      {/* Modals & On-Demand Drawers */}
      <AddPlantModal
        open={addPlantOpen}
        locations={state.locations}
        onClose={() => setAddPlantOpen(false)}
        onAdd={handleAddPlant}
        onOpenAiParser={() => {
          setBotanistTab('parser');
          setBotanistOpen(true);
        }}
      />

      <PlantDetailModal
        row={selectedPlantRow}
        locations={state.locations}
        onClose={() => setSelectedPlantId(null)}
        onQuickCare={handleQuickCare}
        onUpdatePlant={handleUpdatePlant}
        onUpdateHealth={handleUpdateHealth}
        onAddGrowthEntry={(plantId, entry) => {
          setState((prev) =>
            addGrowthJournalEntry(prev, plantId, entry, effectiveToday),
          );
          showNotice('Saved growth journal entry.');
        }}
        onDeletePlant={(plantId) => {
          setState((prev) => deletePlantFromCollection(prev, plantId));
          showNotice('Removed plant from collection.');
        }}
        onAskBotanist={(plantId) => {
          setBotanistPlantId(plantId);
          setBotanistTab('doctor');
          setBotanistOpen(true);
        }}
      />

      <AiBotanistDrawer
        open={botanistOpen}
        tab={botanistTab}
        initialPlantId={botanistPlantId}
        onChangeTab={setBotanistTab}
        onClose={() => setBotanistOpen(false)}
        state={state}
        schedules={schedules}
        onApplyDiagnosis={handleApplyDiagnosis}
        onApplySeasonalAdjustment={handleApplySeasonalAdjustment}
        onAddSeasonalTask={handleAddSeasonalTask}
        onAddParsedPlant={handleAddPlant}
      />

      {/* Non-intrusive local action toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="hortus-toast"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-lg"
          style={{ backgroundColor: 'var(--hf-brand)' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
