// Yangi yil 2027 — haqiqiy 3D sahna (three.js)
// Kamera osmondan, uzoqdan pastga va oldinga uchib, archa oldiga keladi.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { $, ASSET_LOADS, isMobile, quality, showFallback } from "./core/env.js";
import { rnd, lerp, clamp, smooth, easeInOut, fbm } from "./core/math.js";
import { groundH } from "./world/terrain.js";
import { glowTexture, softDot, canvasTex } from "./core/textures.js";
import { createElfCrowd } from "./characters/elfCrowd.js";
import { hero, rig, deer, trail, animateDeer, animateQor, emitTrail, updateTrail, clearTrail } from "./characters/sleighTeam.js";
import { createEarth } from "./world/earth.js";
import { FilmShader } from "./shaders/film.js";
import { sfxBoom, sfxBells, sfxWhoosh, sfxChime, sfxTick, isSoundOn } from "./audio/music.js";
import { openGate } from "./ui/gate.js";


/* ---------- renderer ---------- */
// (sahifani boshidan ochish va WebGL tekshiruvi boot.js da)
const QA = import.meta.env.MODE === "qa";        // faqat sinov yig'masida: holatni tashqaridan o'qish uchun
// sinov yig'masida sekin (dasturiy) GPU'da ham hikoya real vaqtga yaqin yurishi uchun kadr qadamini oshirish mumkin
const DT_CAP = QA ? Number(new URLSearchParams(location.search).get("dtcap")) || 0.05 : 0.05;
const QA_FIXQ = QA && new URLSearchParams(location.search).has("fixq");   // sinovda: sifat avtomatik pasaymaydi
const canvas = $("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
let pr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.3 : 1.5);
renderer.setPixelRatio(pr);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = !isMobile;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;               // soya faqat kerak bo'lganda yangilanadi
let shadowDirty = true;

const scene = new THREE.Scene();
const HORIZON = new THREE.Color("#223a70");
scene.fog = new THREE.Fog(HORIZON, 60, 1500);
const camera = new THREE.PerspectiveCamera(isMobile ? 62 : 52, innerWidth / innerHeight, 0.5, 12000);

// muhit aksi (o'yinchoqlar yaltirashi uchun). Manbalar saqlanadi: GPU konteksti yo'qolib qaytsa, qayta quriladi
let pmrem = new THREE.PMREMGenerator(renderer);
const envBuilders = [];
function addEnv(build) { envBuilders.push(build); build(); }
const roomEnv = new RoomEnvironment();
let roomRT = null;          // HDR yuklanguncha (yoki yuklanmasa) vaqtinchalik muhit
addEnv(() => { if (!scene.userData.hdr) { roomRT = pmrem.fromScene(roomEnv, 0.04); scene.environment = roomRT.texture; scene.environmentIntensity = 0.12; } });
function rebuildEnv() { pmrem.dispose(); pmrem = new THREE.PMREMGenerator(renderer); for (const b of envBuilders) b(); }
// haqiqiy HDR muhit yoritilishi (CC0, Poly Haven / pmndrs assets): o'yinchoqlar, metall va qorda real akslar
function loadHDR(url, apply) {
  let done; ASSET_LOADS.push(new Promise((r) => (done = r)));
  new EXRLoader().load(url, (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    addEnv(() => apply(pmrem.fromEquirectangular(tex).texture));
    done();
  }, undefined, () => done());
}
loadHDR("hdri/night.exr", (env) => {
  scene.userData.hdr = true; if (roomRT) { roomRT.dispose(); roomRT = null; }
  scene.environment = env; scene.environmentIntensity = 0.3;
});

/* ---------- osmon ---------- */
const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color("#01030c") }, mid: { value: new THREE.Color("#081236") }, hor: { value: new THREE.Color("#223a70") } },
  vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP;
    void main(){ float h = vP.y; vec3 c = mix(hor, mid, smoothstep(-0.02, 0.18, h)); c = mix(c, top, smoothstep(0.18, 0.75, h));
      c = mix(c, hor, smoothstep(0.0,-0.2,h)); gl_FragColor = vec4(c,1.0); }`,
}));
scene.add(sky);

// yulduzlar
{
  const n = isMobile ? 2500 : 5000, pos = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 0.95 + 0.05, th = Math.random() * Math.PI * 2, r = 3500, s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(th) * s * r, u * r, Math.sin(th) * s * r], i * 3);
    sz[i] = Math.random() < 0.96 ? 1 + Math.random() * 1.5 : 3 + Math.random() * 2; ph[i] = Math.random() * 6.28;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("size", new THREE.BufferAttribute(sz, 1));
  g.setAttribute("ph", new THREE.BufferAttribute(ph, 1));
  var starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, pr: { value: pr } },
    vertexShader: `attribute float size; attribute float ph; uniform float t; uniform float pr; varying float a;
      void main(){ a = 0.55 + 0.45*sin(t*1.3 + ph*7.0); gl_PointSize = size*pr; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying float a; void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor = vec4(vec3(1.0,0.98,0.95), a*smoothstep(0.5,0.0,d)); }`,
  });
  scene.add(new THREE.Points(g, starMat));
}

// oy
const MOON_DIR = new THREE.Vector3(-0.55, 0.42, -1).normalize();
{
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const x = c.getContext("2d");
  let g = x.createRadialGradient(256, 256, 60, 256, 256, 256);
  g.addColorStop(0, "rgba(255,248,225,0.55)"); g.addColorStop(0.35, "rgba(170,195,255,0.12)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  g = x.createRadialGradient(236, 236, 10, 256, 256, 70);
  g.addColorStop(0, "#fffdf2"); g.addColorStop(0.8, "#efe6c8"); g.addColorStop(1, "#d6cba7");
  x.fillStyle = g; x.beginPath(); x.arc(256, 256, 70, 0, 7); x.fill();
  x.fillStyle = "rgba(150,140,115,.28)";
  [[280, 270, 16], [235, 285, 10], [262, 222, 9], [225, 240, 6]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true }));
  moon.position.copy(MOON_DIR).multiplyScalar(3000); moon.scale.setScalar(900);
  scene.add(moon);
}

/* ---------- shimol yog'dusi ---------- */
const auroraMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { t: { value: 0 }, k: { value: 1 } },
  vertexShader: `uniform float t; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position;
      p.z += sin(p.x*0.004 + t*0.15)*120.0 + sin(p.x*0.011 - t*0.23)*40.0;
      p.y += sin(p.x*0.006 + t*0.1)*25.0;
      gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
  fragmentShader: `uniform float t; uniform float k; varying vec2 vUv;
      float h(float n){ return fract(sin(n)*43758.5453); }
      float n1(float x){ float i=floor(x); float f=fract(x); f=f*f*(3.0-2.0*f); return mix(h(i),h(i+1.0),f); }
      void main(){
        float x = vUv.x*60.0;
        float rays = n1(x*3.0 + t*0.6)*0.6 + n1(x*9.0 - t*1.1)*0.4;
        float curtain = smoothstep(0.0,0.08,vUv.y) * pow(1.0-vUv.y, 1.6);
        float band = n1(vUv.x*6.0 + t*0.08) * 0.7 + 0.3;
        vec3 green = vec3(0.25,1.0,0.6), violet = vec3(0.6,0.3,1.0);
        vec3 c = mix(green, violet, smoothstep(0.35,0.95,vUv.y));
        float a = curtain * (0.35 + rays) * band * k * smoothstep(0.0,0.06,vUv.x) * smoothstep(1.0,0.94,vUv.x);
        gl_FragColor = vec4(c*a*1.4, a);
      }`,
});
[[0, 420, -1500, 3600, 520], [-700, 520, -1900, 3000, 420], [900, 380, -1300, 2400, 360]].forEach(([x, y, z, w, hgt], i) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hgt, 220, 1), auroraMat);
  m.position.set(x, y + hgt / 2, z); m.rotation.y = (i - 1) * 0.25;
  scene.add(m);
});

/* ---------- yorug'lik ---------- */
scene.add(new THREE.HemisphereLight("#33498a", "#0a0f22", 1.1));
const moonLight = new THREE.DirectionalLight("#a9c0ff", 1.6);
moonLight.position.copy(MOON_DIR).multiplyScalar(120);
moonLight.castShadow = !isMobile;
moonLight.shadow.mapSize.set(1024, 1024);
Object.assign(moonLight.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 400 });
moonLight.shadow.bias = -0.0005;
scene.add(moonLight);

