// World rendering: renderer, sky, lighting, procedural textures and every map object.
// buildWorld(map) tears down the previous map and builds the chosen one from shared map data.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { POWERUP_TYPES } from '/shared/maps.js';

// =====================================================================
//  Renderer, camera, environment, sky, lights
// =====================================================================
export const canvas = document.getElementById('game');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 500);
camera.rotation.order = 'YXZ';
scene.add(camera);

// Image-based lighting: gives metal, glass, paint and polished floors believable reflections.
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
}

const skyUniforms = {
  top: { value: new THREE.Color(0x3f7fc8) },
  horizon: { value: new THREE.Color(0xc9d8de) },
  sunDir: { value: new THREE.Vector3(0.45, 0.62, 0.35).normalize() },
  sunGlow: { value: 1 },
  stars: { value: 0 },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(400, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform float sunGlow; uniform float stars; varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0); vec3 c = mix(horizon, top, pow(h, 0.55));
        float s = max(dot(d, sunDir), 0.0); c += vec3(1.0,0.9,0.7) * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.25) * sunGlow;
        if (stars > 0.0) { vec3 q = floor(d * 280.0); float st = step(0.9975, hash(q)) * h; c += vec3(st) * stars; }
        gl_FragColor = vec4(c, 1.0); }`,
  }),
);
sky.renderOrder = -1;
sky.onBeforeRender = () => sky.position.copy(camera.position);
scene.add(sky);

const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a5245, 1.25);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const THEMES = {
  day: { top: 0x3f7fc8, horizon: 0xc9d8de, fog: [0xc9d8de, 35, 175], hemi: [0xcfe3ff, 0x5a5245, 1.15], sun: [0xfff0d8, 2.7], sunDir: [0.45, 0.62, 0.35], env: 0.55, exposure: 1.05, glow: 1, stars: 0 },
  night: { top: 0x03060f, horizon: 0x1b2440, fog: [0x121a2e, 25, 150], hemi: [0x3a4c80, 0x141418, 0.6], sun: [0x9bb2ff, 0.55], sunDir: [-0.3, 0.8, -0.4], env: 0.25, exposure: 1.2, glow: 0, stars: 1 },
  indoor: { top: 0x1a1612, horizon: 0x1a1612, fog: [0x1a1612, 60, 200], hemi: [0xfff1dc, 0x5a4634, 0.85], sun: [0xfff4e0, 1.3], sunDir: [0.15, 1, 0.1], env: 0.45, exposure: 1.0, glow: 0, stars: 0 },
};
function applyTheme(theme, half) {
  const t = THEMES[theme.sky] || THEMES.day;
  skyUniforms.top.value.set(t.top);
  skyUniforms.horizon.value.set(t.horizon);
  skyUniforms.sunGlow.value = t.glow;
  skyUniforms.stars.value = t.stars;
  sky.visible = theme.sky !== 'indoor';
  scene.background = new THREE.Color(t.horizon);
  scene.fog = new THREE.Fog(t.fog[0], t.fog[1], t.fog[2]);
  hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2];
  sun.color.set(t.sun[0]); sun.intensity = t.sun[1];
  const dir = new THREE.Vector3(...t.sunDir).normalize();
  skyUniforms.sunDir.value.copy(dir);
  sun.position.copy(dir).multiplyScalar(half * 2 + 40);
  sun.target.position.set(0, 0, 0);
  const s = half + 8;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: half * 5 + 80 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.environmentIntensity = t.env;
  renderer.toneMappingExposure = t.exposure;
}

// =====================================================================
//  Procedural textures (no image files needed)
// =====================================================================
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function canvasTex(size, draw, h = size) {
  const c = document.createElement('canvas');
  c.width = size; c.height = h;
  draw(c.getContext('2d'), size, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// A bump map made from the same picture: brighter = raised. Adds surface relief cheaply.
function bumpOf(tex) {
  const b = new THREE.CanvasTexture(tex.image);
  b.wrapS = b.wrapT = THREE.RepeatWrapping;
  return b;
}
function noiseFill(g, s, base, n, spread, size = 2, h = s) {
  g.fillStyle = base; g.fillRect(0, 0, s, h);
  for (let i = 0; i < n; i++) {
    const v = (rnd() - 0.5) * spread;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(rnd() * s, rnd() * h, size, size);
  }
}
function blotches(g, s, color, n, rMin, rMax) {
  for (let i = 0; i < n; i++) { g.fillStyle = color; g.beginPath(); g.arc(rnd() * s, rnd() * s, rMin + rnd() * (rMax - rMin), 0, Math.PI * 2); g.fill(); }
}
const hex = (c) => `#${new THREE.Color(c).getHexString()}`;
function bricks(base, mortar, vary) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = mortar; g.fillRect(0, 0, s, s);
    const bh = s / 16, bw = s / 4;
    for (let row = 0; row < 16; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let col = -1; col < 5; col++) {
        g.fillStyle = hex(new THREE.Color(base).multiplyScalar(0.85 + rnd() * vary));
        g.fillRect(col * bw + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
      }
    }
    noiseFill(g, s, 'rgba(0,0,0,0)', 3000, 0.12);
  });
}
function woodGrain(base, dark, s = 256) {
  return canvasTex(s, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(${dark},${0.08 + rnd() * 0.18})`; g.lineWidth = 1 + rnd() * 2;
      const y = rnd() * s; g.beginPath(); g.moveTo(0, y);
      g.bezierCurveTo(s * 0.3, y + (rnd() - 0.5) * 12, s * 0.7, y + (rnd() - 0.5) * 12, s, y + (rnd() - 0.5) * 6); g.stroke();
    }
  });
}
function wallpaper(base, ink, motif) {
  return canvasTex(256, (g, s) => {
    noiseFill(g, s, base, 2500, 0.05);
    g.fillStyle = ink;
    for (let x = 0; x < s; x += 64) g.fillRect(x + 30, 0, 4, s);
    for (let y = 16; y < s; y += 64) for (let x = 0; x < s; x += 64) {
      const ox = (y / 64) % 2 ? 32 : 0;
      g.save(); g.translate(x + ox + 16, y + 16);
      if (motif === 'diamond') { g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 0); g.lineTo(0, 10); g.lineTo(-7, 0); g.fill(); }
      else { for (let a = 0; a < 6; a++) { g.rotate(Math.PI / 3); g.beginPath(); g.ellipse(0, -6, 3, 6, 0, 0, 7); g.fill(); } }
      g.restore();
    }
  });
}
function nightWindows(facade, lit) {
  return canvasTex(256, (g, s) => {
    noiseFill(g, s, facade, 2500, 0.15);
    const cols = 4, rows = 4, cw = s / cols, rh = s / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const on = rnd() < lit;
      const warm = rnd() < 0.7;
      g.fillStyle = on ? (warm ? `hsl(${38 + rnd() * 10},90%,${55 + rnd() * 20}%)` : `hsl(${195 + rnd() * 20},70%,${60 + rnd() * 15}%)`) : '#0d1118';
      g.fillRect(c * cw + 9, r * rh + 10, cw - 18, rh - 22);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(c * cw + 9, r * rh + 10, cw - 18, 4);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let r = 0; r < rows; r++) g.fillRect(0, r * rh + rh - 6, s, 6);
  });
}
// Emissive map that only lights the windows of a nightWindows texture.
function windowGlow(tex) {
  const src = tex.image;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const lum = (d.data[i] + d.data[i + 1] + d.data[i + 2]) / 3;
    if (lum < 120) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 0; }
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TEX = {
  asphalt: canvasTex(512, (g, s) => {
    noiseFill(g, s, '#3a3e40', 20000, 0.22, 2);
    blotches(g, s, 'rgba(0,0,0,0.07)', 30, 10, 50);
    blotches(g, s, 'rgba(255,255,255,0.03)', 20, 10, 40);
    g.strokeStyle = 'rgba(15,15,15,0.5)'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { let x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  }),
  sidewalk: canvasTex(256, (g, s) => {
    noiseFill(g, s, '#a9a69e', 5000, 0.15);
    g.strokeStyle = 'rgba(60,55,50,0.45)'; g.lineWidth = 3;
    for (let i = 0; i <= s; i += s / 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  }),
  grass: canvasTex(256, (g, s) => {
    g.fillStyle = '#4f7a35'; g.fillRect(0, 0, s, s);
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
  brickDark: bricks(0x5e3a2e, '#3b3632', 0.3),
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
    g.fillStyle = '#2f5426'; g.fillRect(0, 0, s, s);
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
  // --- interiors ---
  parquet: canvasTex(256, (g, s) => {
    const pw = s / 8, ph = s / 2;
    for (let c = 0; c < 8; c++) for (let r = -1; r < 3; r++) {
      const y = r * ph + (c % 2 ? ph / 2 : 0);
      const l = 0.8 + rnd() * 0.35;
      g.fillStyle = `rgb(${Math.floor(150 * l)},${Math.floor(100 * l)},${Math.floor(58 * l)})`;
      g.fillRect(c * pw, y, pw - 1.5, ph - 1.5);
      g.strokeStyle = 'rgba(60,35,15,0.18)';
      for (let k = 0; k < 4; k++) { const x = c * pw + 3 + rnd() * (pw - 6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y + ph); g.stroke(); }
    }
  }),
  marble: canvasTex(512, (g, s) => {
    noiseFill(g, s, '#ece9e3', 6000, 0.06);
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = `rgba(110,110,120,${0.12 + rnd() * 0.25})`; g.lineWidth = 0.6 + rnd() * 2.2;
      let x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 10; k++) { x += (rnd() - 0.3) * 60; y += (rnd() - 0.5) * 50; g.lineTo(x, y); } g.stroke();
    }
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s);
  }),
  tile: canvasTex(128, (g, s) => {
    const n = 4, t = s / n;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { g.fillStyle = (r + c) % 2 ? '#1d1f22' : '#e9e6df'; g.fillRect(c * t, r * t, t, t); }
    g.strokeStyle = 'rgba(120,120,120,0.6)'; g.lineWidth = 1.5;
    for (let i = 0; i <= s; i += t) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  }),
  carpetRed: canvasTex(256, (g, s) => { noiseFill(g, s, '#6e1f24', 14000, 0.18, 1.5); g.strokeStyle = 'rgba(214,170,90,0.45)'; g.lineWidth = 3; g.strokeRect(10, 10, s - 20, s - 20); }),
  carpetBlue: canvasTex(256, (g, s) => { noiseFill(g, s, '#2b3d63', 14000, 0.18, 1.5); g.strokeStyle = 'rgba(200,200,220,0.25)'; g.lineWidth = 2; for (let i = 0; i < s; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); } }),
  rugRed: canvasTex(256, (g, s) => {
    g.fillStyle = '#7b1c1c'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#d8b062'; g.lineWidth = 8; g.strokeRect(14, 14, s - 28, s - 28);
    g.strokeStyle = '#1f2a4a'; g.lineWidth = 10; g.strokeRect(30, 30, s - 60, s - 60);
    g.fillStyle = '#d8b062';
    g.save(); g.translate(s / 2, s / 2); for (let a = 0; a < 8; a++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, -40, 12, 34, 0, 0, 7); g.fill(); } g.restore();
    noiseFill(g, s, 'rgba(0,0,0,0)', 9000, 0.15, 1.5);
  }),
  wallpaperGreen: wallpaper('#36513f', 'rgba(205,190,140,0.35)', 'flower'),
  wallpaperRed: wallpaper('#6d2a2c', 'rgba(220,180,110,0.35)', 'diamond'),
  wallpaperBlue: wallpaper('#3a4b68', 'rgba(220,220,235,0.25)', 'flower'),
  wallpaperGold: wallpaper('#b08d52', 'rgba(255,240,200,0.35)', 'diamond'),
  panel: canvasTex(256, (g, s) => {
    g.fillStyle = '#5a3a22'; g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 64) {
      g.fillStyle = '#6b4729'; g.fillRect(x + 6, 8, 52, s - 16);
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; g.strokeRect(x + 10, 14, 44, s - 28);
      g.strokeStyle = 'rgba(255,220,170,0.12)'; g.lineWidth = 1.5; g.strokeRect(x + 12, 16, 40, s - 32);
    }
  }),
  woodDark: woodGrain('#4a2e1a', '20,10,4'),
  woodLight: woodGrain('#b48a5c', '90,55,25'),
  books: canvasTex(256, (g, s) => {
    g.fillStyle = '#2b1a0f'; g.fillRect(0, 0, s, s);
    const shelves = 4, sh = s / shelves;
    for (let r = 0; r < shelves; r++) {
      let x = 4;
      while (x < s - 6) {
        const w = 5 + rnd() * 9, h = sh * (0.6 + rnd() * 0.32);
        g.fillStyle = `hsl(${rnd() * 360},${30 + rnd() * 40}%,${18 + rnd() * 30}%)`;
        g.fillRect(x, r * sh + sh - 6 - h, w, h);
        g.fillStyle = 'rgba(230,200,120,0.6)'; g.fillRect(x + 1, r * sh + sh - 6 - h + 6, w - 2, 2);
        x += w + 0.8;
      }
      g.fillStyle = '#4a2e1a'; g.fillRect(0, r * sh + sh - 6, s, 6);
    }
  }),
  felt: canvasTex(128, (g, s) => noiseFill(g, s, '#1f6b3a', 4000, 0.12, 1)),
  feltBlue: canvasTex(128, (g, s) => noiseFill(g, s, '#1f4f8b', 4000, 0.12, 1)),
  court: canvasTex(512, (g, s) => {
    g.fillStyle = '#c4622d'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#2f6f8f'; g.fillRect(s * 0.33, 0, s * 0.34, s * 0.2); g.fillRect(s * 0.33, s * 0.8, s * 0.34, s * 0.2);
    g.strokeStyle = '#f4f1e8'; g.lineWidth = 5;
    g.strokeRect(8, 8, s - 16, s - 16); g.beginPath(); g.moveTo(8, s / 2); g.lineTo(s - 8, s / 2); g.stroke();
    g.beginPath(); g.arc(s / 2, s / 2, 50, 0, 7); g.stroke();
    g.beginPath(); g.arc(s / 2, 8, 160, 0, Math.PI); g.stroke(); g.beginPath(); g.arc(s / 2, s - 8, 160, Math.PI, 0); g.stroke();
    noiseFill(g, s, 'rgba(0,0,0,0)', 8000, 0.12);
  }),
  chainlink: (() => {
    const t = canvasTex(64, (g, s) => {
      g.clearRect(0, 0, s, s); g.strokeStyle = '#b8bec2'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(s, s); g.moveTo(s, 0); g.lineTo(0, s); g.stroke();
    });
    return t;
  })(),
  towerA: nightWindows('#2a2f3a', 0.45),
  towerB: nightWindows('#3b302a', 0.35),
  towerC: nightWindows('#24323a', 0.55),
  dayGlass: canvasTex(128, (g, s) => {
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#c7e3f6'); gr.addColorStop(0.5, '#eaf6ff'); gr.addColorStop(1, '#a9cbe6');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }),
  painting: [0, 1, 2, 3].map((v) => canvasTex(128, (g, s) => {
    const sky1 = ['#87a9c9', '#e0a96d', '#3a4a6b', '#b7c79a'][v];
    g.fillStyle = sky1; g.fillRect(0, 0, s, s);
    g.fillStyle = ['#4f6b3a', '#7a4b2a', '#1f2a3a', '#6b7a3a'][v]; g.beginPath(); g.moveTo(0, s * 0.7);
    for (let x = 0; x <= s; x += 16) g.lineTo(x, s * (0.55 + rnd() * 0.2)); g.lineTo(s, s); g.lineTo(0, s); g.fill();
    g.fillStyle = 'rgba(255,240,200,0.8)'; g.beginPath(); g.arc(s * (0.25 + rnd() * 0.5), s * 0.25, 10, 0, 7); g.fill();
    noiseFill(g, s, 'rgba(0,0,0,0)', 1500, 0.1);
  })),
};
TEX.towerGlowA = windowGlow(TEX.towerA);
TEX.towerGlowB = windowGlow(TEX.towerB);
TEX.towerGlowC = windowGlow(TEX.towerC);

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
//  Materials. Paintable ones register a key: survivors can copy them.
// =====================================================================
export const PAINTS = {};
const MAT = {};
function paintMat(key, opts, bump = 0) {
  if (bump && opts.map) { opts.bumpMap = bumpOf(opts.map); opts.bumpScale = bump; }
  PAINTS[key] = opts;
  const m = std(opts);
  m.userData.paintKey = key;
  MAT[key] = m;
  return m;
}
const CONTAINER_COLORS = [0xa8342a, 0x23589a, 0xd07a26, 0x2c7a4c, 0x6c3a84, 0x8a8f94];
const containerMats = CONTAINER_COLORS.map((c, i) => paintMat(`container${i}`, { map: TEX.corrugated, color: c, roughness: 0.55, metalness: 0.35 }, 1));
const FACADES = [
  paintMat('brickred', { map: TEX.brickRed, roughness: 0.92 }, 2),
  paintMat('plaster', { map: TEX.plaster, color: 0xe7dcc6, roughness: 0.95 }, 0.5),
  paintMat('bricktan', { map: TEX.brickTan, roughness: 0.92 }, 2),
  paintMat('metalwall', { map: TEX.corrugatedWall, roughness: 0.5, metalness: 0.45 }, 1.5),
];
paintMat('brickdark', { map: TEX.brickDark, roughness: 0.9 }, 2);
const INTERIOR = paintMat('interior', { map: TEX.plaster, color: 0xcfc6b4, roughness: 0.95 });
for (const [key, opts, bump] of [
  ['concrete', { map: TEX.concrete, roughness: 0.95 }, 1],
  ['roof', { map: TEX.roof, roughness: 1 }, 1.5],
  ['wood', { map: TEX.wood, roughness: 0.85 }, 1.5],
  ['hedge', { map: TEX.hedge, roughness: 1 }, 2.5],
  ['tank', { map: TEX.rust, roughness: 0.6, metalness: 0.4 }, 0.8],
  ['furniture', { color: 0x6b4a33, roughness: 0.75 }],
  ['fabric', { color: 0x4d5f6e, roughness: 1 }],
  ['fabricRed', { color: 0x7a2a2a, roughness: 1 }],
  ['fabricCream', { color: 0xd8ccb2, roughness: 1 }],
  ['leather', { color: 0x3b2418, roughness: 0.55 }],
  ['shelf', { color: 0x8a6f52, roughness: 0.8 }],
  ['metal', { map: TEX.metal, roughness: 0.55, metalness: 0.6 }, 1],
  ['steel', { color: 0x3a3d3f, roughness: 0.45, metalness: 0.7 }],
  ['concrete2', { map: TEX.concrete, color: 0xb5b3ab, roughness: 0.95 }, 1],
  ['ac', { map: TEX.grill, roughness: 0.5, metalness: 0.5 }, 1],
  ['asphalt', { map: TEX.asphalt, roughness: 1 }, 1.2],
  ['sidewalk', { map: TEX.sidewalk, roughness: 0.95 }, 1.2],
  ['grass', { map: TEX.grass, roughness: 1 }, 1],
  ['bark', { color: 0x5b4330, roughness: 1 }],
  ['leaves', { color: 0x3f6e2e, roughness: 0.9, flatShading: true }],
  ['barrelblue', { color: 0x2456a6, roughness: 0.45, metalness: 0.4 }],
  ['barrelred', { color: 0xa82a24, roughness: 0.45, metalness: 0.4 }],
  ['hazard', { map: TEX.stripes, roughness: 0.6 }],
  ['parquet', { map: TEX.parquet, roughness: 0.45 }, 0.6],
  ['marble', { map: TEX.marble, roughness: 0.15, metalness: 0.05 }],
  ['tile', { map: TEX.tile, roughness: 0.25 }, 0.4],
  ['carpetRed', { map: TEX.carpetRed, roughness: 1 }, 1],
  ['carpetBlue', { map: TEX.carpetBlue, roughness: 1 }, 1],
  ['rugRed', { map: TEX.rugRed, roughness: 1 }, 0.8],
  ['wallpaperGreen', { map: TEX.wallpaperGreen, roughness: 0.85 }, 0.3],
  ['wallpaperRed', { map: TEX.wallpaperRed, roughness: 0.85 }, 0.3],
  ['wallpaperBlue', { map: TEX.wallpaperBlue, roughness: 0.85 }, 0.3],
  ['wallpaperGold', { map: TEX.wallpaperGold, roughness: 0.7 }, 0.3],
  ['panel', { map: TEX.panel, roughness: 0.6 }, 1.5],
  ['woodDark', { map: TEX.woodDark, roughness: 0.5 }, 0.5],
  ['woodLight', { map: TEX.woodLight, roughness: 0.55 }, 0.5],
  ['books', { map: TEX.books, roughness: 0.85 }, 1.5],
  ['felt', { map: TEX.felt, roughness: 1 }],
  ['feltBlue', { map: TEX.feltBlue, roughness: 1 }],
  ['court', { map: TEX.court, roughness: 0.8 }],
  ['ceramic', { color: 0xf3f1ec, roughness: 0.12, metalness: 0.02 }],
  ['pianoBlack', { color: 0x0b0b0c, roughness: 0.12, metalness: 0.1 }],
  ['fridgeWhite', { color: 0xe9ecee, roughness: 0.3, metalness: 0.35 }],
  ['plasticBlue', { color: 0x2468c8, roughness: 0.5 }],
  ['plasticRed', { color: 0xc8302a, roughness: 0.5 }],
  ['plasticGreen', { color: 0x2f8f4a, roughness: 0.5 }],
  ['dumpster', { color: 0x2f5d3a, roughness: 0.6, metalness: 0.4 }],
  ['terracotta', { color: 0xa8573a, roughness: 0.9 }],
  ['gold', { color: 0xd9a845, roughness: 0.25, metalness: 1 }],
  ['canopyWhite', { color: 0xf0f0ee, roughness: 0.5 }],
]) paintMat(key, opts, bump || 0);
for (const [k, tex, glow] of [['towerA', TEX.towerA, TEX.towerGlowA], ['towerB', TEX.towerB, TEX.towerGlowB], ['towerC', TEX.towerC, TEX.towerGlowC]]) {
  paintMat(k, { map: tex, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 1.4, roughness: 0.6, metalness: 0.2 });
}
const glassMat = std({ color: 0x1e2c38, roughness: 0.05, metalness: 0.9 });
const clearGlass = std({ color: 0x9fc3d8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.25, depthWrite: false });
const frameMat = std({ color: 0xe8e4dc, roughness: 0.7 });
const tireMat = std({ color: 0x151515, roughness: 0.9 });
const chromeMat = std({ color: 0xd0d4d8, roughness: 0.15, metalness: 1 });
const blackMat = std({ color: 0x111214, roughness: 0.6 });
const whiteKeys = std({ color: 0xf4f2ea, roughness: 0.4 });
const fireMat = std({ color: 0xff7a20, emissive: 0xff5a10, emissiveIntensity: 3 });
const waterMat = std({ color: 0x3f8fb0, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.8, emissive: 0x0a2a3a });
const bulbMat = std({ color: 0xfff4d0, emissive: 0xffe2a0, emissiveIntensity: 3 });
const redLight = std({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 2.5 });
const greenLight = std({ color: 0x2aff6a, emissive: 0x2aff6a, emissiveIntensity: 2.5 });
const screenMat = std({ color: 0x3060ff, emissive: 0x4080ff, emissiveIntensity: 1.6 });
const chainMat = std({ map: TEX.chainlink, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.4 });
const lineMat = std({ color: 0xe6d36a, roughness: 0.8 });
const whiteLineMat = std({ color: 0xeeeeee, roughness: 0.8 });

// =====================================================================
//  World root: everything belonging to the current map
// =====================================================================
const root = new THREE.Group();
scene.add(root);
export const paintables = [];
export const trampolines = [];
export const pickupMeshes = [];
const shutters = [];
const tempMats = []; // per-map materials to dispose on rebuild
let currentMap = null;
export const getCurrentMap = () => currentMap;

function addMesh(geo, mat, x, y, z, { cast = true, receive = true, paint = true, parent = root } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m);
  if (paint && ((mat.userData && mat.userData.paintKey) || Array.isArray(mat))) paintables.push(m);
  return m;
}
const B = (w, h, d, s = 1) => boxGeo(w, h, d, s);
function group(x, y, z, rotY = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; root.add(g); return g; }
// rotate a footprint so the object's "front" (local -z) faces `facing` ('n','s','e','w')
const YAW = { n: 0, s: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 };

function clearWorld() {
  root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  root.clear();
  for (const m of tempMats) m.dispose();
  tempMats.length = 0;
  paintables.length = 0; trampolines.length = 0; pickupMeshes.length = 0; shutters.length = 0;
}
function tempMat(opts, key) {
  const m = key ? paintMat(key, opts) : std(opts);
  if (!key) tempMats.push(m);
  return m;
}

// =====================================================================
//  buildWorld: construct a map
// =====================================================================
export function buildWorld(map) {
  if (currentMap === map) return;
  clearWorld();
  currentMap = map;
  seed = 1337 + map.id.length * 97;
  const theme = map.theme;
  applyTheme(theme, map.half);
  const night = theme.sky === 'night';

  // ---- Ground ----
  {
    const size = map.half * 2 + 2;
    const g = new THREE.PlaneGeometry(size, size);
    const sc = theme.ground === 'parquet' ? 3 : 6;
    g.attributes.uv.array.forEach((v, i, a) => { a[i] = v * size / sc; });
    const ground = addMesh(g, MAT[theme.ground] || MAT.asphalt, 0, 0, 0, { cast: false });
    ground.rotation.x = -Math.PI / 2;
  }
  const flat = (mat, x, z, w, d, y, scale) => {
    const geo = new THREE.PlaneGeometry(w, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / scale, uv.getY(i) * d / scale);
    const m = addMesh(geo, mat, x, y, z, { cast: false });
    m.rotation.x = -Math.PI / 2;
    return m;
  };
  if (theme.grassEdge) {
    const H = map.half;
    flat(MAT.grass, 0, -H + 3, H * 2, 6, 0.01, 4); flat(MAT.grass, 0, H - 3, H * 2, 6, 0.01, 4);
    flat(MAT.grass, -H + 3, 0, 6, H * 2 - 12, 0.011, 4); flat(MAT.grass, H - 3, 0, 6, H * 2 - 12, 0.011, 4);
    for (const b of map.buildings) flat(MAT.sidewalk, b.cx, b.cz, b.w + 3, b.d + 3, 0.02, 2);
    const line = (mat, x, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.025, z); m.receiveShadow = true; root.add(m); };
    for (let z = -36; z <= 36; z += 4) line(lineMat, 0, z, 0.2, 2);
    for (let x = -36; x <= 36; x += 4) line(lineMat, x, 0, 2, 0.2);
    for (let x = -12; x <= 0; x += 3) line(whiteLineMat, x - 8, 34, 0.15, 4);
    for (let z = -32; z <= -24; z += 3) line(whiteLineMat, 14, z, 4, 0.15);
  }
  for (const f of map.floors) flat(MAT[f.mat] || MAT.concrete, f.x, f.z, f.w, f.d, f.y, f.scale);
  if (theme.roads) buildRoads(map);

  // ---- Solids ----
  let containerIndex = 0;
  const windowSpots = [];
  for (const b of map.solids) {
    const fn = RENDER[b.kind];
    if (fn) { fn(b); continue; }
    let mat;
    if (b.kind === 'building') {
      const style = map.buildings[b.g].style;
      mat = b.outer ? faceMaterials(b, map.buildings[b.g], FACADES[style], INTERIOR) : INTERIOR;
      if (b.outer && b.h >= 4) windowSpots.push(b);
    } else if (b.kind === 'container') mat = containerMats[containerIndex++ % containerMats.length];
    else mat = MAT[b.mat] || MAT[KIND_MAT[b.kind]] || MAT.wood;
    const scale = b.kind === 'crate' ? Math.max(b.w, b.h) : b.kind === 'container' ? 2.6 : b.kind === 'ac' ? 1.2 : 2;
    addMesh(boxGeo(b.w, b.h, b.d, scale), mat, b.x, b.y, b.z, { cast: b.kind !== 'wall' });
    if (b.kind === 'roof') roofTrim(b);
  }
  buildBuildingWindows(map, windowSpots, night);
  buildWallWindows(map.windows);
  for (const d of map.decor) (DECOR[d.type] || (() => {}))(d, night);
  for (const l of map.lights) {
    const pl = new THREE.PointLight(l.color, l.intensity, l.distance, 1.6);
    pl.position.set(l.x, l.y, l.z);
    root.add(pl);
  }
  if ((theme.skyline || night) && theme.sky !== 'indoor') buildSkyline(map, night);
  buildPads(map);
  buildPickups(map);
  buildShutters(map);
}

const KIND_MAT = {
  wall: 'concrete', roof: 'roof', crate: 'wood', hedge: 'hedge', furniture: 'furniture', shelf: 'shelf',
  dock: 'metal', dockleg: 'steel', stairs: 'concrete2', ac: 'ac', iwall: 'interior', pipe: 'steel',
};

function faceMaterials(b, bd, facade, inside) {
  const mats = [inside, inside, inside, inside, inside, inside]; // px nx py ny pz nz
  if (b.w > b.d) { if (b.z < bd.cz) mats[5] = facade; else mats[4] = facade; }
  else { if (b.x < bd.cx) mats[1] = facade; else mats[0] = facade; }
  mats[2] = facade; mats[3] = facade;
  return mats;
}
function roofTrim(b) {
  const trim = MAT.concrete2;
  addMesh(B(b.w, 0.35, 0.2), trim, b.x, b.y + 0.3, b.z - b.d / 2 + 0.1, { paint: false });
  addMesh(B(b.w, 0.35, 0.2), trim, b.x, b.y + 0.3, b.z + b.d / 2 - 0.1, { paint: false });
  addMesh(B(0.2, 0.35, b.d), trim, b.x - b.w / 2 + 0.1, b.y + 0.3, b.z, { paint: false });
  addMesh(B(0.2, 0.35, b.d), trim, b.x + b.w / 2 - 0.1, b.y + 0.3, b.z, { paint: false });
}

// Windows on outdoor building walls (instanced). At night most of them glow.
function buildBuildingWindows(map, walls, night) {
  const spots = [];
  for (const b of walls) {
    const bd = map.buildings[b.g];
    const alongX = b.w > b.d;
    const len = alongX ? b.w : b.d;
    if (len < 3) continue;
    const n = Math.floor((len - 1) / 2.6);
    const sign = alongX ? (b.z < bd.cz ? -1 : 1) : (b.x < bd.cx ? -1 : 1);
    for (let i = 0; i < n; i++) {
      const along = ((i + 0.5) / n - 0.5) * (len - 1.2);
      spots.push({
        x: alongX ? b.x + along : b.x + sign * (b.w / 2), z: alongX ? b.z + sign * (b.d / 2) : b.z + along,
        nx: alongX ? 0 : sign, nz: alongX ? sign : 0, w: 1.2, h: 1.1, y: 2.0 + (bd.h > 4.5 ? 0.6 : 0),
      });
    }
  }
  instancedWindows(spots, night ? std({ color: 0xffd38a, emissive: 0xffc070, emissiveIntensity: 1.4, roughness: 0.3 }) : glassMat);
}
// Windows listed by the map (e.g. the mansion's outer walls): bright daylight behind the glass.
function buildWallWindows(list) {
  if (!list.length) return;
  instancedWindows(list, std({ map: TEX.dayGlass, emissive: 0xdfefff, emissiveMap: TEX.dayGlass, emissiveIntensity: 1.1, roughness: 0.1 }), true);
}
function instancedWindows(spots, paneMat, mullions = false) {
  if (!spots.length) return;
  const glass = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.04), paneMat, spots.length);
  const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.03), frameMat, spots.length);
  const sill = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.16), frameMat, spots.length);
  const bar = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1, 0.06), frameMat, spots.length * 2);
  const o = new THREE.Object3D();
  spots.forEach((s, i) => {
    const w = s.w || 1.2, h = s.h || 1.1;
    o.rotation.set(0, Math.abs(s.nx) > 0 ? Math.PI / 2 : 0, 0);
    const at = (off, dy, sx, sy) => { o.position.set(s.x + s.nx * off, s.y + dy, s.z + s.nz * off); o.scale.set(sx, sy, 1); o.updateMatrix(); return o.matrix; };
    frame.setMatrixAt(i, at(0.017, 0, w + 0.2, h + 0.2));
    glass.setMatrixAt(i, at(0.04, 0, w, h));
    sill.setMatrixAt(i, at(0.08, -h / 2 - 0.06, w + 0.3, 1));
    // a vertical and horizontal glazing bar
    o.rotation.set(0, Math.abs(s.nx) > 0 ? Math.PI / 2 : 0, 0);
    bar.setMatrixAt(i * 2, at(0.07, 0, 1, h));
    o.rotation.set(0, Math.abs(s.nx) > 0 ? Math.PI / 2 : 0, Math.PI / 2);
    bar.setMatrixAt(i * 2 + 1, at(0.07, mullions ? h * 0.15 : 0, 1, w));
  });
  for (const m of [glass, frame, sill, bar]) { m.receiveShadow = true; root.add(m); }
}

function buildRoads(map) {
  const add = (mat, x, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); m.receiveShadow = true; root.add(m); };
  const H = map.half;
  for (const c of [-17, 17]) {
    for (let t = -H + 2; t < H; t += 4) {
      if (Math.abs(Math.abs(t) - 17) < 5) continue; // skip intersections
      add(lineMat, c, t, 0.18, 2); add(lineMat, t, c, 2, 0.18);
    }
    // crosswalks at every intersection edge
    for (const c2 of [-17, 17]) {
      for (let i = -3; i <= 3; i++) {
        add(whiteLineMat, c + i * 1.1, c2 - 4.8, 0.6, 1.8); add(whiteLineMat, c + i * 1.1, c2 + 4.8, 0.6, 1.8);
        add(whiteLineMat, c2 - 4.8, c + i * 1.1, 1.8, 0.6); add(whiteLineMat, c2 + 4.8, c + i * 1.1, 1.8, 0.6);
      }
    }
  }
  // curbs (visual only) around each block
  const curb = MAT.concrete2;
  for (const cx of [-35.5, 0, 35.5]) for (const cz of [-35.5, 0, 35.5]) {
    const w = cx === 0 ? 26 : 29, d = cz === 0 ? 26 : 29;
    for (const [x, z, ww, dd] of [[cx, cz - d / 2, w, 0.25], [cx, cz + d / 2, w, 0.25], [cx - w / 2, cz, 0.25, d], [cx + w / 2, cz, 0.25, d]]) {
      if (Math.abs(x) > H - 0.5 || Math.abs(z) > H - 0.5) continue;
      addMesh(B(ww, 0.16, dd), curb, x, 0.08, z, { paint: false, cast: false });
    }
  }
  for (const [x, z] of [[-17, -30], [17, 30], [-30, 17], [30, -17], [0, -17], [0, 17]]) {
    const m = addMesh(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 16), MAT.steel, x, 0.035, z, { paint: false, cast: false });
    m.receiveShadow = true;
  }
}

function buildSkyline(map, night) {
  const mats = night ? [MAT.towerA, MAT.towerB, MAT.towerC] : [tempMat({ color: 0x5f6d7a, roughness: 1 }), tempMat({ color: 0x4f5c68, roughness: 1 })];
  const R0 = map.half * 2.4;
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + rnd() * 0.05;
    const r = R0 + rnd() * 60;
    const w = 10 + rnd() * 16, h = 15 + rnd() * 50, d = 10 + rnd() * 16;
    const m = new THREE.Mesh(boxGeo(w, h, d, 8), mats[i % mats.length]);
    m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    m.rotation.y = rnd() * Math.PI;
    root.add(m);
  }
}

// =====================================================================
//  Detailed renderers by solid kind (the solid box is still the collision shape)
// =====================================================================
const outwardYaw = (b) => {
  // which way an object's back should face: toward the closest map edge
  const m = currentMap.half;
  const ds = { n: b.z + m, s: m - b.z, w: b.x + m, e: m - b.x };
  const k = Object.entries(ds).sort((a, c) => a[1] - c[1])[0][0];
  return { n: Math.PI, s: 0, w: -Math.PI / 2, e: Math.PI / 2 }[k];
};
const RENDER = {
  car: (b) => buildCar(b, false),
  bus: (b) => buildCar(b, true),
  foodtruck: (b) => buildFoodTruck(b),
  tree: (b) => buildTree(b),
  barrel: (b) => {
    const mat = rnd() > 0.5 ? MAT.barrelblue : MAT.barrelred;
    addMesh(new THREE.CylinderGeometry(b.w / 2, b.w / 2, b.h, 18), mat, b.x, b.y, b.z);
    for (const dy of [-0.3, 0.3]) addMesh(new THREE.TorusGeometry(b.w / 2, 0.025, 6, 20), MAT.steel, b.x, b.y + dy, b.z, { paint: false }).rotation.x = Math.PI / 2;
    addMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8), MAT.steel, b.x + 0.15, b.y + b.h / 2 + 0.01, b.z, { paint: false });
  },
  trampoline: (b) => buildTrampoline(b),
  watertank: (b) => buildWaterTank(b),
  pillar: (b) => {
    addMesh(new THREE.CylinderGeometry(b.w / 2, b.w / 2, b.h, 24), MAT.tank, b.x, b.y, b.z);
    addMesh(new THREE.ConeGeometry(b.w / 2, 0.5, 24), MAT.tank, b.x, b.y + b.h / 2 + 0.25, b.z);
    for (let y = 0.6; y < b.h; y += 0.5) addMesh(B(0.45, 0.04, 0.04), MAT.steel, b.x, b.y - b.h / 2 + y, b.z + b.w / 2 + 0.08, { paint: false, cast: false });
    addMesh(B(0.04, b.h, 0.04), MAT.steel, b.x - 0.22, b.y, b.z + b.w / 2 + 0.08, { paint: false });
    addMesh(B(0.04, b.h, 0.04), MAT.steel, b.x + 0.22, b.y, b.z + b.w / 2 + 0.08, { paint: false });
  },
  iwall: (b) => {
    const mat = MAT[b.mat] || INTERIOR;
    addMesh(boxGeo(b.w, b.h, b.d, b.mat === 'tile' ? 1 : 2), mat, b.x, b.y, b.z, { cast: Math.max(b.w, b.d) < 50 });
    const bottom = b.y - b.h / 2, alongX = b.w >= b.d;
    const len = alongX ? b.w : b.d, t = alongX ? b.d : b.w;
    const floorLevel = Math.abs(bottom) < 0.01 || Math.abs(bottom - 4.3) < 0.01;
    if (floorLevel && b.h > 2.4 && b.mat !== 'concrete' && b.mat !== 'tile') {
      // skirting board and picture rail on both faces
      const sk = alongX ? B(len, 0.16, t + 0.04) : B(t + 0.04, 0.16, len);
      addMesh(sk, MAT.woodDark, b.x, bottom + 0.08, b.z, { paint: false, cast: false });
      if (b.mat && b.mat.startsWith('wallpaper')) {
        const rail = alongX ? B(len, 0.06, t + 0.03) : B(t + 0.03, 0.06, len);
        addMesh(rail, MAT.woodDark, b.x, bottom + 1.0, b.z, { paint: false, cast: false });
      }
    }
  },
  slab: (b) => {
    const top = MAT[b.mat] || MAT.carpetRed;
    addMesh(boxGeo(b.w, b.h, b.d, 2), [MAT.woodDark, MAT.woodDark, top, INTERIOR, MAT.woodDark, MAT.woodDark], b.x, b.y, b.z, { cast: false });
  },
  ceiling: (b) => { addMesh(boxGeo(b.w, b.h, b.d, 3), INTERIOR, b.x, b.y, b.z, { cast: false, paint: false }); },
  skylight: (b) => {
    addMesh(B(b.w, 0.05, b.d), clearGlass, b.x, b.y, b.z, { cast: false, paint: false });
    for (let x = -b.w / 2; x <= b.w / 2 + 0.01; x += b.w / 4) addMesh(B(0.12, 0.2, b.d), MAT.steel, b.x + x, b.y, b.z, { paint: false, cast: false });
    for (let z = -b.d / 2; z <= b.d / 2 + 0.01; z += b.d / 5) addMesh(B(b.w, 0.2, 0.12), MAT.steel, b.x, b.y, b.z + z, { paint: false, cast: false });
  },
  railing: (b) => {
    const alongX = b.w >= b.d, len = alongX ? b.w : b.d;
    addMesh(alongX ? B(len, 0.08, 0.14) : B(0.14, 0.08, len), MAT.woodDark, b.x, b.y + b.h / 2 - 0.04, b.z);
    addMesh(alongX ? B(len, 0.06, 0.08) : B(0.08, 0.06, len), MAT.woodDark, b.x, b.y - b.h / 2 + 0.08, b.z, { paint: false });
    const n = Math.max(2, Math.round(len / 0.35));
    for (let i = 0; i <= n; i++) {
      const o = -len / 2 + (i / n) * len;
      addMesh(new THREE.CylinderGeometry(0.03, 0.04, b.h - 0.1, 6), MAT.woodDark, b.x + (alongX ? o : 0), b.y, b.z + (alongX ? 0 : o), { paint: false, cast: false });
    }
  },
  stairs: (b) => { addMesh(boxGeo(b.w, b.h, b.d, 2), MAT[b.mat] || MAT.concrete2, b.x, b.y, b.z); },
  sofa: (b) => {
    const alongX = b.w >= b.d;
    const L = alongX ? b.w : b.d, D = alongX ? b.d : b.w;
    const g = group(b.x, b.y - b.h / 2, b.z, alongX ? 0 : Math.PI / 2);
    // back toward the nearest map edge
    const back = outwardYaw(b); const flip = Math.cos(back - g.rotation.y) < 0 ? -1 : 1;
    const fab = MAT[b.mat] || [MAT.fabric, MAT.fabricRed, MAT.leather, MAT.fabricCream][Math.floor(rnd() * 4)];
    addMesh(B(L, 0.42, D), fab, 0, 0.21, 0, { parent: g });
    const seats = Math.max(1, Math.round(L / 0.9));
    for (let i = 0; i < seats; i++) addMesh(B(L / seats - 0.04, 0.14, D * 0.62), fab, -L / 2 + (i + 0.5) * (L / seats), 0.49, -flip * D * 0.12, { parent: g });
    addMesh(B(L, b.h - 0.2, D * 0.25), fab, 0, (b.h + 0.2) / 2, flip * D * 0.375, { parent: g });
    if (L > 1.2) for (const sx of [-1, 1]) addMesh(B(0.18, 0.62, D), fab, sx * (L / 2 - 0.09), 0.31, 0, { parent: g });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addMesh(B(0.06, 0.08, 0.06), MAT.woodDark, sx * (L / 2 - 0.1), 0.04, sz * (D / 2 - 0.1), { parent: g, paint: false });
  },
  table: (b) => {
    const top = MAT[b.mat] || (b.h < 0.6 ? MAT.woodDark : MAT.woodLight);
    addMesh(B(b.w, 0.06, b.d), top, b.x, b.y + b.h / 2 - 0.03, b.z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addMesh(B(0.07, b.h - 0.06, 0.07), top, b.x + sx * (b.w / 2 - 0.08), b.y - 0.03, b.z + sz * (b.d / 2 - 0.08), { paint: false });
    if (b.w > 3) addMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 8), MAT.gold, b.x, b.y + b.h / 2 + 0.15, b.z, { paint: false }); // candlestick
  },
  chair: (b) => {
    const bot = b.y - b.h / 2;
    addMesh(B(b.w, 0.06, b.d), MAT.woodDark, b.x, bot + 0.46, b.z);
    addMesh(B(b.w * 0.8, 0.05, b.d * 0.8), MAT.fabricRed, b.x, bot + 0.5, b.z, { paint: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addMesh(B(0.04, 0.46, 0.04), MAT.woodDark, b.x + sx * (b.w / 2 - 0.04), bot + 0.23, b.z + sz * (b.d / 2 - 0.04), { paint: false, cast: false });
    // backrest on the side away from the nearest table
    let tx = 0, tz = 0, best = 9;
    for (const t of currentMap.solids) {
      if (t.kind !== 'table' && t.kind !== 'counter') continue;
      const dd = Math.hypot(t.x - b.x, t.z - b.z);
      if (dd < best) { best = dd; tx = t.x; tz = t.z; }
    }
    const ax = Math.abs(tx - b.x) > Math.abs(tz - b.z);
    const sx = ax ? -Math.sign(tx - b.x) : 0, sz = ax ? 0 : -Math.sign(tz - b.z);
    addMesh(ax ? B(0.05, 0.55, b.d) : B(b.w, 0.55, 0.05), MAT.woodDark, b.x + sx * (b.w / 2 - 0.03), bot + 0.75, b.z + sz * (b.d / 2 - 0.03), { paint: false });
  },
  desk: (b) => {
    const bot = b.y - b.h / 2;
    addMesh(B(b.w, 0.06, b.d), MAT.woodDark, b.x, bot + b.h - 0.03, b.z);
    addMesh(B(0.06, b.h - 0.06, b.d), MAT.woodDark, b.x - b.w / 2 + 0.03, bot + (b.h - 0.06) / 2, b.z, { paint: false });
    addMesh(B(b.w * 0.35, b.h - 0.06, b.d), MAT.woodDark, b.x + b.w / 2 - b.w * 0.175, bot + (b.h - 0.06) / 2, b.z, { paint: false });
    addMesh(new THREE.BoxGeometry(0.35, 0.25, 0.04), screenMat, b.x - b.w * 0.15, bot + b.h + 0.13, b.z, { paint: false }); // lamp/laptop glow
    addMesh(new THREE.CylinderGeometry(0.1, 0.12, 0.35, 10), MAT.gold, b.x + b.w * 0.3, bot + b.h + 0.17, b.z, { paint: false });
  },
  bed: (b) => {
    const bot = b.y - b.h / 2;
    const g = group(b.x, bot, b.z, YAW[b.head || 'n'] + Math.PI);
    const alongZ = b.head === 'n' || b.head === 's' || !b.head;
    const W = alongZ ? b.w : b.d, L = alongZ ? b.d : b.w; // local: width along x, length along z, head at +z
    const blanket = [MAT.fabricRed, MAT.fabric, MAT.fabricCream][Math.floor(rnd() * 3)];
    addMesh(B(W, 0.3, L), MAT.woodDark, 0, 0.15, 0, { parent: g });
    addMesh(B(W - 0.1, 0.22, L - 0.1), MAT.fabricCream, 0, 0.41, 0, { parent: g, paint: false });
    addMesh(B(W, 0.08, L * 0.65), blanket, 0, 0.55, -L * 0.17, { parent: g });
    const pillows = W > 1.6 ? [-W / 4, W / 4] : [0];
    for (const px of pillows) addMesh(B(W / pillows.length - 0.2, 0.14, 0.45), MAT.ceramic, px, 0.58, L / 2 - 0.35, { parent: g, paint: false });
    addMesh(B(W + 0.1, b.h + 0.6, 0.12), MAT.woodDark, 0, (b.h + 0.6) / 2, L / 2 + 0.03, { parent: g, paint: false });
  },
  wardrobe: (b) => {
    addMesh(boxGeo(b.w, b.h, b.d, 2), MAT[b.mat] || MAT.woodDark, b.x, b.y, b.z);
    const front = outwardYaw(b);
    const fx = -Math.sin(front), fz = -Math.cos(front); // points into the room
    const across = Math.abs(fx) > 0.5 ? 'z' : 'x';
    const W = across === 'x' ? b.w : b.d, D = across === 'x' ? b.d : b.w;
    const px = b.x + fx * (D / 2 + 0.01), pz = b.z + fz * (D / 2 + 0.01);
    for (const s of [-1, 1]) {
      const k = across === 'x' ? B(0.04, 0.12, 0.04) : B(0.04, 0.12, 0.04);
      addMesh(k, MAT.gold, px + (across === 'x' ? s * 0.06 : 0), b.y + 0.1, pz + (across === 'z' ? s * 0.06 : 0), { paint: false, cast: false });
    }
    const line = across === 'x' ? B(0.02, b.h * 0.9, 0.02) : B(0.02, b.h * 0.9, 0.02);
    addMesh(line, blackMat, px, b.y, pz, { paint: false, cast: false });
    void W;
  },
  bookshelf: (b) => {
    const alongX = b.w >= b.d;
    addMesh(boxGeo(b.w, b.h, b.d, 2), alongX ? [MAT.woodDark, MAT.woodDark, MAT.woodDark, MAT.woodDark, MAT.books, MAT.books] : [MAT.books, MAT.books, MAT.woodDark, MAT.woodDark, MAT.woodDark, MAT.woodDark], b.x, b.y, b.z);
    addMesh(alongX ? B(b.w + 0.1, 0.08, b.d + 0.1) : B(b.w + 0.1, 0.08, b.d + 0.1), MAT.woodDark, b.x, b.y + b.h / 2 + 0.04, b.z, { paint: false });
  },
  piano: (b) => {
    const bot = b.y - b.h / 2;
    addMesh(B(b.w, b.h * 0.55, b.d), MAT.pianoBlack, b.x, bot + b.h * 0.6, b.z);
    const lid = addMesh(B(b.w, 0.04, b.d), MAT.pianoBlack, b.x, bot + b.h + 0.25, b.z + 0.1, { paint: false });
    lid.rotation.x = -0.45;
    addMesh(B(b.w * 0.9, 0.04, 0.22), whiteKeys, b.x, bot + b.h * 0.62, b.z - b.d / 2 - 0.1, { paint: false });
    for (let i = 0; i < 18; i++) addMesh(B(0.025, 0.03, 0.12), blackMat, b.x - b.w * 0.42 + i * (b.w * 0.84 / 17), bot + b.h * 0.65, b.z - b.d / 2 - 0.05, { paint: false, cast: false });
    for (const [sx, sz] of [[-1, -1], [1, -1], [0, 1]]) addMesh(new THREE.CylinderGeometry(0.05, 0.05, b.h * 0.35, 8), MAT.pianoBlack, b.x + sx * (b.w / 2 - 0.15), bot + b.h * 0.17, b.z + sz * (b.d / 2 - 0.15), { paint: false });
  },
  fridge: (b) => {
    addMesh(boxGeo(b.w, b.h, b.d, 2), MAT.fridgeWhite, b.x, b.y, b.z);
    const f = outwardYaw(b), fx = -Math.sin(f), fz = -Math.cos(f);
    const D = Math.abs(fx) > 0.5 ? b.w : b.d;
    addMesh(B(0.05, b.h * 0.5, 0.05), chromeMat, b.x + fx * (D / 2 + 0.04) + (Math.abs(fz) > 0.5 ? 0.3 : 0), b.y + 0.1, b.z + fz * (D / 2 + 0.04) + (Math.abs(fx) > 0.5 ? 0.3 : 0), { paint: false });
    addMesh(Math.abs(fx) > 0.5 ? B(0.02, 0.02, b.d) : B(b.w, 0.02, 0.02), blackMat, b.x + fx * (D / 2 + 0.01), b.y + b.h * 0.2, b.z + fz * (D / 2 + 0.01), { paint: false, cast: false });
  },
  counter: (b) => {
    const body = MAT[b.mat] === MAT.marble ? MAT.ceramic : MAT[b.mat] || MAT.woodLight;
    addMesh(boxGeo(b.w, b.h - 0.05, b.d, 2), body, b.x, b.y - 0.025, b.z);
    addMesh(B(b.w + 0.04, 0.05, b.d + 0.04), MAT.marble, b.x, b.y + b.h / 2 - 0.025, b.z, { paint: false });
  },
  fireplace: (b) => {
    addMesh(boxGeo(b.w, b.h, b.d, 2), MAT.brickdark, b.x, b.y, b.z);
    const bot = b.y - b.h / 2, fx = b.x < 0 ? 1 : -1;
    addMesh(B(0.05, 1.0, b.d * 0.55), blackMat, b.x + fx * (b.w / 2 + 0.01), bot + 0.6, b.z, { paint: false, cast: false });
    addMesh(new THREE.ConeGeometry(0.25, 0.6, 8), fireMat, b.x + fx * (b.w / 2 - 0.2), bot + 0.4, b.z, { paint: false, cast: false });
    addMesh(B(b.w + 0.3, 0.12, b.d + 0.3), MAT.marble, b.x + fx * 0.1, bot + 1.35, b.z, { paint: false });
    const glow = new THREE.PointLight(0xff7a30, 6, 6, 1.6); glow.position.set(b.x + fx * 1, bot + 0.6, b.z); root.add(glow);
  },
  statue: (b) => {
    const bot = b.y - b.h / 2;
    addMesh(B(b.w, b.h * 0.45, b.d), MAT.marble, b.x, bot + b.h * 0.225, b.z);
    addMesh(new THREE.CylinderGeometry(b.w * 0.22, b.w * 0.3, b.h * 0.35, 12), MAT.marble, b.x, bot + b.h * 0.62, b.z, { paint: false });
    addMesh(new THREE.SphereGeometry(b.w * 0.18, 14, 10), MAT.marble, b.x, bot + b.h * 0.88, b.z, { paint: false });
    for (const s of [-1, 1]) addMesh(new THREE.CylinderGeometry(0.05, 0.05, b.h * 0.3, 8), MAT.marble, b.x + s * b.w * 0.3, bot + b.h * 0.62, b.z, { paint: false }).rotation.z = s * 0.3;
  },
  plant: (b) => {
    const bot = b.y - b.h / 2;
    addMesh(new THREE.CylinderGeometry(b.w * 0.5, b.w * 0.38, 0.5, 14), MAT.terracotta, b.x, bot + 0.25, b.z);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const leaf = addMesh(new THREE.ConeGeometry(0.12, b.h * 0.8, 5), MAT.leaves, b.x + Math.cos(a) * 0.12, bot + 0.5 + b.h * 0.35, b.z + Math.sin(a) * 0.12);
      leaf.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
    }
  },
  bathtub: (b) => {
    addMesh(boxGeo(b.w, b.h, b.d, 2), MAT.ceramic, b.x, b.y, b.z);
    addMesh(B(b.w - 0.16, 0.02, b.d - 0.16), waterMat, b.x, b.y + b.h / 2 - 0.08, b.z, { paint: false, cast: false });
    addMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), chromeMat, b.x - b.w / 2 + 0.12, b.y + b.h / 2 + 0.15, b.z, { paint: false });
  },
  toilet: (b) => {
    addMesh(new THREE.CylinderGeometry(b.w * 0.45, b.w * 0.35, b.h * 0.55, 14), MAT.ceramic, b.x, b.y - b.h * 0.22, b.z);
    addMesh(B(b.w, b.h * 0.5, 0.2), MAT.ceramic, b.x, b.y + b.h * 0.2, b.z - b.d / 2 + 0.1, { paint: false });
  },
  pooltable: (b) => {
    const bot = b.y - b.h / 2;
    addMesh(B(b.w, 0.14, b.d), MAT.woodDark, b.x, bot + b.h - 0.07, b.z);
    addMesh(B(b.w - 0.2, 0.02, b.d - 0.2), MAT[b.mat] || MAT.felt, b.x, bot + b.h + 0.01, b.z, { paint: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addMesh(B(0.14, b.h - 0.14, 0.14), MAT.woodDark, b.x + sx * (b.w / 2 - 0.15), bot + (b.h - 0.14) / 2, b.z + sz * (b.d / 2 - 0.15), { paint: false });
    for (let i = 0; i < 6; i++) addMesh(new THREE.SphereGeometry(0.03, 8, 6), std({ color: new THREE.Color().setHSL(i / 6, 0.8, 0.5) }), b.x - 0.3 + i * 0.12, bot + b.h + 0.04, b.z + (i % 2) * 0.1, { paint: false, cast: false });
  },
  arcade: (b) => {
    const g = group(b.x, b.y - b.h / 2, b.z, outwardYaw(b));
    const hue = rnd();
    const body = tempMat({ color: new THREE.Color().setHSL(hue, 0.6, 0.25), roughness: 0.5 });
    addMesh(B(b.w, b.h, b.d), body, 0, b.h / 2, 0, { parent: g });
    const scr = addMesh(B(b.w * 0.75, 0.5, 0.03), tempMat({ color: 0x111111, emissive: new THREE.Color().setHSL((hue + 0.5) % 1, 0.9, 0.5), emissiveIntensity: 1.6 }), 0, 1.25, -b.d / 2 - 0.01, { parent: g, paint: false });
    scr.rotation.x = 0.2;
    addMesh(B(b.w, 0.22, 0.05), tempMat({ color: 0xffffff, emissive: new THREE.Color().setHSL(hue, 1, 0.55), emissiveIntensity: 2 }), 0, b.h - 0.15, -b.d / 2 - 0.02, { parent: g, paint: false });
    addMesh(B(b.w * 0.8, 0.06, 0.25), blackMat, 0, 0.95, -b.d / 2 - 0.1, { parent: g, paint: false });
  },
  bench: (b) => {
    const alongX = b.w >= b.d, L = alongX ? b.w : b.d, D = alongX ? b.d : b.w;
    const g = group(b.x, b.y - b.h / 2, b.z, alongX ? 0 : Math.PI / 2);
    for (let i = 0; i < 3; i++) addMesh(B(L, 0.04, D / 3 - 0.03), MAT.woodLight, 0, b.h, -D / 2 + (i + 0.5) * (D / 3), { parent: g });
    for (const sx of [-1, 1]) addMesh(B(0.06, b.h, D), MAT.steel, sx * (L / 2 - 0.15), b.h / 2, 0, { parent: g, paint: false });
    addMesh(B(L, 0.35, 0.04), MAT.woodLight, 0, b.h + 0.3, D / 2, { parent: g, paint: false });
  },
  tower: (b) => buildTower(b),
  cityedge: (b) => buildTower(b),
  fountain: (b) => {
    const bot = b.y - b.h / 2;
    for (const [x, z, w, d] of [[0, -b.d / 2 + 0.2, b.w, 0.4], [0, b.d / 2 - 0.2, b.w, 0.4], [-b.w / 2 + 0.2, 0, 0.4, b.d - 0.8], [b.w / 2 - 0.2, 0, 0.4, b.d - 0.8]]) {
      addMesh(boxGeo(w, b.h, d, 1), MAT.concrete2, b.x + x, b.y, b.z + z);
    }
    addMesh(B(b.w - 0.8, b.h * 0.5, b.d - 0.8), MAT.concrete2, b.x, bot + b.h * 0.25, b.z, { paint: false });
    addMesh(B(b.w - 0.8, 0.02, b.d - 0.8), waterMat, b.x, bot + b.h * 0.7, b.z, { paint: false, cast: false });
  },
  dumpster: (b) => {
    addMesh(boxGeo(b.w, b.h - 0.1, b.d, 1), MAT.dumpster, b.x, b.y - 0.05, b.z);
    const lid = addMesh(B(b.w + 0.05, 0.06, b.d + 0.05), blackMat, b.x, b.y + b.h / 2 - 0.02, b.z, { paint: false });
    lid.rotation.x = 0.08;
    for (const sx of [-1, 1]) addMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), blackMat, b.x + sx * (b.w / 2 - 0.2), b.y - b.h / 2 + 0.04, b.z, { paint: false });
  },
  kiosk: (b) => {
    addMesh(boxGeo(b.w, b.h, b.d, 1), MAT[b.mat] || MAT.canopyWhite, b.x, b.y, b.z);
    addMesh(B(b.w + 0.3, 0.08, b.d + 0.3), MAT.steel, b.x, b.y + b.h / 2 + 0.04, b.z, { paint: false });
  },
  pump: (b) => {
    addMesh(B(b.w, b.h, b.d), MAT.plasticRed, b.x, b.y, b.z);
    addMesh(B(b.w * 0.7, 0.3, 0.03), screenMat, b.x, b.y + b.h * 0.25, b.z - b.d / 2 - 0.01, { paint: false });
    addMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), blackMat, b.x + b.w / 2 + 0.05, b.y, b.z, { paint: false });
  },
  busstop: (b) => {
    const bot = b.y - b.h / 2;
    addMesh(B(b.w, 0.1, b.d), MAT.steel, b.x, bot + b.h - 0.05, b.z);
    addMesh(B(b.w, b.h - 0.1, 0.04), clearGlass, b.x, bot + (b.h - 0.1) / 2, b.z + b.d / 2 - 0.05, { paint: false, cast: false });
    for (const sx of [-1, 1]) addMesh(B(0.08, b.h, b.d), MAT.steel, b.x + sx * (b.w / 2 - 0.04), bot + b.h / 2, b.z, { paint: false });
    addMesh(B(b.w * 0.7, 0.06, 0.4), MAT.woodLight, b.x, bot + 0.45, b.z + b.d / 2 - 0.3, { paint: false });
    addMesh(B(1, 1.5, 0.05), tempMat({ color: 0xffffff, emissive: 0xfff3d8, emissiveIntensity: 1.2 }), b.x + b.w / 2 - 0.7, bot + 1.3, b.z + b.d / 2 - 0.08, { paint: false });
  },
  canopy: (b) => {
    addMesh(B(b.w, b.h, b.d), MAT.canopyWhite, b.x, b.y, b.z);
    addMesh(B(b.w + 0.05, b.h * 0.6, b.d + 0.05), MAT.plasticRed, b.x, b.y - b.h * 0.1, b.z, { paint: false });
    for (let x = -b.w / 2 + 1.5; x < b.w / 2; x += 3) for (let z = -b.d / 2 + 2; z < b.d / 2; z += 4) addMesh(B(1, 0.04, 0.5), bulbMat, b.x + x, b.y - b.h / 2 - 0.02, b.z + z, { paint: false, cast: false });
  },
  scaffold: (b) => {
    addMesh(boxGeo(b.w, b.h, b.d, 1), MAT.metal, b.x, b.y, b.z);
    const top = b.y + b.h / 2;
    for (const [x, z, w, d] of [[0, -b.d / 2, b.w, 0.05], [0, b.d / 2, b.w, 0.05]]) addMesh(B(w, 0.05, d), MAT.hazard, b.x + x, top + 1.0, b.z + z, { paint: false, cast: false });
  },
  pipe: (b) => {
    const alongX = b.w >= b.d, L = alongX ? b.w : b.d;
    const m = addMesh(new THREE.CylinderGeometry(b.h / 2, b.h / 2, L, 16, 1, true), MAT.steel, b.x, b.y, b.z);
    m.rotation[alongX ? 'z' : 'x'] = Math.PI / 2;
  },
  fence: (b) => {
    const alongX = b.w >= b.d, L = alongX ? b.w : b.d;
    const geo = new THREE.PlaneGeometry(L, b.h);
    geo.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? b.h : L) / 0.3; });
    const m = addMesh(geo, chainMat, b.x, b.y, b.z, { paint: false });
    if (!alongX) m.rotation.y = Math.PI / 2;
    for (let o = -L / 2; o <= L / 2 + 0.01; o += 2.4) addMesh(new THREE.CylinderGeometry(0.04, 0.04, b.h, 6), MAT.steel, b.x + (alongX ? o : 0), b.y, b.z + (alongX ? 0 : o), { paint: false });
    addMesh(alongX ? new THREE.CylinderGeometry(0.03, 0.03, L, 6) : new THREE.CylinderGeometry(0.03, 0.03, L, 6), MAT.steel, b.x, b.y + b.h / 2, b.z, { paint: false }).rotation[alongX ? 'z' : 'x'] = Math.PI / 2;
  },
};

function buildTower(b) {
  const key = ['towerA', 'towerB', 'towerC'][b.style ?? (Math.abs(Math.round(b.x + b.z)) % 3)];
  const night = currentMap.theme.sky === 'night';
  const mat = night ? MAT[key] : MAT.concrete2;
  addMesh(boxGeo(b.w, b.h, b.d, 8), mat, b.x, b.y, b.z, { cast: b.kind !== 'cityedge' });
  if (b.kind === 'tower') {
    addMesh(B(b.w + 0.4, 0.5, b.d + 0.4), MAT.concrete2, b.x, b.y + b.h / 2 + 0.25, b.z, { paint: false });
    addMesh(B(b.w + 0.6, 0.8, b.d + 0.6), MAT.concrete2, b.x, b.y - b.h / 2 + 0.4, b.z, { paint: false }); // plinth
    if (night) {
      const beacon = addMesh(new THREE.SphereGeometry(0.25, 8, 6), redLight, b.x, b.y + b.h / 2 + 1.2, b.z, { paint: false, cast: false });
      addMesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), MAT.steel, b.x, b.y + b.h / 2 + 0.6, b.z, { paint: false });
      void beacon;
    }
  }
}

function buildCar(b, isBus) {
  const alongX = b.w > b.d;
  const g = group(b.x, 0, b.z, alongX ? 0 : Math.PI / 2);
  const L = Math.max(b.w, b.d), W = Math.min(b.w, b.d);
  const color = b.color ?? 0x8a8f94;
  const key = `car${color.toString(16)}`;
  const paint = MAT[key] || paintMat(key, { color, roughness: 0.25, metalness: 0.65 });
  if (isBus) {
    addMesh(B(L, b.h - 0.5, W), paint, 0, 0.45 + (b.h - 0.5) / 2, 0, { parent: g });
    addMesh(B(L * 0.94, 0.9, W + 0.02), glassMat, 0, b.h - 0.7, 0, { parent: g, paint: false });
    addMesh(B(L, 0.12, W), MAT.steel, 0, b.h - 0.2, 0, { parent: g, paint: false });
    addMesh(B(0.03, 0.4, W * 0.8), tempMat({ color: 0x111, emissive: 0xffa020, emissiveIntensity: 2 }), L / 2 + 0.01, b.h - 0.35, 0, { parent: g, paint: false });
  } else {
    addMesh(B(L, 0.62, W), paint, 0, 0.6, 0, { parent: g });
    addMesh(B(L * 0.18, 0.12, W * 0.96), paint, L * 0.32, 0.95, 0, { parent: g, paint: false }); // hood bulge
    addMesh(B(L * 0.5, 0.55, W * 0.86), paint, -L * 0.06, 1.18, 0, { parent: g, paint: false });
    const ws = addMesh(B(0.04, 0.5, W * 0.82), glassMat, L * 0.2, 1.14, 0, { parent: g, paint: false }); ws.rotation.z = 0.55;
    const rw = addMesh(B(0.04, 0.48, W * 0.82), glassMat, -L * 0.31, 1.14, 0, { parent: g, paint: false }); rw.rotation.z = -0.5;
    for (const s of [-1, 1]) addMesh(B(L * 0.42, 0.36, 0.02), glassMat, -L * 0.06, 1.2, s * (W * 0.43 + 0.01), { parent: g, paint: false });
    addMesh(B(L * 0.52, 0.05, W * 0.84), paint, -L * 0.06, 1.47, 0, { parent: g, paint: false });
    for (const s of [-1, 1]) addMesh(B(0.12, 0.08, 0.06), paint, L * 0.12, 1.0, s * (W / 2 + 0.03), { parent: g, paint: false }); // mirrors
    addMesh(B(0.06, 0.18, W * 0.95), chromeMat, L / 2 + 0.02, 0.45, 0, { parent: g, paint: false }); // bumpers
    addMesh(B(0.06, 0.18, W * 0.95), chromeMat, -L / 2 - 0.02, 0.45, 0, { parent: g, paint: false });
    addMesh(B(0.03, 0.12, W * 0.4), blackMat, L / 2 + 0.03, 0.68, 0, { parent: g, paint: false }); // grille
  }
  const wheelZ = W / 2 - 0.08;
  const wx = isBus ? [-L * 0.36, L * 0.36] : [-L * 0.32, L * 0.32];
  for (const x of wx) for (const s of [-1, 1]) {
    const wheel = addMesh(new THREE.CylinderGeometry(isBus ? 0.5 : 0.36, isBus ? 0.5 : 0.36, 0.26, 20), tireMat, x, isBus ? 0.5 : 0.36, s * wheelZ, { parent: g, paint: false });
    wheel.rotation.x = Math.PI / 2;
    const hub = addMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12), chromeMat, x, isBus ? 0.5 : 0.36, s * wheelZ, { parent: g, paint: false });
    hub.rotation.x = Math.PI / 2;
  }
  const night = currentMap.theme.sky === 'night';
  const head = tempMat({ color: 0xfff6d0, emissive: 0xfff2c0, emissiveIntensity: night ? 2.5 : 0.6 });
  const tail = tempMat({ color: 0xaa1010, emissive: 0xaa0000, emissiveIntensity: night ? 2 : 0.6 });
  for (const s of [-1, 1]) {
    addMesh(B(0.05, 0.14, 0.34), head, L / 2 + 0.01, isBus ? 0.8 : 0.75, s * (W / 2 - 0.3), { parent: g, paint: false, cast: false });
    addMesh(B(0.05, 0.14, 0.34), tail, -L / 2 - 0.01, isBus ? 0.8 : 0.75, s * (W / 2 - 0.3), { parent: g, paint: false, cast: false });
  }
}

function buildFoodTruck(b) {
  const alongX = b.w >= b.d;
  const g = group(b.x, 0, b.z, alongX ? 0 : Math.PI / 2);
  const L = Math.max(b.w, b.d), W = Math.min(b.w, b.d);
  const paint = tempMat({ color: b.color, roughness: 0.35, metalness: 0.4 });
  addMesh(B(L * 0.7, b.h - 0.5, W), paint, -L * 0.15, 0.5 + (b.h - 0.5) / 2, 0, { parent: g });
  addMesh(B(L * 0.3, 1.6, W), paint, L * 0.35, 1.3, 0, { parent: g });
  addMesh(B(0.04, 0.6, W * 0.85), glassMat, L / 2 + 0.01, 1.6, 0, { parent: g, paint: false });
  addMesh(B(L * 0.45, 0.9, 0.04), tempMat({ color: 0x222, emissive: 0xffd080, emissiveIntensity: 1.5 }), -L * 0.15, 1.9, -W / 2 - 0.01, { parent: g, paint: false });
  const awn = addMesh(B(L * 0.5, 0.05, 0.9), MAT.hazard, -L * 0.15, 2.5, -W / 2 - 0.4, { parent: g, paint: false }); awn.rotation.x = 0.25;
  for (const x of [-L * 0.32, L * 0.32]) for (const s of [-1, 1]) {
    const wheel = addMesh(new THREE.CylinderGeometry(0.4, 0.4, 0.26, 18), tireMat, x, 0.4, s * (W / 2 - 0.1), { parent: g, paint: false });
    wheel.rotation.x = Math.PI / 2;
  }
}

function buildTree(b) {
  const g = group(b.x, b.y - b.h / 2, b.z);
  const s = 0.85 + rnd() * 0.4;
  addMesh(new THREE.CylinderGeometry(0.16 * s, 0.3 * s, 3.2, 10), MAT.bark, 0, 1.6, 0, { parent: g });
  for (const a of [0.6, 2.4, 4.2]) {
    const br = addMesh(new THREE.CylinderGeometry(0.05, 0.09, 1.2, 6), MAT.bark, Math.cos(a) * 0.35, 2.7, Math.sin(a) * 0.35, { parent: g, paint: false });
    br.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
  }
  const blobs = [[0, 3.7, 0, 1.6], [0.9, 3.2, 0.3, 1.1], [-0.8, 3.3, -0.4, 1.2], [0.2, 4.6, -0.2, 1.1], [-0.3, 3.1, 0.9, 1.0], [0.5, 4.1, 0.8, 0.9]];
  const night = currentMap.theme.sky === 'night';
  const leafMat = night ? MAT.leaves : MAT.leaves;
  for (const [x, y, z, r] of blobs) {
    const leaf = addMesh(new THREE.IcosahedronGeometry(r * s, 1), leafMat, x * s, y * s, z * s, { parent: g });
    leaf.rotation.set(rnd() * 3, rnd() * 3, 0);
    leaf.scale.y = 0.85;
  }
}

function buildWaterTank(b) {
  const r = b.w / 2;
  const mat = MAT.watertank || paintMat('watertank', { map: TEX.rust, color: 0xdde4e8, roughness: 0.5, metalness: 0.4 });
  addMesh(new THREE.CylinderGeometry(r, r, b.h, 24), mat, b.x, b.y, b.z);
  addMesh(new THREE.ConeGeometry(r * 1.05, 1.1, 24), MAT.metal, b.x, b.y + b.h / 2 + 0.55, b.z);
  for (const dy of [-1, 0, 1]) addMesh(new THREE.TorusGeometry(r + 0.02, 0.04, 6, 32), MAT.steel, b.x, b.y + dy, b.z, { paint: false }).rotation.x = Math.PI / 2;
}

function buildTrampoline(b) {
  const g = group(b.x, b.y - b.h / 2, b.z);
  const frameM = MAT.trampFrame || (MAT.trampFrame = std({ color: 0x1f8fff, roughness: 0.4, metalness: 0.3 }));
  const padM = MAT.trampPad || (MAT.trampPad = std({ color: 0x1565c0, roughness: 0.8 }));
  const matM = MAT.trampMat || (MAT.trampMat = std({ color: 0x111111, roughness: 0.9 }));
  const mat = addMesh(new THREE.BoxGeometry(b.w - 0.5, 0.04, b.d - 0.5), matM, 0, b.h - 0.02, 0, { parent: g, paint: false });
  for (const [x, z, w, d] of [[0, -b.d / 2 + 0.15, b.w, 0.3], [0, b.d / 2 - 0.15, b.w, 0.3], [-b.w / 2 + 0.15, 0, 0.3, b.d - 0.6], [b.w / 2 - 0.15, 0, 0.3, b.d - 0.6]]) {
    addMesh(new THREE.BoxGeometry(w, 0.1, d), padM, x, b.h - 0.04, z, { parent: g, paint: false });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addMesh(new THREE.CylinderGeometry(0.05, 0.05, b.h, 6), frameM, sx * (b.w / 2 - 0.15), b.h / 2, sz * (b.d / 2 - 0.15), { parent: g, paint: false });
  trampolines.push({ g, b, mat });
}

// =====================================================================
//  Decor (no collision)
// =====================================================================
function neonTexture(text, color) {
  return canvasTex(512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = 'bold 96px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = hex(color); g.shadowBlur = 30; g.fillStyle = hex(color);
    g.fillText(text, w / 2, h / 2); g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = 0.7; g.fillText(text, w / 2, h / 2);
  }, 128);
}
const DECOR = {
  lamp: (d) => {
    addMesh(new THREE.CylinderGeometry(0.07, 0.11, 5.2, 8), MAT.steel, d.x, 2.6, d.z, { paint: false });
    addMesh(B(0.9, 0.08, 0.12), MAT.steel, d.x + 0.4, 5.15, d.z, { paint: false });
    addMesh(B(0.4, 0.12, 0.25), bulbMat, d.x + 0.8, 5.08, d.z, { paint: false, cast: false });
  },
  streetlamp: (d, night) => {
    addMesh(new THREE.CylinderGeometry(0.08, 0.13, 6.5, 8), MAT.steel, d.x, 3.25, d.z, { paint: false });
    const dir = Math.abs(d.x) > Math.abs(d.z) ? [-Math.sign(d.x), 0] : [0, -Math.sign(d.z)];
    addMesh(B(dir[0] ? 1.4 : 0.1, 0.1, dir[1] ? 1.4 : 0.1), MAT.steel, d.x + dir[0] * 0.7, 6.45, d.z + dir[1] * 0.7, { paint: false });
    addMesh(B(0.5, 0.12, 0.3), night ? bulbMat : MAT.steel, d.x + dir[0] * 1.3, 6.35, d.z + dir[1] * 1.3, { paint: false, cast: false });
    if (night) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 6.2, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }));
      cone.position.set(d.x + dir[0] * 1.3, 3.2, d.z + dir[1] * 1.3); root.add(cone); tempMats.push(cone.material);
    }
  },
  trafficlight: (d) => {
    addMesh(new THREE.CylinderGeometry(0.07, 0.09, 3.6, 8), MAT.steel, d.x, 1.8, d.z, { paint: false });
    addMesh(B(0.32, 0.9, 0.32), blackMat, d.x, 3.9, d.z, { paint: false });
    const lit = (Math.round(d.x + d.z) % 2) ? redLight : greenLight;
    for (const [dy, m] of [[0.25, (lit === redLight) ? redLight : blackMat], [-0.25, (lit === greenLight) ? greenLight : blackMat]]) {
      for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) addMesh(new THREE.SphereGeometry(0.09, 10, 8), m, d.x + nx * 0.17, 3.9 + dy, d.z + nz * 0.17, { paint: false, cast: false });
    }
  },
  barrier: (d) => {
    addMesh(B(1.6, 0.25, 0.1), MAT.hazard, d.x, 0.85, d.z, { paint: false });
    for (const s of [-1, 1]) addMesh(B(0.08, 0.95, 0.4), MAT.steel, d.x + s * 0.7, 0.47, d.z, { paint: false });
  },
  hoop: (d) => {
    addMesh(new THREE.CylinderGeometry(0.07, 0.07, 3.3, 8), MAT.steel, d.x, 1.65, d.z - d.dir * 0.9, { paint: false });
    addMesh(B(1.8, 1.05, 0.06), tempMat({ color: 0xffffff, roughness: 0.4, transparent: true, opacity: 0.85 }), d.x, 3.3, d.z - d.dir * 0.4, { paint: false });
    addMesh(new THREE.TorusGeometry(0.23, 0.02, 6, 20), tempMat({ color: 0xff5a1a, metalness: 0.5 }), d.x, 3.05, d.z, { paint: false }).rotation.x = Math.PI / 2;
  },
  neon: (d) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: neonTexture(d.text, d.color), transparent: true, depthWrite: false, toneMapped: false }));
    m.position.set(d.x, d.y, d.z);
    m.rotation.y = Math.atan2(d.nx, d.nz);
    root.add(m); tempMats.push(m.material);
    const glow = new THREE.PointLight(d.color, 8, 7, 1.8); glow.position.set(d.x + d.nx * 0.8, d.y, d.z + d.nz * 0.8); root.add(glow);
  },
  painting: (d) => {
    const g = group(d.x + d.nx * 0.02, d.y, d.z + d.nz * 0.02, Math.atan2(d.nx, d.nz));
    addMesh(B(d.w + 0.16, d.h + 0.16, 0.05), MAT.gold, 0, 0, 0, { parent: g, paint: false, cast: false });
    addMesh(new THREE.PlaneGeometry(d.w, d.h), tempMat({ map: TEX.painting[Math.floor(rnd() * 4)], roughness: 0.7 }), 0, 0, 0.03, { parent: g, paint: false, cast: false });
  },
  chandelier: (d) => {
    addMesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4), MAT.gold, d.x, d.y + 0.25, d.z, { paint: false, cast: false });
    addMesh(new THREE.TorusGeometry(0.45, 0.04, 8, 24), MAT.gold, d.x, d.y - 0.1, d.z, { paint: false, cast: false }).rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      addMesh(new THREE.SphereGeometry(0.07, 8, 6), bulbMat, d.x + Math.cos(a) * 0.45, d.y - 0.02, d.z + Math.sin(a) * 0.45, { paint: false, cast: false });
    }
    addMesh(new THREE.SphereGeometry(0.12, 10, 8), clearGlass, d.x, d.y - 0.25, d.z, { paint: false, cast: false });
  },
  globe: (d) => {
    addMesh(new THREE.CylinderGeometry(0.12, 0.18, 0.7, 10), MAT.woodDark, d.x, d.y + 0.35, d.z, { paint: false });
    addMesh(new THREE.SphereGeometry(0.3, 18, 12), tempMat({ color: 0x3a6fa0, roughness: 0.5 }), d.x, d.y + 1.0, d.z, { paint: false });
  },
  frontdoor: (d) => {
    const g = group(d.x, 0, d.z, Math.PI);
    addMesh(B(3.2, 3.6, 0.1), MAT.woodDark, 0, 1.8, 0, { parent: g, paint: false });
    addMesh(B(0.04, 3.4, 0.12), blackMat, 0, 1.75, -0.02, { parent: g, paint: false });
    for (const s of [-1, 1]) addMesh(new THREE.SphereGeometry(0.07, 10, 8), MAT.gold, s * 0.25, 1.4, -0.1, { parent: g, paint: false });
    addMesh(B(3.6, 0.3, 0.2), MAT.marble, 0, 3.75, 0, { parent: g, paint: false });
  },
};

// =====================================================================
//  Launch pads, power-ups, roller shutters
// =====================================================================
function buildPads(map) {
  for (const p of map.pads) {
    const g = group(p.x, (p.y || 0) + 0.04, p.z, Math.atan2(-p.dx, -p.dz));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.08, 32), [
      MAT.steel, MAT.padTop || (MAT.padTop = std({ map: TEX.pad, emissive: 0xff6a00, emissiveMap: TEX.pad, emissiveIntensity: 0.9 })), MAT.steel,
    ]);
    top.receiveShadow = true;
    g.add(top);
  }
}
function iconTexture(type) {
  return canvasTex(128, (g, s) => {
    const col = hex(POWERUP_TYPES[type].color);
    const grd = g.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
    grd.addColorStop(0, col); grd.addColorStop(0.55, `${col}aa`); grd.addColorStop(1, `${col}00`);
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    g.fillStyle = '#fff'; g.font = 'bold 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText({ speed: '⚡', jump: '⬆', shield: '⛨' }[type], s / 2, s / 2 + 4);
  });
}
const ICONS = { speed: iconTexture('speed'), jump: iconTexture('jump'), shield: iconTexture('shield') };
const gemMats = Object.fromEntries(Object.entries(POWERUP_TYPES).map(([k, t]) => [k, std({ color: t.color, emissive: t.color, emissiveIntensity: 1.2, roughness: 0.2, metalness: 0.3 })]));
const ringMats = Object.fromEntries(Object.entries(POWERUP_TYPES).map(([k, t]) => [k, new THREE.MeshBasicMaterial({ color: t.color })]));
function buildPickups(map) {
  for (const p of map.pickups) {
    const g = group(p.x, p.y, p.z);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), gemMats[p.type]);
    gem.position.y = 1.0; gem.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 8, 32), ringMats[p.type]);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.05;
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: ICONS[p.type], depthWrite: false }));
    tempMats.push(icon.material);
    icon.position.y = 1.0; icon.scale.set(1.1, 1.1, 1);
    g.add(gem, ring, icon);
    g.userData = { gem, icon, phase: p.id * 0.7 };
    pickupMeshes.push(g);
  }
}
function buildShutters(map) {
  const mat = MAT.shutter || (MAT.shutter = std({ map: TEX.corrugatedWall, color: 0xb9c2c6, roughness: 0.45, metalness: 0.5 }));
  for (const gt of map.gates) {
    const geo = gt.alongX ? boxGeo(gt.w, gt.h, 0.12, 1.5) : boxGeo(0.12, gt.h, gt.w, 1.5);
    geo.translate(0, -gt.h / 2, 0); // pivot at the top so it rolls up
    const m = new THREE.Mesh(geo, mat);
    m.position.set(gt.x, gt.h, gt.z);
    m.castShadow = m.receiveShadow = true;
    m.visible = false;
    root.add(m);
    shutters.push({ m, open: 1 });
  }
  shutterTarget = 1;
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
