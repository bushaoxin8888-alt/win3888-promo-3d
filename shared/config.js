/* ============ WIN3888 四套 3D 落地页统一配置 ============ */
// 仅需修改 targetUrl 即可一键切换全部 4 套落地页的最终跳转地址。

export const WIN3888_CONFIG = {
  brand: 'WIN3888',
  regionLabel: 'México · 18+',
  currency: 'MX$',
  targetUrl: 'https://win3888.co/',
  pwaUrl: 'https://win3888.co/',
  usePwa: false, // 改为 true 即可一键切换为 PWA 安装页入口
  // 为 true 时在落地瞬间清洗地址栏 query 参数并启用 no-referrer，避免向目标站透传广告商参数
  stripQueryParams: true,
  countdownSeconds: 180,

  // 顶部实时中奖播报（墨西哥本土常见名字 + SPEI 提现语境）
  winnersTicker: [
    { name: 'Carlos M.', city: 'CDMX', amount: 4250, tag: 'SPEI' },
    { name: 'Valeria R.', city: 'Guadalajara', amount: 8920, tag: '777' },
    { name: 'Mateo G.', city: 'Monterrey', amount: 3180, tag: 'x100' },
    { name: 'Sofía H.', city: 'Puebla', amount: 6440, tag: 'BONO' },
    { name: 'Diego L.', city: 'Tijuana', amount: 5300, tag: 'SPEI' },
    { name: 'Camila P.', city: 'Mérida', amount: 11250, tag: 'MEGA' },
    { name: 'Andrés V.', city: 'León', amount: 2890, tag: 'GIROS' },
    { name: 'Fernanda S.', city: 'Querétaro', amount: 7610, tag: 'OXXO' },
  ],

  // 4 套落地页的默认高转化奖励配置
  pages: {
    'slot-777': {
      title: 'WIN3888 · Mega Slot 777',
      tag: 'WIN3888 · MEGA SLOT 777',
      badge: '🎰',
      eyebrow: '¡SUPER MEGA WIN!',
      headingHtml: '¡Triple <em>777</em> desbloqueado!',
      amount: 3888,
      amountPrefix: 'MX$ ',
      bonusLine: 'BONO DE BIENVENIDA 200% + 100 GIROS GRATIS',
      desc: 'Tu giro gratis activó el paquete dorado de bienvenida en WIN3888. Retiros rápidos por SPEI y depósitos en OXXO.',
      ctaLabel: 'RECLAMAR MX$ 3,888',
      againLabel: 'Volver a girar',
    },
    'wheel-gold': {
      title: 'WIN3888 · Ruleta Dorada 3D',
      tag: 'WIN3888 · RULETA DORADA',
      badge: '👑',
      eyebrow: '¡PREMIO MAYOR x2!',
      headingHtml: '¡Ganaste el <em>Bono 200%</em>!',
      amount: 3888,
      amountPrefix: 'MX$ ',
      bonusLine: 'BONO 200% + 100 GIROS GRATIS INCLUIDOS',
      desc: '¡Tu doble giro doró la ruleta real de WIN3888! Reclama tu bono exclusivo ahora antes de que expire el tiempo.',
      ctaLabel: 'RECLAMAR MI BONO',
      againLabel: 'Volver a girar la ruleta',
    },
    'aztec-chest': {
      title: "WIN3888 · Captain's Bounty PG",
      tag: "WIN3888 · CAPTAIN'S BOUNTY",
      badge: '🏴‍☠️',
      eyebrow: '¡SÚPER MEGA PREMIO x5!',
      headingHtml: '¡Tesoro del <em>Capitán</em>!',
      amount: 3888,
      amountPrefix: 'MX$ ',
      bonusLine: 'BONO 200% HASTA MX$ 3,888 + 100 GIROS GRATIS',
      desc: '¡Activaste la cascada x5 de Captain’s Bounty en WIN3888! Reclama tu bono inmediato con SPEI u OXXO.',
      ctaLabel: 'RECLAMAR MX$ 3,888',
      againLabel: 'Volver a jugar',
    },
    'fortune-pot': {
      title: 'WIN3888 · Fortuna x100',
      tag: 'WIN3888 · FORTUNA PG x100',
      badge: '🧧',
      eyebrow: '¡JACKPOT x100!',
      headingHtml: '¡Bote <em>x100</em> desbordado!',
      amount: 3888,
      amountPrefix: 'MX$ ',
      bonusLine: 'MULTIPLICADOR x100 · BONO 200% + 100 GIROS',
      desc: 'La olla de la fortuna llegó al nivel máximo x100. Llévate tu paquete de bienvenida en los mejores juegos PG de WIN3888.',
      ctaLabel: 'COBRAR BONO x100',
      againLabel: 'Volver a activar x100',
    },
  },
};

export function applyCleanUrl() {
  if (!WIN3888_CONFIG.stripQueryParams) return;
  try {
    if (location.search) {
      history.replaceState(null, '', location.pathname + location.hash);
    }
  } catch {
    // 忽略无权限环境下的 history 异常
  }
}

export function resolveClaimUrl(pageKey) {
  if (typeof window !== 'undefined' && typeof window.__RELAY_TARGET__ === 'string' && window.__RELAY_TARGET__.startsWith('https://')) {
    return window.__RELAY_TARGET__;
  }
  const base = WIN3888_CONFIG.usePwa
    ? (WIN3888_CONFIG.pwaUrl || 'https://win3888.co/')
    : (WIN3888_CONFIG.targetUrl || 'https://win3888.co/');
  if (WIN3888_CONFIG.stripQueryParams) return base;
  try {
    const u = new URL(base);
    if (pageKey && !u.searchParams.has('lp')) u.searchParams.set('lp', pageKey);
    return u.toString();
  } catch {
    return base;
  }
}