/* ---------- yer: qorli tepaliklar va tog'lar ---------- */
{
  const seg = isMobile ? 130 : 190, size = 3600;
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) p.setY(i, groundH(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const slope = 1 - nrm.getY(i), y = p.getY(i);
    const rock = smooth(0.35, 0.6, slope) * smooth(40, 120, y);
    const c = new THREE.Color("#eef3fc").lerp(new THREE.Color("#5d6a86"), rock * 0.85);
    c.lerp(new THREE.Color("#c9d6f0"), smooth(0.15, 0.35, slope) * 0.4);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
  ground.receiveShadow = true;
  scene.add(ground);
}

/* ---------- o'rmon ---------- */
function jitterGeo(g, amt) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + (Math.random() - 0.5) * amt; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals(); return g;
}
function pineGeos(radial) {
  const greens = [], snows = [];
  const tiers = 4;
  for (let t = 0; t < tiers; t++) {
    const r = 1.0 - t * 0.2, h = 1.4 - t * 0.15, y = 0.6 + t * 0.75;
    greens.push(jitterGeo(new THREE.ConeGeometry(r, h, radial, 1), 0.25).translate(0, y + h / 2, 0));
    snows.push(jitterGeo(new THREE.ConeGeometry(r * 0.85, h * 0.55, radial, 1), 0.35).translate(0, y + h * 0.78, 0));
  }
  greens.push(new THREE.CylinderGeometry(0.1, 0.14, 0.8, 6).translate(0, 0.4, 0));
  return [mergeGeometries(greens.map(g => g.toNonIndexed ? g.toNonIndexed() : g)), mergeGeometries(snows.map(g => g.toNonIndexed()))];
}
{
  const [gG, sG] = pineGeos(isMobile ? 6 : 7);
  const N = Math.round((isMobile ? 900 : 1700) * quality);
  const green = new THREE.InstancedMesh(gG, new THREE.MeshStandardMaterial({ color: "#16362a", roughness: 0.95 }), N);
  const snow = new THREE.InstancedMesh(sG, new THREE.MeshStandardMaterial({ color: "#f1f5ff", roughness: 0.9 }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  let k = 0, tries = 0;
  while (k < N && tries < N * 20) {
    tries++;
    const a = rnd() * Math.PI * 2, d = 26 + Math.pow(rnd(), 0.7) * 650;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (z > 0 && Math.abs(x) < 8 + z * 0.35 && d < 300) continue;               // kamera yo'lagini ochiq qoldirish
    const y = groundH(x, z); if (y > 150) continue;
    // to'p-to'p o'rmonlar
    if (fbm(x * 0.02 + 40, z * 0.02) < 0.47) continue;
    const sc = 3 + rnd() * 5 + d * 0.004;
    s.set(sc * (0.8 + rnd() * 0.3), sc, sc * (0.8 + rnd() * 0.3));
    q.setFromAxisAngle(v.set(0, 1, 0), rnd() * 6.28);
    m.compose(new THREE.Vector3(x, y - 0.3, z), q, s);
    green.setMatrixAt(k, m); snow.setMatrixAt(k, m); k++;
  }
  green.count = snow.count = k;
  green.castShadow = snow.castShadow = false;
  scene.add(green, snow);
}

/* ---------- qishloq uylari ---------- */
const houseGroups = [];
const windowMat = new THREE.MeshStandardMaterial({ color: "#ffb35a", emissive: "#ffb35a", emissiveIntensity: 2.2 });
function house(x, z, rot, w = 6, d = 5, h = 3.4) {
  const gH = new THREE.Group(), y = groundH(x, z);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: "#4a3426", roughness: 0.9 }));
  wall.position.y = h / 2; gH.add(wall);
  const shape = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.4, 0), new THREE.Vector2(w / 2 + 0.4, 0), new THREE.Vector2(0, h * 0.75)]);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: d + 0.8, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: "#f2f6ff", roughness: 0.85 }));
  roof.position.set(0, h, -d / 2 - 0.4); gH.add(roof);
  for (const sx of [-w * 0.25, w * 0.25]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), windowMat);
    win.position.set(sx, h * 0.5, d / 2 + 0.01); gH.add(win);
  }
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), new THREE.MeshStandardMaterial({ color: "#2b2b33" }));
  chim.position.set(w * 0.25, h + 1.2, 0); gH.add(chim);
  gH.position.set(x, y - 0.2, z); gH.rotation.y = rot;
  houseGroups.push(gH);
}
[[-38, -30, 0.5], [-52, -12, 1.1], [-30, -58, 0.2], [36, -36, -0.5], [54, -16, -1.0], [26, -70, -0.15], [-70, -60, 0.7], [70, -64, -0.7]].forEach(a => house(...a));
const villageLight = new THREE.PointLight("#ffa850", 60, 90, 1.6); villageLight.position.set(0, 8, -45); scene.add(villageLight);

/* ---------- archa ---------- */
const treeGroup = new THREE.Group(); scene.add(treeGroup);
const TREE_H = 7.6;
{
  const greenMat = new THREE.MeshStandardMaterial({ color: "#1d5a3b", roughness: 0.85, envMapIntensity: 0.25 });
  const snowMat = new THREE.MeshStandardMaterial({ color: "#f4f8ff", roughness: 0.85 });
  const tiers = 10;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1), r = lerp(2.9, 0.35, f), h = lerp(1.6, 1.0, f), y = 0.9 + f * (TREE_H - 2.0);
    const g = new THREE.ConeGeometry(r, h, 48, 6, true);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const vx = p.getX(k), vz = p.getZ(k), vy = p.getY(k), ang = Math.atan2(vz, vx);
      const rim = 1 - (vy / h + 0.5);                                   // pastki chet 1, uchi 0
      const jag = 1 + rim * (0.14 * Math.sin(ang * 13 + i) + 0.08 * Math.sin(ang * 29 + i * 3) + (Math.random() - 0.5) * 0.08);
      p.setX(k, vx * jag); p.setZ(k, vz * jag); p.setY(k, vy - rim * rim * 0.18 * (1 + Math.sin(ang * 13 + i)));
    }
    g.computeVertexNormals();
    const tier = new THREE.Mesh(g, greenMat); tier.position.y = y + h / 2; tier.castShadow = true; tier.receiveShadow = true;
    treeGroup.add(tier);
    if (i % 2 === 0) {
      const sg = new THREE.ConeGeometry(r * 0.75, h * 0.35, 40, 1, true);
      const sp = sg.attributes.position;
      for (let k = 0; k < sp.count; k++) { const a = Math.atan2(sp.getZ(k), sp.getX(k)), j = 1 + 0.12 * Math.sin(a * 9 + i) + (Math.random() - 0.5) * 0.1; sp.setX(k, sp.getX(k) * j); sp.setZ(k, sp.getZ(k) * j); }
      sg.computeVertexNormals();
      const sm = new THREE.Mesh(sg, snowMat); sm.position.y = y + h * 0.75; treeGroup.add(sm);
    }
  }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.4, 12), new THREE.MeshStandardMaterial({ color: "#3e2618", roughness: 1 }));
  trunk.position.y = 0.6; treeGroup.add(trunk);
}
// chiroqlar (spiral bo'yicha)
const BULB_COLORS = ["#ffcf6b", "#ff4d5e", "#59b7ff", "#ffffff", "#ff9a3c", "#8dff8a"].map(c => new THREE.Color(c));
const bulbs = [];
const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), 320);
{
  const m = new THREE.Matrix4(); let k = 0;
  const turns = 7.5;
  for (let i = 0; i < 320; i++) {
    const f = i / 320, y = 1.0 + f * (TREE_H - 1.8), r = lerp(2.75, 0.35, f) * 0.93 + 0.05, a = f * turns * Math.PI * 2 + (i % 2) * 0.15;
    const pos = new THREE.Vector3(Math.cos(a) * r, y - 0.15, Math.sin(a) * r);
    m.makeTranslation(pos.x, pos.y, pos.z); bulbMesh.setMatrixAt(k, m);
    bulbs.push({ c: BULB_COLORS[i % BULB_COLORS.length], ph: Math.random() * 6.28, i }); k++;
  }
  bulbMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(320 * 3), 3);
  treeGroup.add(bulbMesh);
}
// o'yinchoqlar
{
  const N = 70;
  const orn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.18, envMapIntensity: 1.5 }), N);
  const cols = ["#c8102e", "#d9a93a", "#1f4fc0", "#e8edf8", "#8e2bb8", "#c8102e"].map(c => new THREE.Color(c));
  const m = new THREE.Matrix4(), s = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const f = 0.05 + Math.random() * 0.82, y = 1.0 + f * (TREE_H - 1.8), r = lerp(2.75, 0.35, f) * 0.9, a = Math.random() * 6.28, sc = 0.7 + Math.random() * 0.6;
    m.compose(new THREE.Vector3(Math.cos(a) * r, y - 0.25, Math.sin(a) * r), new THREE.Quaternion(), s.setScalar(sc));
    orn.setMatrixAt(i, m); orn.setColorAt(i, cols[i % cols.length]);
  }
  orn.castShadow = true;
  treeGroup.add(orn);
}
// yulduz
const starTop = new THREE.Group();
{
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.2 : 0.48; const px = Math.cos(a) * r, py = Math.sin(a) * r; i ? sh.lineTo(px, py) : sh.moveTo(px, py); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 }); g.center();
  const star = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: "#ffd36e", emissive: "#ffc43d", emissiveIntensity: 3.2, metalness: 0.6, roughness: 0.3 }));
  starTop.add(star);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("rgba(255,240,190,1)", "rgba(255,200,90,0.35)"), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.scale.setScalar(3.2); starTop.add(glow);
  starTop.position.y = TREE_H + 0.2; treeGroup.add(starTop);
}
const treeLight = new THREE.PointLight("#ffb45e", 26, 22, 1.7); treeLight.position.set(0, 3, 2.4); scene.add(treeLight);

// sovg'alar
{
  const pal = [["#b3122b", "#f3c969"], ["#1f3e9e", "#f4f8ff"], ["#d9a93a", "#b3122b"], ["#17684a", "#f3c969"], ["#eef0f6", "#c8102e"], ["#6b3fa0", "#f3c969"], ["#e05a2b", "#ffffff"], ["#0e7c86", "#f7d36b"]];
  const giftAt = (x, z, w, h, d, rot, i) => {
    const [c, r] = pal[i % pal.length];
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.05 }));
    box.position.y = h / 2; box.castShadow = box.receiveShadow = true; g.add(box);
    const rm = new THREE.MeshStandardMaterial({ color: r, roughness: 0.3, metalness: 0.4 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.01, h * 1.01, d * 0.16), rm); r1.position.y = h / 2; g.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 1.01, d * 1.01), rm); r2.position.y = h / 2; g.add(r2);
    for (const s of [-1, 1]) {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.16, Math.min(w, d) * 0.05, 8, 20), rm);
      bow.position.set(s * Math.min(w, d) * 0.13, h + Math.min(w, d) * 0.12, 0); bow.rotation.set(0, Math.PI / 2, s * 0.6); g.add(bow);
    }
    g.position.set(x, 0, z); g.rotation.y = rot; treeGroup.add(g);
  };
  let i = 0;
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2 + rnd() * 0.2, rr = 2.2 + rnd() * 1.2;
    const w = 0.5 + rnd() * 0.6, h = 0.35 + rnd() * 0.55, d = 0.5 + rnd() * 0.5;
    giftAt(Math.cos(a) * rr, Math.sin(a) * rr, w, h, d, rnd() * 3, i++);
  }
  for (let k = 0; k < 6; k++) giftAt(-1.2 + k * 0.5 + rnd() * 0.2, 3.3 + rnd() * 0.6, 0.45 + rnd() * 0.3, 0.3 + rnd() * 0.3, 0.45, rnd() * 3, i++);
}


