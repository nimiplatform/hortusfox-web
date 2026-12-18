import type { NimiAppScope, NimiShellElement } from '@nimiplatform/app-shell';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { describe, expect, it, vi } from 'vitest';
import { createStarterHortusState } from '../../hortus/starterData';
import {
  attachHortusPlantsProvider,
  HORTUSFOX_LIST_DUE_CARE_OP,
  HORTUSFOX_PLANTS_DISPLAY_NAME,
  HORTUSFOX_PLANTS_INTEGRATION_ID,
  HORTUSFOX_PLANTS_OPERATIONS,
  selectDueCarePlants,
  serveHortusPlantsScope,
} from '../plants-provider';

const TODAY = '2026-05-15';

describe('io.github.nimiplatform.hortusfox.plants.v1 integration provider', () => {
  it('declares plants.list_due_care with strict read/none/no-cancel contract and valid JSON schemas', () => {
    expect(HORTUSFOX_PLANTS_INTEGRATION_ID).toBe('io.github.nimiplatform.hortusfox.plants.v1');
    expect(HORTUSFOX_PLANTS_DISPLAY_NAME).toBe('HortusFox · Houseplant Care');
    expect(HORTUSFOX_PLANTS_OPERATIONS).toHaveLength(1);

    const op = HORTUSFOX_PLANTS_OPERATIONS[0]!;
    expect(op.name).toBe(HORTUSFOX_LIST_DUE_CARE_OP);
    expect(op.effect).toBe('read');
    expect(op.retryPolicy).toBe('none');
    expect(op.supportsCancel).toBe(false);
    expect(() => JSON.parse(op.inputSchemaJson)).not.toThrow();
    expect(() => JSON.parse(op.outputSchemaJson)).not.toThrow();
  });

  it('filters plants overdue or due for watering/fertilizing within N days', () => {
    const state = createStarterHortusState(TODAY);

    // withinDays: 0 -> overdue + due today (Peace Lily overdue water, Monstera today water, Calathea today water, Rosemary today fertilize)
    const todayOnly = selectDueCarePlants(state, { withinDays: 0 }, TODAY);
    expect(todayOnly.duePlants.map((p) => p.name).sort()).toEqual([
      'Calathea Orbifolia',
      'Monstera Deliciosa',
      'Peace Lily',
      'Rosemary',
    ]);

    const rosemary = todayOnly.duePlants.find((p) => p.name === 'Rosemary')!;
    expect(rosemary.careActionsDue).toEqual(['fertilize']);

    // Watering only, exclude overdue -> strictly the 2 due-today watering plants
    const waterTodayNoOverdue = selectDueCarePlants(
      state,
      { withinDays: 0, careType: 'watering', includeOverdue: false },
      TODAY,
    );
    expect(waterTodayNoOverdue.duePlants.map((p) => p.name).sort()).toEqual([
      'Calathea Orbifolia',
      'Monstera Deliciosa',
    ]);

    // Room filter
    const studyOnly = selectDueCarePlants(
      state,
      { withinDays: 7, locationName: 'Study' },
      TODAY,
    );
    expect(studyOnly.duePlants.every((p) => p.locationName === 'Study')).toBe(true);
    expect(studyOnly.duePlants.some((p) => p.name === 'Calathea Orbifolia')).toBe(true);
  });

  it('registers, serves plants.list_due_care calls, handles errors, and unregisters cleanly on abort', async () => {
    const state = createStarterHortusState(TODAY);
    const controller = new AbortController();
    let pollCount = 0;

    const completedCalls: Array<{ callId: string; resultJson: string; errorCode: string }> = [];

    const provider: NimiAppIntegrationProvider = {
      registerProvider: vi.fn(async (input) => {
        expect(input.integrationId).toBe(HORTUSFOX_PLANTS_INTEGRATION_ID);
        expect(input.displayName).toBe(HORTUSFOX_PLANTS_DISPLAY_NAME);
        return {
          targetRef: 'target-hortus-1',
          integrationId: input.integrationId,
          displayName: input.displayName,
        } as Awaited<ReturnType<NimiAppIntegrationProvider['registerProvider']>>;
      }),
      pollProvider: vi.fn(async () => {
        pollCount += 1;
        if (pollCount === 1) {
          return {
            calls: [
              {
                callId: 'call-1',
                targetRef: 'target-hortus-1',
                operation: HORTUSFOX_LIST_DUE_CARE_OP,
                inputJson: JSON.stringify({ withinDays: 0, careType: 'watering' }),
              },
              {
                callId: 'call-2',
                targetRef: 'target-hortus-1',
                operation: 'plants.unknown_op',
                inputJson: '{}',
              },
            ],
          } as unknown as Awaited<ReturnType<NimiAppIntegrationProvider['pollProvider']>>;
        }
        controller.abort();
        return { calls: [] } as unknown as Awaited<ReturnType<NimiAppIntegrationProvider['pollProvider']>>;
      }),
      completeProvider: vi.fn(async (req) => {
        completedCalls.push({
          callId: req.callId,
          resultJson: req.resultJson,
          errorCode: req.errorCode,
        });
        return { accepted: true } as unknown as Awaited<
          ReturnType<NimiAppIntegrationProvider['completeProvider']>
        >;
      }),
      unregisterProvider: vi.fn(
        async () =>
          ({ unregistered: true }) as unknown as Awaited<
            ReturnType<NimiAppIntegrationProvider['unregisterProvider']>
          >,
      ),
    };

    await serveHortusPlantsScope(provider, () => state, controller.signal, {
      todayIso: () => TODAY,
    });

    expect(provider.registerProvider).toHaveBeenCalledTimes(1);
    expect(completedCalls).toHaveLength(2);
    expect(completedCalls[0]?.errorCode).toBe('');
    const payload = JSON.parse(completedCalls[0]!.resultJson) as {
      duePlants: Array<{ name: string }>;
    };
    expect(payload.duePlants).toHaveLength(3);
    expect(completedCalls[1]?.errorCode).toBe('HORTUSFOX_UNSUPPORTED_OPERATION');
    expect(provider.unregisterProvider).toHaveBeenCalledWith({
      targetRef: 'target-hortus-1',
    });
  });

  it('passively attaches to <nimi-shell> scope changes and unregisters on disconnect', async () => {
    const state = createStarterHortusState(TODAY);
    const shell = new EventTarget() as unknown as NimiShellElement & { scope: NimiAppScope | null };
    shell.scope = null;

    const registerProvider = vi.fn(async () => ({
      targetRef: 'target-passive-1',
      integrationId: HORTUSFOX_PLANTS_INTEGRATION_ID,
      displayName: HORTUSFOX_PLANTS_DISPLAY_NAME,
    }));
    const unregisterProvider = vi.fn(async () => undefined);
    let releasePoll: (() => void) | undefined;
    const pollProvider = vi.fn(
      () =>
        new Promise<{ calls: never[] }>((resolve) => {
          releasePoll = () => resolve({ calls: [] });
        }),
    );

    const detach = attachHortusPlantsProvider({
      shell,
      readState: () => state,
    });

    expect(registerProvider).not.toHaveBeenCalled();

    const scopeController = new AbortController();
    const mockScope = {
      signal: scopeController.signal,
      client: {
        integration: {
          registerProvider,
          pollProvider,
          completeProvider: vi.fn(async () => undefined),
          unregisterProvider,
        },
      },
    } as unknown as NimiAppScope;

    shell.scope = mockScope;
    shell.dispatchEvent(new CustomEvent('nimi:scope-change', { detail: { scope: mockScope } }));

    await vi.waitFor(() => {
      expect(registerProvider).toHaveBeenCalledTimes(1);
    });

    // Simulate transient disconnect: scope becomes null, provider unregisters cleanly
    shell.scope = null;
    shell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );
    if (releasePoll) releasePoll();

    await vi.waitFor(() => {
      expect(unregisterProvider).toHaveBeenCalledWith({ targetRef: 'target-passive-1' });
    });

    detach();
  });
});
