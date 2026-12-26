/* ============ WIN3888 真实 PG 原版音效引擎（MP3 + WebAudio 混合架构） ============ */
// 优先加载并播放从 WIN3888 真实 PG 游戏抽取的原版爆奖 MP3 音轨；
// 未加载完成或瞬时机械音效（拉杆/拨片/急停）使用 WebAudio 低延迟合成补足。

const MIDI = (n) => 440 * Math.pow(2, (n - 69) / 12);

const AUDIO_FILES = {
  btnClick: './assets/pg/audio/btn-click.mp3',
  spinLoop: './assets/pg/audio/spin-loop.mp3',
  coinCount: './assets/pg/audio/coin-count.mp3',
  bigwinA: './assets/pg/audio/bigwin-a.mp3',
  bigwinB: './assets/pg/audio/bigwin-b.mp3',
  bigwinC: './assets/pg/audio/bigwin-c.mp3',
  totalwin: './assets/pg/audio/totalwin.mp3',
  midasMain: './assets/pg/audio/midas-main.mp3',
  midasEnd: './assets/pg/audio/midas-end.mp3',
  midasCoins: './assets/pg/audio/midas-coins.mp3',
  cashBigwin: './assets/pg/audio/cash-bigwin.mp3',
  cashTotalwin: './assets/pg/audio/cash-totalwin.mp3',
  captainBigwin: './assets/pg/audio/captain-bigwin.mp3',
  captainEnd: './assets/pg/audio/captain-end.mp3',
  captainCannon: './assets/pg/audio/captain-cannon.mp3',
  captainTotalwin: './assets/pg/captain/bgm-totalwin.mp3',
  captainTotalwinEnd: './assets/pg/captain/bgm-totalwin-end.mp3',
  captainClick: './assets/pg/captain/sfx-click.mp3',
  captainCount: './assets/pg/captain/sfx-count.mp3',
};

const THEME_PRELOAD = {
  slot: ['btnClick', 'spinLoop', 'coinCount', 'cashBigwin', 'bigwinC', 'cashTotalwin', 'midasCoins'],
  wheel: ['btnClick', 'coinCount', 'midasMain', 'bigwinC', 'midasEnd', 'midasCoins'],
  chest: ['captainClick', 'spinLoop', 'captainCount', 'captainCannon', 'captainBigwin', 'captainTotalwin', 'captainTotalwinEnd', 'captainEnd', 'midasCoins'],
  fortune: ['btnClick', 'coinCount', 'bigwinA', 'bigwinB', 'bigwinC', 'totalwin', 'midasCoins'],
};

const THEME_BIGWIN_TRACKS = {
  slot: { 1: 'cashBigwin', 2: 'bigwinC', 3: 'cashTotalwin', end: 'midasCoins' },
  wheel: { 1: 'midasMain', 2: 'bigwinC', 3: 'midasEnd', end: 'midasCoins' },
  chest: { 1: 'captainBigwin', 2: 'captainTotalwin', 3: 'captainTotalwinEnd', end: 'captainEnd' },
  fortune: { 1: 'bigwinA', 2: 'bigwinB', 3: 'bigwinC', end: 'totalwin' },
};

