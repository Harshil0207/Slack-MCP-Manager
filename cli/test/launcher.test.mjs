import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { configFile, getMcpToken } from '../session.mjs';

test('a temporary gateway error preserves the saved session without requesting a password', async () => {
  await assert.rejects(getMcpToken(
    { getPassword: () => 'remembered-session', setPassword: assert.fail },
    assert.fail,
    async () => { throw Object.assign(new Error('Unavailable'), { status: 503 }); },
  ), /Unavailable/);
});

test('first launch, remembered login, expiry and logout through the native credential store', {
  skip: !['win32', 'darwin'].includes(process.platform),
}, async t => {
  const { AsyncEntry } = await import('@napi-rs/keyring');
  const actions = [];
  let sessionExpired = false;
  const gateway = createServer(async (req, res) => {
    actions.push(req.url);
    let body = '';
    for await (const chunk of req) body += chunk;
    const account = body && JSON.parse(body);
    const register = req.url === '/api/auth/register' && account.name === 'Example';
    const login = req.url === '/api/auth/login' && !account.name;
    let data;
    if ((register || login) && account.email === 'example@example.com' && account.password === 'test-only-password') {
      sessionExpired = false;
      data = { token: 'fixture-manager-session' };
    } else if (req.url === '/api/auth/mcp-token' && !sessionExpired && req.headers.authorization === 'Bearer fixture-manager-session') {
      data = { mcpToken: 'fixture-mcp-token' };
    }
    res.writeHead(data ? 200 : 401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: !!data, data }));
  });
  await new Promise(resolve => gateway.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => gateway.close(resolve)));
  const origin = `http://127.0.0.1:${gateway.address().port}`;
  const entry = new AsyncEntry(`Slack MCP Manager CLI (${origin})`, 'manager-session');
  const source = path.dirname(fileURLToPath(configFile));
  const dir = await mkdtemp(path.join(source, '.launcher test-'));
  t.after(async () => {
    try { await entry.deletePassword(); }
    finally { await rm(dir, { recursive: true, force: true }); }
  });
  for (const name of ['bin.mjs', 'session.mjs']) await copyFile(path.join(source, name), path.join(dir, name));
  const config = JSON.parse(await readFile(configFile, 'utf8'));
  const server = config.mcpServers['slack-manager'];
  assert.equal(server.url, 'https://slack-mcp-manager.onrender.com/mcp');
  assert.equal(server.headers.Authorization, 'Bearer ${SLACK_MCP_TOKEN}');
  server.url = origin + '/mcp';
  await writeFile(path.join(dir, 'mcp.json'), JSON.stringify(config));

  // Inject only synthetic prompt answers. Launch the real CLI against the isolated test gateway.
  const preload = path.join(dir, 'answers.mjs');
  await writeFile(preload, [
    "import prompts from 'prompts';",
    "Object.defineProperty(process.stdin, 'isTTY', { value: true });",
    "Object.defineProperty(process.stdout, 'isTTY', { value: true });",
    "prompts.inject(JSON.parse(process.env.TEST_ANSWERS));",
  ].join('\n'));
  const windows = process.platform === 'win32';
  const stub = windows
    ? '@echo off\r\nif not "%~1"=="--mcp-config" exit /b 2\r\nif not exist "%~2" exit /b 3\r\nif not "%SLACK_MCP_TOKEN%"=="fixture-mcp-token" exit /b 4\r\necho Connected\r\n'
    : '#!/bin/sh\n[ "$1" = "--mcp-config" ] && [ -f "$2" ] && [ "$SLACK_MCP_TOKEN" = fixture-mcp-token ] && echo Connected\n';
  await writeFile(path.join(dir, windows ? 'claude.cmd' : 'claude'), stub, { mode: 0o755 });

  async function launch(answers, ...args) {
    const env = { ...process.env };
    const pathKey = Object.keys(env).find(key => key.toUpperCase() === 'PATH');
    env[pathKey] = dir + path.delimiter + env[pathKey];
    env.TEST_ANSWERS = JSON.stringify(answers);
    const preloadArgs = answers ? ['--import', pathToFileURL(preload).href] : [];
    const { stdout } = await promisify(execFile)(process.execPath,
      [...preloadArgs, path.join(dir, 'bin.mjs'), ...args], { env, timeout: 30000 });
    assert.doesNotMatch(stdout, /fixture-manager-session|fixture-mcp-token|test-only-password/);
    return stdout;
  }

  assert.match(await launch(['register', 'example@example.com', 'Example', 'test-only-password']), /Connected/);
  assert.equal(await entry.getPassword(), 'fixture-manager-session');
  assert.match(await launch(null), /Connected/);
  sessionExpired = true;
  assert.match(await launch(['login', 'example@example.com', 'test-only-password']), /Connected/);
  assert.deepEqual(actions, [
    '/api/auth/register', '/api/auth/mcp-token', '/api/auth/mcp-token',
    '/api/auth/mcp-token', '/api/auth/login', '/api/auth/mcp-token',
  ]);
  assert.match(await launch(null, '--logout'), /Removed the saved Manager login/);
  assert.equal(await entry.getPassword(), null);
});
