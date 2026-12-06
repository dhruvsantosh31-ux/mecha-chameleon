import * as THREE from 'three';
import {
  getMap, POWERUP_TYPES, LAUNCH_UP, LAUNCH_FORWARD, TRAMPOLINE_BOUNCE,
  ABILITIES, PULSE, EMOTES, EMOTE_KEYS, EMOTE_MS,
} from '/shared/maps.js';
import { canvas, renderer, scene, camera, PAINTS, paintables, pickupMeshes, trampolines, animateWorld, setShutters, buildWorld } from './world.js';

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
  boing: () => { tone(160, 0.35, { type: 'sine', vol: 0.25, slide: 520 }); tone(320, 0.25, { type: 'triangle', vol: 0.08, slide: 900 }); },
  launch: () => { noise(0.4, { vol: 0.3, freq: 600, q: 0.5 }); tone(200, 0.5, { type: 'sawtooth', vol: 0.08, slide: 900 }); },
  pickup: () => [880, 1320, 1760].forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.1, delay: i * 0.06 })),
  dash: () => noise(0.22, { vol: 0.3, freq: 1400, q: 0.6 }),
  paint: () => { noise(0.35, { vol: 0.2, freq: 5000, q: 0.4 }); tone(600, 0.2, { type: 'sine', vol: 0.05, slide: 300 }); },
  shield: () => { tone(1200, 0.3, { type: 'square', vol: 0.08, slide: 300 }); noise(0.2, { vol: 0.25, freq: 2500 }); },
  leap: () => { noise(0.3, { vol: 0.3, freq: 900, q: 0.5 }); tone(140, 0.35, { type: 'sawtooth', vol: 0.1, slide: 420 }); },
  pulse: () => { tone(90, 0.8, { type: 'sine', vol: 0.3, slide: 40 }); tone(700, 0.5, { type: 'triangle', vol: 0.06, slide: 120 }); },
  smoke: () => noise(1.2, { vol: 0.25, freq: 500, q: 0.3 }),
  decoy: () => [660, 990].forEach((f, i) => tone(f, 0.12, { type: 'square', vol: 0.05, delay: i * 0.07 })),
  pop: () => { noise(0.15, { vol: 0.4, freq: 1800, q: 0.8 }); tone(900, 0.15, { type: 'triangle', vol: 0.1, slide: 200 }); },
  slowed: () => tone(400, 0.7, { type: 'sawtooth', vol: 0.08, slide: 120 }),
  emote: () => tone(1046, 0.1, { type: 'triangle', vol: 0.06 }),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.12, delay: i * 0.18 })),
};

// =====================================================================
//  Collision (player = vertical box, map = AABBs)
// =====================================================================
const RADIUS = 0.35;
let MAP = null;          // the map currently built and simulated
let solidsBounds = [];
function loadMap(id) {
  const map = getMap(id);
  if (MAP === map) return;
  MAP = map;
  buildWorld(map);
  solidsBounds = map.solids.map((b) => ({
    minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minY: b.y - b.h / 2, maxY: b.y + b.h / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2,
    kind: b.kind, src: b,
  }));
  pickupActive.clear();
  for (const p of map.pickups) pickupActive.add(p.id);
  pickupRequested.clear();
}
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

// Avatars are built inside a "rig" group (animated by emotes) with arms on shoulder pivots.
function armPivot(rig, x, y, mesh) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  pivot.add(mesh);
  rig.add(pivot);
  return pivot;
}

function buildSurvivor(color) {
  const g = new THREE.Group();
  const rig = new THREE.Group(); g.add(rig);
  const mats = [];
  const m = (o) => { const mat = new THREE.MeshStandardMaterial(o); mats.push(mat); return mat; };
  const bodyMat = m({ color, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.75, 4, 12), bodyMat);
  body.position.y = 0.72; rig.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), m({ color: 0xf1c9a5, roughness: 0.8 }));
  head.position.y = 1.47; rig.add(head);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.1), m({ color: 0x111111 }));
  visor.position.set(0, 1.5, -0.18); rig.add(visor);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.2), m({ color: 0x333a36 }));
  pack.position.set(0, 0.95, 0.3); rig.add(pack);
  const armGeo = new THREE.CapsuleGeometry(0.075, 0.42, 4, 8);
  const armL = new THREE.Mesh(armGeo, bodyMat); armL.position.y = -0.27;
  const armR = new THREE.Mesh(armGeo, bodyMat); armR.position.y = -0.27;
  const arms = [armPivot(rig, -0.36, 1.2, armL), armPivot(rig, 0.36, 1.2, armR)];
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  // Painting swaps these meshes' materials for the copied surface.
  const paintParts = [body, head, pack, armL, armR].map((mesh) => ({ mesh, orig: mesh.material }));
  return { group: g, rig, arms, mats, headY: 1.9, paintParts };
}

function buildChameleon() {
  const g = new THREE.Group();
  const rig = new THREE.Group(); g.add(rig);
  const mats = [];
  const m = (o) => { const mat = new THREE.MeshStandardMaterial(o); mats.push(mat); return mat; };
  const steel = m({ color: 0x4c5a55, metalness: 0.7, roughness: 0.35 });
  const dark = m({ color: 0x1d2422, metalness: 0.6, roughness: 0.5 });
  const glow = m({ color: 0x3dffa8, emissive: 0x3dffa8, emissiveIntensity: 1.5 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); rig.add(mesh); return mesh;
  };
  add(new THREE.BoxGeometry(0.62, 0.8, 0.5), steel, 0, 1.05, 0);              // torso
  add(new THREE.BoxGeometry(0.64, 0.06, 0.52), glow, 0, 1.2, 0);              // stripe
  add(new THREE.BoxGeometry(0.46, 0.36, 0.56), steel, 0, 1.68, -0.05);        // head
  add(new THREE.BoxGeometry(0.3, 0.1, 0.25), dark, 0, 1.56, -0.4);            // snout
  add(new THREE.SphereGeometry(0.11, 12, 10), glow, -0.25, 1.74, -0.12);      // turret eyes
  add(new THREE.SphereGeometry(0.11, 12, 10), glow, 0.25, 1.74, -0.12);
  add(new THREE.BoxGeometry(0.2, 0.65, 0.22), dark, -0.17, 0.33, 0);          // legs
  add(new THREE.BoxGeometry(0.2, 0.65, 0.22), dark, 0.17, 0.33, 0);
  const armGeo = new THREE.BoxGeometry(0.16, 0.6, 0.16);
  const armL = new THREE.Mesh(armGeo, dark); armL.position.y = -0.3;
  const armR = new THREE.Mesh(armGeo, dark); armR.position.y = -0.3;
  const arms = [armPivot(rig, -0.42, 1.32, armL), armPivot(rig, 0.42, 1.32, armR)];
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.45), m({ color: 0xdfe8e4, metalness: 0.9, roughness: 0.2 }));
  blade.position.z = -0.25; knife.add(blade);
  knife.position.set(0, -0.58, -0.05); arms[1].add(knife);
  // curled tail
  add(new THREE.TorusGeometry(0.22, 0.06, 8, 20, Math.PI * 1.6), steel, 0, 0.55, 0.42, 0, Math.PI / 2, 0);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, rig, arms, mats, headY: 2.1, knife };
}

