import { app, BrowserWindow, shell } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';

const BACKEND_PORT = Number(process.env.BACKEND_PORT ?? 4000);
const FRONTEND_PORT = Number(process.env.FRONTEND_PORT ?? 3000);
const DASHBOARD_URL =
  process.env.DESKTOP_DASHBOARD_URL ?? `http://localhost:${FRONTEND_PORT}`;

const ROOT_DIR = path.resolve(__dirname, '../../..');

let mainWindow: BrowserWindow | null = null;
const childProcesses: ChildProcess[] = [];

function isPortListening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}`, () => {
      req.destroy();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForUrl(url: string, timeoutMs = 30_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await new Promise<boolean>((resolve) => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve(true);
      });
      req.on('error', () => resolve(false));
      req.setTimeout(1000, () => {
        req.destroy();
        resolve(false);
      });
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function ensureServicesRunning(): Promise<void> {
  const backendUp = await isPortListening(BACKEND_PORT);
  if (!backendUp) {
    const backendEntry = path.join(ROOT_DIR, 'apps/backend/dist/index.js');
    const backendProc = spawn(process.execPath, [backendEntry], {
      cwd: path.join(ROOT_DIR, 'apps/backend'),
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      stdio: 'ignore',
    });
    childProcesses.push(backendProc);
  }

  const frontendUp = await isPortListening(FRONTEND_PORT);
  if (!frontendUp) {
    const nextCli = path.join(ROOT_DIR, 'node_modules/next/dist/bin/next');
    const frontendProc = spawn(
      process.execPath,
      [nextCli, 'start', '-p', String(FRONTEND_PORT)],
      {
        cwd: path.join(ROOT_DIR, 'apps/frontend'),
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: 'ignore',
      }
    );
    childProcesses.push(frontendProc);
  }

  await waitForUrl(DASHBOARD_URL, 30_000);
}

function stopOwnedServices(): void {
  for (const proc of childProcesses) {
    if (!proc.killed) {
      proc.kill();
    }
  }
  childProcesses.length = 0;
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Multi-Workspace Slack MCP Manager',
    backgroundColor: '#030304',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Open external Slack OAuth and Slack permalinks in the default system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://slack.com/') || url.startsWith('https://')) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  void mainWindow.loadURL(DASHBOARD_URL);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  await ensureServicesRunning().catch((err) => {
    process.stderr.write(`Service startup warning: ${String(err)}\n`);
  });
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  stopOwnedServices();
});

app.on('window-all-closed', () => {
  stopOwnedServices();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
