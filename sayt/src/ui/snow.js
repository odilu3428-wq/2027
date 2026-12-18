// Sanoq ekrani uchun qor: tepadan yog'adi, sanoq qutilari va «2027» ustiga to'planadi.
// Qorning pastki qatlami asta muzga aylanadi, ustiga yana qor yog'ilaveradi.
// Har 10 daqiqalik aylanishda: 5 daqiqa davomida qor biroz kamayadi, keyingi 5 daqiqada yana o'z holiga qaytadi.
// Faqat 2D canvas, sahnaga (three.js) bog'liq emas.

const COL = 2;              // ustun kengligi, px (qor balandligi xaritasi)
const CAP = 15;             // eng ko'p qor qalinligi, px
const ICE_AT = 5;           // shundan qalin bo'lsa, pastdan muzlay boshlaydi
const ICE_MAX = 4.5;        // muz qatlamining eng qalin joyi
const CYCLE = 600;          // aylanish, soniya (5 daqiqa kamayadi + 5 daqiqa qaytadi)
const SAVE_KEY = "yy-qor-v1";

const qs = new URLSearchParams(location.search);
const SPEED = Math.min(200, Math.max(1, Number(qs.get("qortez")) || 1)); // faqat sinov uchun: vaqtni tezlatish

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// 0.55 … 1: qor qanchalik "to'la" bo'lishi (devor soati bo'yicha, sahifa qayta ochilsa ham bir xil)
export function snowFactor(nowMs) {
  const t = (nowMs / 1000) % CYCLE;
  return 0.775 + 0.225 * Math.cos((t / CYCLE) * Math.PI * 2);
}

function flakeSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,.85)");
  grad.addColorStop(0.7, "rgba(235,243,255,.25)");
  grad.addColorStop(1, "rgba(235,243,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function grainPattern(ctx) {
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d");
  for (let i = 0; i < 260; i++) {
    const b = Math.random();
    g.fillStyle = b > 0.5 ? `rgba(255,255,255,${0.25 + 0.5 * Math.random()})` : `rgba(150,175,215,${0.12 + 0.2 * Math.random()})`;
    g.fillRect(Math.random() * 48, Math.random() * 48, 1, 1);
  }
  return ctx.createPattern(c, "repeat");
}

