const REDACT_PATTERNS = [
  /xox[bpe]-[A-Za-z0-9-]+/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
];

function redactString(input: string): string {
  let out = input;
  for (const pattern of REDACT_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out;
}

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    const lower = key.toLowerCase();
    if (
      lower.includes('token') ||
      lower.includes('secret') ||
      lower.includes('password') ||
      lower.includes('authorization')
    ) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      sanitized[key] = redactString(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Stdio-safe logger: ALWAYS writes to stderr so stdout remains
 * exclusively reserved for MCP JSON-RPC protocol frames.
 */
export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    const entry = {
      level: 'info',
      ts: new Date().toISOString(),
      msg: redactString(message),
      ...(meta ? { meta: sanitizeMeta(meta) } : {}),
    };
    process.stderr.write(JSON.stringify(entry) + '\n');
  },
  warn(message: string, meta?: Record<string, unknown>): void {
    const entry = {
      level: 'warn',
      ts: new Date().toISOString(),
      msg: redactString(message),
      ...(meta ? { meta: sanitizeMeta(meta) } : {}),
    };
    process.stderr.write(JSON.stringify(entry) + '\n');
  },
  error(message: string, meta?: Record<string, unknown>): void {
    const entry = {
      level: 'error',
      ts: new Date().toISOString(),
      msg: redactString(message),
      ...(meta ? { meta: sanitizeMeta(meta) } : {}),
    };
    process.stderr.write(JSON.stringify(entry) + '\n');
  },
};
