import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NimiAppScope, NimiAppSessionSnapshot, NimiShellElement } from '@nimiplatform/app-shell';
import App from '../../App';
import { streamBotanistAdvice } from '../botanist';
import {
  advanceAccountEpoch,
  createPassiveNimiLifecycleController,
  getAccountEpoch,
  registerActiveNimiOperation,
  setRequireRuntimeOverride,
} from '../runtime';

class FakeNimiShell extends EventTarget {
  snapshot: NimiAppSessionSnapshot | null = null;

  emit(next: NimiAppSessionSnapshot): void {
    this.snapshot = next;
    this.dispatchEvent(new Event('nimi:state-change'));
  }
}

function makeScope(): NimiAppScope {
  const controller = new AbortController();
  return {
    signal: controller.signal,
    client: {} as NimiAppScope['client'],
  } as unknown as NimiAppScope;
}

function makeSnapshot(input: {
  readonly viewKey: string | null;
  readonly signedIn: boolean;
  readonly revoked?: boolean;
  readonly scope?: NimiAppScope | null;
}): NimiAppSessionSnapshot {
  const revoked = input.revoked === true;
  return {
    revoked,
    identity: input.signedIn && input.viewKey
      ? { status: 'signed-in', viewKey: input.viewKey, accountId: input.viewKey }
      : { status: 'signed-out' },
    view:
      input.viewKey && input.scope
        ? { viewKey: input.viewKey, scope: input.scope }
        : null,
    issue: revoked ? { reasonCode: 'SESSION_REVOKED' } : undefined,
  } as unknown as NimiAppSessionSnapshot;
}

describe('HortusFox App Shell 0.28.0 lifecycle, AI cancellation guard, and honest startup', () => {
  afterEach(() => {
    setRequireRuntimeOverride(null);
    delete window.hortusfoxNimiHost;
  });

  it('preserves session on transient disconnect (view === null) and clears fail-closed on account switch or revocation', () => {
    const shell = new FakeNimiShell();
    const onCleared = vi.fn();
    const onTransient = vi.fn();
    const onRevoked = vi.fn();
    const cancelSpy = vi.fn();
    registerActiveNimiOperation(cancelSpy);

    const controller = createPassiveNimiLifecycleController({
      shell: shell as unknown as NimiShellElement,
      onAccountSessionCleared: onCleared,
      onTransientDisconnect: onTransient,
      onRevoked,
    });

    const scopeA = makeScope();
    const epochStart = getAccountEpoch();
    shell.emit(makeSnapshot({ viewKey: 'acct-a', signedIn: true, scope: scopeA }));
    expect(controller.getCurrentViewKey()).toBe('acct-a');

    // Transient disconnect: view becomes null while NOT revoked and still signed-in
    shell.emit(makeSnapshot({ viewKey: 'acct-a', signedIn: true, scope: null }));
    expect(onTransient).toHaveBeenCalledTimes(1);
    expect(onCleared).not.toHaveBeenCalled();
    expect(getAccountEpoch()).toBe(epochStart);
    expect(cancelSpy).toHaveBeenCalledTimes(1);

    // Reconnect same account -> no account clear
    const scopeA2 = makeScope();
    shell.emit(makeSnapshot({ viewKey: 'acct-a', signedIn: true, scope: scopeA2 }));
    expect(onCleared).not.toHaveBeenCalled();
    expect(getAccountEpoch()).toBe(epochStart);

    // Account switch to acct-b -> advances epoch and clears private state
    const scopeB = makeScope();
    shell.emit(makeSnapshot({ viewKey: 'acct-b', signedIn: true, scope: scopeB }));
    expect(onCleared).toHaveBeenCalledWith('account-switch');
    expect(getAccountEpoch()).toBe(epochStart + 1);

    // Revocation -> advances epoch, latches revocation, fires revoked callback
    shell.emit(makeSnapshot({ viewKey: 'acct-b', signedIn: true, revoked: true, scope: null }));
    expect(controller.isRevocationLatched()).toBe(true);
    expect(onCleared).toHaveBeenCalledWith('revoked');
    expect(onRevoked).toHaveBeenCalledWith('SESSION_REVOKED');
    expect(getAccountEpoch()).toBe(epochStart + 2);

    controller.dispose();
  });

  it('cancels in-flight AI Plant Care Advisor stream immediately when accountEpoch advances', async () => {
    const cancelStream = vi.fn();
    const abortCtrl = new AbortController();

    async function* fakeStream() {
      yield { type: 'delta', text: 'Check soil moisture' };
      advanceAccountEpoch();
      yield { type: 'delta', text: ' should be discarded' };
      yield { type: 'completed' };
    }

    const iterable = Object.assign(fakeStream(), { cancel: cancelStream });

    const res = await streamBotanistAdvice({
      prompt: 'Diagnose yellow lower leaves',
      snapshot: null,
      selectedPlant: { id: 1, name: 'Ficus Elastica', location: 1 },
      plantLogs: [],
      requireRuntimeFn: async () =>
        ({
          ok: true,
          scope: {
            signal: abortCtrl.signal,
            client: {
              ai: {
                text: {
                  streamTurn: async () => iterable,
                },
              },
            },
          },
        }) as unknown as Awaited<ReturnType<NonNullable<Parameters<typeof streamBotanistAdvice>[0]['requireRuntimeFn']>>>,
    });

    expect(res.status).toBe('canceled');
    expect(cancelStream).toHaveBeenCalledTimes(1);
  });

  it('starts honestly disconnected with Connect HortusFox Server form and zero starter demo plants', async () => {
    render(<App />);
    expect(await screen.findByText('Connect HortusFox Server')).toBeInTheDocument();
    expect(screen.queryByText(/Monstera Deliciosa/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Fiddle Leaf Fig/i)).not.toBeInTheDocument();
  });
});
