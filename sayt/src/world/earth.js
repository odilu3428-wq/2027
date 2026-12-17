// Haqiqiy Yer shari: NASA Blue Marble / Black Marble teksturalari, relyef, okean aksi, bulutlar, shahar chiroqlari
import * as THREE from "three";
import { ASSET_LOADS } from "../core/env.js";

export function createEarth(renderer, SUN_DIR, R_E) {
  // Haqiqiy Yer: NASA Blue Marble / Black Marble asosidagi teksturalar (jamoat mulki, three.js misollaridan)
  const texLoader = new THREE.TextureLoader();
  function loadTex(url, srgb) {
    let done; ASSET_LOADS.push(new Promise((r) => (done = r)));
    const tex = texLoader.load(url, () => done(), undefined, () => done());
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  const eDay = loadTex("textures/earth_day.jpg", true), eNight = loadTex("textures/earth_lights.jpg", true), eNorm = loadTex("textures/earth_normal.jpg", false),
    eOcean = loadTex("textures/earth_ocean.jpg", false), eCloud = loadTex("textures/earth_clouds.jpg", false);
  const earthVS = `varying vec2 vUv; varying vec3 vNo; varying vec3 vW;
    void main(){ vUv = uv; vNo = normal; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const earthMat = new THREE.ShaderMaterial({
    uniforms: { sun: { value: SUN_DIR }, day: { value: eDay }, night: { value: eNight }, nmap: { value: eNorm }, ocean: { value: eOcean }, cl: { value: eCloud }, clOff: { value: 0 } },
    vertexShader: earthVS,
    fragmentShader: `uniform vec3 sun; uniform sampler2D day; uniform sampler2D night; uniform sampler2D nmap; uniform sampler2D ocean; uniform sampler2D cl; uniform float clOff;
      varying vec2 vUv; varying vec3 vNo; varying vec3 vW;
      void main(){
        vec3 n = normalize(vNo);
        vec3 east = normalize(cross(vec3(0.0,1.0,0.0), n) + 1e-5), north = cross(n, east);
        vec3 tn = texture2D(nmap, vUv).xyz * 2.0 - 1.0;
        vec3 N = normalize(n + (east * tn.x + north * tn.y) * 0.9);
        vec3 V = normalize(cameraPosition - vW);
        float l = dot(N, sun), lg = dot(n, sun);
        float dayK = smoothstep(-0.15, 0.25, lg);
        vec3 alb = texture2D(day, vUv).rgb;
        float sea = texture2D(ocean, vUv).r;
        // bulut soyasi
        float cs = texture2D(cl, vUv + vec2(clOff - 0.002, 0.0)).r;
        vec3 col = alb * (max(l, 0.0) * 1.6 * (1.0 - cs * 0.45) + 0.008);
        // okean yaltirashi (quyosh aksi)
        vec3 H = normalize(sun + V);
        col += sea * pow(max(dot(n, H), 0.0), 90.0) * vec3(1.0, 0.92, 0.8) * 1.2 * dayK;
        col += sea * pow(max(dot(n, H), 0.0), 12.0) * vec3(0.2, 0.35, 0.6) * 0.12 * dayK;
        // kun-tun chegarasida iliq rang
        col *= mix(vec3(1.0), vec3(1.25, 0.8, 0.6), smoothstep(0.35, 0.0, lg) * dayK);
        // tungi shahar chiroqlari
        vec3 lights = max(texture2D(night, vUv).rgb - vec3(0.05, 0.05, 0.09), 0.0);
        lights = vec3(1.0, 0.72, 0.4) * dot(lights, vec3(0.5, 0.4, 0.1)) * 3.2;
        col += lights * (1.0 - dayK) * (1.0 - cs * 0.7);
        // atmosfera: chekkada ko'k nur, quyosh tomonda kuchliroq
        float fr = pow(1.0 - max(dot(n, V), 0.0), 3.0);
        col += vec3(0.28, 0.55, 1.0) * fr * (smoothstep(-0.25, 0.5, lg) * 1.3 + 0.03);
        col = mix(col, vec3(0.35, 0.55, 0.9) * max(lg, 0.0) * 0.35, fr * 0.35);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(R_E, 160, 120), earthMat);
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { sun: { value: SUN_DIR }, cl: { value: eCloud }, t: { value: 0 } },
    vertexShader: earthVS,
    fragmentShader: `uniform vec3 sun; uniform sampler2D cl; varying vec2 vUv; varying vec3 vNo; varying vec3 vW;
      void main(){ vec3 n = normalize(vNo); float a = texture2D(cl, vUv).r; float l = dot(n, sun);
        vec3 c = vec3(1.0) * (max(l, 0.0) * 1.35 + 0.01) * mix(vec3(1.0), vec3(1.2, 0.85, 0.7), smoothstep(0.3, 0.0, l) * step(0.0, l));
        gl_FragColor = vec4(c, a * 0.95); }`,
  });
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(R_E * 1.008, 128, 96), cloudMat);
  return { earth, clouds, earthMat, cloudMat, textures: [eDay, eNight, eNorm, eOcean, eCloud] };
}
