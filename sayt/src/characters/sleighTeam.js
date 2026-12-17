// Qor bobo, chana va bug'ular: yig'ish (suyaklar + teri), harakatlar va sehrli uchqun izi.
// Butun jamoa bitta skeletda: har bir material bitta "SkinnedMesh" bo'lib chiziladi (~7 ta chizish),
// suyaklar esa tirsak, tizza, bo'yin kabi joylarda yuzani silliq egadi.
import * as THREE from "three";
import { isMobile } from "../core/env.js";
import { lerp, smooth } from "../core/math.js";
import { glowTexture, softDot } from "../core/textures.js";
import { Kit, merge, bakeAO, loft, curve, rounded, sstep, mix } from "./sculpt.js";
import { makeMaterials, setPanelOutline, heroLook, ATLAS_PLAIN } from "./heroMaterials.js";
import { buildSleigh, OUTLINE } from "./sleigh.js";
import { buildQorBobo } from "./qorBobo.js";
import { buildDeerTemplate, DEER_BONES } from "./reindeer.js";

export const hero = new THREE.Group();          // butun jamoa (chana + Qor bobo + bug'ular)
export const rig = new THREE.Group(); rig.position.z = -2.3; hero.add(rig);   // markaz bo'yicha aylanadi
export const Q = {};   // Qor bobo suyaklari va hassa
export const deer = [];
export { heroLook };
const DETAIL = isMobile ? 0.62 : 1;
const DEER_AT = [[0.56, 3.3], [-0.56, 3.3], [0.56, 5.3], [-0.56, 5.3]];

