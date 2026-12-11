import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '../data');
const DATA_FILE = path.join(DATA_DIR, 'exchange.json');
const DATABASE_URL = (process.env.DATABASE_URL || '').trim();
const STATE_ROW_ID = 'main';

const DEFAULT_STATE = () => ({
  event: {
    title: '年末交換禮物',
    subtitle: '填寫預算 NT$ 1,000 內的心願，只留下注音線索給抽到你的朋友猜',
    budgetLimit: 1000,
    exchangeDate: '',
    status: 'open', // 'open' | 'drawn' | 'revealed'
    drawnAt: null,
    revealedAt: null,
    hostPinHash: process.env.HOST_PIN ? hashPin(process.env.HOST_PIN) : null,
  },
  participants: [],
  assignments: [],
});

function hydrateState(parsed) {
  const defaults = DEFAULT_STATE();
  return {
    event: { ...defaults.event, ...(parsed?.event || {}) },
    participants: Array.isArray(parsed?.participants) ? parsed.participants : [],
    assignments: Array.isArray(parsed?.assignments) ? parsed.assignments : [],
  };
}

export function getStorageMode() {
  return DATABASE_URL ? 'postgres' : 'file';
}

export function hashPin(pin) {
  return crypto.createHash('sha256').update(`bopomofo-gift:${String(pin).trim()}`).digest('hex');
}

export function normalizeName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Generates a cryptographically uniform random derangement (no element stays in its original index).
 * Requires items.length >= 2.
 */
export function createDerangement(ids) {
  const n = ids.length;
  if (n < 2) {
    throw new Error('至少需要 2 位參加者才能進行抽籤');
  }

  if (n === 2) {
    return [
      { giverId: ids[0], receiverId: ids[1] },
      { giverId: ids[1], receiverId: ids[0] },
    ];
  }

  // Uniform Fisher-Yates rejection sampling over all derangements
  for (let attempt = 0; attempt < 500; attempt++) {
    const shuffled = [...ids];
    for (let i = n - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    let valid = true;
    for (let i = 0; i < n; i++) {
      if (shuffled[i] === ids[i]) {
        valid = false;
        break;
      }
    }
    if (valid) {
      return ids.map((giverId, idx) => ({
        giverId,
        receiverId: shuffled[idx],
      }));
    }
  }

  // Guaranteed fallback: Sattolo's algorithm (single cycle, always a derangement)
  const cycle = [...ids];
  for (let i = n - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i);
    [cycle[i], cycle[j]] = [cycle[j], cycle[i]];
  }
  return ids.map((giverId, idx) => ({
    giverId,
    receiverId: cycle[idx],
  }));
}

/* ==========================================================================
   PostgreSQL Backend (when DATABASE_URL is configured)
   ========================================================================== */

let pgPool = null;
let pgInitPromise = null;

function shouldDefaultUseSsl(urlString) {
  if (process.env.DATABASE_SSL === 'true' || process.env.PGSSLMODE === 'require') {
    return true;
  }
  if (process.env.DATABASE_SSL === 'false' || process.env.PGSSLMODE === 'disable') {
    return false;
  }
  try {
    const parsed = new URL(urlString);
    const sslMode = parsed.searchParams.get('sslmode');
    if (sslMode === 'disable') return false;
    if (sslMode && sslMode !== 'disable') return true;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return false;
    // Render External URLs contain a domain (e.g. *.render.com) and require SSL;
    // Render Internal URLs are short hostnames (e.g. dpg-xxxx-a) and work without SSL.
    return host.includes('.');
  } catch {
    return true;
  }
}

function createPgPool(useSsl) {
  return new Pool({
    connectionString: DATABASE_URL,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });
}

async function bootstrapPgSchema(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS exchange_state (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    `
      INSERT INTO exchange_state (id, data)
      VALUES ($1, $2::jsonb)
      ON CONFLICT (id) DO NOTHING
    `,
    [STATE_ROW_ID, JSON.stringify(DEFAULT_STATE())],
  );
}

async function ensurePgReady() {
  if (pgPool && pgInitPromise) {
    await pgInitPromise;
    return pgPool;
  }

  pgInitPromise = (async () => {
    const initialSsl = shouldDefaultUseSsl(DATABASE_URL);
    let pool = createPgPool(initialSsl);
    try {
      await bootstrapPgSchema(pool);
      pgPool = pool;
      return pool;
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      const sslMismatch =
        msg.includes('ssl') ||
        msg.includes('tls') ||
        msg.includes('pg_hba.conf') ||
        err?.code === '28000';
      if (!sslMismatch) {
        await pool.end().catch(() => {});
        throw err;
      }

      // Automatically retry with opposite SSL setting (covers Render Internal & External URLs)
      await pool.end().catch(() => {});
      pool = createPgPool(!initialSsl);
      await bootstrapPgSchema(pool);
      pgPool = pool;
      return pool;
    }
  })();

  try {
    return await pgInitPromise;
  } catch (err) {
    pgInitPromise = null;
    pgPool = null;
    throw err;
  }
}

async function readStatePg() {
  const pool = await ensurePgReady();
  const { rows } = await pool.query('SELECT data FROM exchange_state WHERE id = $1', [STATE_ROW_ID]);
  if (rows.length === 0) {
    const defaults = DEFAULT_STATE();
    await pool.query(
      'INSERT INTO exchange_state (id, data) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO NOTHING',
      [STATE_ROW_ID, JSON.stringify(defaults)],
    );
    return defaults;
  }
  return hydrateState(rows[0].data);
}

async function mutateStatePg(mutator) {
  const pool = await ensurePgReady();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT data FROM exchange_state WHERE id = $1 FOR UPDATE',
      [STATE_ROW_ID],
    );
    const state = rows.length > 0 ? hydrateState(rows[0].data) : DEFAULT_STATE();
    const result = await mutator(state);
    await client.query(
      `
        INSERT INTO exchange_state (id, data, updated_at)
        VALUES ($1, $2::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE
          SET data = EXCLUDED.data,
              updated_at = NOW()
      `,
      [STATE_ROW_ID, JSON.stringify(state)],
    );
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/* ==========================================================================
   Local File Backend (fallback for local dev when DATABASE_URL is unset)
   ========================================================================== */

let writeQueue = Promise.resolve();
let cachedState = null;

async function ensureFileLoaded() {
  if (cachedState) return cachedState;
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    cachedState = hydrateState(JSON.parse(raw));
  } catch (err) {
    if (err.code === 'ENOENT') {
      cachedState = DEFAULT_STATE();
      await persistAtomic(cachedState);
    } else {
      throw err;
    }
  }
  return cachedState;
}

async function persistAtomic(state) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  await fs.rename(tmpFile, DATA_FILE);
}

/* ==========================================================================
   Public Store API
   ========================================================================== */

export async function initStore() {
  if (DATABASE_URL) {
    await ensurePgReady();
  } else {
    await ensureFileLoaded();
  }
}

export async function readState() {
  if (DATABASE_URL) {
    return readStatePg();
  }
  return ensureFileLoaded();
}

export function mutateState(mutator) {
  if (DATABASE_URL) {
    return mutateStatePg(mutator);
  }
  const task = writeQueue.then(async () => {
    const state = await ensureFileLoaded();
    const result = await mutator(state);
    await persistAtomic(state);
    return result;
  });
  writeQueue = task.catch(() => {});
  return task;
}

