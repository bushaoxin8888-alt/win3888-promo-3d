/* ============ Win3888 3D 圣诞工厂 WebAudio 沉浸音效引擎 ============ */
// 纯程序化合成（零外部音频文件，支持立体声混响、压缩保护、八音盒 BGM、机械氛围与全套动作音效）

const MIDI = (n) => 440 * Math.pow(2, (n - 69) / 12);

// G 大调温馨圣诞八音盒旋律（16 拍循环，每拍 = 1 个八分音符，0.28s）
// null 表示休止；数组表示和音
const MELODY = [
  79, 83, 86, 83,  81, 83, 79, 74,
  76, 79, 84, 83,  81, null, 78, 81,
  79, 83, 86, 91,  88, 86, 83, 79,
  81, 84, 83, 79,  78, 81, 79, null,
];
const BASS = [
  55, null, null, null,  54, null, null, null,
  52, null, null, null,  48, null, 50, null,
  55, null, null, null,  52, null, null, null,
  48, null, 50, null,    55, null, null, null,
];
const SPARKLE_NOTES = [86, 88, 91, 93, 95, 98, 100, 103]; // G 大调五声音阶高音区

export function createAudioEngine(soundBtn) {
  let ctx = null;
  let master = null;
  let sfxBus = null;
  let bgmBus = null;
  let ambBus = null;
  let reverbSend = null;
  let noiseBuf = null;
  let ambGain = null;
  let ambOsc = null;

  let enabled = true;        // 默认意图为开启（与原页一致）
  let unlocked = false;      // 浏览器是否已通过用户手势解锁
  let bgmTimer = null;
  let stepIdx = 0;
  let nextNoteTime = 0;
  let lastHoverAt = 0;
  let lastSparkleAt = 0;
  let lastTickAt = 0;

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

  function buildImpulse(ac, seconds = 1.9, decay = 2.6) {
    const rate = ac.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ac.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    return buf;
  }

  function buildNoise(ac, seconds = 2) {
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
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.16;

    master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(comp);
    comp.connect(ctx.destination);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.92;
    sfxBus.connect(master);

    bgmBus = ctx.createGain();
    bgmBus.gain.value = 0.34;
    bgmBus.connect(master);

    ambBus = ctx.createGain();
    ambBus.gain.value = 0.22;
    ambBus.connect(master);

    // 立体声混响总线
    const convolver = ctx.createConvolver();
    convolver.buffer = buildImpulse(ctx, 1.9, 2.7);
    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.value = 5200;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.36;
    reverbSend = ctx.createGain();
    reverbSend.gain.value = 1;
    reverbSend.connect(convolver);
    convolver.connect(wetFilter);
    wetFilter.connect(wetGain);
    wetGain.connect(master);

    noiseBuf = buildNoise(ctx, 2.2);

    // 连续轻微工厂机械传送带底噪（极柔和低频嗡鸣）
    const ambNoise = ctx.createBufferSource();
    ambNoise.buffer = noiseBuf;
    ambNoise.loop = true;
    const ambLP = ctx.createBiquadFilter();
    ambLP.type = 'bandpass';
    ambLP.frequency.value = 120;
    ambLP.Q.value = 1.8;
    ambGain = ctx.createGain();
    ambGain.gain.value = 0.26;
    ambNoise.connect(ambLP).connect(ambGain).connect(ambBus);
    ambNoise.start();

    ambOsc = ctx.createOscillator();
    ambOsc.type = 'triangle';
    ambOsc.frequency.value = 55; // G1 极低机械共振
    const oscG = ctx.createGain();
    oscG.gain.value = 0.08;
    ambOsc.connect(oscG).connect(ambBus);
    ambOsc.start();
  }

  function ready() {
    return !!(ctx && enabled && unlocked);
  }

  function fadeMaster(target, dur = 0.25) {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
    master.gain.exponentialRampToValueAtTime(Math.max(0.0001, target), now + dur);
  }

  /* ---- 音色基础原语 ---- */
  // 钟琴 / 八音盒音色（清脆金属光泽 + 温暖基频）
  function playCelesta(freq, time, dur = 0.9, vol = 0.14, bus = bgmBus, sendWet = 0.65) {
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    const g2 = ctx.createGain();
    o1.type = 'sine';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 2.756, time); // 钟琴特征泛音

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(vol * 0.22, time + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.22);

    o1.connect(g);
    o2.connect(g2).connect(g);
    g.connect(bus);
    if (sendWet > 0 && reverbSend) {
      const s = ctx.createGain();
      s.gain.value = sendWet;
      g.connect(s).connect(reverbSend);
    }
    o1.start(time);
    o2.start(time);
    o1.stop(time + dur + 0.05);
    o2.stop(time + dur * 0.26 + 0.05);
  }

  // 柔和温暖低音 Pad（大提琴/竖琴拨弦底色）
  function playWarmBass(freq, time, dur = 1.05, vol = 0.14) {
    const o = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(freq, time);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(360, time);
    lp.frequency.exponentialRampToValueAtTime(160, time + dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    o.connect(lp).connect(g).connect(bgmBus);
    o.start(time);
    o.stop(time + dur + 0.05);
  }

  // 雪橇铃铛节奏点缀
  function playSleighBell(time, vol = 0.045) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 6800 + Math.random() * 1400;
    bp.Q.value = 5.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
    src.connect(bp).connect(g).connect(bgmBus);
    if (reverbSend) g.connect(reverbSend);
    src.start(time, Math.random() * 1.2, 0.16);
  }

  function playNoiseBurst({ time = ctx.currentTime, dur = 0.18, vol = 0.2, filterType = 'lowpass', f0 = 1800, f1 = 400, q = 1, wet = 0.2, bus = sfxBus }) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, time);
    if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), time + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(flt).connect(g).connect(bus);
    if (wet > 0 && reverbSend) {
      const wg = ctx.createGain();
      wg.gain.value = wet;
      g.connect(wg).connect(reverbSend);
    }
    src.start(time, Math.random() * 1.0, dur + 0.04);
  }

  function playTone({ f0, f1 = f0, time = ctx.currentTime, dur = 0.25, type = 'sine', vol = 0.25, attack = 0.008, wet = 0.2, bus = sfxBus }) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, time);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), time + dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    o.connect(g).connect(bus);
    if (wet > 0 && reverbSend) {
      const wg = ctx.createGain();
      wg.gain.value = wet;
      g.connect(wg).connect(reverbSend);
    }
    o.start(time);
    o.stop(time + dur + 0.05);
  }

  /* ---- 圣诞八音盒前瞻调度器 ---- */
  const STEP_SEC = 0.285; // ~105 BPM 欢快圣诞节拍
  function startBgmLoop() {
    if (bgmTimer || !ctx) return;
    nextNoteTime = ctx.currentTime + 0.08;
    bgmTimer = setInterval(() => {
      if (!ctx || !enabled || !unlocked || ctx.state !== 'running') return;
      const horizon = ctx.currentTime + 0.22;
      while (nextNoteTime < horizon) {
        const i = stepIdx % MELODY.length;
        const m = MELODY[i];
        const b = BASS[i];
        if (m) playCelesta(MIDI(m), nextNoteTime, 0.95, 0.145, bgmBus, 0.6);
        if (b) playWarmBass(MIDI(b), nextNoteTime, 1.1, 0.15);
        // 每两拍轻摇雪橇铃
        if (i % 4 === 2) playSleighBell(nextNoteTime, 0.04);
        if (i % 8 === 0) playSleighBell(nextNoteTime, 0.028);
        nextNoteTime += STEP_SEC;
        stepIdx++;
      }
    }, 65);
  }

  /* ---- 公共 API ---- */
  function unlock() {
    initGraph();
    if (!ctx) return;
    if (!unlocked) {
      unlocked = true;
      updateBtn();
    }
    const startNow = () => {
      if (enabled) {
        fadeMaster(0.85, 0.35);
        startBgmLoop();
      }
    };
    if (ctx.state === 'suspended') {
      ctx.resume().then(startNow).catch(() => {});
    } else if (ctx.state === 'running') {
      startNow();
    }
  }

  function toggle() {
    initGraph();
    if (!ctx) return;
    if (!unlocked) {
      enabled = true;
      unlock();
      setTimeout(() => {
        if (ready()) playCelesta(MIDI(86), ctx.currentTime, 0.45, 0.18, sfxBus, 0.5);
      }, 60);
      return;
    }
    enabled = !enabled;
    updateBtn();
    if (enabled) {
      if (ctx.state === 'suspended') ctx.resume();
      fadeMaster(0.85, 0.18);
      startBgmLoop();
      playCelesta(MIDI(83), ctx.currentTime, 0.35, 0.16, sfxBus, 0.5);
      playCelesta(MIDI(91), ctx.currentTime + 0.07, 0.45, 0.16, sfxBus, 0.6);
    } else {
      fadeMaster(0.0001, 0.15);
    }
  }

  // BGM 自动闪避（高潮时压低配乐，让特效更震撼）
  function duckBgm(isDucked) {
    if (!ctx || !bgmBus) return;
    const now = ctx.currentTime;
    bgmBus.gain.cancelScheduledValues(now);
    bgmBus.gain.setTargetAtTime(isDucked ? 0.11 : 0.34, now, 0.25);
    if (ambBus) ambBus.gain.setTargetAtTime(isDucked ? 0.12 : 0.22, now, 0.25);
  }

  // 页面切后台自动静音，回前台恢复
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !unlocked || !enabled) return;
    if (document.hidden) {
      fadeMaster(0.0001, 0.12);
    } else {
      if (ctx.state === 'suspended') ctx.resume();
      nextNoteTime = ctx.currentTime + 0.1;
      fadeMaster(0.85, 0.25);
    }
  });

  // 首次页面任意交互自动解锁音频（合规绕开浏览器 Autoplay 限制）
  const firstGesture = (e) => {
    if (soundBtn && e.target && e.target.closest && e.target.closest('#sound')) return;
    unlock();
    removeEventListener('pointerdown', firstGesture, true);
    removeEventListener('keydown', firstGesture, true);
  };
  addEventListener('pointerdown', firstGesture, true);
  addEventListener('keydown', firstGesture, true);
  updateBtn();

  // 如果浏览器允许直接播放，则直接尝试解锁
  try {
    initGraph();
    if (ctx && ctx.state === 'running') {
      unlocked = true;
      updateBtn();
      fadeMaster(0.85, 0.5);
      startBgmLoop();
    }
  } catch {}

  return {
    unlock,
    toggle,
    duckBgm,
    isEnabled: () => enabled,
    isUnlocked: () => unlocked,

    // 悬停轻脆叮声
    hover() {
      if (!ready()) return;
      const now = ctx.currentTime;
      if (now - lastHoverAt < 0.18) return;
      lastHoverAt = now;
      playCelesta(MIDI(91), now, 0.24, 0.06, sfxBus, 0.5);
    },

    // UI 按钮点击声
    click() {
      if (!ready()) return;
      const now = ctx.currentTime;
      playTone({ f0: 520, f1: 780, time: now, dur: 0.09, type: 'triangle', vol: 0.14, wet: 0.25 });
      playNoiseBurst({ time: now, dur: 0.03, vol: 0.05, filterType: 'highpass', f0: 2800, wet: 0.1 });
    },

    // 齿轮轻微节拍咔哒声（跟随旋转触发）
    gearTick() {
      if (!ready()) return;
      const now = ctx.currentTime;
      if (now - lastTickAt < 0.34) return;
      lastTickAt = now;
      playNoiseBurst({ time: now, dur: 0.022, vol: 0.028, filterType: 'bandpass', f0: 1900, q: 4, wet: 0.08, bus: ambBus });
    },

    // 液压下降嘶嘶声
    pressHiss(heavy = false) {
      if (!ready()) return;
      const now = ctx.currentTime;
      playNoiseBurst({
        time: now,
        dur: heavy ? 0.34 : 0.18,
        vol: heavy ? 0.22 : 0.08,
        filterType: 'bandpass',
        f0: heavy ? 2600 : 2100,
        f1: heavy ? 520 : 900,
        q: 2.2,
        wet: 0.25,
      });
    },

    // 冲压撞击（普通礼盒 vs 大金礼盒爆发）
    stamp(big = false) {
      if (!ready()) return;
      const now = ctx.currentTime;
      if (!big) {
        // 常规礼盒压印：Q弹闷响 + 清脆火花小铃
        playTone({ f0: 155, f1: 48, time: now, dur: 0.22, type: 'sine', vol: 0.34, attack: 0.003, wet: 0.12 });
        playNoiseBurst({ time: now, dur: 0.1, vol: 0.13, filterType: 'lowpass', f0: 1400, f1: 300, wet: 0.18 });
        playCelesta(MIDI(86), now + 0.02, 0.35, 0.085, sfxBus, 0.55);
        playCelesta(MIDI(91), now + 0.06, 0.38, 0.07, sfxBus, 0.55);
        return;
      }
      // 重磅冲压爆发：低音震动 + 金属锤击 + 礼炮彩带炸开
      playTone({ f0: 130, f1: 32, time: now, dur: 0.55, type: 'sine', vol: 0.72, attack: 0.002, wet: 0.25 });
      playTone({ f0: 220, f1: 58, time: now, dur: 0.28, type: 'triangle', vol: 0.42, attack: 0.002, wet: 0.2 });
      // 金属共鸣叮当
      playTone({ f0: 980, f1: 940, time: now, dur: 0.28, type: 'triangle', vol: 0.16, attack: 0.002, wet: 0.5 });
      playTone({ f0: 1480, f1: 1420, time: now, dur: 0.22, type: 'sine', vol: 0.12, attack: 0.002, wet: 0.5 });
      // 礼炮爆发气流与彩带噼啪声
      playNoiseBurst({ time: now, dur: 0.32, vol: 0.38, filterType: 'lowpass', f0: 3400, f1: 320, wet: 0.4 });
      playNoiseBurst({ time: now + 0.04, dur: 0.24, vol: 0.22, filterType: 'highpass', f0: 3600, f1: 1800, wet: 0.5 });
      // 炸裂后的星光闪烁
      [91, 95, 98, 103].forEach((n, i) => {
        playCelesta(MIDI(n), now + 0.04 + i * 0.045, 0.6, 0.13, sfxBus, 0.7);
      });
    },

    // 点击「Activar la prensa」触发：蓄力升压 + 大礼盒弹出
    megaStart() {
      if (!ready()) return;
      const now = ctx.currentTime;
      duckBgm(true);
      // 大礼盒弹性弹出
      playTone({ f0: 260, f1: 580, time: now + 0.06, dur: 0.22, type: 'sine', vol: 0.26, attack: 0.01, wet: 0.35 });
      playCelesta(MIDI(79), now + 0.08, 0.5, 0.14, sfxBus, 0.6);
      playCelesta(MIDI(86), now + 0.16, 0.5, 0.14, sfxBus, 0.6);
      // 液压向上蓄力升压（0.15s -> 0.98s）
      playTone({ f0: 120, f1: 390, time: now + 0.15, dur: 0.82, type: 'sawtooth', vol: 0.07, attack: 0.15, wet: 0.3 });
      playNoiseBurst({ time: now + 0.18, dur: 0.78, vol: 0.14, filterType: 'bandpass', f0: 450, f1: 2400, q: 2.5, wet: 0.3 });
    },

    // 礼盒盖子弹飞 + 金色圣光和弦 + 竖琴/钟琴华彩琶音
    lidPop() {
      if (!ready()) return;
      const now = ctx.currentTime;
      // 瓶塞式“啵！”弹飞声
      playTone({ f0: 220, f1: 820, time: now, dur: 0.14, type: 'sine', vol: 0.38, attack: 0.004, wet: 0.3 });
      playNoiseBurst({ time: now, dur: 0.14, vol: 0.24, filterType: 'bandpass', f0: 2200, f1: 5200, q: 1.5, wet: 0.4 });
      // 金色光束宏大和弦铺底 (G major 9)
      [55, 62, 67, 71, 74, 78].forEach((n) => {
        playTone({ f0: MIDI(n), f1: MIDI(n) * 1.004, time: now + 0.04, dur: 2.2, type: 'triangle', vol: 0.065, attack: 0.35, wet: 0.85 });
      });
      // 上行金色魔法琶音
      const arp = [74, 79, 83, 86, 91, 95, 98, 103];
      arp.forEach((n, i) => {
        playCelesta(MIDI(n), now + 0.05 + i * 0.065, 1.25, 0.14, sfxBus, 0.85);
      });
      // 雪橇铃铛欢庆撒落
      playSleighBell(now + 0.18, 0.11);
      playSleighBell(now + 0.36, 0.09);
      playSleighBell(now + 0.56, 0.08);
    },

    // 彩带喷泉持续期间的小星光叮咚
    sparkle() {
      if (!ready()) return;
      const now = ctx.currentTime;
      if (now - lastSparkleAt < 0.085) return;
      lastSparkleAt = now;
      const n = SPARKLE_NOTES[Math.floor(Math.random() * SPARKLE_NOTES.length)];
      playCelesta(MIDI(n), now, 0.45, 0.065 + Math.random() * 0.04, sfxBus, 0.8);
    },

    // 中奖弹窗欢庆号角
    fanfare() {
      if (!ready()) return;
      const now = ctx.currentTime;
      // 圣诞节日铜铃 + 温暖和弦号角：G5 - B5 - D6 - G6!
      const seq = [
        [79, 0.00, 0.32, 0.16],
        [83, 0.10, 0.32, 0.16],
        [86, 0.20, 0.36, 0.18],
        [91, 0.32, 1.35, 0.22],
      ];
      seq.forEach(([n, dt, dur, vol]) => {
        playCelesta(MIDI(n), now + dt, dur, vol, sfxBus, 0.8);
        playTone({ f0: MIDI(n - 12), f1: MIDI(n - 12), time: now + dt, dur: dur * 0.85, type: 'triangle', vol: vol * 0.55, attack: 0.02, wet: 0.65 });
      });
      // 最终大三和弦璀璨收尾
      [79, 83, 86, 91].forEach((n) => {
        playCelesta(MIDI(n), now + 0.34, 1.45, 0.11, sfxBus, 0.9);
      });
      playSleighBell(now + 0.32, 0.12);
      playSleighBell(now + 0.52, 0.09);
    },

    // 关闭弹窗，柔和魔尘消散
    close() {
      duckBgm(false);
      if (!ready()) return;
      const now = ctx.currentTime;
      [86, 83, 79].forEach((n, i) => {
        playCelesta(MIDI(n), now + i * 0.06, 0.45, 0.09, sfxBus, 0.6);
      });
    },
  };
}
