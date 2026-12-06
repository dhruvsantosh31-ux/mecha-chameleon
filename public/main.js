import * as THREE from 'three';
import { SOLIDS, MAP_HALF } from '/shared/map.js';

// =====================================================================
//  DOM helpers
// =====================================================================
const $ = (id) => document.getElementById(id);
const screens = { menu: $('menu'), lobby: $('lobby'), end: $('endScreen') };
function showScreen(name) {
  for (const [k, el] of Object.entries(screens)) el.classList.toggle('hidden', k !== name);
  $('hud').classList.toggle('hidden', name !== null);
}
function toast(text) {
  const d = document.createElement('div');
  d.textContent = text;
  $('toasts').appendChild(d);
  setTimeout(() => d.remove(), 3600);
}
function feed(text, color) {
  const d = document.createElement('div');
  d.textContent = text;
  if (color) d.style.color = color;
  $('feed').appendChild(d);
  setTimeout(() => d.remove(), 6100);
}
const fmtTime = (ms) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// =====================================================================
//  Audio (tiny WebAudio synth, no asset files)
// =====================================================================
let actx = null;
function audio() {
  if (!actx) { try { actx = new AudioContext(); } catch { return null; } }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, { type = 'sine', vol = 0.15, slide = null, delay = 0 } = {}) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { vol = 0.2, freq = 2000, q = 1 } = {}) {
  const a = audio(); if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination); src.start();
}
const sfx = {
  swing: () => noise(0.18, { vol: 0.25, freq: 3200, q: 0.7 }),
  hit: () => { tone(180, 0.25, { type: 'sawtooth', vol: 0.2, slide: 60 }); noise(0.12, { vol: 0.3, freq: 900 }); },
  scan: () => { tone(500, 0.6, { vol: 0.12, slide: 1600 }); tone(1600, 0.4, { vol: 0.06, delay: 0.25, slide: 500 }); },
  camoOn: () => tone(900, 0.3, { type: 'triangle', vol: 0.1, slide: 300 }),
  camoOff: () => tone(300, 0.25, { type: 'triangle', vol: 0.1, slide: 900 }),
  beep: (hi) => tone(hi ? 1200 : 700, 0.12, { type: 'square', vol: 0.06 }),
  hunt: () => { tone(110, 1.2, { type: 'sawtooth', vol: 0.15, slide: 55 }); tone(220, 0.8, { type: 'square', vol: 0.05 }); },
  beat: (v) => { tone(60, 0.12, { vol: 0.25 * v }); tone(55, 0.12, { vol: 0.2 * v, delay: 0.16 }); },
  dead: () => tone(400, 1, { type: 'sawtooth', vol: 0.15, slide: 50 }),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.12, delay: i * 0.12 })),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.12, delay: i * 0.18 })),
};

// =====================================================================
//  Renderer / scene
// =====================================================================
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const SKY = 0x7d9b97;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 18, 80);
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 200);
camera.rotation.order = 'YXZ';
scene.add(camera);

