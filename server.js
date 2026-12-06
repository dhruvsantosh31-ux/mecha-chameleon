// Mecha Chameleon — game server.
// Serves the web client and runs lobbies + matches over WebSockets.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  MAPS, MAP_IDS, getMap, hasLineOfSight, bodyBlocked, POWERUP_TYPES, POWERUP_RESPAWN_MS,
  ABILITIES, DECOY, SMOKE, PULSE, EMOTES, KILL_EMOTES, EMOTE_MS,
} from './shared/maps.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = process.env.LEADERBOARD_FILE || path.join(__dirname, 'data', 'leaderboard.json');

// ---------------- Tunables ----------------
export const CONFIG = {
  maxPlayers: 8,
  minPlayers: 2,
  hideSeconds: Number(process.env.HIDE_SECONDS) || 25, // survivors get 20–30 s to hide
  roundSecondsOptions: [180, 240, 300], // 3–5 minute rounds
  defaultRoundSeconds: 180,
  tickRate: 20,                 // snapshots per second
  knifeRange: 2.4,              // metres
  knifeCooldownMs: 800,
  knifeConeDot: 0.45,           // how centered the target must be
  camoMax: 12,                  // seconds of camouflage
  camoDrainPerSec: 1,
  camoRegenPerSec: 0.6,
  scanRadius: 22,               // limited-distance detection
  scanCooldownMs: 15000,
  scanRevealMs: 3500,
  endScreenSeconds: 10,
};

// ---------------- Static file server ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
const ROOTS = {
  '/vendor/': path.join(__dirname, 'node_modules', 'three', 'build'),
  '/addons/': path.join(__dirname, 'node_modules', 'three', 'examples', 'jsm'),
  '/shared/': path.join(__dirname, 'shared'),
  '/': path.join(__dirname, 'public'),
};

function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/api/leaderboard') {
    res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(topLeaderboard()));
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  for (const [prefix, root] of Object.entries(ROOTS)) {
    if (!pathname.startsWith(prefix)) continue;
    const file = path.normalize(path.join(root, pathname.slice(prefix.length)));
    if (!file.startsWith(root)) break; // path traversal guard
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(buf);
    });
    return;
  }
  res.writeHead(404); res.end('Not found');
}

// ---------------- Leaderboard (wins / losses by player name) ----------------
let leaderboard = {};
try { leaderboard = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { leaderboard = {}; }
let saveTimer = null;
function recordResult(name, won) {
  const key = name.toLowerCase();
  const row = leaderboard[key] || (leaderboard[key] = { name, wins: 0, losses: 0 });
  row.name = name;
  if (won) row.wins++; else row.losses++;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFile(DATA_FILE, JSON.stringify(leaderboard, null, 2), () => {});
  }, 500);
}
function topLeaderboard(n = 10) {
  return Object.values(leaderboard)
    .sort((a, b) => b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name))
    .slice(0, n);
}

// ---------------- Lobbies ----------------
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid confusion
const lobbies = new Map(); // code -> Lobby

function makeCode() {
  for (;;) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    if (!lobbies.has(code)) return code;
  }
}

let nextId = 1;
const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#20c997', '#f06595'];

function cleanName(raw) {
  const s = String(raw || '').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 16);
  return s || 'Player';
}

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

class Lobby {
  constructor(host) {
    this.code = makeCode();
    this.hostId = host.id;
    this.players = new Map(); // id -> player
    this.state = 'lobby';     // lobby | hiding | hunting | ended
    this.roundSeconds = CONFIG.defaultRoundSeconds;
    this.mapChoice = 'yard'; // a map id or 'random'
    this.map = getMap('yard');
    this.phaseEndsAt = 0;
    this.chameleonId = null;
    this.result = null;
    this.timer = null;
    this.events = []; // one-shot events flushed with the next snapshot
    lobbies.set(this.code, this);
  }

