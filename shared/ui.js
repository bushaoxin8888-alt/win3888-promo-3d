/* ============ WIN3888 共享 UI 控制模块（集成 PG 原版三阶段大赢层） ============ */
import { WIN3888_CONFIG, applyCleanUrl, resolveClaimUrl } from './config.js';
import { createPGBigWinOverlay } from './pg-bigwin.js';

const formatMXN = (n) => Math.round(n).toLocaleString('es-MX');

const PAGE_THEME_MAP = {
  'slot-777': 'slot',
  'wheel-gold': 'wheel',
  'aztec-chest': 'chest',
  'fortune-pot': 'fortune',
};

export function initLandingUI({ pageKey, audio = null, onReset } = {}) {
  applyCleanUrl();

  const reward = WIN3888_CONFIG.pages[pageKey] || WIN3888_CONFIG.pages['slot-777'];
  const claimUrl = resolveClaimUrl(pageKey);
  const theme = PAGE_THEME_MAP[pageKey] || 'slot';

  const $ = (s) => document.querySelector(s);
  const loader = $('#loader');
  const ticker = $('#ticker');
  const hint = $('#hint');
  const ctaBtn = $('#go');
  const ctaLabel = ctaBtn ? ctaBtn.querySelector('.cta-text') : null;
  const statusPill = $('#status-pill');
  const modal = $('#modal');
  const claimEl = $('#claim');
  const againBtn = $('#again');

  // 同步静态兜底 #claim 的无痕跳转地址
  if (claimEl) {
    claimEl.href = claimUrl;
    claimEl.setAttribute('rel', 'noreferrer noopener');
  }

  // 创建电影级原版 PG 三阶段爆奖覆盖层
  const pgBigWin = createPGBigWinOverlay({
    theme,
    audio,
    claimUrl,
    reward,
    countdownSeconds: WIN3888_CONFIG.countdownSeconds || 180,
    onReset,
  });

  // 顶部实时中奖播报轮播
  let tickerIdx = 0;
  function renderTicker() {
    if (!ticker) return;
    const list = WIN3888_CONFIG.winnersTicker;
    const item = list[tickerIdx % list.length];
    tickerIdx++;
    ticker.classList.add('swap');
    setTimeout(() => {
      ticker.innerHTML = `
        <span class="dot"></span>
        <span><b>${item.name}</b> (${item.city}) ganó <strong>MX$ ${formatMXN(item.amount)}</strong></span>
        <span class="t-tag">${item.tag}</span>
      `;
      ticker.classList.remove('swap');
    }, 260);
  }
  if (ticker) {
    renderTicker();
    setInterval(renderTicker, 3600);
  }

  function openWinModal(overrides = {}) {
    if (hint) hint.classList.remove('show');
    if (modal && modal.open) modal.close();
    pgBigWin.play(overrides);
  }

  function closeWinModal() {
    pgBigWin.close();
    if (modal && modal.open) modal.close();
  }

  if (againBtn) {
    againBtn.addEventListener('click', () => {
      closeWinModal();
      if (typeof onReset === 'function') onReset();
    });
  }

  function setCta(text, disabled = false) {
    if (ctaLabel && text != null) ctaLabel.textContent = text;
    if (ctaBtn) ctaBtn.disabled = disabled;
  }

  function setStatus(html) {
    if (statusPill) statusPill.innerHTML = html;
  }

  function showHint(visible, text) {
    if (!hint) return;
    if (text != null) hint.textContent = text;
    hint.classList.toggle('show', Boolean(visible));
  }

  function hideLoader() {
    if (loader) loader.classList.add('done');
  }

  return {
    reward,
    claimUrl,
    ctaBtn,
    modal,
    pgBigWin,
    openWinModal,
    closeWinModal,
    setCta,
    setStatus,
    showHint,
    hideLoader,
  };
}