scene.add(new THREE.HemisphereLight(0xdff5ee, 0x3a4a3f, 1.1));
const sun = new THREE.DirectionalLight(0xfff1d6, 1.6);
sun.position.set(30, 50, 20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 150 });
sun.shadow.bias = -0.0005;
scene.add(sun);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---- Procedural textures ----
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function speckle(g, s, base, n, spread) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const v = (Math.random() - 0.5) * spread;
    g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v)})`;
    g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
  }
}
const TEX = {
  asphalt: canvasTex(256, (g, s) => { speckle(g, s, '#4a514e', 4000, 0.25); }),
  concrete: canvasTex(128, (g, s) => { speckle(g, s, '#8d918c', 1500, 0.2); g.strokeStyle = 'rgba(0,0,0,0.15)'; g.strokeRect(0, 0, s, s); }),
  plaster: canvasTex(128, (g, s) => { speckle(g, s, '#c9b99a', 1200, 0.15); g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, s - 10, s, 10); }),
  wood: canvasTex(128, (g, s) => {
    g.fillStyle = '#a07a45'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#8e6a3a' : '#a98351'; g.fillRect(0, i * s / 4 + 2, s, s / 4 - 4); }
    g.strokeStyle = '#5d4424'; g.lineWidth = 6; g.strokeRect(3, 3, s - 6, s - 6);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(s, s); g.stroke();
  }),
  corrugated: canvasTex(128, (g, s) => {
    for (let x = 0; x < s; x += 8) { g.fillStyle = (x / 8) % 2 ? '#ddd' : '#fff'; g.fillRect(x, 0, 8, s); }
    g.fillStyle = 'rgba(0,0,0,0.15)'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * s, Math.random() * s, 6, 3);
  }),
  hedge: canvasTex(128, (g, s) => { speckle(g, s, '#3f6b35', 3000, 0.4); }),
  metal: canvasTex(128, (g, s) => { speckle(g, s, '#6d6f6c', 800, 0.2); g.strokeStyle = '#444'; g.lineWidth = 2; for (let i = 0; i < s; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); } }),
  rust: canvasTex(128, (g, s) => { speckle(g, s, '#7b5a45', 2500, 0.35); }),
};
TEX.asphalt.repeat.set(1, 1);

// Scale a BoxGeometry's UVs so textures tile at a constant world size.
function boxGeo(w, h, d, texScale = 2) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * dims[f][0] / texScale, uv.getY(i) * dims[f][1] / texScale);
  }
  return geo;
}

const CONTAINER_COLORS = [0xb33a2e, 0x2a5c9a, 0xd9822b, 0x2f7d4f, 0x7a3e8e];
const MATS = {
  wall: new THREE.MeshStandardMaterial({ map: TEX.concrete, roughness: 0.95 }),
  building: new THREE.MeshStandardMaterial({ map: TEX.plaster, roughness: 0.9 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x3b3f3d, roughness: 0.8 }),
  crate: new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.85 }),
  hedge: new THREE.MeshStandardMaterial({ map: TEX.hedge, roughness: 1 }),
  pillar: new THREE.MeshStandardMaterial({ map: TEX.rust, roughness: 0.7, metalness: 0.3 }),
  furniture: new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.8 }),
  dock: new THREE.MeshStandardMaterial({ map: TEX.metal, roughness: 0.6, metalness: 0.5 }),
  dockleg: new THREE.MeshStandardMaterial({ color: 0x333633, roughness: 0.6, metalness: 0.5 }),
};
const containerMats = CONTAINER_COLORS.map((c) => new THREE.MeshStandardMaterial({ map: TEX.corrugated, color: c, roughness: 0.6, metalness: 0.3 }));

// ---- Build the map ----
const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP_HALF * 2 + 2, MAP_HALF * 2 + 2), new THREE.MeshStandardMaterial({ map: TEX.asphalt, roughness: 1 }));
TEX.asphalt.repeat.set(30, 30);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
// painted lines
const lineMat = new THREE.MeshBasicMaterial({ color: 0xd8c25a });
for (const [x, z, w, d] of [[0, 0, 0.25, 60], [0, 0, 60, 0.25], [-30, 0, 0.2, 30], [30, 0, 0.2, 30]]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.01, z); scene.add(m);
}
let ci = 0;
for (const b of SOLIDS) {
  const mat = b.kind === 'container' ? containerMats[ci++ % containerMats.length] : MATS[b.kind] || MATS.crate;
  const scale = b.kind === 'crate' ? Math.max(b.w, b.h) : b.kind === 'container' ? 2.6 : 2;
  const mesh = new THREE.Mesh(boxGeo(b.w, b.h, b.d, scale), mat);
  mesh.position.set(b.x, b.y, b.z);
  mesh.castShadow = b.kind !== 'wall';
  mesh.receiveShadow = true;
  scene.add(mesh);
}
// Lamp posts for atmosphere
for (const [x, z] of [[-12, -4], [12, 4], [-12, 22], [14, -22], [-30, -12], [32, 18]]) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5), MATS.dockleg);
  pole.position.set(x, 2.5, z); scene.add(pole);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22), new THREE.MeshBasicMaterial({ color: 0xfff2b0 }));
  bulb.position.set(x, 5.05, z); scene.add(bulb);
  const pl = new THREE.PointLight(0xffe2a0, 6, 14, 1.6);
  pl.position.set(x, 4.8, z); scene.add(pl);
}

// =====================================================================
//  Collision (player = vertical box, map = AABBs)
// =====================================================================
const RADIUS = 0.35;
const solidsBounds = SOLIDS.map((b) => ({
  minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minY: b.y - b.h / 2, maxY: b.y + b.h / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2,
}));
function collide(x, y, z, h) {
  for (const b of solidsBounds) {
    if (x + RADIUS > b.minX && x - RADIUS < b.maxX && z + RADIUS > b.minZ && z - RADIUS < b.maxZ && y + h > b.minY + 0.001 && y < b.maxY - 0.001) return b;
  }
  return null;
}

// =====================================================================
//  Avatars
// =====================================================================
const avatars = new Map(); // id -> avatar
function makeNameTag(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.55)';
  const w = Math.min(250, g.measureText(text).width + 24);
  g.fillRect(128 - w / 2, 10, w, 44);
  g.fillStyle = color; g.fillText(text, 128, 33);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false }));
  sp.scale.set(1.6, 0.4, 1);
  return sp;
}
function makeRevealMarker() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ff2b4a'; g.beginPath(); g.moveTo(32, 4); g.lineTo(60, 32); g.lineTo(32, 60); g.lineTo(4, 32); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 32, 34);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, depthWrite: false }));
  sp.renderOrder = 999; sp.scale.set(0.7, 0.7, 1);
  return sp;
}

function buildSurvivor(color) {
  const g = new THREE.Group();
  const mats = [];
  const m = (o) => { const mat = new THREE.MeshStandardMaterial(o); mats.push(mat); return mat; };
  const bodyMat = m({ color, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.75, 4, 12), bodyMat);
  body.position.y = 0.72; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), m({ color: 0xf1c9a5, roughness: 0.8 }));
  head.position.y = 1.47; g.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.1), m({ color: 0x111111 }));
  visor.position.set(0, 1.5, -0.18); g.add(visor);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.2), m({ color: 0x333a36 }));
  pack.position.set(0, 0.95, 0.3); g.add(pack);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, mats, headY: 1.9 };
}

function buildChameleon() {
  const g = new THREE.Group();
  const mats = [];
  const m = (o) => { const mat = new THREE.MeshStandardMaterial(o); mats.push(mat); return mat; };
  const steel = m({ color: 0x4c5a55, metalness: 0.7, roughness: 0.35 });
  const dark = m({ color: 0x1d2422, metalness: 0.6, roughness: 0.5 });
  const glow = m({ color: 0x3dffa8, emissive: 0x3dffa8, emissiveIntensity: 1.5 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); g.add(mesh); return mesh;
  };
  add(new THREE.BoxGeometry(0.62, 0.8, 0.5), steel, 0, 1.05, 0);              // torso
  add(new THREE.BoxGeometry(0.64, 0.06, 0.52), glow, 0, 1.2, 0);              // stripe
  add(new THREE.BoxGeometry(0.46, 0.36, 0.56), steel, 0, 1.68, -0.05);        // head
  add(new THREE.BoxGeometry(0.3, 0.1, 0.25), dark, 0, 1.56, -0.4);            // snout
  add(new THREE.SphereGeometry(0.11, 12, 10), glow, -0.25, 1.74, -0.12);      // turret eyes
  add(new THREE.SphereGeometry(0.11, 12, 10), glow, 0.25, 1.74, -0.12);
  add(new THREE.BoxGeometry(0.2, 0.65, 0.22), dark, -0.17, 0.33, 0);          // legs
  add(new THREE.BoxGeometry(0.2, 0.65, 0.22), dark, 0.17, 0.33, 0);
  add(new THREE.BoxGeometry(0.16, 0.6, 0.16), dark, -0.42, 1.0, 0, 0.2);      // arms
  add(new THREE.BoxGeometry(0.16, 0.6, 0.16), dark, 0.42, 1.0, -0.1, -0.6);
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.45), m({ color: 0xdfe8e4, metalness: 0.9, roughness: 0.2 }));
  blade.position.z = -0.25; knife.add(blade);
  knife.position.set(0.42, 0.78, -0.3); g.add(knife);
  // curled tail
  add(new THREE.TorusGeometry(0.22, 0.06, 8, 20, Math.PI * 1.6), steel, 0, 0.55, 0.42, 0, Math.PI / 2, 0);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, mats, headY: 2.1, knife };
}

function getAvatar(id) {
  let av = avatars.get(id);
  if (av) return av;
  const info = lobbyPlayers.get(id) || { name: '?', color: '#fff' };
  const isCham = id === game.chameleonId;
  const built = isCham ? buildChameleon() : buildSurvivor(info.color);
  av = { id, isCham, ...built, cur: null, target: null, speed: 0, crouch: false, alive: true, camo: false, swing: false, revealed: false };
  av.nameTag = makeNameTag(info.name, isCham ? '#3dffa8' : info.color);
  av.nameTag.position.y = av.headY + 0.2;
  av.group.add(av.nameTag);
  av.marker = makeRevealMarker();
  av.marker.position.y = av.headY + 0.6;
  av.marker.visible = false;
  av.group.add(av.marker);
  for (const mat of av.mats) mat.transparent = true;
  scene.add(av.group);
  avatars.set(id, av);
  return av;
}
function clearAvatars() {
  for (const av of avatars.values()) {
    scene.remove(av.group);
    av.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
  avatars.clear();
}

// ---- First-person knife (Chameleon only) ----
const viewKnife = new THREE.Group();
{
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe8f0ec, metalness: 0.9, roughness: 0.15, transparent: true });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x3dffa8, emissive: 0x3dffa8, emissiveIntensity: 1.2, transparent: true });
  const handMat = new THREE.MeshStandardMaterial({ color: 0x2a3330, metalness: 0.6, roughness: 0.4, transparent: true });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.06, 0.38), bladeMat); blade.position.z = -0.24;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.012, 0.36), edgeMat); edge.position.set(0, -0.034, -0.24);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.14), handMat);
  const claw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.2), handMat); claw.position.set(0.02, -0.03, 0.12);
  viewKnife.add(blade, edge, handle, claw);
  viewKnife.userData.mats = [bladeMat, edgeMat, handMat];
  viewKnife.position.set(0.32, -0.28, -0.55);
  viewKnife.scale.setScalar(0.6);
  viewKnife.rotation.set(0.1, -0.15, 0);
  viewKnife.visible = false;
  camera.add(viewKnife);
}

// ---- Scan ring effect ----
const scanRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1, 64), new THREE.MeshBasicMaterial({ color: 0x00c2ff, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
scanRing.rotation.x = -Math.PI / 2;
scanRing.visible = false;
scene.add(scanRing);
let scanFx = null;

// =====================================================================
//  Game state
// =====================================================================
const net = { ws: null, id: null };
const lobbyPlayers = new Map();
let lobby = null;
const game = {
  active: false,
  role: null,           // 'chameleon' | 'survivor'
  chameleonId: null,
  alive: true,
  state: 'lobby',       // hiding | hunting | ended
  timeLeft: 0, timeAt: 0,
  config: {},
  camoEnergy: 0, camo: false, scanReadyIn: 0,
  aliveCount: 0,
};
const me = { x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0, onGround: true, crouch: false, stamina: 100, swingT: 0 };
const keys = new Set();
let lastSent = 0;
let lastBeep = -1;
let nextBeat = 0;
let bannerUntil = 0;

const STATS = {
  survivor: { walk: 4.6, sprint: 7.2, crouch: 2.2, height: 1.8, crouchHeight: 1.15, eye: 1.62, crouchEye: 1.0 },
  chameleon: { walk: 4.9, sprint: 7.6, crouch: 2.6, height: 1.9, crouchHeight: 0.7, eye: 1.72, crouchEye: 0.5 },
};
const GRAVITY = 22, JUMP_V = 7.6, STEP = 0.45;

// =====================================================================
//  Networking
// =====================================================================
function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}`);
  net.ws = ws;
  ws.onmessage = (e) => onMessage(JSON.parse(e.data));
  ws.onclose = () => {
    if (lobby || game.active) toast('Connection lost. Reconnecting…');
    resetToMenu();
    setTimeout(connect, 2000);
  };
}
const sendMsg = (m) => { if (net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify(m)); };

