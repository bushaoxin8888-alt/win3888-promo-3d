/* ============ 方案 C：1:1 真机 PG《赏金船长 Captain's Bounty》5×3 连消试玩脚本 ============ */
import { initLandingUI } from './shared/ui.js';
import { createCasinoAudio } from './shared/audio.js';

const SYMS = {
  wild: './assets/pg/captain/sym-wild.png',
  scatter: './assets/pg/captain/sym-scatter.png',
  pirate: './assets/pg/captain/sym-pirate.png',
  compass: './assets/pg/captain/sym-compass.png',
  hook: './assets/pg/captain/sym-hook.png',
  bottle: './assets/pg/captain/sym-bottle.png',
  a: './assets/pg/captain/sym-a.png',
  k: './assets/pg/captain/sym-k.png',
  q: './assets/pg/captain/sym-q.png',
  j: './assets/pg/captain/sym-j.png',
};
const BLUR_POOL = [
  './assets/pg/captain/blur-wild.png',
  './assets/pg/captain/blur-pirate.png',
  './assets/pg/captain/blur-compass.png',
  './assets/pg/captain/blur-a.png',
  './assets/pg/captain/blur-k.png',
  './assets/pg/captain/blur-q.png',
];

const COLS = 5;
const ROWS = 3;
const BET_STEPS = [5, 10, 20, 50];

// 初始静态展示盘面（复刻真机饱满高级构图）
const INITIAL_BOARD = [
  ['compass', 'scatter', 'scatter', 'k', 'k'],
  ['pirate', 'k', 'q', 'a', 'bottle'],
  ['hook', 'q', 'a', 'hook', 'pirate'],
];

// 第 1 把剧本（2 连消：x1 -> x2，累计 +MX$ 380）
const SPIN_1_SCRIPT = {
  start: [
    ['compass', 'pirate', 'compass', 'wild', 'k'],
    ['pirate', 'wild', 'compass', 'hook', 'a'],
    ['bottle', 'k', 'q', 'a', 'j'],
  ],
  cascades: [
    {
      mult: 1,
      gain: 120,
      label: '¡CASCADA x1! +MX$ 120',
      winCells: [
        [0, 0], [0, 1], [0, 2], [0, 3],
        [1, 1], [1, 2],
      ],
      refill: {
        0: ['bottle'],
        1: ['pirate', 'hook'],
        2: ['wild', 'pirate'],
        3: ['compass'],
      },
    },
    {
      mult: 2,
      gain: 260,
      label: '¡CASCADA x2! +MX$ 260',
      winCells: [
        [1, 0], [1, 1], [0, 2], [1, 2], [2, 2],
      ],
      refill: {
        0: ['k'],
        1: ['q'],
        2: ['a', 'k'],
      },
    },
  ],
};

// 第 2 把剧本（4 连瀑布狂爆：x1 -> x2 -> x3 -> x5，累计直冲 MX$ 3,888 并拉起赏金船长原版三阶段大赢秀！）
const SPIN_2_SCRIPT = {
  start: [
    ['bottle', 'bottle', 'wild', 'bottle', 'k'],
    ['hook', 'compass', 'pirate', 'compass', 'a'],
    ['a', 'k', 'q', 'j', 'pirate'],
  ],
  cascades: [
    {
      mult: 1,
      gain: 240,
      label: '¡CASCADA x1! +MX$ 240',
      winCells: [[0, 0], [0, 1], [0, 2], [0, 3]],
      refill: { 0: ['compass'], 1: ['wild'], 2: ['compass'], 3: ['wild'] },
    },
    {
      mult: 2,
      gain: 480,
      label: '¡CASCADA x2! +MX$ 480',
      winCells: [[0, 0], [1, 1], [0, 2], [0, 3], [1, 3]],
      refill: { 0: ['pirate'], 1: ['pirate'], 2: ['wild'], 3: ['pirate', 'pirate'] },
    },
    {
      mult: 3,
      gain: 880,
      label: '¡CASCADA x3! +MX$ 880',
      winCells: [[0, 0], [0, 1], [0, 2], [1, 2], [0, 3], [1, 3]],
      refill: { 0: ['pirate'], 1: ['wild'], 2: ['pirate', 'wild'], 3: ['wild', 'pirate'] },
    },
    {
      mult: 5,
      gain: 2288,
      label: '☠️ ¡MÁXIMO x5! +MX$ 2,288',
      winCells: [
        [0, 0], [0, 1], [0, 2], [0, 3],
        [1, 1], [1, 2], [1, 3], [2, 4],
      ],
      refill: null,
    },
  ],
};