// Floating emoji above a player's head while they emote.
const emojiTex = new Map();
function emojiTexture(icon) {
  if (!emojiTex.has(icon)) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(icon, 64, 70);
    emojiTex.set(icon, new THREE.CanvasTexture(c));
  }
  return emojiTex.get(icon);
}

function makeAvatar(id, info, isCham, extra = {}) {
  const built = isCham ? buildChameleon() : buildSurvivor(info.color);
  const av = { id, isCham, ...built, ...extra, cur: null, target: null, speed: 0, crouch: false, alive: true, camo: false, swing: false, revealed: false, emote: null };
  av.nameTag = makeNameTag(info.name, isCham ? '#3dffa8' : info.color);
  av.nameTag.position.y = av.headY + 0.2;
  av.group.add(av.nameTag);
  av.marker = makeRevealMarker();
  av.marker.position.y = av.headY + 0.6;
  av.marker.visible = false;
  av.group.add(av.marker);
  for (const mat of av.mats) mat.transparent = true;
  av.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16), new THREE.MeshBasicMaterial({ color: 0x40b0ff, transparent: true, opacity: 0.18, depthWrite: false }));
  av.bubble.position.y = 0.95; av.bubble.visible = false; av.group.add(av.bubble);
  av.boostRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.8 }));
  av.boostRing.rotation.x = Math.PI / 2; av.boostRing.position.y = 0.1; av.boostRing.visible = false; av.group.add(av.boostRing);
  av.emoji = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
  av.emoji.scale.set(0.6, 0.6, 1); av.emoji.visible = false; av.group.add(av.emoji);
  av.paint = null;
  scene.add(av.group);
  return av;
}

function getAvatar(id) {
  let av = avatars.get(id);
  if (av) return av;
  const info = lobbyPlayers.get(id) || { name: '?', color: '#fff' };
  av = makeAvatar(id, info, id === game.chameleonId);
  avatars.set(id, av);
  return av;
}

function startEmote(av, e, now = performance.now()) {
  if (!av || !EMOTES[e]) return;
  av.emote = { e, at: now };
  av.emoji.material.map = emojiTexture(EMOTES[e].icon);
  av.emoji.material.needsUpdate = true;
}

// Pose the rig: walking arm swing, knife swing and emotes.
function animateRig(av, now) {
  const rig = av.rig, [armL, armR] = av.arms;
  const walk = Math.min(1, av.speed / 4.5) * Math.sin(now / 95);
  rig.position.y = 0; rig.rotation.set(0, 0, 0); rig.scale.set(1, 1, 1);
  armL.rotation.set(walk * 0.7, 0, -0.12);
  armR.rotation.set(-walk * 0.7, 0, 0.12);
  const st = (now - (av.swingT || 0)) / 250;
  if (av.knife && st < 1) armR.rotation.x = -Math.sin(st * Math.PI) * 2.2;

  const em = av.emote;
  const el = em ? now - em.at : Infinity;
  if (el > EMOTE_MS) { av.emote = null; av.emoji.visible = false; return; }
  const t = el / 1000;
  av.emoji.visible = true;
  av.emoji.position.y = av.headY + 0.55 + t * 0.35;
  av.emoji.material.opacity = Math.min(1, t * 6, (EMOTE_MS / 1000 - t) * 3);
  switch (em.e) {
    case 'wave':
      armR.rotation.set(0, 0, 2.7 + Math.sin(t * 12) * 0.35);
      break;
    case 'dance':
      rig.rotation.y = Math.sin(t * 6) * 0.9;
      rig.position.y = Math.abs(Math.sin(t * 9)) * 0.2;
      armR.rotation.set(0, 0, 1.3 + Math.sin(t * 9) * 1.0);
      armL.rotation.set(0, 0, -1.3 - Math.cos(t * 9) * 1.0);
      break;
    case 'taunt':
      rig.rotation.z = Math.sin(t * 10) * 0.18;
      rig.position.y = Math.abs(Math.sin(t * 5)) * 0.1;
      armR.rotation.set(-1.5, 0, 0.3); armL.rotation.set(0, 0, -2.4 - Math.sin(t * 14) * 0.3);
      break;
    case 'flex':
      armR.rotation.set(-0.3, 0, 1.7); armL.rotation.set(-0.3, 0, -1.7);
      rig.scale.setScalar(1 + Math.max(0, Math.sin(t * 7)) * 0.07);
      break;
    case 'slash':
      rig.rotation.y = t < 1.1 ? t * 12 : 0;
      rig.position.y = t < 0.5 ? Math.sin(t / 0.5 * Math.PI) * 0.45 : 0;
      armR.rotation.set(-0.4, 0, 1.6 + Math.sin(t * 20) * 0.3);
      armL.rotation.set(0, 0, -0.8);
      break;
    case 'stomp':
      rig.position.y = Math.max(0, Math.sin(t * 7)) * 0.35;
      rig.rotation.x = Math.max(0, Math.sin(t * 7)) * -0.15;
      armR.rotation.set(0, 0, 2.5 + Math.sin(t * 20) * 0.2); armL.rotation.set(0, 0, -2.5 - Math.sin(t * 20) * 0.2);
      break;
  }
}
const paintMatCache = new Map();
function paintMaterial(key) {
  if (!paintMatCache.has(key)) paintMatCache.set(key, new THREE.MeshStandardMaterial({ ...PAINTS[key] }));
  return paintMatCache.get(key);
}
function applyPaint(av, key) {
  if (!av.paintParts || av.paint === key) return;
  av.paint = key;
  for (const part of av.paintParts) part.mesh.material = key && PAINTS[key] ? paintMaterial(key) : part.orig;
}
function disposeAvatar(av) {
  scene.remove(av.group);
  av.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}