function onMessage(m) {
  switch (m.t) {
    case 'hello': net.id = m.id; break;
    case 'error':
      $(lobby ? 'lobbyError' : 'menuError').textContent = m.text;
      setTimeout(() => { $('menuError').textContent = ''; $('lobbyError').textContent = ''; }, 4000);
      break;
    case 'toast': toast(m.text); if (lobby && !game.active) chatLine(null, m.text); break;
    case 'lobby': onLobby(m); break;
    case 'left': resetToMenu(); break;
    case 'kicked': resetToMenu(); $('menuError').textContent = 'You were kicked from the lobby.'; break;
    case 'chat': chatLine(m, m.text); break;
    case 'start': onStart(m); break;
    case 'snap': onSnap(m); break;
    case 'eliminated': onEliminated(m); break;
    case 'scanned': showBanner('⚠ YOU WERE DETECTED BY A SCAN', 2500, '#ff4d5e'); sfx.beep(true); break;
    case 'scanResult':
      showBanner(m.found ? `SCAN: ${m.found} survivor${m.found > 1 ? 's' : ''} nearby` : 'SCAN: nothing within range', 2500, '#00c2ff');
      break;
    case 'end': onEnd(m); break;
    case 'backToLobby': backToLobby(); break;
  }
}

// =====================================================================
//  Menu + lobby UI
// =====================================================================
const nameInput = $('nameInput'), codeInput = $('codeInput');
nameInput.value = localStorage.getItem('mc_name') || '';
const urlCode = new URLSearchParams(location.search).get('code');
if (urlCode) codeInput.value = urlCode.toUpperCase().slice(0, 6);
codeInput.addEventListener('input', () => { codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
function myName() {
  const n = nameInput.value.trim();
  if (!n) { $('menuError').textContent = 'Enter a name first.'; nameInput.focus(); return null; }
  localStorage.setItem('mc_name', n);
  return n;
}
$('createBtn').onclick = () => { const n = myName(); if (n) { audio(); sendMsg({ t: 'create', name: n }); } };
$('joinBtn').onclick = () => {
  const n = myName(); if (!n) return;
  if (codeInput.value.length !== 6) { $('menuError').textContent = 'Lobby codes are 6 characters.'; codeInput.focus(); return; }
  audio(); sendMsg({ t: 'join', name: n, code: codeInput.value });
};
codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('joinBtn').click(); });
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') (codeInput.value.length === 6 ? $('joinBtn') : $('createBtn')).click(); });
$('leaveBtn').onclick = () => sendMsg({ t: 'leave' });
$('startBtn').onclick = () => sendMsg({ t: 'start' });
$('roundSelect').onchange = (e) => sendMsg({ t: 'settings', roundSeconds: Number(e.target.value) });
async function copy(text, label) {
  try { await navigator.clipboard.writeText(text); toast(`${label} copied`); } catch { toast(text); }
}
$('copyCodeBtn').onclick = () => lobby && copy(lobby.code, 'Code');
$('copyLinkBtn').onclick = () => lobby && copy(`${location.origin}${location.pathname}?code=${lobby.code}`, 'Invite link');
$('chatForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('chatInput').value.trim();
  if (v) sendMsg({ t: 'chat', text: v });
  $('chatInput').value = '';
};
function chatLine(from, text) {
  const d = document.createElement('div');
  if (from) d.innerHTML = `<b style="color:${from.color}">${escapeHtml(from.name)}:</b> ${escapeHtml(text)}`;
  else { d.className = 'sys'; d.textContent = text; }
  const log = $('chatLog');
  log.appendChild(d);
  log.scrollTop = log.scrollHeight;
}

