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
    assert.fail,
    async () => { throw Object.assign(new Error('Unavailable'), { status: 503 }); },
  ), /Unavailable/);
});

test('review, switch, remember and expire Manager accounts through the native credential store', {
  skip: !['win32', 'darwin'].includes(process.platform),
}, async t => {
  const { AsyncEntry } = await import('@napi-rs/keyring');
  const tokenRequests = [];
  let sessionExpired = false;
  const gateway = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const account = body && JSON.parse(body);
    const register = req.method === 'POST' && req.url === '/api/auth/register' && account.name === 'Example';
    const login = req.method === 'POST' && req.url === '/api/auth/login' && !account.name;
    const users = ['empty', 'teams'];
    const user = users.find(id => req.headers.authorization === 'Bearer fixture-manager-session-' + id);
    let data;
    if ((register || login) && users.some(id => account.email === id + '@example.com') && account.password === 'test-only-password') {
      sessionExpired = false;
      data = { token: 'fixture-manager-session-' + account.email.split('@')[0] };
    } else if (user && !sessionExpired) {
      if (req.method === 'GET' && req.url === '/api/auth/me') data = { email: user + '@example.com' };
      if (req.method === 'GET' && req.url === '/api/workspaces') {
        data = user === 'empty' ? [] : [
          { teamName: 'First team', isActive: true, isRevoked: false },
          { teamName: 'Second team', isActive: true, isRevoked: false },
          { teamName: 'Revoked team', isActive: true, isRevoked: true },
        ];
      }
      if (req.method === 'POST' && req.url === '/api/auth/mcp-token') {
        tokenRequests.push(user);
        data = { mcpToken: 'fixture-mcp-token-' + user };
      }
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
    ? '@echo off\r\nif not "%~1"=="--mcp-config" exit /b 2\r\nif not exist "%~2" exit /b 3\r\nif not "%SLACK_MCP_TOKEN%"=="fixture-mcp-token-%TEST_USER%" exit /b 4\r\necho Launched Claude\r\n'
    : '#!/bin/sh\n[ "$1" = "--mcp-config" ] && [ -f "$2" ] && [ "$SLACK_MCP_TOKEN" = "fixture-mcp-token-$TEST_USER" ] && echo "Launched Claude"\n';
  await writeFile(path.join(dir, windows ? 'claude.cmd' : 'claude'), stub, { mode: 0o755 });

  async function launch(answers, expectedUser, ...args) {
    const env = { ...process.env };
    const pathKey = Object.keys(env).find(key => key.toUpperCase() === 'PATH');
    env[pathKey] = dir + path.delimiter + env[pathKey];
    env.TEST_ANSWERS = JSON.stringify(answers);
    env.TEST_USER = expectedUser;
    const preloadArgs = answers ? ['--import', pathToFileURL(preload).href] : [];
    const { stdout } = await promisify(execFile)(process.execPath,
      [...preloadArgs, path.join(dir, 'bin.mjs'), ...args], { env, timeout: 30000 });
    assert.doesNotMatch(stdout, /fixture-manager-session|fixture-mcp-token|test-only-password/);
    return stdout;
  }

  const first = await launch(['register', 'empty@example.com', 'Example', 'test-only-password', 'start'], 'empty');
  assert.match(first, /Signed in to Manager as empty@example.com[\s\S]*No connected Slack workspaces[\s\S]*Launched Claude/);
  assert.equal(await entry.getPassword(), 'fixture-manager-session-empty');

  const switchLogin = ['switch', 'login', 'teams@example.com', 'test-only-password'];
  const cancelled = await launch([...switchLogin, 'exit'], 'teams');
  assert.doesNotMatch(cancelled, /Launched Claude/);
  await assert.rejects(launch(['switch', 'login', 'teams@example.com', 'wrong-password'], 'teams'));
  assert.equal(await entry.getPassword(), 'fixture-manager-session-empty');
  assert.deepEqual(tokenRequests, ['empty']);

  const switched = await launch([...switchLogin, 'start'], 'teams');
  assert.match(switched, /empty@example.com[\s\S]*teams@example.com[\s\S]*Connected Slack workspaces \(2\)[\s\S]*First team[\s\S]*Second team[\s\S]*Launched Claude/);
  assert.doesNotMatch(switched, /Revoked team/);
  assert.equal(await entry.getPassword(), 'fixture-manager-session-teams');
  const remembered = await launch(['start'], 'teams');
  assert.match(remembered, /teams@example.com[\s\S]*Launched Claude/);
  assert.doesNotMatch(remembered, /empty@example.com/);
  sessionExpired = true;
  assert.match(await launch(['login', 'teams@example.com', 'test-only-password', 'start'], 'teams'), /Launched Claude/);
  assert.deepEqual(tokenRequests, ['empty', 'teams', 'teams', 'teams']);
  assert.match(await launch(null, 'teams', '--logout'), /Removed the saved Manager login/);
  assert.equal(await entry.getPassword(), null);
});
