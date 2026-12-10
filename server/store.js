import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '../data');
const DATA_FILE = path.join(DATA_DIR, 'exchange.json');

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

let writeQueue = Promise.resolve();
let cachedState = null;

async function ensureLoaded() {
  if (cachedState) return cachedState;
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const defaults = DEFAULT_STATE();
    cachedState = {
      event: { ...defaults.event, ...(parsed.event || {}) },
      participants: Array.isArray(parsed.participants) ? parsed.participants : [],
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
    };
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

export async function readState() {
  return ensureLoaded();
}

export function mutateState(mutator) {
  const task = writeQueue.then(async () => {
    const state = await ensureLoaded();
    const result = await mutator(state);
    await persistAtomic(state);
    return result;
  });
  writeQueue = task.catch(() => {});
  return task;
}
