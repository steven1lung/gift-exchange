import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  initStore,
  getStorageMode,
  readState,
  mutateState,
  createDerangement,
  normalizeName,
} from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '100kb' }));

// Static frontend assets
app.use(express.static(path.resolve(__dirname, '../public')));

const CJK_REGEX = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const BOPOMOFO_REGEX = /[\u3105-\u312f]/;

const ENTRY_PASSWORD = (process.env.ENTRY_PASSWORD || '龍煩好帥').trim();
const ENTRY_TOKEN = crypto
  .createHash('sha256')
  .update(`bopomofo-entry-gate:${ENTRY_PASSWORD}`)
  .digest('hex');

const ADMIN_SECRET = (process.env.ADMIN_SECRET || '').trim();
const ADMIN_SECRET_HASH = ADMIN_SECRET
  ? crypto.createHash('sha256').update(`bopomofo-admin:${ADMIN_SECRET}`).digest('hex')
  : null;

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function sanitizePublicEvent(event) {
  return {
    title: event.title,
    subtitle: event.subtitle,
    budgetLimit: event.budgetLimit,
    exchangeDate: event.exchangeDate,
    status: event.status,
    drawnAt: event.drawnAt,
    revealedAt: event.revealedAt,
  };
}

function requireAdminAuth(req, res, next) {
  if (!ADMIN_SECRET_HASH) {
    return res.status(503).json({
      error: '伺服器尚未設定 ADMIN_SECRET 環境變數，無法執行管理指令',
    });
  }
  const provided = String(req.get('x-admin-secret') || '').trim();
  const providedHash = crypto
    .createHash('sha256')
    .update(`bopomofo-admin:${provided}`)
    .digest('hex');
  if (!timingSafeHexEqual(providedHash, ADMIN_SECRET_HASH)) {
    return res.status(401).json({ error: '管理金鑰不正確' });
  }
  next();
}

// Health check for cloud platforms (Render, Railway, Zeabur, Fly.io)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, storage: getStorageMode() });
});

// Verify entrance passcode (UTF-8 JSON body -> ASCII hex token)
app.post('/api/entry/verify', (req, res) => {
  const provided = String(req.body?.password || '').trim();
  const providedToken = crypto
    .createHash('sha256')
    .update(`bopomofo-entry-gate:${provided}`)
    .digest('hex');

  if (!timingSafeHexEqual(providedToken, ENTRY_TOKEN)) {
    return res.status(401).json({
      authorized: false,
      error: '通關密語不正確，請再試一次',
    });
  }

  res.json({
    authorized: true,
    token: ENTRY_TOKEN,
  });
});

// Require valid entry token on all public /api/* routes (admin routes enforce X-Admin-Secret)
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/admin')) {
    return next();
  }
  const token = String(req.get('x-entry-token') || '').trim();
  if (!timingSafeHexEqual(token, ENTRY_TOKEN)) {
    return res.status(401).json({
      error: '請先輸入通關密語才能進入',
      code: 'ENTRY_REQUIRED',
    });
  }
  next();
});

