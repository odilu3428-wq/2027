// Bug'u: multfilmdagidek — ixcham tana, kuchli sonlar, ingichka oyoqlar, qalin bo'yin va momiq oq yol,
// katta yaltiroq ko'zlar, tarmoqli shoxlar, qizil jabduq, oltin qo'ng'iroqchalar, ko'k baxmal egar.
// Bitta andoza yasaladi, to'rtta bug'u undan nusxa olinadi.
import * as THREE from "three";
import { ATLAS_PLAIN } from "./heroMaterials.js";
import { TAU, sstep, mix, fbm3, noise3, sdEllipsoid, sdCapsule, smin, smax, loft, tube, curve, wrap, rounded } from "./sculpt.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const HEAD = V(0, 1.6, 0.74);      // bosh suyagi (bo'yin uchida)
const HS = 1.1;                    // bosh kattaligi (multfilmdagidek biroz katta bosh)
const hd = (x, y, z) => [HEAD.x + x * HS, HEAD.y + y * HS, HEAD.z + z * HS];

// suyaklar: [nom, ota, joylashuv (bug'u koordinatalarida, yerda tana markazi ostida)]
export const DEER_BONES = [
  ["g", null, [0, 0, 0]], ["body", "g", [0, 1.03, 0]], ["neck", "body", [0, 1.18, 0.34]], ["head", "neck", HEAD.toArray()],
  ["earL", "head", hd(0.085, 0.09, 0)], ["earR", "head", hd(-0.085, 0.09, 0)],
  ["lidL", "head", hd(0.085, 0.035, 0.15)], ["lidR", "head", hd(-0.085, 0.035, 0.15)], ["tail", "body", [0, 1.12, -0.54]],
  ["hipFL", "body", [0.12, 0.98, 0.31]], ["kneeFL", "hipFL", [0.12, 0.5, 0.34]], ["fetFL", "kneeFL", [0.12, 0.13, 0.345]],
  ["hipFR", "body", [-0.12, 0.98, 0.31]], ["kneeFR", "hipFR", [-0.12, 0.5, 0.34]], ["fetFR", "kneeFR", [-0.12, 0.13, 0.345]],
  ["hipHL", "body", [0.12, 1.0, -0.35]], ["kneeHL", "hipHL", [0.12, 0.47, -0.44]], ["fetHL", "kneeHL", [0.12, 0.13, -0.383]],
  ["hipHR", "body", [-0.12, 1.0, -0.35]], ["kneeHR", "hipHR", [-0.12, 0.47, -0.44]], ["fetHR", "kneeHR", [-0.12, 0.13, -0.383]],
];
const B = Object.fromEntries(DEER_BONES.map(([n], i) => [n, i]));

function bodySDF(x, y, z) {
  let d = sdEllipsoid(x, y - 1.03, z, 0.215, 0.235, 0.47);                         // tana
  d = smin(d, sdEllipsoid(x, y - 1.0, z - 0.28, 0.232, 0.28, 0.26), 0.12);         // keng ko'krak
  d = smin(d, sdEllipsoid(x, y - 1.07, z + 0.31, 0.235, 0.245, 0.26), 0.12);       // son-dumg'aza
  d = smin(d, sdEllipsoid(x, y - 1.18, z - 0.22, 0.15, 0.12, 0.21), 0.1);          // yag'ir (yelka do'ngi)
  for (const s of [-1, 1]) {
    d = smin(d, sdEllipsoid(x - s * 0.11, y - 0.96, z + 0.35, 0.115, 0.17, 0.15), 0.08);    // orqa son
    d = smin(d, sdEllipsoid(x - s * 0.112, y - 0.97, z - 0.3, 0.095, 0.15, 0.11), 0.08);    // yelka
  }
  return smax(d, -(y - 0.79), 0.06);      // qorin chizig'i
}
function headSDF(x, y, z) {            // bosh suyagi koordinatalarida
  let d = sdEllipsoid(x, y - 0.04, z - 0.07, 0.11, 0.105, 0.115);                  // kalla
  d = smin(d, sdCapsule(x, y, z, 0, -0.005, 0.13, 0, -0.085, 0.3, 0.082, 0.056), 0.06);   // tumshuq
  for (const s of [-1, 1]) d = smin(d, sdEllipsoid(x - s * 0.058, y + 0.03, z - 0.13, 0.05, 0.05, 0.065), 0.04);   // yonoqlar
  d = smin(d, sdEllipsoid(x, y + 0.12, z - 0.285, 0.05, 0.035, 0.06), 0.035);      // jag'
  for (const s of [-1, 1]) d = smax(d, -sdEllipsoid(x - s * 0.083, y - 0.035, z - 0.155, 0.034, 0.03, 0.034), 0.014);   // ko'z chuqurchasi
  return d;
}
const fluffy = (amp, f = 9) => (p) => (fbm3(p.x * f + 3, p.y * f, p.z * f) - 0.45) * amp + Math.max(0, noise3(p.x * f * 2.6, p.y * f * 2.6, p.z * f * 2.6) - 0.5) * amp * 0.8;
// [t, qiymat] tayanch nuqtalari orasida silliq o'tish
const keys = (K) => (t) => {
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return mix(K[i - 1][1], K[i][1], sstep(K[i - 1][0], K[i][0], t));
  return K[K.length - 1][1];
};

