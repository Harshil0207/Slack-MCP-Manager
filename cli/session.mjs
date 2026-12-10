import { readFileSync } from 'node:fs';

export const configFile = new URL('./mcp.json', import.meta.url);
const gateway = new URL(JSON.parse(readFileSync(configFile, 'utf8')).mcpServers['slack-manager'].url);
export const credentialService = `Slack MCP Manager CLI (${gateway.origin})`;

export async function post(action, { body, session } = {}) {
  const response = await fetch(new URL(`/api/auth/${action}`, gateway), {
    method: 'POST',
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(session && { Authorization: `Bearer ${session}` }),
    },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(90000),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message ?? `Gateway returned HTTP ${response.status}.`;
    throw Object.assign(new Error(message), { status: response.status });
  }
  return payload?.data;
}

async function issueMcpToken(request, session) {
  const data = await request('mcp-token', { session });
  if (!data?.mcpToken || typeof data.mcpToken !== 'string') {
    throw new Error('The gateway did not return an MCP token.');
  }
  return data.mcpToken;
}

export async function getMcpToken(entry, askAccount, request = post) {
  const saved = await entry.getPassword();
  if (saved) {
    try {
      return await issueMcpToken(request, saved);
    } catch (error) {
      if (error.status !== 401) throw error;
      console.error('Your saved Manager session expired. Please sign in again.');
    }
  }

  const { action, ...body } = await askAccount();
  const account = await request(action, { body });
  if (!account?.token || typeof account.token !== 'string') {
    throw new Error('The gateway did not return a Manager session.');
  }
  const token = await issueMcpToken(request, account.token);
  await entry.setPassword(account.token);
  return token;
}