async function loadLeaderboard() {
  try {
    const rows = await (await fetch('/api/leaderboard')).json();
    renderBoard($('boardBody'), rows);
  } catch { /* offline */ }
}
function renderBoard(tbody, rows) {
  tbody.innerHTML = rows.length
    ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.name)}</td><td>${r.wins}</td><td>${r.losses}</td></tr>`).join('')
    : '<tr><td colspan="4" class="muted">No games played yet</td></tr>';
}

function onLobby(m) {
  const first = !lobby;
  lobby = m;
  lobbyPlayers.clear();
  for (const p of m.players) lobbyPlayers.set(p.id, p);
  // remove avatars of players who left
  for (const id of [...avatars.keys()]) if (!lobbyPlayers.has(id)) { scene.remove(avatars.get(id).group); avatars.delete(id); }
  if (first) { $('chatLog').innerHTML = ''; chatLine(null, `Lobby ${m.code} created. Share the code with friends!`); history.replaceState(null, '', `?code=${m.code}`); }
  const isHost = m.hostId === net.id;
  $('lobbyCode').textContent = m.code;
  $('playerCount').textContent = `${m.players.length}/${m.maxPlayers}`;
  const list = $('playerList');
  list.innerHTML = '';
  for (const p of m.players) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="dot" style="background:${p.color}"></span><span class="pname">${escapeHtml(p.name)}</span>` +
      (p.id === m.hostId ? '<span class="host">HOST</span>' : '') + (p.id === net.id ? '<span class="you">(you)</span>' : '');
    if (isHost && p.id !== net.id) {
      const b = document.createElement('button');
      b.className = 'kick'; b.textContent = 'Kick';
      b.onclick = () => sendMsg({ t: 'kick', id: p.id });
      li.appendChild(b);
    }
    list.appendChild(li);
  }
  for (let i = m.players.length; i < m.maxPlayers; i++) {
    const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Open slot'; list.appendChild(li);
  }
  $('roundSelect').value = String(m.roundSeconds);
  $('roundSelect').disabled = !isHost;
  $('startBtn').disabled = !isHost || m.players.length < 2;
  $('startBtn').textContent = isHost ? 'Start game' : 'Waiting for host…';
  $('lobbyHint').textContent = isHost
    ? (m.players.length < 2 ? 'You need at least 2 players to start.' : 'Everyone ready? Start the game!')
    : `${lobbyPlayers.get(m.hostId)?.name || 'The host'} will start the game.`;
  if (m.state === 'lobby' && !game.active && screens.end.classList.contains('hidden')) showScreen('lobby');
}