/* ---------- statik obyektlarni birlashtirish: yuzlab chizish o'rniga bir nechta ---------- */
function mergeStatic(roots, skip, parent) {
  const buckets = new Map();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || skip.some(k => k === o || isChildOf(o, k))) return;
      const m = o.material;
      const key = [m.roughness, m.metalness, m.emissive ? m.emissive.getHex() : 0, m.emissiveIntensity, m.side, o.castShadow].join("|");
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k);
      g.applyMatrix4(o.matrixWorld);
      const n = g.attributes.position.count, col = new Float32Array(n * 3), c = m.color;
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      if (!buckets.has(key)) buckets.set(key, { m, list: [], cast: o.castShadow, recv: o.receiveShadow });
      buckets.get(key).list.push(g);
      o.userData.merged = true;
    });
  }
  for (const root of roots) {
    const dead = []; root.traverse((o) => { if (o.userData.merged) dead.push(o); });
    dead.forEach((o) => o.parent.remove(o));
  }
  for (const { m, list, cast, recv } of buckets.values()) {
    const mat = m.clone(); mat.vertexColors = true; mat.color.set("#ffffff");
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    mesh.castShadow = cast; mesh.receiveShadow = recv; mesh.matrixAutoUpdate = false;
    parent.add(mesh);
  }
}
function isChildOf(o, k) { for (let p = o.parent; p; p = p.parent) if (p === k) return true; return false; }
treeGroup.updateMatrixWorld(true);
mergeStatic([treeGroup], [bulbMesh, starTop], scene);
mergeStatic(houseGroups, [], scene);

/* ---------- elflar: Qor boboning yordamchilari ---------- */
// 34 ta elf: har birining o'z kiyimi, sochi, shapkasi, bo'yi; ba'zilari sovg'a yoki fonus ko'tarib keladi.
// Hammasi bitta andozadan GPU'da instancing bilan chiziladi (suyaklar teksturada), shuning uchun telefonda ham yengil.
// To'da-to'da bo'lib har tomondan, tomoshabin tomondan ham archa atrofiga yig'iladi.
const crowd = createElfCrowd(34, { detail: isMobile ? 0.62 : 1, shadows: !isMobile, seed: 2027 });
for (const m of crowd.meshes) scene.add(m);
const elfMood = { cheer: false, lookAt: null };
const walkers = [];
{
  const groups = [[3.6, 5], [2.5, 4], [1.9, 3], [0.9, 4], [0.45, 3], [3.05, 4], [2.2, 3], [4.4, 3], [1.35, 3], [3.95, 2]];   // [burchak, nechta]
  const plan = [];
  groups.forEach(([ang, n], gi) => {
    const bend = (rnd() - 0.5) * 14;
    for (let k = 0; k < n; k++) {
      const sa = ang + (rnd() - 0.5) * 0.12, sr = 24 + k * 1.7 + rnd() * 4;
      // oxirgi joy: archa atrofida halqa
      const ea = ang + (k - (n - 1) / 2) * 0.17, er = 4.7 + (k % 2) * 1.0 + rnd() * 0.3;
      plan.push({ S: new THREE.Vector2(Math.sin(sa) * sr, Math.cos(sa) * sr), E: new THREE.Vector2(Math.sin(ea) * er, Math.cos(ea) * er), bend: bend + (rnd() - 0.5) * 1.5, delay: (gi * 0.035 + k * 0.025) * 0.85 });
    }
  });
  // yakuniy joylar bir-biriga juda yaqin bo'lmasin (qo'shni to'dalar elflari bir-biriga kirib qolmasin);
  // halqa archa va sovg'alardan, Qor boboning chana yo'lidan uzoqda qoladi
  const _d = new THREE.Vector2();
  for (let it = 0; it < 40; it++) {
    for (let a = 0; a < plan.length; a++) for (let b = a + 1; b < plan.length; b++) {
      _d.subVectors(plan[a].E, plan[b].E); const d = _d.length();
      if (d < 0.85) { _d.multiplyScalar((0.85 - d) / 2 / Math.max(d, 1e-3)); plan[a].E.add(_d); plan[b].E.sub(_d); }
    }
    for (const P of plan) { const r = P.E.length(); P.E.multiplyScalar(clamp(r, 4.6, 6.1) / r); }
  }
  for (const { S, E, bend, delay } of plan) {
    const e = crowd.elves[walkers.length];
    const mid = S.clone().add(E).multiplyScalar(0.5), perp = new THREE.Vector2(-(E.y - S.y), E.x - S.x).normalize();
    const C = mid.addScaledVector(perp, bend);
    // yoyning uzunlik jadvali (doimiy tezlikda yurish uchun)
    const lut = [0]; let prev = S.clone(), len = 0;
    for (let i = 1; i <= 40; i++) { const q = bez(S, C, E, i / 40); len += q.distanceTo(prev); lut.push(len); prev = q; }
    e.yaw = Math.atan2(C.x - S.x, C.y - S.y); e.x = S.x; e.z = S.y; e.y = groundH(S.x, S.y);
    // kichkinalar biroz sekinroq yuradi
    walkers.push({ e, S, C, E, lut, len, delay, dist: 0, pace: e.scale < 0.9 ? 0.9 : 1, turning: false });
  }
}
function bez(S, C, E, t, out = new THREE.Vector2()) { const u = 1 - t; return out.set(u * u * S.x + 2 * u * t * C.x + t * t * E.x, u * u * S.y + 2 * u * t * C.y + t * t * E.y); }
function atDist(P, d, out) {
  const L = P.lut; let i = 1; while (i < L.length - 1 && L[i] < d) i++;
  const f = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
  return bez(P.S, P.C, P.E, clamp((i - 1 + f) / (L.length - 1)), out);
}
const _pp = new THREE.Vector2(), _pa = new THREE.Vector2(), _tA = new THREE.Vector2(), _tB = new THREE.Vector2(), _tq = new THREE.Vector2(), _tf = new THREE.Vector3();
// Qor boboning chanasi va bug'ulari yerda turganda: elf ular orasidan o'tib ketmasin, yonidan aylanib o'tsin
// (jamoa — kapsula: chana orqasidan oldingi bug'ularning tumshug'igacha)
let teamOn = false;
function teamCapsule() {
  teamOn = hero.parent === scene && launchU <= 0 && hero.position.y - groundH(hero.position.x, hero.position.z) < 0.6;
  if (!teamOn) return;
  _tf.set(0, 0, 1).applyQuaternion(hero.quaternion); const fl = Math.hypot(_tf.x, _tf.z) || 1;
  _tA.set(hero.position.x - (_tf.x / fl) * 3.6, hero.position.z - (_tf.z / fl) * 3.6);
  _tB.set(hero.position.x + (_tf.x / fl) * 3.9, hero.position.z + (_tf.z / fl) * 3.9);
}
function avoidTeam(p) {
  if (!teamOn) return p;
  const R = 1.5, abx = _tB.x - _tA.x, aby = _tB.y - _tA.y;
  const u = clamp(((p.x - _tA.x) * abx + (p.y - _tA.y) * aby) / (abx * abx + aby * aby));
  _tq.set(_tA.x + abx * u, _tA.y + aby * u);
  const dx = p.x - _tq.x, dy = p.y - _tq.y, d = Math.hypot(dx, dy);
  if (d < R && d > 1e-4) p.set(_tq.x + (dx / d) * R, _tq.y + (dy / d) * R);
  return p;
}
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const angLerp = (a, b, k) => a + angDiff(a, b) * k;
let allArrived = false;
function updateElves(t, dt, w, hurry, inSpace) {
  let movedAny = false; allArrived = true;
  // foydalanuvchi oxirigacha surib kutib turgan bo'lsa, elflar yugurib keladi
  const boost = hurry ? 1.75 : 1;
  teamCapsule();
  for (let i = 0; i < walkers.length; i++) {
    const W = walkers[i], e = W.e;
    const target = easeInOut(clamp((w - W.delay) / 0.6)) * W.len;
    const vmax = 1.45 * W.pace * boost;
    const step = clamp(target - W.dist, -vmax * dt, vmax * dt);
    W.dist += step;
    const moving = Math.abs(step) > 1e-4;
    const pos = avoidTeam(atDist(W, W.dist, _pp)), ahead = avoidTeam(atDist(W, clamp(W.dist + (step >= 0 ? 0.4 : -0.4), 0, W.len), _pa));
    const arrived = W.dist > W.len - 0.05;
    let want = e.yaw, rate = 5;
    if (moving && ahead.distanceTo(pos) > 1e-4) want = Math.atan2(ahead.x - pos.x, ahead.y - pos.y);
    else if (arrived) {
      // yetib kelgach kameraga qaraydi: avval boshini buradi, kamera juda yonga o'tsa joyida qadam tashlab o'giriladi
      const toCam = Math.atan2(camera.position.x - pos.x, camera.position.z - pos.y), diff = Math.abs(angDiff(e.yaw, toCam));
      if (diff > 0.85) W.turning = true; else if (diff < 0.08) W.turning = false;
      if (W.turning) { want = toCam; rate = 2.4; }
    }
    e.yaw = angLerp(e.yaw, want, Math.min(1, dt * rate));
    e.x = pos.x; e.z = pos.y; e.y = groundH(pos.x, pos.y);
    e.speed = moving ? Math.abs(step) / Math.max(dt, 1e-4) : 0;
    e.arrived = arrived;
    if (moving) movedAny = true;
    if (!arrived) allArrived = false;
    setBlob(i, e.x, e.z, 0.8 * e.scale);
  }
  // koinotda elflar ko'rinmaydi: animatsiya hisoblanmaydi
  if (!inSpace) crowd.update(t, dt, camera.position, elfMood);
  if (movedAny || elfMood.cheer) shadowDirty = true;
}

