/**
 * In-process replacement for the small Redis feature set this app used
 * (single-use OAuth state, short locks, per-minute rate counters).
 * The desktop app is a single local process, so no external Redis server is needed.
 * The method names mirror ioredis so call sites did not have to change.
 */
interface Entry {
  value: string;
  expiresAt: number | null;
}

export class MemoryStore {
  private data = new Map<string, Entry>();
  private sweeper: NodeJS.Timeout;

  constructor() {
    this.sweeper = setInterval(() => this.sweep(), 60_000);
    this.sweeper.unref?.();
  }

  private live(key: string): Entry | undefined {
    const e = this.data.get(key);
    if (e && e.expiresAt !== null && e.expiresAt <= Date.now()) {
      this.data.delete(key);
      return undefined;
    }
    return e;
  }

  private sweep(): void {
    for (const key of [...this.data.keys()]) this.live(key);
  }

  /** set(key, value, 'EX', seconds, 'NX') — returns 'OK', or null when NX finds an existing key. */
  async set(key: string, value: string, ...opts: Array<string | number>): Promise<'OK' | null> {
    const upper = opts.map((o) => String(o).toUpperCase());
    const exIdx = upper.indexOf('EX');
    const seconds = exIdx >= 0 ? Number(opts[exIdx + 1]) : null;
    if (upper.includes('NX') && this.live(key)) return null;
    this.data.set(key, { value, expiresAt: seconds ? Date.now() + seconds * 1000 : null });
    return 'OK';
  }

  async get(key: string): Promise<string | null> {
    return this.live(key)?.value ?? null;
  }

  async del(key: string): Promise<number> {
    return this.data.delete(key) ? 1 : 0;
  }

  async incr(key: string): Promise<number> {
    const existing = this.live(key);
    const next = (existing ? Number(existing.value) : 0) + 1;
    this.data.set(key, { value: String(next), expiresAt: existing?.expiresAt ?? null });
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const e = this.live(key);
    if (!e) return 0;
    e.expiresAt = Date.now() + seconds * 1000;
    return 1;
  }

  async ping(): Promise<'PONG'> {
    return 'PONG';
  }

  async quit(): Promise<void> {
    clearInterval(this.sweeper);
    this.data.clear();
  }
}

let store: MemoryStore | null = null;

export function getRedis(): MemoryStore {
  store ??= new MemoryStore();
  return store;
}

export async function closeRedis(): Promise<void> {
  if (store) {
    await store.quit();
    store = null;
  }
}