function resetToMenu() {
  lobby = null;
  endGame();
  showScreen('menu');
  history.replaceState(null, '', location.pathname);
  loadLeaderboard();
}

// =====================================================================
//  Match lifecycle
// =====================================================================
function onStart(m) {
  clearAvatars();
  game.active = true;
  game.role = m.role;
  game.chameleonId = m.chameleonId;
  game.alive = true;
  game.state = 'hiding';
  game.config = m.config;
  game.timeLeft = m.hideSeconds * 1000; game.timeAt = performance.now();
  game.camo = false; game.camoEnergy = m.config.camoMax; game.scanReadyIn = 0;
  Object.assign(me, { x: m.spawn.x, y: m.spawn.y, z: m.spawn.z, yaw: m.spawn.yaw, pitch: 0, vy: 0, crouch: false, stamina: 100 });
  keys.clear();
  const isCham = m.role === 'chameleon';
  showScreen(null);
  $('roleBadge').textContent = isCham ? 'MECHA CHAMELEON' : 'SURVIVOR';
  $('roleBadge').className = `badge ${isCham ? 'cham' : 'surv'}`;
  $('abilities').classList.toggle('hidden', !isCham);
  $('staminaWrap').classList.toggle('hidden', isCham);
  $('blackout').classList.toggle('hidden', !isCham);
  viewKnife.visible = isCham;
  showBanner(isCham ? '' : 'HIDE! The Mecha Chameleon is coming…', 4000, '#00c2ff');
  feed(isCham ? 'You are the Mecha Chameleon. Hunt them all.' : `${lobbyPlayers.get(m.chameleonId)?.name} is the Mecha Chameleon!`, '#3dffa8');
  requestLock();
}

function onSnap(m) {
  if (!game.active) return;
  const prevState = game.state;
  game.state = m.state;
  game.timeLeft = m.timeLeft; game.timeAt = performance.now();
  game.aliveCount = m.alive;
  if (m.me.camoEnergy !== undefined) {
    if (game.camo && !m.me.camo) sfx.camoOff();
    game.camoEnergy = m.me.camoEnergy; game.camo = m.me.camo; game.scanReadyIn = m.me.scanReadyIn;
  }
  if (prevState === 'hiding' && m.state === 'hunting') {
    $('blackout').classList.add('hidden');
    sfx.hunt();
    showBanner(game.role === 'chameleon' ? 'THE HUNT BEGINS — FIND THEM' : 'THE CHAMELEON HAS BEEN RELEASED', 3500, game.role === 'chameleon' ? '#3dffa8' : '#ff4d5e');
  }
  const seen = new Set();
  for (const p of m.players) {
    seen.add(p.id);
    const av = getAvatar(p.id);
    const t = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch };
    if (!av.cur) av.cur = { ...t };
    if (av.target) {
      const d = Math.hypot(t.x - av.target.x, t.z - av.target.z);
      av.speed = av.speed * 0.6 + (d * 20) * 0.4;
    }
    av.target = t;
    av.crouch = p.crouch; av.alive = p.alive; av.camo = p.camo; av.revealed = p.revealed;
    if (p.swing && !av.swing && av.knife) av.swingT = performance.now();
    av.swing = p.swing;
  }
  for (const av of avatars.values()) av.inSnap = seen.has(av.id);
  for (const ev of m.events) {
    if (ev.type === 'eliminated') {
      feed(`☠ ${ev.name} was eliminated by ${ev.by}`, '#ff4d5e');
      if (ev.id !== net.id) sfx.hit();
    } else if (ev.type === 'swing' && ev.id !== net.id) {
      const av = avatars.get(ev.id);
      if (av) {
        const d = Math.hypot(av.cur.x - me.x, av.cur.z - me.z);
        if (d < 15) noise(0.15, { vol: 0.25 * (1 - d / 15), freq: 3000 });
      }
    } else if (ev.type === 'swing' && ev.id === net.id && ev.hit) {
      sfx.hit();
    } else if (ev.type === 'left') {
      feed(`${ev.name} ${ev.reason === 'kicked' ? 'was kicked' : 'left the game'}`);
    }
  }
}

function onEliminated(m) {
  game.alive = false;
  sfx.dead();
  $('hitFlash').classList.add('on');
  setTimeout(() => $('hitFlash').classList.remove('on'), 80);
  $('roleBadge').textContent = 'ELIMINATED — SPECTATING';
  $('roleBadge').className = 'badge dead';
  $('staminaWrap').classList.add('hidden');
  showBanner(`You were caught by ${m.by}. Fly around with WASD, Space and C.`, 5000, '#ff4d5e');
  me.y += 3;
}