/* ---------- yumshoq kontakt soyalar (elflar va qahramon ostida) ---------- */
const blobTex = canvasTex(64, 64, (x, w, h) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(0,0,0,.75)"); g.addColorStop(0.5, "rgba(0,0,0,.35)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, w, h); }, false);
const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, color: "#0a0f22", polygonOffset: true, polygonOffsetFactor: -2 }), 64);
blobs.frustumCulled = false; blobs.renderOrder = 1; blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(blobs);
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _bp = new THREE.Vector3();
function setBlob(i, x, z, size) { _bp.set(x, groundH(x, z) + 0.02, z); _bs.set(size, 1, size); blobs.setMatrixAt(i, _bm.compose(_bp, _bq, _bs)); }
/* --- hikoya --- */
// chana archa atrofida kameradan biroz chapda yuradi. Burchak ekran eniga qarab hisoblanadi: chana kadr chetidan
// taxminan 1/3 ichkarida turadi, shuning uchun tik ekranda (telefon) ham Qor bobo doim ko'rinadi
// Kamera ko'rish burchagi. Tik ekranda (telefon) kadr tor bo'lgani uchun burchak ekran eniga qarab kengayadi:
// eniga kamida ~46° ko'rinadi, shunda chana va bug'ular ekranga sig'adi
function fovFor(w, h) {
  if (w >= h) return 52;
  const aspect = w / h, wantH = (42 * Math.PI) / 180;
  const v = (2 * Math.atan(Math.tan(wantH / 2) / aspect) * 180) / Math.PI;
  return Math.min(80, Math.max(64, v));
}
// Tik ekranda kamera archadan uzoqroqda turadi (biroz balandroqda): archa, chana, bug'ular va elflar kadrga to'liq tushadi
function pullFor(w, h) { return w >= h ? 1 : lerp(1, 1.45, smooth(0.75, 0.45, w / h)); }
const SLEIGH_R = 7.8, sleighOffFor = () => {
  const w = innerWidth, h = innerHeight, fov = fovFor(w, h), pull = pullFor(w, h);
  // kadr yarim enining ulushi; tik ekranda jamoa kadrga to'liq sig'maydi, shuning uchun markazga yaqinroq
  // (Qor bobo o'tirgan chana ko'rinadi, oldindagi bug'ular chetga chiqishi mumkin)
  const k = lerp(-0.6, 0.62, smooth(0.6, 1, w / h)) * Math.tan((fov * Math.PI) / 360) * (w / h);
  let lo = -0.85, hi = 0.6;                                       // -sin(a)R / (15.5 - cos(a)R) = k ni yechamiz
  for (let i = 0; i < 30; i++) { const a = (lo + hi) / 2; if (-Math.sin(a) * SLEIGH_R / (15.5 * pull - Math.cos(a) * SLEIGH_R) > k) lo = a; else hi = a; }
  return (lo + hi) / 2;
};
let SLEIGH_OFF = sleighOffFor(), sleighOffTarget = SLEIGH_OFF;
const heroKey = new THREE.PointLight("#ffe2b8", 10, 14, 2); scene.add(heroKey);
const _rel = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _hp = new THREE.Vector3(), _tmp = new THREE.Vector3();
const _right = new THREE.Vector3(), _upv = new THREE.Vector3(), _fwd = new THREE.Vector3();
function camRel(cam, x, y, dist, out) {
  cam.getWorldDirection(_fwd); _right.crossVectors(_fwd, cam.up).normalize(); _upv.crossVectors(_right, _fwd).normalize();
  return out.copy(cam.position).addScaledVector(_fwd, dist).addScaledVector(_right, x).addScaledVector(_upv, y);
}
function camQuat(cam, yaw, pitch, roll, out) { _e.set(pitch, yaw, roll, "YXZ"); return out.copy(cam.quaternion).multiply(_q2.setFromEuler(_e)); }
let launchU = 0, launchState = 0, launchClock = 0, landedPuff = false, heroPrevAng = SLEIGH_OFF;
const heroWorld = new THREE.Vector3(), heroLast = new THREE.Vector3();
function updateHero(t, dt, inSpace, space) {
  const host = inSpace ? spaceScene : scene;
  // sahna almashganda eski uchqunlar boshqa dunyoda osilib qolmasin
  if (hero.parent !== host) { host.add(hero); host.add(trail); clearTrail(); }
  SLEIGH_OFF += (sleighOffTarget - SLEIGH_OFF) * (1 - Math.exp(-dt * 2));      // ekran burilsa, sekin moslashadi
  let speed = 2, air = true, wave = 0, raise = 0;
  if (inSpace) {
    // koinot: boshida yonimizdan sekin uchib o'tadi va qo'l silkitadi, keyin Yerga sho'ng'iydi
    const fly = smooth(0.02, 0.14, space);
    camRel(spaceCam, lerp(2.6, 1.4, fly) + Math.sin(t * 0.4) * 0.3, lerp(0.9, -1.2, fly) + Math.sin(t * 0.7) * 0.25, lerp(15, 13, fly), hero.position);
    camQuat(spaceCam, lerp(-Math.PI / 2 - 0.35, Math.PI - 0.75, fly), lerp(0.05, 0.35, fly) + Math.sin(t * 0.9) * 0.04, Math.sin(t * 0.6) * 0.08, hero.quaternion);
    wave = 1 - fly;
    // koinotda jo'nash holati qolib ketmasin: qayta pastga tushganda Qor bobo yana yerda, joyida turadi
    if (launchState === 0) launchU = 0;
  } else {
    const land = easeInOut(smooth(0.385, 0.465, sp));
    camRel(camera, 1.4, -1.2, 13, _rel);
    camQuat(camera, Math.PI - 0.75, 0.3 + Math.sin(t * 0.9) * 0.04, Math.sin(t * 0.6) * 0.08, _q1);
    // archa atrofida aylanish: kamera bilan birga, biroz orqada
    const ang = orbS * Math.PI * 2 + SLEIGH_OFF;
    let dAng = ang - heroPrevAng; dAng -= Math.round(dAng / (Math.PI * 2)) * Math.PI * 2;   // 360° → 0° o'tishi harakat emas
    const moved = Math.abs(dAng); heroPrevAng = ang;
    _hp.set(Math.sin(ang) * SLEIGH_R, 0, Math.cos(ang) * SLEIGH_R); _hp.y = groundH(_hp.x, _hp.z);
    _q2.setFromAxisAngle(_upv.set(0, 1, 0), ang + Math.PI / 2);   // aylana bo'ylab oldinga
    const groundSpeed = Math.min(1.4, moved / Math.max(dt, 1e-3) * 2.2);
    if (launchU <= 0) {
      _tmp.copy(_hp); _tmp.y += Math.pow(1 - land, 1.5) * 6 * (land > 0 ? 1 : 0);
      hero.position.copy(_rel).lerp(_tmp, land);
      hero.quaternion.copy(_q1).slerp(_q2, land);
      speed = lerp(2, groundSpeed, smooth(0.8, 1, land)); air = land < 0.97; wave = land > 0.99 && groundSpeed < 0.1 ? 1 : 0;
      if (land > 0.99 && !landedPuff) { landedPuff = true; for (let i = 0; i < 80; i++) addParticle(_tmp.set(_hp.x + (Math.random() - 0.5) * 4, _hp.y + 0.1, _hp.z + (Math.random() - 0.5) * 4), _rel.set((Math.random() - 0.5) * 3, Math.random() * 1.5, (Math.random() - 0.5) * 3), WHITE_C, 0.5, 1.1, false); }
      if (land < 0.5) landedPuff = false;
      heroWorld.copy(hero.position);
    }
    // jo'nash: Qor bobo hassasini ko'taradi, bug'ular chopib osmonga ko'tariladi
    if (launchState === 1) {
      launchClock += dt; raise = smooth(0, 0.6, launchClock); speed = launchClock > 1.2 ? 1 : 0; air = false;
      if (Math.random() < 0.7) emitTrail(_tmp.copy(hero.position).add(_upv.set(0, 2.6, 0)), 1.6, 3);
      if (launchClock > 1.8) { launchState = 2; sfxBells(); sfxWhoosh(); }
    }
    if (launchState === 2) launchU = Math.min(1, launchU + dt / 6.5);
    else if (launchState === 0 && launchU > 0) launchU = Math.max(0, launchU - dt / 3);
    if (launchU > 0) {
      const u = launchU, run = smooth(0, 0.25, u), climb = Math.pow(smooth(0.1, 1, u), 1.4);
      // aylana bo'ylab tezlashib, keyin osmonga yuqoriga burilib ko'tariladi (turgan joyidan, sakrashsiz)
      const a2 = ang + run * 0.9 + climb * 2.2;
      _tmp.set(Math.sin(a2) * (SLEIGH_R + climb * 40), groundH(_hp.x, _hp.z) + climb * 250, Math.cos(a2) * (SLEIGH_R + climb * 40));
      const swingX = Math.min(3.5, 17 * camera.aspect * 0.28);
      camRel(camera, Math.sin(t * 0.3) * swingX, -3.2, 17 + Math.cos(t * 0.3) * 2, heroWorld);
      const endK = smooth(0.6, 0.98, u);
      hero.position.copy(_tmp).lerp(heroWorld, endK);
      _q1.setFromEuler(_e.set(-0.35 * smooth(0.05, 0.4, u) * (1 - endK), a2 + Math.PI / 2, Math.sin(t) * 0.1 * smooth(0, 0.15, u), "YXZ"));
      camQuat(camera, Math.atan2(Math.cos(t * 0.3) * swingX, Math.sin(t * 0.3) * 2), 0.12, -Math.cos(t * 0.3) * 0.18, _q2);   // harakat yo'nalishiga qaraydi, burilishda qiyshayadi
      hero.quaternion.copy(_q1).slerp(_q2, endK);
      speed = 2; air = u > 0.12; wave = endK; raise = (1 - endK) * 0.6;
      heroWorld.copy(hero.position);
    }
    // kalit yorug'lik: qahramonni tunda ko'rinadigan qiladi
    camRel(camera, 0, 0, 0, _tmp); heroKey.position.copy(hero.position).lerp(_tmp, 0.4); heroKey.position.y += 3;
    // haqiqiy soya: chana va bug'ular archa yonida qimirlasa, soya xaritasi yangilanadi (aks holda soya joyida qotib qolardi)
    if (hero.position.lengthSq() < 45 * 45 && (hero.position.distanceToSquared(heroLast) > 1e-6 || speed > 0.05 || raise > 0.01)) shadowDirty = true;
    heroLast.copy(hero.position);
  }
  animateDeer(t, dt, speed, air);
  animateQor(t, dt, wave, raise);
  // uchayotganda chang'i va tuyoqlardan sehrli uchqunlar
  if (air && speed > 1.5) {
    hero.updateMatrixWorld(true);
    emitTrail(rig.localToWorld(_tmp.set(0.5, 0.05, -1.2)), 0.15, 2); emitTrail(rig.localToWorld(_tmp.set(-0.5, 0.05, -1.2)), 0.15, 2);
    for (const D of deer) if (Math.random() < 0.5) emitTrail(rig.localToWorld(_tmp.set(D.g.position.x, D.g.position.y + 0.1, D.g.position.z)), 0.3, 1);
  }
  updateTrail(dt);
  heroShadow(!inSpace && launchU < 0.25);
}
// kontakt soyalar: chana (1) + bug'ular (4); nuqtalar oldindan, har kadrda yangi massiv yaratilmaydi
const HERO_BLOBS = [[0, 0, 1.6, 3.2]].concat(deer.map((D) => [D.g.position.x, D.g.position.z, 0.9, 1.6]));
const _he = new THREE.Euler();
function heroShadow(show) {
  const base = walkers.length;
  hero.updateMatrixWorld(true);
  const yaw = _he.setFromQuaternion(hero.quaternion, "YXZ").y;
  for (let k = 0; k < HERO_BLOBS.length; k++) {
    const [x, z, sx, sz] = HERO_BLOBS[k];
    if (!show) { blobs.setMatrixAt(base + k, _bm.compose(_bp.set(0, -50, 0), _bq.identity(), _bs.set(0.0001, 1, 0.0001))); continue; }
    rig.localToWorld(_tmp.set(x, 0, z));
    const gy = groundH(_tmp.x, _tmp.z), h = Math.max(0, _tmp.y - gy), f = 1 - smooth(0, 8, h);
    _bq.setFromAxisAngle(_upv.set(0, 1, 0), yaw);
    blobs.setMatrixAt(base + k, _bm.compose(_bp.set(_tmp.x, gy + 0.02, _tmp.z), _bq, _bs.set(Math.max(0.0001, sx * f), 1, Math.max(0.0001, sz * f))));
  }
  _bq.identity();
  blobs.count = base + HERO_BLOBS.length; blobs.instanceMatrix.needsUpdate = true;
}
function startLaunch() { if (launchState !== 0) return; launchState = 1; launchClock = 0; }
function resetLaunch() { launchState = 0; }
const WHITE_C = new THREE.Color("#dfe8ff");

