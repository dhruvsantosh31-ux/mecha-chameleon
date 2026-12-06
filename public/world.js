// World rendering: renderer, sky, lighting, procedural textures and every map object.
import * as THREE from 'three';
import { SOLIDS, MAP_HALF, BUILDINGS, LAUNCH_PADS, PICKUPS, POWERUP_TYPES } from '/shared/map.js';

// =====================================================================
//  Renderer, camera, sky, lights
// =====================================================================
export const canvas = document.getElementById('game');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

export const scene = new THREE.Scene();
const HORIZON = new THREE.Color(0xc9d8de);
scene.background = HORIZON.clone();
scene.fog = new THREE.Fog(HORIZON, 35, 175);

export const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 400);
camera.rotation.order = 'YXZ';
scene.add(camera);

// Sky dome with a vertical gradient and a sun glow.
const SUN_DIR = new THREE.Vector3(0.45, 0.62, 0.35).normalize();
{
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x3f7fc8) }, horizon: { value: HORIZON }, sunDir: { value: SUN_DIR } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vDir;
        void main(){ float h = clamp(vDir.y, 0.0, 1.0); vec3 c = mix(horizon, top, pow(h, 0.55));
        float s = max(dot(normalize(vDir), sunDir), 0.0); c += vec3(1.0,0.9,0.7) * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.25);
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  sky.renderOrder = -1;
  scene.add(sky);
  sky.onBeforeRender = () => sky.position.copy(camera.position);
}

scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x5a5245, 1.25));
export const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.position.copy(SUN_DIR).multiplyScalar(80);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 220 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// =====================================================================
//  Procedural textures (no image files needed)
// =====================================================================
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function canvasTex(size, draw, color = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function noiseFill(g, s, base, n, spread, size = 2) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const v = (rnd() - 0.5) * spread;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(rnd() * s, rnd() * s, size, size);
  }
}
function blotches(g, s, color, n, rMin, rMax) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = color; g.beginPath();
    g.arc(rnd() * s, rnd() * s, rMin + rnd() * (rMax - rMin), 0, Math.PI * 2); g.fill();
  }
}
function bricks(base, mortar, vary) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = mortar; g.fillRect(0, 0, s, s);
    const bh = s / 16, bw = s / 4;
    for (let row = 0; row < 16; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let col = -1; col < 5; col++) {
        const l = 0.85 + rnd() * vary;
        const c = new THREE.Color(base).multiplyScalar(l);
        g.fillStyle = `#${c.getHexString()}`;
        g.fillRect(col * bw + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
      }
    }
    noiseFill(g, s, 'rgba(0,0,0,0)', 3000, 0.12);
  });
}
const TEX = {
  asphalt: canvasTex(512, (g, s) => {
    noiseFill(g, s, '#3d4143', 18000, 0.22, 2);
    blotches(g, s, 'rgba(0,0,0,0.07)', 30, 10, 50);
    blotches(g, s, 'rgba(255,255,255,0.03)', 20, 10, 40);
    g.strokeStyle = 'rgba(15,15,15,0.5)'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { // cracks
      let x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 40; g.lineTo(x, y); } g.stroke();
    }
  }),
  sidewalk: canvasTex(256, (g, s) => {
    noiseFill(g, s, '#a9a69e', 5000, 0.15);
    g.strokeStyle = 'rgba(60,55,50,0.45)'; g.lineWidth = 3;
    for (let i = 0; i <= s; i += s / 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  }),
  grass: canvasTex(256, (g, s) => {
    noiseFill(g, s, '#4f7a35', 0, 0);
    for (let i = 0; i < 9000; i++) {
      const c = 0.7 + rnd() * 0.6;
      g.strokeStyle = `rgba(${Math.floor(70 * c)},${Math.floor(125 * c)},${Math.floor(45 * c)},0.8)`;
      const x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y - 3 - rnd() * 4); g.stroke();
    }
  }),
  concrete: canvasTex(256, (g, s) => {
    noiseFill(g, s, '#8e8e88', 8000, 0.16);
    blotches(g, s, 'rgba(60,50,40,0.06)', 25, 8, 40);
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 0; x < s; x += s / 2) g.fillRect(x, 0, 2, s);
  }),
  brickRed: bricks(0x9a4a35, '#8b8278', 0.3),
  brickTan: bricks(0xb89a72, '#9c958a', 0.25),
  plaster: canvasTex(256, (g, s) => { noiseFill(g, s, '#d9cfbd', 6000, 0.1); blotches(g, s, 'rgba(120,100,80,0.05)', 20, 10, 50); }),
  corrugatedWall: canvasTex(128, (g, s) => {
    for (let x = 0; x < s; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#7f8a8f'); gr.addColorStop(0.5, '#b4bec2'); gr.addColorStop(1, '#7f8a8f'); g.fillStyle = gr; g.fillRect(x, 0, 8, s); }
    blotches(g, s, 'rgba(120,70,40,0.08)', 12, 4, 14);
  }),
  roof: canvasTex(256, (g, s) => { noiseFill(g, s, '#55524d', 14000, 0.3, 2); }),
  wood: canvasTex(256, (g, s) => {
    g.fillStyle = '#9c7444'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#a57c4a', '#94693b', '#a9824f', '#8f673a'][i]; g.fillRect(0, i * s / 4 + 3, s, s / 4 - 6);
      g.strokeStyle = 'rgba(70,45,20,0.25)';
      for (let k = 0; k < 6; k++) { g.beginPath(); const y = i * s / 4 + 6 + rnd() * (s / 4 - 12); g.moveTo(0, y); g.bezierCurveTo(s / 3, y + 3, s / 2, y - 3, s, y + 1); g.stroke(); }
    }
    g.strokeStyle = '#5a3f20'; g.lineWidth = 12; g.strokeRect(6, 6, s - 12, s - 12);
    g.lineWidth = 10; g.beginPath(); g.moveTo(8, 8); g.lineTo(s - 8, s - 8); g.stroke();
    g.fillStyle = '#333'; for (const [x, y] of [[12, 12], [s - 12, 12], [12, s - 12], [s - 12, s - 12]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  }),
  corrugated: canvasTex(256, (g, s) => {
    for (let x = 0; x < s; x += 10) { const gr = g.createLinearGradient(x, 0, x + 10, 0); gr.addColorStop(0, '#c8c8c8'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#b0b0b0'); g.fillStyle = gr; g.fillRect(x, 0, 10, s); }
    blotches(g, s, 'rgba(110,60,30,0.12)', 25, 3, 12);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, s, 6); g.fillRect(0, s - 6, s, 6);
  }),
  hedge: canvasTex(256, (g, s) => {
    noiseFill(g, s, '#2f5426', 0, 0);
    for (let i = 0; i < 2500; i++) { const c = 0.6 + rnd() * 0.8; g.fillStyle = `rgba(${Math.floor(55 * c)},${Math.floor(110 * c)},${Math.floor(40 * c)},0.9)`; g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 3, 1.6, rnd() * 3, 0, 7); g.fill(); }
  }),
  metal: canvasTex(128, (g, s) => {
    noiseFill(g, s, '#6c6f70', 1500, 0.18);
    g.strokeStyle = '#3c3f40'; g.lineWidth = 2;
    for (let i = 0; i < s; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  }),
  rust: canvasTex(256, (g, s) => { noiseFill(g, s, '#8a8f8c', 4000, 0.2); blotches(g, s, 'rgba(130,70,35,0.35)', 50, 4, 22); g.fillStyle = 'rgba(0,0,0,0.2)'; for (let y = 0; y < s; y += 64) g.fillRect(0, y, s, 3); }),
  stripes: canvasTex(128, (g, s) => { g.fillStyle = '#f2c230'; g.fillRect(0, 0, s, s); g.fillStyle = '#222'; for (let i = -s; i < s * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - s, s); g.lineTo(i - s, s); g.fill(); } }),
  pad: canvasTex(128, (g, s) => {
    g.fillStyle = '#1b1f22'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#ff7a1a';
    for (let k = 0; k < 3; k++) { const y = 18 + k * 34; g.beginPath(); g.moveTo(s / 2, y); g.lineTo(s - 22, y + 26); g.lineTo(s - 38, y + 26); g.lineTo(s / 2, y + 12); g.lineTo(38, y + 26); g.lineTo(22, y + 26); g.fill(); }
  }),
  grill: canvasTex(64, (g, s) => { g.fillStyle = '#9da3a6'; g.fillRect(0, 0, s, s); g.fillStyle = '#4b4f52'; for (let y = 4; y < s; y += 6) g.fillRect(4, y, s - 8, 3); }),
};

// Scale a BoxGeometry's UVs so textures tile at a constant world size.
export function boxGeo(w, h, d, texScale = 2) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / texScale, uv.getY(i) * dims[f][1] / texScale);
  }
  return geo;
}
const std = (o) => new THREE.MeshStandardMaterial(o);

