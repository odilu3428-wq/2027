// Qor yog'ishining ovozi: faylsiz, Web Audio bilan yasaladi.
// 1) past, yumshoq "shuvillash" (jigarrang shovqin), 2) shamol shivirlashi (o'zgarib turadigan tor chastota),
// 3) parcha tushganda juda past "shit" degan tovush. Brauzer ovozni faqat teginishdan keyin ruxsat beradi.

const KEY = "yy-qor-ovoz";

function noiseBuffer(ac, seconds, kind) {
  const n = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, n, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      else if (kind === "pink") { b0 = 0.997 * b0 + 0.029 * w; b1 = 0.985 * b1 + 0.032 * w; b2 = 0.95 * b2 + 0.048 * w; d[i] = (b0 + b1 + b2 + w * 0.05) * 0.9; }
      else d[i] = w;
    }
    // halqa chegarasida "chiq" eshitilmasin: boshi va oxirini silliq ulaymiz
    const fade = Math.floor(ac.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) { const t = i / fade; d[i] *= t; d[n - 1 - i] *= t; }
  }
  return buf;
}

export function createSnowSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ac = null, master = null, whisperGain = null, whisperFilter = null, white = null, started = false;
  let enabled = localStorage.getItem(KEY) !== "0";
  let level = 1, lastPat = 0;

  function build() {
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0;
    master.connect(ac.destination);

    // 1) shuvillash: past chastotali yumshoq fon
    const hush = ac.createBufferSource();
    hush.buffer = noiseBuffer(ac, 6, "brown"); hush.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520; lp.Q.value = 0.3;
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 70;
    const hushGain = ac.createGain(); hushGain.gain.value = 0.55;
    hush.connect(lp).connect(hp).connect(hushGain).connect(master);
    hush.start();

    // 2) shivirlash: pushti shovqin tor oraliqda, chastotasi va balandligi sekin o'zgaradi (shamol)
    const pink = ac.createBufferSource();
    pink.buffer = noiseBuffer(ac, 7.3, "pink"); pink.loop = true;
    whisperFilter = ac.createBiquadFilter(); whisperFilter.type = "bandpass"; whisperFilter.frequency.value = 1400; whisperFilter.Q.value = 0.9;
    whisperGain = ac.createGain(); whisperGain.gain.value = 0.12;
    pink.connect(whisperFilter).connect(whisperGain).connect(master);
    pink.start();

    white = noiseBuffer(ac, 0.4, "white");
  }

  function gusts(t) {
    if (!ac) return;
    const g = 0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.083 + 1) + 0.15 * Math.sin(t * 0.7);
    const now = ac.currentTime;
    whisperGain.gain.setTargetAtTime(Math.max(0.03, 0.05 + 0.16 * g) * level, now, 0.6);
    whisperFilter.frequency.setTargetAtTime(900 + 1300 * g, now, 0.8);
  }

  function setMaster(v, tc = 1.2) { if (master) master.gain.setTargetAtTime(v, ac.currentTime, tc); }

  return {
    get enabled() { return enabled; },
    get started() { return started; },
    start() {                                   // faqat teginish/bosish ichidan chaqiriladi
      if (!enabled) return;
      if (!ac) build();
      if (ac.state === "suspended") ac.resume();
      started = true;
      setMaster(0.9 * (0.55 + 0.45 * level), 1.5);
    },
    toggle() {
      enabled = !enabled;
      try { localStorage.setItem(KEY, enabled ? "1" : "0"); } catch { /* */ }
      if (enabled) this.start(); else setMaster(0, 0.3);
      return enabled;
    },
    // har kadrda: qor qancha ko'pligi (0..1) va vaqt
    update(share, t) {
      level = share;
      if (!started || !enabled) return;
      gusts(t);
      setMaster(0.9 * (0.55 + 0.45 * share), 2);
    },
    // parcha qor ustiga tushganda: juda past, qisqa "shit"
    pat(size) {
      if (!started || !enabled || !ac) return;
      const now = ac.currentTime;
      if (now - lastPat < 0.09) return;
      lastPat = now;
      const src = ac.createBufferSource(); src.buffer = white;
      const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2500 + Math.random() * 3500; f.Q.value = 1.4;
      const g = ac.createGain();
      const v = 0.012 + 0.02 * Math.min(1, size / 4);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(v, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09 + Math.random() * 0.06);
      src.connect(f).connect(g).connect(master);
      src.start(now, Math.random() * 0.25, 0.2);
    },
    stop() {
      if (!ac) return;
      setMaster(0, 0.4);
      const c = ac; setTimeout(() => c.close().catch(() => {}), 1500);
    },
  };
}
