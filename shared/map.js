// Shared map definition: "Rustwater Yard" — the starting map.
// Used by the server (line of sight, pickups, spawns) and the client (rendering + collision).
// Every solid is an axis-aligned box: { x, y, z } = center, { w, h, d } = size.
// `kind` decides how the client draws it (e.g. 'car' becomes a car model, 'tree' a tree).

export const MAP_NAME = 'Rustwater Yard';
export const MAP_HALF = 45; // playable area is [-45, 45] on X and Z

const solids = [];
const box = (x, y, z, w, h, d, kind = 'crate', extra = {}) => solids.push({ x, y, z, w, h, d, kind, ...extra });

// ---- Perimeter walls ----
const H = MAP_HALF;
box(0, 3, -H - 0.5, H * 2 + 2, 6, 1, 'wall');
box(0, 3, H + 0.5, H * 2 + 2, 6, 1, 'wall');
box(-H - 0.5, 3, 0, 1, 6, H * 2 + 2, 'wall');
box(H + 0.5, 3, 0, 1, 6, H * 2 + 2, 'wall');

// ---- Buildings: hollow shells with doorways, an inner divider and a roof ----
// door: which sides have a doorway ('n','s','e','w'). style: index into the client's facade styles.
export const BUILDINGS = [];
function building(cx, cz, w, d, h, door, style, divider = true, doorW = 2.2) {
  const g = BUILDINGS.length;
  const doorH = doorW > 3 ? 3.4 : 2.6; // wide doors are tall garage doors
  BUILDINGS.push({ cx, cz, w, d, h, style, door, doorW, doorH });
  const t = 0.4; // wall thickness
  const wall = (x, y, z, ww, hh, dd, outer) => box(x, y, z, ww, hh, dd, 'building', { g, outer });
  const sides = {
    n: { x: cx, z: cz - d / 2, len: w, axis: 'x' },
    s: { x: cx, z: cz + d / 2, len: w, axis: 'x' },
    w: { x: cx - w / 2, z: cz, len: d, axis: 'z' },
    e: { x: cx + w / 2, z: cz, len: d, axis: 'z' },
  };
  for (const [key, s] of Object.entries(sides)) {
    if (!door.includes(key)) {
      if (s.axis === 'x') wall(s.x, h / 2, s.z, s.len + t, h, t, true);
      else wall(s.x, h / 2, s.z, t, h, s.len + t, true);
      continue;
    }
    const seg = (s.len - doorW) / 2;
    const off = doorW / 2 + seg / 2;
    if (s.axis === 'x') {
      wall(s.x - off, h / 2, s.z, seg + t, h, t, true);
      wall(s.x + off, h / 2, s.z, seg + t, h, t, true);
      wall(s.x, doorH + (h - doorH) / 2, s.z, doorW, h - doorH, t, false);
    } else {
      wall(s.x, h / 2, s.z - off, t, h, seg + t, true);
      wall(s.x, h / 2, s.z + off, t, h, seg + t, true);
      wall(s.x, doorH + (h - doorH) / 2, s.z, t, h - doorH, doorW, false);
    }
  }
  box(cx, h + 0.15, cz, w + 0.8, 0.3, d + 0.8, 'roof', { g });
  if (divider) {
    const gap = 2;
    const seg = (d - gap) / 2;
    wall(cx, h / 2, cz - gap / 2 - seg / 2, t, h, seg, false);
    wall(cx, h / 2, cz + gap / 2 + seg / 2, t, h, seg, false);
  }
  // furniture: a table, a tall shelf and a sofa
  box(cx - w / 4, 0.5, cz - d / 4, 1.4, 1, 0.8, 'furniture');
  box(cx + w / 4, 0.9, cz + d / 4, 0.8, 1.8, 2.2, 'shelf');
  box(cx + w / 4 + 0.6, 0.45, cz - d / 4, 2, 0.9, 1, 'sofa');
}

building(-26, -26, 14, 10, 4.2, 'se', 0);
building(26, -24, 12, 12, 4.2, 'sw', 1);
building(-24, 24, 12, 12, 4.2, 'ne', 2);
building(26, 26, 14, 10, 4.2, 'nw', 0);
// Warehouse at the north edge: the Mecha Chameleon's starting room. No inner wall and wide garage doors,
// so it can get out quickly once the hunt starts.
building(0, -34, 16, 8, 5, 'sn', 3, false, 4);

// Rooftop AC units: cover for anyone who makes it onto a roof.
box(28.5, 5.1, -27, 1.8, 1.2, 1.4, 'ac');
box(23, 5.0, -21, 1.2, 1.0, 1.2, 'ac');
box(-21, 5.1, 27, 1.8, 1.2, 1.4, 'ac');
box(30, 5.1, 24, 1.8, 1.2, 1.4, 'ac');
box(-22, 5.0, -29, 1.4, 1.0, 1.2, 'ac');
box(-4, 5.9, -35, 2.2, 1.2, 1.6, 'ac');