// Public event state — NEVER exposes giftName, bopomofo, notes, or assignments
app.get('/api/state', async (_req, res, next) => {
  try {
    const state = await readState();
    res.json({
      event: sanitizePublicEvent(state.event),
      participantCount: state.participants.length,
      participants: state.participants.map((p) => ({
        id: p.id,
        name: p.name,
        hasNotes: Boolean(p.notes && p.notes.trim()),
        updatedAt: p.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Submit or update a wish (open phase only)
app.post('/api/wishes', async (req, res, next) => {
  try {
    const rawName = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
    const rawGiftName = String(req.body?.giftName || '').trim();
    const rawBopomofo = String(req.body?.bopomofo || '').trim();
    const rawNotes = String(req.body?.notes || '').trim();
    const rawPrice = req.body?.estimatedPrice;

    if (!rawName || rawName.length > 30) {
      return res.status(400).json({ error: '請輸入你的名字（1～30 字）' });
    }
    if (!rawGiftName || rawGiftName.length > 80) {
      return res.status(400).json({ error: '請輸入心願禮物名稱（1～80 字）' });
    }
    if (!rawBopomofo || rawBopomofo.length > 40) {
      return res.status(400).json({ error: '請輸入注音提示（1～40 字）' });
    }
    if (CJK_REGEX.test(rawBopomofo)) {
      return res.status(400).json({
        error: '注音提示中不可包含中文字，以免直接破梗！請只輸入注音符號（例如：ㄌㄧㄌㄅ）',
      });
    }
    if (!BOPOMOFO_REGEX.test(rawBopomofo)) {
      return res.status(400).json({
        error: '注音提示至少需要包含注音符號（例如：ㄌㄧㄌㄅ）',
      });
    }
    if (rawNotes.length > 200) {
      return res.status(400).json({ error: '補充備註最多 200 字' });
    }

    const result = await mutateState((state) => {
      if (state.event.status !== 'open') {
        const err = new Error('目前已經完成抽籤，無法再新增或修改願望');
        err.status = 409;
        throw err;
      }

      let parsedPrice = null;
      if (rawPrice !== undefined && rawPrice !== null && String(rawPrice).trim() !== '') {
        const num = Number(rawPrice);
        if (!Number.isFinite(num) || num <= 0 || !Number.isInteger(num)) {
          const err = new Error('預估價格請填寫正整數金額');
          err.status = 400;
          throw err;
        }
        if (num > state.event.budgetLimit) {
          const err = new Error(`禮物預估價格不可超過預算上限 NT$ ${state.event.budgetLimit.toLocaleString()}`);
          err.status = 400;
          throw err;
        }
        parsedPrice = num;
      }

      const norm = normalizeName(rawName);
      const now = new Date().toISOString();
      const existing = state.participants.find((p) => p.normalizedName === norm);

      if (existing) {
        existing.name = rawName;
        existing.giftName = rawGiftName;
        existing.bopomofo = rawBopomofo;
        existing.estimatedPrice = parsedPrice;
        existing.notes = rawNotes;
        existing.updatedAt = now;
        return {
          updated: true,
          participant: {
            id: existing.id,
            name: existing.name,
            bopomofo: existing.bopomofo,
            notes: existing.notes,
            estimatedPrice: existing.estimatedPrice,
            updatedAt: existing.updatedAt,
          },
        };
      }

      const created = {
        id: crypto.randomUUID(),
        name: rawName,
        normalizedName: norm,
        giftName: rawGiftName,
        bopomofo: rawBopomofo,
        estimatedPrice: parsedPrice,
        notes: rawNotes,
        createdAt: now,
        updatedAt: now,
      };
      state.participants.push(created);

      return {
        updated: false,
        participant: {
          id: created.id,
          name: created.name,
          bopomofo: created.bopomofo,
          notes: created.notes,
          estimatedPrice: created.estimatedPrice,
          updatedAt: created.updatedAt,
        },
      };
    });

    res.status(result.updated ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
});

// Lookup a participant's draw result — ONLY returns recipient name, bopomofo clue, and notes!
// NEVER exposes receiver's actual giftName while status is 'drawn'.
app.post('/api/draw/lookup', async (req, res, next) => {
  try {
    const rawName = String(req.body?.name || '').trim();
    if (!rawName) {
      return res.status(400).json({ error: '請選擇或輸入你的名字' });
    }

    const state = await readState();
    if (state.event.status === 'open') {
      return res.status(409).json({ error: '主辦人尚未開始抽籤，請稍候通知' });
    }

    const norm = normalizeName(rawName);
    const giver = state.participants.find((p) => p.normalizedName === norm);
    if (!giver) {
      return res.status(404).json({ error: `找不到「${rawName}」的參加紀錄，請確認名字是否一致` });
    }

    const assignment = state.assignments.find((a) => a.giverId === giver.id);
    if (!assignment) {
      return res.status(404).json({ error: '查無抽籤配對資料，請聯繫主辦人確認' });
    }

    const receiver = state.participants.find((p) => p.id === assignment.receiverId);
    if (!receiver) {
      return res.status(500).json({ error: '配對資料異常，請主辦人重新抽籤' });
    }

    const receiverPayload = {
      name: receiver.name,
      bopomofo: receiver.bopomofo,
      notes: receiver.notes || '',
    };

    // Only expose original gift name after party-day reveal
    if (state.event.status === 'revealed') {
      receiverPayload.giftName = receiver.giftName;
      receiverPayload.estimatedPrice = receiver.estimatedPrice;
    }

    res.json({
      giverName: giver.name,
      receiver: receiverPayload,
      budgetLimit: state.event.budgetLimit,
      status: state.event.status,
      drawnAt: state.event.drawnAt,
    });
  } catch (err) {
    next(err);
  }
});

// Party-day full reveal list (only accessible once host reveals)
app.get('/api/reveal', async (_req, res, next) => {
  try {
    const state = await readState();
    if (state.event.status !== 'revealed') {
      return res.status(403).json({ error: '派對揭曉尚未開啟，目前無法查看完整禮物清單' });
    }

    const byId = new Map(state.participants.map((p) => [p.id, p]));
    const pairs = state.assignments
      .map((a) => {
        const giver = byId.get(a.giverId);
        const receiver = byId.get(a.receiverId);
        if (!giver || !receiver) return null;
        return {
          giverName: giver.name,
          receiverName: receiver.name,
          bopomofo: receiver.bopomofo,
          giftName: receiver.giftName,
          estimatedPrice: receiver.estimatedPrice,
          notes: receiver.notes || '',
        };
      })
      .filter(Boolean);

    res.json({
      revealedAt: state.event.revealedAt,
      budgetLimit: state.event.budgetLimit,
      pairs,
    });
  } catch (err) {
    next(err);
  }
});

// --- Server-side Admin routes (no browser UI; never returns gift names or pairings) ---

app.get('/api/admin/status', requireAdminAuth, async (_req, res, next) => {
  try {
    const state = await readState();
    res.json({
      storage: getStorageMode(),
      event: sanitizePublicEvent(state.event),
      participantCount: state.participants.length,
      participants: state.participants.map((p) => ({
        id: p.id,
        name: p.name,
        updatedAt: p.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Admin-only clue check — returns ONLY name & bopomofo, NEVER giftName or assignments
app.get('/api/admin/clues', requireAdminAuth, async (_req, res, next) => {
  try {
    const state = await readState();
    res.json({
      storage: getStorageMode(),
      status: state.event.status,
      participantCount: state.participants.length,
      clues: state.participants.map((p) => ({
        name: p.name,
        bopomofo: p.bopomofo,
      })),
    });
  } catch (err) {
    next(err);
  }
});

app.put('/api/admin/settings', requireAdminAuth, async (req, res, next) => {
  try {
    const updated = await mutateState((state) => {
      if (typeof req.body?.title === 'string') {
        const t = req.body.title.trim();
        if (!t || t.length > 50) {
          const err = new Error('活動名稱請填寫 1～50 字');
          err.status = 400;
          throw err;
        }
        state.event.title = t;
      }

      if (typeof req.body?.subtitle === 'string') {
        state.event.subtitle = req.body.subtitle.trim().slice(0, 120);
      }

      if (typeof req.body?.exchangeDate === 'string') {
        state.event.exchangeDate = req.body.exchangeDate.trim().slice(0, 60);
      }

      if (req.body?.budgetLimit !== undefined) {
        const limit = Number(req.body.budgetLimit);
        if (!Number.isInteger(limit) || limit < 100 || limit > 100000) {
          const err = new Error('預算上限請填寫 100～100,000 的整數');
          err.status = 400;
          throw err;
        }
        state.event.budgetLimit = limit;
      }

      return sanitizePublicEvent(state.event);
    });

    res.json({ event: updated });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/admin/participants/:id', requireAdminAuth, async (req, res, next) => {
  try {
    await mutateState((state) => {
      if (state.event.status !== 'open') {
        const err = new Error('請先「回到許願階段」再移除名單');
        err.status = 409;
        throw err;
      }
      const idx = state.participants.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        const err = new Error('找不到該參加者');
        err.status = 404;
        throw err;
      }
      state.participants.splice(idx, 1);
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Trigger uniform random derangement — returns ONLY count/status, NEVER pairings or gifts
app.post('/api/admin/draw', requireAdminAuth, async (_req, res, next) => {
  try {
    const result = await mutateState((state) => {
      if (state.participants.length < 2) {
        const err = new Error('至少需要 2 位朋友填寫願望才能抽籤');
        err.status = 400;
        throw err;
      }

      const ids = state.participants.map((p) => p.id);
      state.assignments = createDerangement(ids);
      state.event.status = 'drawn';
      state.event.drawnAt = new Date().toISOString();
      state.event.revealedAt = null;
      return {
        ok: true,
        status: state.event.status,
        participantCount: state.assignments.length,
        drawnAt: state.event.drawnAt,
      };
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/api/admin/reopen', requireAdminAuth, async (_req, res, next) => {
  try {
    const result = await mutateState((state) => {
      state.assignments = [];
      state.event.status = 'open';
      state.event.drawnAt = null;
      state.event.revealedAt = null;
      return { ok: true, status: state.event.status };
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/api/admin/reveal', requireAdminAuth, async (_req, res, next) => {
  try {
    const result = await mutateState((state) => {
      if (state.event.status !== 'drawn' && state.event.status !== 'revealed') {
        const err = new Error('尚未進行抽籤，無法揭曉解答');
        err.status = 409;
        throw err;
      }
      state.event.status = 'revealed';
      state.event.revealedAt = new Date().toISOString();
      return { ok: true, status: state.event.status, revealedAt: state.event.revealedAt };
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/api/admin/reset', requireAdminAuth, async (_req, res, next) => {
  try {
    const result = await mutateState((state) => {
      state.participants = [];
      state.assignments = [];
      state.event.status = 'open';
      state.event.drawnAt = null;
      state.event.revealedAt = null;
      return { ok: true, status: state.event.status };
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Fallback to index.html for SPA
app.get('*', (_req, res) => {
  res.sendFile(path.resolve(__dirname, '../public/index.html'));
});

// Error handler
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) {
    console.error('[Server Error]', err);
  }
  res.status(status).json({ error: err.message || '伺服器發生錯誤，請稍後再試' });
});

app.listen(PORT, () => {
  console.log(`Gift Exchange server listening on http://localhost:${PORT} (storage: ${getStorageMode()})`);
  initStore()
    .then(() => {
      console.log(`Storage initialized successfully (${getStorageMode()})`);
    })
    .catch((err) => {
      console.error(`[Storage Init Warning] ${err.message}`);
    });
});
