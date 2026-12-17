// Elflar to'dasi: bitta andoza GPU'da 34 marta chiziladi (instancing). Har bir elfning suyaklari, palitrasi
// va qo'shimchalari bitta ma'lumot teksturasida turadi (bir qator — bitta elf), shuning uchun butun to'da
// ~7 ta chizishda chiziladi, suyaklar esa tirsak, tizza, bo'yinni silliq egadi.
// Harakatlar protsedural: oyoqlar IK bilan yerga aniq qo'yiladi (sirpanmaydi), tezlikka qarab yurish
// yugurishga o'tadi; shapka uchi, o'rimlar va fonus inertsiya bilan tebranadi; yetib kelgach kameraga
// qaraydi, ko'z qisadi, qo'l silkitadi; Qor bobo jo'naganda sakrab xursand bo'ladi.
import * as THREE from "three";
import { clamp, smooth, lerp } from "../core/math.js";
import { look } from "./heroMaterials.js";
import { buildElfTemplate, mergeElf, ELF_BONES, BI, N_SLOTS, VAR, SLOT } from "./elf.js";

const NB = ELF_BONES.length, PAL0 = NB * 4, FLAGS = PAL0 + N_SLOTS, TEX_W = FLAGS + 1;
const PAR = ELF_BONES.map(([, p]) => (p ? BI[p] : -1));
const REST = ELF_BONES.map(([, , p]) => new THREE.Vector3(...p));
const LOCAL = REST.map((r, i) => (PAR[i] < 0 ? r.clone() : r.clone().sub(REST[PAR[i]])));
const TAU = Math.PI * 2;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- sheyder: suyaklar teksturadan, palitra va qo'shimchalar ---------- */
const PARS = /* glsl */`
uniform highp sampler2D uElf;
attribute vec4 elfBI;
attribute vec4 elfBW;
attribute vec2 elfSG;
mat4 elfM;
mat4 elfBone(float b) {
  int x = int(b + 0.5) * 4, y = gl_InstanceID;
  return mat4(texelFetch(uElf, ivec2(x, y), 0), texelFetch(uElf, ivec2(x + 1, y), 0), texelFetch(uElf, ivec2(x + 2, y), 0), texelFetch(uElf, ivec2(x + 3, y), 0));
}
mat4 elfSkin() {
  mat4 m = elfBone(elfBI.x) * elfBW.x;
  if (elfBW.y > 0.0) m += elfBone(elfBI.y) * elfBW.y;
  if (elfBW.z > 0.0) m += elfBone(elfBI.z) * elfBW.z;
  if (elfBW.w > 0.0) m += elfBone(elfBI.w) * elfBW.w;
  return m;
}
vec3 elfPal(float s) { return texelFetch(uElf, ivec2(${PAL0} + int(s + 0.5) - 1, gl_InstanceID), 0).rgb; }
bool elfShown() {
  int g = int(elfSG.y + 0.5);
  if (g == 0) return true;
  int m = int(texelFetch(uElf, ivec2(${FLAGS}, gl_InstanceID), 0).r + 0.5);
  return ((m >> (g - 1)) & 1) == 1;
}
`;
function elfify(mat, tex, tag) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.uniforms.uElf = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\n" + PARS)
      .replace("void main() {", "void main() {\n\tif (!elfShown()) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }\n\telfM = elfSkin();")
      .replace("#include <skinnormal_vertex>", "objectNormal = mat3(elfM) * objectNormal;")
      .replace("#include <skinning_vertex>", "transformed = (elfM * vec4(transformed, 1.0)).xyz;")
      .replace("#include <color_vertex>", "#include <color_vertex>\n\tif (elfSG.x > 0.5) vColor.rgb *= elfPal(elfSG.x);");
  };
  mat.customProgramCacheKey = () => "elf-" + tag + "-" + (prevKey ? prevKey.call(mat) : "");
  return mat;
}

