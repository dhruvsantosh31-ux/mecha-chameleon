// Map toolkit: helpers every map uses to describe its layout as plain data.
// A map is a list of axis-aligned boxes ("solids") plus spawns, power-ups, launch pads, gates,
// floor decals, lights and a visual theme. The server and the client both read the same data.
//
// Box: { x, y, z } = centre, { w, h, d } = size, kind = how the client draws it, mat = material key.

export class MapBuilder {
  constructor(id, name, half) {
    this.map = {
      id, name, half,
      blurb: '',
      solids: [],
      buildings: [],   // outdoor buildings: facades, sidewalks, windows
      gates: [],       // roller shutters closed while survivors hide: { x, z, w, h, alongX }
      pads: [],        // launch pads { x, z, dx, dz, y }
      pickups: [],     // { type, x, y, z }
      floors: [],      // decorative floor areas { x, z, w, d, y, mat, scale }
      lights: [],      // point lights { x, y, z, color, intensity, distance }
      decor: [],       // client-only, non-solid details { type, ... }
      windows: [],     // { x, y, z, nx, nz, w, h }  wall windows (decor)
      chameleonSpawn: { x: 0, y: 0, z: 0, yaw: 0 },
      survivorSpawns: [],
      theme: {},
    };
  }

  box(x, y, z, w, h, d, kind = 'crate', extra = {}) {
    const b = { x, y, z, w, h, d, kind, ...extra };
    this.map.solids.push(b);
    return b;
  }

  // Box standing on a floor at height `y0` (y given as the bottom instead of the centre).
  on(x, y0, z, w, h, d, kind, extra) { return this.box(x, y0 + h / 2, z, w, h, d, kind, extra); }

  // Straight wall along X at z, from x0 to x1, bottom y0, height h, with door openings.
  // doors: [{ at: x centre, w: width, h: height }]; a header box fills the space above each door.
  wallX(z, x0, x1, y0, h, doors = [], extra = {}, t = 0.3) {
    const ds = [...doors].sort((a, b) => a.at - b.at);
    let cur = x0;
    for (const dr of ds) {
      const a = dr.at - dr.w / 2, b = dr.at + dr.w / 2;
      if (a > cur) this.box((cur + a) / 2, y0 + h / 2, z, a - cur, h, t, 'iwall', extra);
      const dh = dr.h ?? 2.6;
      if (dh < h) this.box(dr.at, y0 + dh + (h - dh) / 2, z, dr.w, h - dh, t, 'iwall', extra);
      cur = b;
    }
    if (x1 > cur) this.box((cur + x1) / 2, y0 + h / 2, z, x1 - cur, h, t, 'iwall', extra);
  }

  // Straight wall along Z at x, from z0 to z1.
  wallZ(x, z0, z1, y0, h, doors = [], extra = {}, t = 0.3) {
    const ds = [...doors].sort((a, b) => a.at - b.at);
    let cur = z0;
    for (const dr of ds) {
      const a = dr.at - dr.w / 2, b = dr.at + dr.w / 2;
      if (a > cur) this.box(x, y0 + h / 2, (cur + a) / 2, t, h, a - cur, 'iwall', extra);
      const dh = dr.h ?? 2.6;
      if (dh < h) this.box(x, y0 + dh + (h - dh) / 2, dr.at, t, h - dh, dr.w, 'iwall', extra);
      cur = b;
    }
    if (z1 > cur) this.box(x, y0 + h / 2, (cur + z1) / 2, t, h, z1 - cur, 'iwall', extra);
  }

  // Perimeter walls around the square play area.
  perimeter(height = 6, kind = 'wall', extra = {}) {
    const H = this.map.half;
    this.box(0, height / 2, -H - 0.5, H * 2 + 2, height, 1, kind, extra);
    this.box(0, height / 2, H + 0.5, H * 2 + 2, height, 1, kind, extra);
    this.box(-H - 0.5, height / 2, 0, 1, height, H * 2 + 2, kind, extra);
    this.box(H + 0.5, height / 2, 0, 1, height, H * 2 + 2, kind, extra);
  }

