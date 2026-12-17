// Elf: Qor boboning kichik yordamchisi (o'ziga xos dizayn, hech qaysi filmdan olinmagan).
// Kodda "haykaltaroshlik" bilan yasaladi: yumaloq yuzli bola, uchli quloqlar, tishli yoqali kalta to'n,
// yo'l-yo'l paypoq, uchi jingalak tufli, uzun shapka. Bitta andoza yasaladi, 34 ta elf GPU'da undan
// nusxa olinadi (instancing): har birining kiyim, soch, teri va ko'z rangi hamda qo'shimchalari
// (shapka turi, soch turmagi, ko'zoynak, soqol, sharf, sovg'a yoki fonus) alohida.
import * as THREE from "three";
import { TAU, sstep, mix, fbm3, noise3, sdEllipsoid, sdCapsule, smin, smax, loft, tube, curve, wrap, rounded, grid, ell, bakeAO } from "./sculpt.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const tri = (x) => { const f = x - Math.floor(x); return 1 - Math.abs(f * 2 - 1); };   // 0 → 1 → 0 uchburchak to'lqin
const _p = new THREE.Vector3(), _d = new THREE.Vector3();

// Palitra uyalari: verteks rangi shu uyaning (har bir elf uchun alohida) rangiga ko'paytiriladi; 0 — rang o'zgarmas
export const SLOT = { fixed: 0, main: 1, accent: 2, hair: 3, skin: 4, shoe: 5, hand: 6, scarf: 7, iris: 8, gift: 9, ribbon: 10 };
export const N_SLOTS = 10;
// Qo'shimchalar: har biri bitta bit. Elfda yoqilmagan qism GPU'da yashiriladi (chizilmaydi)
export const VAR = { hairShort: 1, hairLong: 2, hatLong: 3, hatPom: 4, glasses: 5, beard: 6, scarf: 7, gift: 8, lantern: 9 };

export const HEAD_C = V(0, 0.862, 0.012);           // bosh markazi (elf koordinatalarida: y — yuqoriga, z — oldinga)
const H = (x, y, z) => [HEAD_C.x + x, HEAD_C.y + y, HEAD_C.z + z];
const EYE_C = (s) => V(s * 0.039, 0.004, 0.087);      // ko'z markazi (bosh koordinatalarida)
const EYE_R = 0.0205;
// shapka: tagi boshga qiya kiyilgan (peshonada balandroq), uchi orqaga egilib osilib turadi
const HAT_TILT = 0.31, HAT_C = V(0, 0.04, -0.012), HAT_RX = 0.118, HAT_RZ = 0.121;
const HAT_T0 = V(0, Math.cos(HAT_TILT), -Math.sin(HAT_TILT));
const hatPts = (pts) => pts.map(([x, y, z]) => V(x, y + HAT_C.y, z + HAT_C.z));      // shapka tagi markaziga nisbatan
const LONG_HAT = hatPts([[0, 0, 0], [0, 0.095, -0.0305], [0.012, 0.18, -0.08], [0.042, 0.228, -0.16], [0.072, 0.216, -0.238], [0.092, 0.158, -0.286], [0.1, 0.088, -0.3]]);
const POM_HAT = hatPts([[0, 0, 0], [0, 0.095, -0.0305], [0.006, 0.18, -0.074], [0.02, 0.232, -0.14], [0.03, 0.248, -0.193]]);

// Suyaklar: [nom, ota, tinch holatdagi joyi (elf koordinatalarida, oyoq ostida — 0)]
export const ELF_BONES = [
  ["root", null, [0, 0, 0]],
  ["pelvis", "root", [0, 0.5, 0]], ["spine", "pelvis", [0, 0.575, -0.004]], ["chest", "spine", [0, 0.645, -0.008]],
  ["neck", "chest", [0, 0.722, -0.008]], ["head", "neck", [0, 0.775, 0.0]],
  ["lidL", "head", H(0.039, 0.004, 0.087)], ["lidR", "head", H(-0.039, 0.004, 0.087)],
  ["hat1", "head", H(0, 0.135, -0.0425)], ["hat2", "hat1", H(0.042, 0.268, -0.172)], ["hat3", "hat2", H(0.092, 0.198, -0.298)],
  ["braidL", "head", H(0.09, -0.04, -0.05)], ["braidR", "head", H(-0.09, -0.04, -0.05)],
  ["armL", "chest", [0.125, 0.672, -0.012]], ["foreL", "armL", [0.158, 0.535, -0.016]], ["handL", "foreL", [0.176, 0.405, -0.006]],
  ["armR", "chest", [-0.125, 0.672, -0.012]], ["foreR", "armR", [-0.158, 0.535, -0.016]], ["handR", "foreR", [-0.176, 0.405, -0.006]],
  ["thighL", "pelvis", [0.066, 0.47, 0]], ["shinL", "thighL", [0.066, 0.272, 0]], ["footL", "shinL", [0.066, 0.075, 0]], ["toeL", "footL", [0.066, 0.02, 0.078]],
  ["thighR", "pelvis", [-0.066, 0.47, 0]], ["shinR", "thighR", [-0.066, 0.272, 0]], ["footR", "shinR", [-0.066, 0.075, 0]], ["toeR", "footR", [-0.066, 0.02, 0.078]],
  ["gift", "chest", [0, 0.555, 0.165]],
  ["lant", "handR", [-0.18, 0.37, 0.0]],
];
export const BI = Object.fromEntries(ELF_BONES.map(([n], i) => [n, i]));
const REST = ELF_BONES.map(([, , p]) => V(...p));