/* ---------- ranglar va qo'shimchalar ---------- */
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const OUTFITS = [   // [to'n va shapka, yoqa/paypoq/jiyak]
  ["#1d6b39", "#c3172f"], ["#b5142b", "#1d6b39"], ["#0f5a3b", "#d8aa3e"], ["#c01d36", "#f1ede4"], ["#24753f", "#f1ede4"],
  ["#7c1426", "#d8aa3e"], ["#1d6b39", "#d8aa3e"], ["#1f4fae", "#f1ede4"], ["#a8122a", "#d8aa3e"], ["#2f6b2e", "#c3172f"],
];
const HAIR = ["#6b3d1f", "#3b2416", "#c98a3a", "#a8461d", "#1d1714", "#d9b26c", "#7a4b28", "#2a1c14"];
const SKIN = ["#f2c8a8", "#e9b48f", "#dca17a", "#c88a64", "#ab704d", "#8c5839", "#f6d3b8", "#e3ab86"];
const SHOES = ["#2b1a12", "#5c1b16", "#1f3d26", "#7a4a22", "#3a2a22"];
const IRIS = ["#4b7fb8", "#5b8a4a", "#6b4423", "#3b2a1c", "#7d6a3a", "#3f6c8c"];
const SCARF = ["#c3172f", "#ece6da", "#d8aa3e", "#1d6b39", "#2b4c9a"];
const GIFT = [["#b3122b", "#f3c969"], ["#1f3e9e", "#f4f8ff"], ["#d9a93a", "#b3122b"], ["#17684a", "#f3c969"], ["#eef0f6", "#c8102e"], ["#6b3fa0", "#f3c969"]];
const lin = (h) => new THREE.Color(h);

/* ---------- skelet: oddiy FK va ikki suyakli IK (elf koordinatalarida) ---------- */
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _pp = new THREE.Vector3(), _mid = new THREE.Vector3(), _end = new THREE.Vector3();
const _r1 = new THREE.Vector3(), _r2 = new THREE.Vector3(), _d1 = new THREE.Vector3(), _d2 = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _e = new THREE.Euler();
const _m = new THREE.Matrix4(), _root = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
class Pose {
  constructor() {
    this.q = REST.map(() => new THREE.Quaternion()); this.t = REST.map(() => new THREE.Vector3());
    this.wq = REST.map(() => new THREE.Quaternion()); this.wp = REST.map(() => new THREE.Vector3());
  }
  reset() { for (let b = 0; b < NB; b++) { this.q[b].identity(); this.t[b].set(0, 0, 0); } }
  rot(b, x, y, z, order = "XYZ") { this.q[b].setFromEuler(_e.set(x, y, z, order)); }
  solve(from = 0) {
    for (let b = from; b < NB; b++) {
      const p = PAR[b];
      _v.copy(LOCAL[b]).add(this.t[b]);
      if (p < 0) { this.wp[b].copy(_v); this.wq[b].copy(this.q[b]); }
      else { this.wp[b].copy(_v.applyQuaternion(this.wq[p])).add(this.wp[p]); this.wq[b].multiplyQuaternions(this.wq[p], this.q[b]); }
    }
  }
}
// a — yuqori suyak (son/yelka), b — pastki (boldir/bilak), c — uchi (oyoq/qo'l). target — c qayerda bo'lsin, pole — tizza/tirsak yo'nalishi
function ik2(P, a, b, c, target, pole) {
  const pa = P.wp[a], L1 = LOCAL[b].length(), L2 = LOCAL[c].length();
  _d.subVectors(target, pa); const raw = _d.length(); _d.divideScalar(raw || 1e-6);
  const D = clamp(raw, Math.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4);
  const cosA = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  _pp.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  _mid.copy(pa).addScaledVector(_d, L1 * cosA).addScaledVector(_pp, L1 * sinA);
  _end.copy(pa).addScaledVector(_d, D);
  _qa.setFromUnitVectors(_r1.copy(LOCAL[b]).normalize(), _d1.subVectors(_mid, pa).normalize());
  _qb.setFromUnitVectors(_r2.copy(LOCAL[c]).normalize().applyQuaternion(_qa), _d2.subVectors(_end, _mid).normalize()).multiply(_qa);
  P.q[a].copy(P.wq[PAR[a]]).invert().multiply(_qa);
  P.q[b].copy(_qa).invert().multiply(_qb);
  P.wq[a].copy(_qa); P.wq[b].copy(_qb);
}
// suyakning dunyo (elf) aylanishini berish: mahalliy = otaning teskarisi × kerakli
function setWorld(P, b, wq) { P.q[b].copy(P.wq[PAR[b]]).invert().multiply(wq); }
const spring = (s, target, dt, k, c) => { const n = dt > 0.02 ? 2 : 1, h = dt / n; for (let i = 0; i < n; i++) { s.v += (-k * (s.x - target) - c * s.v) * h; s.x += s.v * h; } };
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };

export function createElfCrowd(n, { detail = 1, shadows = true, seed = 2027 } = {}) {
  const R = rng(seed);
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  /* --- ma'lumot teksturasi --- */
  const data = new Float32Array(TEX_W * n * 4);
  const tex = new THREE.DataTexture(data, TEX_W, n, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;

  /* --- elflar: ranglar, qo'shimchalar, bo'y --- */
  const elves = [];
  for (let i = 0; i < n; i++) {
    let mask = 0; const on = (v) => { mask |= 1 << (v - 1); };
    const old = i % 13 === 5;                          // keksa elflar: oq soch, soqol, ko'pincha ko'zoynak
    on(R() < (old ? 0.15 : 0.42) ? VAR.hairLong : VAR.hairShort);
    on(R() < 0.66 ? VAR.hatLong : VAR.hatPom);
    if (old) { on(VAR.beard); if (R() < 0.75) on(VAR.glasses); } else if (R() < 0.1) on(VAR.glasses);
    if (R() < 0.3) on(VAR.scarf);
    const prop = R(); if (prop < 0.3) on(VAR.gift); else if (prop < 0.52) on(VAR.lantern);
    const outfit = OUTFITS[i % OUTFITS.length], skin = pick(SKIN), gloves = R() < 0.35;
    const pal = [outfit[0], outfit[1], old ? (R() < 0.5 ? "#e9e6df" : "#c9c6c0") : pick(HAIR), skin, pick(SHOES), gloves ? (R() < 0.5 ? outfit[1] : "#f1ede4") : skin, pick(SCARF), pick(IRIS)];
    const g = pick(GIFT); pal.push(g[0], g[1]);
    const row = i * TEX_W * 4;
    pal.forEach((h, k) => { const c = lin(h); data.set([c.r, c.g, c.b, 1], row + (PAL0 + k) * 4); });
    data[row + FLAGS * 4] = mask;
    const young = !old && R() < 0.18;
    elves.push({
      i, mask, old, x: 0, y: 0, z: 0, yaw: 0, speed: 0, arrived: false,
      scale: young ? 0.8 + R() * 0.06 : 0.92 + R() * 0.14, width: 0.96 + R() * 0.1,
      v: 0, act: 0, run: 0, ph: R(), seed: R() * 100, turnK: 0, prevYaw: undefined,
      gift: !!(mask & (1 << (VAR.gift - 1))), lantern: !!(mask & (1 << (VAR.lantern - 1))),
      lookY: 0, lookP: 0, lookT: R() * 3, lookMode: 0, blink: R() * 3, wave: 0, waveT: 3 + R() * 8, waveArm: R() < 0.5 ? 1 : -1, cheer: 0,
      hatX: { x: 0, v: 0 }, hatY: { x: 0, v: 0 }, brX: { x: 0, v: 0 }, brZ: { x: 0, v: 0 }, lnX: { x: 0, v: 0 }, lnZ: { x: 0, v: 0 },
      hp: new THREE.Vector3(), hv: new THREE.Vector3(), ha: new THREE.Vector3(), first: true,
      pose: new Pose(),
    });
  }

  /* --- geometriya va materiallar --- */
  const tpl = buildElfTemplate(detail);
  const U = { rim: { value: new THREE.Color("#9db8ff") }, rimK: { value: 0.34 }, envK: { value: 1 } };
  const M = {
    cloth: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.8, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color("#d9d9d9") }), { rim: 0.85 }, U),
    skin: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, sheen: 0.5, sheenRoughness: 0.45, sheenColor: new THREE.Color("#ffad9a") }), { rim: 0.6, wrap: 0.24, fill: 0.16 }, U),
    hair: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.45, sheen: 0.6, sheenRoughness: 0.32, sheenColor: new THREE.Color("#fff0d8") }), { rim: 0.75, envSpec: 1.3, fill: 0.06 }, U),
    gloss: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05 }), { rim: 0.3, envSpec: 2.0 }, U),
    metal: look(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.28 }), { rim: 0.4, envSpec: 3.0, envDiff: 1.5 }, U),
    fur: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.9, sheen: 0.3, sheenRoughness: 0.6, sheenColor: new THREE.Color("#d9d2c8") }), { rim: 0.75, envDiff: 1.25 }, U),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  const depth = elfify(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), tex, "depth");
  const meshes = [];
  let verts = 0;
  for (const mat in tpl.parts) {
    const geo = mergeElf(tpl.parts[mat]); geo.instanceCount = n;
    verts += geo.attributes.position.count;
    const mesh = new THREE.Mesh(geo, elfify(M[mat], tex, mat));
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.castShadow = shadows && mat !== "glow"; mesh.customDepthMaterial = depth;
    meshes.push(mesh);
  }

  /* --- harakatlar --- */
  const target = new THREE.Vector3(), pole = new THREE.Vector3(), lookW = new THREE.Vector3(), qf = new THREE.Quaternion(), qy = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const headW = new THREE.Vector3(), nv = new THREE.Vector3();
  function animate(e, t, dt, cam, mood) {
    const P = e.pose; P.reset();
    e.v += (e.speed - e.v) * (1 - Math.exp(-dt * 7));
    const vl = e.v / e.scale, moving = e.v > 0.06;
    e.act += ((moving ? 1 : 0) - e.act) * (1 - Math.exp(-dt * (moving ? 6 : 4)));
    e.run += (sstep(1.2, 1.75, e.v) - e.run) * (1 - Math.exp(-dt * 4));
    // joyida burilish (kameraga o'girilish): oyoqlar joyida navbatma-navbat ko'tariladi
    const yr = dt > 1e-4 ? angDiff(e.prevYaw ?? e.yaw, e.yaw) / dt : 0; e.prevYaw = e.yaw;
    e.turnK += ((!moving && Math.abs(yr) > 0.35 ? 1 : 0) - e.turnK) * (1 - Math.exp(-dt * 8));
    const act = e.act, run = e.run, gait = Math.max(act, e.turnK);
    const stride = lerp(0.4 + 0.2 * Math.min(vl, 1.4), 0.7 + 0.28 * vl, run);
    if (gait > 0.01) e.ph = (e.ph + dt * (act * vl / stride + (1 - act) * e.turnK * 1.3)) % 1;
    const ph = e.ph, duty = lerp(0.6, 0.37, run);
    const cheer = e.cheer += ((mood.cheer && e.arrived ? 1 : 0) - e.cheer) * (1 - Math.exp(-dt * 3));
    // sakrash (xursandchilik): har elf o'z ritmida
    const jc = (t * 1.5 + e.seed) % 1, jump = cheer * (jc < 0.5 ? Math.sin((jc / 0.5) * Math.PI) * 0.14 : 0);
    const crouch = cheer * (jc > 0.5 ? Math.sin(((jc - 0.5) / 0.5) * Math.PI) * 0.045 : 0);

    /* gavda: tebranish, chayqalish, burilish, oldinga engashish */
    const breath = Math.sin(t * 1.9 + e.seed) * 0.5 + 0.5;
    const bobPh = lerp(0.3, 0.43, run), bob = Math.cos(TAU * 2 * (ph - bobPh)) * lerp(0.011, 0.026, run) * act;
    const sway = Math.sin(TAU * (ph - 0.05)) * lerp(0.012, 0.005, run) * act;
    const shift = (1 - act) * Math.sin(t * 0.45 + e.seed) * 0.012;                      // turganda og'irlikni almashtiradi
    P.t[BI.pelvis].set(sway + shift, -lerp(0.012, 0.035, run) * act + bob - crouch - Math.abs(shift) * 0.4, 0);
    const pYaw = -Math.cos(TAU * ph) * lerp(0.07, 0.1, run) * act, pRoll = Math.sin(TAU * (ph - 0.05)) * lerp(0.035, 0.015, run) * act - shift * 2;
    P.rot(BI.pelvis, 0.02 * act, pYaw, pRoll);
    P.rot(BI.spine, lerp(0.03, 0.14, run) * act + 0.02 * cheer, -pYaw * 0.6, -pRoll * 0.5);
    P.rot(BI.chest, 0.02 * act - 0.015 * breath - 0.05 * cheer, -pYaw * 0.8, -pRoll * 0.4);
    P.t[BI.chest].y = breath * 0.002;
    P.solve();

    /* oyoqlar: IK bilan qadam (oyoq yerga tekkanda sirpanmaydi) */
    const lift = lerp(0.045, 0.11, run);
    for (const [k, s, off] of [["L", 1, 0], ["R", -1, 0.5]]) {
      const f = (ph + off) % 1;
      let z, y = 0.075, pitch;
      if (f < duty) {
        const u = f / duty; z = stride * duty * (0.5 - u);
        pitch = u < 0.15 ? -0.22 * (1 - u / 0.15) : 0.62 * sstep(0.68, 1, u);
      } else {
        const u = (f - duty) / (1 - duty), w = u * u * (3 - 2 * u);
        z = stride * duty * (w - 0.5); y += lift * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08)), 0.9);
        pitch = lerp(0.62, -0.22, sstep(0, 0.85, u));
      }
      z *= act; y = 0.075 + (y - 0.075) * (act + (1 - act) * e.turnK * 0.55); pitch *= act;
      // tovondan ko'tarilish: oyoq barmoq bo'g'imi atrofida aylanadi; qadam qo'yishda tovon atrofida
      let ay = y, az = z;
      if (pitch > 0) { ay = y - 0.055 + 0.055 * Math.cos(pitch) + 0.078 * Math.sin(pitch); az = z + 0.078 + 0.055 * Math.sin(pitch) - 0.078 * Math.cos(pitch); }
      else if (pitch < 0) { ay = y - 0.075 + 0.075 * Math.cos(pitch) - 0.04 * Math.sin(pitch); az = z - 0.04 + 0.075 * Math.sin(pitch) + 0.04 * Math.cos(pitch); }
      const fx = s * 0.066 * lerp(1, 0.78, run);
      target.set(fx, ay, az);
      ik2(P, BI["thigh" + k], BI["shin" + k], BI["foot" + k], target, pole.set(0, 0.15, 1));
      qy.setFromAxisAngle(Y, s * 0.07); qf.setFromEuler(_e.set(pitch, 0, 0)).premultiply(qy);
      setWorld(P, BI["foot" + k], qf);
      // oyoq barmoqlari tovon ko'tarilganda yerda qoladi, qadam boshida asta bo'shashadi
      P.rot(BI["toe" + k], pitch > 0 ? -pitch * (f < duty ? 1 : 1 - sstep(0, 0.3, (f - duty) / (1 - duty))) : 0, 0, 0);
    }

    /* qo'llar */
    const arm = lerp(0.32, 0.62, run) * act, elb = lerp(0.24, 1.35, run);
    const swingL = -Math.cos(TAU * (ph - 0.5)), swingR = -Math.cos(TAU * ph);
    const idleA = (1 - act) * 0.04 * Math.sin(t * 0.8 + e.seed);
    // salom (qo'l silkitish) va xursandchilik
    const waveK = e.wave, wv = Math.sin(t * 10 + e.seed) * 0.45;
    const armPose = (k, s, swing, free) => {
      if (!free) return;
      const up = Math.max(cheer, e.waveArm === s ? waveK : 0);
      P.rot(BI["arm" + k], lerp(arm * swing - idleA, -0.35, up), 0, s * lerp(0.06 + 0.1 * run + 0.03 * breath, 2.55, up), "XYZ");
      P.rot(BI["fore" + k], lerp(-elb - 0.12 * act * Math.max(0, -swing), -0.4, up), 0, s * up * (0.35 + wv) * (cheer > 0.5 ? 0.6 : 1));
      P.rot(BI["hand" + k], -0.1, 0, s * 0.05);
    };
    if (e.gift) {
      // sovg'a qutisini ikki qo'llab ushlaydi (IK bilan qutining yon tomonlariga)
      P.solve(BI.armL);
      for (const [k, s] of [["L", 1], ["R", -1]]) {
        target.set(s * 0.104, 0.03, -0.032).applyQuaternion(P.wq[BI.chest]).add(P.wp[BI.gift]);
        ik2(P, BI["arm" + k], BI["fore" + k], BI["hand" + k], target, pole.set(s * 0.9, -0.5, -0.7).applyQuaternion(P.wq[BI.chest]));
        qf.setFromEuler(_e.set(-1.15, 0, -s * 0.1)).premultiply(P.wq[BI.chest]);
        P.solve(BI["fore" + k]); setWorld(P, BI["hand" + k], qf);
      }
    } else armPose("L", 1, swingL, true);
    if (e.lantern) {
      P.rot(BI.armR, -0.32 + 0.08 * swingR * act, 0, -0.1);
      P.rot(BI.foreR, -0.85, 0, 0);
      P.rot(BI.handR, 0.25, 0, 0);
    } else if (!e.gift) armPose("R", -1, swingR, true);
    P.solve(BI.neck);

    /* bosh: kameraga yoki atrofga qaraydi, ko'z qisadi */
    _root.compose(_v.set(e.x, e.y + jump, e.z), _qc.setFromAxisAngle(Y, e.yaw), _d.set(e.scale * e.width, e.scale, e.scale * e.width));
    e.lookT -= dt;
    if (e.lookT < 0) { e.lookT = 1.5 + Math.random() * 3.5; e.lookMode = Math.random(); }
    if (!e.arrived) lookW.set(e.x + Math.sin(e.yaw) * 4, 1.1, e.z + Math.cos(e.yaw) * 4).lerp(_v.set(0, 2.5, 0), 0.25);
    else if (cheer > 0.3) { if (mood.lookAt) lookW.copy(mood.lookAt); else lookW.set(0, 14, 0); }
    else if (e.lookMode < 0.62) lookW.copy(cam);
    else if (e.lookMode < 0.82) lookW.set(0, 7.8, 0);                                       // archa uchidagi yulduzga
    else lookW.set(e.x + Math.sin(e.yaw + 1.3 * (e.lookMode > 0.91 ? 1 : -1)) * 3, 0.9, e.z + Math.cos(e.yaw + 1.3 * (e.lookMode > 0.91 ? 1 : -1)) * 3);
    _inv.copy(_root).invert(); nv.copy(lookW).applyMatrix4(_inv).sub(P.wp[BI.head]);
    _qc.copy(P.wq[BI.chest]).invert(); nv.applyQuaternion(_qc);
    const wy = clamp(Math.atan2(nv.x, nv.z), -1.05, 1.05), wp = clamp(-Math.atan2(nv.y, Math.hypot(nv.x, nv.z)), -0.55, 0.4);
    const kL = 1 - Math.exp(-dt * 5);
    e.lookY += (wy - e.lookY) * kL; e.lookP += (wp - e.lookP) * kL;
    P.rot(BI.neck, e.lookP * 0.4, e.lookY * 0.4, -pRoll * 0.3, "YXZ");
    P.rot(BI.head, e.lookP * 0.6 + Math.sin(t * 1.3 + e.seed) * 0.015 * (1 - act), e.lookY * 0.6, Math.sin(t * 0.7 + e.seed) * 0.03 * (1 - act), "YXZ");
    e.blink -= dt; if (e.blink < -0.15) e.blink = 1.8 + Math.random() * 3.5;
    const bl = e.blink < 0 ? Math.sin((-e.blink / 0.15) * Math.PI) : 0;
    P.rot(BI.lidL, bl * 1.05, 0, 0); P.rot(BI.lidR, bl * 1.05, 0, 0);
    P.solve(BI.neck);

    /* inertsiya: shapka uchi, o'rimlar, fonus */
    headW.copy(P.wp[BI.head]).applyMatrix4(_root);
    if (e.first) { e.hp.copy(headW); e.hv.set(0, 0, 0); e.ha.set(0, 0, 0); e.first = false; }
    if (dt > 1e-4) {
      nv.subVectors(headW, e.hp).divideScalar(dt); e.hp.copy(headW);
      _d.subVectors(nv, e.hv).divideScalar(dt); e.hv.lerp(nv, 1 - Math.exp(-dt * 25));
      e.ha.lerp(_d.clampLength(0, 40), 1 - Math.exp(-dt * 12));
    }
    const ca = Math.cos(e.yaw), sa = Math.sin(e.yaw), ax = e.ha.x * ca - e.ha.z * sa, az = e.ha.x * sa + e.ha.z * ca, ay = e.ha.y;
    spring(e.hatX, clamp(-0.022 * az - 0.03 * ay, -0.6, 0.6), dt, 55, 5);
    spring(e.hatY, clamp(0.03 * ax, -0.5, 0.5), dt, 55, 5);
    P.rot(BI.hat1, e.hatX.x * 0.35, e.hatY.x * 0.35, 0); P.rot(BI.hat2, e.hatX.x * 0.6, e.hatY.x * 0.6, 0); P.rot(BI.hat3, e.hatX.x * 0.8, e.hatY.x * 0.8, 0);
    spring(e.brX, clamp(0.03 * az, -0.6, 0.6), dt, 40, 4); spring(e.brZ, clamp(-0.03 * ax, -0.5, 0.5), dt, 40, 4);
    P.rot(BI.braidL, e.brX.x + 0.05, 0, e.brZ.x + 0.03); P.rot(BI.braidR, e.brX.x + 0.05, 0, e.brZ.x - 0.03);
    if (e.lantern) {
      P.solve(BI.armR);
      spring(e.lnX, clamp(0.035 * az, -0.7, 0.7), dt, 30, 2.2); spring(e.lnZ, clamp(-0.035 * ax, -0.6, 0.6), dt, 30, 2.2);
      qf.setFromEuler(_e.set(e.lnX.x, 0, e.lnZ.x)); setWorld(P, BI.lant, qf);
    }
    P.solve();

    /* tayyor matritsalar teksturaga: dunyo × suyak × tinch holatning teskarisi */
    const row = e.i * TEX_W * 4;
    for (let b = 0; b < NB; b++) {
      _v.copy(REST[b]).applyQuaternion(P.wq[b]).negate().add(P.wp[b]);
      _m.compose(_v, P.wq[b], _one).premultiply(_root);
      data.set(_m.elements, row + b * 16);
    }
  }

  // har kadrda: elflar holatini (x, y, z, yaw, speed, arrived) tashqaridan to'ldirib, keyin update chaqiriladi
  function update(t, dt, cam, mood = {}) {
    for (const e of elves) {
      // yetib kelgan elflar vaqti-vaqti bilan kameraga qo'l silkitadi
      if (e.arrived && !mood.cheer && !e.gift) {
        e.waveT -= dt;
        if (e.waveT < 0) { e.waveT = 6 + Math.random() * 10; const fx = cam.x - e.x, fz = cam.z - e.z; if (Math.abs(angDiff(e.yaw, Math.atan2(fx, fz))) < 0.9) e.waveOn = 1.6 + Math.random(); }
      }
      if (e.waveOn > 0) e.waveOn -= dt;
      e.wave += ((e.waveOn > 0 && e.arrived ? 1 : 0) - e.wave) * (1 - Math.exp(-dt * 5));
      if (e.lantern) e.waveArm = 1;
      animate(e, t, dt, cam, mood);
    }
    tex.needsUpdate = true;
  }
  return { meshes, elves, update, verts, tex, materials: M };
}
