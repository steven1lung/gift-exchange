/* ==========================================================================
   禮物交換爽爽局 — Client Application
   ========================================================================== */

const CJK_REGEX = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const BOPOMOFO_REGEX = /[\u3105-\u312f]/;

const BOPOMOFO_INITIALS = [
  'ㄅ', 'ㄆ', 'ㄇ', 'ㄈ', 'ㄉ', 'ㄊ', 'ㄋ', 'ㄌ', 'ㄍ', 'ㄎ', 'ㄏ',
  'ㄐ', 'ㄑ', 'ㄒ', 'ㄓ', 'ㄔ', 'ㄕ', 'ㄖ', 'ㄗ', 'ㄘ', 'ㄙ',
];

const BOPOMOFO_FINALS = [
  'ㄧ', 'ㄨ', 'ㄩ', 'ㄚ', 'ㄛ', 'ㄜ', 'ㄝ',
  'ㄞ', 'ㄟ', 'ㄠ', 'ㄡ', 'ㄢ', 'ㄣ', 'ㄤ', 'ㄥ', 'ㄦ',
];

const appState = {
  event: null,
  participants: [],
  activeTab: 'wish',
  initialTabSet: false,
  entryToken: localStorage.getItem('entry_token') || '',
  entryUnlocked: false,
  lastLookup: null,
  shielded: false,
  tutorialOpen: false,
  tutorialStep: 0,
  tutorialAnimating: false,
  tutorialFromEntry: false,
};

// DOM References
const el = {
  entryGate: document.getElementById('entry-gate'),
  entryGateCard: document.getElementById('entry-gate-card'),
  entryGateForm: document.getElementById('entry-gate-form'),
  inputEntryPassword: document.getElementById('input-entry-password'),
  entryGateError: document.getElementById('entry-gate-error'),
  btnEntrySubmit: document.getElementById('btn-entry-submit'),
  pageShell: document.getElementById('page-shell'),

  // Onboarding Tutorial Deck
  tutorialOverlay: document.getElementById('tutorial-overlay'),
  tutorialDeck: document.getElementById('tutorial-deck'),
  tutorialCards: Array.from(document.querySelectorAll('.tutorial-card')),
  tutorialStepPills: Array.from(document.querySelectorAll('.tutorial-step-pill')),
  tutorialCounter: document.getElementById('tutorial-counter'),
  btnTutorialPrev: document.getElementById('btn-tutorial-prev'),
  btnTutorialNext: document.getElementById('btn-tutorial-next'),
  btnTutorialSkip: document.getElementById('btn-tutorial-skip'),
  btnOpenTutorial: document.getElementById('btn-open-tutorial'),

  statusTag: document.getElementById('status-tag'),
  statusTagText: document.getElementById('status-tag-text'),
  metaBudget: document.getElementById('meta-budget'),
  metaCount: document.getElementById('meta-count'),
  metaDateWrap: document.getElementById('meta-date-wrap'),
  metaDate: document.getElementById('meta-date'),
  eventTitle: document.getElementById('event-title'),
  eventSubtitle: document.getElementById('event-subtitle'),

  // Tabs
  tabWish: document.getElementById('tab-wish'),
  tabDraw: document.getElementById('tab-draw'),
  tabReveal: document.getElementById('tab-reveal'),
  tabWishCount: document.getElementById('tab-wish-count'),
  panelWish: document.getElementById('panel-wish'),
  panelDraw: document.getElementById('panel-draw'),
  panelReveal: document.getElementById('panel-reveal'),

  // Wish Form
  wishFormCard: document.getElementById('wish-form-card'),
  wishForm: document.getElementById('wish-form'),
  inputName: document.getElementById('input-name'),
  duplicateNotice: document.getElementById('duplicate-name-notice'),
  inputGift: document.getElementById('input-gift'),
  inputPrice: document.getElementById('input-price'),
  priceLimitSuffix: document.getElementById('price-limit-suffix'),
  priceError: document.getElementById('price-error'),
  inputBopomofo: document.getElementById('input-bopomofo'),
  bopomofoError: document.getElementById('bopomofo-error'),
  cluePreviewTiles: document.getElementById('clue-preview-tiles'),
  cluePreviewMeta: document.getElementById('clue-preview-meta'),
  btnToggleKeypad: document.getElementById('btn-toggle-keypad'),
  bopomofoKeypad: document.getElementById('bopomofo-keypad'),
  keypadInitials: document.getElementById('keypad-initials'),
  keypadFinals: document.getElementById('keypad-finals'),
  inputNotes: document.getElementById('input-notes'),
  btnSubmitWish: document.getElementById('btn-submit-wish'),

  // Wish Receipt & Locked
  wishReceipt: document.getElementById('wish-receipt'),
  receiptTitle: document.getElementById('receipt-title'),
  receiptDesc: document.getElementById('receipt-desc'),
  receiptTiles: document.getElementById('receipt-tiles'),
  btnCopyLinkReceipt: document.getElementById('btn-copy-link-receipt'),
  btnNewWish: document.getElementById('btn-new-wish'),
  wishLockedCard: document.getElementById('wish-locked-card'),
  btnGoDraw: document.getElementById('btn-go-draw'),

  // Roster
  rosterCountLabel: document.getElementById('roster-count-label'),
  rosterChips: document.getElementById('roster-chips'),
  rosterEmpty: document.getElementById('roster-empty'),

  // Draw Lookup
  drawWaitingCard: document.getElementById('draw-waiting-card'),
  drawWaitingDesc: document.getElementById('draw-waiting-desc'),
  btnBackToWish: document.getElementById('btn-back-to-wish'),
  drawLookupWrap: document.getElementById('draw-lookup-wrap'),
  drawNameChips: document.getElementById('draw-name-chips'),
  drawLookupForm: document.getElementById('draw-lookup-form'),
  inputLookupName: document.getElementById('input-lookup-name'),
  btnLookupDraw: document.getElementById('btn-lookup-draw'),

  // Envelope Result
  envelopeCard: document.getElementById('envelope-card'),
  envelopeGiver: document.getElementById('envelope-giver'),
  envelopeBudget: document.getElementById('envelope-budget'),
  envelopeBody: document.getElementById('envelope-body'),
  shieldOverlay: document.getElementById('shield-overlay'),
  btnUnshield: document.getElementById('btn-unshield'),
  envelopeRecipient: document.getElementById('envelope-recipient'),
  envelopeTiles: document.getElementById('envelope-tiles'),
  envelopeClueCount: document.getElementById('envelope-clue-count'),
  btnCopyClue: document.getElementById('btn-copy-clue'),
  envelopeNotesBlock: document.getElementById('envelope-notes-block'),
  envelopeNotesText: document.getElementById('envelope-notes-text'),
  envelopeRevealedBox: document.getElementById('envelope-revealed-box'),
  envelopeRevealedGift: document.getElementById('envelope-revealed-gift'),
  btnToggleShield: document.getElementById('btn-toggle-shield'),
  btnClearLookup: document.getElementById('btn-clear-lookup'),

  // Reveal Panel
  revealCount: document.getElementById('reveal-count'),
  revealList: document.getElementById('reveal-list'),

  toastRegion: document.getElementById('toast-region'),
};