  // Hollow outdoor building with doorways, optional inner divider, roof and a little furniture.
  // door: sides with a doorway ('n','s','e','w'). style: facade index on the client.
  building(cx, cz, w, d, h, door, style, { divider = true, doorW = 2.2, furniture = true } = {}) {
    const g = this.map.buildings.length;
    const doorH = doorW > 3 ? 3.4 : 2.6; // wide doors are tall garage doors
    this.map.buildings.push({ cx, cz, w, d, h, style, door, doorW, doorH });
    const t = 0.4;
    const wall = (x, y, z, ww, hh, dd, outer) => this.box(x, y, z, ww, hh, dd, 'building', { g, outer });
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
      if (doorW > 3) this.map.gates.push({ x: s.x, z: s.z, w: doorW, h: doorH, alongX: s.axis === 'x' });
    }
    this.box(cx, h + 0.15, cz, w + 0.8, 0.3, d + 0.8, 'roof', { g });
    if (divider) {
      const gap = 2;
      const seg = (d - gap) / 2;
      wall(cx, h / 2, cz - gap / 2 - seg / 2, t, h, seg, false);
      wall(cx, h / 2, cz + gap / 2 + seg / 2, t, h, seg, false);
    }
    if (furniture) {
      this.box(cx - w / 4, 0.5, cz - d / 4, 1.4, 1, 0.8, 'furniture');
      this.box(cx + w / 4, 0.9, cz + d / 4, 0.8, 1.8, 2.2, 'shelf');
      this.box(cx + w / 4 + 0.6, 0.45, cz - d / 4, 2, 0.9, 1, 'sofa');
    }
    return g;
  }

  crates(cx, cz, layout, y0 = 0) {
    for (const [dx, dz, s, stack] of layout) {
      this.box(cx + dx, y0 + s / 2, cz + dz, s, s, s, 'crate');
      if (stack) this.box(cx + dx, y0 + s + s * 0.4, cz + dz, s * 0.8, s * 0.8, s * 0.8, 'crate');
    }
  }

  // Raised deck on legs: only a crawling Chameleon fits underneath.
  dock(cx, cz, w, d, top = 1.15) {
    this.box(cx, top - 0.15, cz, w, 0.3, d, 'dock');
    const legH = top - 0.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      this.box(cx + sx * (w / 2 - 0.2), legH / 2, cz + sz * (d / 2 - 0.2), 0.3, legH, 0.3, 'dockleg');
    }
  }

  car(x, z, alongX, color, extra = {}) {
    return this.box(x, 0.75, z, alongX ? 4.4 : 2, 1.5, alongX ? 2 : 4.4, 'car', { color, ...extra });
  }
  bus(x, z, alongX, color = 0xf2b705) {
    return this.box(x, 1.5, z, alongX ? 11 : 2.6, 3, alongX ? 2.6 : 11, 'bus', { color });
  }
  tree(x, z, y0 = 0) { return this.box(x, y0 + 1.5, z, 0.5, 3, 0.5, 'tree'); }
  barrel(x, z, y0 = 0) { return this.box(x, y0 + 0.5, z, 0.7, 1, 0.7, 'barrel'); }
  trampoline(x, z, y0 = 0) { return this.box(x, y0 + 0.25, z, 2.4, 0.5, 2.4, 'trampoline'); }

  // Staircase of solid blocks. dir: '+x','-x','+z','-z' = the direction you walk to go up.
  stairs(x, z, y0, rise, width, { dir = '+z', stepH = 0.3, stepD = 0.5, kind = 'stairs', mat } = {}) {
    const n = Math.ceil(rise / stepH);
    for (let i = 1; i <= n; i++) {
      const h = Math.min(rise, stepH * i);
      const off = (i - 0.5) * stepD;
      const px = dir === '+x' ? x + off : dir === '-x' ? x - off : x;
      const pz = dir === '+z' ? z + off : dir === '-z' ? z - off : z;
      const along = dir.endsWith('x');
      this.box(px, y0 + h / 2, pz, along ? stepD : width, h, along ? width : stepD, kind, mat ? { mat } : {});
    }
    return n * stepD; // total run length
  }

  pad(x, z, dx, dz, y = 0) { this.map.pads.push({ x, z, dx, dz, y }); }
  pickup(type, x, z, y = 0) { this.map.pickups.push({ type, x, y, z }); }
  floor(x, z, w, d, y, mat, scale = 2) { this.map.floors.push({ x, z, w, d, y, mat, scale }); }
  light(x, y, z, color = 0xffd9a0, intensity = 30, distance = 18) { this.map.lights.push({ x, y, z, color, intensity, distance }); }
  deco(type, props) { this.map.decor.push({ type, ...props }); }
  gate(x, z, w, h, alongX) { this.map.gates.push({ x, z, w, h, alongX }); }

  finish() {
    this.map.pickups = this.map.pickups.map((p, id) => ({ id, ...p }));
    return this.map;
  }
}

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
export function hasLineOfSight(map, p0, p1) {
  for (const b of map.solids) if (segmentHitsBox(p0, p1, b)) return false;
  return true;
}

// True if a standing body (radius r, height h, feet at y) overlaps any solid.
export function bodyBlocked(map, x, y, z, r = 0.35, h = 1.7) {
  for (const b of map.solids) {
    if (x + r > b.x - b.w / 2 && x - r < b.x + b.w / 2 && z + r > b.z - b.d / 2 && z - r < b.z + b.d / 2 &&
        y + h > b.y - b.h / 2 + 0.001 && y + 0.35 < b.y + b.h / 2) return true; // +0.35: low steps don't block
  }
  return false;
}