/* ---------- qor (GPU) ---------- */
const SNOW_BOX = new THREE.Vector3(70, 45, 70);
const snowMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  uniforms: { t: { value: 0 }, cam: { value: new THREE.Vector3() }, box: { value: SNOW_BOX }, map: { value: softDot() }, scale: { value: innerHeight * pr * 0.5 }, wind: { value: new THREE.Vector2(0.6, 0.2) } },
  vertexShader: `uniform float t; uniform vec3 cam; uniform vec3 box; uniform float scale; uniform vec2 wind; attribute float sz; attribute float sp; varying float a;
    void main(){
      vec3 p = position;
      p.y -= t * sp;
      p.x += t * wind.x * sp * 0.6 + sin(t*0.7 + position.z) * 0.6;
      p.z += t * wind.y * sp * 0.6 + cos(t*0.5 + position.x) * 0.6;
      p = mod(p - cam + box*0.5, box) + cam - box*0.5;
      vec4 mv = modelViewMatrix * vec4(p,1.0);
      gl_PointSize = clamp(sz * scale / -mv.z, 1.0, 70.0);
      a = smoothstep(0.2, 2.0, -mv.z) * (1.0 - smoothstep(25.0, 34.0, -mv.z));
      gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform sampler2D map; varying float a; void main(){ vec4 c = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vec3(0.95,0.97,1.0), c.a * a * 0.9); }`,
});
{
  const n = Math.round((isMobile ? 5000 : 11000) * quality), pos = new Float32Array(n * 3), sz = new Float32Array(n), sp = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set([Math.random() * SNOW_BOX.x, Math.random() * SNOW_BOX.y, Math.random() * SNOW_BOX.z], i * 3);
    sz[i] = 0.05 + Math.pow(Math.random(), 3) * 0.12; sp[i] = 0.9 + Math.random() * 1.4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("sz", new THREE.BufferAttribute(sz, 1)); g.setAttribute("sp", new THREE.BufferAttribute(sp, 1));
  const snow = new THREE.Points(g, snowMat); snow.frustumCulled = false; scene.add(snow);
}