// Stairs up the west side of the first building to its roof.
for (let i = 1; i <= 11; i++) {
  const hgt = 0.4 * i;
  box(-34.4, hgt / 2, -21.2 - 0.6 * (i - 1), 1.4, hgt, 0.6, 'stairs');
}

// ---- Shipping containers ----
box(-6, 1.3, -14, 12, 2.6, 2.6, 'container');
box(8, 1.3, -10, 2.6, 2.6, 12, 'container');
box(8, 3.9, -12, 2.6, 2.6, 6, 'container'); // stacked
box(-12, 1.3, 6, 2.6, 2.6, 12, 'container');
box(4, 1.3, 14, 12, 2.6, 2.6, 'container');
box(-34, 1.3, 0, 2.6, 2.6, 10, 'container');
box(36, 1.3, 2, 2.6, 2.6, 12, 'container');
box(16, 1.3, 36, 12, 2.6, 2.6, 'container');
box(-14, 1.3, 38, 10, 2.6, 2.6, 'container');

// ---- Crate clusters ----
function crates(cx, cz, layout) {
  for (const [dx, dz, s, stack] of layout) {
    box(cx + dx, s / 2, cz + dz, s, s, s, 'crate');
    if (stack) box(cx + dx, s + s * 0.4, cz + dz, s * 0.8, s * 0.8, s * 0.8, 'crate');
  }
}
crates(0, 0, [[0, 0, 1.6, true], [1.8, 0.4, 1.2, false], [-1.4, 1.5, 1.2, false], [0.6, -1.9, 1.4, true]]);
crates(18, 8, [[0, 0, 1.4, false], [1.6, 0, 1.4, true], [0.8, 1.6, 1.2, false]]);
crates(-20, -8, [[0, 0, 1.6, true], [-1.8, 0.4, 1.2, false], [0, 2, 1.2, false]]);
crates(-4, 26, [[0, 0, 1.4, true], [1.8, -0.6, 1.2, false]]);
crates(22, -6, [[0, 0, 1.2, false], [0, 1.4, 1.2, true]]);
crates(-38, -38, [[0, 0, 1.6, true], [2, 0, 1.4, false]]);
crates(38, -38, [[0, 0, 1.6, false], [0, 2, 1.4, true]]);
crates(38, 38, [[0, 0, 1.4, true]]);
crates(-38, 38, [[0, 0, 1.4, false], [1.6, 0.4, 1.2, true]]);
crates(-30, 12, [[0, 0, 1.2, false], [1.3, 0.2, 1.2, true]]);

// ---- Hedges ----
box(-2, 0.6, -24, 10, 1.2, 0.8, 'hedge');
box(16, 0.6, 20, 0.8, 1.2, 10, 'hedge');
box(-24, 0.6, 12, 8, 1.2, 0.8, 'hedge');
box(30, 0.6, -10, 0.8, 1.2, 8, 'hedge');
box(-36, 0.6, -18, 0.8, 1.2, 10, 'hedge');
box(0, 0.6, 32, 10, 1.2, 0.8, 'hedge');

// ---- Storage tanks ----
for (const [x, z] of [[-16, -32], [16, -36], [34, 14], [-36, 24], [12, 28], [-8, -4]]) {
  box(x, 2.5, z, 1.8, 5, 1.8, 'pillar');
}

// ---- Loading docks: only a crawling Chameleon fits underneath ----
function dock(cx, cz, w, d) {
  box(cx, 1.0, cz, w, 0.3, d, 'dock');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(cx + sx * (w / 2 - 0.2), 0.425, cz + sz * (d / 2 - 0.2), 0.3, 0.85, 0.3, 'dockleg');
  }
}
dock(-18, -18, 6, 4);
dock(20, 14, 4, 6);
dock(-6, 18, 6, 4);
dock(30, -32, 6, 4);

// ---- Water tower: the deck is only reachable with a jump boost + trampoline ----
box(38, 8, -20, 5, 0.3, 5, 'dock');
for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(38 + sx * 2.2, 3.925, -20 + sz * 2.2, 0.35, 7.85, 0.35, 'dockleg');
box(38, 9.65, -20, 3, 3, 3, 'watertank');

// ---- Parked cars (long axis given by w/d) ----
const car = (x, z, alongX, color) => box(x, 0.75, z, alongX ? 4.4 : 2, 1.5, alongX ? 2 : 4.4, 'car', { color });
car(-8, 34, true, 0xb8312f);
car(14, -28, false, 0x2b5d9b);
car(-30, 6, false, 0xe0e0e0);
car(30, 8, true, 0x2f3437);
car(-20, -38, true, 0xd9a52b);