// =====================================================================
//  Paints: every surface a survivor can copy onto themselves
// =====================================================================
// key -> { map, color, roughness, metalness }. Painting copies these onto the survivor's body.
export const PAINTS = {};
function paintMat(key, opts) {
  PAINTS[key] = opts;
  const m = std(opts);
  m.userData.paintKey = key;
  return m;
}
export const paintables = []; // meshes a survivor can sample with the paint ability
export const trampolines = []; // { g, b, mat, squash } for the bounce animation

const CONTAINER_COLORS = [0xa8342a, 0x23589a, 0xd07a26, 0x2c7a4c, 0x6c3a84, 0x8a8f94];
const containerMats = CONTAINER_COLORS.map((c, i) => paintMat(`container${i}`, { map: TEX.corrugated, color: c, roughness: 0.55, metalness: 0.35 }));
const FACADES = [
  paintMat('brickred', { map: TEX.brickRed, roughness: 0.92 }),
  paintMat('plaster', { map: TEX.plaster, color: 0xe7dcc6, roughness: 0.95 }),
  paintMat('bricktan', { map: TEX.brickTan, roughness: 0.92 }),
  paintMat('metalwall', { map: TEX.corrugatedWall, roughness: 0.5, metalness: 0.45 }),
];
const INTERIOR = paintMat('interior', { map: TEX.plaster, color: 0xcfc6b4, roughness: 0.95 });
const M = {
  wall: paintMat('concrete', { map: TEX.concrete, roughness: 0.95 }),
  roof: paintMat('roof', { map: TEX.roof, roughness: 1 }),
  crate: paintMat('wood', { map: TEX.wood, roughness: 0.85 }),
  hedge: paintMat('hedge', { map: TEX.hedge, roughness: 1 }),
  pillar: paintMat('tank', { map: TEX.rust, roughness: 0.6, metalness: 0.4 }),
  furniture: paintMat('furniture', { color: 0x6b4a33, roughness: 0.75 }),
  sofa: paintMat('fabric', { color: 0x4d5f6e, roughness: 1 }),
  shelf: paintMat('shelf', { color: 0x8a6f52, roughness: 0.8 }),
  dock: paintMat('metal', { map: TEX.metal, roughness: 0.55, metalness: 0.6 }),
  dockleg: paintMat('steel', { color: 0x3a3d3f, roughness: 0.5, metalness: 0.6 }),
  stairs: paintMat('concrete2', { map: TEX.concrete, color: 0xb5b3ab, roughness: 0.95 }),
  ac: paintMat('ac', { map: TEX.grill, roughness: 0.5, metalness: 0.5 }),
  asphalt: paintMat('asphalt', { map: TEX.asphalt, roughness: 1 }),
  sidewalk: paintMat('sidewalk', { map: TEX.sidewalk, roughness: 0.95 }),
  grass: paintMat('grass', { map: TEX.grass, roughness: 1 }),
  bark: paintMat('bark', { color: 0x5b4330, roughness: 1 }),
  leaves: paintMat('leaves', { color: 0x3f6e2e, roughness: 0.9, flatShading: true }),
  barrelBlue: paintMat('barrelblue', { color: 0x2456a6, roughness: 0.45, metalness: 0.4 }),
  barrelRed: paintMat('barrelred', { color: 0xa82a24, roughness: 0.45, metalness: 0.4 }),
  hazard: paintMat('hazard', { map: TEX.stripes, roughness: 0.6 }),
};
const glassMat = std({ color: 0x24384a, roughness: 0.08, metalness: 0.9, envMapIntensity: 1 });
const frameMat = std({ color: 0xe8e4dc, roughness: 0.7 });
const tireMat = std({ color: 0x151515, roughness: 0.9 });
const chromeMat = std({ color: 0xd0d4d8, roughness: 0.2, metalness: 1 });

