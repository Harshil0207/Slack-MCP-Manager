import { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, shell } from 'electron';
import { SETTINGS_HTML } from './settings-page';
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';

/**
 * Packaged builds ship the backend + frontend in <resources>/server (outside the asar).
 * In development we run straight from the monorepo checkout.
 */
const REPO_ROOT = path.resolve(__dirname, '../../..');
const SERVER_DIR = app.isPackaged
  ? path.join(process.resourcesPath, 'server')
  : REPO_ROOT;

let mainWindow: BrowserWindow | null = null;
const childProcesses: ChildProcess[] = [];

type EnvMap = Record<string, string>;

function parseEnvFile(raw: string): EnvMap {
  const out: EnvMap = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

/**
 * Per-user config lives in the OS app-data folder (never inside the app bundle,
 * which is read-only on macOS/Linux). Secrets are generated once per install.
 */
function loadUserConfig(): { env: EnvMap; configPath: string } {
  const dir = app.getPath('userData');
  fs.mkdirSync(dir, { recursive: true });
  const configPath = path.join(dir, 'config.env');

  if (!fs.existsSync(configPath)) {
    const hex = (bytes: number) => crypto.randomBytes(bytes).toString('hex');
    const template = [
      '# Multi-Workspace Slack MCP Manager - local configuration',
      '# Edit, then restart the app. Keep this file private.',
      `JWT_SECRET=${hex(32)}`,
      `MCP_API_TOKEN_SECRET=${hex(32)}`,
      `VAULT_ENCRYPTION_KEY_V1=${hex(32)}`,
      'VAULT_ACTIVE_KEY_VERSION=1',
      '# Slack app credentials are entered in the app: File > Slack Settings.',
      'SLACK_CLIENT_ID=',
      'SLACK_CLIENT_SECRET=',
      'SLACK_REDIRECT_URI=https://localhost:4000/api/slack/oauth/callback',
      'BACKEND_PORT=4000',
      'FRONTEND_PORT=3000',
      '',
    ].join('\n');
    fs.writeFileSync(configPath, template, { mode: 0o600 });
  }

  const env = parseEnvFile(fs.readFileSync(configPath, 'utf8'));
  const creds = readCredentials();
  if (creds.clientId) env.SLACK_CLIENT_ID = creds.clientId;
  if (creds.clientSecret) env.SLACK_CLIENT_SECRET = creds.clientSecret;
  // Slack only accepts HTTPS redirect URLs; upgrade the old http default from v1.0.1.
  const redirect = env.SLACK_REDIRECT_URI ?? '';
  if (/^http:\/\/localhost[:/]/.test(redirect)) {
    env.SLACK_REDIRECT_URI = redirect.replace('http://', 'https://');
  }
  return { env, configPath };
}

// ---------------------------------------------------------------------------
// Per-user Slack credentials. The client secret is encrypted with the OS keychain
// (Keychain / DPAPI / libsecret) via Electron safeStorage; it never leaves this machine.
// ---------------------------------------------------------------------------
const credentialsPath = () => path.join(app.getPath('userData'), 'slack-credentials.json');

function readCredentials(): { clientId: string; clientSecret: string } {
  try {
    const raw = JSON.parse(fs.readFileSync(credentialsPath(), 'utf8'));
    let clientSecret = '';
    if (raw.secretEnc && safeStorage.isEncryptionAvailable()) {
      clientSecret = safeStorage.decryptString(Buffer.from(raw.secretEnc, 'base64'));
    } else if (raw.secretPlain) {
      clientSecret = String(raw.secretPlain);
    }
    return { clientId: String(raw.clientId ?? ''), clientSecret };
  } catch {
    return { clientId: '', clientSecret: '' };
  }
}

function writeCredentials(clientId: string, clientSecret: string): void {
  const data: Record<string, string> = { clientId };
  if (safeStorage.isEncryptionAvailable()) {
    data.secretEnc = safeStorage.encryptString(clientSecret).toString('base64');
  } else {
    data.secretPlain = clientSecret; // fallback (some Linux setups without a keyring); file is 0600
  }
  fs.writeFileSync(credentialsPath(), JSON.stringify(data), { mode: 0o600 });
}

/** Update or append KEY=value lines in config.env, keeping everything else untouched. */
function updateConfigEnv(configPath: string, updates: EnvMap): void {
  const lines = fs.readFileSync(configPath, 'utf8').split(/\r?\n/);
  const pending = { ...updates };
  const out = lines.map((line) => {
    const key = line.split('=')[0]?.trim();
    if (key && key in pending && !line.trim().startsWith('#')) {
      const v = pending[key];
      delete pending[key];
      return `${key}=${v}`;
    }
    return line;
  });
  for (const [k, v] of Object.entries(pending)) out.push(`${k}=${v}`);
  fs.writeFileSync(configPath, out.join('\n'), { mode: 0o600 });
}

interface SettingsValues {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

let settingsWindow: BrowserWindow | null = null;
let settingsDone: ((saved: boolean) => void) | null = null;
let settingsFirstRun = false;
let activeConfigPath = '';

function validateSettings(v: SettingsValues, hasSecret: boolean): string | null {
  const id = v.clientId.trim();
  if (!id) return 'Slack Client ID is required.';
  if (/\s/.test(id)) return 'Client ID must not contain spaces.';
  if (!v.clientSecret.trim() && !hasSecret) return 'Slack Client Secret is required.';
  try {
    const u = new URL(v.redirectUri.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error();
  } catch {
    return 'Redirect URL must be a valid http(s) URL.';
  }
  if (new URL(v.redirectUri.trim()).protocol !== 'https:') {
    return 'Slack requires an HTTPS redirect URL, e.g. https://localhost:4000/api/slack/oauth/callback';
  }
  return null;
}

function registerSettingsIpc(): void {
  ipcMain.handle('settings:load', () => {
    const creds = readCredentials();
    const env = parseEnvFile(fs.readFileSync(activeConfigPath, 'utf8'));
    return {
      clientId: creds.clientId || env.SLACK_CLIENT_ID || '',
      hasSecret: Boolean(creds.clientSecret || env.SLACK_CLIENT_SECRET),
      redirectUri: env.SLACK_REDIRECT_URI || 'https://localhost:4000/api/slack/oauth/callback',
      firstRun: settingsFirstRun,
    };
  });
  ipcMain.handle('settings:save', (_e, v: SettingsValues) => {
    const existing = readCredentials();
    const env = parseEnvFile(fs.readFileSync(activeConfigPath, 'utf8'));
    const error = validateSettings(v, Boolean(existing.clientSecret || env.SLACK_CLIENT_SECRET));
    if (error) return { ok: false, error };
    const secret = v.clientSecret.trim() || existing.clientSecret || env.SLACK_CLIENT_SECRET || '';
    writeCredentials(v.clientId.trim(), secret);
    updateConfigEnv(activeConfigPath, {
      // Credentials live in the encrypted store, so blank any plaintext copy in config.env.
      SLACK_CLIENT_ID: '',
      SLACK_CLIENT_SECRET: '',
      SLACK_REDIRECT_URI: v.redirectUri.trim(),
    });
    const done = settingsDone;
    settingsDone = null;
    setTimeout(() => {
      settingsWindow?.close();
      done?.(true);
    }, 400);
    return { ok: true };
  });
  ipcMain.handle('settings:cancel', () => {
    settingsWindow?.close();
    return { ok: true };
  });
}

/** Opens the settings window; resolves true if the user saved, false if they closed it. */
function openSettingsWindow(configPath: string, firstRun: boolean): Promise<boolean> {
  activeConfigPath = configPath;
  settingsFirstRun = firstRun;
  if (settingsWindow) {
    settingsWindow.focus();
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    settingsDone = resolve;
    settingsWindow = new BrowserWindow({
      width: 640,
      height: 780,
      title: 'Slack settings',
      backgroundColor: '#0b0b0f',
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'settings-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    settingsWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://')) void shell.openExternal(url);
      return { action: 'deny' };
    });
    settingsWindow.on('closed', () => {
      settingsWindow = null;
      const done = settingsDone;
      settingsDone = null;
      done?.(false);
    });
    void settingsWindow.loadURL(
      'data:text/html;charset=utf-8,' + encodeURIComponent(SETTINGS_HTML)
    );
  });
}

