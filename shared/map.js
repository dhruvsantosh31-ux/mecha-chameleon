// Shared map definition: "Rustwater Yard" — the starting map.
// Used by the server (line of sight, spawns) and the client (rendering + collision).
// Every solid is an axis-aligned box: { x, y, z } = center, { w, h, d } = size.

export const MAP_NAME = 'Rustwater Yard';
export const MAP_HALF = 45; // playable area is [-45, 45] on X and Z

const solids = [];
const box = (x, y, z, w, h, d, kind = 'crate') => solids.push({ x, y, z, w, h, d, kind });

// ---- Perimeter walls ----
const H = MAP_HALF;
box(0, 3, -H - 0.5, H * 2 + 2, 6, 1, 'wall');
box(0, 3, H + 0.5, H * 2 + 2, 6, 1, 'wall');
box(-H - 0.5, 3, 0, 1, 6, H * 2 + 2, 'wall');
box(H + 0.5, 3, 0, 1, 6, H * 2 + 2, 'wall');

// ---- Buildings: hollow shells with doorways, an inner divider and a roof ----
// door: which side the doorway is on ('n','s','e','w')
function building(cx, cz, w, d, h, door, divider = true) {
  const t = 0.4; // wall thickness
  const doorW = 2.2;
  const doorH = 2.6;
  const sides = {
    n: { x: cx, z: cz - d / 2, len: w, axis: 'x' },
    s: { x: cx, z: cz + d / 2, len: w, axis: 'x' },
    w: { x: cx - w / 2, z: cz, len: d, axis: 'z' },
    e: { x: cx + w / 2, z: cz, len: d, axis: 'z' },
  };
  for (const [key, s] of Object.entries(sides)) {
    const hasDoor = door.includes(key);
    if (!hasDoor) {
      if (s.axis === 'x') box(s.x, h / 2, s.z, s.len + t, h, t, 'building');
      else box(s.x, h / 2, s.z, t, h, s.len + t, 'building');
      continue;
    }
    const seg = (s.len - doorW) / 2;
    const off = doorW / 2 + seg / 2;
    if (s.axis === 'x') {
      box(s.x - off, h / 2, s.z, seg + t, h, t, 'building');
      box(s.x + off, h / 2, s.z, seg + t, h, t, 'building');
      box(s.x, doorH + (h - doorH) / 2, s.z, doorW, h - doorH, t, 'building');
    } else {
      box(s.x, h / 2, s.z - off, t, h, seg + t, 'building');
      box(s.x, h / 2, s.z + off, t, h, seg + t, 'building');
      box(s.x, doorH + (h - doorH) / 2, s.z, t, h - doorH, doorW, 'building');
    }
  }
  // roof
  box(cx, h + 0.15, cz, w + 0.8, 0.3, d + 0.8, 'roof');
  // inner divider wall with a gap, creates two rooms
  if (divider) {
    const gap = 2;
    const seg = (d - gap) / 2;
    box(cx, h / 2, cz - gap / 2 - seg / 2, t, h, seg, 'building');
    box(cx, h / 2, cz + gap / 2 + seg / 2, t, h, seg, 'building');
  }
  // a little furniture inside each room
  box(cx - w / 4, 0.5, cz - d / 4, 1.4, 1, 0.8, 'furniture');
  box(cx + w / 4, 0.9, cz + d / 4, 0.8, 1.8, 2.2, 'furniture');
  box(cx + w / 4 + 0.6, 0.45, cz - d / 4, 2, 0.9, 1, 'furniture');
}

building(-26, -26, 14, 10, 4.2, 'se');
building(26, -24, 12, 12, 4.2, 'sw');
building(-24, 24, 12, 12, 4.2, 'ne');
building(26, 26, 14, 10, 4.2, 'nw');
building(0, -34, 16, 8, 5, 'sn', true); // central warehouse at the north edge

// ---- Shipping containers (long, tall, great line-of-sight breakers) ----
box(-6, 1.3, -14, 12, 2.6, 2.6, 'container');
box(8, 1.3, -10, 2.6, 2.6, 12, 'container');
box(8, 3.9, -12, 2.6, 2.6, 6, 'container'); // stacked
box(-12, 1.3, 6, 2.6, 2.6, 12, 'container');
box(4, 1.3, 14, 12, 2.6, 2.6, 'container');
box(-34, 1.3, 0, 2.6, 2.6, 10, 'container');
box(36, 1.3, 2, 2.6, 2.6, 12, 'container');
box(16, 1.3, 36, 12, 2.6, 2.6, 'container');
box(-14, 1.3, 38, 10, 2.6, 2.6, 'container');

// ---- Crate clusters (hide behind, climb on) ----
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

// ---- Hedges / low walls (crouch behind) ----
box(-2, 0.6, -24, 10, 1.2, 0.8, 'hedge');
box(16, 0.6, 20, 0.8, 1.2, 10, 'hedge');
box(-24, 0.6, 12, 8, 1.2, 0.8, 'hedge');
box(30, 0.6, -10, 0.8, 1.2, 8, 'hedge');
box(-36, 0.6, -18, 0.8, 1.2, 10, 'hedge');
box(0, 0.6, 32, 10, 1.2, 0.8, 'hedge');

// ---- Pillars / tanks ----
for (const [x, z] of [[-16, -32], [16, -36], [34, 14], [-36, 24], [12, 28], [-8, -4]]) {
  box(x, 2.5, z, 1.8, 5, 1.8, 'pillar');
}

// ---- Loading docks: raised decks on legs. Only a crawling Chameleon fits underneath. ----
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

export const SOLIDS = solids;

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

// True if nothing solid is between the two points.
export function hasLineOfSight(p0, p1) {
  for (const b of SOLIDS) if (segmentHitsBox(p0, p1, b)) return false;
  return true;
}