function addMesh(geo, mat, x, y, z, { cast = true, receive = true, paint = true, parent = scene } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m);
  if (paint && mat.userData && mat.userData.paintKey) paintables.push(m);
  return m;
}

// =====================================================================
//  Ground: asphalt yard, sidewalks around buildings, grass along the edges
// =====================================================================
{
  const size = MAP_HALF * 2 + 2;
  const g = new THREE.PlaneGeometry(size, size);
  g.attributes.uv.array.forEach((v, i, a) => { a[i] = v * size / 6; });
  const ground = addMesh(g, M.asphalt, 0, 0, 0, { cast: false });
  ground.rotation.x = -Math.PI / 2;

  const flat = (mat, x, z, w, d, y, scale) => {
    const geo = new THREE.PlaneGeometry(w, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / scale, uv.getY(i) * d / scale);
    const m = addMesh(geo, mat, x, y, z, { cast: false });
    m.rotation.x = -Math.PI / 2;
    return m;
  };
  // grass strips along the perimeter
  flat(M.grass, 0, -MAP_HALF + 3, MAP_HALF * 2, 6, 0.01, 4);
  flat(M.grass, 0, MAP_HALF - 3, MAP_HALF * 2, 6, 0.01, 4);
  flat(M.grass, -MAP_HALF + 3, 0, 6, MAP_HALF * 2 - 12, 0.011, 4);
  flat(M.grass, MAP_HALF - 3, 0, 6, MAP_HALF * 2 - 12, 0.011, 4);
  // sidewalks around buildings
  for (const b of BUILDINGS) flat(M.sidewalk, b.cx, b.cz, b.w + 3, b.d + 3, 0.02, 2);
  // painted parking / road lines
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xe6d36a, roughness: 0.8 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.8 });
  const line = (mat, x, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.025, z); m.receiveShadow = true; scene.add(m); };
  for (let z = -36; z <= 36; z += 4) line(lineMat, 0, z, 0.2, 2);       // dashed centre lines
  for (let x = -36; x <= 36; x += 4) line(lineMat, x, 0, 2, 0.2);
  for (let x = -12; x <= 0; x += 3) line(whiteMat, x - 8, 34, 0.15, 4);  // parking bays
  for (let z = -32; z <= -24; z += 3) line(whiteMat, 14, z, 4, 0.15);
}