/* ---------- yig'ish ---------- */
const bones = [], boneByName = {};
function bone(name, parentName, rigPos) {
  const b = new THREE.Bone(); b.name = name;
  const parent = parentName ? boneByName[parentName] : null;
  b.userData.rest = rigPos.clone();
  b.position.copy(parent ? rigPos.clone().sub(parent.userData.rest) : rigPos);
  (parent || rig).add(b);
  bones.push(b); boneByName[name] = b;
  return bones.length - 1;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function build() {
  setPanelOutline(OUTLINE);
  const kit = new Kit();
  const S = buildSleigh(kit, bone, DETAIL);
  const qb = buildQorBobo(kit, bone, DETAIL);
  const tpl = buildDeerTemplate(DETAIL);
  const occ = [...qb.occluders, ...S.occluders];
  const deerParts = [];
  DEER_AT.forEach(([x, z], i) => {
    const base = bones.length, pre = `d${i}_`;
    for (const [n, p, at] of DEER_BONES) bone(pre + n, p ? pre + p : null, V(at[0] + x, at[1], at[2] + z));
    const m = new THREE.Matrix4().makeTranslation(x, 0, z);
    const tint = [1.0, 0.93, 1.05, 0.97][i];
    for (const mat in tpl.parts) for (const P0 of tpl.parts[mat]) {
      const P = P0.clone().apply(m);
      for (let k = 0; k < P.si.length; k++) P.si[k] += base;
      if (mat === "fur") for (let k = 0; k < P.col.length; k++) P.col[k] *= tint;
      kit.add(mat, P); deerParts.push(P);
    }
    const B = (n) => boneByName[pre + n];
    const legs = ["FL", "FR", "HL", "HR"].map((k) => ({ hip: B("hip" + k), knee: B("knee" + k), fet: B("fet" + k), front: k[0] === "F", side: k[1] === "L" ? 1 : -1 }));
    deer.push({ g: B("g"), body: B("body"), neck: B("neck"), head: B("head"), earL: B("earL"), earR: B("earR"), lidL: B("lidL"), lidR: B("lidR"), tail: B("tail"), legs, ph: i * 0.7, look: 0, blink: 1 + i * 0.9, ear: [0, 0], earT: i, bodyY: B("body").position.y });
    for (const [ox, oy, oz, r] of tpl.occluders) occ.push([ox + x, oy, oz + z, r]);
  });
  // tasmalar: chana → orqa juftlik → oldingi juftlik; jilovlar chanadan har bir bug'u yuganiga
  const strap = (pts, b0, b1, w = 0.018, col = "#9c1427") => {
    const P = loft(Math.round(40 * DETAIL) + 8, 6, curve(pts), (t, a) => [Math.cos(a) * w, Math.sin(a) * 0.006], { up: V(0, 1, 0) });
    P.paint(col).uvs(() => ATLAS_PLAIN).weights((p, u, t) => [[b0, 1 - t], [b1, t]]);
    kit.add("cloth", P); return P;
  };
  const sb = 0;   // chana suyagi
  const ix = (n) => bones.indexOf(boneByName[n]);
  DEER_AT.forEach(([x, z], i) => {
    const A = tpl.anchors, front = i >= 2, s = Math.sign(x);
    for (const side of [-1, 1]) {
      const c = (side > 0 ? A.collarL : A.collarR).clone().add(V(x, 0, z));
      // tasma tana yonidan (tashqarisidan) o'tadi
      if (!front) {
        const end = V(x * 0.62 + side * 0.13, 0.86, 1.32);
        strap([c, V(x + side * 0.255, 1.06, z - 0.05), V(x + side * 0.25, 1.0, z - 0.6), end], ix(`d${i}_body`), sb);
      } else {
        const r = DEER_AT[i - 2], cr = (side > 0 ? A.collarL : A.collarR).clone().add(V(r[0], 0, r[1]));
        strap([c, V(x + side * 0.255, 1.08, z - 0.05), V(x + side * 0.24, 1.06, z - 0.62), V(r[0] + side * 0.2, 1.1, r[1] + 0.55), cr], ix(`d${i}_body`), ix(`d${i - 2}_body`));
      }
    }
    // jilov: chana oldidan egar halqasi orqali yugangacha
    const h = A.head.clone().add(V(x + s * 0.09, 0, z)), sd = A.saddle.clone().add(V(x, 0, z));
    const pts = [V(s * 0.16, 1.2, 1.3), V(s * 0.3, 1.26, 2.0)];
    if (front) { const r = DEER_AT[i - 2]; pts.push(V(r[0], 1.46, r[1] + 0.12), V(r[0] * 0.9 + x * 0.1, 1.5, r[1] + 0.9)); }
    pts.push(sd.clone().add(V(0, 0.05, 0)), V(x + s * 0.07, 1.5, z + 0.55), h);
    strap(pts, sb, ix(`d${i}_head`), 0.009, "#7a0f1c");
  });
  // yumshoq soyalar (burmalar, qo'ltiq, qorin osti)
  bakeAO(kit.all(), occ, 1, 0.0);

  const M = makeMaterials();
  const meshes = [];
  // koinotda (tumansiz, yorqin studiya HDR) muhit akslari kamroq kuchaytiriladi, aks holda jamoa oqarib ketadi
  const envFor = (scene) => { heroLook.envK.value = scene.fog ? 1 : 0.3; };
  for (const mat in kit.parts) {
    const mesh = new THREE.SkinnedMesh(merge(kit.parts[mat]), M[mat]);
    mesh.castShadow = !isMobile && mat !== "glow"; mesh.frustumCulled = false;
    mesh.onBeforeRender = (r, scene) => envFor(scene);
    rig.add(mesh); meshes.push(mesh);
  }
  hero.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  for (const m of meshes) m.bind(skeleton, m.matrixWorld);

  // Qor bobo boshqaruvi
  Object.assign(Q, {
    root: bones[qb.root], head: bones[qb.head], beard: bones[qb.beard], lidL: bones[qb.lidL], lidR: bones[qb.lidR],
    armL: bones[qb.armU.L], armR: bones[qb.armU.R], foreL: bones[qb.armF.L], foreR: bones[qb.armF.R], staff: bones[qb.staff],
  });
  Q.rootY = Q.root.position.y;
  Q.grip = Q.staff.userData.rest.clone().sub(Q.foreR.userData.rest);       // hassa qo'lda: bilak suyagiga nisbatan
  // muz yulduzi (sehrli kristall) + nur
  {
    const sh = new THREE.Shape(); for (let i = 0; i < 12; i++) { const a = Math.PI / 2 + (i * Math.PI) / 6, r = i % 2 ? 0.045 : 0.115; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.012, bevelSegments: 2 }); g.center();
    Q.crystal = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: "#d9f1ff", emissive: "#7fd0ff", emissiveIntensity: 2.6, metalness: 0.2, roughness: 0.08 }));
    Q.crystal.position.copy(qb.crystalAt); Q.staff.add(Q.crystal);
  }
  Q.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("rgba(220,245,255,1)", "rgba(120,200,255,.35)"), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  Q.glow.position.copy(qb.crystalAt); Q.glow.scale.setScalar(0.8); Q.staff.add(Q.glow);
  Q.light = new THREE.PointLight("#9fd8ff", 3, 6, 2); Q.light.position.copy(qb.crystalAt).add(V(0, 0.05, 0)); Q.staff.add(Q.light);
  // fonuslar nuri
  const lt = glowTexture("rgba(255,226,170,1)", "rgba(255,170,70,.3)");
  for (const s of [1, -1]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lt, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    sp.position.set(s * 0.77, 1.085, 0.97); sp.scale.setScalar(0.24); sp.material.opacity = 0.6; bones[sb].add(sp);
  }
}
try { build(); } catch (e) { console.error("qahramon yasalmadi", e); }