function installAppMenu(configPath: string): void {
  const openSettings = async () => {
    const saved = await openSettingsWindow(configPath, false);
    if (saved) {
      await dialog.showMessageBox({
        type: 'info',
        message: 'Settings saved',
        detail: 'The app will restart to apply them.',
      });
      app.relaunch();
      app.exit(0);
    }
  };
  const isMac = process.platform === 'darwin';
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' } as Electron.MenuItemConstructorOptions] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Slack Settings…', accelerator: 'CmdOrCtrl+,', click: () => void openSettings() },
        { type: 'separator' },
        { role: isMac ? 'close' : 'quit' },
      ],
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function isPortListening(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    socket.setTimeout(800);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function canBind(port: number, host?: string): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, host);
  });
}

/** First port >= start that is free on both IPv4 and IPv6 and not in `avoid`. */
async function findFreePort(start: number, avoid: number[] = []): Promise<number> {
  for (let port = start; port < start + 100; port++) {
    if (avoid.includes(port)) continue;
    if ((await canBind(port, '127.0.0.1')) && (await canBind(port))) return port;
  }
  throw new Error(`No free network port found near ${start}`);
}

async function waitForUrl(url: string, timeoutMs: number): Promise<void> {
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

/** Run a Node script with Electron's bundled Node runtime. Never throws: resolves with the outcome. */
function runNodeScript(
  script: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  keepAlive: boolean
): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    if (!fs.existsSync(script)) {
      resolve({ ok: false, output: `Missing file: ${script}` });
      return;
    }
    let output = '';
    const proc = spawn(process.execPath, [script, ...args], {
      cwd,
      env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const collect = (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-4000);
    };
    proc.stdout?.on('data', collect);
    proc.stderr?.on('data', collect);
    proc.once('error', (err) => resolve({ ok: false, output: String(err) }));
    if (keepAlive) {
      childProcesses.push(proc);
      // Long-running service: report an early exit as a failure.
      proc.once('exit', (code) => {
        if (code !== 0 && code !== null) resolve({ ok: false, output });
      });
      resolve({ ok: true, output: '' });
    } else {
      proc.once('exit', (code) => resolve({ ok: code === 0, output }));
    }
  });
}