// =====================================================================
//  Map solids
// =====================================================================
let containerIndex = 0;
const windowSpots = [];
for (const b of SOLIDS) {
  switch (b.kind) {
    case 'car': buildCar(b); continue;
    case 'tree': buildTree(b); continue;
    case 'barrel': buildBarrel(b); continue;
    case 'trampoline': buildTrampoline(b); continue;
    case 'watertank': buildWaterTank(b); continue;
    case 'pillar': buildTank(b); continue;
    default: break;
  }
  let mat;
  if (b.kind === 'building') {
    const style = BUILDINGS[b.g].style;
    // outer walls show the facade on the outside and plaster inside: use a material per face
    mat = b.outer ? faceMaterials(b, FACADES[style], INTERIOR) : INTERIOR;
    if (b.outer && b.h >= 4) windowSpots.push(b);
  } else if (b.kind === 'container') mat = containerMats[containerIndex++ % containerMats.length];
  else mat = M[b.kind] || M.crate;
  const scale = b.kind === 'crate' ? Math.max(b.w, b.h) : b.kind === 'container' ? 2.6 : b.kind === 'ac' ? 1.2 : 2;
  const mesh = addMesh(boxGeo(b.w, b.h, b.d, scale), mat, b.x, b.y, b.z, { cast: b.kind !== 'wall' });
  if (Array.isArray(mat)) paintables.push(mesh);
  if (b.kind === 'roof') {
    // parapet trim
    const trim = std({ color: 0x6f6a62, roughness: 0.9 });
    addMesh(boxGeo(b.w, 0.35, 0.2), trim, b.x, b.y + 0.3, b.z - b.d / 2 + 0.1, { paint: false });
    addMesh(boxGeo(b.w, 0.35, 0.2), trim, b.x, b.y + 0.3, b.z + b.d / 2 - 0.1, { paint: false });
    addMesh(boxGeo(0.2, 0.35, b.d), trim, b.x - b.w / 2 + 0.1, b.y + 0.3, b.z, { paint: false });
    addMesh(boxGeo(0.2, 0.35, b.d), trim, b.x + b.w / 2 - 0.1, b.y + 0.3, b.z, { paint: false });
  }
}

// Outer wall: facade on the side that faces away from the building centre.
function faceMaterials(b, facade, inside) {
  const bd = BUILDINGS[b.g];
  const mats = [inside, inside, inside, inside, inside, inside]; // px nx py ny pz nz
  if (b.w > b.d) { if (b.z < bd.cz) mats[5] = facade; else mats[4] = facade; }
  else { if (b.x < bd.cx) mats[1] = facade; else mats[0] = facade; }
  mats[2] = facade; mats[3] = facade;
  return mats;
}

// Windows on outer walls (instanced for speed): glass pane + frame on the outside face.
{
  const spots = [];
  for (const b of windowSpots) {
    const bd = BUILDINGS[b.g];
    const alongX = b.w > b.d;
    const len = alongX ? b.w : b.d;
    if (len < 3) continue;
    const n = Math.floor((len - 1) / 2.6);
    const sign = alongX ? (b.z < bd.cz ? -1 : 1) : (b.x < bd.cx ? -1 : 1);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5;
      const along = t * (len - 1.2);
      const x = alongX ? b.x + along : b.x + sign * (b.w / 2);
      const z = alongX ? b.z + sign * (b.d / 2) : b.z + along;
      const nx = alongX ? 0 : sign, nz = alongX ? sign : 0; // outward normal
      spots.push({ x, z, nx, nz, rotY: alongX ? 0 : Math.PI / 2, y: 2.0 + (bd.h > 4.5 ? 0.6 : 0) });
    }
  }
  const glass = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 1.1, 0.04), glassMat, spots.length);
  const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 1.3, 0.03), frameMat, spots.length);
  const sill = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.08, 0.16), frameMat, spots.length);
  const o = new THREE.Object3D();
  spots.forEach((s, i) => {
    o.rotation.set(0, s.rotY, 0);
    const at = (off, dy) => { o.position.set(s.x + s.nx * off, s.y + dy, s.z + s.nz * off); o.updateMatrix(); return o.matrix; };
    frame.setMatrixAt(i, at(0.017, 0));
    glass.setMatrixAt(i, at(0.04, 0));
    sill.setMatrixAt(i, at(0.08, -0.62));
  });
  for (const m of [glass, frame, sill]) { m.receiveShadow = true; scene.add(m); }
}