function onEnd(m) {
  const chamWon = m.winner === 'chameleon';
  const iWon = chamWon === (game.role === 'chameleon');
  (iWon ? sfx.win : sfx.lose)();
  endGame();
  showScreen('end');
  const title = $('endTitle');
  title.textContent = chamWon ? 'MECHA CHAMELEON WINS' : 'SURVIVORS WIN';
  title.className = `big ${chamWon ? 'cham' : 'surv'}`;
  $('endReason').textContent = `${m.reason}. ${iWon ? 'You won!' : 'You lost.'}`;
  $('endCham').textContent = m.chameleon;
  $('endSurvivors').innerHTML = m.survivors.map((s) => `<li class="${s.alive ? '' : 'out'}">${s.alive ? '🛡' : '☠'} ${escapeHtml(s.name)}</li>`).join('');
  renderBoard($('endBoard'), m.leaderboard);
  let n = m.nextIn;
  $('endNext').textContent = `Back to the lobby in ${n}s…`;
  clearInterval(onEnd.iv);
  onEnd.iv = setInterval(() => {
    n--;
    $('endNext').textContent = n > 0 ? `Back to the lobby in ${n}s…` : '';
    if (n <= 0) clearInterval(onEnd.iv);
  }, 1000);
}

function endGame() {
  game.active = false;
  game.state = 'lobby';
  viewKnife.visible = false;
  clearAvatars();
  keys.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  $('clickToPlay').classList.add('hidden');
  $('blackout').classList.add('hidden');
}

function backToLobby() {
  clearInterval(onEnd.iv);
  endGame();
  if (lobby) { showScreen('lobby'); onLobby(lobby); }
  else showScreen('menu');
}

function showBanner(text, ms, color = '#fff') {
  const b = $('banner');
  b.textContent = text; b.style.color = color;
  bannerUntil = performance.now() + ms;
}

// =====================================================================
//  Input
// =====================================================================
function requestLock() {
  if (!game.active) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => $('clickToPlay').classList.remove('hidden'));
  } catch { $('clickToPlay').classList.remove('hidden'); }
}
$('clickToPlay').addEventListener('click', () => { audio(); requestLock(); });
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  $('clickToPlay').classList.toggle('hidden', locked || !game.active);
  if (!locked) keys.clear();
});
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  const sens = 0.0022;
  me.yaw -= e.movementX * sens;
  if (me.yaw > Math.PI) me.yaw -= Math.PI * 2; else if (me.yaw < -Math.PI) me.yaw += Math.PI * 2;
  me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch - e.movementY * sens));
});
document.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== canvas || !game.active) return;
  if (game.role !== 'chameleon' || !game.alive || game.state !== 'hunting') return;
  if (e.button === 0) knife();
  if (e.button === 2) toggleCamo();
});
document.addEventListener('contextmenu', (e) => { if (game.active) e.preventDefault(); });
document.addEventListener('keydown', (e) => {
  if (!game.active || document.pointerLockElement !== canvas) return;
  keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
  if (game.role === 'chameleon' && game.alive && game.state === 'hunting') {
    if (e.code === 'KeyQ' && !e.repeat) toggleCamo();
    if (e.code === 'KeyE' && !e.repeat) {
      if (game.scanReadyIn > 0) { showBanner(`Scan recharging (${Math.ceil(game.scanReadyIn / 1000)}s)`, 1200, '#8aa79b'); return; }
      sendMsg({ t: 'scan' }); sfx.scan();
      scanFx = { start: performance.now(), x: me.x, z: me.z };
    }
  }
});
document.addEventListener('keyup', (e) => keys.delete(e.code));

let lastKnife = 0;
function knife() {
  const now = performance.now();
  if (now - lastKnife < (game.config.knifeCooldownMs || 800)) return;
  lastKnife = now;
  me.swingT = now;
  sfx.swing();
  sendMsg({ t: 'knife' });
}
function toggleCamo() {
  const on = !game.camo;
  if (on && game.camoEnergy < 1) { showBanner('Camouflage recharging', 1200, '#8aa79b'); return; }
  game.camo = on; // optimistic, the server confirms in the next snapshot
  (on ? sfx.camoOn : sfx.camoOff)();
  sendMsg({ t: 'camo', on });
}

