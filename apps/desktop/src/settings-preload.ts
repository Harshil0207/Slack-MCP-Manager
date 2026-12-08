import { contextBridge, ipcRenderer } from 'electron';

export interface SettingsValues {
  clientId: string;
  clientSecret: string; // empty string = keep the stored secret
  redirectUri: string;
}

contextBridge.exposeInMainWorld('settingsApi', {
  load: () => ipcRenderer.invoke('settings:load'),
  save: (values: SettingsValues) => ipcRenderer.invoke('settings:save', values),
  cancel: () => ipcRenderer.invoke('settings:cancel'),
});
