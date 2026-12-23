import { contextBridge, ipcRenderer } from 'electron';
import { installNimiElectronRuntimeBridge } from '@nimiplatform/kit/shell/electron/preload-cjs';

installNimiElectronRuntimeBridge({ contextBridge, ipcRenderer });

contextBridge.exposeInMainWorld('hortusfoxNimiHost', {
  getConnection: () => ipcRenderer.invoke('hortusfox:get-connection'),
  getReconnectHint: () => ipcRenderer.invoke('hortusfox:get-reconnect-hint'),
  getSafetyState: () => ipcRenderer.invoke('hortusfox:get-safety-state'),
  setDestructiveUnlocked: (unlocked: boolean) =>
    ipcRenderer.invoke('hortusfox:set-destructive-unlocked', { unlocked }),
  testConnection: (input: { serverUrl: string; apiKey: string }) =>
    ipcRenderer.invoke('hortusfox:test-connection', input),
  saveConnection: (input: { serverUrl: string; apiKey: string; label?: string }) =>
    ipcRenderer.invoke('hortusfox:save-connection', input),
  disconnect: () => ipcRenderer.invoke('hortusfox:disconnect'),
});
