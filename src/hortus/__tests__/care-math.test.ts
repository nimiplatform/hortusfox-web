import { describe, expect, it } from 'vitest';
import {
  addCareTask,
  addGrowthJournalEntry,
  addPlantToCollection,
  advancePropagationStage,
  buildScheduledCareEvents,
  classifyCareDueStatus,
  computeAllPlantSchedules,
  computeCollectionSummary,
  computeNextFertilizingDate,
  computeNextWateringDate,
  potPropagationAsPlant,
  recordPlantCareAction,
  toggleCareTaskDone,
  waterAllDuePlants,
} from '../careMath';
import { createStarterHortusState } from '../starterData';
import { exportHortusJson, importHortusJson } from '../storage';

const TODAY = '2026-05-15';

describe('HortusFox watering, fertilizing, and care schedule math', () => {
  it('seeds starter houseplants with 2 plants due for watering today and 1 overdue', () => {
    const state = createStarterHortusState(TODAY);
    const schedules = computeAllPlantSchedules(state, TODAY);
    const summary = computeCollectionSummary(
      schedules,
      state.tasks,
      state.propagations,
      TODAY,
    );

    expect(state.plants).toHaveLength(6);
    expect(summary.dueTodayWateringCount).toBe(2);
    expect(summary.overdueWateringCount).toBe(1);
    expect(summary.dueForWateringCount).toBe(3);
    expect(summary.dueForFertilizingCount).toBe(1);
    expect(summary.needsAttentionCount).toBe(1);

    const dueTodayNames = schedules
      .filter((r) => r.wateringStatus === 'due-today')
      .map((r) => r.plant.name)
      .sort();
    expect(dueTodayNames).toEqual(['Calathea Orbifolia', 'Monstera Deliciosa']);
  });

  it('computes next watering and fertilizing dates accurately across intervals', () => {
    const state = createStarterHortusState(TODAY);
    const monstera = state.plants.find((p) => p.id === 'plant-monstera')!;
    const rosemary = state.plants.find((p) => p.id === 'plant-rosemary')!;

    expect(computeNextWateringDate(monstera)).toBe(TODAY);
    expect(computeNextFertilizingDate(monstera)).toBe('2026-05-29');
    expect(computeNextFertilizingDate(rosemary)).toBe(TODAY);

    expect(classifyCareDueStatus(-2, 2)).toBe('overdue');
    expect(classifyCareDueStatus(0, 2)).toBe('due-today');
    expect(classifyCareDueStatus(2, 2)).toBe('due-soon');
    expect(classifyCareDueStatus(5, 2)).toBe('ok');
    expect(classifyCareDueStatus(null, 2)).toBe('unscheduled');
  });

  it('advances next-due dates and appends care history on 1-click Water, Fertilize, and Repot', () => {
    const initial = createStarterHortusState(TODAY);
    const monsteraBefore = initial.plants.find((p) => p.id === 'plant-monstera')!;
    const initialLogCount = monsteraBefore.careLogs.length;

    const afterWater = recordPlantCareAction(initial, 'plant-monstera', 'water', undefined, TODAY);
    const monsteraWatered = afterWater.plants.find((p) => p.id === 'plant-monstera')!;
    expect(monsteraWatered.lastWateredDate).toBe(TODAY);
    expect(computeNextWateringDate(monsteraWatered)).toBe('2026-05-22');
    expect(monsteraWatered.careLogs).toHaveLength(initialLogCount + 1);
    expect(monsteraWatered.careLogs[0]?.type).toBe('water');

    const afterFert = recordPlantCareAction(afterWater, 'plant-monstera', 'fertilize', undefined, TODAY);
    const monsteraFed = afterFert.plants.find((p) => p.id === 'plant-monstera')!;
    expect(monsteraFed.lastFertilizedDate).toBe(TODAY);
    expect(computeNextFertilizingDate(monsteraFed)).toBe('2026-06-12');
    expect(monsteraFed.careLogs[0]?.type).toBe('fertilize');

    const afterRepot = recordPlantCareAction(afterFert, 'plant-monstera', 'repot', 'Up-potted to 24 cm terracotta', TODAY);
    const monsteraRepotted = afterRepot.plants.find((p) => p.id === 'plant-monstera')!;
    expect(monsteraRepotted.lastRepottedDate).toBe(TODAY);
    expect(monsteraRepotted.careLogs[0]?.note).toContain('24 cm terracotta');
  });

  it('waters all overdue and due-today plants in one batch action', () => {
    const initial = createStarterHortusState(TODAY);
    const { state: next, wateredCount } = waterAllDuePlants(initial, TODAY);

    expect(wateredCount).toBe(3);
    const schedules = computeAllPlantSchedules(next, TODAY);
    const remainingDue = schedules.filter((r) => r.isDueForWatering);
    expect(remainingDue).toHaveLength(0);
  });

  it('builds Overdue, Due Today, and Upcoming calendar queues and auto-queues recurring tasks', () => {
    let state = createStarterHortusState(TODAY);
    const queue = buildScheduledCareEvents(state, TODAY, 14);

    expect(queue.overdue.length).toBeGreaterThanOrEqual(2);
    expect(queue.dueToday.length).toBeGreaterThanOrEqual(3);
    expect(queue.upcoming.length).toBeGreaterThan(0);

    state = addCareTask(
      state,
      {
        title: 'Mist fern fronds',
        dueDate: TODAY,
        recurringDays: 7,
        category: 'seasonal',
      },
      TODAY,
    );
    const createdTask = state.tasks[0]!;
    const completed = toggleCareTaskDone(state, createdTask.id, TODAY);
    const nextRecurring = completed.tasks.find(
      (t) => t.title === 'Mist fern fronds' && !t.done,
    );
    expect(nextRecurring).toBeDefined();
    expect(nextRecurring?.dueDate).toBe('2026-05-22');
  });

  it('tracks growth photo/note entries and promotes rooted propagations into My Plants', () => {
    let state = createStarterHortusState(TODAY);
    state = addGrowthJournalEntry(
      state,
      'plant-calathea',
      {
        note: 'Two fresh rolled shoots emerging from crown.',
        heightCm: 41.5,
        leafCount: 16,
      },
      TODAY,
    );
    const calathea = state.plants.find((p) => p.id === 'plant-calathea')!;
    expect(calathea.careLogs[0]?.heightCm).toBe(41.5);
    expect(calathea.careLogs[0]?.leafCount).toBe(16);

    const advanced = advancePropagationStage(state, 'prop-pothos-1', TODAY);
    const pothosProp = advanced.propagations.find((p) => p.id === 'prop-pothos-1')!;
    expect(pothosProp.stage).toBe('ready-to-pot');

    const { state: pottedState, plant } = potPropagationAsPlant(advanced, 'prop-monstera-1', TODAY);
    expect(plant).not.toBeNull();
    expect(pottedState.plants).toHaveLength(state.plants.length + 1);
    const markedProp = pottedState.propagations.find((p) => p.id === 'prop-monstera-1')!;
    expect(markedProp.stage).toBe('potted');
    expect(markedProp.pottedPlantId).toBe(plant?.id);

    const added = addPlantToCollection(
      pottedState,
      { name: 'Boston Fern', wateringIntervalDays: 4 },
      TODAY,
    );
    expect(added.plant.illustration).toBe('fern');

    const roundTripped = importHortusJson(exportHortusJson(added.state));
    expect(roundTripped?.plants).toHaveLength(added.state.plants.length);
  });
});