/* ==========================================================================
   Utilities
   ========================================================================== */

function showToast(message, type = 'default') {
  const node = document.createElement('div');
  node.className = `toast${type === 'error' ? ' toast--error' : ''}`;
  node.textContent = message;
  el.toastRegion.appendChild(node);
  setTimeout(() => {
    node.style.opacity = '0';
    node.style.transition = 'opacity 0.2s ease';
    setTimeout(() => node.remove(), 220);
  }, 2800);
}

async function copyText(text, successMsg) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    const temp = document.createElement('textarea');
    temp.value = text;
    temp.style.position = 'fixed';
    temp.style.opacity = '0';
    document.body.appendChild(temp);
    temp.select();
    document.execCommand('copy');
    temp.remove();
    showToast(successMsg);
  }
}

async function api(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (appState.entryToken) {
    headers['X-Entry-Token'] = appState.entryToken;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.code === 'ENTRY_REQUIRED') {
      lockEntryGate();
    }
    const err = new Error(data.error || '請求失敗，請稍後再試');
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

function normalizeName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function formatMoney(amount) {
  return `NT$ ${Number(amount).toLocaleString('zh-TW')}`;
}

/**
 * Renders Bopomofo clue characters into tactile typographic tiles.
 */
function renderBopomofoTiles(container, text, size = 'md', staggered = false) {
  container.innerHTML = '';
  const chars = Array.from(String(text || '').trim());
  if (!chars.length) return 0;

  let visibleCount = 0;
  chars.forEach((ch, idx) => {
    const span = document.createElement('span');
    if (ch === ' ') {
      span.className = 'bopomofo-tile bopomofo-tile--space';
      span.setAttribute('aria-hidden', 'true');
    } else {
      visibleCount += 1;
      span.className = `bopomofo-tile bopomofo-tile--${size}`;
      span.textContent = ch;
      if (staggered) {
        span.style.animationDelay = `${Math.min(idx * 65, 500)}ms`;
      }
    }
    container.appendChild(span);
  });

  return visibleCount;
}

/* ==========================================================================
   Keypad Setup
   ========================================================================== */

function initKeypad() {
  const appendChar = (ch) => {
    const input = el.inputBopomofo;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const next = input.value.slice(0, start) + ch + input.value.slice(end);
    if (next.length > 40) return;
    input.value = next;
    const caret = start + ch.length;
    input.focus();
    input.setSelectionRange(caret, caret);
    updateBopomofoPreview();
  };

  BOPOMOFO_INITIALS.forEach((sym) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'key-btn';
    btn.textContent = sym;
    btn.addEventListener('click', () => appendChar(sym));
    el.keypadInitials.appendChild(btn);
  });

  BOPOMOFO_FINALS.forEach((sym) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'key-btn';
    btn.textContent = sym;
    btn.addEventListener('click', () => appendChar(sym));
    el.keypadFinals.appendChild(btn);
  });

  el.bopomofoKeypad.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-key-action]');
    if (!btn) return;
    const action = btn.dataset.keyAction;
    const input = el.inputBopomofo;
    if (action === 'space') {
      appendChar(' ');
    } else if (action === 'backspace') {
      const chars = Array.from(input.value);
      chars.pop();
      input.value = chars.join('');
      input.focus();
      updateBopomofoPreview();
    } else if (action === 'clear') {
      input.value = '';
      input.focus();
      updateBopomofoPreview();
    }
  });

  el.btnToggleKeypad.addEventListener('click', () => {
    const isHidden = el.bopomofoKeypad.hidden;
    el.bopomofoKeypad.hidden = !isHidden;
    el.btnToggleKeypad.setAttribute('aria-expanded', String(isHidden));
    el.btnToggleKeypad.textContent = isHidden ? '收起注音快選鍵盤' : '開啟注音快選鍵盤';
  });
}