function buildCar(b) {
  const alongX = b.w > b.d;
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z);
  g.rotation.y = alongX ? 0 : Math.PI / 2;
  const L = Math.max(b.w, b.d), W = Math.min(b.w, b.d);
  const paint = paintMat(`car${b.color.toString(16)}`, { color: b.color, roughness: 0.3, metalness: 0.6 });
  const body = addMesh(new THREE.BoxGeometry(L, 0.7, W), paint, 0, 0.62, 0, { parent: g });
  const cabin = addMesh(new THREE.BoxGeometry(L * 0.5, 0.55, W * 0.88), paint, -L * 0.05, 1.22, 0, { parent: g });
  // windows wrap the cabin
  addMesh(new THREE.BoxGeometry(L * 0.46, 0.42, W * 0.9), glassMat, -L * 0.05, 1.22, 0, { parent: g, paint: false });
  addMesh(new THREE.BoxGeometry(L * 0.52, 0.06, W * 0.86), paint, -L * 0.05, 1.5, 0, { parent: g, paint: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const wheel = addMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 18), tireMat, sx * L * 0.32, 0.36, sz * (W / 2 - 0.08), { parent: g, paint: false });
    wheel.rotation.x = Math.PI / 2;
    const hub = addMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.28, 12), chromeMat, sx * L * 0.32, 0.36, sz * (W / 2 - 0.08), { parent: g, paint: false });
    hub.rotation.x = Math.PI / 2;
  }
  const lightMat = std({ color: 0xfff6d0, emissive: 0xfff2c0, emissiveIntensity: 0.6 });
  const tailMat = std({ color: 0xaa1010, emissive: 0x660000, emissiveIntensity: 0.6 });
  for (const sz of [-1, 1]) {
    addMesh(new THREE.BoxGeometry(0.05, 0.14, 0.34), lightMat, L / 2 + 0.01, 0.75, sz * (W / 2 - 0.3), { parent: g, paint: false });
    addMesh(new THREE.BoxGeometry(0.05, 0.14, 0.34), tailMat, -L / 2 - 0.01, 0.75, sz * (W / 2 - 0.3), { parent: g, paint: false });
  }
  body.castShadow = cabin.castShadow = true;
  scene.add(g);
}

function buildTree(b) {
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z);
  const s = 0.85 + rnd() * 0.4;
  addMesh(new THREE.CylinderGeometry(0.18 * s, 0.28 * s, 3.2, 10), M.bark, 0, 1.6, 0, { parent: g });
  const blobs = [[0, 3.6, 0, 1.6], [0.8, 3.1, 0.3, 1.1], [-0.7, 3.2, -0.4, 1.2], [0.2, 4.5, -0.2, 1.1], [-0.3, 3.0, 0.8, 1.0]];
  for (const [x, y, z, r] of blobs) {
    const leaf = addMesh(new THREE.IcosahedronGeometry(r * s, 1), M.leaves, x * s, y * s, z * s, { parent: g });
    leaf.rotation.set(rnd() * 3, rnd() * 3, 0);
  }
  scene.add(g);
}

function buildBarrel(b) {
  const mat = rnd() > 0.5 ? M.barrelBlue : M.barrelRed;
  addMesh(new THREE.CylinderGeometry(b.w / 2, b.w / 2, b.h, 16), mat, b.x, b.y, b.z);
  for (const dy of [-0.3, 0.3]) addMesh(new THREE.TorusGeometry(b.w / 2, 0.025, 6, 20), M.dockleg, b.x, b.y + dy, b.z, { paint: false }).rotation.x = Math.PI / 2;
}

function buildTank(b) {
  addMesh(new THREE.CylinderGeometry(b.w / 2, b.w / 2, b.h, 20), M.pillar, b.x, b.y, b.z);
  addMesh(new THREE.ConeGeometry(b.w / 2, 0.5, 20), M.pillar, b.x, b.y + b.h / 2 + 0.25, b.z);
  const ladder = addMesh(new THREE.BoxGeometry(0.4, b.h, 0.05), M.dockleg, b.x, b.y, b.z + b.w / 2 + 0.03, { paint: false });
  ladder.castShadow = false;
}