/* ---------- shakllar (SDF) ---------- */
const HEM_N = 9;
const hemY = (x, z) => 0.352 + 0.04 * tri((Math.atan2(x, z) / TAU) * HEM_N);
// kalta to'n: yumaloq qorin, ko'krak, yelkalar, pastga kengayadigan etak, etak cheti tishli
export function tunicSDF(x, y, z) {
  let d = sdEllipsoid(x, y - 0.53, z - 0.012, 0.122, 0.112, 0.104);
  d = smin(d, sdEllipsoid(x, y - 0.628, z + 0.004, 0.11, 0.075, 0.086), 0.07);
  d = smin(d, sdCapsule(x, y, z, -0.098, 0.672, -0.012, 0.098, 0.672, -0.012, 0.04), 0.06);
  d = smin(d, sdCapsule(x, y, z * 1.12, 0, 0.53, 0, 0, 0.385, 0, 0.1, 0.15) / 1.12, 0.05);
  d = smax(d, hemY(x, z) - y, 0.008);
  return smax(d, y - 0.715, 0.02);
}
// bosh: katta kalla, yumaloq yonoqlar, kichkina iyak, uchi ko'tarilgan kichik burun
function headSDF(x, y, z) {
  let d = sdEllipsoid(x, y - 0.018, z + 0.012, 0.11, 0.116, 0.114);
  d = smin(d, sdEllipsoid(x, y + 0.026, z - 0.02, 0.087, 0.086, 0.094), 0.045);
  d = smin(d, sdEllipsoid(x - 0.045, y + 0.036, z - 0.056, 0.04, 0.034, 0.04), 0.035);
  d = smin(d, sdEllipsoid(x + 0.045, y + 0.036, z - 0.056, 0.04, 0.034, 0.04), 0.035);
  d = smin(d, sdEllipsoid(x, y + 0.076, z - 0.05, 0.034, 0.028, 0.034), 0.03);
  d = smin(d, sdEllipsoid(x, y - 0.03, z - 0.078, 0.07, 0.02, 0.03), 0.03);
  d = smax(d, -sdEllipsoid(x - 0.039, y - 0.004, z - 0.1, 0.024, 0.019, 0.016), 0.01);
  d = smax(d, -sdEllipsoid(x + 0.039, y - 0.004, z - 0.1, 0.024, 0.019, 0.016), 0.01);
  d = smin(d, sdCapsule(x, y, z, 0, 0.004, 0.098, 0, -0.013, 0.111, 0.0078), 0.012);
  d = smin(d, sdEllipsoid(x, y + 0.019, z - 0.113, 0.016, 0.014, 0.015), 0.01);
  d = smin(d, sdEllipsoid(x - 0.011, y + 0.026, z - 0.104, 0.009, 0.0075, 0.008), 0.006);
  d = smin(d, sdEllipsoid(x + 0.011, y + 0.026, z - 0.104, 0.009, 0.0075, 0.008), 0.006);
  return d;
}
// nur bo'yicha sirtgacha masofa (yoqa, kamar, qosh va og'iz chizig'ini sirtga yopishtirish uchun)
function hit(sdf, o, dir, rMax) {
  let lo = 0, hi = rMax;
  for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (sdf(o.x + dir.x * m, o.y + dir.y * m, o.z + dir.z * m) < 0) lo = m; else hi = m; }
  return lo;
}
const onFace = (x, y, lift = 0.0015) => { const z = hit((a, b, c) => -headSDF(a, b, c), V(x, y, 0.3), V(0, 0, -1), 0.3); return V(x, y, 0.3 - z + lift); };
const fluffy = (amp, f = 9) => (p) => (fbm3(p.x * f + 3, p.y * f, p.z * f) - 0.45) * amp + Math.max(0, noise3(p.x * f * 2.6, p.y * f * 2.6, p.z * f * 2.6) - 0.5) * amp * 0.8;
const keys = (K) => (t) => {
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return mix(K[i - 1][1], K[i][1], sstep(K[i - 1][0], K[i][0], t));
  return K[K.length - 1][1];
};
// sferik qopqoq (ko'z qismlari, qovoqlar): +z o'qi atrofida
const cap = (nT, nA, r, maxA) => loft(nT, nA, (t, out) => out.set(0, 0, Math.cos(t * maxA) * r), (t, a) => [Math.cos(a) * Math.sin(t * maxA) * r, Math.sin(a) * Math.sin(t * maxA) * r]);