/* ==========================================================================
   Live Form Validation & Preview
   ========================================================================== */

function updateDuplicateNotice() {
  const norm = normalizeName(el.inputName.value);
  const exists = Boolean(norm) && appState.participants.some((p) => normalizeName(p.name) === norm);
  el.duplicateNotice.hidden = !exists;
  el.btnSubmitWish.textContent = exists ? '更新我的願望' : '送出我的願望';
}

function updatePriceValidation() {
  const limit = appState.event?.budgetLimit ?? 1000;
  const raw = el.inputPrice.value.trim();
  if (!raw) {
    el.priceError.hidden = true;
    el.inputPrice.classList.remove('is-error');
    return true;
  }
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    el.priceError.textContent = '請輸入正整數金額';
    el.priceError.hidden = false;
    el.inputPrice.classList.add('is-error');
    return false;
  }
  if (num > limit) {
    el.priceError.textContent = `不可超過本次預算上限 ${formatMoney(limit)}`;
    el.priceError.hidden = false;
    el.inputPrice.classList.add('is-error');
    return false;
  }
  el.priceError.hidden = true;
  el.inputPrice.classList.remove('is-error');
  return true;
}

function updateBopomofoPreview() {
  const val = el.inputBopomofo.value.trim();

  if (CJK_REGEX.test(val)) {
    el.bopomofoError.textContent = '偵測到中文字！為避免直接破梗，這欄請只輸入注音符號（例：ㄌㄧㄌㄅ）。';
    el.bopomofoError.hidden = false;
    el.inputBopomofo.classList.add('is-error');
  } else {
    el.bopomofoError.hidden = true;
    el.inputBopomofo.classList.remove('is-error');
  }

  if (!val) {
    el.cluePreviewTiles.innerHTML = '<span class="clue-preview-empty">輸入注音後，這裡會即時預覽對方看到的卡片樣式</span>';
    el.cluePreviewMeta.textContent = '';
    return;
  }

  const count = renderBopomofoTiles(el.cluePreviewTiles, val, 'md', false);
  el.cluePreviewMeta.textContent = `共 ${count} 字`;
}

