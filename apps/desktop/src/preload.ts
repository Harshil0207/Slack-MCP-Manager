import { contextBridge } from 'electron';

const apiArg = process.argv.find((a) => a.startsWith('--slack-mcp-api='));

contextBridge.exposeInMainWorld('desktopEnv', {
  platform: process.platform,
  isElectron: true,
  // The backend port is chosen at launch (the default may be taken by another program).
  apiBase: apiArg ? apiArg.slice('--slack-mcp-api='.length) : undefined,
});