  add(p) {
    p.lobby = this;
    const used = new Set([...this.players.values()].map((q) => q.color));
    p.color = COLORS.find((c) => !used.has(c)) || COLORS[0];
    this.players.set(p.id, p);
    this.broadcastLobby();
  }

  remove(p, reason = 'left') {
    if (!this.players.has(p.id)) return;
    this.players.delete(p.id);
    p.lobby = null;
    if (this.players.size === 0) return this.destroy();
    if (this.hostId === p.id) {
      this.hostId = this.players.keys().next().value; // pass host to the next player
      this.broadcast({ t: 'toast', text: `${this.players.get(this.hostId).name} is now the host` });
    }
    if (this.state === 'hiding' || this.state === 'hunting') {
      this.events.push({ type: 'left', id: p.id, name: p.name, reason });
      if (p.id === this.chameleonId) this.endRound('survivors', `The Mecha Chameleon (${p.name}) left the game`);
      else this.checkWin();
    }
    this.broadcastLobby();
  }

  destroy() {
    clearInterval(this.timer);
    lobbies.delete(this.code);
  }

  lobbyView() {
    return {
      t: 'lobby',
      code: this.code,
      hostId: this.hostId,
      state: this.state,
      roundSeconds: this.roundSeconds,
      mapChoice: this.mapChoice,
      maps: MAP_IDS.map((id) => ({ id, name: MAPS[id].name, blurb: MAPS[id].blurb })),
      maxPlayers: CONFIG.maxPlayers,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color })),
    };
  }

  broadcastLobby() { this.broadcast(this.lobbyView()); }

  broadcast(msg) {
    const s = JSON.stringify(msg);
    for (const p of this.players.values()) if (p.ws.readyState === 1) p.ws.send(s);
  }

  // ---------- Match flow ----------
  start() {
    const list = [...this.players.values()];
    this.map = this.mapChoice === 'random' ? getMap(MAP_IDS[crypto.randomInt(MAP_IDS.length)]) : getMap(this.mapChoice);
    const map = this.map;
    this.chameleonId = list[crypto.randomInt(list.length)].id;
    let si = 0;
    for (const p of list) {
      p.alive = true;
      p.role = p.id === this.chameleonId ? 'chameleon' : 'survivor';
      p.crouch = false;
      p.camo = false;
      p.camoEnergy = CONFIG.camoMax;
      p.lastKnife = 0;
      p.lastScan = -Infinity;
      p.revealUntil = 0;
      p.fx = { speed: 0, jump: 0, shield: 0, slow: 0 };
      p.paint = null;
      p.cd = { decoy: 0, smoke: 0, leap: 0, pulse: 0 }; // time each ability is ready again
      p.lastEmote = 0;
      if (p.role === 'chameleon') {
        const c = map.chameleonSpawn;
        p.pos = { x: c.x, y: c.y, z: c.z };
        p.yaw = c.yaw;
      } else {
        const s = map.survivorSpawns[si++ % map.survivorSpawns.length];
        p.pos = { x: s.x, y: 0, z: s.z };
        p.yaw = 0;
      }
      p.pitch = 0;
    }
    this.result = null;
    this.pickups = map.pickups.map((pk) => ({ ...pk, respawnAt: 0 }));
    this.decoys = [];
    this.decoySeq = 0;
    this.smokes = [];
    this.state = 'hiding';
    this.phaseEndsAt = Date.now() + CONFIG.hideSeconds * 1000;
    for (const p of list) {
      send(p.ws, {
        t: 'start',
        you: p.id,
        mapId: map.id,
        role: p.role,
        chameleonId: this.chameleonId,
        spawn: { ...p.pos, yaw: p.yaw },
        hideSeconds: CONFIG.hideSeconds,
        roundSeconds: this.roundSeconds,
        config: {
          camoMax: CONFIG.camoMax, scanCooldownMs: CONFIG.scanCooldownMs,
          scanRadius: CONFIG.scanRadius, knifeCooldownMs: CONFIG.knifeCooldownMs,
          abilities: Object.fromEntries(Object.entries(ABILITIES).map(([k, a]) => [k, a.cooldownMs])),
        },
      });
    }
    this.broadcastLobby();
    clearInterval(this.timer);
    this.lastTick = Date.now();
    this.timer = setInterval(() => this.tick(), 1000 / CONFIG.tickRate);
  }

  tick() {
    const now = Date.now();
    const dt = (now - this.lastTick) / 1000;
    this.lastTick = now;

    if (this.state === 'hiding' && now >= this.phaseEndsAt) {
      this.state = 'hunting';
      this.phaseEndsAt = now + this.roundSeconds * 1000;
      this.events.push({ type: 'hunt' });
    } else if (this.state === 'hunting' && now >= this.phaseEndsAt) {
      const alive = this.aliveSurvivors().length;
      this.endRound('survivors', `${alive} survivor${alive === 1 ? '' : 's'} made it to the end`);
    } else if (this.state === 'ended' && now >= this.phaseEndsAt) {
      this.backToLobby();
      return;
    }

    if (this.pickups) for (const pk of this.pickups) {
      if (pk.respawnAt && now >= pk.respawnAt) { pk.respawnAt = 0; this.events.push({ type: 'pickupBack', pid: pk.id }); }
    }

    // Camouflage energy is tracked on the server.
    const cham = this.players.get(this.chameleonId);
    if (cham) {
      if (cham.camo && this.state === 'hunting') {
        cham.camoEnergy -= CONFIG.camoDrainPerSec * dt;
        if (cham.camoEnergy <= 0) { cham.camoEnergy = 0; cham.camo = false; }
      } else {
        cham.camoEnergy = Math.min(CONFIG.camoMax, cham.camoEnergy + CONFIG.camoRegenPerSec * dt);
      }
    }

    if (this.state === 'ended') return;
    this.updateDecoys(now, dt);
    this.smokes = this.smokes.filter((sm) => sm.until > now);
    this.sendSnapshots(now);
  }

  sendSnapshots(now) {
    const events = this.events;
    this.events = [];
    const timeLeft = Math.max(0, this.phaseEndsAt - now);
    const all = [...this.players.values()];
    const cham = this.players.get(this.chameleonId);
    for (const viewer of all) {
      const isCham = viewer.id === this.chameleonId;
      const players = [];
      for (const p of all) {
        if (p.id === viewer.id) continue;
        // During hiding the Chameleon does not get survivor positions at all.
        if (isCham && this.state === 'hiding') continue;
        players.push({
          id: p.id, x: r2(p.pos.x), y: r2(p.pos.y), z: r2(p.pos.z),
          yaw: r2(p.yaw), pitch: r2(p.pitch), crouch: p.crouch, alive: p.alive,
          camo: p.camo, swing: p.swingAt && now - p.swingAt < 300,
          revealed: isCham && p.revealUntil > now,
          paint: p.paint, shield: p.fx && p.fx.shield > now,
          boost: p.fx && (p.fx.speed > now || p.fx.jump > now),
        });
      }
      send(viewer.ws, {
        t: 'snap',
        state: this.state,
        timeLeft,
        alive: this.aliveSurvivors().length,
        players,
        events,
        pk: this.pickups ? this.pickups.filter((pk) => !pk.respawnAt).map((pk) => pk.id) : [],
        decoys: isCham && this.state === 'hiding' ? [] : this.decoys.map((d) => ({
          id: d.id, o: d.owner, x: r2(d.x), y: r2(d.y), z: r2(d.z), yaw: r2(d.yaw), paint: d.paint,
        })),
        me: {
          fx: viewer.fx ? {
            speed: Math.max(0, viewer.fx.speed - now), jump: Math.max(0, viewer.fx.jump - now),
            shield: Math.max(0, viewer.fx.shield - now), slow: Math.max(0, viewer.fx.slow - now),
          } : null,
          cd: viewer.cd ? Object.fromEntries(Object.entries(viewer.cd).map(([k, t]) => [k, Math.max(0, t - now)])) : null,
          alive: viewer.alive,
          camoEnergy: isCham && cham ? r2(cham.camoEnergy) : undefined,
          camo: isCham && cham ? cham.camo : undefined,
          scanReadyIn: isCham ? Math.max(0, viewer.lastScan + CONFIG.scanCooldownMs - now) : undefined,
        },
      });
    }
  }

  aliveSurvivors() {
    return [...this.players.values()].filter((p) => p.role === 'survivor' && p.alive);
  }

  checkWin() {
    if (this.state !== 'hunting' && this.state !== 'hiding') return;
    if (this.aliveSurvivors().length === 0) {
      this.endRound('chameleon', 'Every survivor was eliminated');
    }
  }

  endRound(winner, reason) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    this.phaseEndsAt = Date.now() + CONFIG.endScreenSeconds * 1000;
    const cham = this.players.get(this.chameleonId);
    for (const p of this.players.values()) {
      const won = (winner === 'chameleon') === (p.role === 'chameleon');
      recordResult(p.name, won);
    }
    this.result = {
      t: 'end',
      winner,
      reason,
      chameleon: cham ? cham.name : '—',
      survivors: [...this.players.values()]
        .filter((p) => p.role === 'survivor')
        .map((p) => ({ name: p.name, alive: p.alive })),
      leaderboard: topLeaderboard(),
      nextIn: CONFIG.endScreenSeconds,
    };
    this.broadcast(this.result);
  }

  backToLobby() {
    clearInterval(this.timer);
    this.timer = null;
    this.state = 'lobby';
    this.chameleonId = null;
    for (const p of this.players.values()) { p.role = null; p.alive = false; }
    this.broadcast({ t: 'backToLobby' });
    this.broadcastLobby();
  }

  // ---------- Player actions ----------
  onState(p, m) {
    if (this.state !== 'hiding' && this.state !== 'hunting') return;
    if (!p.alive) return;
    if (p.role === 'chameleon' && this.state === 'hiding') return; // frozen while survivors hide
    const num = (v, lim) => (Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0);
    p.pos = { x: num(m.x, 60), y: num(m.y, 40), z: num(m.z, 60) };
    p.yaw = num(m.yaw, 100);
    p.pitch = num(m.pitch, 2);
    p.crouch = !!m.crouch;
  }

  onKnife(p) {
    if (this.state !== 'hunting' || p.role !== 'chameleon') return;
    const now = Date.now();
    if (now - p.lastKnife < CONFIG.knifeCooldownMs) return;
    p.lastKnife = now;
    p.swingAt = now;
    // Attacking breaks camouflage.
    p.camo = false;
    const eye = { x: p.pos.x, y: p.pos.y + (p.crouch ? 0.7 : 1.5), z: p.pos.z };
    const fwd = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) };
    let best = null, bestDist = Infinity;
    for (const s of this.aliveSurvivors()) {
      const dx = s.pos.x - p.pos.x, dz = s.pos.z - p.pos.z;
      const dy = s.pos.y - p.pos.y;
      const dist = Math.hypot(dx, dz);
      if (dist > CONFIG.knifeRange || Math.abs(dy) > 2) continue;
      const dot = dist < 0.6 ? 1 : (dx * fwd.x + dz * fwd.z) / dist;
      if (dot < CONFIG.knifeConeDot) continue;
      const target = { x: s.pos.x, y: s.pos.y + (s.crouch ? 0.6 : 1.1), z: s.pos.z };
      if (!hasLineOfSight(this.map, eye, target)) continue;
      if (dist < bestDist) { best = s; bestDist = dist; }
    }
    // Decoys can soak up a knife hit (and pop).
    for (const d of this.decoys) {
      const dx = d.x - p.pos.x, dz = d.z - p.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > CONFIG.knifeRange || dist >= bestDist || Math.abs(d.y - p.pos.y) > 2) continue;
      const dot = dist < 0.6 ? 1 : (dx * fwd.x + dz * fwd.z) / dist;
      if (dot < CONFIG.knifeConeDot) continue;
      if (!hasLineOfSight(this.map, eye, { x: d.x, y: d.y + 1.1, z: d.z })) continue;
      best = d; bestDist = dist;
    }
    if (best && best.isDecoy) {
      this.decoys = this.decoys.filter((d) => d !== best);
      const owner = this.players.get(best.owner);
      this.events.push({ type: 'swing', id: p.id, hit: true });
      this.events.push({ type: 'decoyPop', did: best.id, x: r2(best.x), y: r2(best.y), z: r2(best.z), owner: best.owner, name: owner ? owner.name : '?' });
      return;
    }
    this.events.push({ type: 'swing', id: p.id, hit: !!best });
    if (best && best.fx && best.fx.shield > now) {
      best.fx.shield = 0; // the shield absorbs the hit
      this.events.push({ type: 'shieldBreak', id: best.id, name: best.name });
      send(best.ws, { t: 'shieldBreak', by: p.name });
      return;
    }
    if (best) {
      best.alive = false;
      this.events.push({ type: 'eliminated', id: best.id, name: best.name, by: p.name });
      send(best.ws, { t: 'eliminated', by: p.name, byId: p.id });
      // The Chameleon celebrates every kill with an emote.
      p.lastEmote = now;
      this.events.push({ type: 'emote', id: p.id, e: KILL_EMOTES[crypto.randomInt(KILL_EMOTES.length)], kill: true });
      this.decoys = this.decoys.filter((d) => d.owner !== best.id);
      this.checkWin();
    }
  }

  onCamo(p, on) {
    if (p.role !== 'chameleon' || this.state !== 'hunting') return;
    if (on && p.camoEnergy < 1) return;
    p.camo = !!on;
  }

  onPickup(p, id) {
    if ((this.state !== 'hiding' && this.state !== 'hunting') || !p.alive || !this.pickups) return;
    if (p.role === 'chameleon' && this.state === 'hiding') return;
    const pk = this.pickups[Number(id)];
    if (!pk || pk.respawnAt) return;
    if (pk.type === 'shield' && p.role !== 'survivor') return;
    const d = Math.hypot(pk.x - p.pos.x, pk.y - p.pos.y, pk.z - p.pos.z);
    if (d > 3) return; // must actually be standing on it
    const now = Date.now();
    pk.respawnAt = now + POWERUP_RESPAWN_MS;
    p.fx[pk.type] = now + POWERUP_TYPES[pk.type].seconds * 1000;
    this.events.push({ type: 'pickup', pid: pk.id, id: p.id, kind: pk.type });
  }

  onPaint(p, key) {
    if (p.role !== 'survivor' || !p.alive) return;
    p.paint = typeof key === 'string' && PAINT_KEY.test(key) ? key : null;
  }

  onAbility(p, kind) {
    const ab = ABILITIES[kind];
    if (!ab || !p.alive || !p.cd || p.role !== ab.role) return;
    if (this.state !== 'hunting' && !(this.state === 'hiding' && p.role === 'survivor')) return;
    const now = Date.now();
    if (now < p.cd[kind] - 150) return; // small grace for latency
    p.cd[kind] = now + ab.cooldownMs;
    const pos = { x: r2(p.pos.x), y: r2(p.pos.y), z: r2(p.pos.z) };
    if (kind === 'decoy') {
      if (this.decoys.filter((d) => d.owner === p.id).length >= 2) this.decoys = this.decoys.filter((d) => d.owner !== p.id);
      const yaw = p.yaw;
      this.decoys.push({
        isDecoy: true, id: ++this.decoySeq, owner: p.id, x: p.pos.x, y: p.pos.y, z: p.pos.z,
        yaw, until: now + DECOY.seconds * 1000, paint: p.paint, turns: 0,
      });
      this.events.push({ type: 'decoy', id: p.id });
    } else if (kind === 'smoke') {
      this.smokes.push({ ...pos, until: now + SMOKE.seconds * 1000 });
      this.events.push({ type: 'smoke', id: p.id, ...pos, ms: SMOKE.seconds * 1000 });
    } else if (kind === 'leap') {
      p.camo = false; // pouncing breaks camouflage
      this.events.push({ type: 'leap', id: p.id, ...pos });
    } else if (kind === 'pulse') {
      let hits = 0;
      for (const s of this.aliveSurvivors()) {
        const d = Math.hypot(s.pos.x - p.pos.x, s.pos.z - p.pos.z);
        if (d > PULSE.radius || Math.abs(s.pos.y - p.pos.y) > 4) continue;
        if (!hasLineOfSight(this.map, { x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z }, { x: s.pos.x, y: s.pos.y + 1.0, z: s.pos.z })) continue;
        s.fx.slow = now + PULSE.slowMs;
        send(s.ws, { t: 'slowed', by: p.name, ms: PULSE.slowMs });
        hits++;
      }
      this.events.push({ type: 'pulse', id: p.id, ...pos, hits });
    }
  }

  // Decoys run in a straight line and turn when they hit a wall.
  updateDecoys(now, dt) {
    if (!this.decoys || !this.decoys.length) return;
    const half = this.map.half - 0.6;
    this.decoys = this.decoys.filter((d) => d.until > now);
    for (const d of this.decoys) {
      const step = DECOY.speed * dt;
      let nx = d.x - Math.sin(d.yaw) * step, nz = d.z - Math.cos(d.yaw) * step;
      if (Math.abs(nx) > half || Math.abs(nz) > half || bodyBlocked(this.map, nx, d.y, nz)) {
        // try turning left/right, otherwise turn around
        const opts = [Math.PI / 2, -Math.PI / 2, Math.PI].map((a) => d.yaw + a * (d.turns++ % 2 ? -1 : 1));
        const ok = opts.find((yaw) => {
          const tx = d.x - Math.sin(yaw) * 0.6, tz = d.z - Math.cos(yaw) * 0.6;
          return Math.abs(tx) < half && Math.abs(tz) < half && !bodyBlocked(this.map, tx, d.y, tz);
        });
        if (ok === undefined) continue;
        d.yaw = Math.atan2(Math.sin(ok), Math.cos(ok));
        continue;
      }
      d.x = nx; d.z = nz;
    }
  }

  onEmote(p, e) {
    if (!EMOTES[e] || !p.alive || (this.state !== 'hiding' && this.state !== 'hunting')) return;
    const now = Date.now();
    if (now - (p.lastEmote || 0) < EMOTE_MS * 0.8) return;
    p.lastEmote = now;
    this.events.push({ type: 'emote', id: p.id, e });
  }

  onScan(p) {
    if (p.role !== 'chameleon' || this.state !== 'hunting') return;
    const now = Date.now();
    if (now - p.lastScan < CONFIG.scanCooldownMs) return;
    p.lastScan = now;
    let found = 0;
    for (const s of this.aliveSurvivors()) {
      const d = Math.hypot(s.pos.x - p.pos.x, s.pos.z - p.pos.z);
      const inSmoke = this.smokes.some((sm) => Math.hypot(sm.x - s.pos.x, sm.z - s.pos.z) < SMOKE.radius);
      if (d <= CONFIG.scanRadius && !inSmoke) { s.revealUntil = now + CONFIG.scanRevealMs; found++; send(s.ws, { t: 'scanned' }); }
    }
    send(p.ws, { t: 'scanResult', found, radius: CONFIG.scanRadius });
  }
}