/* ==========================================================================
   Rendering State
   ========================================================================== */

function setActiveTab(tabName) {
  appState.activeTab = tabName;
  const map = {
    wish: { btn: el.tabWish, panel: el.panelWish },
    draw: { btn: el.tabDraw, panel: el.panelDraw },
    reveal: { btn: el.tabReveal, panel: el.panelReveal },
  };

  Object.entries(map).forEach(([key, { btn, panel }]) => {
    const active = key === tabName;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
    panel.hidden = !active;
  });

  if (tabName === 'reveal' && appState.event?.status === 'revealed') {
    loadRevealList();
  }
}

function renderAll() {
  const { event, participants } = appState;
  if (!event) return;

  // Document & Hero
  document.title = `${event.title} — 禮物交換爽爽局`;
  el.eventTitle.textContent = event.title;
  el.eventSubtitle.textContent = event.subtitle || `預算上限 ${formatMoney(event.budgetLimit)}`;
  el.metaBudget.textContent = `預算上限 ${formatMoney(event.budgetLimit)}`;
  el.metaCount.textContent = `${participants.length} 位朋友已許願`;
  if (event.exchangeDate) {
    el.metaDate.textContent = event.exchangeDate;
    el.metaDateWrap.hidden = false;
  } else {
    el.metaDateWrap.hidden = true;
  }

  // Price input bounds
  el.inputPrice.max = String(event.budgetLimit);
  el.priceLimitSuffix.textContent = `上限 ${Number(event.budgetLimit).toLocaleString('zh-TW')}`;

  // Status Tag
  el.statusTag.dataset.status = event.status;
  const statusLabels = {
    open: '許願募集中',
    drawn: '已抽籤・可查詢',
    revealed: '派對已揭曉',
  };
  el.statusTagText.textContent = statusLabels[event.status] || '許願募集中';

  // Tabs
  el.tabWishCount.textContent = String(participants.length);
  el.tabReveal.hidden = event.status !== 'revealed';

  // Smart default tab on initial load
  if (!appState.initialTabSet) {
    appState.initialTabSet = true;
    if (event.status === 'drawn') {
      setActiveTab('draw');
    } else if (event.status === 'revealed') {
      setActiveTab('reveal');
    } else {
      setActiveTab('wish');
    }
  } else if (event.status !== 'revealed' && appState.activeTab === 'reveal') {
    setActiveTab('draw');
  }

  // Panel 01: Wish Form vs Locked
  const isOpen = event.status === 'open';
  el.wishLockedCard.hidden = isOpen;
  if (!isOpen) {
    el.wishFormCard.hidden = true;
    el.wishReceipt.hidden = true;
  } else if (el.wishReceipt.hidden) {
    el.wishFormCard.hidden = false;
  }

  // Roster chips (names only)
  el.rosterCountLabel.textContent = `${participants.length} 位`;
  el.rosterChips.innerHTML = '';
  el.rosterEmpty.hidden = participants.length > 0;
  participants.forEach((p) => {
    const chip = document.createElement('span');
    chip.className = 'roster-chip';
    chip.textContent = p.name;
    el.rosterChips.appendChild(chip);
  });

  // Panel 02: Draw Waiting vs Lookup
  el.drawWaitingCard.hidden = !isOpen;
  el.drawLookupWrap.hidden = isOpen;
  el.drawWaitingDesc.textContent = `目前已有 ${participants.length} 位朋友完成填寫。等大家都填完並完成抽籤後，就會開放回來揭曉你的送禮對象。`;

  // Quick-select chips for draw lookup
  el.drawNameChips.innerHTML = '';
  const currentInputNorm = normalizeName(el.inputLookupName.value);
  participants.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'select-chip';
    if (currentInputNorm && normalizeName(p.name) === currentInputNorm) {
      btn.classList.add('is-selected');
    }
    btn.textContent = p.name;
    btn.addEventListener('click', () => {
      el.inputLookupName.value = p.name;
      el.drawNameChips.querySelectorAll('.select-chip').forEach((c) => c.classList.remove('is-selected'));
      btn.classList.add('is-selected');
    });
    el.drawNameChips.appendChild(btn);
  });

  if (isOpen) {
    el.envelopeCard.hidden = true;
    appState.lastLookup = null;
  }

  updateDuplicateNotice();
}

/* ==========================================================================
   Onboarding Animated Tutorial Card Deck
   ========================================================================== */