const soundBtn = document.getElementById('sound');
const audio = createCasinoAudio(soundBtn, 'chest');

const ui = initLandingUI({
  pageKey: 'aztec-chest',
  audio,
  onReset: () => resetGame(),
});

// 同步抽屉内无痕跳转 143 链接（左侧按钮改为触发本地免费旋转，不外跳）
const drawerClaim = document.getElementById('drawer-claim');
if (drawerClaim) { drawerClaim.href = ui.claimUrl; drawerClaim.setAttribute('rel', 'noreferrer noopener'); }

// 原版海盗背景乐双音轨：优先绑定原生 <audio autoplay> 标签以便 HTML 解析期即热启预加载
const bgmMg = document.getElementById('cb-bgm-mg') || new Audio('./assets/pg/captain/bgm-mg.mp3');
bgmMg.loop = true;
bgmMg.volume = 0.42;
const bgmBonus = document.getElementById('cb-bgm-bonus') || new Audio('./assets/pg/captain/bgm-bonus.mp3');
bgmBonus.loop = true;
bgmBonus.volume = 0.48;

const soundPromptEl = document.getElementById('cb-sound-prompt');
let activeBgm = bgmMg;
let bgmStarted = false;
let inBigWin = false;

function syncBgmMute() {
  const muted = soundBtn.getAttribute('aria-pressed') === 'false';
  bgmMg.muted = muted;
  bgmBonus.muted = muted;
}

function hideSoundPrompt() {
  if (soundPromptEl) soundPromptEl.classList.remove('show');
}

function showSoundPrompt() {
  if (soundPromptEl && soundBtn.getAttribute('aria-pressed') === 'true') {
    soundPromptEl.classList.add('show');
  }
}

function switchBgm(target) {
  const other = target === bgmMg ? bgmBonus : bgmMg;
  try {
    other.pause();
    other.currentTime = 0;
  } catch {}
  activeBgm = target;
  if (inBigWin) return;
  syncBgmMute();
  if (soundBtn.getAttribute('aria-pressed') === 'false') return;
  target.volume = target === bgmBonus ? 0.48 : 0.42;
  const p = target.play();
  if (p && typeof p.then === 'function') {
    p.then(() => {
      bgmStarted = true;
      hideSoundPrompt();
    }).catch(() => {
      if (!bgmStarted) showSoundPrompt();
    });
  }
}

function tryStartBgm(target = activeBgm) {
  activeBgm = target;
  if (inBigWin) return;
  if (soundBtn.getAttribute('aria-pressed') === 'false') {
    syncBgmMute();
    hideSoundPrompt();
    return;
  }
  audio.unlock();
  target.muted = false;
  target.volume = target === bgmBonus ? 0.48 : 0.42;
  const p = target.play();
  if (p && typeof p.then === 'function') {
    p.then(() => {
      bgmStarted = true;
      hideSoundPrompt();
      removeUnlockListeners();
    }).catch(() => {
      // 浏览器无手势拦截有声自动播放时：静音预热解码流，用户任意轻触/滚轮 0ms 立即取消静音出声
      target.muted = true;
      target.play().catch(() => {});
      showSoundPrompt();
    });
  }
}

