/* ============ WIN3888 · 原版 PG 全屏三阶段大赢演出控制器 ============ */
// 复用自真实 PG 游戏工程（fortune-mouse / midas-fortune / cash-mania / captains-bounty）：
// 1. 原版西语三级艺术字：GRAN PREMIO -> MEGA PREMIO -> SÚPER MEGA PREMIO
// 2. 原版 3D 黄金数字图集（digits.png）精确切片渲染滚动金额
// 3. 原版 6 帧 3D 翻转金币序列（coin-0..5.png）60fps 全屏物理喷泉金币雨
// 4. 原版双层旋转圣光（rays.jpg）+ 爆裂金光（sunburst.jpg）+ 冲击波（ring-shock.jpg）
// 5. 同步切换真实 PG 原版 MP3 爆奖音轨

const PG_DIGIT_RECTS = {
  '0': [310, 1, 86, 112],
  '1': [253, 1, 55, 113],
  '2': [647, 1, 80, 112],
  '3': [729, 1, 80, 112],
  '4': [1, 1, 85, 113],
  '5': [398, 1, 81, 112],
  '6': [88, 1, 81, 113],
  '7': [171, 1, 80, 113],
  '8': [481, 1, 81, 112],
  '9': [564, 1, 81, 112],
  ',': [811, 1, 38, 56],
};