// =====================================================================
//  Simulation
// =====================================================================
function updatePlayer(dt) {
  const st = STATS[game.role] || STATS.survivor;
  const locked = document.pointerLockElement === canvas;
  const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);

  // ---- Spectator: free fly, no collision ----
  if (!game.alive) {
    const sp = keys.has('ShiftLeft') ? 22 : 11;
    const cp = Math.cos(me.pitch);
    const fx = -Math.sin(me.yaw) * cp, fy = Math.sin(me.pitch), fz = -Math.cos(me.yaw) * cp;
    const rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
    me.x += (fx * fwd + rx * strafe) * sp * dt;
    me.z += (fz * fwd + rz * strafe) * sp * dt;
    me.y += (fy * fwd + ((keys.has('Space') ? 1 : 0) - (keys.has('KeyC') ? 1 : 0))) * sp * dt;
    me.x = Math.max(-MAP_HALF, Math.min(MAP_HALF, me.x));
    me.z = Math.max(-MAP_HALF, Math.min(MAP_HALF, me.z));
    me.y = Math.max(0.3, Math.min(30, me.y));
    return;
  }
  // Chameleon is frozen while survivors hide.
  if (game.role === 'chameleon' && game.state === 'hiding') return;

  // ---- Stance ----
  const wantCrouch = locked && (keys.has('KeyC') || keys.has('ControlLeft'));
  if (wantCrouch) me.crouch = true;
  else if (me.crouch && !collide(me.x, me.y, me.z, st.height)) me.crouch = false;
  const height = me.crouch ? st.crouchHeight : st.height;

  // ---- Speed / stamina ----
  const moving = fwd !== 0 || strafe !== 0;
  let speed = me.crouch ? st.crouch : st.walk;
  const wantSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (game.role === 'survivor') {
    if (wantSprint && moving && !me.crouch && me.stamina > 0 && (me.sprinting || me.stamina > 15)) {
      me.sprinting = true; speed = st.sprint; me.stamina = Math.max(0, me.stamina - 22 * dt);
    } else {
      me.sprinting = false; me.stamina = Math.min(100, me.stamina + (moving ? 10 : 18) * dt);
    }
  } else if (wantSprint && moving && !me.crouch) speed = st.sprint;

  let mx = 0, mz = 0;
  if (moving) {
    const len = Math.hypot(fwd, strafe);
    const f = fwd / len, s = strafe / len;
    mx = (-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s) * speed * dt;
    mz = (-Math.cos(me.yaw) * f - Math.sin(me.yaw) * s) * speed * dt;
  }
  moveAxis('x', mx, height);
  moveAxis('z', mz, height);

  // ---- Gravity / jumping ----
  if (keys.has('Space') && me.onGround && !me.crouch) { me.vy = JUMP_V; me.onGround = false; }
  me.vy -= GRAVITY * dt;
  const ny = me.y + me.vy * dt;
  const hit = collide(me.x, ny, me.z, height);
  if (hit) {
    if (me.vy < 0) { me.y = hit.maxY; me.onGround = true; }
    else me.y = hit.minY - height - 0.001;
    me.vy = 0;
  } else if (ny <= 0) {
    me.y = 0; me.vy = 0; me.onGround = true;
  } else {
    me.y = ny; me.onGround = false;
  }
}

function moveAxis(axis, delta, height) {
  if (!delta) return;
  const pos = { x: me.x, z: me.z };
  pos[axis] += delta;
  let b = collide(pos.x, me.y, pos.z, height);
  if (!b) { me[axis] = pos[axis]; return; }
  // step up onto low ledges
  if (me.onGround && b.maxY - me.y <= STEP && !collide(pos.x, b.maxY + 0.001, pos.z, height)) {
    me[axis] = pos[axis]; me.y = b.maxY; return;
  }
  // slide flush against the obstacle
  const min = axis === 'x' ? b.minX : b.minZ, max = axis === 'x' ? b.maxX : b.maxZ;
  const flush = delta > 0 ? min - RADIUS - 0.001 : max + RADIUS + 0.001;
  pos[axis] = flush;
  if (!collide(pos.x, me.y, pos.z, height)) me[axis] = flush;
}

const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

function updateAvatars(dt, now) {
  const k = 1 - Math.exp(-14 * dt);
  const viewerIsCham = game.role === 'chameleon';
  const spectator = !game.alive;
  for (const av of avatars.values()) {
    if (!av.target) continue;
    const c = av.cur, t = av.target;
    c.x += (t.x - c.x) * k; c.y += (t.y - c.y) * k; c.z += (t.z - c.z) * k;
    c.yaw = lerpAngle(c.yaw, t.yaw, k);
    av.group.position.set(c.x, c.y, c.z);
    av.group.rotation.y = c.yaw;
    // Stance: survivors crouch, the Chameleon flattens into a crawl.
    const sy = av.crouch ? (av.isCham ? 0.38 : 0.64) : 1;
    av.group.scale.y += (sy - av.group.scale.y) * k;
    av.group.scale.z += ((av.crouch && av.isCham ? 1.5 : 1) - av.group.scale.z) * k;
    av.nameTag.scale.set(1.6 / av.group.scale.x, 0.4 / av.group.scale.y, 1);
    av.marker.scale.set(0.7, 0.7 / av.group.scale.y, 1);

    // Knife swing (3rd person)
    if (av.knife) {
      const st = (now - (av.swingT || 0)) / 250;
      av.knife.rotation.x = st < 1 ? -Math.sin(st * Math.PI) * 1.6 : 0;
    }

    // Visibility rules
    let visible = av.inSnap && av.alive;
    let opacity = 1;
    if (av.isCham && av.camo) {
      // Camouflage: nearly invisible when still, a shimmer when moving.
      const moving = av.speed > 0.6;
      opacity = spectator ? 0.35 : (moving ? 0.16 : 0.045) + Math.sin(now / 90) * 0.015;
    }
    av.group.visible = visible;
    for (const mat of av.mats) { mat.opacity = opacity; mat.depthWrite = opacity > 0.5; }
    // A camouflaged Chameleon casts no shadow (otherwise the shadow gives it away).
    const shadow = opacity > 0.5;
    if (av.castsShadow !== shadow) { av.castsShadow = shadow; av.group.traverse((o) => { if (o.isMesh) o.castShadow = shadow; }); }
    // Name tags: teammates only (survivors see survivors). Spectators see everyone.
    av.nameTag.visible = spectator || (!viewerIsCham && !av.isCham);
    av.marker.visible = viewerIsCham && av.revealed && av.alive;
    if (av.marker.visible) { const s = 0.7 + Math.sin(now / 120) * 0.12; av.marker.scale.set(s, s / av.group.scale.y, 1); }
  }
}