function clearAvatars() {
  for (const av of avatars.values()) disposeAvatar(av);
  avatars.clear();
  if (selfAv) { disposeAvatar(selfAv); selfAv = null; }
  for (const sm of smokes) scene.remove(sm.group);
  smokes.length = 0;
}
let selfAv = null; // our own body: seen during emotes (3rd person) and in teammates' picture-in-picture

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

// ---- Slow Pulse ring ----
const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), new THREE.MeshBasicMaterial({ color: 0xb36bff, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
pulseRing.rotation.x = -Math.PI / 2;
pulseRing.visible = false;
scene.add(pulseRing);
let pulseFx = null;

// ---- Smoke clouds (smoke ability) and puffs (popped decoys) ----
const smokeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(0.5, 'rgba(235,235,235,0.55)'); grd.addColorStop(1, 'rgba(220,220,220,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const smokes = [];
function spawnSmoke(x, y, z, ms, { count = 26, radius = 3.4, size = 3.6, color = 0xc8ccc8 } = {}) {
  const group = new THREE.Group();
  const parts = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({ map: smokeTex, color, transparent: true, depthWrite: false, opacity: 0 });
    const sp = new THREE.Sprite(mat);
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius;
    const p = { sp, ox: Math.cos(a) * r, oz: Math.sin(a) * r, oy: 0.4 + Math.random() * 2.4, size: size * (0.6 + Math.random() * 0.6), drift: Math.random() * Math.PI * 2 };
    sp.position.set(0, 0.5, 0);
    group.add(sp); parts.push(p);
  }
  group.position.set(x, y, z);
  scene.add(group);
  smokes.push({ group, parts, start: performance.now(), ms });
}
function updateSmokes(now) {
  for (let i = smokes.length - 1; i >= 0; i--) {
    const sm = smokes[i];
    const el = now - sm.start;
    if (el > sm.ms) { scene.remove(sm.group); sm.group.traverse((o) => o.material && o.material.dispose()); smokes.splice(i, 1); continue; }
    const grow = Math.min(1, el / 700);
    const fade = Math.min(1, (sm.ms - el) / 1500);
    for (const p of sm.parts) {
      const w = el / 1000 * 0.3 + p.drift;
      p.sp.position.set(p.ox * grow + Math.sin(w) * 0.3, p.oy * grow + el / 1000 * 0.08, p.oz * grow + Math.cos(w) * 0.3);
      const sz = p.size * (0.4 + grow * 0.6);
      p.sp.scale.set(sz, sz, 1);
      p.sp.material.opacity = 0.85 * fade * Math.min(1, el / 250);
    }
  }
}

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
  fx: { speed: 0, jump: 0, shield: 0, slow: 0 }, fxAt: 0,
  cd: { decoy: 0, smoke: 0, leap: 0, pulse: 0 }, cdAt: 0,
  paint: null,
};
const spec = { on: false, id: null }; // picture-in-picture spectating
const me = { x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, onGround: true, crouch: false, stamina: 100, swingT: 0, dashAt: -1e9, padAt: 0, emote: null };
const DASH_COOLDOWN = 5000, DASH_SPEED = 15;
const pickupActive = new Set();
const pickupRequested = new Map(); // id -> time we asked the server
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
    case 'slowed': showBanner(`🐌 ${m.by}'s pulse slowed you down!`, 2200, '#b36bff'); sfx.slowed(); break;
    case 'shieldBreak': showBanner(`🛡 Your shield blocked ${m.by}'s knife! RUN!`, 2500, '#40b0ff'); sfx.shield(); break;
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
$('mapSelect').onchange = (e) => sendMsg({ t: 'settings', map: e.target.value });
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
  const sel = $('mapSelect');
  if (sel.options.length !== m.maps.length + 1) {
    sel.innerHTML = m.maps.map((mp) => `<option value="${mp.id}">${escapeHtml(mp.name)}</option>`).join('') + '<option value="random">🎲 Random map</option>';
  }
  sel.value = m.mapChoice;
  sel.disabled = !isHost;
  const chosen = m.maps.find((mp) => mp.id === m.mapChoice);
  $('mapBlurb').textContent = chosen ? chosen.blurb : 'A random map is picked when the round starts.';
  if (chosen && !game.active) loadMap(chosen.id); // preview the map behind the lobby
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
  loadMap(m.mapId);
  clearAvatars();
  game.active = true;
  game.role = m.role;
  game.chameleonId = m.chameleonId;
  game.alive = true;
  game.state = 'hiding';
  game.config = m.config;
  game.timeLeft = m.hideSeconds * 1000; game.timeAt = performance.now();
  game.camo = false; game.camoEnergy = m.config.camoMax; game.scanReadyIn = 0;
  Object.assign(me, { x: m.spawn.x, y: m.spawn.y, z: m.spawn.z, yaw: m.spawn.yaw, pitch: 0, vx: 0, vz: 0, vy: 0, crouch: false, stamina: 100, dashAt: -1e9 });
  game.fx = { speed: 0, jump: 0, shield: 0, slow: 0 }; game.paint = null;
  game.cd = { decoy: 0, smoke: 0, leap: 0, pulse: 0 }; game.cdAt = performance.now();
  for (const k in cdUntil) delete cdUntil[k];
  me.emote = null;
  spec.on = false; spec.id = null;
  selfAv = makeAvatar(net.id, lobbyPlayers.get(net.id) || { name: 'You', color: '#fff' }, m.role === 'chameleon');
  selfAv.group.visible = false;
  buildAbilityHud(m.role);
  for (const g of pickupMeshes) g.visible = true;
  setShutters(false); // the Chameleon is locked in the warehouse while survivors hide
  $('paintChip').classList.toggle('hidden', m.role !== 'survivor');
  keys.clear();
  const isCham = m.role === 'chameleon';
  showScreen(null);
  $('roleBadge').textContent = isCham ? 'MECHA CHAMELEON' : 'SURVIVOR';
  $('roleBadge').className = `badge ${isCham ? 'cham' : 'surv'}`;
  $('abilities').classList.remove('hidden');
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
  if (m.me.fx) { game.fx = m.me.fx; game.fxAt = performance.now(); }
  if (m.me.cd) { game.cd = m.me.cd; game.cdAt = performance.now(); }
  pickupActive.clear();
  for (const id of m.pk) pickupActive.add(id);
  pickupMeshes.forEach((g, i) => { g.visible = pickupActive.has(i); });
  if (m.me.camoEnergy !== undefined) {
    if (game.camo && !m.me.camo) sfx.camoOff();
    game.camoEnergy = m.me.camoEnergy; game.camo = m.me.camo; game.scanReadyIn = m.me.scanReadyIn;
  }
  if (prevState === 'hiding' && m.state === 'hunting') {
    $('blackout').classList.add('hidden');
    setShutters(true);
    sfx.hunt();
    showBanner(game.role === 'chameleon' ? 'THE HUNT BEGINS: the garage doors are open, GO!' : 'THE CHAMELEON HAS BEEN RELEASED', 3500, game.role === 'chameleon' ? '#3dffa8' : '#ff4d5e');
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
    av.shield = p.shield; av.boost = p.boost;
    applyPaint(av, p.paint || null);
    if (p.swing && !av.swing && av.knife) av.swingT = performance.now();
    av.swing = p.swing;
  }
  // Decoys: running copies of a survivor (same colours and paint).
  for (const d of m.decoys || []) {
    const key = `d${d.id}`;
    seen.add(key);
    let av = avatars.get(key);
    if (!av) {
      const owner = lobbyPlayers.get(d.o) || { name: '?', color: '#fff' };
      av = makeAvatar(key, { name: `${owner.name} (decoy)`, color: owner.color }, false, { isDecoy: true, owner: d.o });
      avatars.set(key, av);
    }
    const t = { x: d.x, y: d.y, z: d.z, yaw: d.yaw, pitch: 0 };
    if (!av.cur) av.cur = { ...t };
    av.speed = 5; av.target = t; av.alive = true;
    applyPaint(av, d.paint || null);
  }
  for (const [key, av] of avatars) {
    av.inSnap = seen.has(key);
    if (av.isDecoy && !av.inSnap) { disposeAvatar(av); avatars.delete(key); }
  }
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
    } else if (ev.type === 'pickup') {
      const info = POWERUP_TYPES[ev.kind];
      if (ev.id === net.id) { sfx.pickup(); showBanner(`${info.label}!`, 1800, `#${info.color.toString(16).padStart(6, '0')}`); }
    } else if (ev.type === 'shieldBreak' && ev.id !== net.id) {
      feed(`🛡 ${ev.name}'s shield blocked a knife!`, '#40b0ff');
    } else if (ev.type === 'emote') {
      if (ev.id === net.id) {
        if (!me.emote || performance.now() - me.emote.at > 400) startOwnEmote(ev.e, false);
        if (ev.kill) showBanner(`${EMOTES[ev.e].icon} ${EMOTES[ev.e].label}!`, 1600, '#3dffa8');
      } else startEmote(avatars.get(ev.id), ev.e);
    } else if (ev.type === 'decoy') {
      if (ev.id !== net.id) { const av = avatars.get(ev.id); if (av && near(av, 20)) sfx.decoy(); }
    } else if (ev.type === 'decoyPop') {
      spawnSmoke(ev.x, ev.y, ev.z, 1200, { count: 10, radius: 0.6, size: 1.4, color: lobbyPlayers.get(ev.owner) ? new THREE.Color(lobbyPlayers.get(ev.owner).color).getHex() : 0xffffff });
      sfx.pop();
      if (game.role === 'chameleon') showBanner('👥 It was a DECOY!', 1800, '#ffcf40');
      else if (ev.owner === net.id) feed('👥 Your decoy fooled the Chameleon!', '#ffcf40');
    } else if (ev.type === 'smoke') {
      spawnSmoke(ev.x, ev.y, ev.z, ev.ms);
      if (Math.hypot(ev.x - me.x, ev.z - me.z) < 25) sfx.smoke();
    } else if (ev.type === 'pulse') {
      pulseFx = { start: performance.now(), x: ev.x, y: ev.y, z: ev.z };
      if (Math.hypot(ev.x - me.x, ev.z - me.z) < 30) sfx.pulse();
      if (ev.id === net.id) showBanner(ev.hits ? `🌀 Slowed ${ev.hits} survivor${ev.hits > 1 ? 's' : ''}!` : '🌀 Nobody in range', 1500, '#b36bff');
    } else if (ev.type === 'leap') {
      if (ev.id !== net.id && Math.hypot(ev.x - me.x, ev.z - me.z) < 18) sfx.leap();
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
  $('paintChip').classList.add('hidden');
  showBanner(`You were caught by ${m.by}. Fly around with WASD, Space and C. [ ] to switch cameras.`, 5000, '#ff4d5e');
  me.emote = null;
  spec.on = true; spec.id = m.byId ?? game.chameleonId;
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
  setShutters(true);
  game.state = 'lobby';
  viewKnife.visible = false;
  clearAvatars();
  spec.on = false; me.emote = null;
  $('pip').classList.add('hidden');
  pulseRing.visible = false; pulseFx = null;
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
  if (game.role === 'survivor' && game.alive && e.button === 2) { paintSelf(); return; }
  if (game.role !== 'chameleon' || !game.alive || game.state !== 'hunting') return;
  if (e.button === 0) knife();
  if (e.button === 2) toggleCamo();
});
document.addEventListener('contextmenu', (e) => { if (game.active) e.preventDefault(); });
document.addEventListener('keydown', (e) => {
  if (!game.active || document.pointerLockElement !== canvas) return;
  keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
  const canAct = game.alive && !(game.role === 'chameleon' && game.state === 'hiding');
  if (e.code === 'KeyF' && !e.repeat && canAct) dash();
  if (e.code === 'KeyG' && !e.repeat && canAct && game.role === 'survivor') paintSelf();
  if (!e.repeat && canAct) {
    for (const [k, ab] of Object.entries(ABILITIES)) if (e.code === ab.key && ab.role === game.role) useAbility(k);
    const ei = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
    if (ei >= 0) emote(EMOTE_KEYS[ei]);
  }
  // Picture-in-picture spectating: P toggles, [ and ] switch player.
  if (e.code === 'KeyP' && !e.repeat) toggleSpec();
  if (e.code === 'BracketRight' && !e.repeat) cycleSpec(1);
  if (e.code === 'BracketLeft' && !e.repeat) cycleSpec(-1);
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

function dash() {
  const now = performance.now();
  if (now - me.dashAt < DASH_COOLDOWN) { showBanner(`Dash recharging (${Math.ceil((DASH_COOLDOWN - (now - me.dashAt)) / 1000)}s)`, 900, '#8aa79b'); return; }
  me.dashAt = now;
  const fwd = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  let f = fwd, s = strafe;
  if (!f && !s) f = 1;
  const len = Math.hypot(f, s); f /= len; s /= len;
  me.vx += (-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s) * DASH_SPEED;
  me.vz += (-Math.cos(me.yaw) * f - Math.sin(me.yaw) * s) * DASH_SPEED;
  if (me.onGround) me.vy = Math.max(me.vy, 3);
  sfx.dash();
}

const near = (av, d) => av && av.cur && Math.hypot(av.cur.x - me.x, av.cur.z - me.z) < d;
const cdUntil = {}; // local floor so a snapshot sent just before the server saw our key press can't reset the bar
function cdLeft(k, now = performance.now()) { return Math.max(0, (game.cd[k] || 0) - (now - game.cdAt), (cdUntil[k] || 0) - now); }

function useAbility(k) {
  const ab = ABILITIES[k];
  if (game.role === 'chameleon' && game.state !== 'hunting') return;
  const left = cdLeft(k);
  if (left > 0) { showBanner(`${ab.label} recharging (${Math.ceil(left / 1000)}s)`, 900, '#8aa79b'); return; }
  cdUntil[k] = performance.now() + ab.cooldownMs;
  sendMsg({ t: 'state', x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(3), pitch: +me.pitch.toFixed(3), crouch: me.crouch });
  sendMsg({ t: 'ability', a: k });
  me.emote = null;
  if (k === 'leap') {
    const f = 17;
    me.vx += -Math.sin(me.yaw) * f; me.vz += -Math.cos(me.yaw) * f;
    me.vy = Math.max(me.vy, 7); me.onGround = false; me.crouch = false;
    sfx.leap();
  } else if (k === 'decoy') { sfx.decoy(); showBanner('👥 Decoy sent running!', 1300, '#ffcf40'); }
}

function startOwnEmote(e, send = true) {
  if (!EMOTES[e]) return;
  me.emote = { e, at: performance.now(), yaw: me.yaw };
  if (selfAv) startEmote(selfAv, e, me.emote.at);
  sfx.emote();
  if (send) sendMsg({ t: 'emote', e });
}
let lastEmoteKey = 0;
function emote(e) {
  const now = performance.now();
  if (now - lastEmoteKey < EMOTE_MS * 0.85) return;
  lastEmoteKey = now;
  startOwnEmote(e);
}

// ---- Spectate picture-in-picture ----
// Alive players can only watch their own team (survivors watch survivors; the Chameleon has no team).
// Eliminated players can watch anyone.
function specCandidates() {
  const out = [];
  for (const av of avatars.values()) {
    if (av.isDecoy || !av.inSnap || !av.alive || av.id === net.id) continue;
    if (game.alive && (game.role === 'chameleon' || av.isCham)) continue;
    out.push(av.id);
  }
  return out.sort((a, b) => (a === game.chameleonId) - (b === game.chameleonId) || a - b);
}
function toggleSpec() {
  spec.on = !spec.on;
  if (spec.on && !specCandidates().includes(spec.id)) spec.id = specCandidates()[0] ?? null;
  renderSpecBar(true);
}
function cycleSpec(dir) {
  const c = specCandidates();
  if (!c.length) { spec.id = null; renderSpecBar(true); return; }
  spec.on = true;
  const i = c.indexOf(spec.id);
  spec.id = c[(i + dir + c.length) % c.length] ?? c[0];
  renderSpecBar(true);
}
let specBarAt = 0;
function renderSpecBar(force) {
  const now = performance.now();
  if (!force && now - specBarAt < 250) return;
  specBarAt = now;
  const c = specCandidates();
  if (spec.on && !c.includes(spec.id)) spec.id = c[0] ?? null;
  $('pip').classList.toggle('hidden', !game.active);
  $('pip').classList.toggle('open', spec.on);
  const chips = c.map((id) => {
    const info = lobbyPlayers.get(id) || { name: '?', color: '#fff' };
    const cham = id === game.chameleonId;
    return `<button class="spec-chip ${spec.on && spec.id === id ? 'sel' : ''}" data-id="${id}" style="--c:${cham ? '#3dffa8' : info.color}">${cham ? '🦎 ' : ''}${escapeHtml(info.name)}</button>`;
  }).join('');
  const empty = game.alive && game.role === 'chameleon' ? 'You hunt alone: no teammates to watch' : 'Nobody to watch right now';
  const html = `<span class="spec-title">👁 SPECTATE <kbd>P</kbd> <kbd>[</kbd><kbd>]</kbd></span>${chips || `<span class="muted small">${empty}</span>`}`;
  if ($('specList').dataset.html !== html) { $('specList').innerHTML = html; $('specList').dataset.html = html; }
  const target = spec.on && lobbyPlayers.get(spec.id);
  $('pipLabel').textContent = target ? `📺 ${target.name}` : '';
  $('pipView').classList.toggle('hidden', !(spec.on && spec.id != null));
}
$('specList').addEventListener('click', (e) => {
  const b = e.target.closest('.spec-chip');
  if (!b) return;
  const id = Number(b.dataset.id);
  if (spec.on && spec.id === id) spec.on = false; else { spec.on = true; spec.id = id; }
  renderSpecBar(true);
});
$('specPrev').onclick = () => cycleSpec(-1);
$('specNext').onclick = () => cycleSpec(1);
$('specClose').onclick = () => { spec.on = false; renderSpecBar(true); };

// ---- Ability HUD ----
function buildAbilityHud(role) {
  const rows = [];
  if (role === 'chameleon') {
    rows.push('<div class="ability"><div class="label">🫥 CAMO <kbd>Q</kbd></div><div class="bar"><div id="camoBar"></div></div></div>');
    rows.push('<div class="ability"><div class="label">📡 SCAN <kbd>E</kbd></div><div class="bar"><div id="scanBar"></div></div></div>');
  }
  for (const [k, ab] of Object.entries(ABILITIES)) {
    if (ab.role !== role) continue;
    rows.push(`<div class="ability" title="${ab.hint}"><div class="label">${ab.icon} ${ab.label.toUpperCase()} <kbd>${ab.keyLabel}</kbd></div><div class="bar"><div id="ab_${k}" class="ab-${k}"></div></div></div>`);
  }
  rows.push(`<div class="emote-row">${EMOTE_KEYS.map((e, i) => `<span><kbd>${i + 1}</kbd>${EMOTES[e].icon}</span>`).join('')}</div>`);
  $('abilities').innerHTML = rows.join('');
}

// Paint: copy the texture of whatever you're aiming at onto your own body.
const raycaster = new THREE.Raycaster();
let lastPaint = 0;
function paintSelf() {
  const now = performance.now();
  if (now - lastPaint < 1500) return;
  lastPaint = now;
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  raycaster.far = 6;
  const hit = raycaster.intersectObjects(paintables, false)[0];
  let key = null;
  if (hit) {
    const mat = Array.isArray(hit.object.material) ? hit.object.material[hit.face.materialIndex] : hit.object.material;
    key = mat && mat.userData.paintKey;
  }
  if (!key && !game.paint) { showBanner('Aim at a nearby surface to copy its look', 1500, '#8aa79b'); return; }
  game.paint = key || null;
  sendMsg({ t: 'paint', key: game.paint });
  sfx.paint();
  const label = game.paint ? game.paint.replace(/[0-9a-f]{6}$|[0-9]$/, '').replace(/^car$/, 'car paint') : null;
  showBanner(game.paint ? `🎨 Painted yourself: ${label}` : '🎨 Paint washed off', 1600, '#c48bff');
  $('paintChip').textContent = game.paint ? `🎨 ${label}  (G to repaint, G at the sky to wash off)` : '🎨 G / right-click: copy the surface you aim at';
}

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
    me.x = Math.max(-MAP.half, Math.min(MAP.half, me.x));
    me.z = Math.max(-MAP.half, Math.min(MAP.half, me.z));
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
  const fxNow = performance.now() - game.fxAt;
  const speedBoost = game.fx.speed > 0 && game.fx.speed - fxNow > 0, jumpBoost = game.fx.jump > 0 && game.fx.jump - fxNow > 0;
  let speed = me.crouch ? st.crouch : st.walk;
  const wantSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  if (game.role === 'survivor') {
    if (wantSprint && moving && !me.crouch && me.stamina > 0 && (me.sprinting || me.stamina > 15)) {
      me.sprinting = true; speed = st.sprint; me.stamina = Math.max(0, me.stamina - 22 * dt);
    } else {
      me.sprinting = false; me.stamina = Math.min(100, me.stamina + (moving ? 10 : 18) * dt);
    }
  } else if (wantSprint && moving && !me.crouch) speed = st.sprint;
  if (speedBoost) { speed *= 1.6; if (game.role === 'survivor') me.stamina = Math.min(100, me.stamina + 22 * dt); }
  if (game.fx.slow > 0 && game.fx.slow - fxNow > 0) speed *= PULSE.slowFactor;
  if (me.emote && (moving || keys.has('Space'))) { me.emote = null; if (selfAv) selfAv.emote = null; } // moving cancels your emote

  let mx = 0, mz = 0;
  if (moving) {
    const len = Math.hypot(fwd, strafe);
    const f = fwd / len, s = strafe / len;
    mx = (-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s) * speed * dt;
    mz = (-Math.cos(me.yaw) * f - Math.sin(me.yaw) * s) * speed * dt;
  }
  // external momentum (dash, launch pads) decays fast on the ground, slowly in the air
  const decay = Math.exp(-(me.onGround ? 7 : 0.6) * dt);
  me.vx *= decay; me.vz *= decay;
  if (Math.abs(me.vx) < 0.05) me.vx = 0;
  if (Math.abs(me.vz) < 0.05) me.vz = 0;
  if (!moveAxis('x', mx + me.vx * dt, height)) me.vx = 0;
  if (!moveAxis('z', mz + me.vz * dt, height)) me.vz = 0;

  // ---- Launch pads ----
  const tnow = performance.now();
  if (me.onGround && tnow - me.padAt > 600) {
    for (const p of MAP.pads) {
      if (Math.abs(me.y - (p.y || 0)) < 0.3 && Math.hypot(me.x - p.x, me.z - p.z) < 1.15) {
        me.padAt = tnow;
        me.vy = LAUNCH_UP * (jumpBoost ? 1.2 : 1);
        me.vx = p.dx * LAUNCH_FORWARD; me.vz = p.dz * LAUNCH_FORWARD;
        me.onGround = false;
        sfx.launch();
        break;
      }
    }
  }

  // ---- Power-up pickups (the server confirms) ----
  for (const p of MAP.pickups) {
    if (!pickupActive.has(p.id)) continue;
    if (p.type === 'shield' && game.role !== 'survivor') continue;
    if (Math.hypot(me.x - p.x, me.y - p.y, me.z - p.z) < 1.3 && tnow - (pickupRequested.get(p.id) || 0) > 1000) {
      pickupRequested.set(p.id, tnow);
      sendMsg({ t: 'state', x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(3), pitch: +me.pitch.toFixed(3), crouch: me.crouch });
      sendMsg({ t: 'pickup', id: p.id });
    }
  }

  // ---- Gravity / jumping ----
  if (keys.has('Space') && me.onGround && !me.crouch) { me.vy = jumpBoost ? JUMP_V * 1.5 : JUMP_V; me.onGround = false; }
  me.vy -= GRAVITY * dt;
  const ny = me.y + me.vy * dt;
  const hit = collide(me.x, ny, me.z, height);
  if (hit) {
    if (me.vy < 0 && hit.kind === 'trampoline') {
      // Bounce! Hold space for extra height; a jump boost adds even more.
      me.y = hit.maxY;
      me.vy = TRAMPOLINE_BOUNCE * (jumpBoost ? 1.3 : 1) * (keys.has('Space') ? 1.1 : 1);
      me.onGround = false;
      sfx.boing();
      const t = trampolines.find((tr) => tr.b === hit.src);
      if (t) t.squash = performance.now();
    } else {
      if (me.vy < 0) { me.y = hit.maxY; me.onGround = true; }
      else me.y = hit.minY - height - 0.001;
      me.vy = 0;
    }
  } else if (ny <= 0) {
    me.y = 0; me.vy = 0; me.onGround = true;
  } else {
    me.y = ny; me.onGround = false;
  }
}

function moveAxis(axis, delta, height) {
  if (!delta) return true;
  const pos = { x: me.x, z: me.z };
  pos[axis] += delta;
  const b = collide(pos.x, me.y, pos.z, height);
  if (!b) { me[axis] = pos[axis]; return true; }
  // step up onto low ledges (not trampolines: you bounce on those)
  if (me.onGround && b.kind !== 'trampoline' && b.maxY - me.y <= STEP && !collide(pos.x, b.maxY + 0.001, pos.z, height)) {
    me[axis] = pos[axis]; me.y = b.maxY; return true;
  }
  // slide flush against the obstacle
  const min = axis === 'x' ? b.minX : b.minZ, max = axis === 'x' ? b.maxX : b.maxZ;
  const flush = delta > 0 ? min - RADIUS - 0.001 : max + RADIUS + 0.001;
  pos[axis] = flush;
  if (!collide(pos.x, me.y, pos.z, height)) me[axis] = flush;
  return false;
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
    c.pitch = (c.pitch || 0) + ((t.pitch || 0) - (c.pitch || 0)) * k;
    av.group.position.set(c.x, c.y, c.z);
    av.group.rotation.y = c.yaw;
    // Stance: survivors crouch, the Chameleon flattens into a crawl.
    const sy = av.crouch ? (av.isCham ? 0.38 : 0.64) : 1;
    av.group.scale.y += (sy - av.group.scale.y) * k;
    av.group.scale.z += ((av.crouch && av.isCham ? 1.5 : 1) - av.group.scale.z) * k;
    av.nameTag.scale.set(1.6 / av.group.scale.x, 0.4 / av.group.scale.y, 1);
    av.marker.scale.set(0.7, 0.7 / av.group.scale.y, 1);

    animateRig(av, now);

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
    av.bubble.visible = !!av.shield;
    if (av.bubble.visible) av.bubble.material.opacity = 0.14 + Math.sin(now / 200) * 0.05;
    av.boostRing.visible = !!av.boost && opacity > 0.5;
    if (av.boostRing.visible) { const s = 1 + ((now / 400) % 1) * 0.8; av.boostRing.scale.set(s, s, s); av.boostRing.material.opacity = 1 - ((now / 400) % 1); }
    av.marker.visible = viewerIsCham && av.revealed && av.alive;
    if (av.marker.visible) { const s = 0.7 + Math.sin(now / 120) * 0.12; av.marker.scale.set(s, s / av.group.scale.y, 1); }
  }
  // Our own body (only drawn in 3rd person or in someone's picture-in-picture view).
  if (selfAv) {
    const a = selfAv;
    a.speed = Math.hypot(me.x - (a.px ?? me.x), me.z - (a.pz ?? me.z)) / Math.max(dt, 1e-3);
    a.px = me.x; a.pz = me.z;
    a.group.position.set(me.x, me.y, me.z);
    a.group.rotation.y = me.emote ? me.emote.yaw : me.yaw;
    const sy = me.crouch ? (a.isCham ? 0.38 : 0.64) : 1;
    a.group.scale.y += (sy - a.group.scale.y) * k;
    a.group.scale.z += ((me.crouch && a.isCham ? 1.5 : 1) - a.group.scale.z) * k;
    a.swingT = me.swingT;
    applyPaint(a, game.paint);
    animateRig(a, now);
    const op = a.isCham && game.camo ? 0.35 : 1;
    for (const mat of a.mats) { mat.opacity = op; mat.depthWrite = op > 0.5; }
    a.nameTag.visible = false;
    a.bubble.visible = game.fx.shield > 0 && game.fx.shield - (performance.now() - game.fxAt) > 0;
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

  for (const k of Object.keys(ABILITIES)) {
    const el = $(`ab_${k}`);
    if (!el) continue;
    const cd = (game.config.abilities && game.config.abilities[k]) || ABILITIES[k].cooldownMs;
    const left = cdLeft(k, now);
    el.style.width = `${(1 - left / cd) * 100}%`;
    el.classList.toggle('ready', left <= 0);
  }
  $('abilities').classList.toggle('hidden', !game.alive);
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

  // Active power-ups and dash cooldown
  const since = Math.max(0, performance.now() - game.fxAt);
  const parts = [];
  for (const [k, info] of Object.entries(POWERUP_TYPES)) {
    const ms = (game.fx[k] || 0) - since;
    if (game.fx[k] > 0 && ms > 0 && game.alive) parts.push(`<span class="fx fx-${k}">${{ speed: '⚡', jump: '⬆', shield: '🛡' }[k]} ${info.label} ${Math.ceil(ms / 1000)}s</span>`);
  }
  const slowMs = (game.fx.slow || 0) - since;
  if (game.fx.slow > 0 && slowMs > 0 && game.alive) parts.push(`<span class="fx fx-slow">🐌 Slowed ${Math.ceil(slowMs / 1000)}s</span>`);
  const fxHtml = parts.join('');
  if ($('effects').dataset.html !== fxHtml) { $('effects').innerHTML = fxHtml; $('effects').dataset.html = fxHtml; }
  const dashP = Math.min(1, (now - me.dashAt) / DASH_COOLDOWN);
  $('dashBar').style.width = `${dashP * 100}%`;
  $('dashWrap').classList.toggle('hidden', !game.alive);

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
    animateWorld(now);

    updateSmokes(now);
    renderSpecBar(false);
    const st = STATS[game.role] || STATS.survivor;
    const eye = !game.alive ? 0 : me.crouch ? st.crouchEye : st.eye;
    const targetY = me.y + eye;
    const thirdPerson = game.alive && me.emote && now - me.emote.at < EMOTE_MS;
    if (!thirdPerson && me.emote) { me.emote = null; }
    if (thirdPerson) {
      // Emote camera: swing around in front of yourself so you can see the emote.
      const head = new THREE.Vector3(me.x, me.y + 1.3, me.z);
      const a = me.emote.yaw + 0.5 + (now - me.emote.at) / 1000 * 0.45;
      const dir = new THREE.Vector3(-Math.sin(a), 0.32, -Math.cos(a)).normalize();
      raycaster.set(head, dir); raycaster.far = 3.6;
      const hit = raycaster.intersectObjects(paintables, false)[0];
      const dist = hit ? Math.max(0.6, hit.distance - 0.3) : 3.6;
      camera.position.copy(head).addScaledVector(dir, dist);
      camera.lookAt(head);
    } else {
      camera.position.x = me.x; camera.position.z = me.z;
      camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 18);
      if (Math.abs(targetY - camera.position.y) > 2) camera.position.y = targetY;
      camera.rotation.set(me.pitch, me.yaw, 0);
    }
    if (selfAv) selfAv.group.visible = !!thirdPerson;

    // Knife viewmodel animation
    if (viewKnife.visible) {
      const t = (now - me.swingT) / 260;
      const sw = t < 1 ? Math.sin(t * Math.PI) : 0;
      const bob = game.alive ? Math.sin(now / 160) * 0.01 * (keys.size ? 1 : 0.2) : 0;
      viewKnife.position.set(0.32 - sw * 0.25, -0.28 + bob + sw * 0.08, -0.55 - sw * 0.25);
      viewKnife.rotation.set(0.1 - sw * 1.3, -0.15 + sw * 0.6, sw * 0.4);
      viewKnife.visible = game.alive && !thirdPerson;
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
    if (pulseFx) {
      const p = (now - pulseFx.start) / 650;
      if (p >= 1) { pulseFx = null; pulseRing.visible = false; }
      else {
        const r = PULSE.radius * p;
        pulseRing.visible = true;
        pulseRing.position.set(pulseFx.x, pulseFx.y + 0.08, pulseFx.z);
        pulseRing.scale.set(r, r, r);
        pulseRing.material.opacity = 1 - p;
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
    if (MAP && MAP.theme.sky === 'indoor') {
      // indoors: a slow pan from the middle of the house
      const v = MAP.menuView || { ...MAP.survivorSpawns[0], y: 2.4 };
      camera.position.set(v.x, v.y, v.z);
      camera.rotation.set(-0.12, menuAngle * 2, 0);
    } else {
      const r = (MAP ? MAP.half : 45) * 0.95;
      camera.position.set(Math.sin(menuAngle) * r, r * 0.5, Math.cos(menuAngle) * r);
      camera.lookAt(0, 0, 0);
    }
    animateWorld(now);
  }
  renderer.render(scene, camera);
  if (game.active) renderPip();
}

// Picture-in-picture: render the watched player's eyes into the top-right box.
const pipCam = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 500);
pipCam.rotation.order = 'YXZ';
function renderPip() {
  if (!spec.on || spec.id == null) return;
  const av = avatars.get(spec.id);
  const box = $('pipView');
  if (!av || !av.cur || !av.inSnap || box.classList.contains('hidden')) return;
  const r = box.getBoundingClientRect();
  if (r.width < 10) return;
  const st = av.isCham ? STATS.chameleon : STATS.survivor;
  pipCam.position.set(av.cur.x, av.cur.y + (av.crouch ? st.crouchEye : st.eye), av.cur.z);
  pipCam.rotation.set(av.cur.pitch || 0, av.cur.yaw, 0);
  pipCam.aspect = r.width / r.height; pipCam.updateProjectionMatrix();
  const wasVisible = av.group.visible, knifeVis = viewKnife.visible;
  av.group.visible = false; viewKnife.visible = false;
  if (selfAv) selfAv.group.visible = game.alive;
  const H = renderer.domElement.clientHeight, W = renderer.domElement.clientWidth;
  renderer.shadowMap.autoUpdate = false;
  renderer.setScissorTest(true);
  renderer.setScissor(r.left, H - r.bottom, r.width, r.height);
  renderer.setViewport(r.left, H - r.bottom, r.width, r.height);
  renderer.render(scene, pipCam);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  renderer.shadowMap.autoUpdate = true;
  av.group.visible = wasVisible; viewKnife.visible = knifeVis;
  if (selfAv) selfAv.group.visible = false;
}
requestAnimationFrame(frame);

// Debug/testing hook (harmless in production).
window.__mc = { game, me, lobby: () => lobby, avatars, send: sendMsg, camera, scene, renderer, spec, map: () => MAP, keys, useAbility, emote };

loadMap('yard');
connect();
loadLeaderboard();
showScreen('menu');
