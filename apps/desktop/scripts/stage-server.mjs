// Stages the backend + frontend into apps/desktop/server so electron-builder can ship them
// as extraResources. Run AFTER `npm run build` at the repo root (all workspaces built).
// Run it on the same OS you package for, so native modules match.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
const out = path.resolve(here, '../server');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const run = (cmd, args, cwd) =>
  execFileSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
const copy = (from, to) => {
  if (!fs.existsSync(from)) throw new Error(`Missing build output: ${from} (did you run the root build?)`);
  fs.cpSync(from, to, { recursive: true, dereference: true });
};

fs.rmSync(out, { recursive: true, force: true });

// ---- backend bundle (production dependencies only) ----
const be = path.join(out, 'backend');
copy(path.join(repo, 'apps/backend/dist'), path.join(be, 'apps/backend/dist'));
copy(path.join(repo, 'packages/shared/dist'), path.join(be, 'packages/shared/dist'));
copy(path.join(repo, 'packages/database/dist'), path.join(be, 'packages/database/dist'));
copy(path.join(repo, 'packages/database/prisma'), path.join(be, 'packages/database/prisma'));
for (const f of ['packages/shared/package.json', 'packages/database/package.json', 'apps/backend/package.json']) {
  copy(path.join(repo, f), path.join(be, f));
}

const backendPkg = JSON.parse(fs.readFileSync(path.join(repo, 'apps/backend/package.json'), 'utf8'));
const deps = { ...backendPkg.dependencies };
deps['@slack-mcp/database'] = 'file:packages/database';
deps['@slack-mcp/shared'] = 'file:packages/shared';
const prismaVersion = JSON.parse(
  fs.readFileSync(path.join(repo, 'packages/database/package.json'), 'utf8')
).devDependencies.prisma;
deps.prisma = prismaVersion; // CLI is needed at runtime for `migrate deploy`
fs.writeFileSync(
  path.join(be, 'package.json'),
  JSON.stringify({ name: 'slack-mcp-server-bundle', private: true, version: '1.0.0', dependencies: deps }, null, 2)
);
run(npm, ['install', '--omit=dev', '--install-links', '--no-audit', '--no-fund'], be);
run(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['prisma', 'generate', '--schema=packages/database/prisma/schema.prisma'],
  be
);

// ---- frontend (Next.js standalone) ----
const fe = path.join(out, 'frontend');
const standalone = path.join(repo, 'apps/frontend/.next/standalone');
copy(standalone, fe);
copy(path.join(repo, 'apps/frontend/.next/static'), path.join(fe, 'apps/frontend/.next/static'));
const pub = path.join(repo, 'apps/frontend/public');
if (fs.existsSync(pub)) copy(pub, path.join(fe, 'apps/frontend/public'));

// ---- smoke test script (used by CI against the packaged app) ----
fs.writeFileSync(
  path.join(out, 'smoke.mjs'),
  `import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const need = ['backend/apps/backend/dist/index.js', 'frontend/apps/frontend/server.js',
  'backend/node_modules/prisma/build/index.js', 'backend/packages/database/prisma/schema.prisma'];
for (const f of need) if (!fs.existsSync(path.join(here, f))) { console.error('missing ' + f); process.exit(1); }
process.env.DATABASE_URL ||= 'postgresql://smoke:smoke@127.0.0.1:1/smoke?schema=public&connect_timeout=2';
process.chdir(path.join(here, 'backend'));
const { prisma } = await import(pathToFileURL(path.join(here, 'backend/node_modules/@slack-mcp/database/dist/index.js')).href);
try { await prisma.$connect(); console.log('engine loaded, database reachable'); }
catch (e) {
  const m = String(e && e.message || e);
  // Reaching the "can't reach database" stage means the native engine loaded fine on this OS/arch.
  if (/Can't reach database|ECONNREFUSED|connect|P1001|P1000/i.test(m) && !/Query engine|could not locate|not found/i.test(m)) console.log('engine loaded (no database in smoke test)');
  else { console.error(m); process.exit(1); }
}
await prisma.$disconnect().catch(() => {});
process.exit(0);
`
);
console.log('Staged server bundle at', out);
