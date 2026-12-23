import { useState } from 'react';
import { CheckCircle2, KeyRound, Leaf, Loader2, Server, ShieldCheck } from 'lucide-react';
import type {
  HortusFoxConnectionInfo,
  HortusFoxConnectionTestResult,
  HortusFoxReconnectHint,
} from '../hortusfox/types';

interface ConnectHortusFoxViewProps {
  readonly reconnectHint: HortusFoxReconnectHint | null;
  readonly onConnected: (profile: HortusFoxConnectionInfo) => void;
}

export function ConnectHortusFoxView({
  reconnectHint,
  onConnected,
}: ConnectHortusFoxViewProps) {
  const [serverUrl, setServerUrl] = useState(
    reconnectHint?.serverUrl ?? 'http://127.0.0.1:8080',
  );
  const [apiKey, setApiKey] = useState('');
  const [label, setLabel] = useState(reconnectHint?.label ?? '');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<HortusFoxConnectionTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const host = window.hortusfoxNimiHost;

  const handleTest = async () => {
    if (!host) {
      setError('HortusFox Electron host bridge is unavailable.');
      return;
    }
    setTesting(true);
    setError(null);
    setTestResult(null);
    try {
      const res = await host.testConnection({
        serverUrl: serverUrl.trim(),
        apiKey: apiKey.trim(),
      });
      setTestResult(res);
      if (!res.ok) setError(res.error ?? 'Connection test failed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!host) {
      setError('HortusFox Electron host bridge is unavailable.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await host.saveConnection({
        serverUrl: serverUrl.trim(),
        apiKey: apiKey.trim(),
        label: label.trim() || undefined,
      });
      setApiKey('');
      onConnected(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save HortusFox connection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 dark:bg-[#090d16]">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400">
            <Leaf className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Connect HortusFox Server
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Native REST API Companion for your self-hosted HortusFox workspace
            </p>
          </div>
        </div>

        {reconnectHint && (
          <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            Re-enter your API key for <strong>{reconnectHint.serverUrl}</strong> (
            {reconnectHint.reason}).
          </div>
        )}

        <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="hf-url"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <Server className="h-3.5 w-3.5" />
              <span>HortusFox Server URL</span>
            </label>
            <input
              id="hf-url"
              type="url"
              required
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="http://127.0.0.1:8080"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label
              htmlFor="hf-key"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>HortusFox API Key</span>
            </label>
            <input
              id="hf-key"
              type="password"
              required
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Enter API token from HortusFox Admin -> API Keys"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label
              htmlFor="hf-label"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Garden Label (optional)
            </label>
            <input
              id="hf-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Home Greenhouse"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          {testResult?.ok && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Connected (HTTP {testResult.statusCode}) · {testResult.locationCount ?? 0} room(s) ·{' '}
                {testResult.plantCount ?? 0} plant(s)
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={testing || saving || !serverUrl.trim() || !apiKey.trim()}
              onClick={() => void handleTest()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Test Connection</span>
            </button>
            <button
              type="submit"
              disabled={saving || testing || !serverUrl.trim() || !apiKey.trim()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Connect &amp; Encrypt Key</span>
            </button>
          </div>
        </form>

        <div className="mt-5 flex items-start gap-2 rounded-2xl bg-slate-100 p-3 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            API keys are encrypted in Electron <code>safeStorage</code> and injected strictly inside
            <code>POST</code> form bodies (never URL query strings). Destructive removals and admin
            endpoints are blocked fail-closed until explicitly unlocked.
          </span>
        </div>
      </div>
    </div>
  );
}
