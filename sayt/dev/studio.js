// Qahramonlar studiyasi: asosiy sahnadagidek yoritish (tun, oy, kalit nur, HDR), tayyor kamera burchaklari
import * as THREE from "three";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { hero, animateDeer, animateQor } from "../src/characters/sleighTeam.js";

const P = new URLSearchParams(location.search);
const view = P.get("view") || "team", space = view === "space";
const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(space ? "#000002" : "#0d1a40");
if (!space) scene.fog = new THREE.Fog("#223a70", 60, 400);
const camera = new THREE.PerspectiveCamera(+(P.get("fov") || 40), innerWidth / innerHeight, 0.05, 500);
scene.add(hero);
const pmrem = new THREE.PMREMGenerator(renderer);
if (space) {
  scene.add(new THREE.AmbientLight("#ffffff", 0.08));
  const sl = new THREE.DirectionalLight("#fff6e8", 1.5); sl.position.set(80, 40, 60); scene.add(sl);
  const fill = new THREE.DirectionalLight("#6f9bff", 0.35); fill.position.set(-80, -40, -60); scene.add(fill);
} else {
  scene.add(new THREE.HemisphereLight("#33498a", "#0a0f22", 1.1));
  const moon = new THREE.DirectionalLight("#a9c0ff", 1.6); moon.position.copy(new THREE.Vector3(-0.55, 0.42, -1).normalize().multiplyScalar(60));
  moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 200 }); moon.shadow.bias = -0.0005;
  scene.add(moon);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#eef3fc", roughness: 0.92 }));
  ground.receiveShadow = true; scene.add(ground);
}
const key = new THREE.PointLight("#ffe2b8", 10, 14, 2); scene.add(key);
const tree = new THREE.PointLight("#ffb45e", 14, 22, 1.7); tree.position.set(5, 3, 2); if (!space) scene.add(tree);
hero.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// kamera burchaklari (qahramon koordinatalarida: chana z≈-2.3, bug'ular z≈1..3)
const views = {
  team: [V(7.5, 2.6, 2.2), V(0, 1.1, 0.6)], qb: [V(1.05, 2.15, -1.25), V(0, 1.78, -2.85)], qbside: [V(2.2, 2.0, -2.3), V(0, 1.6, -2.75)],
  face: [V(0.3, 2.0, -2.05), V(0, 1.9, -2.85)], qbfront: [V(0.25, 2.1, -1.15), V(0, 1.62, -2.85)], deerside: [V(3.3, 1.3, 3.25), V(0.56, 1.05, 3.1)], deer: [V(-2.4, 1.7, 4.4), V(-0.56, 1.25, 3.1)], deerface: [V(-1.1, 1.85, 4.05), V(-0.56, 1.72, 3.4)],
  sleigh: [V(3.2, 2.0, -0.4), V(0, 0.95, -2.3)], front: [V(2.5, 2.2, 7.5), V(0, 1.3, 1.0)], back: [V(-3.5, 3.2, -7.5), V(0, 1.2, -1)],
  top: [V(4, 7, -1), V(0, 1, -0.5)], space: [V(6.5, 2.0, 3.5), V(0, 1.2, 0.2)],
};
const [cp, ct] = views[view] || views.team;
camera.position.copy(cp); camera.lookAt(ct);
const controls = new OrbitControls(camera, canvas); controls.target.copy(ct); controls.update();
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.85, 0.55, 0.82));
composer.addPass(new OutputPass());
const speed = +(P.get("speed") || 0), air = P.get("air") === "1", wave = +(P.get("wave") || 0), raise = +(P.get("raise") || 0);
let t = +(P.get("t") || 3);
for (let i = 0; i < 120; i++) { t += 1 / 60; animateDeer(t, 1 / 60, speed, air); animateQor(t, 1 / 60, wave, raise); }
function frame() {
  if (P.get("anim") === "1") { t += 1 / 60; animateDeer(t, 1 / 60, speed, air); animateQor(t, 1 / 60, wave, raise); }
  key.position.copy(hero.position).add(V(0, 1, -1)).lerp(camera.position, 0.4); key.position.y += 3;
  controls.update(); composer.render();
}
new EXRLoader().load(space ? "/hdri/studio.exr" : "/hdri/night.exr", (tex) => {
  tex.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(tex).texture; scene.environmentIntensity = space ? 0.2 : 0.3;
  frame(); frame(); document.body.dataset.ready = "1";
  renderer.setAnimationLoop(P.get("anim") === "1" || P.get("orbit") === "1" ? frame : null);
}, undefined, () => { frame(); document.body.dataset.ready = "1"; });
window.__studio = { hero, camera, renderer };