const TUTORIAL_SEEN_KEY = 'gift_exchange_tutorial_seen_v1';
let tutorialAnimTimer = null;
let tutorialCloseTimer = null;

function syncTutorialChrome(stepIndex) {
  const total = el.tutorialCards.length;
  el.tutorialDeck.dataset.step = String(stepIndex);
  el.tutorialCounter.textContent = `${String(stepIndex + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  el.btnTutorialPrev.disabled = stepIndex === 0;

  const isLast = stepIndex === total - 1;
  if (isLast) {
    const isOpen = !appState.event || appState.event.status === 'open';
    el.btnTutorialNext.textContent = isOpen ? '懂了，開始許願 →' : '懂了，前往查看 →';
  } else {
    el.btnTutorialNext.textContent = '下一張 →';
  }

  el.tutorialStepPills.forEach((pill, idx) => {
    pill.classList.toggle('is-active', idx === stepIndex);
    pill.classList.toggle('is-done', idx < stepIndex);
    pill.setAttribute('aria-selected', idx === stepIndex ? 'true' : 'false');
  });
}

function clearTutorialAnimClasses() {
  el.tutorialCards.forEach((card) => {
    card.classList.remove('anim-enter-next', 'anim-exit-next', 'anim-enter-prev', 'anim-exit-prev');
  });
}

function openTutorial({ fromEntry = false } = {}) {
  if (!el.tutorialOverlay || el.tutorialCards.length === 0) return;

  if (tutorialCloseTimer) {
    clearTimeout(tutorialCloseTimer);
    tutorialCloseTimer = null;
  }
  if (tutorialAnimTimer) {
    clearTimeout(tutorialAnimTimer);
    tutorialAnimTimer = null;
  }

  appState.tutorialOpen = true;
  appState.tutorialStep = 0;
  appState.tutorialAnimating = false;
  appState.tutorialFromEntry = fromEntry;

  clearTutorialAnimClasses();
  el.tutorialCards.forEach((card, idx) => {
    card.classList.toggle('is-active', idx === 0);
  });

  syncTutorialChrome(0);
  el.tutorialOverlay.classList.remove('is-closing');
  el.tutorialOverlay.hidden = false;
  document.body.style.overflow = 'hidden';

  setTimeout(() => el.btnTutorialNext?.focus(), 80);
}

function goToTutorialStep(targetIndex) {
  const total = el.tutorialCards.length;
  if (!appState.tutorialOpen || appState.tutorialAnimating) return;

  const clamped = Math.max(0, Math.min(total - 1, targetIndex));
  const current = appState.tutorialStep;
  if (clamped === current) return;

  const goingNext = clamped > current;
  const currentCard = el.tutorialCards[current];
  const nextCard = el.tutorialCards[clamped];

  appState.tutorialAnimating = true;
  appState.tutorialStep = clamped;
  syncTutorialChrome(clamped);

  clearTutorialAnimClasses();
  currentCard.classList.remove('is-active');
  currentCard.classList.add(goingNext ? 'anim-exit-next' : 'anim-exit-prev');
  nextCard.classList.add('is-active', goingNext ? 'anim-enter-next' : 'anim-enter-prev');

  tutorialAnimTimer = setTimeout(() => {
    clearTutorialAnimClasses();
    el.tutorialCards.forEach((card, idx) => {
      card.classList.toggle('is-active', idx === appState.tutorialStep);
    });
    appState.tutorialAnimating = false;
    tutorialAnimTimer = null;
  }, 440);
}

function closeTutorial() {
  if (!appState.tutorialOpen) return;

  localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
  const fromEntry = appState.tutorialFromEntry;
  appState.tutorialOpen = false;
  appState.tutorialAnimating = false;
  appState.tutorialFromEntry = false;

  if (tutorialAnimTimer) {
    clearTimeout(tutorialAnimTimer);
    tutorialAnimTimer = null;
  }

  el.tutorialOverlay.classList.add('is-closing');
  tutorialCloseTimer = setTimeout(() => {
    el.tutorialOverlay.hidden = true;
    el.tutorialOverlay.classList.remove('is-closing');
    document.body.style.overflow = '';
    tutorialCloseTimer = null;
    if (fromEntry) {
      showToast('歡迎進入禮物交換爽爽局！');
    }
  }, 260);
}

/* ==========================================================================
   Entrance Gate & Data Fetching
   ========================================================================== */

function lockEntryGate() {
  appState.entryUnlocked = false;
  appState.entryToken = '';
  appState.tutorialOpen = false;
  localStorage.removeItem('entry_token');
  el.tutorialOverlay.hidden = true;
  document.body.style.overflow = '';
  el.pageShell.hidden = true;
  el.entryGate.hidden = false;
  setTimeout(() => el.inputEntryPassword?.focus(), 60);
}

function unlockEntryGate() {
  appState.entryUnlocked = true;
  el.entryGate.hidden = true;
  el.pageShell.hidden = false;
}

async function handleEntrySubmit(e) {
  e.preventDefault();
  const password = el.inputEntryPassword.value.trim();
  if (!password) {
    el.entryGateError.textContent = '請輸入通關密語';
    el.entryGateError.hidden = false;
    el.inputEntryPassword.focus();
    return;
  }

  el.btnEntrySubmit.disabled = true;
  el.entryGateError.hidden = true;
  try {
    const data = await api('/api/entry/verify', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    appState.entryToken = data.token;
    localStorage.setItem('entry_token', data.token);
    el.inputEntryPassword.value = '';
    unlockEntryGate();
    await fetchState({ skipAutoTutorial: true });
    openTutorial({ fromEntry: true });
  } catch (err) {
    el.entryGateError.textContent = err.message || '通關密語不正確，請再試一次';
    el.entryGateError.hidden = false;
    el.entryGateCard.classList.remove('is-shaking');
    void el.entryGateCard.offsetWidth;
    el.entryGateCard.classList.add('is-shaking');
    el.inputEntryPassword.select();
  } finally {
    el.btnEntrySubmit.disabled = false;
  }
}

async function fetchState({ skipAutoTutorial = false } = {}) {
  if (!appState.entryToken) {
    lockEntryGate();
    return;
  }
  try {
    const data = await api('/api/state');
    appState.event = data.event;
    appState.participants = data.participants || [];
    unlockEntryGate();
    renderAll();
    if (!skipAutoTutorial && !appState.tutorialOpen && !localStorage.getItem(TUTORIAL_SEEN_KEY)) {
      openTutorial({ fromEntry: false });
    }
  } catch (err) {
    if (err.code === 'ENTRY_REQUIRED') return;
    showToast(err.message || '無法連線至伺服器', 'error');
  }
}

async function handleWishSubmit(e) {
  e.preventDefault();

  const name = el.inputName.value.trim();
  const giftName = el.inputGift.value.trim();
  const bopomofo = el.inputBopomofo.value.trim();
  const notes = el.inputNotes.value.trim();
  const estimatedPrice = el.inputPrice.value.trim();

  if (!name) {
    showToast('請輸入你的名字', 'error');
    el.inputName.focus();
    return;
  }
  if (!giftName) {
    showToast('請輸入心願禮物名稱', 'error');
    el.inputGift.focus();
    return;
  }
  if (!updatePriceValidation()) {
    el.inputPrice.focus();
    return;
  }
  if (!bopomofo) {
    showToast('請輸入禮物注音提示（例：ㄌㄧㄌㄅ）', 'error');
    el.inputBopomofo.focus();
    return;
  }
  if (CJK_REGEX.test(bopomofo)) {
    showToast('注音提示中不可包含中文字，以免破梗', 'error');
    el.inputBopomofo.focus();
    return;
  }
  if (!BOPOMOFO_REGEX.test(bopomofo)) {
    showToast('注音提示請至少包含注音符號（例：ㄌㄧㄌㄅ）', 'error');
    el.inputBopomofo.focus();
    return;
  }

  el.btnSubmitWish.disabled = true;
  try {
    const res = await api('/api/wishes', {
      method: 'POST',
      body: JSON.stringify({
        name,
        giftName,
        bopomofo,
        estimatedPrice: estimatedPrice ? Number(estimatedPrice) : null,
        notes,
      }),
    });

    el.receiptTitle.textContent = res.updated
      ? `已更新 ${res.participant.name} 的願望`
      : `已收到 ${res.participant.name} 的願望`;
    el.receiptDesc.textContent = '禮物名稱已保密收藏，抽到你的人只會看到以下注音線索：';
    renderBopomofoTiles(el.receiptTiles, res.participant.bopomofo, 'md', false);

    el.wishFormCard.hidden = true;
    el.wishReceipt.hidden = false;
    el.wishForm.reset();
    updateBopomofoPreview();
    await fetchState();
    showToast(res.updated ? '願望已更新' : '許願成功！');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.btnSubmitWish.disabled = false;
  }
}

async function handleDrawLookup(e) {
  e.preventDefault();
  const name = el.inputLookupName.value.trim();
  if (!name) {
    showToast('請點選或輸入你的名字', 'error');
    el.inputLookupName.focus();
    return;
  }

  const confirmed = window.confirm(`確定你是「${name}」本人嗎？為避免不小心看到別人的抽籤結果，請確認後再拆開籤紙。`);
  if (!confirmed) return;

  el.btnLookupDraw.disabled = true;
  try {
    const data = await api('/api/draw/lookup', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });

    appState.lastLookup = data;
    appState.shielded = false;
    renderEnvelope(data);
    el.envelopeCard.hidden = false;
    el.envelopeCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    el.btnLookupDraw.disabled = false;
  }
}

function renderEnvelope(data) {
  el.envelopeGiver.textContent = `${data.giverName} 的交換籤紙`;
  el.envelopeBudget.textContent = `預算 ${formatMoney(data.budgetLimit)} 內`;
  el.envelopeRecipient.textContent = data.receiver.name;

  const count = renderBopomofoTiles(el.envelopeTiles, data.receiver.bopomofo, 'lg', true);
  el.envelopeClueCount.textContent = `共 ${count} 字線索`;

  if (data.receiver.notes) {
    el.envelopeNotesText.textContent = data.receiver.notes;
    el.envelopeNotesBlock.hidden = false;
  } else {
    el.envelopeNotesBlock.hidden = true;
  }

  if (data.status === 'revealed' && data.receiver.giftName) {
    const pricePart = data.receiver.estimatedPrice ? `（預估 ${formatMoney(data.receiver.estimatedPrice)}）` : '';
    el.envelopeRevealedGift.textContent = `${data.receiver.giftName}${pricePart}`;
    el.envelopeRevealedBox.hidden = false;
  } else {
    el.envelopeRevealedBox.hidden = true;
  }

  updateShieldUI();
}

function updateShieldUI() {
  el.envelopeBody.classList.toggle('is-shielded', appState.shielded);
  el.shieldOverlay.hidden = !appState.shielded;
  el.btnToggleShield.textContent = appState.shielded ? '取消遮蔽' : '暫時遮蔽（防偷看）';
}

async function loadRevealList() {
  try {
    const data = await api('/api/reveal');
    el.revealCount.textContent = `共 ${data.pairs.length} 組配對`;
    el.revealList.innerHTML = '';

    data.pairs.forEach((pair) => {
      const card = document.createElement('article');
      card.className = 'reveal-item';

      const left = document.createElement('div');
      const pairLine = document.createElement('div');
      pairLine.className = 'reveal-pair';

      const giverStrong = document.createElement('strong');
      giverStrong.textContent = pair.giverName;
      const arrow = document.createElement('span');
      arrow.textContent = '送給';
      const receiverStrong = document.createElement('strong');
      receiverStrong.textContent = pair.receiverName;
      pairLine.append(giverStrong, arrow, receiverStrong);

      const giftLine = document.createElement('div');
      const giftSpan = document.createElement('span');
      giftSpan.className = 'reveal-gift';
      giftSpan.textContent = pair.giftName;
      giftLine.appendChild(giftSpan);

      if (pair.estimatedPrice) {
        const priceSpan = document.createElement('span');
        priceSpan.className = 'reveal-price';
        priceSpan.textContent = formatMoney(pair.estimatedPrice);
        giftLine.appendChild(priceSpan);
      }

      left.append(pairLine, giftLine);

      if (pair.notes) {
        const notesP = document.createElement('p');
        notesP.className = 'reveal-notes';
        notesP.textContent = `備註：${pair.notes}`;
        left.appendChild(notesP);
      }

      const right = document.createElement('div');
      right.className = 'reveal-tiles';
      renderBopomofoTiles(right, pair.bopomofo, 'sm', false);

      card.append(left, right);
      el.revealList.appendChild(card);
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ==========================================================================
   Event Wiring & Bootstrap
   ========================================================================== */

function bindEvents() {
  // Entrance password gate
  el.entryGateForm.addEventListener('submit', handleEntrySubmit);
  el.inputEntryPassword.addEventListener('input', () => {
    el.entryGateError.hidden = true;
  });

  // Onboarding animated tutorial deck
  el.btnOpenTutorial?.addEventListener('click', () => openTutorial({ fromEntry: false }));
  el.btnTutorialSkip?.addEventListener('click', closeTutorial);
  el.btnTutorialPrev?.addEventListener('click', () => goToTutorialStep(appState.tutorialStep - 1));
  el.btnTutorialNext?.addEventListener('click', () => {
    if (appState.tutorialStep >= el.tutorialCards.length - 1) {
      closeTutorial();
    } else {
      goToTutorialStep(appState.tutorialStep + 1);
    }
  });

  el.tutorialStepPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      const idx = Number(pill.dataset.tutorialGoto);
      if (Number.isInteger(idx)) goToTutorialStep(idx);
    });
  });

  // Touch swipe on tutorial deck for mobile (LINE in-app browser)
  let touchStartX = 0;
  let touchStartY = 0;
  el.tutorialDeck?.addEventListener(
    'touchstart',
    (e) => {
      if (!e.touches.length) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true },
  );
  el.tutorialDeck?.addEventListener(
    'touchend',
    (e) => {
      if (!appState.tutorialOpen || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) {
          if (appState.tutorialStep < el.tutorialCards.length - 1) {
            goToTutorialStep(appState.tutorialStep + 1);
          }
        } else if (appState.tutorialStep > 0) {
          goToTutorialStep(appState.tutorialStep - 1);
        }
      }
    },
    { passive: true },
  );

  // Keyboard navigation while tutorial overlay is active
  document.addEventListener('keydown', (e) => {
    if (!appState.tutorialOpen) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (appState.tutorialStep < el.tutorialCards.length - 1) {
        goToTutorialStep(appState.tutorialStep + 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (appState.tutorialStep > 0) {
        goToTutorialStep(appState.tutorialStep - 1);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeTutorial();
    }
  });

  // Tabs
  el.tabWish.addEventListener('click', () => {
    setActiveTab('wish');
    fetchState();
  });
  el.tabDraw.addEventListener('click', () => {
    setActiveTab('draw');
    fetchState();
  });
  el.tabReveal.addEventListener('click', () => {
    setActiveTab('reveal');
    fetchState();
  });

  // Wish form interactions
  el.inputName.addEventListener('input', updateDuplicateNotice);
  el.inputPrice.addEventListener('input', updatePriceValidation);
  el.inputBopomofo.addEventListener('input', updateBopomofoPreview);
  el.wishForm.addEventListener('submit', handleWishSubmit);

  el.btnNewWish.addEventListener('click', () => {
    el.wishReceipt.hidden = true;
    el.wishFormCard.hidden = false;
    el.inputName.focus();
  });

  el.btnCopyLinkReceipt.addEventListener('click', () => {
    copyText(window.location.href, '已複製活動連結，快貼到群組給朋友！');
  });

  el.btnGoDraw.addEventListener('click', () => setActiveTab('draw'));
  el.btnBackToWish.addEventListener('click', () => setActiveTab('wish'));

  // Draw lookup interactions
  el.drawLookupForm.addEventListener('submit', handleDrawLookup);
  el.inputLookupName.addEventListener('input', () => {
    const norm = normalizeName(el.inputLookupName.value);
    el.drawNameChips.querySelectorAll('.select-chip').forEach((chip) => {
      chip.classList.toggle('is-selected', Boolean(norm) && normalizeName(chip.textContent) === norm);
    });
  });

  el.btnCopyClue.addEventListener('click', () => {
    if (!appState.lastLookup) return;
    const { name, bopomofo } = appState.lastLookup.receiver;
    copyText(`${name} 的禮物注音提示：${bopomofo}`, '已複製注音線索');
  });

  el.btnToggleShield.addEventListener('click', () => {
    appState.shielded = !appState.shielded;
    updateShieldUI();
  });
  el.btnUnshield.addEventListener('click', () => {
    appState.shielded = false;
    updateShieldUI();
  });
  el.btnClearLookup.addEventListener('click', () => {
    el.envelopeCard.hidden = true;
    appState.lastLookup = null;
  });

  // Keep state fresh when friends switch back from LINE
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && appState.entryUnlocked) {
      fetchState();
    }
  });
}

initKeypad();
bindEvents();
if (appState.entryToken) {
  fetchState();
} else {
  lockEntryGate();
}