// fur ranglari
const BROWN = C("#7d5334"), DARK = C("#4f3220"), WARM = C("#9b6a43"), CREAM = C("#efe5d2"), SNOW = C("#fbf8f1");

export function buildDeerTemplate(detail = 1) {
  const S = (n) => Math.max(6, Math.round(n * detail));
  const parts = { fur: [], gloss: [], cloth: [], metal: [] };
  const add = (mat, P) => { parts[mat].push(P); return P; };

  /* --- tana --- */
  const legs = [["FL", 1, true], ["FR", -1, true], ["HL", 1, false], ["HR", -1, false]];
  const bodyColor = (p) => {
    const top = sstep(0.95, 1.3, p.y), belly = sstep(0.97, 0.83, p.y);
    let c = WARM.clone().lerp(BROWN, 0.5).lerp(DARK, top * 0.75);
    c.lerp(CREAM, belly * 0.85);
    c.lerp(CREAM, sstep(-0.42, -0.56, p.z) * sstep(0.98, 1.14, p.y) * sstep(0.17, 0.04, Math.abs(p.x)) * 0.85);     // och dumg'aza
    c.lerp(CREAM, sstep(0.42, 0.56, p.z) * sstep(1.05, 0.9, p.y) * 0.35);                                   // ko'krak
    return c.multiplyScalar(0.9 + 0.2 * fbm3(p.x * 7, p.y * 7, p.z * 7));
  };
  const body = add("fur", wrap(S(80), S(48), bodySDF, 0, 1.03, 0, 1.0));
  body.paint(bodyColor).uvs(() => ATLAS_PLAIN);
  body.weights((p) => {
    const w = [[B.body, 1]];
    for (const [k] of legs) {
      const h = V(...DEER_BONES[B["hip" + k]][2]), kn = V(...DEER_BONES[B["knee" + k]][2]);
      const seg = new THREE.Line3(h, kn), q = seg.closestPointToPoint(p, true, V()), d = q.distanceTo(p);
      const ww = sstep(0.22, 0.1, d) * sstep(1.0, 0.82, p.y);
      if (ww > 0) { w.push([B["hip" + k], ww]); w[0][1] -= ww * 0.8; }
    }
    if (p.z > 0.32 && p.y > 1.1) { const k = sstep(0.32, 0.5, p.z) * 0.6; w.push([B.neck, k]); w[0][1] -= k; }
    w[0][1] = Math.max(0.05, w[0][1]);
    return w;
  });

  /* --- bo'yin: qalin, oldinga egilgan --- */
  const neckSp = curve([V(0, 1.0, 0.2), V(0, 1.2, 0.4), V(0, 1.39, 0.55), V(0, 1.54, 0.67), V(0, 1.66, 0.75)]);
  const neckR = (t) => [mix(0.135, 0.088, sstep(0, 1, t)), mix(0.115, 0.082, t), mix(0.19, 0.092, sstep(0, 0.9, t))];
  const neck = add("fur", loft(S(30), S(26), neckSp, (t, a) => { const [rx, rt, rb] = neckR(t); const s = Math.sin(a); return [Math.cos(a) * rx, s * (s > 0 ? rt : rb)]; }));
  neck.paint((p, n, u, t) => BROWN.clone().lerp(DARK, sstep(0.2, -0.2, Math.sin(u * TAU)) * 0.2 + 0.25).lerp(CREAM, sstep(0.1, -0.6, Math.sin(u * TAU)) * 0.55).multiplyScalar(0.92 + 0.16 * fbm3(p.x * 8, p.y * 8, p.z * 8)))
    .uvs(() => ATLAS_PLAIN)
    .weights((p, u, t) => { const a = sstep(0.05, 0.4, t), h = sstep(0.82, 1, t); return [[B.body, 1 - a], [B.neck, a * (1 - h)], [B.head, a * h]]; });
  // oq yol: tomoq ostidan osilib turadigan momiq hajm (tutam-tutam), pastki cheti to'lqinli
  {
    const under = V(0, -0.62, 0.78).normalize();
    const blobs = [[0.5, 0.1, 0.11, 0.09, 0.075], [0.66, 0.088, 0.1, 0.08, 0.065], [0.8, 0.075, 0.085, 0.068, 0.052], [0.93, 0.06, 0.065, 0.055, 0.04]]
      .map(([t, rx, ry, rz, off]) => { const c = neckSp(t, V()).addScaledVector(under, off); return [c.x, c.y, c.z, rx, ry, rz]; });
    const c0 = neckSp(0.5, V()).addScaledVector(under, 0.075);
    const lobes = [[-0.05, -0.09, 0.03], [0.05, -0.09, 0.03], [0, -0.12, 0.045]].map(([x, y, z]) => [c0.x + x, c0.y + y, c0.z + z, 0.05, 0.08, 0.05]);
    const Bf = blobs.flat(), Lf = lobes.flat();
    const maneSDF = (x, y, z) => {
      let d = 1e9, l = 1e9;
      for (let k = 0; k < Bf.length; k += 6) d = smin(d, sdEllipsoid(x - Bf[k], y - Bf[k + 1], z - Bf[k + 2], Bf[k + 3], Bf[k + 4], Bf[k + 5]), 0.07);
      for (let k = 0; k < Lf.length; k += 6) l = smin(l, sdEllipsoid(x - Lf[k], y - Lf[k + 1], z - Lf[k + 2], Lf[k + 3], Lf[k + 4], Lf[k + 5]), 0.03);
      return smin(d, l, 0.05);
    };
    const mc = neckSp(0.66, V()).addScaledVector(under, 0.04);
    const clump = (p) => Math.pow(Math.abs(Math.sin(Math.atan2(p.x, p.z - mc.z + 0.12) * 5 + 0.9 * Math.sin(p.y * 8) + 0.3)), 0.5);
    const mane = add("fur", wrap(S(52), S(40), maneSDF, mc.x, mc.y - 0.05, mc.z, 0.5));
    mane.displace((p, n) => (clump(p) - 0.7) * 0.01 + fluffy(0.022, 13)(p))
      .paint((p) => SNOW.clone().lerp(CREAM, (1 - clump(p)) * 0.45 + 0.1 + (noise3(p.x * 30, p.y * 30, p.z * 30) - 0.5) * 0.2)).uvs(() => ATLAS_PLAIN)
      .weights((p) => { const k = sstep(1.12, 1.45, p.y); return [[B.neck, 0.4 + 0.6 * (1 - k)], [B.head, 0.6 * k], [B.body, 0.25 * (1 - k)]]; });
  }
  /* --- dum --- */
  const tail = add("fur", wrap(S(16), S(12), (x, y, z) => sdEllipsoid(x, y - 1.12, z + 0.59, 0.055, 0.085, 0.05), 0, 1.12, -0.59, 0.2));
  tail.displace(fluffy(0.012, 22)).paint(SNOW).uvs(() => ATLAS_PLAIN).rigid(B.tail);

  /* --- oyoqlar: kuchli son, ingichka pastki qism --- */
  for (const [k, s, front] of legs) {
    const hx = s * 0.12;
    const pts = front
      ? [V(hx, 1.04, 0.3), V(hx * 1.02, 0.76, 0.33), V(hx, 0.5, 0.34), V(hx, 0.28, 0.34), V(hx, 0.13, 0.343), V(hx, 0.055, 0.365)]
      : [V(hx, 1.06, -0.37), V(hx * 1.04, 0.76, -0.31), V(hx, 0.47, -0.45), V(hx, 0.26, -0.4), V(hx, 0.13, -0.383), V(hx, 0.055, -0.365)];
    const rad = front
      ? keys([[0, 0.125], [0.26, 0.088], [0.46, 0.052], [0.6, 0.04], [0.8, 0.036], [0.87, 0.046], [0.95, 0.04]])
      : keys([[0, 0.15], [0.28, 0.105], [0.5, 0.058], [0.62, 0.044], [0.8, 0.036], [0.87, 0.046], [0.95, 0.04]]);
    const sxK = keys([[0.1, front ? 0.78 : 0.7], [0.5, 0.92]]), szK = keys([[0.1, front ? 1.06 : 1.1], [0.5, 1.0]]);
    const leg = add("fur", loft(S(44), S(14), curve(pts), (t, a) => { const r = rad(t) * rounded(1, 1, 0, 0.04)(t); return [Math.cos(a) * r * sxK(t), Math.sin(a) * r * szK(t)]; }, { up: V(0, 0, 1) }));
    // yuqorisi tana rangida (tana bilan tutashgan joyda chok ko'rinmasin)
    leg.paint((p, n, u, t) => bodyColor(p).lerp(BROWN.clone().lerp(DARK, sstep(0.3, 0.7, t) * 0.3).lerp(CREAM, sstep(0.72, 0.84, t) * (1 - sstep(0.92, 0.98, t)) * 0.85).multiplyScalar(0.9 + 0.2 * fbm3(p.x * 9, p.y * 9, p.z * 9)), sstep(0.16, 0.34, t))).uvs(() => ATLAS_PLAIN);
    const hb = B["hip" + k], kb = B["knee" + k], fb = B["fet" + k];
    leg.weights((p, u, t) => {
      const wb = 1 - sstep(0.02, 0.18, t), wk = sstep(0.44, 0.58, t), wf = sstep(0.82, 0.9, t);
      return [[B.body, wb * 0.7], [hb, (1 - wk) * (1 - wb * 0.7)], [kb, wk * (1 - wf)], [fb, wk * wf]];
    });
    // oq "paypoq" (tuyoq ustidagi momiq halqa)
    const fp = pts[4];
    const tuft = add("fur", loft(S(28), S(8), (t, out) => out.set(fp.x + Math.cos(t * TAU) * 0.05, fp.y - 0.02, fp.z + Math.sin(t * TAU) * 0.05), (t, a) => [Math.cos(a) * 0.028, Math.sin(a) * 0.04]));
    tuft.displace(fluffy(0.014, 30)).paint((p) => SNOW.clone().lerp(CREAM, 0.4 * noise3(p.x * 40, p.y * 40, p.z * 40))).uvs(() => ATLAS_PLAIN).rigid(fb);
    // ikki barmoqli tuyoq
    for (const ts of [-1, 1]) {
      const hp = V(hx + ts * 0.021, 0.032, pts[5].z + 0.025);
      const hoof = add("gloss", wrap(S(14), S(12), (x, y, z) => smax(sdEllipsoid(x - hp.x, y - hp.y, z - hp.z, 0.026, 0.036, 0.046), -(y), 0.01), hp.x, hp.y + 0.005, hp.z, 0.12));
      hoof.paint((p) => C("#2a201b").lerp(C("#120d0b"), sstep(0.06, 0.0, p.y))).rigid(fb);
    }
  }

  /* --- bosh (bosh suyagi koordinatalarida yasaladi, keyin ko'chiriladi) --- */
  const hp = [];
  const addH = (mat, P, b = B.head) => { P.rigid(b); hp.push(P); return add(mat, P); };
  const head = addH("fur", wrap(S(56), S(40), headSDF, 0, -0.02, 0.15, 0.5));
  head.paint((p) => {
    let c = BROWN.clone().lerp(WARM, sstep(0.1, 0.3, p.z) * 0.5);
    c.lerp(DARK, sstep(0.0, 0.09, p.y) * sstep(0.2, 0.05, p.z) * 0.5);                                   // peshona
    for (const s of [-1, 1]) c.lerp(CREAM, 0.7 * Math.exp(-(((p.x - s * 0.083) ** 2) + (p.y - 0.035) ** 2 + (p.z - 0.15) ** 2) / 0.0018));   // ko'z atrofi
    c.lerp(CREAM, sstep(-0.06, -0.12, p.y) * sstep(0.12, 0.22, p.z) * 0.75);                              // iyak, lab
    c.lerp(C("#5c4334"), sstep(0.27, 0.34, p.z) * 0.7);                                                   // burun atrofi
    return c.multiplyScalar(0.94 + 0.12 * fbm3(p.x * 14, p.y * 14, p.z * 14));
  }).uvs(() => ATLAS_PLAIN);
  // og'iz chizig'i (kulib turgan)
  addH("gloss", tube(S(20), 6, curve([V(-0.045, -0.112, 0.3), V(-0.02, -0.122, 0.335), V(0.02, -0.122, 0.335), V(0.045, -0.112, 0.3)]), rounded(0.005, 0.005, 0.2, 0.2))).paint("#2b1a12");
  // burun: qora, yaltiroq
  addH("gloss", wrap(S(22), S(16), (x, y, z) => sdEllipsoid(x, y + 0.066, z - 0.35, 0.05, 0.037, 0.033), 0, -0.066, 0.35, 0.15)).paint((p) => C("#231815").lerp(C("#0d0908"), sstep(0.35, 0.38, p.z)));
  // ko'zlar: katta, qoramtir-jigarrang qorachiq, yaltiroq
  for (const s of [-1, 1]) {
    const ec = V(s * 0.085, 0.035, 0.15), look = V(s * 0.62, 0.06, 0.78).normalize(), er = 0.037;
    const eyeM = new THREE.Matrix4().lookAt(look, V(0, 0, 0), V(0, 1, 0)).setPosition(ec);
    const cap = (r, maxA, col) => addH("gloss", loft(S(10), S(20), (t, out) => out.set(0, 0, Math.cos(t * maxA) * r), (t, a) => [Math.cos(a) * Math.sin(t * maxA) * r, Math.sin(a) * Math.sin(t * maxA) * r]).apply(eyeM).paint(col));
    cap(er, Math.PI, "#f7f3ec");
    cap(er * 1.01, 0.8, "#4a2c16");
    cap(er * 1.016, 0.62, "#2a170b");
    cap(er * 1.022, 0.36, "#050404");
    // yaltiroq nuqta
    const hl = V(-0.3 * s, 0.4, 1).normalize().multiplyScalar(er * 1.03).applyMatrix4(eyeM);
    addH("gloss", wrap(8, 6, (x, y, z) => Math.hypot(x - hl.x, y - hl.y, z - hl.z) - er * 0.17, hl.x, hl.y, hl.z, er * 0.4).paint("#ffffff"));
    // qovoqlar va kiprik
    const R = er * 1.12;
    const upper = loft(S(12), S(22), (t, out) => out.set(0, Math.cos(t * 1.3) * R, 0), (t, a) => [Math.cos(a) * Math.sin(t * 1.3) * R, Math.sin(a) * Math.sin(t * 1.3) * R], { up: V(0, 0, 1) });
    upper.apply(new THREE.Matrix4().makeRotationX(0.1)).apply(new THREE.Matrix4().makeRotationY(s * 0.65)).apply(new THREE.Matrix4().makeTranslation(ec.x, ec.y, ec.z));
    addH("fur", upper.paint(() => BROWN.clone().lerp(DARK, 0.3)).uvs(() => ATLAS_PLAIN), s > 0 ? B.lidL : B.lidR);
    const lower = loft(S(10), S(20), (t, out) => out.set(0, -Math.cos(t * 0.95) * R, 0), (t, a) => [Math.cos(a) * Math.sin(t * 0.95) * R, Math.sin(a) * Math.sin(t * 0.95) * R], { up: V(0, 0, 1) });
    lower.apply(new THREE.Matrix4().makeRotationY(s * 0.65)).apply(new THREE.Matrix4().makeTranslation(ec.x, ec.y, ec.z));
    addH("fur", lower.paint(() => CREAM.clone().lerp(BROWN, 0.35)).uvs(() => ATLAS_PLAIN));
    for (let i = 0; i < 3; i++) {
      const a = s * (0.9 + i * 0.28), base = V(ec.x + Math.sin(a) * R * 0.98, ec.y + 0.02 + i * 0.004, ec.z + Math.cos(a) * R * 0.9);
      addH("gloss", tube(6, 4, curve([base, base.clone().add(V(s * 0.012, 0.012, 0.004)), base.clone().add(V(s * 0.026, 0.016, -0.004))]), rounded(0.0035, 0.001, 0, 0.3)).paint("#150d08"), s > 0 ? B.lidL : B.lidR);
    }
  }
  // quloqlar: barg shaklida, ichi och rangli
  for (const s of [-1, 1]) {
    const eb = s > 0 ? B.earL : B.earR, base = V(s * 0.085, 0.09, 0.0);
    const dir = V(s * 0.82, 0.3, -0.48).normalize();
    const sp = (t, out) => out.copy(base).addScaledVector(dir, t * 0.17).add(V(0, -t * t * 0.04, 0));
    const ear = loft(S(16), S(16), sp, (t, a) => {
      const w = 0.05 * Math.sin(Math.PI * Math.pow(t, 0.75)) + 0.012 * (1 - t), th = 0.014 * (1 - t * 0.7);
      const c = Math.cos(a), si = Math.sin(a);
      return [c * w, si * th + 0.02 * (c * c) * (1 - t)];
    }, { up: V(0, 0, 1) });
    addH("fur", ear.paint((p, n, u) => (Math.sin(u * TAU) > 0.2 ? C("#e2c3a6") : BROWN.clone().lerp(DARK, 0.25))).uvs(() => ATLAS_PLAIN), eb);
  }
  // shoxlar: tarmoqli, tagi to'q, uchlari och
  const antlerPaint = (p, n, u, t) => C("#6e4f34").lerp(C("#c6aa80"), sstep(0.0, 0.5, t)).lerp(C("#f2e8d6"), sstep(0.55, 1, t));
  for (const s of [-1, 1]) {
    const beamPts = [V(s * 0.045, 0.1, 0.035), V(s * 0.09, 0.24, -0.02), V(s * 0.16, 0.4, -0.07), V(s * 0.2, 0.54, -0.03), V(s * 0.19, 0.66, 0.06), V(s * 0.15, 0.73, 0.13)];
    const beam = curve(beamPts);
    addH("fur", tube(S(36), S(10), beam, (t) => mix(0.032, 0.014, t) * rounded(1, 1, 0, 0.05)(t))).paint(antlerPaint).uvs(() => ATLAS_PLAIN);
    addH("fur", tube(S(20), 6, (t, out) => out.set(s * 0.045 + Math.cos(t * TAU) * 0.03, 0.105 + Math.sin(t * TAU * 5) * 0.004, 0.035 + Math.sin(t * TAU) * 0.03), () => 0.011)).paint("#5a3f2a").uvs(() => ATLAS_PLAIN);
    const tines = [[0.1, V(s * 0.01, 0.06, 0.16), 0.016], [0.34, V(s * 0.04, 0.1, 0.13), 0.014], [0.55, V(s * 0.07, 0.08, -0.1), 0.012], [0.76, V(s * 0.08, 0.12, 0.03), 0.011], [0.88, V(s * -0.03, 0.1, 0.08), 0.01]];
    for (const [t0, off, r0] of tines) {
      const p0 = beam(t0, V()), p2 = p0.clone().add(off), p1 = p0.clone().lerp(p2, 0.5).add(V(0, off.length() * 0.18, 0));
      addH("fur", tube(S(14), 7, curve([p0, p1, p2]), (t) => mix(r0 * 1.15, r0 * 0.45, t) * rounded(1, 1, 0, 0.15)(t))).paint((p, n, u, t) => antlerPaint(p, n, u, 0.45 + t * 0.55)).uvs(() => ATLAS_PLAIN);
    }
  }
  // yugan: qizil tasma, yonoqda oltin gul
  const bridle = (pts, closed) => addH("cloth", loft(S(closed ? 40 : 24), 6, curve(pts, closed), (t, a) => [Math.cos(a) * 0.009, Math.sin(a) * 0.016]).paint("#b5182c").uvs(() => ATLAS_PLAIN));
  const nb = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; nb.push(V(Math.cos(a) * 0.08, -0.058 + Math.sin(a) * 0.072, 0.235 + Math.sin(a) * 0.02)); }
  bridle(nb, true);
  for (const s of [-1, 1]) {
    bridle([V(s * 0.079, -0.058, 0.235), V(s * 0.095, 0.0, 0.19), V(s * 0.1, 0.07, 0.07), V(s * 0.06, 0.13, -0.02), V(0, 0.145, -0.035)], false);
    addH("metal", wrap(10, 8, (x, y, z) => sdEllipsoid(x - s * 0.1, y - 0.0, z - 0.19, 0.012, 0.022, 0.022), s * 0.1, 0, 0.19, 0.06).paint("#f1c766"));
  }
  const hm = new THREE.Matrix4().makeTranslation(HEAD.x, HEAD.y, HEAD.z).multiply(new THREE.Matrix4().makeScale(HS, HS, HS));
  for (const P of hp) P.apply(hm);

  /* --- jabduq: qizil bo'yinbog' + qo'ng'iroqchalar, belbog', ko'k egar va oltin halqa --- */
  const ringAround = (t, sc, off = 0) => { const f = neck.frames, j = Math.round(t * (f.pts.length - 1)), [rx, rt, rb] = neckR(t); return (u, out) => { const a = u * TAU, s = Math.sin(a); return out.copy(f.pts[j]).addScaledVector(f.X[j], Math.cos(a) * (rx + sc)).addScaledVector(f.Y[j], s * ((s > 0 ? rt : rb) + sc)).addScaledVector(f.pts[Math.min(j + 1, f.pts.length - 1)].clone().sub(f.pts[j]).normalize(), off); }; };
  const collarT = 0.2;
  const collar = add("cloth", loft(S(56), S(10), ringAround(collarT, 0.03), (t, a) => [Math.cos(a) * 0.022, Math.sin(a) * 0.042]));
  collar.paint("#b8192e").uvs(() => ATLAS_PLAIN).weights(() => [[B.neck, 0.5], [B.body, 0.5]]);
  for (const off of [-0.04, 0.04]) add("metal", tube(S(56), 6, ringAround(collarT, 0.042, off), () => 0.008)).paint("#f1c766").weights(() => [[B.neck, 0.5], [B.body, 0.5]]);
  const ringF = ringAround(collarT, 0.06);
  for (let i = 0; i < 7; i++) {
    const u = 0.75 + (i - 3) * 0.06, c = ringF(u, V()).add(V(0, -0.03, 0));
    const bell = add("metal", wrap(S(14), S(12), (x, y, z) => smax(Math.hypot(x - c.x, y - c.y, z - c.z) - 0.027, -(Math.abs(y - c.y + 0.004) - 0.002), 0.003), c.x, c.y, c.z, 0.06));
    bell.paint((p) => (p.y < c.y - 0.008 && Math.abs(p.x - c.x) < 0.004 ? C("#3a2a10") : C("#f3c95c"))).weights(() => [[B.neck, 0.5], [B.body, 0.5]]);
  }
  // belbog' (old oyoqlar ortida) va egar
  const girthZ = 0.1, gc = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU, dx = Math.cos(a), dy = Math.sin(a); let lo = 0, hi = 0.6;
    for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (bodySDF(dx * m, 1.03 + dy * m, girthZ) < 0) lo = m; else hi = m; }
    gc.push(V(dx * (lo + 0.008), 1.03 + dy * (lo + 0.008), girthZ));
  }
  add("cloth", loft(S(80), 6, curve(gc, true), (t, a) => [Math.cos(a) * 0.006, Math.sin(a) * 0.04], { up: V(0, 0, 1) })).paint("#b8192e").uvs(() => ATLAS_PLAIN).rigid(B.body);
  const saddle = wrap(S(30), S(20), (x, y, z) => smax(sdEllipsoid(x, y - 1.03, z - girthZ, 0.25, 0.265, 0.15), -(y - 1.15), 0.02), 0, 1.22, girthZ, 0.4);
  add("cloth", saddle).paint((p) => (Math.abs(p.z - girthZ) > 0.115 || p.y < 1.17 ? C("#f2c862") : C("#2153c4").lerp(C("#163c96"), sstep(1.28, 1.18, p.y)))).uvs(() => ATLAS_PLAIN).rigid(B.body);
  add("metal", tube(S(26), S(8), (t, out) => out.set(0, 1.34 + Math.sin(t * TAU) * 0.05, girthZ + Math.cos(t * TAU) * 0.05), () => 0.012)).paint("#f1c766").rigid(B.body);
  add("metal", wrap(10, 8, (x, y, z) => sdEllipsoid(x, y - 1.28, z - girthZ, 0.03, 0.02, 0.03), 0, 1.28, girthZ, 0.06)).paint("#f1c766").rigid(B.body);

  return {
    parts,
    anchors: { collarL: ringF(0.5, V()), collarR: ringF(0.0, V()), saddle: V(0, 1.34, girthZ), head: HEAD.clone().add(V(0, -0.02, 0.2).multiplyScalar(HS)) },
    // yumshoq soya sharlari (bug'u koordinatalarida)
    occluders: [[0, 1.03, 0, 0.22], [0, 1.0, 0.28, 0.2], [0, 1.07, -0.31, 0.2], [0, 1.64, 0.84, 0.11], [0, 1.3, 0.56, 0.1]],
  };
}