// ---- Trees (only the trunk is solid; the leaves are something to hide in) ----
for (const [x, z] of [[-42, -8], [-42, 10], [-42, 32], [42, -30], [42, 26], [-10, -42], [24, -42],
  [-28, 42], [32, 42], [4, 42], [-10, -24], [20, -12], [-20, 0], [6, 24], [-30, -40], [42, 40]]) {
  box(x, 1.5, z, 0.5, 3, 0.5, 'tree');
}

// ---- Barrels ----
for (const [x, z] of [[10, -20], [10.9, -20.5], [10.3, -21.3], [-26, -14], [-25.2, -14.4], [24, 33], [24.8, 33.3], [-38, 14], [-37.2, 14.6]]) {
  box(x, 0.5, z, 0.7, 1, 0.7, 'barrel');
}

// ---- Trampolines: land on them to bounce high (onto roofs!) ----
for (const [x, z] of [[-26, -19], [26, -16], [-24, 16], [26, 18.5], [11, -33], [14, 0], [38, -14.5]]) {
  box(x, 0.25, z, 2.4, 0.5, 2.4, 'trampoline');
}
export const TRAMPOLINE_BOUNCE = 16;

export const SOLIDS = solids;

// ---- Launch pads (not solid): step on one to be flung in a direction ----
export const LAUNCH_PADS = [
  { x: -2, z: -19, dx: 0, dz: -1 },
  { x: 24, z: 10, dx: -1, dz: 0 },
  { x: -12, z: 30, dx: 1, dz: 0 },
  { x: -38, z: -6, dx: 0, dz: 1 },
];
export const LAUNCH_UP = 12;
export const LAUNCH_FORWARD = 15;

// ---- Power-ups: respawn after being collected ----
// speed: run faster · jump: jump & bounce higher · shield (survivors only): blocks one knife hit
export const POWERUP_TYPES = {
  speed: { label: 'Speed Boost', seconds: 8, color: 0xffb020 },
  jump: { label: 'Jump Boost', seconds: 10, color: 0x40ff80 },
  shield: { label: 'Shield', seconds: 25, color: 0x40b0ff },
};
export const POWERUP_RESPAWN_MS = 25000;
export const PICKUPS = [
  { type: 'speed', x: -14, y: 0, z: -22 },
  { type: 'speed', x: 20, y: 0, z: -14 },
  { type: 'speed', x: -22, y: 0, z: 35 },
  { type: 'speed', x: 32, y: 0, z: -2 },
  { type: 'speed', x: 24, y: 4.5, z: -27 },   // on a roof
  { type: 'jump', x: -29, y: 0, z: -23.5 },   // inside a building
  { type: 'jump', x: 8, y: 0, z: 24 },
  { type: 'jump', x: 38, y: 0, z: -30 },
  { type: 'jump', x: 0, y: 0, z: -27 },
  { type: 'shield', x: -37, y: 0, z: -30 },
  { type: 'shield', x: -24, y: 0, z: 33 },
  { type: 'shield', x: 40, y: 0, z: 12 },
  { type: 'shield', x: 6, y: 0, z: -26 },
  { type: 'shield', x: 38, y: 8.15, z: -18 }, // on the water tower deck
].map((p, id) => ({ id, ...p }));

// Spawn areas
export const CHAMELEON_SPAWN = { x: 0, y: 0, z: -34 }; // inside the warehouse
export const SURVIVOR_SPAWNS = [
  { x: -3, z: 6 }, { x: 3, z: 6 }, { x: -3, z: 9 }, { x: 3, z: 9 },
  { x: 0, z: 4 }, { x: -6, z: 10 }, { x: 6, z: 10 }, { x: 0, z: 11 },
];

// Segment vs AABB test (slab method). Returns true if the segment p0->p1 hits the box.
function segmentHitsBox(p0, p1, b) {
  let tmin = 0, tmax = 1;
  const axes = [['x', 'w'], ['y', 'h'], ['z', 'd']];
  for (const [a, s] of axes) {
    const min = b[a] - b[s] / 2, max = b[a] + b[s] / 2;
    const dir = p1[a] - p0[a];
    if (Math.abs(dir) < 1e-9) {
      if (p0[a] < min || p0[a] > max) return false;
    } else {
      let t1 = (min - p0[a]) / dir, t2 = (max - p0[a]) / dir;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return false;
    }
  }
  return true;
}

// True if nothing solid is between the two points (trees' leaves don't block, only trunks).
export function hasLineOfSight(p0, p1) {
  for (const b of SOLIDS) if (segmentHitsBox(p0, p1, b)) return false;
  return true;
}