const THEME_TITLE_SETS = {
  slot: [
    './assets/pg/titles/cash-gran.png',
    './assets/pg/titles/cash-mega.png',
    './assets/pg/titles/cash-super.png',
  ],
  wheel: [
    './assets/pg/titles/midas-gran.png',
    './assets/pg/titles/midas-mega.png',
    './assets/pg/titles/midas-super.png',
  ],
  chest: [
    './assets/pg/captain/cap-gran.png',
    './assets/pg/captain/cap-mega.png',
    './assets/pg/captain/cap-super.png',
  ],
  fortune: [
    './assets/pg/titles/mouse-gran.png',
    './assets/pg/titles/mouse-mega.png',
    './assets/pg/titles/mouse-super.png',
  ],
};

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function createPGBigWinOverlay({ theme = 'slot', audio, claimUrl, reward, countdownSeconds = 180, onReset }) {
  const titles = THEME_TITLE_SETS[theme] || THEME_TITLE_SETS.slot;

  const root = document.createElement('div');
  root.id = 'pg-bigwin';
  root.dataset.theme = theme;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `
    <div class="pg-fx-layer">
      <img class="pg-rays" src="./assets/pg/fx/rays.jpg" alt="">
      <img class="pg-rays alt" src="./assets/pg/fx/rays.jpg" alt="">
      <img class="pg-sunburst" src="./assets/pg/fx/sunburst.jpg" alt="">
      <img class="pg-shockwave" id="pg-shock" src="./assets/pg/fx/ring-shock.jpg" alt="">
    </div>
    <canvas id="pg-coin-canvas"></canvas>
    <div class="pg-stage-inner">
      <div class="pg-title-wrap">
        <img class="pg-title-img" id="pg-title-img" src="${titles[0]}" alt="Premio">
      </div>
      <div class="pg-counter-bar">
        <span class="pg-currency">MX$</span>
        <canvas id="pg-digits-canvas" width="380" height="82"></canvas>
      </div>
      <div class="pg-skip-hint" id="pg-skip-hint">Toca la pantalla para reclamar ahora</div>
      <div class="pg-claim-card" id="pg-claim-card">
        <div class="pg-bonus-line" id="pg-bonus-line"></div>
        <p class="pg-desc" id="pg-desc"></p>
        <div class="pg-timer-pill">⏳ Oferta reservada: <strong id="pg-countdown">03:00</strong></div>
        <a class="cta pg-claim-btn" id="pg-claim" href="${claimUrl}" rel="noreferrer noopener">
          <span class="cta-text">${reward.ctaLabel}</span>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
        </a>
        <div class="pg-pay-row"><span>SPEI 24/7</span><span>OXXO Pay</span><span>Retiro Rápido</span><span>18+ MX</span></div>
        <button class="pg-again-btn" id="pg-again" type="button">${reward.againLabel}</button>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const shockEl = root.querySelector('#pg-shock');
  const titleImg = root.querySelector('#pg-title-img');
  const coinCanvas = root.querySelector('#pg-coin-canvas');
  const coinCtx = coinCanvas.getContext('2d');
  const digitsCanvas = root.querySelector('#pg-digits-canvas');
  const digitsCtx = digitsCanvas.getContext('2d');
  const skipHint = root.querySelector('#pg-skip-hint');
  const bonusEl = root.querySelector('#pg-bonus-line');
  const descEl = root.querySelector('#pg-desc');
  const countdownEl = root.querySelector('#pg-countdown');
  const claimBtn = root.querySelector('#pg-claim');
  const againBtn = root.querySelector('#pg-again');

  bonusEl.textContent = reward.bonusLine;
  descEl.textContent = reward.desc;

  // 预加载原版数字图集、6 帧 3D 旋转金币与三级大字
  let digitsImg = null;
  let coinFrames = [];
  loadImg('./assets/pg/fx/digits.png').then((img) => {
    digitsImg = img;
    renderDigits(0);
  });
  Promise.all([0, 1, 2, 3, 4, 5].map((i) => loadImg(`./assets/pg/fx/coin-${i}.png`))).then((arr) => {
    coinFrames = arr.filter(Boolean);
  });
  titles.forEach((src) => loadImg(src));

  // 用原版 PG 黄金立体数字图集绘制滚跳金额
  function renderDigits(value) {
    const str = Math.round(value).toLocaleString('en-US');
    const targetH = 68;
    const gap = 2;
    let totalW = 0;
    const glyphs = [];
    for (const ch of str) {
      const r = PG_DIGIT_RECTS[ch];
      if (!r) continue;
      const isComma = ch === ',';
      const drawH = isComma ? targetH * 0.48 : targetH;
      const drawW = r[2] * (drawH / r[3]);
      glyphs.push({ ch, r, w: drawW, h: drawH, y: isComma ? targetH - drawH + 8 : 6 });
      totalW += drawW + gap;
    }
    totalW = Math.max(120, Math.ceil(totalW + 10));
    if (digitsCanvas.width !== totalW || digitsCanvas.height !== 82) {
      digitsCanvas.width = totalW;
      digitsCanvas.height = 82;
    }
    digitsCtx.clearRect(0, 0, digitsCanvas.width, digitsCanvas.height);

    if (!digitsImg) {
      digitsCtx.font = 'italic 900 62px Impact, Arial Black, sans-serif';
      digitsCtx.fillStyle = '#ffdf6b';
      digitsCtx.textAlign = 'center';
      digitsCtx.textBaseline = 'middle';
      digitsCtx.fillText(str, digitsCanvas.width / 2, 42);
      return;
    }
    let x = 5;
    for (const g of glyphs) {
      digitsCtx.drawImage(digitsImg, g.r[0], g.r[1], g.r[2], g.r[3], x, g.y, g.w, g.h);
      x += g.w + gap;
    }
  }

  // 全屏 60fps 真实 PG 旋转金币雨粒子系统
  let coins = [];
  let sparks = [];
  let animRaf = 0;
  let lastFrame = 0;
  let isOpen = false;
  let isSettled = false;
  let phaseTimers = [];
  let countRaf = 0;
  let countdownTimer = null;
  let remainSec = countdownSeconds;
  let finalAmount = reward.amount || 3888;
  let currentAmount = 0;

  function resizeCoinCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.8);
    coinCanvas.width = Math.max(1, Math.floor(innerWidth * dpr));
    coinCanvas.height = Math.max(1, Math.floor(innerHeight * dpr));
    coinCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeCoinCanvas);
  resizeCoinCanvas();

  function spawnCoinBurst(count = 75, fromBottom = false) {
    const w = innerWidth;
    const h = innerHeight;
    for (let i = 0; i < count; i++) {
      coins.push({
        x: fromBottom ? Math.random() * w : w * 0.5 + (Math.random() - 0.5) * 140,
        y: fromBottom ? h + 20 + Math.random() * 80 : h * 0.36 + (Math.random() - 0.5) * 70,
        vx: (Math.random() - 0.5) * (fromBottom ? 280 : 620),
        vy: fromBottom ? -(420 + Math.random() * 440) : -(260 + Math.random() * 480),
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 7,
        frame: Math.random() * 6,
        vf: 10 + Math.random() * 8,
        size: 30 + Math.random() * 34,
        g: 760 + Math.random() * 260,
      });
    }
    for (let i = 0; i < Math.floor(count * 0.6); i++) {
      sparks.push({
        x: w * 0.5 + (Math.random() - 0.5) * 200,
        y: h * 0.38 + (Math.random() - 0.5) * 120,
        vx: (Math.random() - 0.5) * 760,
        vy: (Math.random() - 0.5) * 620 - 100,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.8,
        r: 2.5 + Math.random() * 4.5,
      });
    }
  }

  function stepCoins(now) {
    if (!isOpen) return;
    animRaf = requestAnimationFrame(stepCoins);
    const dt = Math.min(0.04, (now - lastFrame) / 1000);
    lastFrame = now;

    const w = innerWidth;
    const h = innerHeight;
    coinCtx.clearRect(0, 0, w, h);

    // 定格阶段保持柔和持续飘落金币，强化暴富氛围
    if (isSettled && coins.length < 28 && Math.random() < 0.22) {
      coins.push({
        x: Math.random() * w,
        y: -40,
        vx: (Math.random() - 0.5) * 90,
        vy: 120 + Math.random() * 140,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 4,
        frame: Math.random() * 6,
        vf: 8 + Math.random() * 6,
        size: 26 + Math.random() * 22,
        g: 140,
      });
    }

    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      c.vy += c.g * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.frame = (c.frame + c.vf * dt) % 6;
      if (c.y > h + 90) {
        coins.splice(i, 1);
        continue;
      }
      const img = coinFrames[Math.floor(c.frame) % Math.max(1, coinFrames.length)];
      coinCtx.save();
      coinCtx.translate(c.x, c.y);
      coinCtx.rotate(c.rot);
      if (img) {
        const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const dw = c.size * aspect;
        const dh = c.size;
        coinCtx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      } else {
        coinCtx.fillStyle = '#ffd24a';
        coinCtx.beginPath();
        coinCtx.arc(0, 0, c.size * 0.42, 0, Math.PI * 2);
        coinCtx.fill();
      }
      coinCtx.restore();
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 420 * dt;
      const alpha = 1 - s.life / s.maxLife;
      coinCtx.fillStyle = `rgba(255, 236, 138, ${alpha})`;
      coinCtx.beginPath();
      coinCtx.arc(s.x, s.y, s.r * alpha, 0, Math.PI * 2);
      coinCtx.fill();
    }
  }

  function triggerFxImpact() {
    root.classList.remove('flash', 'shake');
    shockEl.classList.remove('boom');
    void root.offsetWidth;
    root.classList.add('flash', 'shake');
    shockEl.classList.add('boom');
  }

  function setStageVisual(stageIdx) {
    const src = titles[Math.min(titles.length - 1, stageIdx - 1)];
    titleImg.classList.remove('slam', 'pulse');
    void titleImg.offsetWidth;
    titleImg.src = src;
    titleImg.classList.add('slam');
    triggerFxImpact();
  }

  function animateNumberTo(from, to, duration) {
    cancelAnimationFrame(countRaf);
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 2.2);
      currentAmount = from + (to - from) * eased;
      renderDigits(currentAmount);
      if (p < 1) countRaf = requestAnimationFrame(tick);
      else {
        currentAmount = to;
        renderDigits(to);
      }
    };
    countRaf = requestAnimationFrame(tick);
  }

  function startCountdown() {
    clearInterval(countdownTimer);
    remainSec = countdownSeconds;
    const render = () => {
      const m = String(Math.floor(remainSec / 60)).padStart(2, '0');
      const s = String(remainSec % 60).padStart(2, '0');
      countdownEl.textContent = `${m}:${s}`;
    };
    render();
    countdownTimer = setInterval(() => {
      if (remainSec > 0) remainSec--;
      render();
    }, 1000);
  }

  function clearPhaseTimers() {
    phaseTimers.forEach((id) => clearTimeout(id));
    phaseTimers = [];
  }

  function settleNow() {
    if (isSettled) return;
    isSettled = true;
    clearPhaseTimers();
    cancelAnimationFrame(countRaf);
    if (audio && audio.stopCoinCount) audio.stopCoinCount();
    if (audio && audio.playBigWinStage) audio.playBigWinStage(theme, 'end');
    setStageVisual(3);
    titleImg.classList.add('pulse');
    currentAmount = finalAmount;
    renderDigits(finalAmount);
    spawnCoinBurst(80, true);
    skipHint.classList.add('hidden');
    root.classList.add('settled');
    startCountdown();
  }

  function play(overrides = {}) {
    if (isOpen) return;
    finalAmount = overrides.amount ?? reward.amount ?? 3888;
    if (overrides.bonusLine) bonusEl.textContent = overrides.bonusLine;
    if (overrides.desc) descEl.textContent = overrides.desc;
    if (claimUrl) claimBtn.href = claimUrl;

    clearPhaseTimers();
    isOpen = true;
    isSettled = false;
    coins = [];
    sparks = [];
    currentAmount = 0;
    resizeCoinCanvas();
    root.classList.remove('settled');
    root.classList.add('active');
    root.setAttribute('aria-hidden', 'false');
    skipHint.classList.remove('hidden');

    lastFrame = performance.now();
    cancelAnimationFrame(animRaf);
    animRaf = requestAnimationFrame(stepCoins);

    // Stage 1: GRAN PREMIO
    setStageVisual(1);
    if (audio && audio.playBigWinStage) audio.playBigWinStage(theme, 1);
    if (audio && audio.startCoinCount) audio.startCoinCount();
    spawnCoinBurst(75, false);
    animateNumberTo(0, Math.round(finalAmount * 0.34), 1600);

    // Stage 2: MEGA PREMIO
    phaseTimers.push(setTimeout(() => {
      if (!isOpen || isSettled) return;
      setStageVisual(2);
      if (audio && audio.playBigWinStage) audio.playBigWinStage(theme, 2);
      spawnCoinBurst(85, false);
      animateNumberTo(currentAmount, Math.round(finalAmount * 0.72), 1600);
    }, 1700));

    // Stage 3: SÚPER MEGA PREMIO
    phaseTimers.push(setTimeout(() => {
      if (!isOpen || isSettled) return;
      setStageVisual(3);
      if (audio && audio.playBigWinStage) audio.playBigWinStage(theme, 3);
      spawnCoinBurst(110, true);
      animateNumberTo(currentAmount, finalAmount, 1500);
    }, 3400));

    // 终极定格并展开高转化领奖王座卡片
    phaseTimers.push(setTimeout(() => {
      if (!isOpen) return;
      settleNow();
    }, 5000));
  }

  function close() {
    isOpen = false;
    isSettled = false;
    clearPhaseTimers();
    cancelAnimationFrame(animRaf);
    cancelAnimationFrame(countRaf);
    clearInterval(countdownTimer);
    if (audio && audio.stopBigWinAudio) audio.stopBigWinAudio();
    root.classList.remove('active', 'settled', 'flash', 'shake');
    root.setAttribute('aria-hidden', 'true');
    coinCtx.clearRect(0, 0, innerWidth, innerHeight);
  }

  // 点击演出背景任意位置可立即跳过前戏直达终极领奖定格
  root.addEventListener('click', (e) => {
    if (e.target.closest('#pg-claim-card')) return;
    if (isOpen && !isSettled) settleNow();
  });

  againBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
    if (typeof onReset === 'function') onReset();
  });

  return { play, settleNow, close, claimBtn, root };
}
