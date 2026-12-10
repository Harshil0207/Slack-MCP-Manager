#!/usr/bin/env node
import { accessSync, constants } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import spawn from 'cross-spawn';
import prompts from 'prompts';
import { configFile, credentialService, getMcpToken } from './session.mjs';

const usage = 'slack-mcp-claude [--logout | --help]';

function findClaude() {
  // npx adds project node_modules/.bin to PATH. Use the installed Claude CLI.
  for (const raw of (process.env.PATH ?? '').split(path.delimiter)) {
    const dir = raw.replace(/^"|"$/g, '');
    if (!path.isAbsolute(dir) || /(?:^|[\\/])node_modules[\\/]\.bin[\\/]?$/i.test(dir)) continue;
    for (const name of process.platform === 'win32' ? ['claude.exe', 'claude.cmd'] : ['claude']) {
      const file = path.join(dir, name);
      try {
        accessSync(file, constants.X_OK);
        return file;
      } catch { /* Try the next installation on PATH. */ }
    }
  }
  throw new Error('Install Claude Code and confirm that claude --version works in this terminal.');
}

async function askAccount() {
  return prompts([
    { type: 'select', name: 'action', message: 'Slack MCP Manager account', choices: [
      { title: 'Sign in', value: 'login' }, { title: 'Create account', value: 'register' },
    ] },
    { type: 'text', name: 'email', message: 'Manager email', format: value => value.trim(),
      validate: value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) || 'Enter your email address.' },
    { type: (_, answers) => answers.action === 'register' ? 'text' : null,
      name: 'name', message: 'Your name', validate: value => !!value.trim() || 'Enter your name.' },
    { type: 'password', name: 'password',
      message: (_, answers) => answers.action === 'register' ? 'New Manager password (8–128 characters)' : 'Manager password',
      validate: value => !!value || 'Enter your password.' },
  ], { onCancel: () => { throw new Error('Sign-in cancelled.'); } });
}

function terminalLabel(text) {
  return stripVTControlCharacters(text).replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/gu, ' ');
}

async function reviewAccount(email, workspaces) {
  console.log(`\nSigned in to Manager as ${terminalLabel(email)}`);
  if (workspaces.length) {
    console.log(`Connected Slack workspaces (${workspaces.length})`);
    for (const { teamName } of workspaces) console.log(`  - ${terminalLabel(teamName)}`);
  } else {
    console.log('No connected Slack workspaces for this account.');
  }
  const { choice } = await prompts({
    type: 'select', name: 'choice', message: 'What would you like to do?',
    choices: [
      { title: 'Start Claude Code', value: 'start' },
      { title: 'Switch Manager account', value: 'switch' },
      { title: 'Exit', value: 'exit' },
    ],
  });
  return choice;
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(`${usage}\nReview your Manager account and Slack workspaces, then start Claude Code or switch accounts.\n--logout removes the remembered Manager login on this computer.`);
    return 0;
  }
  if (args.length && !(args.length === 1 && args[0] === '--logout')) throw new Error(usage);
  if (!['win32', 'darwin'].includes(process.platform)) throw new Error('Use Windows or macOS.');

  const { AsyncEntry } = await import('@napi-rs/keyring');
  const entry = new AsyncEntry(credentialService, 'manager-session');
  if (args[0] === '--logout') {
    await entry.deletePassword();
    console.log('Removed the saved Manager login from this computer.');
    return 0;
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Open an interactive terminal to review your Manager account before starting Claude.');
  }
  const claude = findClaude();
  const token = await getMcpToken(entry, askAccount, reviewAccount);
  if (!token) return 0;
  console.log('Starting Claude Code. Try: List my Slack workspaces and their public channels.');
  const result = spawn.sync(claude, ['--mcp-config', fileURLToPath(configFile)], {
    env: { ...process.env, SLACK_MCP_TOKEN: token },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  return result.status ?? (result.signal === 'SIGINT' ? 130 : 1);
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error(`Slack MCP Manager: ${error.message}`);
  process.exitCode = 1;
}