/* ---------- salyut (3D zarrachalar) ---------- */
const FW_MAX = isMobile ? 7000 : 14000;
const fwPos = new Float32Array(FW_MAX * 3), fwCol = new Float32Array(FW_MAX * 3), fwSize = new Float32Array(FW_MAX), fwAlpha = new Float32Array(FW_MAX);
const fwVel = new Float32Array(FW_MAX * 3), fwLife = new Float32Array(FW_MAX), fwDecay = new Float32Array(FW_MAX), fwFlick = new Uint8Array(FW_MAX);
let fwCount = 0, fwWasLive = false;
const fwGeo = new THREE.BufferGeometry();
fwGeo.setAttribute("position", new THREE.BufferAttribute(fwPos, 3).setUsage(THREE.DynamicDrawUsage));
fwGeo.setAttribute("color", new THREE.BufferAttribute(fwCol, 3).setUsage(THREE.DynamicDrawUsage));
fwGeo.setAttribute("size", new THREE.BufferAttribute(fwSize, 1).setUsage(THREE.DynamicDrawUsage));
fwGeo.setAttribute("alpha", new THREE.BufferAttribute(fwAlpha, 1).setUsage(THREE.DynamicDrawUsage));
const fwMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
  // maxSize: telefonda kichikroq (ekranni to'ldiradigan ulkan nuqtalar kuchsiz GPU'ni qotiradi); kameraga tekkanda so'nadi
  uniforms: { map: { value: softDot() }, scale: { value: innerHeight * pr * 0.5 }, maxSize: { value: isMobile ? 140 : 260 } },
  vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; uniform float scale; uniform float maxSize; varying vec3 vC; varying float vA;
    void main(){ vC = color; vec4 mv = modelViewMatrix*vec4(position,1.0); float z = -mv.z; vA = alpha * smoothstep(0.5, 2.5, z);
      gl_PointSize = clamp(size*scale/z, 1.5, maxSize); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC*2.2, t.a*vA); }`,
});
const fwPoints = new THREE.Points(fwGeo, fwMat); fwPoints.frustumCulled = false; scene.add(fwPoints);
const FW_COLORS = ["#ffd36e", "#ff4f73", "#5fb8ff", "#ffffff", "#b98cff", "#6ff2c4", "#ff9f43"].map(c => new THREE.Color(c));
const WILLOW_C = new THREE.Color("#ffc860"), GLITTER_C = new THREE.Color("#ffffff"), ROCKET_C = new THREE.Color("#ffd9a0");
const rockets = [];
function addParticle(p, v, c, size, decay, flick) {
  if (fwCount >= FW_MAX) return;
  const i = fwCount++, b = i * 3;
  fwPos[b] = p.x; fwPos[b + 1] = p.y; fwPos[b + 2] = p.z;
  fwVel[b] = v.x; fwVel[b + 1] = v.y; fwVel[b + 2] = v.z;
  fwCol[b] = c.r; fwCol[b + 1] = c.g; fwCol[b + 2] = c.b;
  fwSize[i] = size; fwLife[i] = 1; fwDecay[i] = decay; fwFlick[i] = flick ? 1 : 0; fwAlpha[i] = 1;
}
let riseBoost = 0;
function launch(target, big) {
  const tx = target ? target.x : (Math.random() - 0.5) * 260, tz = target ? target.z : -60 - Math.random() * 220;
  const ty = target ? target.y : 70 + Math.random() * 90 + riseBoost * 200;
  rockets.push({ p: new THREE.Vector3(tx + (Math.random() - 0.5) * 20, groundH(tx, tz), tz), ty, tx, tz, big, c: FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)] });
}
const tmpV = new THREE.Vector3();
let flashV = 0;
function explode(p, c, big, toward) {
  const kind = ["peony", "peony", "ring", "willow", "glitter", "double"][Math.floor(Math.random() * 6)];
  const c2 = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
  const n = Math.round((big ? 420 : 260) * quality * (kind === "willow" ? 0.7 : 1));
  const speed = (big ? 26 : 19) * (toward ? 0.6 : 1);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, th = Math.random() * 6.283, s = Math.sqrt(1 - u * u);
    const k = kind === "ring" ? 1 : Math.cbrt(Math.random());
    tmpV.set(s * Math.cos(th), kind === "ring" ? u * 0.15 : u, s * Math.sin(th)).multiplyScalar(speed * k);
    if (toward) tmpV.addScaledVector(toward, speed * 0.9);
    let col = c, decay = 0.35 + Math.random() * 0.25, size = big ? 2.2 : 1.6, flick = false;
    if (kind === "willow") { col = WILLOW_C; decay = 0.18; }
    if (kind === "glitter") { flick = true; if (i % 2) col = GLITTER_C; }
    if (kind === "double" && i % 2) { col = c2; tmpV.multiplyScalar(0.55); }
    if (toward) size *= 0.18;
    addParticle(p, tmpV, col, size, decay, flick);
  }
  flashV = Math.min(0.6, flashV + (big ? 0.25 : 0.12));
  sfxBoom(big);
}
function updateFireworks(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.p.y += dt * (r.big ? 95 : 85);
    r.p.x += (r.tx - r.p.x) * dt * 0.8; r.p.z += (r.tz - r.p.z) * dt * 0.8;
    if (Math.random() < 0.8) addParticle(r.p, tmpV.set((Math.random() - 0.5) * 2, -6, (Math.random() - 0.5) * 2), ROCKET_C, 0.9, 2.2, false);
    if (r.p.y >= r.ty) { explode(r.p, r.c, r.big); rockets.splice(i, 1); }
  }
  const drag = Math.pow(0.35, dt);
  for (let i = 0; i < fwCount; i++) {
    fwLife[i] -= fwDecay[i] * dt;
    if (fwLife[i] <= 0) {                                       // oxirgisini o'rniga ko'chirish
      const j = --fwCount;
      if (i !== j) {
        fwPos.copyWithin(i * 3, j * 3, j * 3 + 3); fwVel.copyWithin(i * 3, j * 3, j * 3 + 3); fwCol.copyWithin(i * 3, j * 3, j * 3 + 3);
        fwSize[i] = fwSize[j]; fwLife[i] = fwLife[j]; fwDecay[i] = fwDecay[j]; fwFlick[i] = fwFlick[j];
      }
      i--; continue;
    }
    const b = i * 3;
    fwVel[b] *= drag; fwVel[b + 1] = fwVel[b + 1] * drag - 9.8 * dt * 0.9; fwVel[b + 2] *= drag;
    fwPos[b] += fwVel[b] * dt; fwPos[b + 1] += fwVel[b + 1] * dt; fwPos[b + 2] += fwVel[b + 2] * dt;
    const l = fwLife[i];
    fwAlpha[i] = (l < 0.35 ? l / 0.35 : 1) * (fwFlick[i] ? (Math.random() < 0.5 ? 1 : 0.15) : 1);
  }
  fwGeo.setDrawRange(0, fwCount);
  if (fwCount || fwWasLive) for (const k of ["position", "color", "size", "alpha"]) {
    const at = fwGeo.attributes[k]; at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(1, fwCount) * at.itemSize); at.needsUpdate = true;
  }
  fwWasLive = fwCount > 0;
}
// ekranga urilib portlaydigan salyut: kameraning oldida portlaydi va zarralar kameraga uchadi
const _bf = new THREE.Vector3(), _br = new THREE.Vector3(), _bpos = new THREE.Vector3();
function burstAtScreen() {
  camera.getWorldDirection(_bf);
  _br.crossVectors(_bf, camera.up).normalize();
  _bpos.copy(camera.position).addScaledVector(_bf, 22 + Math.random() * 10).addScaledVector(_br, (Math.random() - 0.5) * 16);
  _bpos.y += (Math.random() - 0.3) * 8;
  explode(_bpos, FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)], true, _bf.negate());
  later(0.45, shake);
}

/* ---------- koinot: Yer shari, Quyosh, Somon yo'li ---------- */
const spaceScene = new THREE.Scene();
spaceScene.background = new THREE.Color("#000002");
loadHDR("hdri/studio.exr", (env) => { spaceScene.environment = env; spaceScene.environmentIntensity = 0.2; });
const spaceCam = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 1, 30000);
const R_E = 100;

// maqsad nuqta: Yerning tungi tomonida, kun-tun chegarasidan biroz o'tgan joy (u yerda hozir Yangi yil kechasi)
const TARGET_N = (() => { const lat = THREE.MathUtils.degToRad(41.3), phi = ((69.2 + 180) / 360) * Math.PI * 2;
  return new THREE.Vector3(-Math.cos(phi) * Math.cos(lat), Math.sin(lat), Math.sin(phi) * Math.cos(lat)).normalize(); })();   // Toshkent
const SPACE_UP = new THREE.Vector3().crossVectors(TARGET_N, new THREE.Vector3(1, 0, 0)).normalize();
const SPACE_SIDE = new THREE.Vector3().crossVectors(TARGET_N, SPACE_UP).normalize();
const SUN_DIR = new THREE.Vector3().copy(SPACE_SIDE).multiplyScalar(0.95).addScaledVector(TARGET_N, -0.12).addScaledVector(SPACE_UP, -0.25).normalize();
// Yer yuzasi to'liq GPU'da, 3D shovqin bilan chiziladi (qit'alar, okean, muz, bulutlar, shahar chiroqlari)
// atmosfera: tashqi yupqa ko'k nur
const atmo = new THREE.Mesh(new THREE.SphereGeometry(R_E * 1.06, 64, 48), new THREE.ShaderMaterial({
  side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { sun: { value: SUN_DIR } },
  vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform vec3 sun; varying vec3 vN; varying vec3 vW;
    void main(){ vec3 V = normalize(cameraPosition - vW); float rim = pow(clamp(1.0 + dot(V, normalize(vN)) * 1.0, 0.0, 1.0), 0.0);
      float k = pow(1.0 - abs(dot(V, -normalize(vN))), 3.0);
      float l = smoothstep(-0.4, 0.5, dot(-normalize(vN), sun) * -1.0 + 0.0);
      float lit = smoothstep(-0.35, 0.6, dot(normalize(vW), sun));
      gl_FragColor = vec4(vec3(0.3, 0.6, 1.0) * k * (lit * 1.6 + 0.06), 1.0); }`,
}));
spaceScene.add(atmo);
const { earth, clouds, earthMat, textures: earthTextures } = createEarth(renderer, SUN_DIR, R_E);
spaceScene.add(earth, clouds);
// Quyosh
{
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("rgba(255,250,235,1)", "rgba(255,210,150,0.25)"), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  sun.position.copy(SUN_DIR).multiplyScalar(12000); sun.scale.setScalar(1500); spaceScene.add(sun);
}
// yulduzlar va Somon yo'li
let spaceStarMat;
{
  const n = isMobile ? 7000 : 14000, pos = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n);
  const bandN = new THREE.Vector3(0.3, 1, 0.5).normalize(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
    if (i % 2) { v.addScaledVector(bandN, -v.dot(bandN) * (0.85 + Math.random() * 0.15)).normalize(); }   // Somon yo'li tasmasi
    pos.set(v.multiplyScalar(15000).toArray(), i * 3);
    sz[i] = Math.random() < 0.97 ? 1.1 + Math.random() * 1.6 : 3 + Math.random() * 2.5; ph[i] = Math.random() * 6.28;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("size", new THREE.BufferAttribute(sz, 1)); g.setAttribute("ph", new THREE.BufferAttribute(ph, 1));
  spaceStarMat = starMat.clone(); spaceStarMat.uniforms.pr = starMat.uniforms.pr;
  spaceScene.add(new THREE.Points(g, spaceStarMat));
}
spaceScene.add(new THREE.AmbientLight("#ffffff", 0.08));
{ const sl = new THREE.DirectionalLight("#fff6e8", 1.5); sl.position.copy(SUN_DIR).multiplyScalar(100); spaceScene.add(sl); const fill = new THREE.DirectionalLight("#6f9bff", 0.35); fill.position.set(-SUN_DIR.x, -SUN_DIR.y, -SUN_DIR.z).multiplyScalar(100); spaceScene.add(fill); }
// maqsad nuqta: Yerning tungi tomonida, kun-tun chegarasiga yaqin
const _sv = new THREE.Vector3(), _sl = new THREE.Vector3(), _away = new THREE.Vector3();
// s: 0..1 koinot bosqichi (0 = koinotda, 1 = bulutlar ichida)
function updateSpace(s, t) {
  const reveal = easeInOut(smooth(0, 0.3, s));               // avval yulduzlarga qarab turamiz, keyin Yer ko'rinadi
  const approach = smooth(0.2, 1, s);
  const a = approach * approach * (3 - 2 * approach);
  const dist = R_E * (1.03 + 7.5 * Math.pow(1 - a, 1.7));       // yaqinlashgan sari sekinlashadi
  // kamera biroz yon tomondan yaqinlashadi, oxirida pastga qarab tushadi
  const side = SPACE_SIDE;
  _sv.copy(TARGET_N).multiplyScalar(dist).addScaledVector(side, R_E * 2.2 * (1 - a)).addScaledVector(SPACE_UP, -R_E * 1.2 * (1 - a));
  spaceCam.position.copy(_sv);
  // qarash nuqtasi: avval koinot (Yerdan teskari), keyin Yer markazi, oxirida yer yuzasi ufqi
  _away.copy(_sv).addScaledVector(SPACE_UP, R_E * 6).addScaledVector(TARGET_N, R_E * 4);
  _sl.set(0, 0, 0).lerp(_v3a.copy(TARGET_N).multiplyScalar(R_E * 0.97).addScaledVector(SPACE_UP, R_E * 0.55), smooth(0.5, 1, s));   // oxirida ufqqa qaraymiz
  _away.lerp(_sl, reveal);
  spaceCam.up.copy(SPACE_UP);
  spaceCam.lookAt(_away);
  clouds.rotation.y = t * 0.0015; earthMat.uniforms.clOff.value = (t * 0.0015) / (Math.PI * 2);
  spaceStarMat.uniforms.t.value = t;
}
const _v3a = new THREE.Vector3();