function onFirstGestureUnlock() {
  if (soundBtn.getAttribute('aria-pressed') === 'false') {
    removeUnlockListeners();
    return;
  }
  audio.unlock();
  if (!inBigWin) {
    activeBgm.muted = false;
    activeBgm.volume = activeBgm === bgmBonus ? 0.48 : 0.42;
    const p = activeBgm.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        bgmStarted = true;
        hideSoundPrompt();
        removeUnlockListeners();
      }).catch(() => {});
    }
  }
}

function removeUnlockListeners() {
  window.removeEventListener('pointerdown', onFirstGestureUnlock, true);
  window.removeEventListener('touchstart', onFirstGestureUnlock, true);
  window.removeEventListener('click', onFirstGestureUnlock, true);
  window.removeEventListener('keydown', onFirstGestureUnlock, true);
  window.removeEventListener('wheel', onFirstGestureUnlock, true);
}

window.addEventListener('pointerdown', onFirstGestureUnlock, { capture: true, passive: true });
window.addEventListener('touchstart', onFirstGestureUnlock, { capture: true, passive: true });
window.addEventListener('click', onFirstGestureUnlock, { capture: true, passive: true });
window.addEventListener('keydown', onFirstGestureUnlock, { capture: true, passive: true });
window.addEventListener('wheel', onFirstGestureUnlock, { capture: true, passive: true });

if (soundPromptEl) {
  soundPromptEl.addEventListener('click', (e) => {
    e.stopPropagation();
    tryStartBgm(activeBgm);
    audio.playClick();
  });
}

soundBtn.addEventListener('click', () => {
  syncBgmMute();
  const on = soundBtn.getAttribute('aria-pressed') === 'true';
  if (!on) {
    hideSoundPrompt();
  } else if (!inBigWin) {
    tryStartBgm(activeBgm);
  }
});

/* ============ DOM 引用与状态 ============ */
const shellEl = document.getElementById('cb-shell');
const gridEl = document.getElementById('cb-grid');
const fxCanvas = document.getElementById('cb-fx-canvas');
const fxCtx = fxCanvas.getContext('2d');
const floatWinEl = document.getElementById('cb-float-win');
const infoTextEl = document.getElementById('cb-info-text');
const freeLabelEl = document.getElementById('cb-free-label');
const balanceEl = document.getElementById('cb-balance');
const betEl = document.getElementById('cb-bet');
const winEl = document.getElementById('cb-win');
const spinBtn = document.getElementById('go');
const sideSpinBtn = document.getElementById('side-spin');
const sideSpinText = document.getElementById('side-spin-text');
const sideStatusEl = document.getElementById('cb-side-status');
const spinBadgeEl = document.getElementById('cb-spin-badge');
const spinHintEl = document.getElementById('cb-spin-hint');
const turboBtn = document.getElementById('btn-turbo');
const autoBtn = document.getElementById('btn-auto');
const minusBtn = document.getElementById('btn-minus');
const plusBtn = document.getElementById('btn-plus');
const menuBtn = document.getElementById('btn-menu');
const drawerEl = document.getElementById('cb-drawer');
const drawerClose = document.getElementById('cb-drawer-close');
const mtpSlots = Array.from(document.querySelectorAll('.cb-mtp-slot'));

let board = INITIAL_BOARD.map((row) => [...row]);
let cells = [];
let balance = 100;
let betIdx = 1;
let spinsLeft = 2;
let busy = false;
let turbo = false;
let autoPlay = false;