/* ---------- andoza ---------- */
export function buildElfTemplate(detail = 1) {
  const S = (n) => Math.max(5, Math.round(n * detail));
  const parts = {};
  // mat — material, slot — palitra uyasi, grp — qo'shimcha (0 — doim bor)
  const add = (mat, P, slot = SLOT.fixed, grp = 0) => { P.slot = new Float32Array(P.n).fill(slot); P.grp = grp; (parts[mat] ||= []).push(P); return P; };
  const slots = (P, fn) => { for (let i = 0; i < P.n; i++) { _p.fromArray(P.pos, i * 3); P.slot[i] = fn(_p, P.par[i * 2], P.par[i * 2 + 1]); } return P; };
  const head = [];   // bosh koordinatalarida yasalgan qismlar (oxirida ko'chiriladi)
  const addH = (mat, P, slot, grp = 0, bone = BI.head) => { if (bone != null) P.rigid(bone); head.push(P); return add(mat, P, slot, grp); };
  const fabric = (k = 0.12, f = 26) => (p) => { const n = 0.94 + k * (noise3(p.x * f, p.y * f, p.z * f) - 0.5) + 0.05 * (fbm3(p.x * 9, p.y * 9, p.z * 9) - 0.5); return [n, n, n]; };

  /* --- kalta to'n --- */
  const tunic = add("cloth", wrap(S(52), S(40), tunicSDF, 0, 0.54, 0, 0.45), SLOT.main);
  // etakda yumshoq burmalar (tishlarga qarab yig'iladi)
  tunic.displace((p) => 0.0035 * Math.cos((Math.atan2(p.x, p.z) / TAU) * HEM_N * TAU) * sstep(0.5, 0.39, p.y) * sstep(0.33, 0.37, p.y));
  tunic.paint(fabric());
  tunic.weights((p) => {
    const up = sstep(0.56, 0.63, p.y), mid = sstep(0.5, 0.56, p.y);
    const w = [[BI.pelvis, 1 - mid], [BI.spine, mid * (1 - up)], [BI.chest, up]];
    const low = sstep(0.47, 0.36, p.y) * 0.36;
    if (low > 0) { const l = sstep(-0.03, 0.05, p.x) * low, r = sstep(0.03, -0.05, p.x) * low; w.push([BI.thighL, l], [BI.thighR, r]); w[0][1] *= 1 - Math.max(l, r); }
    const al = sstep(0.075, 0.125, p.x) * sstep(0.6, 0.66, p.y) * 0.55, ar = sstep(-0.075, -0.125, p.x) * sstep(0.6, 0.66, p.y) * 0.55;
    if (al > 0) w.push([BI.armL, al]); if (ar > 0) w.push([BI.armR, ar]);
    return w;
  });

  /* --- tishli yoqa: yelka va ko'krakka yopishib yotadi --- */
  const CC = V(0, 0.615, -0.006), COL_N = 8;
  const colLen = (u) => 0.5 + 0.47 * (1 - tri(u * COL_N));
  const colDir = (u, ph, out) => out.set(Math.sin(ph) * Math.sin(u * TAU), Math.cos(ph), Math.sin(ph) * Math.cos(u * TAU));
  const collarAt = (u, v, out) => { const ph = 0.5 + v * colLen(u); colDir(u, ph, _d); return out.copy(CC).addScaledVector(_d, hit(tunicSDF, CC, _d, 0.4) + 0.006 + 0.004 * v); };
  const collar = add("cloth", grid(S(72), S(6), (u, v, out) => collarAt(u, v, out)), SLOT.accent);
  collar.paint((p, n, u, v) => { const k = (0.9 + 0.1 * v) * fabric(0.1)(p)[0]; return [k, k, k]; });
  const collarW = (p) => { const al = sstep(0.1, 0.15, p.x) * 0.6, ar = sstep(-0.1, -0.15, p.x) * 0.6; return [[BI.chest, 1], [BI.armL, al], [BI.armR, ar]]; };
  collar.weights(collarW);
  { const rim = []; for (let i = 0; i < COL_N * 10; i++) rim.push(collarAt(i / (COL_N * 10), 1, V()));
    add("cloth", tube(S(96), 4, curve(rim, true), () => 0.0042), SLOT.accent).paint([0.86, 0.86, 0.86]).weights(collarW); }

  /* --- kamar va oltin to'qa --- */
  const BELT_Y = 0.5, beltO = V(0, BELT_Y, 0.006), beltPts = [];
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; _d.set(Math.sin(a), 0, Math.cos(a)); beltPts.push(beltO.clone().addScaledVector(_d, hit(tunicSDF, beltO, _d, 0.3) + 0.003)); }
  const beltSec = ell(0.0055, 0.016, 0.016, 0, 4);
  add("cloth", loft(S(64), 6, curve(beltPts, true), (t, a) => beltSec(a), { up: V(0, 1, 0) }))
    .paint((p) => C("#3d2618").multiplyScalar(0.85 + 0.3 * noise3(p.x * 60, p.y * 60, p.z * 60))).weights(() => [[BI.pelvis, 0.6], [BI.spine, 0.4]]);
  {
    const fz = beltO.z + hit(tunicSDF, beltO, V(0, 0, 1), 0.3) + 0.011, pts = [];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, c = Math.cos(a), s = Math.sin(a); pts.push(V(Math.sign(c) * Math.pow(Math.abs(c), 0.45) * 0.019, BELT_Y + Math.sign(s) * Math.pow(Math.abs(s), 0.45) * 0.016, fz)); }
    add("metal", tube(S(28), 4, curve(pts, true), () => 0.0038)).paint("#f0c45c").weights(() => [[BI.pelvis, 0.6], [BI.spine, 0.4]]);
    add("metal", tube(6, 5, curve([V(0, BELT_Y, fz), V(0.012, BELT_Y, fz + 0.002)]), rounded(0.0026, 0.0026, 0.2, 0.2))).paint("#d9a93a").weights(() => [[BI.pelvis, 0.6], [BI.spine, 0.4]]);
  }

  /* --- bo'yin --- */
  add("skin", tube(S(8), S(12), curve([V(0, 0.64, -0.008), V(0, 0.72, -0.005), V(0, 0.81, 0.004)]), () => 0.036), SLOT.skin)
    .paint([0.93, 0.9, 0.9]).weights((p, u, t) => [[BI.chest, 1 - sstep(0.2, 0.55, t)], [BI.neck, sstep(0.2, 0.55, t) * (1 - sstep(0.7, 0.95, t))], [BI.head, sstep(0.7, 0.95, t)]]);

  /* --- yenglar, manjetlar, qo'llar --- */
  for (const [k, s] of [["L", 1], ["R", -1]]) {
    const sh = REST[BI["arm" + k]], el = REST[BI["fore" + k]], wr = REST[BI["hand" + k]];
    const fdir = wr.clone().sub(el).normalize();
    const sleeve = add("cloth", tube(S(22), S(12), curve([sh.clone().add(V(-s * 0.045, 0.012, 0)), sh, el, wr.clone().addScaledVector(fdir, 0.004)]),
      (t) => keys([[0, 0.044], [0.28, 0.041], [0.56, 0.031], [0.82, 0.029], [1, 0.033]])(t) * rounded(1, 1, 0, 0.04)(t)), SLOT.main);
    sleeve.paint(fabric()).weights((p, u, t) => t < 0.24
      ? [[BI.chest, 1 - sstep(0.08, 0.24, t)], [BI["arm" + k], sstep(0.08, 0.24, t)]]
      : [[BI["arm" + k], 1 - sstep(0.46, 0.62, t)], [BI["fore" + k], sstep(0.46, 0.62, t)]]);
    // manjet: o'ralgan jiyak
    const cc = wr.clone().addScaledVector(fdir, -0.012), basis = new THREE.Matrix4().lookAt(fdir, V(0, 0, 0), V(1, 0, 0));
    add("cloth", loft(S(24), S(5), (t, out) => out.set(Math.cos(t * TAU) * 0.032, Math.sin(t * TAU) * 0.032, 0).applyMatrix4(basis).add(cc), (t, a) => [Math.cos(a) * 0.0075, Math.sin(a) * 0.012], { up: fdir }), SLOT.accent)
      .paint(fabric(0.1)).rigid(BI["fore" + k]);
    // qo'l (yoki qo'lqop): kaft, bir-biriga tegib turgan barmoqlar, alohida bosh barmoq
    const handSDF = (x, y, z) => {
      let d = sdEllipsoid(x, y + 0.03, z - 0.002, 0.0135, 0.032, 0.026);
      for (const [zf, len] of [[0.016, 0.026], [0.0055, 0.03], [-0.005, 0.029], [-0.0155, 0.024]]) d = smin(d, sdCapsule(x, y, z, -0.001, -0.052, zf, -0.007, -0.052 - len, zf + 0.001, 0.0071), 0.007);
      return smin(d, sdCapsule(x, y, z, -0.004, -0.018, 0.02, -0.013, -0.045, 0.033, 0.0076), 0.01);
    };
    const hand = wrap(S(18), S(14), handSDF, -0.002, -0.045, 0.003, 0.09);
    // kaft tananing yon tomoniga qaragan; bilak yo'nalishiga burilgan
    const hm = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), fdir));
    if (s < 0) hm.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    hm.premultiply(new THREE.Matrix4().makeTranslation(wr.x, wr.y, wr.z));
    hand.apply(hm);
    add("skin", hand, SLOT.hand).paint((p) => { const k = 0.95 + 0.08 * noise3(p.x * 80, p.y * 80, p.z * 80); return [k, k * 0.97, k * 0.96]; })
      .weights((p) => { const w = sstep(wr.y + 0.004, wr.y - 0.012, p.y); return [[BI["fore" + k], 1 - w], [BI["hand" + k], w]]; });
  }

  /* --- oyoqlar: yo'l-yo'l paypoq --- */
  for (const [k, s] of [["L", 1], ["R", -1]]) {
    const x = s * 0.066;
    const leg = add("cloth", tube(S(38), S(10), curve([V(x, 0.5, 0), V(x, 0.47, 0), V(x * 1.01, 0.37, 0.004), V(x, 0.272, 0.006), V(x * 0.99, 0.17, -0.003), V(x, 0.075, 0), V(x, 0.05, 0)]),
      keys([[0, 0.05], [0.2, 0.047], [0.46, 0.035], [0.62, 0.039], [0.82, 0.032], [1, 0.03]])), SLOT.accent);
    leg.paint(fabric(0.08, 40));
    slots(leg, (p, u, t) => (Math.sin(p.y * 92) > 0 ? SLOT.accent : SLOT.fixed));
    for (let i = 0; i < leg.n; i++) if (leg.slot[i] === SLOT.fixed) { leg.col[i * 3] *= 0.97; leg.col[i * 3 + 1] *= 0.96; leg.col[i * 3 + 2] *= 0.93; }
    leg.weights((p, u, t) => {
      const wp = 1 - sstep(0.03, 0.1, t), wk = sstep(0.44, 0.56, t), wf = sstep(0.93, 1, t);
      return [[BI.pelvis, wp * 0.6], [BI["thigh" + k], (1 - wk) * (1 - wp * 0.6)], [BI["shin" + k], wk * (1 - wf)], [BI["foot" + k], wk * wf]];
    });

    /* --- uchi jingalak tufli --- */
    const shoeSDF = (px, y, z) => {
      const xx = px - x;
      let d = sdEllipsoid(xx, y - 0.04, z + 0.016, 0.038, 0.04, 0.046);
      d = smin(d, sdEllipsoid(xx, y - 0.034, z - 0.038, 0.041, 0.033, 0.072), 0.03);
      d = smin(d, sdCapsule(xx, y, z, 0, 0.06, -0.006, 0, 0.098, -0.004, 0.034), 0.02);
      return smax(d, -y + 0.002, 0.008);
    };
    const shoe = add("cloth", wrap(S(22), S(16), shoeSDF, x, 0.045, 0.012, 0.2), SLOT.shoe);
    shoe.paint((p) => { const k = (0.92 + 0.1 * noise3(p.x * 50, p.y * 50, p.z * 50)) * (p.y < 0.008 ? 0.55 : 1); return [k, k, k]; })
      .weights((p) => { const w = sstep(0.045, 0.085, p.z); return [[BI["foot" + k], 1 - w], [BI["toe" + k], w]]; });
    const curl = curve([V(x, 0.03, 0.07), V(x, 0.032, 0.115), V(x, 0.046, 0.152), V(x, 0.074, 0.168), V(x, 0.098, 0.158), V(x, 0.104, 0.138), V(x, 0.094, 0.126)]);
    add("cloth", tube(S(16), S(8), curl, (t) => mix(0.03, 0.006, Math.pow(t, 0.7)) * rounded(1, 1, 0, 0.06)(t)), SLOT.shoe)
      .paint((p) => { const k = 0.92 + 0.1 * noise3(p.x * 50, p.y * 50, p.z * 50); return [k, k, k]; }).rigid(BI["toe" + k]);
    // uchidagi kichkina qo'ng'iroqcha va to'piq jiyagi
    const bp = V(x, 0.088, 0.128);
    add("metal", wrap(6, 5, (a, b, c) => Math.hypot(a - bp.x, b - bp.y, c - bp.z) - 0.009, bp.x, bp.y, bp.z, 0.03)).paint("#f1c766").rigid(BI["toe" + k]);
    add("cloth", loft(S(20), S(5), (t, out) => out.set(x + Math.cos(t * TAU) * 0.035, 0.098, -0.004 + Math.sin(t * TAU) * 0.036), (t, a) => [Math.cos(a) * 0.007, Math.sin(a) * 0.009], { up: V(0, 1, 0) }), SLOT.accent)
      .paint(fabric(0.1)).weights(() => [[BI["foot" + k], 0.7], [BI["shin" + k], 0.3]]);
  }

  /* --- bosh (bosh markazi koordinatalarida yasaladi) --- */
  const skinMod = (p) => {
    let r = 1, g = 1, b = 1;
    for (const s of [-1, 1]) { const k = 0.3 * Math.exp(-(((p.x - s * 0.05) ** 2 + (p.y + 0.034) ** 2 + (p.z - 0.085) ** 2) / 0.001)); r -= k * 0.02; g -= k * 0.55; b -= k * 0.5; }   // qizargan yonoqlar
    const nose = 0.22 * Math.exp(-((p.x ** 2 + (p.y + 0.018) ** 2 + (p.z - 0.128) ** 2) / 0.00022)); g -= nose * 0.45; b -= nose * 0.4;
    const lip = Math.exp(-((p.x / 0.027) ** 2 + ((p.y + 0.056) / 0.008) ** 2)) * sstep(0.08, 0.1, p.z) * 0.3; g -= lip * 0.6; b -= lip * 0.5;
    const n = 0.97 + 0.05 * noise3(p.x * 90, p.y * 90, p.z * 90);
    return [r * n, g * n, b * n];
  };
  addH("skin", wrap(S(48), S(38), headSDF, 0, 0, 0.01, 0.32), SLOT.skin).paint(skinMod);
  // og'iz: mayin tabassum
  {
    const pts = [-0.027, -0.014, 0, 0.014, 0.027].map((x) => onFace(x, -0.055 + 0.009 * (Math.abs(x) / 0.027) ** 1.6 - 0.0035 * (1 - Math.abs(x) / 0.027), -0.0012));
    addH("skin", tube(S(12), 5, curve(pts), rounded(0.0032, 0.0032, 0.25, 0.25)), SLOT.fixed).paint("#5a2420");
  }
  // ko'zlar: oq, rangli qorachiq (har elfda boshqa), qora gavhar, yaltiroq nuqta; qovoqlar ko'z qisish uchun
  for (const s of [-1, 1]) {
    const ec = EYE_C(s), look = V(-s * 0.07, 0.03, 1).normalize();
    const eyeM = new THREE.Matrix4().lookAt(look, V(0, 0, 0), V(0, 1, 0)).setPosition(ec);
    addH("gloss", cap(S(7), S(14), EYE_R, Math.PI).apply(eyeM), SLOT.fixed).paint("#f3efe7");
    addH("gloss", cap(S(4), S(14), EYE_R * 1.01, 0.63).apply(eyeM), SLOT.iris).paint((p, n, u, t) => { const k = mix(1.35, 0.6, sstep(0.62, 1, t)); return [k, k, k]; });
    addH("gloss", cap(3, S(10), EYE_R * 1.016, 0.24).apply(eyeM), SLOT.fixed).paint("#060507");
    const hl = V(-0.35, 0.42, 1).normalize().multiplyScalar(EYE_R * 1.03).applyMatrix4(eyeM);
    addH("glow", wrap(5, 4, (x, y, z) => Math.hypot(x - hl.x, y - hl.y, z - hl.z) - EYE_R * 0.13, hl.x, hl.y, hl.z, EYE_R * 0.5), SLOT.fixed).paint([0.7, 0.72, 0.76]);
    // yuqori qovoq (ko'z qisadi) va pastki qovoq
    const R = EYE_R * 1.13;
    const upper = loft(S(6), S(14), (t, out) => out.set(0, Math.cos(t * 1.02) * R, 0), (t, a) => [Math.cos(a) * Math.sin(t * 1.02) * R, Math.sin(a) * Math.sin(t * 1.02) * R], { up: V(0, 0, 1) });
    upper.apply(new THREE.Matrix4().makeRotationX(0.06)).apply(new THREE.Matrix4().makeTranslation(ec.x, ec.y, ec.z));
    const lid = addH("skin", upper, SLOT.skin, 0, s > 0 ? BI.lidL : BI.lidR);
    lid.paint([0.94, 0.88, 0.86]);
    slots(lid, (p, u, t) => (t > 0.86 && p.z > ec.z ? SLOT.fixed : SLOT.skin));
    for (let i = 0; i < lid.n; i++) if (lid.slot[i] === SLOT.fixed) lid.col.set([0.03, 0.018, 0.014], i * 3);
    const lower = loft(S(5), S(12), (t, out) => out.set(0, -Math.cos(t * 0.82) * R, 0), (t, a) => [Math.cos(a) * Math.sin(t * 0.82) * R, Math.sin(a) * Math.sin(t * 0.82) * R], { up: V(0, 0, 1) });
    lower.apply(new THREE.Matrix4().makeRotationX(-0.25)).apply(new THREE.Matrix4().makeTranslation(ec.x, ec.y, ec.z));
    addH("skin", lower, SLOT.skin).paint([0.95, 0.9, 0.89]);
    // qosh
    const bp = [0.014, 0.038, 0.063].map((x, i) => onFace(s * x, 0.037 + [0.0, 0.009, 0.004][i], 0.002));
    addH("hair", loft(S(8), 5, curve(bp), (t, a) => { const w = 0.0058 * Math.sin(Math.PI * (0.25 + 0.75 * t)) + 0.0012; return [Math.cos(a) * w, Math.sin(a) * 0.0028]; }, { up: V(0, 0, 1) }), SLOT.hair).paint([0.8, 0.8, 0.8]);
  }
  // uchli quloqlar: yon tomonga va yuqoriga chiqib turadi, ichi pushti
  for (const s of [-1, 1]) {
    const pts = [V(s * 0.098, -0.008, -0.012), V(s * 0.128, 0.008, -0.024), V(s * 0.156, 0.033, -0.038), V(s * 0.177, 0.06, -0.052), V(s * 0.19, 0.084, -0.064)];
    const nrm = V(s * 0.76, 0.06, 0.64).normalize();
    const ear = loft(S(12), S(12), curve(pts), (t, a) => {
      const w = 0.036 * Math.pow(Math.sin(Math.PI * (0.32 + 0.68 * t)), 0.8) + 0.001, th = 0.0068 * (1 - 0.6 * t), c = Math.cos(a);
      return [c * w, Math.sin(a) * th - 0.0065 * (1 - c * c) * (1 - t) * sstep(0, 0.15, t)];
    }, { up: nrm });
    addH("skin", ear, SLOT.skin).paint((p, n, u, t) => {
      const inner = Math.max(0, n.dot(nrm)) * (1 - Math.abs(Math.cos(u * TAU))) * sstep(0.95, 0.4, t);
      return [1 - inner * 0.02, 1 - inner * 0.3, 1 - inner * 0.28];
    });
  }

  /* --- soch: kalta, to'zg'igan (1) yoki uzun, ikki o'rim bilan (2) --- */
  const hairBottom = (x, z, long) => {
    const a = Math.abs(Math.atan2(x, z));
    const b = long ? mix(0.046, -0.2, sstep(0.5, 2.3, a)) : mix(0.044, -0.068, sstep(0.45, 2.5, a));
    return b + 0.0065 * Math.abs(Math.sin((Math.atan2(x, z) / TAU) * (long ? 26 : 22) * Math.PI));
  };
  const hairShell = (long) => (x, y, z) => {
    let d = sdEllipsoid(x, y - 0.018, z + 0.012, 0.123, 0.128, 0.129);
    if (long) d = smin(d, sdEllipsoid(x, y + 0.1, z + 0.065, 0.118, 0.13, 0.07), 0.05);
    return smax(d, hairBottom(x, z, long) - y, 0.01);
  };
  const strands = (p) => (Math.sin(Math.atan2(p.x, p.z) * 34 + noise3(p.x * 20, p.y * 6, p.z * 20) * 4) * 0.5 + 0.5);
  for (const [long, grp] of [[false, VAR.hairShort], [true, VAR.hairLong]]) {
    const hs = wrap(S(38), S(28), hairShell(long), 0, 0.03, -0.012, 0.42);
    hs.displace((p) => (strands(p) - 0.5) * 0.004 + (fbm3(p.x * 30, p.y * 30, p.z * 30) - 0.5) * 0.004);
    addH("hair", hs, SLOT.hair, grp).paint((p) => { const k = 0.72 + 0.32 * strands(p) + 0.1 * (fbm3(p.x * 14, p.y * 14, p.z * 14) - 0.5); return [k, k, k]; });
  }
  // o'rimlar (uzun sochda): quloq ortidan yelka oldiga tushadi, uchida lenta
  for (const s of [-1, 1]) {
    const pts = [V(s * 0.09, -0.04, -0.05), V(s * 0.118, -0.1, -0.022), V(s * 0.132, -0.165, 0.03), V(s * 0.128, -0.232, 0.06), V(s * 0.121, -0.285, 0.066)];
    const sp = curve(pts), b = s > 0 ? BI.braidL : BI.braidR, NL = 10;
    const braid = loft(S(30), S(8), sp, (t, a) => {
      const k = (t * NL) % 1, r = (0.019 - t * 0.0045) * (0.86 + 0.14 * Math.sin(k * Math.PI)) * rounded(1, 1, 0.05, 0.06)(t);
      return [Math.cos(a) * r, Math.sin(a) * r * 0.86];
    }, { up: V(0, 0, 1) });
    // o'rim naqshi: har bir bo'g'inda qiya ariqchalar (archa shoxi kabi)
    addH("hair", braid, SLOT.hair, VAR.hairLong, b).paint((p, n, u, t) => { const c = Math.abs(Math.cos(u * TAU)), k = 0.62 + 0.42 * Math.pow(Math.abs(Math.sin((t * NL + c * 0.45) * Math.PI)), 0.7); return [k, k, k]; });
    const e = sp(0.93, V()), dir = sp(1, V()).sub(sp(0.86, V())).normalize();
    for (const side of [-1, 1]) {
      const loopPts = [e, e.clone().add(V(side * 0.02, 0.008, 0.012)), e.clone().add(V(side * 0.028, -0.004, 0.014)), e.clone().add(V(side * 0.011, -0.006, 0.008)), e];
      addH("cloth", tube(S(10), 4, curve(loopPts), () => 0.0045), SLOT.accent, VAR.hairLong, b).paint([0.95, 0.95, 0.95]);
    }
    const tc = e.clone().addScaledVector(dir, 0.024);
    addH("hair", wrap(6, 5, (x, y, z) => sdEllipsoid(x - tc.x, y - tc.y, z - tc.z, 0.011, 0.018, 0.011), tc.x, tc.y, tc.z, 0.05), SLOT.hair, VAR.hairLong, b).paint([0.85, 0.85, 0.85]);
  }

  /* --- shapka: uzun, osilib turadigan (qo'ng'iroqchali) yoki kaltaroq, momiq popukli --- */
  const hatWeights = (long) => (p, u, t) => {
    const a = sstep(0.03, 0.2, t), b = sstep(0.33, 0.55, t), c = long ? sstep(0.68, 0.88, t) : 0;
    return [[BI.head, 1 - a], [BI.hat1, a * (1 - b)], [BI.hat2, b * (1 - c)], [BI.hat3, c]];
  };
  for (const [long, grp] of [[true, VAR.hatLong], [false, VAR.hatPom]]) {
    const sp = curve(long ? LONG_HAT : POM_HAT), shrink = long ? 0.93 : 0.9;
    const hat = loft(S(long ? 32 : 24), S(20), sp, (t, a) => {
      const k = (1 - shrink * Math.pow(sstep(0.05, 1, t), 0.85)) * rounded(1, 1, 0, long ? 0.02 : 0.05)(t);
      return [Math.cos(a) * HAT_RX * k, Math.sin(a) * HAT_RZ * k];
    }, { up: V(0, 0, 1) });
    // egilgan joylarda yumshoq burmalar
    hat.displace((p, n, u, t) => 0.0032 * Math.sin(u * TAU * 3 + t * 22) * sstep(0.15, 0.4, t) * sstep(0.95, 0.7, t));
    addH("cloth", hat, SLOT.main, grp, null).paint((p, n, u, t) => { const k = fabric()(p)[0] * (1 - 0.06 * t); return [k, k, k]; }).weights(hatWeights(long));
    const ring = (r, dy = 0) => (t, out) => out.set(Math.sin(t * TAU) * (HAT_RX + r), HAT_C.y + dy + Math.cos(t * TAU) * Math.tan(HAT_TILT) * (HAT_RZ + r), HAT_C.z + Math.cos(t * TAU) * (HAT_RZ + r));
    if (long) {
      // to'qilgan jiyak (ikkinchi rangda) va uchidagi oltin qo'ng'iroqcha
      const band = loft(S(56), S(6), ring(0.008, -0.002), (t, a) => [Math.cos(a) * 0.014, Math.sin(a) * 0.021], { up: HAT_T0 });
      band.displace((p, n, u, t) => 0.0018 * Math.sin(t * TAU * 44));
      addH("cloth", band, SLOT.accent, grp).paint((p, n, u, t) => { const k = 0.86 + 0.14 * (0.5 + 0.5 * Math.sin(t * TAU * 44)); return [k, k, k]; });
      const tip = sp(1, V()), dir = sp(1, V()).sub(sp(0.96, V())).normalize(), bc = tip.clone().addScaledVector(dir, 0.016);
      const bell = wrap(S(9), S(8), (x, y, z) => smax(Math.hypot(x - bc.x, y - bc.y, z - bc.z) - 0.019, -(Math.abs(y - bc.y + 0.003) - 0.0018), 0.003), bc.x, bc.y, bc.z, 0.06);
      addH("metal", bell, SLOT.fixed, grp, BI.hat3).paint((p) => (p.y < bc.y - 0.008 && Math.abs(p.x - bc.x) < 0.004 ? C("#3a2a10") : C("#f3c95c")));
    } else {
      // momiq oq jiyak va popuk
      const band = loft(S(56), S(8), ring(0.01, -0.002), (t, a) => [Math.cos(a) * 0.02, Math.sin(a) * 0.025], { up: HAT_T0 });
      addH("fur", band.displace(fluffy(0.012, 30)), SLOT.fixed, grp).paint((p) => C("#f6f4ef").lerp(C("#cfd6e6"), 0.25 + 0.3 * noise3(p.x * 60, p.y * 60, p.z * 60)));
      const pc = sp(1, V());
      const pom = wrap(S(14), S(11), (x, y, z) => Math.hypot(x - pc.x, y - pc.y, z - pc.z) - 0.036, pc.x, pc.y, pc.z, 0.1);
      addH("fur", pom.displace(fluffy(0.014, 40)), SLOT.fixed, grp, BI.hat2).paint((p) => C("#f8f6f1").lerp(C("#c9d2e4"), 0.2 + 0.35 * noise3(p.x * 70, p.y * 70, p.z * 70)));
    }
  }

  /* --- ko'zoynak: yumaloq oltin gardish --- */
  {
    const gold = C("#e2b65e"), parts2 = [];
    for (const s of [-1, 1]) {
      const c = EYE_C(s).add(V(0, 0, EYE_R + 0.012));
      parts2.push(tube(S(20), 4, (t, out) => out.set(c.x + Math.cos(t * TAU) * 0.024, c.y + Math.sin(t * TAU) * 0.023, c.z - 0.003 * Math.cos(t * TAU) * s), () => 0.0019));
      const side = c.clone().add(V(s * 0.024, 0.004, -0.004));
      parts2.push(tube(S(10), 3, curve([side, V(s * 0.1, 0.01, 0.06), V(s * 0.112, 0.012, 0.0), V(s * 0.108, -0.005, -0.03)]), () => 0.0015));
    }
    const l = EYE_C(-1).add(V(0.024, 0.004, EYE_R + 0.012)), r = EYE_C(1).add(V(-0.024, 0.004, EYE_R + 0.012));
    parts2.push(tube(6, 3, curve([l, V(0, 0.012, 0.118), r]), () => 0.0017));
    for (const P of parts2) addH("metal", P, SLOT.fixed, VAR.glasses).paint(gold);
  }

  /* --- soqol va mo'ylov (keksa elf) --- */
  {
    const beardSDF = (x, y, z) => {
      let d = sdEllipsoid(x, y + 0.07, z - 0.05, 0.105, 0.085, 0.085);
      d = smin(d, sdEllipsoid(x, y + 0.13, z - 0.07, 0.06, 0.05, 0.05), 0.04);
      d = smax(d, y + 0.064 - 0.045 * sstep(0.03, 0.09, Math.abs(x)), 0.012);    // og'izdan pastda, yonlarda chakkagacha
      return smax(d, -(z + 0.02), 0.02);
    };
    const beard = wrap(S(30), S(22), beardSDF, 0, -0.09, 0.05, 0.25);
    beard.displace((p) => (Math.sin(Math.atan2(p.x, p.z - 0.02) * 26 + p.y * 30) * 0.5 + 0.5) * 0.004 + fluffy(0.006, 40)(p));
    addH("hair", beard, SLOT.hair, VAR.beard).paint((p) => { const k = 0.8 + 0.25 * noise3(p.x * 50, p.y * 50, p.z * 50); return [k, k, k]; });
    for (const s of [-1, 1]) {
      const pts = [onFace(s * 0.006, -0.042, 0.004), onFace(s * 0.03, -0.052, 0.006), onFace(s * 0.052, -0.05, 0.004), onFace(s * 0.066, -0.036, 0.0)];
      addH("hair", loft(S(10), 6, curve(pts), (t, a) => { const w = 0.012 * (1 - t * 0.7); return [Math.cos(a) * w, Math.sin(a) * w * 0.6]; }, { up: V(0, 0, 1) }), SLOT.hair, VAR.beard).paint([0.92, 0.92, 0.92]);
    }
  }

  // bosh qismlarini elf koordinatalariga ko'chirish
  { const hm = new THREE.Matrix4().makeTranslation(HEAD_C.x, HEAD_C.y, HEAD_C.z); for (const P of head) P.apply(hm); }

  /* --- sharf --- */
  {
    const fold = (u, t) => Math.pow(Math.max(0, Math.sin((t * 2 - u) * TAU)), 2);
    const ring = loft(S(48), S(10), (t, out) => out.set(Math.sin(t * TAU) * 0.057, 0.723 - 0.011 * Math.cos(t * TAU), -0.006 + Math.cos(t * TAU) * 0.055), (t, a) => [Math.cos(a) * 0.019, Math.sin(a) * 0.023], { up: V(0, 1, 0) });
    ring.displace((p, n, u, t) => 0.0038 * fold(u, t) + 0.0012 * Math.sin(t * TAU * 5 + 1.3) + 0.0005 * Math.sin(t * TAU * 90));
    add("cloth", ring, SLOT.scarf, VAR.scarf).paint((p, n, u, t) => { const k = 0.8 + 0.18 * fold(u, t) + 0.04 * Math.sin(t * TAU * 90); return [k, k, k]; })
      .weights((p) => [[BI.neck, 0.5], [BI.chest, 0.5]]);
    const tail = loft(S(22), S(8), curve([V(0.034, 0.72, 0.04), V(0.05, 0.672, 0.083), V(0.058, 0.61, 0.1), V(0.06, 0.55, 0.112)]), (t, a) => ell(0.024, 0.006, 0.006, 0, 3)(a), { up: V(0.2, 0, 1) });
    tail.displace((p, n, u, t) => 0.0012 * Math.sin(t * 60));
    add("cloth", tail, SLOT.scarf, VAR.scarf).paint((p, n, u, t) => { const k = 0.9 + 0.08 * Math.sin(t * 60); return [k, k, k]; }).weights(() => [[BI.chest, 1]]);
    slots(parts.cloth[parts.cloth.length - 1], (p, u, t) => (t > 0.72 && t < 0.84 ? SLOT.accent : SLOT.scarf));
    for (let i = 0; i < 5; i++) {
      const x0 = 0.04 + i * 0.0095, top = V(x0, 0.552, 0.112 + i * 0.0006);
      add("cloth", tube(6, 4, curve([top, top.clone().add(V(0.001, -0.022, 0.002))]), rounded(0.0026, 0.0018, 0, 0.3)), SLOT.scarf, VAR.scarf).paint([0.9, 0.9, 0.9]).rigid(BI.chest);
    }
  }

  /* --- sovg'a qutisi (ikki qo'lda) --- */
  {
    const G = REST[BI.gift], bw = 0.086, bh = 0.068, bd = 0.066;
    const box = (x, y, z) => { const qx = Math.abs(x - G.x) - bw + 0.012, qy = Math.abs(y - G.y) - bh + 0.012, qz = Math.abs(z - G.z) - bd + 0.012; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.012; };
    add("cloth", wrap(S(18), S(14), box, G.x, G.y, G.z, 0.2), SLOT.gift, VAR.gift).paint(fabric(0.06)).rigid(BI.gift);
    for (const ax of [0, 1]) {
      const pts = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; _d.set(ax ? 0 : Math.sin(a), Math.cos(a), ax ? Math.sin(a) : 0); pts.push(G.clone().addScaledVector(_d, hit(box, G, _d, 0.2) + 0.002)); }
      add("cloth", loft(S(36), 4, curve(pts, true), (t, a) => ell(0.003, 0.012, 0.012, 0, 4)(a), { up: ax ? V(1, 0, 0) : V(0, 0, 1) }), SLOT.ribbon, VAR.gift).paint([0.95, 0.95, 0.95]).rigid(BI.gift);
    }
    const top = G.clone().add(V(0, bh + 0.002, 0));
    for (const s of [-1, 1]) {
      const loopPts = [top, top.clone().add(V(s * 0.016, 0.022, 0.008)), top.clone().add(V(s * 0.04, 0.02, 0.0)), top.clone().add(V(s * 0.03, 0.004, -0.006)), top];
      add("cloth", loft(S(12), 4, curve(loopPts), (t, a) => ell(0.011, 0.0028, 0.0028, 0, 3)(a), { up: V(0, 0, 1) }), SLOT.ribbon, VAR.gift).paint([0.95, 0.95, 0.95]).rigid(BI.gift);
    }
    add("cloth", wrap(6, 5, (x, y, z) => sdEllipsoid(x - top.x, y - top.y - 0.006, z - top.z, 0.01, 0.008, 0.01), top.x, top.y + 0.006, top.z, 0.03), SLOT.ribbon, VAR.gift).paint([0.9, 0.9, 0.9]).rigid(BI.gift);
  }

  /* --- fonus (o'ng qo'lda osilib turadi): metall qopqoq, yonib turgan shisha --- */
  {
    const L = REST[BI.lant], cx = L.x, cz = L.z, top = L.y - 0.03, bot = top - 0.115;
    const metalC = C("#3b3e47");
    add("metal", tube(S(12), 4, (t, out) => out.set(cx + Math.sin(t * Math.PI - Math.PI / 2) * 0.016, L.y - 0.008 + Math.cos(t * Math.PI - Math.PI / 2) * 0.018, cz), () => 0.0028), SLOT.fixed, VAR.lantern).paint(metalC).rigid(BI.lant);
    const capSDF = (y0, h, r0, r1) => (x, y, z) => { const k = sstep(y0, y0 + h, y); return smax(Math.hypot(x - cx, z - cz) - mix(r0, r1, k), Math.abs(y - y0 - h / 2) - h / 2, 0.004); };
    add("metal", wrap(S(12), S(7), capSDF(top - 0.012, 0.026, 0.036, 0.012), cx, top, cz, 0.08), SLOT.fixed, VAR.lantern).paint(metalC).rigid(BI.lant);
    add("metal", wrap(S(12), S(6), capSDF(bot - 0.012, 0.016, 0.034, 0.036), cx, bot - 0.004, cz, 0.08), SLOT.fixed, VAR.lantern).paint(metalC).rigid(BI.lant);
    const glass = wrap(S(12), S(10), (x, y, z) => smax(Math.hypot(x - cx, z - cz) - 0.028 - 0.004 * Math.sin(sstep(bot, top - 0.012, y) * Math.PI), Math.abs(y - (bot + top - 0.012) / 2) - (top - 0.012 - bot) / 2, 0.006), cx, (bot + top) / 2, cz, 0.1);
    add("glow", glass, SLOT.fixed, VAR.lantern).paint((p) => { const k = sstep(top, bot + 0.03, p.y); return [1.7 + 0.8 * k, 1.05 + 0.45 * k, 0.32 + 0.12 * k]; }).rigid(BI.lant);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4, x = cx + Math.sin(a) * 0.031, z = cz + Math.cos(a) * 0.031;
      add("metal", tube(3, 3, curve([V(x, bot, z), V(x, top - 0.01, z)]), () => 0.0022), SLOT.fixed, VAR.lantern).paint(metalC).rigid(BI.lant);
    }
  }

  // yumshoq soyalar: qo'ltiq, yoqa osti, shapka jiyagi osti, oyoqlar orasi
  const occ = [
    [0, 0.53, 0.01, 0.11], [0, 0.63, -0.005, 0.085], [0, 0.44, 0, 0.12], [HEAD_C.x, HEAD_C.y, HEAD_C.z, 0.11],
    [0.165, 0.5, -0.014, 0.035], [-0.165, 0.5, -0.014, 0.035], [0.066, 0.3, 0, 0.04], [-0.066, 0.3, 0, 0.04],
  ];
  bakeAO(Object.values(parts).flat(), occ, 0.85, 0.0);
  return { parts };
}

/* ---------- GPU uchun bitta geometriya: suyak indekslari/og'irliklari, palitra uyasi va qo'shimcha raqami ---------- */
export function mergeElf(list) {
  let n = 0, m = 0; for (const P of list) { n += P.n; m += P.idx.length; }
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const bi = new Uint16Array(n * 4), bw = new Float32Array(n * 4), sg = new Float32Array(n * 2), idx = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
  let o = 0, f = 0;
  for (const P of list) {
    pos.set(P.pos, o * 3); nrm.set(P.nrm, o * 3); col.set(P.col, o * 3); bi.set(P.si, o * 4); bw.set(P.sw, o * 4);
    for (let i = 0; i < P.n; i++) { sg[(o + i) * 2] = P.slot[i]; sg[(o + i) * 2 + 1] = P.grp; }
    for (let k = 0; k < P.idx.length; k++) idx[f + k] = P.idx[k] + o;
    o += P.n; f += P.idx.length;
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("elfBI", new THREE.Uint16BufferAttribute(bi, 4));
  g.setAttribute("elfBW", new THREE.BufferAttribute(bw, 4));
  g.setAttribute("elfSG", new THREE.BufferAttribute(sg, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