function buildWaterTank(b) {
  const r = b.w / 2;
  addMesh(new THREE.CylinderGeometry(r, r, b.h, 24), paintMat('watertank', { map: TEX.rust, color: 0xdde4e8, roughness: 0.5, metalness: 0.4 }), b.x, b.y, b.z);
  addMesh(new THREE.ConeGeometry(r * 1.05, 1.1, 24), M.dock, b.x, b.y + b.h / 2 + 0.55, b.z);
  // railing round the deck
  for (const [dx, dz, w, d] of [[0, -2.45, 5, 0.06], [0, 2.45, 5, 0.06], [-2.45, 0, 0.06, 5], [2.45, 0, 0.06, 5]]) {
    addMesh(new THREE.BoxGeometry(w, 0.06, d), M.hazard, b.x + dx, 9.1, b.z + dz, { paint: false });
  }
}

function buildTrampoline(b) {
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z);
  const frameM = std({ color: 0x1f8fff, roughness: 0.4, metalness: 0.3 });
  const padM = std({ color: 0x1565c0, roughness: 0.8 });
  const matM = std({ color: 0x111111, roughness: 0.9 });
  addMesh(new THREE.BoxGeometry(b.w - 0.5, 0.04, b.d - 0.5), matM, 0, b.h - 0.02, 0, { parent: g, paint: false });
  for (const [x, z, w, d] of [[0, -b.d / 2 + 0.15, b.w, 0.3], [0, b.d / 2 - 0.15, b.w, 0.3], [-b.w / 2 + 0.15, 0, 0.3, b.d - 0.6], [b.w / 2 - 0.15, 0, 0.3, b.d - 0.6]]) {
    addMesh(new THREE.BoxGeometry(w, 0.1, d), padM, x, b.h - 0.04, z, { parent: g, paint: false });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    addMesh(new THREE.CylinderGeometry(0.05, 0.05, b.h, 6), frameM, sx * (b.w / 2 - 0.15), b.h / 2, sz * (b.d / 2 - 0.15), { parent: g, paint: false });
  }
  g.userData.mat = matM;
  trampolines.push({ g, b, mat: g.children[0] });
  scene.add(g);
}

// Lamp posts with warm lights.
for (const [x, z] of [[-12, -4], [12, 4], [-12, 22], [14, -22], [-30, -12], [32, 18]]) {
  addMesh(new THREE.CylinderGeometry(0.07, 0.11, 5.2, 8), M.dockleg, x, 2.6, z, { paint: false });
  addMesh(new THREE.BoxGeometry(0.9, 0.08, 0.12), M.dockleg, x + 0.4, 5.15, z, { paint: false });
  addMesh(new THREE.BoxGeometry(0.4, 0.12, 0.25), std({ color: 0xfff4c8, emissive: 0xffe9a8, emissiveIntensity: 1.5 }), x + 0.8, 5.08, z, { paint: false, cast: false });
}

// City skyline beyond the walls (silhouettes softened by fog).
{
  const cityMat = std({ color: 0x5f6d7a, roughness: 1 });
  const winMat = std({ color: 0x4f5c68, roughness: 1 });
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + rnd() * 0.05;
    const r = 115 + rnd() * 55;
    const w = 10 + rnd() * 16, h = 12 + rnd() * 40, d = 10 + rnd() * 16;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rnd() > 0.5 ? cityMat : winMat);
    m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    m.rotation.y = rnd() * Math.PI;
    scene.add(m);
  }
}

// =====================================================================
//  Launch pads + power-ups
// =====================================================================
export const padMeshes = LAUNCH_PADS.map((p) => {
  const g = new THREE.Group();
  g.position.set(p.x, 0.04, p.z);
  g.rotation.y = Math.atan2(-p.dx, -p.dz);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.08, 32), [
    std({ color: 0x2a2f33, metalness: 0.6, roughness: 0.4 }),
    std({ map: TEX.pad, emissive: 0xff6a00, emissiveMap: TEX.pad, emissiveIntensity: 0.9 }),
    std({ color: 0x2a2f33 }),
  ]);
  top.receiveShadow = true;
  g.add(top);
  scene.add(g);
  return g;
});

