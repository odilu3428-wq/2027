// Chana: qizil lak, oltin islimiy naqsh, jingalak oltin chang'ilar, baxmal o'rindiq, fonuslar, sovg'a qopi.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { panelUV, PANEL_PLAIN, ATLAS_PLAIN } from "./heroMaterials.js";
import { TAU, sstep, mix, fbm3, noise3, rand, sdEllipsoid, sdCapsule, smin, loft, tube, curve, wrap, rounded, fromGeometry, Part } from "./sculpt.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);

// yon taxta konturi (z — oldinga, y — yuqoriga): oldinda oqqush bo'ynidek jingalak, Qor bobo yonida past, orqada baland
const FRONT = [[0.95, 0.34], [1.2, 0.42], [1.4, 0.6], [1.5, 0.86], [1.49, 1.1], [1.4, 1.27], [1.26, 1.33], [1.14, 1.27]];
const TOP = [[1.14, 1.27], [1.07, 1.14], [0.95, 1.0], [0.7, 0.9], [0.3, 0.85], [-0.2, 0.86], [-0.62, 0.88], [-0.9, 0.95], [-1.08, 1.12], [-1.2, 1.34], [-1.32, 1.48], [-1.46, 1.53], [-1.56, 1.45]];
const BACK = [[-1.56, 1.45], [-1.58, 1.2], [-1.54, 0.8], [-1.5, 0.5], [-1.45, 0.34]];
function sample(pts, n) { const c = new THREE.CatmullRomCurve3(pts.map(([z, y]) => V(z, y, 0)), false, "centripetal"); return c.getSpacedPoints(n).map((p) => [p.x, p.y]); }
export const OUTLINE = [...sample(FRONT, 40), ...sample(TOP, 90).slice(1), ...sample(BACK, 24).slice(1), ...sample([[-1.45, 0.34], [-0.25, 0.34], [0.95, 0.34]], 30).slice(1, -1)];
const TOP_EDGE = sample(TOP, 120);
export const flare = (y) => 0.11 * Math.pow(Math.max(0, (y - 0.34) / 1.2), 1.6);    // yon devorlar yuqoriga kengayadi
const X_IN = 0.6;