const sleep = (ms) => new Promise((r) => setTimeout(r, turbo ? Math.max(80, Math.round(ms * 0.52)) : ms));
const fmt = (n) => `MX$ ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function updateHud({ win = 0, mult = 1 } = {}) {
  balanceEl.textContent = fmt(balance);
  betEl.textContent = fmt(BET_STEPS[betIdx]);
  winEl.textContent = fmt(win);
  spinBadgeEl.textContent = String(spinsLeft);
  freeLabelEl.textContent = spinsLeft > 0 ? `${spinsLeft} GIRO${spinsLeft > 1 ? 'S' : ''} GRATIS` : '¡SÚPER PREMIO!';
  if (sideStatusEl) {
    sideStatusEl.innerHTML = `Giros gratis: <b>${spinsLeft} / 2</b>`;
  }
  if (sideSpinText) {
    sideSpinText.textContent = spinsLeft === 2
      ? '¡Girar Gratis Ahora!'
      : spinsLeft === 1
        ? '¡Último Giro x5!'
        : '¡Premio Desbloqueado!';
  }
  mtpSlots.forEach((slot) => {
    slot.classList.toggle('active', Number(slot.dataset.mult) === mult);
  });
}

function setInfo(html) {
  infoTextEl.innerHTML = html;
}

function showFloatWin(text) {
  floatWinEl.textContent = text;
  floatWinEl.classList.remove('show');
  void floatWinEl.offsetWidth;
  floatWinEl.classList.add('show');
}

function shakeShell() {
  shellEl.classList.remove('shake');
  void shellEl.offsetWidth;
  shellEl.classList.add('shake');
}

/* ============ 网格渲染与爆发粒子 ============ */
function buildGrid() {
  gridEl.innerHTML = '';
  cells = [];
  for (let r = 0; r < ROWS; r++) {
    const rowArr = [];
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement('div');
      cell.className = 'cb-cell';
      const img = document.createElement('img');
      img.src = SYMS[board[r][c]];
      img.alt = board[r][c];
      cell.appendChild(img);
      gridEl.appendChild(cell);
      rowArr.push({ cell, img });
    }
    cells.push(rowArr);
  }
}

function setCellSym(r, c, key) {
  board[r][c] = key;
  cells[r][c].img.src = SYMS[key];
  cells[r][c].img.alt = key;
}

// 爆炸金光碎片 Canvas
let particles = [];
let pRaf = 0;
function resizeFx() {
  const rect = fxCanvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  fxCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
  fxCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeFx);

function burstCellSparks(winCells) {
  resizeFx();
  const wrapRect = fxCanvas.getBoundingClientRect();
  for (const [r, c] of winCells) {
    const cr = cells[r][c].cell.getBoundingClientRect();
    const cx = cr.left - wrapRect.left + cr.width / 2;
    const cy = cr.top - wrapRect.top + cr.height / 2;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 190;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        r: 2.5 + Math.random() * 4,
      });
    }
  }
  if (!pRaf) stepSparks();
}

let lastPt = performance.now();
function stepSparks() {
  pRaf = requestAnimationFrame(stepSparks);
  const now = performance.now();
  const dt = Math.min(0.04, (now - lastPt) / 1000);
  lastPt = now;
  const w = fxCanvas.clientWidth;
  const h = fxCanvas.clientHeight;
  fxCtx.clearRect(0, 0, w, h);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 320 * dt;
    const alpha = 1 - p.life / p.maxLife;
    fxCtx.fillStyle = `rgba(255, 224, 92, ${alpha})`;
    fxCtx.beginPath();
    fxCtx.arc(p.x, p.y, p.r * alpha, 0, Math.PI * 2);
    fxCtx.fill();
  }
  if (particles.length === 0) {
    cancelAnimationFrame(pRaf);
    pRaf = 0;
  }
}

/* ============ 真机 5 列错峰滚轴与瀑布连消演出 ============ */
async function spinToBoard(targetBoard) {
  audio.playReelSpin();
  spinBtn.classList.add('spinning');
  // 全部切模糊滚动状态
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      cells[r][c].cell.classList.remove('win', 'explode', 'drop', 'landed');
      cells[r][c].cell.classList.add('spinning');
      cells[r][c].img.src = BLUR_POOL[(c * 3 + r) % BLUR_POOL.length];
    }
  }
  // 模糊帧动态切换
  let ticks = 0;
  const blurTimer = setInterval(() => {
    ticks++;
    for (let c = 0; c < COLS; c++) {
      if (!cells[0][c].cell.classList.contains('spinning')) continue;
      for (let r = 0; r < ROWS; r++) {
        cells[r][c].img.src = BLUR_POOL[(ticks + c + r) % BLUR_POOL.length];
      }
    }
  }, 75);

  await sleep(340);

  // 5 列错峰急停弹跳
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      cells[r][c].cell.classList.remove('spinning');
      setCellSym(r, c, targetBoard[r][c]);
      cells[r][c].cell.classList.add('landed');
    }
    audio.playReelStop(c % 3);
    await sleep(c === COLS - 1 ? 180 : 140);
  }
  clearInterval(blurTimer);
  audio.stopReelSpin();
  spinBtn.classList.remove('spinning');
}

async function runCascade(step, totalWinObj) {
  updateHud({ win: totalWinObj.sum, mult: step.mult });
  audio.playChargeStep(step.mult >= 5 ? 4 : step.mult >= 3 ? 3 : step.mult >= 2 ? 2 : 1);
  setInfo(`<strong>${step.label}</strong>`);
  showFloatWin(`x${step.mult} · +MX$ ${step.gain.toLocaleString('en-US')}`);

  // 1) 中奖格子高亮脉冲
  step.winCells.forEach(([r, c]) => cells[r][c].cell.classList.add('win'));
  await sleep(520);

  // 2) 炸裂爆发粒子 + 累计奖金
  burstCellSparks(step.winCells);
  shakeShell();
  step.winCells.forEach(([r, c]) => {
    cells[r][c].cell.classList.remove('win');
    cells[r][c].cell.classList.add('explode');
  });
  totalWinObj.sum += step.gain;
  balance += step.gain;
  updateHud({ win: totalWinObj.sum, mult: step.mult });
  audio.playCoinShower(step.mult >= 3 ? 12 : 7);
  await sleep(360);

  // 3) 重力下坠补位
  if (step.refill) {
    const winSet = new Set(step.winCells.map(([r, c]) => `${r}-${c}`));
    for (let c = 0; c < COLS; c++) {
      const survivors = [];
      for (let r = ROWS - 1; r >= 0; r--) {
        if (!winSet.has(`${r}-${c}`)) survivors.push(board[r][c]);
      }
      const incoming = step.refill[c] || [];
      const newCol = [...survivors, ...incoming];
      while (newCol.length < ROWS) newCol.push('k');
      for (let r = ROWS - 1; r >= 0; r--) {
        const key = newCol[ROWS - 1 - r];
        const cellObj = cells[r][c].cell;
        cellObj.classList.remove('explode', 'win', 'drop', 'landed');
        setCellSym(r, c, key);
        if (winSet.has(`${r}-${c}`) || r < incoming.length) {
          void cellObj.offsetWidth;
          cellObj.classList.add('drop');
        }
      }
    }
    await sleep(420);
  }
}

async function handleSpin() {
  if (busy || spinsLeft <= 0) return;
  busy = true;
  audio.unlock();
  audio.playClick();
  const isFirst = spinsLeft === 2;
  if (isFirst) {
    tryStartBgm(bgmMg);
  } else {
    switchBgm(bgmBonus);
  }
  spinHintEl.classList.add('hidden');
  spinBtn.classList.remove('pulse');
  spinBtn.disabled = true;
  if (sideSpinBtn) sideSpinBtn.disabled = true;

  spinsLeft--;
  const script = isFirst ? SPIN_1_SCRIPT : SPIN_2_SCRIPT;
  const totalWinObj = { sum: 0 };

  updateHud({ win: 0, mult: 1 });
  setInfo(isFirst ? 'Girando rodillos… ¡Busca el <strong>WILD</strong>!' : '¡Último giro gratis! <strong>¡A por el x5!</strong>');

  await spinToBoard(script.start);

  for (const step of script.cascades) {
    await runCascade(step, totalWinObj);
  }

  if (isFirst) {
    audio.playSmallWin();
    setInfo(`¡Ganaste <strong>MX$ ${totalWinObj.sum.toLocaleString('en-US')}</strong>! Queda <strong>1 GIRO</strong>`);
    busy = false;
    spinBtn.disabled = false;
    if (sideSpinBtn) sideSpinBtn.disabled = false;
    spinBtn.classList.add('pulse');
    spinHintEl.textContent = '🔥 ¡Último giro x5!';
    spinHintEl.classList.remove('hidden');
    if (autoPlay) {
      await sleep(700);
      if (spinsLeft === 1 && !busy) handleSpin();
    }
  } else {
    // 第 2 把超级爆奖：原版加农炮轰爆 + 无缝拉起《赏金船长》原版三阶段大赢秀！
    inBigWin = true;
    bgmMg.pause();
    bgmBonus.pause();
    audio.playChestBurst();
    shakeShell();
    setInfo('☠️ <strong>¡SÚPER MEGA PREMIO · MX$ 3,888!</strong>');
    await sleep(580);
    busy = false;
    spinBtn.disabled = false;
    autoPlay = false;
    autoBtn.setAttribute('aria-pressed', 'false');
    ui.openWinModal({ amount: 3888 });
  }
}

function resetGame() {
  balance = 100;
  spinsLeft = 2;
  busy = false;
  autoPlay = false;
  board = INITIAL_BOARD.map((row) => [...row]);
  buildGrid();
  updateHud({ win: 0, mult: 1 });
  autoBtn.setAttribute('aria-pressed', 'false');
  spinBtn.disabled = false;
  if (sideSpinBtn) sideSpinBtn.disabled = false;
  spinBtn.classList.remove('spinning');
  spinBtn.classList.add('pulse');
  spinHintEl.textContent = '👇 ¡GIRA!';
  spinHintEl.classList.remove('hidden');
  setInfo('¡Toca el timón para tus <strong>2 GIROS GRATIS</strong>!');
  inBigWin = false;
  switchBgm(bgmMg);
}

/* ============ 事件绑定 ============ */
spinBtn.addEventListener('click', handleSpin);
if (sideSpinBtn) {
  sideSpinBtn.addEventListener('click', handleSpin);
}
const reelWrapEl = document.getElementById('cb-reel-wrap');
const infobarEl = document.querySelector('.cb-infobar');
if (reelWrapEl) {
  reelWrapEl.addEventListener('click', () => {
    if (!busy && spinsLeft > 0) handleSpin();
  });
}
if (infobarEl) {
  infobarEl.addEventListener('click', () => {
    if (!busy && spinsLeft > 0) handleSpin();
  });
}
turboBtn.addEventListener('click', () => {
  audio.unlock();
  audio.playClick();
  turbo = !turbo;
  turboBtn.setAttribute('aria-pressed', String(turbo));
});
autoBtn.addEventListener('click', () => {
  audio.unlock();
  audio.playClick();
  autoPlay = !autoPlay;
  autoBtn.setAttribute('aria-pressed', String(autoPlay));
  if (autoPlay && !busy && spinsLeft > 0) handleSpin();
});
minusBtn.addEventListener('click', () => {
  audio.unlock();
  audio.playClick();
  betIdx = Math.max(0, betIdx - 1);
  updateHud({ win: 0, mult: 1 });
});
plusBtn.addEventListener('click', () => {
  audio.unlock();
  audio.playClick();
  betIdx = Math.min(BET_STEPS.length - 1, betIdx + 1);
  updateHud({ win: 0, mult: 1 });
});
menuBtn.addEventListener('click', () => {
  audio.unlock();
  audio.playClick();
  drawerEl.classList.add('open');
  drawerEl.setAttribute('aria-hidden', 'false');
});
drawerClose.addEventListener('click', () => {
  drawerEl.classList.remove('open');
  drawerEl.setAttribute('aria-hidden', 'true');
});
drawerEl.addEventListener('click', (e) => {
  if (e.target === drawerEl) {
    drawerEl.classList.remove('open');
    drawerEl.setAttribute('aria-hidden', 'true');
  }
});

buildGrid();
updateHud({ win: 0, mult: 1 });
resizeFx();
// 打开页面即刻尝试播放《赏金船长》原版 BGM；若被浏览器拦截则显示轻量开启音效徽章
tryStartBgm(bgmMg);