async function showFatal(title: string, detail: string): Promise<void> {
  await dialog.showMessageBox({ type: 'error', title, message: title, detail, buttons: ['OK'] });
}

const DEFAULT_CLOUD_GATEWAY_URL = 'https://slack-mcp-manager.onrender.com';
const DEFAULT_CLOUD_DASHBOARD_URL = 'https://slack-mcp-manager.vercel.app';

async function startServices(
  userEnv: EnvMap,
  configPath: string
): Promise<{ dashboardUrl: string; backendPort: number } | null> {
  const cloudDashboardUrl =
    userEnv.CLOUD_DASHBOARD_URL ||
    userEnv.DESKTOP_DASHBOARD_URL ||
    process.env.CLOUD_DASHBOARD_URL ||
    process.env.DESKTOP_DASHBOARD_URL ||
    ((userEnv.USE_LOCAL_BACKEND ?? process.env.USE_LOCAL_BACKEND) === 'true'
      ? ''
      : DEFAULT_CLOUD_DASHBOARD_URL);

  const cloudApiUrl =
    userEnv.CLOUD_GATEWAY_URL ||
    userEnv.API_URL ||
    process.env.CLOUD_GATEWAY_URL ||
    DEFAULT_CLOUD_GATEWAY_URL;

  if (cloudApiUrl) {
    process.env.DESKTOP_API_URL = cloudApiUrl;
  }

  if (cloudDashboardUrl) {
    return { dashboardUrl: cloudDashboardUrl, backendPort: 4000 };
  }

  const wantedBackend = Number(userEnv.BACKEND_PORT ?? process.env.BACKEND_PORT ?? 4000);
  const wantedFrontend = Number(userEnv.FRONTEND_PORT ?? process.env.FRONTEND_PORT ?? 3000);
  // Installed app: never trust a port that is already in use (it is some other program, since only
  // one instance of this app can run). Pick free ports instead; the dashboard learns the API port
  // at runtime from the preload script.
  let backendPort = wantedBackend;
  let frontendPort = wantedFrontend;
  if (app.isPackaged) {
    try {
      backendPort = await findFreePort(wantedBackend);
      frontendPort = await findFreePort(wantedFrontend, [backendPort]);
    } catch (err) {
      await showFatal('No free network port', String(err));
      return null;
    }
  }
  const dashboardUrl =
    process.env.DESKTOP_DASHBOARD_URL ?? `http://localhost:${frontendPort}`;

  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    ...userEnv,
    NODE_ENV: 'production',
    BACKEND_PORT: String(backendPort),
    FRONTEND_URL: dashboardUrl,
  };

  // The database is a SQLite file in the user's app-data folder: nothing to install or start.
  if (!userEnv.DATABASE_URL?.startsWith('file:')) {
    const dbFile = path.join(app.getPath('userData'), 'slack-mcp.db').replace(/\\/g, '/');
    childEnv.DATABASE_URL = `file:${dbFile}`;
  }

  const backendDir = app.isPackaged
    ? path.join(SERVER_DIR, 'backend')
    : path.join(SERVER_DIR, 'apps/backend');
  const backendEntry = app.isPackaged
    ? path.join(backendDir, 'apps/backend/dist/index.js')
    : path.join(backendDir, 'dist/index.js');

  if (!(await isPortListening(backendPort))) {
    // Apply database migrations (idempotent).
    const prismaCli = path.join(
      app.isPackaged ? backendDir : SERVER_DIR,
      'node_modules/prisma/build/index.js'
    );
    const schema = app.isPackaged
      ? path.join(backendDir, 'packages/database/prisma/schema.prisma')
      : path.join(SERVER_DIR, 'packages/database/prisma/schema.prisma');
    const migrate = await runNodeScript(
      prismaCli,
      ['migrate', 'deploy', `--schema=${schema}`],
      app.isPackaged ? backendDir : SERVER_DIR,
      childEnv,
      false
    );
    if (!migrate.ok) {
      await showFatal('Database migration failed', migrate.output || 'Unknown error');
      return null;
    }

    const started = await runNodeScript(
      backendEntry,
      [],
      path.dirname(backendEntry),
      childEnv,
      true
    );
    if (!started.ok) {
      await showFatal('Backend failed to start', started.output);
      return null;
    }
  }

  if (!process.env.DESKTOP_DASHBOARD_URL && !(await isPortListening(frontendPort))) {
    const frontendEntry = app.isPackaged
      ? path.join(SERVER_DIR, 'frontend/apps/frontend/server.js')
      : path.join(SERVER_DIR, 'node_modules/next/dist/bin/next');
    const frontendArgs = app.isPackaged ? [] : ['start', '-p', String(frontendPort)];
    const frontendCwd = app.isPackaged
      ? path.dirname(frontendEntry)
      : path.join(SERVER_DIR, 'apps/frontend');
    const started = await runNodeScript(
      frontendEntry,
      frontendArgs,
      frontendCwd,
      { ...childEnv, PORT: String(frontendPort), HOSTNAME: '127.0.0.1' },
      true
    );
    if (!started.ok) {
      await showFatal('Dashboard failed to start', started.output);
      return null;
    }
  }

  try {
    await waitForUrl(dashboardUrl.replace('localhost', '127.0.0.1'), 45_000);
  } catch (err) {
    await showFatal('Dashboard did not become ready', String(err));
    return null;
  }
  return { dashboardUrl, backendPort };
}