export function sdRoundBox(x, y, z, bx, by, bz, r) {
  const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

export function buildSleigh(kit, bone, detail = 1) {
  const S = (n) => Math.max(6, Math.round(n * detail));
  const b = bone("sleigh", null, V(0, 0, 0));
  const parts = [];
  const add = (mat, P) => { P.rigid(b); parts.push(P); kit.add(mat, P); return P; };
  const gold = C("#f0c35e"), goldDeep = C("#c99236");
  const goldPaint = (p) => gold.clone().lerp(goldDeep, 0.35 + 0.35 * Math.sin(p.x * 31 + p.y * 17 + p.z * 23));

  /* --- yon taxtalar (ekstruziya, chetlari yumaloq) --- */
  const shape = new THREE.Shape(); OUTLINE.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  for (const s of [1, -1]) {
    let g = new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.016, bevelSegments: 3, curveSegments: 4 });
    g.rotateY(-Math.PI / 2); g.translate(s > 0 ? X_IN + 0.045 : -X_IN, 0, 0);
    g.deleteAttribute("uv"); g.deleteAttribute("normal"); g = mergeVertices(g, 1e-5); g.computeVertexNormals();
    const P = fromGeometry(g);
    P.warp((p) => { p.x += s * flare(p.y); });
    for (let i = 0; i < P.n; i++) { const [u, v] = panelUV(P.pos[i * 3 + 2], P.pos[i * 3 + 1]); P.uv[i * 2] = u; P.uv[i * 2 + 1] = v; }
    add("lacquer", P);
    // ustki chetidagi oltin hoshiya va ikki uchidagi jingalaklar
    const edge = curve(TOP_EDGE.map(([z, y]) => V(s * (X_IN + 0.03 + flare(y)), y + 0.012, z)));
    add("metal", tube(S(160), S(10), edge, rounded(0.026, 0.026, 0.01, 0.01))).paint(goldPaint);
    const spiral = (cz, cy, r0, turns, dir) => {
      const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = dir * t * turns * TAU, r = r0 * (1 - 0.82 * t); pts.push(V(s * (X_IN + 0.072 + flare(cy)), cy + Math.sin(a) * r, cz + Math.cos(a) * r)); }
      return add("metal", tube(S(70), S(8), curve(pts), (t) => mix(0.024, 0.012, t) * rounded(1, 1, 0.02, 0.04)(t))).paint(goldPaint);
    };
    spiral(1.27, 1.17, 0.12, 1.25, 1); spiral(-1.44, 1.36, 0.1, 1.25, -1);
    spiral(0.9, 0.58, 0.07, 1.1, 1); spiral(-1.25, 0.62, 0.07, 1.1, -1);
    // pastki chetida oltin chiziq
    add("metal", tube(S(60), S(8), curve([V(s * (X_IN + 0.03), 0.345, -1.46), V(s * (X_IN + 0.03), 0.345, 0.95), V(s * (X_IN + 0.03 + flare(0.42)), 0.42, 1.2)]), () => 0.016)).paint(goldPaint);
  }
  /* --- pol, old va orqa devor (lak) --- */
  const plate = (pts, w, th) => {
    const sp = curve(pts.map(([z, y]) => V(0, y, z)));
    return add("lacquer", loft(S(40), S(16), sp, (t, a) => { const c = Math.cos(a), si = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), 0.25) * th, Math.sign(si) * Math.pow(Math.abs(si), 0.25) * w(t)]; }, { up: V(1, 0, 0) })).uvs(() => PANEL_PLAIN);
  };
  plate([[-1.45, 0.38], [-0.3, 0.38], [0.95, 0.38]], () => X_IN + 0.01, 0.04);
  plate([[0.92, 0.36], [1.17, 0.44], [1.37, 0.62], [1.46, 0.86], [1.45, 1.08], [1.36, 1.24]], (t) => X_IN + 0.01 + flare(mix(0.36, 1.2, t)), 0.025);
  plate([[-1.43, 0.36], [-1.48, 0.6], [-1.52, 0.95], [-1.53, 1.25], [-1.48, 1.42]], (t) => X_IN + 0.01 + flare(mix(0.36, 1.4, t)), 0.025);
  // suyanchiq (Qor bobo orqasida) — oltin hoshiyali
  plate([[-0.99, 0.4], [-1.02, 0.8], [-1.07, 1.14]], (t) => X_IN + flare(mix(0.4, 1.14, t)) - 0.005, 0.03);
  add("metal", tube(S(40), S(8), curve([V(-0.66, 1.15, -1.08), V(0, 1.17, -1.08), V(0.66, 1.15, -1.08)]), rounded(0.022, 0.022, 0.03, 0.03))).paint(goldPaint);

  /* --- baxmal o'rindiq va suyanchiq yostig'i (tugmali) --- */
  const velvet = (p) => C("#8c1426").lerp(C("#5a0a18"), 0.3 + 0.3 * noise3(p.x * 6, p.y * 6, p.z * 6));
  const tuft = (u, v) => { let d = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j += 2) d += Math.exp(-((u - i * 0.36) ** 2 + (v - j * 0.15) ** 2) / 0.0035); return d; };
  const seat = wrap(S(56), S(36), (x, y, z) => sdRoundBox(x, y - 0.53, z + 0.63, 0.59, 0.12, 0.34, 0.08) + 0.018 * tuft(x, z + 0.63) * sstep(0.56, 0.64, y), 0, 0.52, -0.63, 0.9);
  add("cloth", seat).paint(velvet).uvs(() => ATLAS_PLAIN);
  const back = wrap(S(48), S(32), (x, y, z) => sdRoundBox(x, y - 0.86, z + 0.955, 0.58, 0.26, 0.06, 0.05) + 0.016 * tuft(x, y - 0.86) * sstep(-0.93, -0.9, z), 0, 0.86, -0.95, 0.8);
  add("cloth", back).paint(velvet).uvs(() => ATLAS_PLAIN);
  for (const [x, y, z] of [...[-0.36, 0, 0.36].flatMap((x) => [[x, 0.655, -0.78], [x, 0.655, -0.48]]), ...[-0.36, 0, 0.36].flatMap((x) => [[x, 1.01, -0.895], [x, 0.71, -0.895]])]) {
    add("metal", wrap(8, 6, (px, py, pz) => Math.hypot(px - x, py - y, pz - z) - 0.014, x, y, z, 0.04)).paint("#f5cf72");
  }

  /* --- chang'ilar: oltin, oldi katta jingalak --- */
  for (const s of [1, -1]) {
    const x = s * 0.53;
    const rail = [V(x, 0.2, -1.7), V(x, 0.09, -1.55), V(x, 0.06, -1.2), V(x, 0.06, 0.4), V(x, 0.07, 1.3), V(x, 0.16, 1.66), V(x, 0.42, 1.88), V(x, 0.7, 1.86), V(x, 0.82, 1.7), V(x, 0.74, 1.56), V(x, 0.62, 1.58), V(x, 0.6, 1.68), V(x, 0.66, 1.72)];
    add("metal", tube(S(200), S(12), curve(rail), rounded(0.038, 0.03, 0.01, 0.03))).paint(goldPaint);
    // S-shaklidagi tirgaklar
    for (const z of [-1.2, -0.35, 0.55]) {
      const st = [V(x, 0.07, z - 0.1), V(x, 0.16, z - 0.12), V(x * 1.04, 0.24, z + 0.02), V(x * 1.08, 0.36, z + 0.06)];
      add("metal", tube(S(24), S(8), curve(st), () => 0.017)).paint(goldPaint);
      add("metal", wrap(10, 8, (px, py, pz) => Math.hypot(px - x, py - 0.165, pz - (z - 0.11)) - 0.03, x, 0.165, z - 0.11, 0.08)).paint(goldPaint);
    }
  }

  /* --- fonuslar: old burchaklarda iliq nur --- */
  const glowParts = [];
  for (const s of [1, -1]) {
    const bx = s * (X_IN + 0.17), by = 1.08, bz = 0.97;
    add("metal", tube(S(20), S(8), curve([V(s * (X_IN + 0.05 + flare(0.98)), 0.98, bz - 0.05), V(s * (X_IN + 0.12), 0.96, bz), V(bx, by - 0.09, bz)]), () => 0.012)).paint(goldPaint);
    const glass = wrap(S(16), S(12), (x, y, z) => sdCapsule(x, y, z, bx, by - 0.04, bz, bx, by + 0.05, bz, 0.045), bx, by, bz, 0.2);
    glowParts.push(add("glow", glass).paint((p) => C("#ffe2a6").lerp(C("#ffb24a"), sstep(by + 0.06, by - 0.06, p.y)).multiplyScalar(1.15)));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; add("metal", tube(6, 6, curve([V(bx + Math.cos(a) * 0.05, by - 0.075, bz + Math.sin(a) * 0.05), V(bx + Math.cos(a) * 0.052, by + 0.08, bz + Math.sin(a) * 0.052)]), () => 0.006)).paint(goldPaint); }
    for (const yy of [by - 0.08, by + 0.085]) add("metal", tube(S(24), 6, (t, out) => out.set(bx + Math.cos(t * TAU) * 0.055, yy, bz + Math.sin(t * TAU) * 0.055), () => 0.01)).paint(goldPaint);
    add("metal", wrap(S(14), S(10), (x, y, z) => sdEllipsoid(x - bx, y - by - 0.1, z - bz, 0.062, 0.035, 0.062), bx, by + 0.1, bz, 0.15)).paint(goldPaint);
    add("metal", wrap(8, 6, (x, y, z) => Math.hypot(x - bx, y - by - 0.15, z - bz) - 0.016, bx, by + 0.15, bz, 0.05)).paint(goldPaint);
  }

  /* --- sovg'a qopi (qizil baxmal, oltin arqon) va sovg'alar --- */
  const sackSDF = (x, y, z) => {
    let d = sdEllipsoid(x - 0.04, y - 0.8, z + 1.26, 0.42, 0.38, 0.19);                 // suyanchiq va orqa devor orasida
    d = smin(d, sdEllipsoid(x - 0.03, y - 1.14, z + 1.24, 0.37, 0.24, 0.25), 0.12);        // tepasi suyanchiq ustidan bo'rtib chiqadi
    d = smin(d, sdCapsule(x, y, z, 0.03, 1.2, -1.23, 0.0, 1.42, -1.2, 0.1, 0.13), 0.12);
    return d - 0.035 * (fbm3(x * 5, y * 5, z * 5) - 0.5) - 0.02 * Math.max(0, Math.sin(Math.atan2(z + 1.24, x) * 9 + y * 6)) * sstep(1.05, 1.3, y);
  };
  add("cloth", wrap(S(56), S(44), sackSDF, 0.03, 0.95, -1.23, 0.9)).paint((p) => C("#b51b2b").lerp(C("#6f0a16"), 0.35 + 0.4 * (1 - sstep(0.5, 1.25, p.y)))).uvs(() => ATLAS_PLAIN);
  add("metal", tube(S(36), S(8), (t, out) => out.set(0.02 + Math.cos(t * TAU) * 0.135, 1.27 + Math.sin(t * TAU * 2) * 0.008, -1.22 + Math.sin(t * TAU) * 0.12), () => 0.018)).paint(goldPaint);
  add("metal", tube(S(20), 6, curve([V(0.14, 1.27, -1.2), V(0.2, 1.12, -1.08), V(0.22, 0.98, -1.03)]), rounded(0.014, 0.01, 0, 0.1))).paint(goldPaint);
  const giftCols = [["#1f63d6", "#f4f6ff"], ["#18a06a", "#f3c969"], ["#f2f4fa", "#d0263a"], ["#8a3fd0", "#f3c969"], ["#f0a52a", "#ffffff"]];
  const gift = (x, y, z, w, h, d, ry, rx, ci) => {
    const [c, r] = giftCols[ci % giftCols.length];
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), V(1, 1, 1));
    const box = wrap(S(20), S(16), (px, py, pz) => sdRoundBox(px, py, pz, w / 2, h / 2, d / 2, 0.012), 0, 0, 0, 0.6);
    add("gloss", box.apply(m)).paint(c);
    for (const [sx, sz] of [[1.02, 0.18], [0.18, 1.02]]) {
      const rb = wrap(S(14), S(10), (px, py, pz) => sdRoundBox(px, py, pz, (w / 2) * sx, h / 2 + 0.004, (d / 2) * sz, 0.004), 0, 0, 0, 0.6);
      add("metal", rb.apply(m)).paint(r);
    }
    for (const sd of [-1, 1]) {
      const loop = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * TAU; loop.push(V(sd * (0.012 + (0.5 - 0.5 * Math.cos(a)) * w * 0.22), h / 2 + 0.012 + Math.sin(a) * h * 0.16, 0)); }
      add("metal", loft(S(24), S(8), curve(loop), (t, a) => [Math.cos(a) * 0.004, Math.sin(a) * 0.022]).apply(m)).paint(r);
    }
  };
  gift(-0.17, 1.5, -1.25, 0.2, 0.18, 0.2, 0.4, 0.25, 0);
  gift(0.16, 1.47, -1.17, 0.16, 0.2, 0.16, -0.3, -0.2, 1);
  gift(0.02, 1.58, -1.3, 0.14, 0.14, 0.14, 0.9, 0.1, 3);
  gift(-0.42, 0.56, -1.3, 0.24, 0.3, 0.24, 0.3, 0, 2);
  gift(0.45, 0.53, -1.32, 0.22, 0.24, 0.22, -0.4, 0, 4);
  return { bone: b, parts, glowParts, occluders: [[0.04, 0.95, -1.25, 0.3], [0, 0.53, -0.63, 0.2]] };
}
