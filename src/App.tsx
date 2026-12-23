import { useCallback, useEffect, useState } from 'react';
import { AiBotanistDrawer } from './components/AiBotanistDrawer';
import { ConnectHortusFoxView } from './components/ConnectHortusFoxView';
import { HortusFoxDashboard } from './components/HortusFoxDashboard';
import { fetchHortusFoxSnapshot } from './hortusfox/api';
import type {
  HortusFoxConnectionInfo,
  HortusFoxLiveSnapshot,
  HortusFoxPlant,
  HortusFoxPlantLogEntry,
  HortusFoxReconnectHint,
} from './hortusfox/types';
import { createPassiveNimiLifecycleController } from './nimi/runtime';

export function App() {
  const [connection, setConnection] = useState<HortusFoxConnectionInfo | null>(null);
  const [reconnectHint, setReconnectHint] = useState<HortusFoxReconnectHint | null>(null);
  const [snapshot, setSnapshot] = useState<HortusFoxLiveSnapshot | null>(null);
  const [destructiveUnlocked, setDestructiveUnlocked] = useState(false);
  const [booting, setBooting] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiDrawer, setAiDrawer] = useState<{
    open: boolean;
    plant: HortusFoxPlant | null;
    logs: readonly HortusFoxPlantLogEntry[];
  }>({ open: false, plant: null, logs: [] });

  const refreshLive = useCallback(
    async (conn: HortusFoxConnectionInfo, locationId?: number | null) => {
      setLoading(true);
      setError(null);
      try {
        const next = await fetchHortusFoxSnapshot(conn.proxyBaseUrl, locationId);
        setSnapshot(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load HortusFox workspace.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const lifecycle = createPassiveNimiLifecycleController({
      onAccountSessionCleared: () => {
        setAiDrawer({ open: false, plant: null, logs: [] });
        setDestructiveUnlocked(false);
        setConnection(null);
        setSnapshot(null);
      },
    });
    return () => lifecycle.dispose();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const host = window.hortusfoxNimiHost;
    if (!host) {
      setBooting(false);
      return;
    }
    void Promise.all([host.getConnection(), host.getReconnectHint(), host.getSafetyState()])
      .then(([conn, hint, safety]) => {
        if (cancelled) return;
        setConnection(conn);
        setReconnectHint(hint);
        setDestructiveUnlocked(safety.destructiveUnlocked === true);
        if (conn) void refreshLive(conn);
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshLive]);

  const handleToggleDestructive = async (next: boolean) => {
    const host = window.hortusfoxNimiHost;
    if (!host) return;
    const res = await host.setDestructiveUnlocked(next);
    setDestructiveUnlocked(res.destructiveUnlocked === true);
  };

  const handleDisconnect = async () => {
    await window.hortusfoxNimiHost?.disconnect();
    setConnection(null);
    setSnapshot(null);
    setDestructiveUnlocked(false);
    setAiDrawer({ open: false, plant: null, logs: [] });
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs text-slate-500 dark:bg-[#090d16]">
        Loading HortusFox Companion…
      </div>
    );
  }

  if (!connection) {
    return (
      <ConnectHortusFoxView
        reconnectHint={reconnectHint}
        onConnected={(profile) => {
          setConnection(profile);
          setReconnectHint(null);
          setDestructiveUnlocked(false);
          void refreshLive(profile);
        }}
      />
    );
  }

  return (
    <>
      <HortusFoxDashboard
        connection={connection}
        snapshot={snapshot}
        loading={loading}
        error={error}
        destructiveUnlocked={destructiveUnlocked}
        onRefresh={async (locationId) => {
          await refreshLive(connection, locationId);
        }}
        onToggleDestructiveUnlock={handleToggleDestructive}
        onDisconnect={handleDisconnect}
        onOpenBotanist={(plant, logs) => setAiDrawer({ open: true, plant, logs })}
      />
      {aiDrawer.open && (
        <AiBotanistDrawer
          snapshot={snapshot}
          selectedPlant={aiDrawer.plant}
          plantLogs={aiDrawer.logs}
          serverOrigin={connection.serverOrigin}
          onClose={() => setAiDrawer((prev) => ({ ...prev, open: false }))}
        />
      )}
    </>
  );
}

export default App;