function stopOwnedServices(): void {
  for (const proc of childProcesses) {
    if (!proc.killed) proc.kill();
  }
  childProcesses.length = 0;
}

function createWindow(dashboardUrl: string, redirectUri: string, backendPort: number): void {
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
      additionalArguments: [`--slack-mcp-api=http://localhost:${backendPort}`],
    },
  });

  // Open external Slack OAuth and Slack permalinks in the default system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // Slack requires an HTTPS redirect URL, but this app has no public server. Catch the redirect
  // inside the window (before any network request) and hand the code to the local backend.
  let callback: URL | null = null;
  try {
    callback = new URL(redirectUri);
  } catch {
    callback = null;
  }
  const interceptCallback = (event: Electron.Event, url: string) => {
    if (!callback) return;
    let target: URL;
    try {
      target = new URL(url);
    } catch {
      return;
    }
    if (target.origin === callback.origin && target.pathname === callback.pathname) {
      event.preventDefault();
      void mainWindow?.loadURL(
        `http://127.0.0.1:${backendPort}/api/slack/oauth/callback${target.search}`
      );
    }
  };
  mainWindow.webContents.on('will-redirect', interceptCallback);
  mainWindow.webContents.on('will-navigate', interceptCallback);

  void mainWindow.loadURL(dashboardUrl);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Never show Electron's raw "JavaScript error in main process" dialog.