/* ---------- bug'ular harakati: yo'rtish / chopish / uchish ---------- */
export function animateDeer(t, dt, speed, air) {
  // speed: 0 turish, 1 yo'rtish, 2 chopish/uchish
  for (let i = 0; i < deer.length; i++) {
    const D = deer[i];
    D.ph += dt * (2.2 + speed * 3.2);
    const ph = D.ph, a = Math.min(1, speed), gal = smooth(1, 2, speed), fly = air ? gal : 0;
    for (const L of D.legs) {
      // yo'rtishda diagonal juftlar, chopishda oldingi/orqa juftlar
      const trotOff = (L.front ? 0 : Math.PI) + (L.side > 0 ? 0 : Math.PI);
      const galOff = (L.front ? 0 : Math.PI * 0.9) + (L.side > 0 ? 0 : 0.35);
      const off = lerp(trotOff, galOff, gal), amp = lerp(0.4, air ? 0.62 : 0.6, gal) * a;
      const sw = Math.sin(ph + off), lift = Math.max(0, Math.sin(ph + off + 1.3)) * a;
      // havoda: old oyoqlar oldinga bukilgan, orqa oyoqlar orqaga cho'zilgan (multfilmdagi "uchish" holati)
      L.hip.rotation.x = sw * amp * (1 - fly * 0.35) + fly * (L.front ? -0.55 : 0.5);
      L.knee.rotation.x = (L.front ? 1 : -1) * (lift * 1.15 + fly * (L.front ? 1.0 : 0.25));
      L.fet.rotation.x = lift * 0.7 + fly * (L.front ? 0.5 : 0.2) - (1 - lift) * 0.08 * a;
    }
    D.body.position.y = D.bodyY + Math.abs(Math.sin(ph)) * 0.05 * a * (1 - fly) + (air ? Math.sin(ph) * 0.045 : 0);
    D.body.rotation.x = Math.sin(ph + 0.6) * 0.06 * gal - fly * 0.1;
    D.body.rotation.z = Math.sin(ph * 0.5) * 0.025 * a;
    // bo'yin va bosh: harakatda tebranadi, turganda atrofga qaraydi, ba'zan bosh irg'itadi
    if (speed < 0.1) { if (Math.random() < 0.004) D.look = (Math.random() - 0.5) * 1.1; }
    else D.look = 0;
    D.head.rotation.y += (D.look - D.head.rotation.y) * Math.min(1, dt * 3);
    D.neck.rotation.x = Math.sin(ph * 2 + 0.4) * 0.05 * a + fly * 0.22 + Math.sin(t * 0.7 + i) * 0.03 * (1 - a);
    D.head.rotation.x = Math.sin(ph * 2) * 0.07 * a + Math.sin(t * 0.8 + i) * 0.05 * (1 - a) - fly * 0.18;
    D.head.rotation.z = Math.sin(t * 0.5 + i * 2) * 0.05 * (1 - a);
    // quloqlar: vaqti-vaqti bilan qimirlaydi, chopishda orqaga yotadi
    D.earT -= dt;
    if (D.earT < 0) { D.earT = 1.5 + Math.random() * 3; D.ear[Math.random() < 0.5 ? 0 : 1] = 1; }
    D.ear[0] = Math.max(0, D.ear[0] - dt * 3); D.ear[1] = Math.max(0, D.ear[1] - dt * 3);
    const flap = (k) => Math.sin(D.ear[k] * Math.PI * 3) * 0.35 * D.ear[k];
    D.earL.rotation.set(-0.25 * gal + Math.sin(ph * 2) * 0.08 * a, 0.3 * gal, -0.12 + flap(0));
    D.earR.rotation.set(-0.25 * gal + Math.sin(ph * 2 + 1) * 0.08 * a, -0.3 * gal, 0.12 - flap(1));
    // dum va ko'z qisish
    D.tail.rotation.x = -0.25 * gal - 0.15 + Math.max(0, Math.sin(t * 2.3 + i * 1.7) - 0.9) * 3;
    D.blink -= dt; if (D.blink < -0.14) D.blink = 2 + Math.random() * 4;
    const bl = D.blink < 0 ? Math.sin((-D.blink / 0.14) * Math.PI) : 0;
    D.lidL.rotation.x = D.lidR.rotation.x = bl * 1.1;
    D.g.position.y = air ? Math.sin(t * 1.3 + i * 0.8) * 0.12 : 0;
  }
}
// Qor bobo harakatlari
export const QS = { wave: 0, beardV: 0, beard: 0, beardZ: 0, beardZV: 0, blink: 2 };
const _grip = new THREE.Vector3();
export function animateQor(t, dt, wave, raise) {
  if (!Q.root) return;
  QS.wave += (wave - QS.wave) * Math.min(1, dt * 3);
  const w = QS.wave;
  // chap qo'l: yelkadan ko'tarilib, tirsakdan silkitadi
  Q.armL.rotation.set(-0.35 * w, 0.2 * w, 0.15 + w * 1.85);
  Q.foreL.rotation.set(-0.5 * w, 0, w * (0.55 + Math.sin(t * 7) * 0.42));
  // o'ng qo'l: hassani ushlaydi, jo'nashda baland ko'taradi
  Q.armR.rotation.set(-raise * 1.25 + Math.sin(t * 0.7) * 0.03, 0, -raise * 0.35);
  Q.foreR.rotation.set(-raise * 0.55, 0, 0);
  Q.root.rotation.z = Math.sin(t * 1.1) * 0.03;
  Q.root.rotation.y = Math.sin(t * 0.5) * 0.12;
  Q.root.position.y = Q.rootY + Math.abs(Math.sin(t * 9)) * 0.012 * w + Math.sin(t * 1.6) * 0.004;   // "ho-ho-ho" kulgisi
  Q.head.rotation.set(Math.sin(t * 0.9) * 0.05 - 0.04 * w, Math.sin(t * 0.6) * 0.15, Math.sin(t * 0.45) * 0.03);
  // hassa qo'lda turadi
  Q.root.updateWorldMatrix(true, true);
  Q.foreR.localToWorld(_grip.copy(Q.grip)); Q.root.worldToLocal(_grip);
  Q.staff.position.copy(_grip);
  Q.staff.rotation.set(-raise * 0.35 + Math.sin(t * 0.8) * 0.02, 0, -raise * 0.15 + Math.sin(t * 0.6) * 0.02);
  // soqol inertsiya bilan tebranadi
  QS.beardV += (-60 * QS.beard - 5 * QS.beardV + (Math.random() - 0.5) * 6) * dt; QS.beard += QS.beardV * dt;
  QS.beardZV += (-45 * QS.beardZ - 4 * QS.beardZV + (Math.random() - 0.5) * 4) * dt; QS.beardZ += QS.beardZV * dt;
  Q.beard.rotation.set(0.03 + QS.beard * 0.3 - 0.05 * w * Math.abs(Math.sin(t * 9)), 0, QS.beardZ * 0.25);
  // ko'z qisish
  QS.blink -= dt; if (QS.blink < -0.16) QS.blink = 2.5 + Math.random() * 3.5;
  const bl = QS.blink < 0 ? Math.sin((-QS.blink / 0.16) * Math.PI) : 0;
  Q.lidL.rotation.x = Q.lidR.rotation.x = bl * 0.95;
  const pulse = 1 + Math.sin(t * 3) * 0.15 + raise * 1.8;
  Q.glow.scale.setScalar(0.8 * pulse); Q.light.intensity = 3 * pulse; Q.crystal.rotation.y = t * 1.5;
}
/* --- sehrli uchqun izi (o'z zarrachalari, qaysi sahnada bo'lsa o'sha yerda) --- */
export const TR_N = 700, trPos = new Float32Array(TR_N * 3), trVel = new Float32Array(TR_N * 3), trLife = new Float32Array(TR_N), trAlpha = new Float32Array(TR_N), trSize = new Float32Array(TR_N);
export let trHead = 0;
export const trGeo = new THREE.BufferGeometry();
trGeo.setAttribute("position", new THREE.BufferAttribute(trPos, 3).setUsage(THREE.DynamicDrawUsage));
trGeo.setAttribute("alpha", new THREE.BufferAttribute(trAlpha, 1).setUsage(THREE.DynamicDrawUsage));
trGeo.setAttribute("size", new THREE.BufferAttribute(trSize, 1));
export const trail = new THREE.Points(trGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  uniforms: { map: { value: softDot() }, scale: { value: innerHeight * 0.5 } },
  // kameraga juda yaqin uchqunlar ob'ektivdagi dog'dek ko'rinmasin: yaqinlashganda so'nadi
  vertexShader: `attribute float alpha; attribute float size; uniform float scale; varying float vA;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); float z = -mv.z; vA = alpha * smoothstep(1.5, 5.0, z);
      gl_PointSize = clamp(size * scale / z, 1.0, 40.0); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform sampler2D map; varying float vA; void main(){ float a = texture2D(map, gl_PointCoord).a * vA; gl_FragColor = vec4(vec3(1.0, 0.85, 0.5) * 2.0 * a + vec3(0.6,0.8,1.0) * a * 0.5, a); }`,
}));
trail.frustumCulled = false;
for (let i = 0; i < TR_N; i++) trSize[i] = 0.04 + Math.random() * 0.08;
export function emitTrail(p, spread, n) {
  for (let k = 0; k < n; k++) {
    const i = trHead; trHead = (trHead + 1) % TR_N;
    trPos[i * 3] = p.x + (Math.random() - 0.5) * spread; trPos[i * 3 + 1] = p.y + (Math.random() - 0.5) * spread; trPos[i * 3 + 2] = p.z + (Math.random() - 0.5) * spread;
    trVel[i * 3] = (Math.random() - 0.5) * 0.4; trVel[i * 3 + 1] = -0.2 - Math.random() * 0.4; trVel[i * 3 + 2] = (Math.random() - 0.5) * 0.4; trLife[i] = 1;
  }
}
let trLive = true;
export function updateTrail(dt) {
  let live = false;
  for (let i = 0; i < TR_N; i++) {
    if (trLife[i] <= 0) { trAlpha[i] = 0; continue; }
    live = true;
    trLife[i] -= dt * 0.7;
    trPos[i * 3] += trVel[i * 3] * dt; trPos[i * 3 + 1] += trVel[i * 3 + 1] * dt; trPos[i * 3 + 2] += trVel[i * 3 + 2] * dt;
    trAlpha[i] = Math.max(0, trLife[i]) * (Math.random() < 0.85 ? 1 : 0.3);
  }
  // hech narsa yonmayotgan bo'lsa, GPU'ga bekorga yubormaymiz (oxirgi marta nolni yuborib qo'yamiz)
  if (live || trLive) { trGeo.attributes.position.needsUpdate = true; trGeo.attributes.alpha.needsUpdate = true; }
  trLive = live;
}
export function clearTrail() { trLife.fill(0); trAlpha.fill(0); trLive = true; }
