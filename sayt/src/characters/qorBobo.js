// Qor bobo: multfilm uslubidagi o'ziga xos qahramon (kodda "haykaltaroshlik" bilan yasaladi).
// Yumaloq qorin, katta jingalak oq soqol, qizargan yuz, ko'k baxmal po'stin, kumush naqshli jiyaklar, sehrli hassa.
import * as THREE from "three";
import { ATLAS_PLAIN } from "./heroMaterials.js";
import {
  TAU, sstep, mix, fbm3, noise3, rand, sdEllipsoid, sdCapsule, smin, smax,
  loft, tube, ell, curve, wrap, rounded, blend2, Part,
} from "./sculpt.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
export const QB_ORIGIN = V(0, 0.66, -0.62);     // o'rindiq ustida (chana koordinatalarida)
export const HEAD_C = V(0, 1.27, 0.035);         // bosh markazi (Qor bobo koordinatalarida)

/* ---------- tana (po'stin) shakli ---------- */
export function torsoSDF(x, y, z) {
  let d = sdEllipsoid(x, y - 0.4, z - 0.05, 0.42, 0.4, 0.39);                       // qorin
  d = smin(d, sdEllipsoid(x, y - 0.14, z - 0.05, 0.47, 0.2, 0.44), 0.12);           // o'tirgan etak
  d = smin(d, sdEllipsoid(x, y - 0.73, z + 0.02, 0.34, 0.27, 0.27), 0.14);          // ko'krak
  d = smin(d, sdCapsule(x, y, z, -0.24, 0.86, -0.03, 0.24, 0.86, -0.03, 0.135), 0.12);   // yelka
  d = smin(d, sdCapsule(x, y, z, 0, 0.86, -0.02, 0, 1.07, 0.0, 0.1), 0.08);          // bo'yin
  d = smin(d, sdEllipsoid(x, y - 0.19, z - 0.33, 0.42, 0.17, 0.3), 0.12);           // tizza ustidagi etak
  return d;
}
// tana yuzasidagi nuqta: (x, y) da old tomondagi sirt (soqol va jiyaklar uchun)
function frontZ(x, y) {
  let lo = -0.2, hi = 0.9;
  for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (torsoSDF(x, y, m) < 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// tana atrofidagi halqa (y balandlikda): markazdan radial nur bilan
function ringAt(y, a, out) {
  const dx = Math.sin(a), dz = Math.cos(a); let lo = 0, hi = 0.9;
  for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (torsoSDF(dx * m, y, 0.03 + dz * m) < 0) lo = m; else hi = m; }
  return out.set(dx * lo, y, 0.03 + dz * lo);
}

/* ---------- mo'yna: to'p-to'p momiq yuz ---------- */
const fluffy = (amp, f = 9) => (p, n) => (fbm3(p.x * f + 3, p.y * f, p.z * f) - 0.45) * amp + Math.max(0, noise3(p.x * f * 2.6, p.y * f * 2.6, p.z * f * 2.6) - 0.5) * amp * 0.8;
const furTone = (base = "#f6f4ef", shade = "#cfd6e6") => { const a = C(base), b = C(shade); return (p, n) => a.clone().lerp(b, 0.25 + 0.5 * (1 - (n.y * 0.5 + 0.5)) * 0.6 + (noise3(p.x * 30, p.y * 30, p.z * 30) - 0.5) * 0.25); };

// soqol/mo'ylov tolasi (jingalak uchli, yassi kesimli): nuqtalar + qalinlik
function lock(points, w0, d0, { curl = 0, curlDir = null, wTip = 0.15, nT = 22, nA = 10, up = null } = {}) {
  const pts = points.map((p) => p.clone());
  if (curl) {
    // uchi jingalak: oxirgi yo'nalishni aylana bo'ylab burish
    const e = pts[pts.length - 1], d = e.clone().sub(pts[pts.length - 2]).normalize();
    const ax = curlDir ? curlDir.clone().normalize() : V(1, 0, 0);
    let r = curl, p = e.clone(), dir = d.clone();
    for (let k = 1; k <= 7; k++) { dir.applyAxisAngle(ax, 0.62); r *= 0.86; p = p.clone().addScaledVector(dir, r); pts.push(p); }
  }
  const sp = curve(pts);
  const prof = (t) => Math.pow(1 - t, 0.75) * (1 - wTip) + wTip * (1 - t);
  return loft(nT, nA, sp, (t, a) => {
    const k = rounded(1, 1, 0.12, 0.1)(t) * prof(t);
    return [Math.cos(a) * w0 * k, Math.sin(a) * d0 * k * (1 + 0.25 * Math.cos(a * 2))];
  }, up ? { up } : undefined);
}

export function buildQorBobo(kit, bone, detail = 1) {
  const S = (n) => Math.max(6, Math.round(n * detail));
  const O = QB_ORIGIN, T = new THREE.Matrix4().makeTranslation(O.x, O.y, O.z);
  // suyaklar (chana koordinatalarida)
  const root = bone("qb", "sleigh", O.clone());
  const at = (v) => v.clone().add(O);
  const head = bone("qbHead", "qb", at(V(0, 1.05, -0.005)));
  const beardB = bone("qbBeard", "qbHead", at(V(0, 1.12, 0.12)));
  const lidL = bone("qbLidL", "qbHead", at(HEAD_C.clone().add(V(0.064, 0.02, 0.14))));
  const lidR = bone("qbLidR", "qbHead", at(HEAD_C.clone().add(V(-0.064, 0.02, 0.14))));
  const SH = { L: V(0.31, 0.86, -0.03), R: V(-0.31, 0.86, -0.03) }, EL = { L: V(0.48, 0.55, 0.02), R: V(-0.48, 0.56, 0.05) }, WR = { L: V(0.41, 0.36, 0.33), R: V(-0.44, 0.45, 0.33) };
  const armU = { L: bone("qbArmL", "qb", at(SH.L)), R: bone("qbArmR", "qb", at(SH.R)) };
  const armF = { L: bone("qbForeL", "qbArmL", at(EL.L)), R: bone("qbForeR", "qbArmR", at(EL.R)) };
  const staffB = bone("qbStaff", "qb", at(V(-0.47, 0.46, 0.38)));
  const parts = [];
  const add = (mat, P) => { parts.push(P); kit.add(mat, P); return P; };

  /* --- po'stin --- */
  const coatBlue = C("#2153c4"), coatDeep = C("#163c96");
  const coat = add("cloth", wrap(S(84), S(64), torsoSDF, 0, 0.46, 0.03, 1.2))
    .paint((p) => coatDeep.clone().lerp(coatBlue, sstep(0.0, 0.85, p.y)).multiplyScalar(0.92 + 0.16 * noise3(p.x * 9, p.y * 9, p.z * 9)))
    .uvs(() => ATLAS_PLAIN).rigid(root);
  // old tomondagi mo'yna yo'li (yoqadan etakkacha) va yonidagi kumush jiyaklar
  const frontLine = [];
  for (let i = 0; i <= 16; i++) { const y = mix(0.98, 0.02, i / 16); frontLine.push(V(0, y, frontZ(0, y) + 0.005)); }
  const fl = curve(frontLine);
  add("fur", loft(S(40), S(12), fl, (t, a) => [Math.cos(a) * 0.075, Math.sin(a) * 0.035 + 0.01], { up: V(0, 0, 1) }))
    .displace(fluffy(0.028, 14)).paint(furTone()).rigid(root);
  for (const s of [-1, 1]) {
    const band = [];
    for (let i = 0; i <= 16; i++) { const y = mix(0.9, 0.03, i / 16), x = s * 0.1; band.push(V(x, y, frontZ(x, y) + 0.004)); }
    const bp = curve(band);
    add("cloth", loft(S(36), 4, bp, (t, a) => [Math.cos(a) * 0.03, Math.sin(a) * 0.004], { up: V(0, 0, 1) }))
      .uvs((u, t) => [t * 9, 0.5 + 0.5 * (0.5 + 0.5 * Math.cos(u * TAU))]).paint("#ffffff").rigid(root);
  }
  // etak mo'ynasi (o'rindiqda) va yoqa
  const ringPts = (y, n, off) => { const r = []; for (let i = 0; i < n; i++) { const p = ringAt(y, (i / n) * TAU, V()); r.push(p.add(V(p.x, 0, p.z - 0.03).normalize().multiplyScalar(off))); } return r; };
  const hem = curve(ringPts(0.07, 24, 0.0), true);
  add("fur", loft(S(80), S(12), hem, (t, a) => [Math.cos(a) * 0.06, Math.sin(a) * 0.05])).displace(fluffy(0.03, 12)).paint(furTone()).rigid(root);
  const collar = curve(ringPts(0.97, 20, 0.02), true);
  add("fur", loft(S(60), S(12), collar, (t, a) => [Math.cos(a) * 0.075, Math.sin(a) * 0.06])).displace(fluffy(0.03, 12)).paint(furTone()).rigid(root);
  // kamar: kumush naqshli oq belbog'
  const belt = curve(ringPts(0.5, 28, 0.004), true);
  add("cloth", loft(S(90), 4, belt, (t, a) => [Math.cos(a) * 0.005, Math.sin(a) * 0.045]))
    .uvs((u, t) => [t * 22, 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(u * TAU))]).paint("#ffffff").rigid(root);

  /* --- oyoqlar: kigiz etik (valenki) --- */
  for (const s of [-1, 1]) {
    const leg = curve([V(s * 0.19, 0.24, 0.42), V(s * 0.2, 0.08, 0.53), V(s * 0.205, -0.13, 0.57)]);
    add("cloth", tube(S(16), S(14), leg, rounded(0.11, 0.1, 0, 0.0))).paint("#e9edf6").uvs(() => ATLAS_PLAIN).rigid(root);
    const boot = wrap(S(28), S(20), (x, y, z) => smin(sdEllipsoid(x, y + 0.16, z - 0.63, 0.1, 0.075, 0.14), sdCapsule(x, y, z, 0, -0.14, 0.57, 0, 0.0, 0.56, 0.1), 0.06), 0, -0.12, 0.6, 0.4);
    boot.apply(new THREE.Matrix4().makeTranslation(s * 0.205, 0, 0));
    add("cloth", boot).paint((p) => C("#eef1f8").lerp(C("#9fb0cf"), sstep(-0.12, -0.23, p.y))).uvs(() => ATLAS_PLAIN).rigid(root);
    const top = curve([V(s * 0.205 - 0.11, 0.02, 0.56), V(s * 0.205, 0.02, 0.67), V(s * 0.205 + 0.11, 0.02, 0.56), V(s * 0.205, 0.02, 0.45)], true);
    add("cloth", loft(S(28), 4, top, (t, a) => [Math.cos(a) * 0.004, Math.sin(a) * 0.028], { up: V(0, 1, 0) })).uvs((u, t) => [t * 5, 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(u * TAU))]).paint("#fff").rigid(root);
  }

  /* --- qo'llar: keng yengli, mo'ynali manjet, qo'lqop --- */
  for (const k of ["L", "R"]) {
    const s = k === "L" ? 1 : -1, sh = SH[k], el = EL[k], wr = WR[k];
    const arm = curve([sh.clone().add(V(-s * 0.06, 0.02, 0)), sh, el, wr]);
    const sleeve = add("cloth", tube(S(30), S(16), arm, (t) => {
      const r = t < 0.33 ? mix(0.13, 0.115, t / 0.33) : t < 0.6 ? mix(0.115, 0.108, (t - 0.33) / 0.27) : mix(0.108, 0.13, sstep(0.6, 1, t));
      return r * rounded(1, 1, 0, 0.05)(t);
    }));
    sleeve.paint((p) => coatDeep.clone().lerp(coatBlue, 0.55 + 0.35 * sstep(0.3, 0.9, p.y)).multiplyScalar(0.94 + 0.12 * noise3(p.x * 9, p.y * 9, p.z * 9))).uvs(() => ATLAS_PLAIN)
      .weights((p, u, t) => t < 0.22 ? [[root, 1 - sstep(0.06, 0.22, t)], [armU[k], sstep(0.06, 0.22, t)]] : blend2(armU[k], armF[k], 0.42, 0.6)(p, u, t));
    // manjet: galun + mo'yna halqa
    const fdir = wr.clone().sub(el).normalize();
    const cuffC = wr.clone().addScaledVector(fdir, -0.035);
    const basis = new THREE.Matrix4().lookAt(fdir, V(0, 0, 0), Math.abs(fdir.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0));   // +z → bilak yo'nalishi
    const ring = (r, off) => (t, out) => out.set(Math.cos(t * TAU) * r, Math.sin(t * TAU) * r, off).applyMatrix4(basis).add(cuffC);
    add("cloth", loft(S(40), 4, ring(0.133, -0.062), (t, a) => [Math.cos(a) * 0.004, Math.sin(a) * 0.026], { up: fdir }))
      .uvs((u, t) => [t * 7, 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(u * TAU))]).paint("#fff").rigid(armF[k]);
    add("fur", loft(S(44), S(12), ring(0.122, 0.0), (t, a) => [Math.cos(a) * 0.045, Math.sin(a) * 0.042], { up: fdir }))
      .displace(fluffy(0.02, 14)).paint(furTone()).rigid(armF[k]);
    // qo'lqop
    const hand = wrap(S(30), S(22), (x, y, z) => {
      let d = sdEllipsoid(x, y, z - 0.07, 0.07, 0.052, 0.085);
      d = smin(d, sdCapsule(x, y, z, s * 0.05, 0.01, 0.03, s * 0.085, 0.04, 0.085, 0.027), 0.03);   // bosh barmoq
      return d;
    }, 0, 0, 0.06, 0.3);
    const hm = new THREE.Matrix4().lookAt(V(0, 0, 0), fdir.clone().multiplyScalar(-1), V(0, 1, 0)).premultiply(new THREE.Matrix4().makeTranslation(wr.x, wr.y, wr.z));
    if (k === "R") hm.multiply(new THREE.Matrix4().makeRotationZ(-1.2));
    hand.apply(hm);
    add("cloth", hand).paint((p) => C("#1a46ad").multiplyScalar(0.9 + 0.2 * noise3(p.x * 20, p.y * 20, p.z * 20))).uvs(() => ATLAS_PLAIN).rigid(armF[k]);
  }

  /* --- bosh --- */
  const HC = HEAD_C;
  const hp = [];   // bosh qismlari (keyin Qor bobo koordinatalariga ko'chiriladi)
  const addH = (mat, P, b = head) => { P.rigid(b); hp.push(P); return add(mat, P); };
  const headSDF = (x, y, z) => {
    let d = sdEllipsoid(x, y, z, 0.165, 0.18, 0.158);
    d = smin(d, sdEllipsoid(x, y - 0.09, z + 0.01, 0.158, 0.16, 0.152), 0.04);                                             // kalla (qalpoq ostida)
    for (const s of [-1, 1]) d = smin(d, sdEllipsoid(x - s * 0.084, y + 0.048, z - 0.1, 0.07, 0.058, 0.058), 0.05);       // olma yonoqlar
    d = smin(d, sdEllipsoid(x, y - 0.062, z - 0.11, 0.125, 0.032, 0.05), 0.04);                                            // qosh usti
    for (const s of [-1, 1]) d = smax(d, -sdEllipsoid(x - s * 0.064, y - 0.022, z - 0.165, 0.04, 0.032, 0.032), 0.018);   // ko'z chuqurchasi
    return d;
  };
  const skinC = C("#efb899"), rosy = C("#e57a6e");
  addH("skin", wrap(S(56), S(44), headSDF, 0, 0, 0, 0.4)).paint((p) => {
    let c = skinC.clone();
    for (const s of [-1, 1]) c.lerp(rosy, 0.8 * Math.exp(-(((p.x - s * 0.09) ** 2 + (p.y + 0.05) ** 2 + (p.z - 0.11) ** 2) / 0.0024)));
    return c;
  });
  // burun: katta, yumaloq, qizg'ish
  addH("skin", wrap(S(32), S(24), (x, y, z) => smin(sdEllipsoid(x, y + 0.022, z - 0.192, 0.058, 0.052, 0.05), sdCapsule(x, y, z, 0, 0.04, 0.15, 0, -0.005, 0.19, 0.022), 0.03), 0, -0.012, 0.18, 0.2))
    .paint((p) => C("#eb9783").lerp(C("#dc6257"), sstep(0.18, 0.24, p.z) * 0.8));
  // ko'zlar: oq, ko'k qorachiq, qora gavhar (yaltiroq), qovoqlar
  for (const s of [-1, 1]) {
    const ec = V(s * 0.064, 0.02, 0.14), look = V(s * 0.1, 0.03, 1).normalize();
    const er = 0.031;
    const eyeM = new THREE.Matrix4().lookAt(look, V(0, 0, 0), V(0, 1, 0)).setPosition(ec);    // +z → qarash yo'nalishi
    const cap = (r, maxA, col) => {
      const P = loft(S(10), S(18), (t, out) => out.set(0, 0, Math.cos(t * maxA) * r), (t, a) => [Math.cos(a) * Math.sin(t * maxA) * r, Math.sin(a) * Math.sin(t * maxA) * r]);
      return addH("gloss", P.apply(eyeM).paint(col));
    };
    cap(er, Math.PI, "#f6f2ec");
    cap(er * 1.012, 0.6, "#4f86c6");
    cap(er * 1.016, 0.44, "#2a5a96");
    cap(er * 1.022, 0.27, "#06080d");
    // yaltiroq nuqta (multfilmdagidek "jonli" ko'z)
    const hl = V(-0.32, 0.38, 1).normalize().multiplyScalar(er * 1.03).applyMatrix4(eyeM);
    addH("glow", wrap(8, 6, (x, y, z) => Math.hypot(x - hl.x, y - hl.y, z - hl.z) - er * 0.2, hl.x, hl.y, hl.z, er * 0.4).paint("#f4f8ff"));
    // qovoqlar: yuqorisi ko'zni biroz yopib turadi ("kulib turgan" mehribon ko'z), pastki — yonoq ko'targan
    const shell = (phMax, flipY, tilt, b) => {
      const R = er * 1.14;
      const P = loft(S(12), S(22), (t, out) => out.set(0, flipY * Math.cos(t * phMax) * R, 0), (t, a) => [Math.cos(a) * Math.sin(t * phMax) * R, Math.sin(a) * Math.sin(t * phMax) * R], { up: V(0, 0, 1) });
      P.apply(new THREE.Matrix4().makeRotationX(tilt)).apply(new THREE.Matrix4().makeTranslation(ec.x, ec.y, ec.z));
      P.paint(() => skinC.clone().lerp(rosy, 0.25));
      return addH("skin", P, b);
    };
    shell(1.04, 1, 0.1, s > 0 ? lidL : lidR);
    shell(0.92, -1, -0.22, head);
  }
  // qoshlar: qalin, yuqoriga qayrilgan
  const white = C("#f1f2f5"), whiteSh = C("#bfcadc");
  const hairPaint = (k0 = 0) => (p, n, u, t) => white.clone().lerp(whiteSh, Math.max(0, 0.55 - t * 0.6 + k0) * 0.7 + (noise3(p.x * 40, p.y * 40, p.z * 40) - 0.5) * 0.18);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const y0 = 0.07 + i * 0.009, z0 = 0.162 - i * 0.012;
    const pts = [V(s * (0.016 + i * 0.01), y0 + 0.008, z0), V(s * 0.058, y0 + 0.022, z0 + 0.012), V(s * 0.105, y0 + 0.014 - i * 0.003, z0 - 0.016), V(s * 0.14, y0 - 0.012 - i * 0.006, z0 - 0.05)];
    addH("fur", lock(pts, 0.032 - i * 0.005, 0.022, { curl: 0.012, curlDir: V(0, 0, -s), wTip: 0.3, nT: S(14), nA: S(8) })).displace(fluffy(0.005, 44)).paint(hairPaint(-0.2));
  }
  // mo'ylov: burun ostidan ikki tomonga, uchi yuqoriga jingalak
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const dz = -i * 0.012, dy = -i * 0.015;
    const pts = [V(s * 0.012, -0.058 + dy, 0.205 + dz), V(s * 0.075, -0.09 + dy, 0.192 + dz), V(s * 0.145, -0.11 + dy * 1.4, 0.14 + dz), V(s * (0.2 - i * 0.012), -0.085 + dy, 0.075 + dz)];
    addH("fur", lock(pts, 0.05 - i * 0.009, 0.03 - i * 0.004, { curl: 0.018 - i * 0.003, curlDir: V(0, 0, s), wTip: 0.3, nT: S(18), nA: S(10) })).displace(fluffy(0.006, 40)).paint(hairPaint(-0.1));
  }
  // soch: qalpoq ostidan yelkaga tushadigan bitta momiq hajm, pastki cheti jingalak
  {
    const hairSDF = (x, y, z) => {
      let d = sdEllipsoid(x, y + 0.1, z + 0.07, 0.185, 0.2, 0.15);
      for (const s of [-1, 1]) d = smin(d, sdEllipsoid(x - s * 0.15, y + 0.11, z + 0.01, 0.058, 0.16, 0.09), 0.06);
      d = smin(d, sdEllipsoid(x, y + 0.25, z + 0.1, 0.19, 0.1, 0.12), 0.08);
      return smax(d, z - 0.05, 0.05);
    };
    const clumpH = (p) => Math.sqrt(Math.abs(Math.sin(Math.atan2(p.x, p.z + 0.05) * 9 + 0.6 * Math.sin(p.y * 9))));
    const hair = wrap(S(48), S(36), hairSDF, 0, -0.1, -0.05, 0.5);
    hair.displace((p) => (clumpH(p) - 0.65) * 0.012 * sstep(0.08, -0.05, p.y) + (fbm3(p.x * 20, p.y * 20, p.z * 20) - 0.5) * 0.008);
    addH("fur", hair).paint((p) => white.clone().lerp(whiteSh, (1 - clumpH(p)) * 0.45 + sstep(0.0, -0.3, p.y) * 0.15));
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i - 3) * 0.36, dx = Math.sin(a), dz = Math.cos(a);
      const surf = (y) => { let lo = 0.05, hi = 0.5; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (hairSDF(dx * m, y, -0.05 + dz * m) < 0) lo = m; else hi = m; } return V(dx * (lo + 0.004), y, -0.05 + dz * (lo + 0.004)); };
      const pts = [surf(-0.12), surf(-0.2), surf(-0.27), surf(-0.31).add(V(0, -0.02, 0))];
      const sd = i < 3 ? -1 : i > 3 ? 1 : (rand() > 0.5 ? 1 : -1);
      addH("fur", lock(pts, 0.045, 0.026, { curl: 0.03, curlDir: V(dx, 0, dz).multiplyScalar(sd), wTip: 0.4, nT: S(18), nA: S(8), up: V(dx, 0, dz) })).paint(hairPaint(0.0));
    }
  }
  // qalpoq: baxmal gumbaz + kumush galun + qalin mo'yna halqa + kumush qor parchasi
  const hat = loft(S(16), S(48), (t, out) => out.set(0, mix(0.15, 0.44, t), -0.01), (t, a) => { const r = 0.186 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.4))) * (1 + 0.05 * Math.sin(t * Math.PI)); return [Math.cos(a) * r, Math.sin(a) * r]; }, { up: V(0, 0, 1) });
  addH("cloth", hat).paint((p) => coatDeep.clone().lerp(coatBlue, 0.4 + 0.6 * sstep(0.1, 0.32, p.y))).uvs(() => ATLAS_PLAIN);
  const hatBand = (t, out) => out.set(Math.sin(t * TAU) * 0.19, 0.215, Math.cos(t * TAU) * 0.19 - 0.01);
  addH("cloth", loft(S(60), 4, hatBand, (t, a) => [Math.cos(a) * 0.004, Math.sin(a) * 0.03])).uvs((u, t) => [t * 10, 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(u * TAU))]).paint("#fff");
  const furBand = (t, out) => out.set(Math.sin(t * TAU) * 0.18, 0.15, Math.cos(t * TAU) * 0.18 - 0.008);
  addH("fur", loft(S(72), S(14), furBand, (t, a) => [Math.cos(a) * 0.058, Math.sin(a) * 0.048])).displace(fluffy(0.026, 13)).paint(furTone());
  {
    const sh = new THREE.Shape(); for (let i = 0; i < 12; i++) { const a = Math.PI / 2 + (i * Math.PI) / 6, r = i % 2 ? 0.018 : 0.045; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
    const P = fromGeo(g); P.apply(new THREE.Matrix4().makeRotationX(-0.5).setPosition(0, 0.285, 0.166));
    addH("metal", P.paint("#e8eefc"));
  }
  // soqol: bitta katta hajm (tutam-tutam o'yiqlar bilan) + chetida va uchida jingalak tutamlar
  const beardParts = [];
  const bodyFront = (y) => frontZ(0, Math.max(0.3, HC.y + y)) - HC.z;                 // tana old yuzasi (bosh koordinatalarida)
  const lean = (y) => bodyFront(y) + 0.085 * Math.exp(-(((y + 0.3) / 0.1) ** 2));      // yoqa mo'ynasi ustidan oshib tushadi
  // [x, y, z, rx, ry, rz]
  const BB = [
    [0, -0.15, 0.075, 0.175, 0.12, 0.115],                       // iyak
    [0.125, -0.06, 0.035, 0.065, 0.11, 0.08], [-0.125, -0.06, 0.035, 0.065, 0.11, 0.08],   // chakka
    [0, -0.31, lean(-0.31) + 0.02, 0.2, 0.13, 0.085],            // yoqa ustida
    [0, -0.47, lean(-0.47) + 0.03, 0.18, 0.14, 0.075],           // ko'krak
    [0, -0.6, lean(-0.6) + 0.04, 0.14, 0.11, 0.066],             // pastki qism
  ];
  // uchi: uchta yumaloq "til" (to'lqinli pastki chet)
  const LOBES = [[-0.078, -0.68, 0.052, 0.09], [0.078, -0.68, 0.052, 0.09], [0, -0.76, 0.058, 0.1]].map(([x, y, rx, ry]) => [x, y, lean(y) + 0.04, rx, ry, 0.052]);
  const BBf = BB.flat(), LOf = LOBES.flat();      // tekis massiv: tez hisoblash uchun
  const beardSDF = (x, y, z) => {
    let d = 1e9, l = 1e9;
    for (let k = 0; k < BBf.length; k += 6) d = smin(d, sdEllipsoid(x - BBf[k], y - BBf[k + 1], z - BBf[k + 2], BBf[k + 3], BBf[k + 4], BBf[k + 5]), 0.09);
    for (let k = 0; k < LOf.length; k += 6) l = smin(l, sdEllipsoid(x - LOf[k], y - LOf[k + 1], z - LOf[k + 2], LOf[k + 3], LOf[k + 4], LOf[k + 5]), 0.035);
    return smin(d, l, 0.05);
  };
  const zLow = lean(-0.62) - 0.12, zAxis = (y) => mix(0.0, zLow, sstep(-0.1, -0.62, y));
  const clump = (p) => { const ph = Math.atan2(p.x, p.z - zAxis(p.y) + 0.12); return Math.pow(Math.abs(Math.sin(ph * 11 + 0.5 * Math.sin(p.y * 4.5) + 0.4 + 0.35 * noise3(p.x * 9, p.y * 3, 1.7))), 0.6); };
  {
    const mass = wrap(S(110), S(70), beardSDF, 0, -0.38, 0.16, 0.8);
    mass.displace((p, n) => (clump(p) - 0.7) * 0.012 * sstep(-0.08, -0.2, p.y) * Math.max(0, n.z * 0.7 + 0.3) + (fbm3(p.x * 30, p.y * 30, p.z * 30) - 0.5) * 0.004);
    beardParts.push(addH("fur", mass).paint((p) => white.clone().lerp(whiteSh, (1 - clump(p)) * 0.7 * sstep(-0.08, -0.2, p.y) + sstep(-0.45, -0.8, p.y) * 0.1)));
  }
  // soqol og'irliklari: yuqorisi boshga, pasti tebranadigan soqol suyagiga
  for (const P of beardParts) P.weights((p) => { const w = sstep(-0.12, -0.32, p.y); return [[head, 1 - w], [beardB, w]]; });
  // bosh qismlarini Qor bobo koordinatalariga ko'chirish
  const hm = new THREE.Matrix4().makeTranslation(HC.x, HC.y, HC.z);
  for (const P of hp) P.apply(hm);

  /* --- sehrli hassa: burama kumush dasta, muz yulduzli halqa --- */
  const staffParts = [];
  const silver = (p) => C("#dfe8f8").lerp(C("#9fb4d8"), 0.3 + 0.3 * Math.sin(p.y * 40));
  staffParts.push(add("metal", tube(S(40), S(10), curve([V(0, -0.72, 0), V(0, 0.2, 0), V(0, 1.18, 0)]), (t) => mix(0.028, 0.022, t) * rounded(1, 1, 0.01, 0.0)(t))).paint(silver));
  const hel = []; for (let i = 0; i <= 60; i++) { const t = i / 60, y = mix(-0.6, 1.1, t), a = t * 26; hel.push(V(Math.cos(a) * 0.027, y, Math.sin(a) * 0.027)); }
  staffParts.push(add("metal", tube(S(160), 6, curve(hel), () => 0.008)).paint("#e9b955"));
  for (const y of [-0.66, 0.0, 0.55, 1.12]) staffParts.push(add("metal", tube(S(24), S(10), (t, out) => out.set(Math.cos(t * TAU) * 0.036, y, Math.sin(t * TAU) * 0.036), () => 0.011)).paint("#f1c766"));
  const top = (t, out) => out.set(Math.sin(t * TAU) * 0.13, 1.31 + Math.cos(t * TAU) * 0.13, 0);
  staffParts.push(add("metal", tube(S(56), S(10), top, () => 0.014)).paint("#e9eef9"));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, p0 = V(Math.sin(a) * 0.14, 1.31 + Math.cos(a) * 0.14, 0);
    staffParts.push(add("metal", wrap(10, 8, (x, y, z) => Math.hypot(x - p0.x, y - p0.y, z) - 0.016, p0.x, p0.y, 0, 0.05)).paint("#f1c766"));
  }
  const sm = new THREE.Matrix4().makeTranslation(-0.47, 0.46, 0.38);
  for (const P of staffParts) P.apply(sm).rigid(staffB);

  // hammasi chana koordinatalariga
  for (const P of parts) P.apply(T);
  return {
    root, head, beard: beardB, lidL, lidR, armU, armF, staff: staffB,
    crystalAt: V(0, 1.31, 0),   // hassa suyagiga nisbatan
    // yumshoq soya uchun sharlar (chana koordinatalarida)
    occluders: [
      [0, 0.4, 0.05, 0.4], [0, 0.73, -0.02, 0.3], [0, 0.19, 0.33, 0.25],
      [HC.x, HC.y, HC.z, 0.17], [HC.x, HC.y - 0.3, HC.z + 0.12, 0.16],
      [0.45, 0.48, 0.12, 0.1], [-0.45, 0.48, 0.12, 0.1],
    ].map(([x, y, z, r]) => [x + O.x, y + O.y, z + O.z, r]),
    parts,
  };
}

function fromGeo(g) {
  const gi = g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]);
  const P = new Part(gi.attributes.position.count, Uint32Array.from(gi.index.array));
  P.pos.set(gi.attributes.position.array); P.nrm.set(gi.attributes.normal.array);
  return P;
}