const r2 = (v) => Math.round(v * 100) / 100;
const PAINT_KEY = /^[a-z0-9_-]{1,24}$/;

// ---------------- WebSocket handling ----------------
const server = http.createServer(serveStatic);
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  const player = { id: nextId++, ws, name: 'Player', lobby: null, alive: false, role: null, pos: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0 };
  send(ws, { t: 'hello', id: player.id });

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    const lobby = player.lobby;

    switch (m.t) {
      case 'create': {
        if (lobby) lobby.remove(player);
        player.name = cleanName(m.name);
        const l = new Lobby(player);
        l.add(player);
        break;
      }
      case 'join': {
        const code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const l = lobbies.get(code);
        if (!l) return send(ws, { t: 'error', text: `No lobby found with code ${code || '(empty)'}` });
        if (l === lobby) return;
        if (l.players.size >= CONFIG.maxPlayers) return send(ws, { t: 'error', text: 'That lobby is full (8/8)' });
        if (l.state !== 'lobby') return send(ws, { t: 'error', text: 'That lobby is in a match — try again when the round ends' });
        if (lobby) lobby.remove(player);
        player.name = cleanName(m.name);
        // Avoid duplicate names inside one lobby.
        const names = new Set([...l.players.values()].map((p) => p.name.toLowerCase()));
        let base = player.name, n = 2;
        while (names.has(player.name.toLowerCase())) player.name = `${base.slice(0, 13)}#${n++}`;
        l.add(player);
        l.broadcast({ t: 'toast', text: `${player.name} joined` });
        break;
      }
      case 'leave':
        if (lobby) { lobby.remove(player); send(ws, { t: 'left' }); }
        break;
      case 'kick': {
        if (!lobby || lobby.hostId !== player.id) return;
        const target = lobby.players.get(Number(m.id));
        if (!target || target.id === player.id) return;
        lobby.remove(target, 'kicked');
        send(target.ws, { t: 'kicked' });
        lobby.broadcast({ t: 'toast', text: `${target.name} was kicked by the host` });
        break;
      }
      case 'settings':
        if (!lobby || lobby.hostId !== player.id || lobby.state !== 'lobby') return;
        if (CONFIG.roundSecondsOptions.includes(Number(m.roundSeconds))) lobby.roundSeconds = Number(m.roundSeconds);
        if (m.map === 'random' || MAP_IDS.includes(m.map)) lobby.mapChoice = m.map;
        lobby.broadcastLobby();
        break;
      case 'start':
        if (!lobby || lobby.hostId !== player.id || lobby.state !== 'lobby') return;
        if (lobby.players.size < CONFIG.minPlayers) return send(ws, { t: 'error', text: `Need at least ${CONFIG.minPlayers} players to start` });
        lobby.start();
        break;
      case 'state': if (lobby) lobby.onState(player, m); break;
      case 'knife': if (lobby) lobby.onKnife(player); break;
      case 'camo': if (lobby) lobby.onCamo(player, m.on); break;
      case 'scan': if (lobby) lobby.onScan(player); break;
      case 'pickup': if (lobby) lobby.onPickup(player, m.id); break;
      case 'paint': if (lobby) lobby.onPaint(player, m.key); break;
      case 'ability': if (lobby) lobby.onAbility(player, String(m.a)); break;
      case 'emote': if (lobby) lobby.onEmote(player, String(m.e)); break;
      case 'chat': {
        if (!lobby) return;
        const text = String(m.text || '').slice(0, 140).trim();
        if (text) lobby.broadcast({ t: 'chat', name: player.name, color: player.color, text });
        break;
      }
    }
  });

  ws.on('close', () => { if (player.lobby) player.lobby.remove(player, 'disconnected'); });
});

server.listen(PORT, () => {
  console.log(`Mecha Chameleon server running at http://localhost:${PORT}`);
});