export function createCasinoAudio(soundBtn, themeMode = 'slot') {
  let ctx = null;
  let master = null;
  let sfxBus = null;
  let musicBus = null;
  let reverbSend = null;
  let noiseBuf = null;
  let enabled = true;
  let unlocked = false;
  let lastHoverAt = 0;
  let lastTickAt = 0;

  const buffers = new Map();
  const loading = new Map();
  let spinSource = null;
  let countSource = null;
  let activeMusicSources = [];
  let htmlFallbackEls = [];

  function updateBtn() {
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', String(enabled));
    soundBtn.classList.toggle('playing', enabled && unlocked);
    soundBtn.classList.toggle('waiting', enabled && !unlocked);
    soundBtn.title = !enabled
      ? 'Activar sonido'
      : unlocked
        ? 'Silenciar'
        : 'Toca para activar el sonido';
  }

  function buildImpulse(ac, seconds = 1.4, decay = 2.8) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * 0.38;
      }
    }
    return buf;
  }

  function buildNoise(ac, seconds = 1.2) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function initGraph() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 14;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;

    master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(comp);
    comp.connect(ctx.destination);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.92;
    sfxBus.connect(master);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0.85;
    musicBus.connect(master);

    const conv = ctx.createConvolver();
    conv.buffer = buildImpulse(ctx);
    reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.2;
    reverbSend.connect(conv);
    conv.connect(master);

    noiseBuf = buildNoise(ctx);
  }

  async function loadBuffer(key) {
    if (buffers.has(key)) return buffers.get(key);
    if (loading.has(key)) return loading.get(key);
    const url = AUDIO_FILES[key];
    if (!url || !ctx) return null;
    const p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((ab) => (ab ? ctx.decodeAudioData(ab) : null))
      .then((buf) => {
        if (buf) buffers.set(key, buf);
        loading.delete(key);
        return buf;
      })
      .catch(() => {
        loading.delete(key);
        return null;
      });
    loading.set(key, p);
    return p;
  }

  function preloadTheme() {
    const keys = THEME_PRELOAD[themeMode] || THEME_PRELOAD.slot;
    keys.forEach((k) => {
      loadBuffer(k);
    });
  }

  function applyGain() {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(enabled && unlocked ? 0.88 : 0.0001, now, 0.04);
    htmlFallbackEls.forEach((el) => {
      el.muted = !enabled;
    });
  }

  function unlock() {
    initGraph();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    unlocked = true;
    applyGain();
    updateBtn();
    preloadTheme();
  }

  function toggle() {
    if (!unlocked) {
      enabled = true;
      unlock();
      playClick();
      return enabled;
    }
    enabled = !enabled;
    applyGain();
    updateBtn();
    if (enabled) playClick();
    return enabled;
  }

  function ready() {
    return Boolean(ctx && enabled && unlocked);
  }

  function playBuffer(key, { gain = 0.85, loop = false, bus = 'sfx', trackMusic = false } = {}) {
    if (!ready()) return null;
    const startWithBuf = (buf) => {
      if (!buf || !ready()) return null;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = loop;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(bus === 'music' ? musicBus : sfxBus);
      src.start();
      if (trackMusic) {
        activeMusicSources.push({ src, g });
        src.onended = () => {
          activeMusicSources = activeMusicSources.filter((x) => x.src !== src);
        };
      }
      return { src, g };
    };

    const cached = buffers.get(key);
    if (cached) return startWithBuf(cached);
    loadBuffer(key).then((buf) => {
      if (buf && !loop) startWithBuf(buf);
    });
    return null;
  }

  function stopSourceObj(obj, fade = 0.14) {
    if (!obj || !ctx) return;
    try {
      const now = ctx.currentTime;
      obj.g.gain.cancelScheduledValues(now);
      obj.g.gain.setTargetAtTime(0.0001, now, fade / 3);
      obj.src.stop(now + fade + 0.05);
    } catch {}
  }

  function stopBigWinAudio() {
    stopCoinCount();
    stopReelSpin();
    activeMusicSources.forEach((o) => stopSourceObj(o, 0.22));
    activeMusicSources = [];
    htmlFallbackEls.forEach((el) => {
      try {
        el.pause();
        el.currentTime = 0;
      } catch {}
    });
    htmlFallbackEls = [];
  }

  // 合成瞬时音效辅助
  function tone(freq, t0, dur, type = 'triangle', gainPeak = 0.15, freqEnd = null, wet = 0.18) {
    if (!ready() || ctx.state !== 'running') return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(sfxBus);
    if (wet > 0) {
      const s = ctx.createGain();
      s.gain.value = wet;
      g.connect(s);
      s.connect(reverbSend);
    }
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noiseBurst(t0, dur, filterFreq = 2000, Q = 1.2, gainPeak = 0.15, type = 'bandpass') {
    if (!ready() || !noiseBuf || ctx.state !== 'running') return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.value = Q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(sfxBus);
    src.start(t0, Math.random() * 0.35, dur + 0.02);
  }

  function playHover() {
    if (!ready()) return;
    const now = performance.now();
    if (now - lastHoverAt < 95) return;
    lastHoverAt = now;
    tone(themeMode === 'fortune' ? 1175 : 980, ctx.currentTime, 0.055, 'sine', 0.035, 1320, 0.2);
  }

  function playClick() {
    if (!ready()) return;
    const key = themeMode === 'chest' ? 'captainClick' : 'btnClick';
    if (!playBuffer(key, { gain: 0.72 })) {
      const t = ctx.currentTime;
      tone(560, t, 0.075, 'triangle', 0.12, 820, 0.12);
    }
  }

  function playLeverPull() {
    if (!ready()) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      noiseBurst(t + i * 0.045, 0.032, 1800 - i * 180, 2.4, 0.14);
      tone(280 - i * 25, t + i * 0.045, 0.05, 'square', 0.05, 110, 0.05);
    }
    tone(220, t + 0.18, 0.16, 'sawtooth', 0.1, 95, 0.12);
  }

  function playReelSpin() {
    if (!ready()) return;
    stopReelSpin();
    const obj = playBuffer('spinLoop', { gain: 0.55, loop: true });
    if (obj) spinSource = obj;
  }

  function stopReelSpin() {
    if (spinSource) {
      stopSourceObj(spinSource, 0.12);
      spinSource = null;
    }
  }

  function playReelStop(index = 0) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const base = [MIDI(64), MIDI(68), MIDI(71)][index % 3];
    noiseBurst(t, 0.08, 900 + index * 260, 1.5, 0.22, 'lowpass');
    tone(140 + index * 24, t, 0.12, 'triangle', 0.24, 62, 0.08);
    tone(base, t + 0.014, 0.2, 'sine', 0.14, base * 1.02, 0.35);
    if (index === 2) stopReelSpin();
  }

  function playWheelTick(speedRatio = 0.5) {
    if (!ready()) return;
    const now = performance.now();
    if (now - lastTickAt < 34) return;
    lastTickAt = now;
    const t = ctx.currentTime;
    const pitch = 920 + speedRatio * 560;
    noiseBurst(t, 0.022, pitch * 1.6, 3.2, 0.09);
    tone(pitch, t, 0.032, 'triangle', 0.08, pitch * 0.52, 0.08);
  }

  function playChargeStep(level = 1) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const idx = Math.min(3, Math.max(0, level - 1));
    const notes = [62, 67, 71, 74];
    const f = MIDI(notes[idx]);
    tone(f * 0.5, t, 0.36, 'sawtooth', 0.1, f, 0.22);
    tone(f, t + 0.02, 0.32, 'triangle', 0.16, f * 1.25, 0.35);
    noiseBurst(t, 0.18, 1200 + idx * 550, 1.4, 0.1);
  }

  function playChestBurst() {
    if (!ready()) return;
    playBuffer('captainCannon', { gain: 0.9, trackMusic: false });
    const t = ctx.currentTime;
    noiseBurst(t, 0.45, 420, 0.7, 0.26, 'lowpass');
    tone(110, t, 0.42, 'sawtooth', 0.2, 40, 0.28);
  }

  function playCoinShower(count = 14) {
    if (!ready()) return;
    const t = ctx.currentTime;
    for (let i = 0; i < count; i++) {
      const dt = i * 0.055 + Math.random() * 0.04;
      const f = 1950 + Math.random() * 1400;
      tone(f, t + dt, 0.11, 'sine', 0.055, f * 1.04, 0.4);
    }
  }

  function startCoinCount() {
    if (!ready()) return;
    stopCoinCount();
    const key = themeMode === 'chest' ? 'captainCount' : 'coinCount';
    const obj = playBuffer(key, { gain: 0.48, loop: true });
    if (obj) countSource = obj;
  }

  function stopCoinCount() {
    if (countSource) {
      stopSourceObj(countSource, 0.12);
      countSource = null;
    }
  }

  function playSmallWin() {
    if (!ready()) return;
    const t = ctx.currentTime;
    [67, 71, 74, 79].forEach((n, i) => {
      tone(MIDI(n), t + i * 0.075, 0.4, 'triangle', 0.13, null, 0.36);
      tone(MIDI(n + 12), t + i * 0.075 + 0.02, 0.34, 'sine', 0.06, null, 0.45);
    });
    playCoinShower(8);
  }

  function playMegaWin() {
    if (!ready()) return;
    // 真实开爆瞬间先给一层紧凑冲击 + 金币叮当，随后的三阶段主音乐由 playBigWinStage 接管
    const t = ctx.currentTime;
    noiseBurst(t, 0.25, 650, 0.9, 0.18, 'lowpass');
    [72, 76, 79, 84].forEach((n, i) => {
      tone(MIDI(n), t + i * 0.05, 0.45, 'triangle', 0.12, null, 0.42);
    });
    playCoinShower(10);
  }

  // 三阶段 PG 原版真实 MP3 爆奖音轨切换
  function playBigWinStage(theme, stageIndex) {
    if (!ready()) return;
    const map = THEME_BIGWIN_TRACKS[theme] || THEME_BIGWIN_TRACKS.slot;
    const key = map[stageIndex];
    if (!key) return;

    // 切下一阶段主乐时淡出上一阶段（保留结尾金币瀑布叠加）
    if (stageIndex === 1 || stageIndex === 2 || stageIndex === 3) {
      activeMusicSources.forEach((o) => stopSourceObj(o, 0.24));
      activeMusicSources = [];
    }

    const playNow = () => {
      const played = playBuffer(key, {
        gain: stageIndex === 'end' ? 0.72 : 0.88,
        loop: false,
        bus: 'music',
        trackMusic: true,
      });
      if (!played && !buffers.has(key) && AUDIO_FILES[key]) {
        // 如果 buffer 仍在加载，立刻用原生 <audio> 兜底避免爆奖静音
        try {
          const el = new Audio(AUDIO_FILES[key]);
          el.volume = stageIndex === 'end' ? 0.6 : 0.82;
          el.muted = !enabled;
          el.play().catch(() => {});
          htmlFallbackEls.push(el);
        } catch {}
      }
    };
    playNow();

    if (theme === 'chest' && (stageIndex === 2 || stageIndex === 3)) {
      playBuffer('captainCannon', { gain: 0.72, trackMusic: false });
    }

    if (stageIndex === 'end') {
      playBuffer('midasCoins', { gain: 0.68, bus: 'music', trackMusic: true });
    }
  }

  if (soundBtn) {
    soundBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggle();
    });
  }
  const autoUnlock = () => {
    if (!unlocked) unlock();
    window.removeEventListener('pointerdown', autoUnlock);
    window.removeEventListener('keydown', autoUnlock);
  };
  window.addEventListener('pointerdown', autoUnlock, { passive: true });
  window.addEventListener('keydown', autoUnlock, { passive: true });
  updateBtn();

  return {
    unlock,
    toggle,
    playHover,
    playClick,
    playLeverPull,
    playReelSpin,
    stopReelSpin,
    playReelStop,
    playWheelTick,
    playChargeStep,
    playChestBurst,
    playCoinShower,
    startCoinCount,
    stopCoinCount,
    playSmallWin,
    playMegaWin,
    playBigWinStage,
    stopBigWinAudio,
  };
}