function iconTexture(type) {
  return canvasTex(128, (g, s) => {
    const col = `#${new THREE.Color(POWERUP_TYPES[type].color).getHexString()}`;
    const grd = g.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    grd.addColorStop(0, col); grd.addColorStop(0.55, `${col}aa`); grd.addColorStop(1, `${col}00`);
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    g.fillStyle = '#fff'; g.font = 'bold 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText({ speed: '⚡', jump: '⬆', shield: '⛨' }[type], s / 2, s / 2 + 4);
  });
}
const ICONS = { speed: iconTexture('speed'), jump: iconTexture('jump'), shield: iconTexture('shield') };
export const pickupMeshes = PICKUPS.map((p) => {
  const g = new THREE.Group();
  g.position.set(p.x, p.y, p.z);
  const color = POWERUP_TYPES[p.type].color;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), std({ color, emissive: color, emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.3 }));
  gem.position.y = 1.0; gem.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 8, 32), new THREE.MeshBasicMaterial({ color }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.05;
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: ICONS[p.type], depthWrite: false }));
  icon.position.y = 1.0; icon.scale.set(1.1, 1.1, 1);
  g.add(gem, ring, icon);
  g.userData = { gem, icon, phase: p.id * 0.7 };
  scene.add(g);
  return g;
});

// Roller shutters on garage doors: closed while survivors hide, roll up when the hunt starts.
const shutters = [];
{
  const shutterMat = std({ map: TEX.corrugatedWall, color: 0xb9c2c6, roughness: 0.45, metalness: 0.5 });
  for (const bd of BUILDINGS) {
    if (bd.doorW <= 3) continue;
    for (const side of bd.door) {
      const alongX = side === 'n' || side === 's';
      const x = side === 'e' ? bd.cx + bd.w / 2 : side === 'w' ? bd.cx - bd.w / 2 : bd.cx;
      const z = side === 's' ? bd.cz + bd.d / 2 : side === 'n' ? bd.cz - bd.d / 2 : bd.cz;
      const geo = alongX ? boxGeo(bd.doorW, bd.doorH, 0.12, 1.5) : boxGeo(0.12, bd.doorH, bd.doorW, 1.5);
      geo.translate(0, -bd.doorH / 2, 0); // pivot at the top so it rolls up
      const m = new THREE.Mesh(geo, shutterMat);
      m.position.set(x, bd.doorH, z);
      m.castShadow = m.receiveShadow = true;
      m.visible = false;
      scene.add(m);
      shutters.push({ m, open: 1 });
    }
  }
}
let shutterTarget = 1;
// open = false closes the shutters instantly (round start); open = true rolls them up.
export function setShutters(open) {
  shutterTarget = open ? 1 : 0;
  if (!open) for (const s of shutters) s.open = 0;
}

export function animateWorld(now) {
  for (const s of shutters) {
    if (s.open < shutterTarget) s.open = Math.min(shutterTarget, s.open + 0.012);
    s.m.visible = s.open < 0.97;
    s.m.scale.y = Math.max(0.03, 1 - s.open);
  }
  for (const g of pickupMeshes) {
    if (!g.visible) continue;
    const { gem, icon, phase } = g.userData;
    gem.rotation.y = now / 500 + phase;
    gem.position.y = icon.position.y = 1.0 + Math.sin(now / 400 + phase) * 0.12;
  }
  for (const t of trampolines) {
    if (t.squash) {
      const p = (now - t.squash) / 400;
      t.mat.position.y = t.b.h - 0.02 - (p < 1 ? Math.sin(p * Math.PI) * 0.25 * (1 - p) : 0);
      if (p >= 1) t.squash = 0;
    }
  }
}