process.on('uncaughtException', (err) => {
  process.stderr.write(`Uncaught exception: ${err.stack ?? String(err)}\n`);
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let dashboardUrl = '';

  app.whenReady().then(async () => {
    if (process.env.SMOKE_TEST === '1') {
      // CI check of the *packaged* app: can it find and load its bundled server + native engine?
      const script = path.join(SERVER_DIR, 'smoke.mjs');
      const res = await runNodeScript(script, [], SERVER_DIR, process.env, false);
      const report = `${res.output}\n${res.ok ? 'SMOKE_OK' : 'SMOKE_FAIL'}\n`;
      process.stdout.write(report);
      // Windows GUI apps have no console, so CI also reads the result from a file.
      if (process.env.SMOKE_OUTPUT) fs.writeFileSync(process.env.SMOKE_OUTPUT, report);
      app.exit(res.ok ? 0 : 1);
      return;
    }
    registerSettingsIpc();
    let { env, configPath } = loadUserConfig();
    installAppMenu(configPath);
    if ((!env.SLACK_CLIENT_ID || !env.SLACK_CLIENT_SECRET) && process.env.SLACK_SETUP_SKIP !== '1') {
      // First launch: let the user enter their own Slack app credentials before anything starts.
      if (await openSettingsWindow(configPath, true)) {
        ({ env, configPath } = loadUserConfig());
      }
    }
    const result = await startServices(env, configPath);
    if (!result) {
      app.quit();
      return;
    }
    dashboardUrl = result.dashboardUrl;
    const backendPort = result.backendPort;
    const redirectUri = env.SLACK_REDIRECT_URI || 'https://localhost:4000/api/slack/oauth/callback';
    createWindow(dashboardUrl, redirectUri, backendPort);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(dashboardUrl, redirectUri, backendPort);
    });
  });

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on('before-quit', stopOwnedServices);

  app.on('window-all-closed', () => {
    // The settings window is closed during startup, before the dashboard window exists.
    if (!dashboardUrl) return;
    stopOwnedServices();
    app.quit();
  });
}