/* ---------- post-effektlar (bloom) ---------- */
let composer = null, bloom = null, renderPass = null, filmPass = null;
function setupComposer() {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: isMobile ? 0 : 4 });
  composer = new EffectComposer(renderer, rt);
  renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.85, 0.55, 0.82);
  bloom.nMips = isMobile ? 3 : 5;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // kino effekti: yumshoq vinyetka, ozgina rang ajralishi va plyonka doni
  filmPass = new ShaderPass(FilmShader);
  composer.addPass(filmPass);
}
setupComposer();

/* ---------- kamera yo'li: osmondan archagacha ---------- */
const camPath = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 420, 1150),
  new THREE.Vector3(-120, 300, 820),
  new THREE.Vector3(80, 170, 520),
  new THREE.Vector3(-30, 80, 260),
  new THREE.Vector3(10, 26, 95),
  new THREE.Vector3(0, 6, 34),
  new THREE.Vector3(0, 2.4, 15.5),
], false, "centripetal");
const lookPath = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 520, -1600),
  new THREE.Vector3(0, 300, -1200),
  new THREE.Vector3(0, 80, -500),
  new THREE.Vector3(0, 20, -100),
  new THREE.Vector3(0, 6, 0),
  new THREE.Vector3(0, 4, 0),
  new THREE.Vector3(0, 3.6, 0),
], false, "centripetal");
let sp = 0, spV = 0, mx = 0, my = 0, tmx = 0, tmy = 0, lastInput = -1e9;
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { tmx = e.clientX / innerWidth - 0.5; tmy = e.clientY / innerHeight - 0.5; lastInput = performance.now(); } }, { passive: true });
addEventListener("deviceorientation", (e) => { if (e.gamma != null) { tmx = clamp(e.gamma / 60, -0.5, 0.5); tmy = clamp((e.beta - 40) / 80, -0.5, 0.5); lastInput = performance.now(); } }, { passive: true });
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let scrollMax = 1, baseFov = 52, camPull = 1, orbS = 0, orbV = 0, orbitDone = false, hurry = false, lookHero = 0;
// Archa atrofidagi aylanish (skrollning ORB_A..ORB_B qismi) o'z tezligida yuradi: eng tezi bilan ham bitta to'liq
// aylana kamida 15 soniya davom etadi, silliq tezlashib/sekinlashadi. Orqaga surilganda tezroq qaytadi.
// Aylanish davom etayotganda kamera archa oldidan ketmaydi: shuning uchun hech qachon sakrash bo'lmaydi.
const ORB_A = 0.47, ORB_B = 0.72, ORB_VMAX = 1 / 15, ORB_VBACK = 1 / 5, SP_W = 6.5, DESC_K = 4.5;
function updateCamera(t, dt) {
  const scrolled = clamp(scrollY / scrollMax);
  // 1) aylanish: kamera archa oldiga yetib kelgandan keyingina boshlanadi
  // kamera archa oldiga yetgach, aylanish o'zi (ilovadagidek) davom etadi: ko'p surish shart emas
  let orbTarget = sp >= ORB_A - 0.005 ? 1 : 0, vmax = ORB_VMAX, gain = 0.8;
  // foydalanuvchi archadan yuqoriga qaytmoqchi: 360° va 0° bir xil ko'rinadi, shuning uchun aylana
  // qisqa tomondan tez yopiladi (to'liq aylangan bo'lsa, kutishsiz darhol yuqoriga uchadi)
  if (scrolled < ORB_A - 0.01 && orbS > 0) {
    vmax = ORB_VBACK; gain = 3;
    if (orbS >= 0.5) { orbTarget = 1; if (orbS > 0.998) { orbS = 0; orbV = 0; orbTarget = 0; } }
  }
  const want = clamp((orbTarget - orbS) * gain, -ORB_VBACK, vmax);
  orbV += (want - orbV) * (1 - Math.exp(-dt * 3.2));
  orbS = clamp(orbS + orbV * dt, 0, 1);
  if ((orbS <= 0 && orbV < 0) || (orbS >= 1 && orbV > 0)) orbV = 0;
  orbitDone = orbS > 0.99;
  // 2) asosiy hikoya. Final hamma elflar archa atrofiga yig'ilmaguncha boshlanmaydi
  let target = scrolled;
  if (!allArrived) target = Math.min(target, 0.88);
  hurry = !(allArrived && orbitDone) && scrolled > 0.88;
  const lo = orbS > 0.001 ? ORB_A : 0, hi = orbS < 0.75 ? ORB_B : 1;   // elflar aylanishning oxirgi choragida yo'lga chiqadi
  // kamera skrollga "prujina" bilan ergashadi: tezligi ham silliq o'zgaradi, shuning uchun har bir surishda
  // keskin turtki yo'q, harakat videodagidek ravon boshlanib, ravon to'xtaydi
  // (kritik so'ndirilgan prujinaning aniq yechimi: kadr qanchalik uzun bo'lmasin, tebranmaydi va oshib ketmaydi)
  const goal = clamp(target, lo, hi), e0 = sp - goal, ex = Math.exp(-SP_W * dt), k = (spV + SP_W * e0) * dt;
  spV = (spV - SP_W * k) * ex; sp = goal + (e0 + k) * ex;
  if (sp < 0) { sp = 0; spV = Math.max(0, spV); } else if (sp > 1) { sp = 1; spV = Math.min(0, spV); }
  const idle = performance.now() - lastInput > 2500;
  const ax = idle ? Math.sin(t * 0.23) * 0.3 : tmx, ay = idle ? Math.sin(t * 0.17) * 0.15 : tmy;
  const km = 1 - Math.exp(-dt * 1.8);
  mx += (ax - mx) * km; my += (ay - my) * km;
  // osmondan tushish: balandda tez, yerga yaqinlashgan sari sekinlashadi (dron kadridek bir tekis ko'rinadi)
  const w = smooth(0.2, 0.45, sp), d = (1 - Math.exp(-DESC_K * w)) / (1 - Math.exp(-DESC_K));
  camPath.getPointAt(d, camPos); lookPath.getPointAt(d, camLook);
  if (camPull > 1) {                                              // telefon: oxirgi qismda kamera orqaroqqa chekinadi
    const pb = smooth(0.7, 1, d) * (camPull - 1);
    camPos.x *= 1 + pb; camPos.z *= 1 + pb; camPos.y += pb * 4;
  }
  // archa oldiga kelgach: atrofida bitta to'liq aylanish (yuqorida hisoblangan orbS).
  // Aylanish yo'lning o'zini archa o'qi atrofida buradi, shuning uchun tushishdan aylanishga o'tish uzluksiz
  const orb = orbS, spin = orb * Math.PI * 2, ob = smooth(0.9, 1, d);
  const r = Math.hypot(camPos.x, camPos.z) + Math.sin(orb * Math.PI) * 2.5;
  const a = Math.atan2(camPos.x, camPos.z) + spin + mx * 0.15 * ob;
  camPos.x = Math.sin(a) * r + mx * (30 * (1 - d) + 2) * (1 - ob); camPos.z = Math.cos(a) * r;
  camPos.y += Math.sin(orb * Math.PI) * 1.2 - my * (1 + (1 - d) * 20);
  // tabrik uchun: kamera haqiqatan osmonga ko'tariladi, pastda archa va qishloq qoladi
  const up = easeInOut(launchU);
  if (up > 0) {
    const swing = Math.sin(t * 0.08) * 0.15 * up;
    riseTo.set(Math.sin(swing) * 150, 230, Math.cos(swing) * 150);
    camPos.lerp(riseTo, up);
    camLook.lerp(riseLook.set(0, 260 + Math.sin(t * 0.1) * 8, -700), up);
  }
  // ko'tarilishda kamera Qor boboga ergashib qaraydi; qaytishda bu qarash sakrab emas, silliq yo'qoladi
  lookHero += ((launchState === 2 ? Math.sin(Math.PI * smooth(0, 0.8, launchU)) * 0.55 : 0) - lookHero) * (1 - Math.exp(-dt * 3));
  if (lookHero > 1e-3) camLook.lerp(heroWorld, lookHero);
  const fov = baseFov + up * 12;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.position.copy(camPos); camera.lookAt(camLook);
  riseBoost = up;
  return { d, walk: clamp((sp - 0.72) / 0.15), up, space: clamp(sp / 0.2) };
}
const riseTo = new THREE.Vector3(), riseLook = new THREE.Vector3();

/* ---------- HTML qatlami: yozuvlar, final ---------- */
const cloudEl = $("clouds"); let cloudO = -1;
const hint = $("hint"), count = $("count"), finaleText = $("finaleText"), flashEl = $("flash");
const shakeEls = [canvas, document.querySelector(".finale")];
let finaleDone = false, ambientRate = 1, lastAmbient = 0;
function shake() {
  for (const el of shakeEls) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
  flashV = Math.min(0.8, flashV + 0.35);
  // tebranish faqat foydalanuvchi sahifaga tekkandan keyin ruxsat etiladi (aks holda brauzer ogohlantiradi)
  const ua = navigator.userActivation;
  if (navigator.vibrate && (!ua || ua.hasBeenActive)) try { navigator.vibrate(40); } catch (e) {}
}
// Kechiktirilgan amallar sahna vaqti bilan yuradi (setTimeout emas): sahifa yashirilsa to'xtaydi,
// foydalanuvchi orqaga sursa hammasi birdan bekor qilinadi
const timers = [];
function later(s, fn) { timers.push({ at: elapsed + s, fn }); }
function runTimers() {
  for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= elapsed) { const { fn } = timers[i]; timers.splice(i, 1); fn(); }
}
// Final: 3-2-1, keyin "2027 Yangi yil muborak!" va ekranga urilib portlaydigan ko'p salyut
let finaleOn = false;
function startFinale() {
  stopFinale(); finaleOn = true;
  for (let k = 0; k < 3; k++) later(k, () => { count.innerHTML = `<span>${3 - k}</span>`; sfxTick(); });
  later(3, () => { count.textContent = ""; finaleText.classList.add("in"); sfxChime(); ambientRate = 3; });
  for (let i = 0; i < 60; i++) later(3 + i * 0.14, () => launch(null, Math.random() < 0.5));
  for (let i = 0; i < 14; i++) later(3.6 + i * 0.62 + Math.random() * 0.2, burstAtScreen);
  for (let i = 0; i < 4; i++) later(13 + i * 0.14, burstAtScreen);
  later(14, () => { finaleOn = false; ambientRate = 1.6; });
}
function stopFinale() {
  timers.length = 0; finaleOn = false; ambientRate = 1;
  count.textContent = ""; finaleText.classList.remove("in");
}
$("againBtn").addEventListener("click", () => { if (!finaleOn) startFinale(); });