function updateHud(now) {
  const left = Math.max(0, game.timeLeft - (now - game.timeAt));
  const timer = $('timer');
  timer.textContent = fmtTime(left);
  timer.classList.toggle('urgent', game.state === 'hunting' && left < 30000);
  $('aliveCount').textContent = `Survivors left: ${game.aliveCount}`;

  const secs = Math.ceil(left / 1000);
  if (game.state === 'hiding') {
    $('blackoutTimer').textContent = `Survivors are hiding… ${secs}`;
    if (game.role === 'survivor' && now > bannerUntil - 100) showBanner(`HIDE! Chameleon released in ${secs}s`, 400, '#00c2ff');
    if (secs <= 5 && secs !== lastBeep) { lastBeep = secs; sfx.beep(secs === 1); }
  } else if (game.state === 'hunting' && secs <= 10 && secs !== lastBeep) {
    lastBeep = secs; sfx.beep(false);
  }
  if (now > bannerUntil) $('banner').textContent = '';

  if (game.role === 'chameleon') {
    $('camoBar').style.width = `${(game.camoEnergy / (game.config.camoMax || 12)) * 100}%`;
    $('camoBar').style.opacity = game.camo ? 1 : 0.6;
    const cd = game.config.scanCooldownMs || 15000;
    $('scanBar').style.width = `${(1 - game.scanReadyIn / cd) * 100}%`;
    game.scanReadyIn = Math.max(0, game.scanReadyIn - 16);
    $('camoTint').classList.toggle('on', game.camo && game.alive);
    for (const mat of viewKnife.userData.mats) mat.opacity = game.camo ? 0.3 : 1;
  } else {
    $('staminaBar').style.width = `${me.stamina}%`;
    $('camoTint').classList.remove('on');
  }

  let hint = '';
  if (game.alive && me.crouch) hint = game.role === 'chameleon' ? 'Crawling: you fit under loading docks' : 'Crouching';
  $('stanceHint').textContent = hint;

  // Heartbeat: survivors sense a nearby, uncamouflaged Chameleon.
  let hb = 0;
  if (game.role === 'survivor' && game.alive && game.state === 'hunting') {
    const ch = avatars.get(game.chameleonId);
    if (ch && ch.cur && ch.inSnap && !ch.camo) {
      const d = Math.hypot(ch.cur.x - me.x, ch.cur.z - me.z);
      hb = Math.max(0, 1 - d / 12);
    }
  }
  if (hb > 0) {
    const interval = 900 - hb * 500;
    if (now > nextBeat) { nextBeat = now + interval; sfx.beat(0.4 + hb * 0.6); }
    const phase = 1 - Math.min(1, (nextBeat - now) / interval);
    $('heartbeat').style.opacity = hb * (0.35 + 0.4 * Math.max(0, 1 - phase * 3));
  } else $('heartbeat').style.opacity = 0;
}

// =====================================================================
//  Main loop
// =====================================================================
let last = performance.now();
let menuAngle = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (game.active) {
    // fixed sub-steps keep collision stable on slow frames
    const steps = Math.ceil(dt / 0.0167);
    for (let i = 0; i < steps; i++) updatePlayer(dt / steps);
    updateAvatars(dt, now);
    updateHud(now);

    const st = STATS[game.role] || STATS.survivor;
    const eye = !game.alive ? 0 : me.crouch ? st.crouchEye : st.eye;
    const targetY = me.y + eye;
    camera.position.x = me.x; camera.position.z = me.z;
    camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 18);
    if (Math.abs(targetY - camera.position.y) > 2) camera.position.y = targetY;
    camera.rotation.set(me.pitch, me.yaw, 0);

    // Knife viewmodel animation
    if (viewKnife.visible) {
      const t = (now - me.swingT) / 260;
      const sw = t < 1 ? Math.sin(t * Math.PI) : 0;
      const bob = game.alive ? Math.sin(now / 160) * 0.01 * (keys.size ? 1 : 0.2) : 0;
      viewKnife.position.set(0.32 - sw * 0.25, -0.28 + bob + sw * 0.08, -0.55 - sw * 0.25);
      viewKnife.rotation.set(0.1 - sw * 1.3, -0.15 + sw * 0.6, sw * 0.4);
      viewKnife.visible = game.alive;
    }

    // Scan ring
    if (scanFx) {
      const p = (now - scanFx.start) / 900;
      if (p >= 1) { scanFx = null; scanRing.visible = false; }
      else {
        const r = (game.config.scanRadius || 22) * p;
        scanRing.visible = true;
        scanRing.position.set(scanFx.x, 0.05, scanFx.z);
        scanRing.scale.set(r, r, r);
        scanRing.material.opacity = 1 - p;
      }
    }

    // Send our state (20 Hz)
    if (game.alive && now - lastSent > 50 && !(game.role === 'chameleon' && game.state === 'hiding')) {
      lastSent = now;
      sendMsg({ t: 'state', x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(3), pitch: +me.pitch.toFixed(3), crouch: me.crouch });
    }
  } else {
    // Slow orbit of the map behind the menus.
    menuAngle += dt * 0.05;
    camera.position.set(Math.sin(menuAngle) * 42, 22, Math.cos(menuAngle) * 42);
    camera.lookAt(0, 0, 0);
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// Debug/testing hook (harmless in production).
window.__mc = { game, me, lobby: () => lobby, avatars, send: sendMsg, camera, scene, renderer };

connect();
loadLeaderboard();
showScreen('menu');
