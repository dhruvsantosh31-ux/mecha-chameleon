// Blackwood Mansion: a two-storey indoor map.
// Ground floor (y 0–4): grand foyer with staircase, hall, living room, library, dining room,
//   music room, kitchen (with servants' stairs), study and the garage (the Chameleon's start).
// Upper floor (y 4.3–8.1): master bedroom, bathroom, guest room, game room, art gallery,
//   two more bedrooms and a balcony overlooking the foyer.
import { MapBuilder } from '../mapkit.js';

export default function build() {
  const k = new MapBuilder('mansion', 'Blackwood Mansion', 26);
  k.map.blurb = 'Two-storey mansion: library stacks, secret stairs, a balcony over the foyer.';
  k.map.theme = { sky: 'indoor', ground: 'parquet' };

  const F1 = 0, H1 = 4.0;          // ground floor walls
  const SLAB = 4.3;                 // upper floor surface
  const H2 = 3.8;                   // upper floor wall height
  const CEIL = SLAB + H2;           // 8.1
  const D = { w: 2.2, h: 2.6 };     // standard door

  // ---- Shell: outer walls, ceiling with a skylight over the foyer ----
  k.perimeter(CEIL + 0.3, 'iwall', { mat: 'wallpaperGreen' });
  k.box(0, CEIL + 0.15, -8, 54, 0.3, 38, 'ceiling');
  k.box(-16.5, CEIL + 0.15, 19, 21, 0.3, 16, 'ceiling');
  k.box(16.5, CEIL + 0.15, 19, 21, 0.3, 16, 'ceiling');
  k.box(0, CEIL + 0.15, 18.5, 12, 0.3, 15, 'skylight');

  // ---- Upper floor slabs (hole over the foyer + a hole for the servants' stairs) ----
  const slab = (x, z, w, d, mat) => k.box(x, SLAB - 0.15, z, w, 0.3, d, 'slab', { mat });
  slab(-4.5, -23.5, 43, 5, 'carpetRed');
  slab(0, -8.5, 52, 25, 'carpetRed');
  slab(0, 7.5, 12, 7, 'carpetRed');
  slab(-16, 15, 20, 22, 'carpetBlue');
  slab(16, 15, 20, 22, 'carpetBlue');

  // ---- Ground floor walls ----
  const g = (mat) => ({ mat });
  k.wallX(-6, -26, 26, F1, H1, [{ at: -18, w: 4, h: 3.4 }, { at: -2, ...D }, { at: 16, ...D }], g('wallpaperGreen'));
  k.gate(-18, -6, 4, 3.4, true); // garage shutter
  k.wallZ(-10, -26, -6, F1, H1, [], g('concrete'));
  k.wallZ(6, -26, -6, F1, H1, [{ at: -16, ...D }], g('tile'));
  k.wallX(4, -26, -6, F1, H1, [{ at: -16, ...D }], g('wallpaperGreen'));
  k.wallX(4, -6, 6, F1, H1, [{ at: 0, w: 3, h: 3 }], g('panel'));
  k.wallX(4, 6, 26, F1, H1, [{ at: 16, ...D }], g('wallpaperGreen'));
  k.wallZ(-6, 4, 26, F1, H1, [{ at: 9, ...D }, { at: 20, ...D }], g('panel'));
  k.wallZ(6, 4, 26, F1, H1, [{ at: 9, ...D }, { at: 20, ...D }], g('panel'));
  k.wallX(15, -26, -6, F1, H1, [{ at: -16, ...D }], g('wallpaperRed'));
  k.wallX(15, 6, 26, F1, H1, [{ at: 16, ...D }], g('wallpaperGold'));

  // Grand staircase (foyer → landing) and servants' stairs (kitchen → guest room)
  k.stairs(0, 18.5, 0, SLAB, 4, { dir: '-z', mat: 'woodDark' });
  k.stairs(17.5, -23.5, 0, SLAB, 2.6, { dir: '+x', mat: 'woodDark' });

  // ---- Upper floor walls ----
  const U = SLAB;
  k.wallX(-6, -26, 26, U, H2, [{ at: -16, ...D }, { at: 0, ...D }, { at: 16, ...D }], g('wallpaperBlue'));
  k.wallZ(-6, -26, -6, U, H2, [{ at: -16, ...D }], g('tile'));
  k.wallZ(6, -26, -6, U, H2, [{ at: -16, ...D }], g('tile'));
  k.wallX(4, -26, -6, U, H2, [{ at: -16, ...D }], g('wallpaperBlue'));
  k.wallX(4, 6, 26, U, H2, [{ at: 16, ...D }], g('wallpaperBlue'));
  k.wallZ(-6, 4, 11, U, H2, [{ at: 7.5, ...D }], g('panel'));
  k.wallZ(6, 4, 11, U, H2, [{ at: 7.5, ...D }], g('panel'));
  k.wallX(15, -26, -6, U, H2, [{ at: -16, ...D }], g('wallpaperGold'));
  k.wallX(15, 6, 26, U, H2, [{ at: 16, ...D }], g('wallpaperRed'));
  // Balcony railings around the foyer void and the servants' stair hole
  const rail = (x, z, w, d) => k.box(x, U + 0.5, z, w, 1, d, 'railing');
  rail(-6, 18.5, 0.2, 15);
  rail(6, 18.5, 0.2, 15);
  rail(-4, 11, 4, 0.2);
  rail(4, 11, 4, 0.2);
  rail(20, -21, 6, 0.2);
  rail(17, -23.5, 0.2, 5);

  // ================= Ground floor furniture =================
  // Garage (Chameleon start)
  k.car(-14, -17, false, 0x1d1f22);
  k.on(-25.3, F1, -19, 0.8, 2, 6, 'shelf');
  k.on(-18, F1, -25.3, 3, 1, 0.8, 'counter', { mat: 'woodDark' });
  k.crates(-23, -24, [[0, 0, 1.2, true], [1.4, 0.3, 1, false]]);
  k.barrel(-12, -24); k.barrel(-11.2, -24.6);
  // Study
  k.on(-2, F1, -19, 2.4, 0.8, 1.2, 'desk');
  k.on(-5, F1, -25.5, 8, 2.6, 0.6, 'bookshelf');
  k.on(3.5, F1, -25.5, 4, 2.6, 0.6, 'bookshelf');
  k.on(-9.5, F1, -17, 0.6, 2.6, 6, 'bookshelf');
  k.on(3, F1, -10, 1, 1, 1, 'sofa');
  k.deco('globe', { x: 1, y: F1, z: -19 });
  // Kitchen
  k.on(11.5, F1, -25.6, 9, 0.95, 0.8, 'counter');
  k.on(6.65, F1, -22, 1, 2.1, 1, 'fridge');
  k.on(13, F1, -16, 4, 0.95, 1.6, 'counter');
  k.on(21, F1, -11, 2, 0.8, 1.4, 'table');
  k.on(19.7, F1, -11, 0.5, 1, 0.5, 'chair');
  k.on(22.3, F1, -11, 0.5, 1, 0.5, 'chair');
  // Living room
  k.on(-25.5, F1, 9.5, 1, 2.4, 3, 'fireplace');
  k.on(-21, F1, 9.5, 1, 0.9, 3, 'sofa');
  k.on(-23, F1, 9.5, 1, 0.45, 1.6, 'table');
  k.on(-22, F1, 6, 1, 1, 1, 'sofa');
  k.on(-22, F1, 13, 1, 1, 1, 'sofa');
  k.on(-10, F1, 12.5, 2, 1, 1.5, 'piano');
  k.on(-12, F1, 4.6, 3, 2.4, 0.6, 'bookshelf');
  for (const [x, z] of [[-25, 5], [-25, 14], [-7, 14]]) k.on(x, F1, z, 0.6, 1.4, 0.6, 'plant');
  // Library
  for (const z of [18.5, 21.5, 24.5]) k.on(-19.5, F1, z, 9, 2.6, 0.6, 'bookshelf');
  k.on(-25.5, F1, 21, 0.6, 3, 8, 'bookshelf');
  k.on(-10, F1, 23.5, 2, 0.8, 1.2, 'desk');
  k.on(-8, F1, 17, 1, 1, 1, 'sofa');
  // Dining room
  k.on(17, F1, 9.5, 9, 0.8, 1.8, 'table', { mat: 'woodDark' });
  for (const x of [13.5, 15.5, 17.5, 19.5]) { k.on(x, F1, 7.9, 0.5, 1, 0.5, 'chair'); k.on(x, F1, 11.1, 0.5, 1, 0.5, 'chair'); }
  k.on(11.9, F1, 9.5, 0.5, 1, 0.5, 'chair'); k.on(22.1, F1, 9.5, 0.5, 1, 0.5, 'chair');
  k.on(25.5, F1, 9.5, 0.7, 1, 3.5, 'counter', { mat: 'woodDark' });
  k.on(25.5, F1, 5.5, 0.7, 2.2, 1.4, 'wardrobe');
  k.on(25.5, F1, 13.5, 0.7, 2.2, 1.4, 'wardrobe');
  // Music room
  k.on(19, F1, 21, 2.2, 1, 1.6, 'piano');
  for (const [x, z] of [[24, 17], [24, 25], [9, 25]]) k.on(x, F1, z, 0.8, 2.2, 0.8, 'statue');
  k.on(14, F1, 24.8, 3, 0.9, 1, 'sofa');
  k.on(25.3, F1, 21, 0.6, 1.4, 0.6, 'plant');
  // Foyer
  k.on(-4.3, F1, 13, 0.8, 2.2, 0.8, 'statue');
  k.on(4.3, F1, 13, 0.8, 2.2, 0.8, 'statue');
  k.trampoline(-4.2, 23.5);
  k.trampoline(4.2, 23.5);
  k.on(-5.4, F1, 5, 0.6, 1.4, 0.6, 'plant');
  k.on(5.4, F1, 5, 0.6, 1.4, 0.6, 'plant');
  k.deco('frontdoor', { x: 0, z: 25.95 });
  // Hall
  k.on(-8, F1, -5.4, 0.7, 2, 0.6, 'statue');
  k.on(8, F1, -5.4, 0.7, 2, 0.6, 'statue');
  k.on(-24, F1, 3.4, 1.2, 0.8, 0.6, 'table');
  k.on(24, F1, 3.4, 1.2, 0.8, 0.6, 'table');
  k.on(-25.4, F1, -5.4, 0.6, 1.4, 0.6, 'plant');
  k.on(25.4, F1, -5.4, 0.6, 1.4, 0.6, 'plant');
  k.on(-8, F1, 3.5, 0.7, 2.2, 0.5, 'wardrobe', { mat: 'woodDark' }); // grandfather clock
  k.pad(-24, -1, 1, 0);
  k.pad(24, -1, -1, 0);

  // ================= Upper floor furniture =================
  // Master bedroom
  k.on(-16, U, -23.6, 3.2, 0.7, 3.6, 'bed', { head: 'n' });
  k.on(-18.2, U, -25.3, 0.6, 0.6, 0.6, 'table'); k.on(-13.8, U, -25.3, 0.6, 0.6, 0.6, 'table');
  k.on(-25.4, U, -19, 0.9, 2.4, 2, 'wardrobe'); k.on(-25.4, U, -14, 0.9, 2.4, 2, 'wardrobe');
  k.on(-10, U, -25.5, 2, 1, 0.6, 'counter', { mat: 'woodDark' });
  k.on(-9, U, -10, 1, 1, 1, 'sofa');
  // Bathroom
  k.on(-3.5, U, -24.5, 2, 0.6, 1, 'bathtub');
  k.on(4.5, U, -25.5, 2, 0.9, 0.6, 'counter', { mat: 'marble' });
  k.on(0.5, U, -25.5, 0.5, 0.8, 0.7, 'toilet');
  // Guest room (around the servants' stair hole)
  k.on(11, U, -23.6, 2, 0.6, 3.2, 'bed', { head: 'n' });
  k.on(7, U, -12, 0.9, 2.4, 2, 'wardrobe');
  k.on(24, U, -12, 1.4, 0.8, 0.7, 'desk');
  // Game room
  k.on(-16, U, 9.5, 2.6, 0.9, 1.4, 'pooltable');
  for (const z of [6, 8, 10]) k.on(-25.4, U, z, 0.8, 1.8, 0.9, 'arcade');
  k.on(-12, U, 14.3, 3, 0.9, 1, 'sofa');
  // Art gallery
  for (const [x, z] of [[-20, 19], [-12, 19], [-16, 23]]) k.on(x, U, z, 0.8, 2.2, 0.8, 'statue');
  k.on(-16, U, 17, 2, 0.45, 0.6, 'bench');
  // East bedroom
  k.on(24.2, U, 9.5, 3.6, 0.7, 3.2, 'bed', { head: 'e' });
  k.on(7, U, 13, 0.9, 2.4, 2, 'wardrobe');
  k.on(12, U, 4.7, 1.4, 0.8, 0.7, 'desk');
  // Kids' room
  k.on(24.4, U, 18, 3.2, 1.2, 2, 'bed', { head: 'e' });
  k.crates(12, 24, [[0, 0, 0.8, false], [1, 0.2, 0.7, true]], U);
  k.on(21, U, 25.3, 2, 1.6, 0.6, 'wardrobe');

  // Paintings and windows (decor)
  for (const [x, y, z, nx, nz, w, h] of [
    [-16, 6.2, 25.9, 0, -1, 2.4, 1.6], [-22, 6.2, 25.9, 0, -1, 1.6, 1.2], [-10, 6.2, 25.9, 0, -1, 1.6, 1.2],
    [-25.95, 6.2, 20.5, 1, 0, 2, 1.4], [-6.15, 6.4, 20, -1, 0, 1.2, 0.9], [0, 2.4, 3.85, 0, -1, 1.8, 1.2],
    [-16, 2.2, -5.85, 0, 1, 1.6, 1.1], [16, 2.2, 3.85, 0, -1, 1.6, 1.1], [12, 6.2, -5.85, 0, 1, 1.6, 1.1]]) {
    k.deco('painting', { x, y, z, nx, nz, w, h });
  }
  for (let x = -22; x <= 22; x += 6) {
    if (Math.abs(x) > 4) k.map.windows.push({ x, y: 2.0, z: 25.99, nx: 0, nz: -1, w: 1.3, h: 1.8 });
    k.map.windows.push({ x, y: 6.3, z: 25.99, nx: 0, nz: -1, w: 1.3, h: 1.6 });
    k.map.windows.push({ x, y: 6.3, z: -25.99, nx: 0, nz: 1, w: 1.3, h: 1.6 });
  }
  for (let z = -20; z <= 20; z += 8) {
    k.map.windows.push({ x: 25.99, y: 6.3, z, nx: -1, nz: 0, w: 1.3, h: 1.6 });
    k.map.windows.push({ x: -25.99, y: 6.3, z, nx: 1, nz: 0, w: 1.3, h: 1.6 });
  }

  // Floors
  k.floor(0, 15, 12, 22, 0.01, 'marble', 2);
  k.floor(-18, -16, 16, 20, 0.01, 'concrete', 2);
  k.floor(16, -16, 20, 20, 0.01, 'tile', 1);
  k.floor(0, -16, 12, 20, 4.31, 'tile', 1);
  k.floor(-21, 9.5, 5, 6, 0.012, 'rugRed', 5);
  k.floor(17, 9.5, 11, 4, 0.012, 'rugRed', 11);
  k.floor(0, -1, 40, 2.4, 0.012, 'rugRed', 4);

  // Lights (chandeliers)
  for (const [x, y, z, i, dist] of [[0, 7.2, 16, 60, 26], [0, 3.5, -1, 40, 30], [-16, 3.5, 9.5, 30, 16], [-16, 3.5, 20.5, 30, 16],
    [17, 3.5, 9.5, 30, 16], [14, 3.5, -16, 30, 18], [0, 7.6, -1, 35, 28], [-16, 7.6, -16, 30, 18], [-16, 7.6, 9.5, 30, 16], [16, 7.6, 15, 35, 20]]) {
    k.light(x, y, z, 0xffd6a0, i, dist);
    k.deco('chandelier', { x, y: y + 0.3, z });
  }

  // Power-ups
  for (const [t, x, z, y] of [['speed', -21, -1], ['speed', 21, -1], ['speed', 12, -10], ['speed', -12, 22, U],
    ['jump', -12, -20], ['jump', 0, 8, U], ['jump', -11, 17], ['jump', 9, 22],
    ['shield', -9, -14, U], ['shield', 20, 21, U], ['shield', 24, 5], ['shield', 0, -14], ['shield', -20, -2]]) k.pickup(t, x, z, y || 0);

  k.map.chameleonSpawn = { x: -20, y: 0, z: -10, yaw: Math.PI };
  k.map.survivorSpawns = [[-1.5, 20], [1.5, 20], [0, 21.5], [-1.5, 23], [1.5, 23], [0, 24.6], [-3, 19.6], [3, 19.6]].map(([x, z]) => ({ x, z }));
  return k.finish();
}