/* ---------- asosiy sikl ---------- */
let lastT = performance.now(), elapsed = 0, hintO = "", frameErrors = 0;
// avtomatik sifat: har 2 soniyada o'rtacha tezlik o'lchanadi, sekin bo'lsa bosqichma-bosqich yengillashadi
let qFrames = 0, qStart = 0, qLevel = 0, qWarm = 0;
function autoQuality(now) {
  if (document.hidden || QA_FIXQ) { qStart = 0; return; }
  if (!qStart) { qStart = now; qFrames = 0; return; }
  qFrames++;
  if (now - qStart < 2000) return;
  const fps = qFrames * 1000 / (now - qStart); qStart = now; qFrames = 0;
  if (++qWarm < 2 || fps > 50 || qLevel >= 4) return;
  qLevel++;
  if (qLevel === 1) { pr = Math.max(1, pr * 0.8); }
  else if (qLevel === 2) { pr = Math.max(0.9, pr * 0.85); }
  else if (qLevel === 3) { bloom.enabled = false; filmPass.enabled = false; }
  else { pr = Math.max(0.7, pr * 0.8); }
  renderer.setPixelRatio(pr); onResize(true);
}
const tmpC = new THREE.Color();
function frame() {
  requestAnimationFrame(frame);
  if (contextLost) return;
  try { frameBody(); } catch (err) {
    // bitta xato butun sahnani qora qoldirmasin: bloomsiz davom etamiz (konsolni to'ldirmaslik uchun 3 martagacha yoziladi)
    if (frameErrors++ < 3) console.error(err);
    if (bloom) bloom.enabled = false;
  }
}
function frameBody() {
  const now = performance.now(), dt = Math.min(DT_CAP, (now - lastT) / 1000); lastT = now; elapsed += dt; const t = elapsed;
  const { d, walk, up, space } = updateCamera(t, dt);
  const inSpace = space < 1;
  if (inSpace) updateSpace(space, t);
  const cl = smooth(0.8, 0.97, space) * (1 - smooth(0.2, 0.235, sp));
  if (Math.abs(cl - cloudO) > 0.004) { cloudO = cl; cloudEl.style.opacity = cl.toFixed(3); }
  starMat.uniforms.t.value = t;
  auroraMat.uniforms.t.value = t;
  auroraMat.uniforms.k.value = 0.75 + 0.5 * (1 - d) + up * 0.4;
  snowMat.uniforms.t.value = t; snowMat.uniforms.cam.value.copy(camera.position);
  snowMat.uniforms.wind.value.set(0.6 + Math.sin(t * 0.13) * 0.5, 0.2 + Math.sin(t * 0.07) * 0.3);
  // chiroqlar: rejimlar almashadi
  const mode = Math.floor(t / 7) % 4;
  for (const b of bulbs) {
    let k;
    if (mode === 0) k = 0.5 + 0.5 * Math.sin(t * 3 + b.ph);
    else if (mode === 1) k = 0.5 + 0.5 * Math.sin(t * 6 - b.i * 0.35);
    else if (mode === 2) k = 0.5 + 0.5 * Math.sin(t * 4 - (b.i / 40) * 6.28);
    else k = (Math.floor(t * 2.5) + b.i) % 3 === 0 ? 1 : 0.2;
    tmpC.copy(b.c).multiplyScalar(0.6 + k * 3.2);
    bulbMesh.setColorAt(b.i, tmpC);
  }
  bulbMesh.instanceColor.needsUpdate = true;
  starTop.rotation.y = t * 0.6;
  treeLight.intensity = 22 + Math.sin(t * 3) * 4;
  // Qor bobo jo'nayotganda elflar sakrab xursand bo'ladi va chanani ko'zi bilan kuzatadi
  elfMood.cheer = launchState > 0; elfMood.lookAt = launchState > 0 ? heroWorld : null;
  updateElves(t, dt, walk, hurry, inSpace);
  updateHero(t, dt, inSpace, space);
  // fonda vaqti-vaqti bilan salyut
  if (!inSpace && t - lastAmbient > (2.2 + Math.random() * 3) / ambientRate) { lastAmbient = t; launch(null, false); }
  runTimers();
  updateFireworks(dt);
  // yozuvlar
  const ho = (1 - smooth(0.01, 0.04, sp)).toFixed(2);
  if (ho !== hintO) { hintO = ho; hint.style.opacity = ho; hint.style.visibility = ho === "0.00" ? "hidden" : ""; }
  // hikoya oxiri: hamma elf yig'ilib, aylanish tugagach Qor bobo jo'naydi, keyin final
  if (sp > 0.87 && allArrived && orbitDone && launchState === 0 && launchU === 0) startLaunch();
  if (launchU >= 1 && !finaleDone) { finaleDone = true; startFinale(); }
  // orqaga surilsa (hatto sanoq paytida ham) final darhol to'xtaydi, Qor bobo archa yoniga qaytadi
  else if (sp < 0.8 && (finaleDone || launchState)) { finaleDone = false; stopFinale(); resetLaunch(); }
  if (flashV > 0.003) { flashV *= Math.pow(0.9, dt * 60); flashEl.style.opacity = flashV.toFixed(3); } else if (flashV) { flashV = 0; flashEl.style.opacity = "0"; }
  if (shadowDirty && renderer.shadowMap.enabled) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
  const sc = inSpace ? spaceScene : scene, cm = inSpace ? spaceCam : camera;
  renderPass.scene = sc; renderPass.camera = cm; filmPass.uniforms.time.value = t;
  composer.render();   // doim bitta yo'l: shaderlar qayta kompilyatsiya qilinmaydi
  autoQuality(now);
}
let lastW = 0, lastH = 0;
function onResize(force) {
  scrollMax = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  // telefonda manzil qatori chiqib-yo'qolganda balandlik ozgina o'zgaradi: qayta qurmaymiz
  if (force !== true && w === lastW && Math.abs(h - lastH) < 160 && lastH) return;
  lastW = w; lastH = h;
  baseFov = fovFor(w, h); camPull = pullFor(w, h); camera.aspect = spaceCam.aspect = w / h; camera.updateProjectionMatrix(); spaceCam.fov = baseFov; spaceCam.updateProjectionMatrix();
  renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); filmPass.uniforms.res.value.set(w * pr, h * pr);
  snowMat.uniforms.scale.value = fwMat.uniforms.scale.value = trail.material.uniforms.scale.value = h * pr * 0.5;
  starMat.uniforms.pr.value = pr;
  sleighOffTarget = sleighOffFor();
}
addEventListener("resize", () => onResize());
addEventListener("orientationchange", () => setTimeout(() => onResize(true), 300));
onResize(true);
// GPU konteksti yo'qolsa (telefon xotirasi to'lsa, ilova fonga o'tsa): qora ekran o'rniga tabrik ko'rinadi,
// kontekst qaytgach sahna o'sha joyidan davom etadi
let contextLost = false;
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); contextLost = true; showFallback(true, "gl-lost"); }, false);
canvas.addEventListener("webglcontextrestored", () => {
  try { rebuildEnv(); } catch (e) { console.error(e); }
  contextLost = false; shadowDirty = true; lastT = performance.now(); onResize(true); showFallback(false, "gl-lost");
}, false);
// Oldindan tayyorlash: barcha shaderlar yuklanishda kompilyatsiya qilinadi, shunda sahna almashganda qotish bo'lmaydi
function prewarm() {
  try {
    camPath.getPointAt(0.6, camera.position); camera.lookAt(0, 3, 0);
    updateElves(0, 1 / 60, 0, false, false);
    scene.add(hero); scene.add(trail); renderer.compile(scene, camera);
    // soxta portlash: salyut shaderi ham tayyor bo'lsin
    addParticle(new THREE.Vector3(0, 5, 0), new THREE.Vector3(), FW_COLORS[0], 0.01, 50, false);
    const keepBloom = bloom.enabled;
    // soya xaritasi shaderlari ham hozir tayyorlanadi (birinchi soya chizilganda qotmasin)
    if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
    renderPass.scene = scene; renderPass.camera = camera; composer.render();
    spaceScene.add(hero); spaceScene.add(trail); renderer.compile(spaceScene, spaceCam);
    renderPass.scene = spaceScene; renderPass.camera = spaceCam; updateSpace(0.5, 0); composer.render();
    bloom.enabled = keepBloom;
  } catch (e) { console.error(e); }
}
// teksturalar va HDR yuklangach: hammasi GPU'ga oldindan yuklanadi, keyin ko'rsatiladi
Promise.race([Promise.all(ASSET_LOADS), new Promise((r) => setTimeout(r, 12000))]).then(() => {
  for (const tx of earthTextures) if (tx.image) renderer.initTexture(tx);
  prewarm();
  requestAnimationFrame(() => { lastT = performance.now(); frame(); requestAnimationFrame(() => { document.body.classList.add("ready"); openGate(isSoundOn); }); });
});
// faqat sinov yig'masida (npm run build -- --mode qa): hikoya holatini avtomatik testlar o'qiy oladi
if (QA) window.__yy = { get s() { return { sp, orbS, orbV, orbitDone, allArrived, launchState, launchU, finaleDone, finaleOn, timers: timers.length, qLevel, pr, fw: fwCount, hint: hintO, inSpace: sp < 0.2, cam: camera.position.toArray(), hero: hero.position.toArray(), heroHost: hero.parent === scene ? 1 : 0 }; } };
