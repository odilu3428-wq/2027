// Elflar studiyasi: asosiy sahnadagidek yoritish (tun, oy, HDR, bloom), tayyor kamera burchaklari
import * as THREE from "three";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createElfCrowd } from "../src/characters/elfCrowd.js";

const P = new URLSearchParams(location.search);
const view = P.get("view") || "row", I = +(P.get("i") || 0);
const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#0d1a40"); scene.fog = new THREE.Fog("#223a70", 60, 400);
const camera = new THREE.PerspectiveCamera(+(P.get("fov") || 35), innerWidth / innerHeight, 0.02, 500);
scene.add(new THREE.HemisphereLight("#33498a", "#0a0f22", 1.1));
const moon = new THREE.DirectionalLight("#a9c0ff", 1.6); moon.position.copy(new THREE.Vector3(-0.55, 0.42, -1).normalize().multiplyScalar(60));
moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 200 }); moon.shadow.bias = -0.0005;
scene.add(moon);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#eef3fc", roughness: 0.92 }));
ground.receiveShadow = true; scene.add(ground);
const key = new THREE.PointLight("#ffe2b8", 10, 14, 2); scene.add(key);
const treeL = new THREE.PointLight("#ffb45e", 26, 22, 1.7); treeL.position.set(view === "crowd" || view === "cheer" ? 0 : 1.5, 3, view === "crowd" || view === "cheer" ? 2.4 : -4.5); scene.add(treeL);
if (view === "crowd" || view === "cheer") {
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.9, 7.6, 32), new THREE.MeshStandardMaterial({ color: "#1d5a3b", roughness: 0.85 })); cone.position.y = 3.8; scene.add(cone);
}
const n = view === "crowd" || view === "cheer" ? 34 : view === "row" ? 10 : view === "walk" || view === "run" ? 6 : 1;
const crowd = createElfCrowd(view === "row" || view === "crowd" || view === "cheer" || view === "walk" || view === "run" ? n : Math.max(n, I + 1), { detail: +(P.get("detail") || 1) });
for (const m of crowd.meshes) scene.add(m);
const E = crowd.elves;
document.getElementById("info").textContent = `verts/elf ${crowd.verts}  draws ${crowd.meshes.length}`;
// joylashuv
const speed = view === "run" ? +(P.get("speed") || 2.2) : view === "walk" ? +(P.get("speed") || 1.0) : 0;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
E.forEach((e, k) => {
  if (P.get("look") !== "free") { e.lookT = 1e9; e.lookMode = 0; e.waveT = 1e9; }
  e.arrived = !(view === "walk" || view === "run");
  if (view === "row") { e.x = (k - (n - 1) / 2) * 0.55; e.z = 0; e.yaw = 0; }
  else if (view === "crowd" || view === "cheer") { const a = (k / n) * Math.PI * 2, r = 4.7 + (k % 2) * 1.0; e.x = Math.sin(a) * r; e.z = Math.cos(a) * r; e.yaw = 0; }
  else if (view === "walk" || view === "run") { e.x = (k - (n - 1) / 2) * 0.62; e.z = -k * 0.25; e.yaw = 0; e.speed = speed; }
  else { e.x = 0; e.z = 0; e.yaw = 0; if (k !== I) e.y = -100; }
});
const one = E[Math.min(I, E.length - 1)], sc = one.scale;
const views = {
  row: [V(0, 1.05, 4.3), V(0, 0.62, 0)], one: [V(0.45, 0.95, 1.85), V(0, 0.6, 0)], face: [V(0.12, 0.92 * sc, 0.62), V(0, 0.86 * sc, 0)],
  side: [V(1.9, 0.8, 0.25), V(0, 0.6, 0)], back: [V(-0.9, 1.1, -1.6), V(0, 0.68, 0)], walk: [V(3.2, 0.9, 1.2), V(0, 0.55, 0)], run: [V(3.2, 0.9, 1.2), V(0, 0.55, 0)],
  crowd: [V(0, 2.4, 15.5), V(0, 3.0, 0)], cheer: [V(0, 2.4, 15.5), V(0, 2.0, 0)],
};
const [cp, ct] = views[view] || views.row;
camera.position.copy(cp); camera.lookAt(ct);
const controls = new OrbitControls(camera, canvas); controls.target.copy(ct); controls.update();
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.85, 0.55, 0.82));
composer.addPass(new OutputPass());
let t = +(P.get("t") || 4);
const mood = { cheer: view === "cheer" };
const follow = view === "walk" || view === "run";
const base = camera.position.clone(), baseT = controls.target.clone();
function step(dt) {
  t += dt;
  if (follow) for (const e of E) e.z += e.speed * dt;
  if (view === "crowd" || view === "cheer") for (const e of E) e.yaw = Math.atan2(camera.position.x - e.x, camera.position.z - e.z);
  crowd.update(t, dt, camera.position, mood);
  if (follow) { const z = E[0].z; camera.position.set(base.x, base.y, base.z + z); controls.target.set(baseT.x, baseT.y, baseT.z + z); }
}
for (let i = 0; i < 150; i++) step(1 / 60);
function frame() {
  if (P.get("anim") === "1") step(1 / 60);
  key.position.copy(controls.target).add(V(0, 1, 0)).lerp(camera.position, 0.4); key.position.y += 3;
  controls.update(); composer.render();
}
new EXRLoader().load("/hdri/night.exr", (tex) => {
  tex.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(tex).texture; scene.environmentIntensity = 0.3;
  frame(); frame(); document.body.dataset.ready = "1";
  renderer.setAnimationLoop(P.get("anim") === "1" || P.get("orbit") === "1" ? frame : null);
}, undefined, () => { frame(); document.body.dataset.ready = "1"; });
window.__elves = { crowd, camera, renderer, step, frame };