export function startSnow(root, sound = null) {
  const canvas = document.createElement("canvas");
  canvas.className = "cd-snow";
  canvas.setAttribute("aria-hidden", "true");
  root.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  const sprite = flakeSprite();
  const grain = grainPattern(ctx);

  let W = 0, H = 0, dpr = 1;
  let surfaces = [];          // { kind, x0, n, sy:Float32Array, cap:Float32Array, h, ice, icicles }
  let flakes = [], bokeh = [];
  let raf = 0, last = 0, simT = 0, saveT = 0, soundT = 0, alive = true;

  // ---- sirtlar: qutilarning yuqori qirrasi va «2027» harflarining tepasi ----
  function boxSurface(r) {
    const n = Math.max(2, Math.round(r.width / COL));
    const sy = new Float32Array(n), cap = new Float32Array(n);
    const rad = Math.min(16, r.width / 2);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * COL, d = Math.min(x, r.width - x);
      const k = d < rad ? rad - Math.sqrt(Math.max(0, rad * rad - (rad - d) * (rad - d))) : 0;
      sy[i] = r.top + k;
      cap[i] = 0.12 + 0.88 * smooth(1, 11, d);
    }
    return { kind: "box", x0: r.left, n, sy, cap };
  }

  function yearSurface(p) {
    const r = p.getBoundingClientRect();
    if (r.width < 10) return null;
    const cs = getComputedStyle(p);
    const w = Math.ceil(r.width), h = Math.ceil(r.height);
    const off = document.createElement("canvas");
    off.width = w; off.height = h;
    const g = off.getContext("2d", { willReadFrequently: true });
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const fs = parseFloat(cs.fontSize);
    const m = g.measureText(p.textContent);
    const asc = m.fontBoundingBoxAscent ?? fs * 0.9, desc = m.fontBoundingBoxDescent ?? fs * 0.25;
    const lh = parseFloat(cs.lineHeight) || fs;
    const base = (h - lh) / 2 + (lh - (asc + desc)) / 2 + asc;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.fillStyle = "#000";
    g.fillText(p.textContent, w / 2, base);
    const data = g.getImageData(0, 0, w, h).data;
    const n = Math.floor(w / COL);
    const sy = new Float32Array(n).fill(NaN), cap = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = Math.min(w - 1, Math.round((i + 0.5) * COL));
      for (let y = 0; y < h; y++) if (data[(y * w + x) * 4 + 3] > 120) { sy[i] = r.top + y; break; }
    }
    // tik joylarda qor turmaydi; harf chetlariga yaqin joyda yupqaroq
    for (let i = 0; i < n; i++) {
      if (Number.isNaN(sy[i])) continue;
      const a = sy[i - 1] ?? NaN, b = sy[i + 1] ?? NaN;
      if (Number.isNaN(a) || Number.isNaN(b)) { cap[i] = 0; continue; }
      const slope = Math.max(Math.abs(sy[i] - a), Math.abs(sy[i] - b)) / COL;
      cap[i] = 1 - smooth(0.35, 1.4, slope);
    }
    // chetdan masofa bo'yicha yumshatish
    let run = 0;
    const left = new Float32Array(n);
    for (let i = 0; i < n; i++) { run = cap[i] > 0.05 ? run + COL : 0; left[i] = run; }
    run = 0;
    for (let i = n - 1; i >= 0; i--) { run = cap[i] > 0.05 ? run + COL : 0; cap[i] *= 0.78 * smooth(0, 9, Math.min(left[i], run)); }
    return { kind: "year", x0: r.left, n, sy, cap };
  }

  function makeIcicles(s) {
    const list = [];
    if (s.kind !== "box") return list;
    for (let x = 10 + hash(s.x0) * 8; x < s.n * COL - 10; x += 9 + hash(x + s.x0) * 14) {
      list.push({ i: Math.floor(x / COL), k: 0.6 + hash(x * 3.1 + s.x0) * 1.4, w: 1.6 + hash(x * 7.7) * 1.8 });
    }
    return list;
  }

  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    const old = surfaces;
    const next = [];
    root.querySelectorAll(".cd-grid > div").forEach((d) => next.push(boxSurface(d.getBoundingClientRect())));
    const year = root.querySelector(".cd-year");
    const ys = year && yearSurface(year);
    if (ys) next.push(ys);
    let saved = null;
    if (!old.length) { try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch { saved = null; } }
    next.forEach((s, k) => {
      s.h = new Float32Array(s.n); s.ice = new Float32Array(s.n);
      const prev = old[k] || (saved && saved.s && saved.s[k] && { h: saved.s[k].h, ice: saved.s[k].ice, n: saved.s[k].h.length });
      if (prev && prev.n) {
        for (let i = 0; i < s.n; i++) {               // eski qorni yangi o'lchamga cho'zib o'tkazamiz
          const j = Math.min(prev.n - 1, Math.floor((i / s.n) * prev.n));
          s.h[i] = Math.min(prev.h[j] || 0, CAP * s.cap[i]);
          s.ice[i] = Math.min(prev.ice[j] || 0, s.h[i]);
        }
      } else {
        for (let i = 0; i < s.n; i++) s.h[i] = CAP * s.cap[i] * (0.3 + 0.1 * hash(i + k * 99)); // boshida ozgina qor
      }
      s.icicles = makeIcicles(s);
    });
    surfaces = next;
    const want = Math.round(Math.min(320, Math.max(90, (W * H) / 1900)));
    while (flakes.length < want) flakes.push(newFlake(true));
    flakes.length = want;
    while (bokeh.length < 6) bokeh.push(newBokeh(true));
  }

  function newBokeh(anywhere) {
    return { x: Math.random() * W, y: anywhere ? Math.random() * H : -40, r: 9 + Math.random() * 12, vy: 70 + Math.random() * 40, ph: Math.random() * 6.28, sw: 20 + Math.random() * 20, sf: 0.4 + Math.random() * 0.6 };
  }

  function newFlake(anywhere) {
    const z = Math.random();
    return {
      x: Math.random() * (W + 60) - 30,
      y: anywhere ? Math.random() * H : -10 - Math.random() * 40,
      z,
      r: 1 + 3.2 * Math.pow(z, 1.5),
      vy: 22 + 58 * z + Math.random() * 10,
      ph: Math.random() * 6.28,
      sw: 6 + Math.random() * 16,
      sf: 0.6 + Math.random() * 1.1,
      on: Math.random(),       // qor kamayganda ba'zi parchalar "dam oladi"
      rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 2,
      // yaqindagi yirik parchalar bir nechta kristall yopishgan "lappak" bo'ladi
      blobs: z > 0.55 ? Array.from({ length: 2 + Math.floor(Math.random() * 3) }, () => [(Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 1.1, 0.55 + Math.random() * 0.5]) : null,
    };
  }

  // ---- qor tushganda balandlik xaritasiga do'nglik qo'shamiz ----
  function deposit(s, x, amount, sigma, f) {
    const c = (x - s.x0) / COL, rad = Math.ceil((sigma * 2.5) / COL);
    for (let i = Math.max(0, Math.floor(c - rad)); i <= Math.min(s.n - 1, Math.ceil(c + rad)); i++) {
      const lim = CAP * s.cap[i] * f;
      if (!(lim > 0)) continue;
      const d = ((i - c) * COL) / sigma;
      const add = amount * Math.exp(-0.5 * d * d) * (1 - 0.5 * (s.h[i] / Math.max(lim, 0.01)));
      if (add > 0) s.h[i] = Math.min(lim * 1.05, s.h[i] + add);
    }
  }

  function settle(s, dt, f) {
    const h = s.h, ice = s.ice, n = s.n;
    // qor yopishqoq: sirt bo'ylab yoyilib tekislanadi (tepasi tekis, chetlari yumaloq)
    const k = Math.min(0.45, 6 * dt);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n - 1; i++) {
        if (Number.isNaN(s.sy[i]) || Number.isNaN(s.sy[i + 1])) continue;
        let m = (h[i] - h[i + 1]) * k * 0.5;
        // faqat joy bor tomonga yoyiladi (chetdan to'kilib yo'qolib ketmasin)
        if (m > 0) m = Math.min(m, Math.max(0, CAP * s.cap[i + 1] * f - h[i + 1]));
        else m = -Math.min(-m, Math.max(0, CAP * s.cap[i] * f - h[i]));
        if (m > 0) m = Math.min(m, h[i] - ice[i]); else m = -Math.min(-m, h[i + 1] - ice[i + 1]);
        h[i] -= m; h[i + 1] += m;
      }
    }
    for (let i = 0; i < n; i++) {
      const lim = CAP * s.cap[i] * f;
      if (h[i] > lim) h[i] = Math.max(lim, h[i] - (0.04 + (h[i] - lim) * 0.012) * dt * 60 * 0.1); // asta eriydi
      // pastki qatlam muzlaydi
      const iceLim = ICE_MAX * s.cap[i];
      if (h[i] - ice[i] > ICE_AT * s.cap[i] && ice[i] < iceLim) ice[i] = Math.min(iceLim, ice[i] + 0.06 * dt);
      if (ice[i] > h[i]) ice[i] = h[i];
    }
  }

  // ---- chizish ----
  function pileTop(s, i) { const v = s.h[i]; return s.sy[i] - v - (hash(i * 0.73 + s.x0) - 0.5) * Math.min(1.2, v * 0.12); }

  function runs(s, minH, fn) {
    let a = -1;
    for (let i = 0; i <= s.n; i++) {
      const ok = i < s.n && !Number.isNaN(s.sy[i]) && s.h[i] > minH;
      if (ok && a < 0) a = i;
      if (!ok && a >= 0) { if (i - a > 1) fn(a, i - 1); a = -1; }
    }
  }

  function drawSurface(s, t) {
    // muzdan sumalaklar (qutining old tomoniga osilib turadi)
    if (s.kind === "box") {
      for (const c of s.icicles) {
        const iv = s.ice[c.i];
        if (iv < 1.2) continue;
        const x = s.x0 + (c.i + 0.5) * COL, y = s.sy[c.i] - 0.5;
        const len = (iv - 1) * 2.6 * c.k;
        const g = ctx.createLinearGradient(0, y, 0, y + len);
        g.addColorStop(0, "rgba(215,236,255,.85)");
        g.addColorStop(1, "rgba(190,225,255,0.05)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - c.w, y); ctx.quadraticCurveTo(x - c.w * 0.25, y + len * 0.6, x, y + len);
        ctx.quadraticCurveTo(x + c.w * 0.25, y + len * 0.6, x + c.w, y); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.55)";
        ctx.fillRect(x - c.w * 0.45, y + 0.5, 0.7, len * 0.45);
      }
    }
    runs(s, 0.25, (a, b) => {
      const xa = s.x0 + a * COL, xb = s.x0 + (b + 1) * COL;
      let top = Infinity, bot = -Infinity;
      for (let i = a; i <= b; i++) { top = Math.min(top, pileTop(s, i)); bot = Math.max(bot, s.sy[i]); }
      const path = new Path2D();
      path.moveTo(xa, s.sy[a] + 0.6);
      for (let i = a; i <= b; i++) path.lineTo(s.x0 + (i + 0.5) * COL, pileTop(s, i));
      path.lineTo(xb, s.sy[b] + 0.6);
      for (let i = b; i >= a; i--) path.lineTo(s.x0 + (i + 0.5) * COL, s.sy[i] + 0.8);
      path.closePath();

      // qor: tepasi oppoq, pasti soyada ko'kimtir
      ctx.save();
      ctx.shadowColor = "rgba(170,205,255,.45)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = -1;
      const g = ctx.createLinearGradient(0, top, 0, bot + 1);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.55, "#eef4fd");
      g.addColorStop(1, "#c4d4ec");
      ctx.fillStyle = g;
      ctx.fill(path);
      ctx.restore();

      ctx.save();
      ctx.clip(path);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = grain;
      ctx.fillRect(xa, top, xb - xa, bot - top + 2);
      ctx.globalAlpha = 1;
      // muz qatlami: shaffof ko'kimtir, ustida yaltiroq chiziq
      const ice = new Path2D();
      let any = false;
      ice.moveTo(xa, s.sy[a] + 1);
      for (let i = a; i <= b; i++) { const v = s.ice[i]; if (v > 0.3) any = true; ice.lineTo(s.x0 + (i + 0.5) * COL, s.sy[i] - v); }
      ice.lineTo(xb, s.sy[b] + 1);
      for (let i = b; i >= a; i--) ice.lineTo(s.x0 + (i + 0.5) * COL, s.sy[i] + 1);
      ice.closePath();
      if (any) {
        const gi = ctx.createLinearGradient(0, bot - ICE_MAX, 0, bot + 1);
        gi.addColorStop(0, "rgba(225,240,255,.8)");
        gi.addColorStop(0.5, "rgba(178,212,245,.72)");
        gi.addColorStop(1, "rgba(140,185,232,.8)");
        ctx.fillStyle = gi;
        ctx.fill(ice);
        ctx.strokeStyle = "rgba(255,255,255,.75)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        let pen = false;
        for (let i = a; i <= b; i++) {
          const v = s.ice[i], x = s.x0 + (i + 0.5) * COL, y = s.sy[i] - v + 0.4;
          if (v > 0.6) { if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y); pen = true; } else pen = false;
        }
        ctx.stroke();
      }
      ctx.restore();

      // tepadagi yumshoq yorug' chiziq va yaltirashlar
      ctx.strokeStyle = "rgba(255,255,255,.9)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let i = a; i <= b; i++) { const x = s.x0 + (i + 0.5) * COL, y = pileTop(s, i) + 0.5; i === a ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.stroke();
      for (let i = a + 1; i < b; i += 3) {
        const hsh = hash(i * 1.37 + s.x0);
        const tw = Math.sin(t * (1.5 + hsh * 2.5) + hsh * 40);
        if (tw > 0.93 && s.h[i] > 2) {
          const x = s.x0 + (i + 0.5) * COL, y = pileTop(s, i) + 1 + hsh * Math.min(4, s.h[i] - 1);
          const al = (tw - 0.93) / 0.07;
          ctx.fillStyle = `rgba(255,255,255,${al})`;
          ctx.fillRect(x - 0.6, y - 1.8, 1.2, 3.6);
          ctx.fillRect(x - 1.8, y - 0.6, 3.6, 1.2);
        }
      }
    });
  }

  function surfaceAt(s, x) {
    const i = Math.floor((x - s.x0) / COL);
    if (i < 0 || i >= s.n || Number.isNaN(s.sy[i]) || !(s.cap[i] > 0.02)) return NaN;
    return s.sy[i] - s.h[i];
  }

  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dtReal = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    const dt = dtReal * SPEED;
    simT += dtReal;
    const f = snowFactor(Date.now() * SPEED);
    const wind = (14 * Math.sin(simT * 0.11) + 9 * Math.sin(simT * 0.29 + 1.3) + 5 * Math.sin(simT * 0.73));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // qor kamayadigan paytda parchalar ham kamroq
    const share = 0.65 + 0.35 * ((f - 0.55) / 0.45);

    // 1) uzoqdagi va o'rtadagi parchalar (sirtdan orqada/oldida)
    for (const p of flakes) {
      const py = p.y;
      p.y += p.vy * (0.85 + 0.25 * Math.sin(simT * p.sf * 1.7 + p.ph)) * dtReal;
      p.x += (wind * (0.4 + p.z) + Math.sin(simT * p.sf + p.ph) * p.sw * 0.6) * dtReal;
      if (p.y > H + 10 || p.x < -40 || p.x > W + 40) { Object.assign(p, newFlake(false)); continue; }
      const visible = p.on < share;
      // to'qnashuv: faqat yaqinroq qatlam
      if (visible && p.z > 0.3) {
        for (const s of surfaces) {
          const top = surfaceAt(s, p.x);
          if (!(top > 0)) continue;
          if (py < top && p.y >= top) {
            if (hash(p.ph * 91.7 + s.x0) < 0.62) {             // qolganlari orqadan/oldidan o'tib ketadi
              deposit(s, p.x, (0.55 + p.r * 0.32) * (SPEED > 1 ? 1.6 : 1), 4 + p.r * 2, f);
              if (sound && p.z > 0.55) sound.pat(p.r);
              Object.assign(p, newFlake(false));
              break;
            }
          }
        }
      }
      if (!visible || p.y < -8) continue;
      const size = p.r * 2.4;
      ctx.globalAlpha = 0.4 + 0.55 * p.z;
      if (p.blobs) {
        p.rot += p.spin * dtReal;
        const c = Math.cos(p.rot), sn = Math.sin(p.rot);
        for (const [bx, by, bs] of p.blobs) {
          const ox = (bx * c - by * sn) * p.r, oy = (bx * sn + by * c) * p.r * 0.8, sz = size * bs;
          ctx.drawImage(sprite, p.x + ox - sz / 2, p.y + oy - sz / 2, sz, sz);
        }
      } else ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    for (const s of surfaces) settle(s, dt, f);
    for (const s of surfaces) drawSurface(s, simT);

    // 3) kameraga juda yaqin, xira katta parchalar (chuqurlik hissi uchun)
    for (const p of bokeh) {
      p.y += p.vy * dtReal;
      p.x += (wind * 1.6 + Math.sin(simT * p.sf + p.ph) * p.sw) * dtReal;
      if (p.y > H + 40 || p.x < -60 || p.x > W + 60) { Object.assign(p, newBokeh(false)); continue; }
      ctx.globalAlpha = 0.16 * share + 0.06;
      ctx.drawImage(sprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    ctx.globalAlpha = 1;

    soundT += dtReal;
    if (sound && soundT > 0.25) { soundT = 0; sound.update(share, simT); }
    saveT += dtReal;
    if (saveT > 4) { saveT = 0; save(); }
  }

  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ s: surfaces.map((s) => ({ h: Array.from(s.h, (v) => +v.toFixed(2)), ice: Array.from(s.ice, (v) => +v.toFixed(2)) })) }));
    } catch { /* xotira yopiq bo'lsa, shunchaki saqlamaymiz */ }
  }

  let resizeTimer = 0;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 120); };
  layout();
  window.addEventListener("resize", onResize);
  // shrift yuklangach «2027» shakli o'zgaradi, sirtlarni qayta o'lchaymiz
  if (document.fonts?.ready) document.fonts.ready.then(() => alive && layout());
  raf = requestAnimationFrame(frame);

  // sinov uchun
  if (qs.has("qortez")) window.__qor = { get surfaces() { return surfaces; }, snowFactor };

  return function stop() {
    alive = false;
    save();
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", onResize);
    canvas.remove();
  };
}
