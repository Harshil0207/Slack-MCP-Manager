import { readFileSync } from 'node:fs';

export const configFile = new URL('./mcp.json', import.meta.url);
const gateway = new URL(JSON.parse(readFileSync(configFile, 'utf8')).mcpServers['slack-manager'].url);
export const credentialService = `Slack MCP Manager CLI (${gateway.origin})`;

async function managerRequest(path, { method = 'GET', body, session } = {}) {
  const response = await fetch(new URL(`/api/${path}`, gateway), {
    method,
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

export async function getMcpToken(entry, askAccount, reviewAccount, request = managerRequest) {
  const saved = await entry.getPassword();
  let session = saved;
  while (true) {
    if (!session) {
      const { action, ...body } = await askAccount();
      const account = await request(`auth/${action}`, { method: 'POST', body });
      if (!account?.token || typeof account.token !== 'string') {
        throw new Error('The gateway did not return a Manager session.');
      }
      session = account.token;
    }

    try {
      const [profile, workspaces] = await Promise.all([
        request('auth/me', { session }),
        request('workspaces', { session }),
      ]);
      if (typeof profile?.email !== 'string' || !profile.email || !Array.isArray(workspaces)) {
        throw new Error('Could not verify the Manager account and its workspaces.');
      }
      const connected = workspaces.filter(ws => ws.isActive && !ws.isRevoked);
      const choice = await reviewAccount(profile.email, connected);
      if (choice === 'switch') {
        session = null;
        continue;
      }
      if (choice !== 'start') return null;

      const data = await request('auth/mcp-token', { method: 'POST', session });
      if (!data?.mcpToken || typeof data.mcpToken !== 'string') {
        throw new Error('The gateway did not return an MCP token.');
      }
      // A cancelled or unsuccessful switch keeps the previous remembered account.
      if (session !== saved) await entry.setPassword(session);
      return data.mcpToken;
    } catch (error) {
      if (error.status !== 401 || session !== saved) throw error;
      console.error('Your saved Manager session expired. Please sign in again.');
      session = null;
    }
  }
}
