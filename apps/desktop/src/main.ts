import { app, BrowserWindow, dialog, shell } from 'electron';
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
      'DATABASE_URL=postgresql://postgres:postgres@localhost:5432/slack_mcp_manager?schema=public',
      'REDIS_URL=redis://localhost:6379',
      `JWT_SECRET=${hex(32)}`,
      `MCP_API_TOKEN_SECRET=${hex(32)}`,
      `VAULT_ENCRYPTION_KEY_V1=${hex(32)}`,
      'VAULT_ACTIVE_KEY_VERSION=1',
      '# Slack app credentials (https://api.slack.com/apps)',
      'SLACK_CLIENT_ID=',
      'SLACK_CLIENT_SECRET=',
      'SLACK_REDIRECT_URI=http://localhost:4000/api/slack/oauth/callback',
      'BACKEND_PORT=4000',
      'FRONTEND_PORT=3000',
      '',
    ].join('\n');
    fs.writeFileSync(configPath, template, { mode: 0o600 });
  }

  return { env: parseEnvFile(fs.readFileSync(configPath, 'utf8')), configPath };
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

function portFromUrl(url: string, fallback: number): number {
  try {
    const parsed = new URL(url);
    return parsed.port ? Number(parsed.port) : fallback;
  } catch {
    return fallback;
  }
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

const COMPOSE_YML = `services:
  postgres:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: slack_mcp_manager
    ports:
      - "127.0.0.1:5432:5432"
    volumes:
      - pg_data:/var/lib/postgresql/data
  redis:
    image: redis:7-alpine
    restart: unless-stopped
    ports:
      - "127.0.0.1:6379:6379"
    volumes:
      - redis_data:/data
volumes:
  pg_data:
  redis_data:
`;

function writeComposeFile(): string {
  const file = path.join(app.getPath('userData'), 'docker-compose.yml');
  fs.writeFileSync(file, COMPOSE_YML);
  return file;
}

/** Runs `docker compose up -d`. GUI apps get a minimal PATH, so add the usual Docker locations. */
function runDockerCompose(composeFile: string): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const extra =
      process.platform === 'win32'
        ? ['C:\\Program Files\\Docker\\Docker\\resources\\bin']
        : ['/usr/local/bin', '/opt/homebrew/bin', '/Applications/Docker.app/Contents/Resources/bin'];
    const env = {
      ...process.env,
      PATH: [...extra, process.env.PATH ?? ''].join(path.delimiter),
    };
    let output = '';
    const proc = spawn(
      'docker',
      ['compose', '-p', 'slack-mcp-manager', '-f', composeFile, 'up', '-d'],
      { env, windowsHide: true }
    );
    const collect = (c: Buffer) => {
      output = (output + c.toString()).slice(-1500);
    };
    proc.stdout?.on('data', collect);
    proc.stderr?.on('data', collect);
    proc.once('error', (err) => resolve({ ok: false, output: `Docker was not found: ${String(err)}` }));
    proc.once('exit', (code) => resolve({ ok: code === 0, output }));
  });
}

async function showFatal(title: string, detail: string): Promise<void> {
  await dialog.showMessageBox({ type: 'error', title, message: title, detail, buttons: ['OK'] });
}

async function startServices(
  userEnv: EnvMap,
  configPath: string
): Promise<{ dashboardUrl: string } | null> {
  const backendPort = Number(userEnv.BACKEND_PORT ?? process.env.BACKEND_PORT ?? 4000);
  const frontendPort = Number(userEnv.FRONTEND_PORT ?? process.env.FRONTEND_PORT ?? 3000);
  const dashboardUrl =
    process.env.DESKTOP_DASHBOARD_URL ?? `http://localhost:${frontendPort}`;

  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    ...userEnv,
    NODE_ENV: 'production',
    BACKEND_PORT: String(backendPort),
    FRONTEND_URL: dashboardUrl,
  };

  // PostgreSQL and Redis are external services; offer to start them with Docker.
  const dbPort = portFromUrl(userEnv.DATABASE_URL ?? '', 5432);
  const redisPort = portFromUrl(userEnv.REDIS_URL ?? '', 6379);
  const servicesUp = async () =>
    (await Promise.all([isPortListening(dbPort), isPortListening(redisPort)])).every(Boolean);

  if (!(await servicesUp())) {
    const composePath = writeComposeFile();
    for (;;) {
      const { response } = await dialog.showMessageBox({
        type: 'warning',
        title: 'Required services are not running',
        message: 'PostgreSQL and Redis are needed',
        detail:
          `The app needs PostgreSQL (port ${dbPort}) and Redis (port ${redisPort}).\n\n` +
          'It can start them for you with Docker (Docker Desktop must be installed and running).\n\n' +
          `If you use your own servers, edit:\n${configPath}`,
        buttons: ['Start with Docker', 'Get Docker', 'Quit'],
        defaultId: 0,
        cancelId: 2,
      });
      if (response === 2) return null;
      if (response === 1) {
        await shell.openExternal('https://www.docker.com/products/docker-desktop/');
        continue;
      }
      const dockerRun = await runDockerCompose(composePath);
      if (!dockerRun.ok) {
        await showFatal(
          'Could not start Docker services',
          `${dockerRun.output}\n\nMake sure Docker Desktop is installed and running, then try again.`
        );
        continue;
      }
      const deadline = Date.now() + 60_000;
      while (Date.now() < deadline && !(await servicesUp())) {
        await new Promise((r) => setTimeout(r, 1000));
      }
      if (await servicesUp()) break;
      await showFatal('Services did not start in time', 'PostgreSQL or Redis is still not reachable. Try again.');
    }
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
    await waitForUrl(dashboardUrl, 45_000);
  } catch (err) {
    await showFatal('Dashboard did not become ready', String(err));
    return null;
  }
  return { dashboardUrl };
}

function stopOwnedServices(): void {
  for (const proc of childProcesses) {
    if (!proc.killed) proc.kill();
  }
  childProcesses.length = 0;
}

function createWindow(dashboardUrl: string): void {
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
    if (url.startsWith('https://')) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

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
    const { env, configPath } = loadUserConfig();
    const result = await startServices(env, configPath);
    if (!result) {
      app.quit();
      return;
    }
    dashboardUrl = result.dashboardUrl;
    createWindow(dashboardUrl);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(dashboardUrl);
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
    stopOwnedServices();
    app.quit();
  });
}
