// Neon City: a downtown grid at night. Nine blocks split by two avenues and two streets:
// park with fountain (centre), the Chameleon's garage + construction site (north), diner and office
// tower (north-west), parking lot (north-east), convenience store + apartment with fire escape (west),
// arcade (east), basketball court (south-west), plaza with food trucks (south), gas station (south-east).
import { MapBuilder } from '../mapkit.js';

export default function build() {
  const k = new MapBuilder('city', 'Neon City', 50);
  k.map.blurb = 'Downtown at night: alleys, rooftops, a diner, an arcade and a gas station.';
  k.map.theme = { sky: 'night', ground: 'asphalt', roads: true };
  k.perimeter(22, 'cityedge');

  const tower = (x, z, w, d, h, style = 0) => k.box(x, h / 2, z, w, h, d, 'tower', { style });
  const on = (x, z, w, h, d, kind, extra, y0 = 0) => k.on(x, y0, z, w, h, d, kind, extra);

  // ---- Sidewalk / grass block floors ----
  for (const cx of [-35.5, 0, 35.5]) for (const cz of [-35.5, 0, 35.5]) {
    const w = cx === 0 ? 26 : 29, d = cz === 0 ? 26 : 29;
    k.floor(cx, cz, w, d, 0.02, cx === 0 && cz === 0 ? 'grass' : 'sidewalk', cx === 0 && cz === 0 ? 4 : 2);
  }

  // ================= Centre: park =================
  on(0, 0, 5, 0.8, 5, 'fountain');
  on(0, 0, 0.8, 2.6, 0.8, 'statue', {}, 0.8);
  for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9], [-11, 3], [11, -3], [-4, -11], [4, 11]]) k.tree(x, z);
  on(0, -7, 2, 0.45, 0.6, 'bench'); on(0, 7, 2, 0.45, 0.6, 'bench');
  on(-7, 0, 0.6, 0.45, 2, 'bench'); on(7, 0, 0.6, 0.45, 2, 'bench');
  for (const [x, z, w, d] of [[-8, -12, 7, 0.8], [8, 12, 7, 0.8], [-12, 8, 0.8, 7], [12, -8, 0.8, 7]]) k.box(x, 0.6, z, w, 1.2, d, 'hedge');
  // playground: climbing deck (crawl under it), slide steps and a trampoline
  k.dock(-6, 6, 3, 3, 1.8);
  k.stairs(-6, 7.5, 0, 1.8, 1.2, { dir: '+z', stepH: 0.3, stepD: 0.45, mat: 'hazard' });
  k.trampoline(6, 6);
  k.trampoline(-6, -6);

  // ================= North: the Chameleon's garage + construction site =================
  k.building(-5, -30, 12, 10, 5, 's', 3, { divider: false, doorW: 4, furniture: false });
  k.crates(-9.5, -33.5, [[0, 0, 1.2, true], [1.4, 0, 1, false]]);
  on(0.2, -31, 0.8, 2, 5, 'shelf');
  k.barrel(-10, -26.5);
  // scaffolding: two platform levels, stairs to the first, a trampoline up to the second
  k.box(8, 2.35, -34, 8, 0.3, 4, 'scaffold');
  for (const [x, z] of [[4.2, -35.8], [11.8, -35.8], [4.2, -32.2], [11.8, -32.2]]) k.box(x, 2.5, z, 0.25, 5, 0.25, 'dockleg');
  k.box(10, 4.85, -34, 4, 0.3, 4, 'scaffold');
  k.stairs(12.4, -28.5, 0, 2.5, 1.2, { dir: '-z', mat: 'metal' });
  k.trampoline(5.6, -34, 2.5);
  k.box(-2, 1.3, -44, 10, 2.6, 2.6, 'container');
  k.box(9, 1.3, -45, 2.6, 2.6, 8, 'container');
  for (const x of [2, 4.5]) k.box(x, 0.45, -41, 2, 0.9, 0.9, 'pipe');
  on(3, -47.5, 1.2, 2.3, 1.2, 'kiosk', { mat: 'plasticBlue' }); // portable toilet
  for (const x of [-12, -6, 0, 6, 12]) k.deco('barrier', { x, z: -22.2 });

  // ================= North-west: office tower + diner =================
  tower(-40, -40, 16, 16, 28, 0);
  k.building(-26.5, -38, 9, 12, 4.2, 'e', 1, { divider: false, furniture: false });
  on(-30.3, -38, 0.8, 1.05, 9, 'counter');
  for (const z of [-42, -40, -38, -36, -34]) on(-28.8, z, 0.5, 0.75, 0.5, 'chair');
  for (const z of [-41.5, -38, -34.5]) { on(-23.2, z, 1, 0.75, 1.3, 'table'); on(-23.2, z - 1.2, 1, 1, 0.6, 'sofa'); on(-23.2, z + 1.2, 1, 1, 0.6, 'sofa'); }
  for (const x of [-44, -38]) on(x, -30.5, 2, 1.4, 1.2, 'dumpster');
  k.deco('neon', { x: -21.75, y: 3.3, z: -38, nx: 1, nz: 0, text: 'DINER', color: 0xff3b6b });

  // ================= North-east: parking lot =================
  for (const z of [-43.5, -36, -28]) for (const x of [25, 28, 31, 37, 40, 43, 46]) {
    if ((x * 7 + z * 3) % 5 === 0) continue; // a few empty bays
    k.car(x, z, false, [0xb8312f, 0x2b5d9b, 0xdddddd, 0x2f3437, 0x3c6e47, 0x8a6d3b][Math.round(Math.abs(x * 3 + z)) % 6]);
  }
  on(23, -23.5, 2, 2.4, 2, 'kiosk');
  tower(35.5, -48, 29, 4, 15, 2);

  // ================= West: convenience store + apartment with fire escape =================
  k.building(-29, -5, 14, 10, 4.2, 'e', 2, { divider: false, furniture: false });
  for (const z of [-6.8, -3.4]) on(-30, z, 6, 1.8, 0.8, 'shelf');
  on(-24.5, -8.6, 2, 1, 0.8, 'counter');
  on(-35.4, -5, 0.8, 2.1, 6, 'fridge');
  k.deco('neon', { x: -21.75, y: 3.4, z: -5, nx: 1, nz: 0, text: '24/7', color: 0x3dff9a });
  tower(-43, 2, 12, 20, 14, 1);
  // fire escape zig-zag up the east face to the roof (14 m)
  const FX1 = -35.8, FX2 = -34.6;
  k.stairs(FX1, 11, 0, 3.5, 1.2, { dir: '-z', mat: 'metal' });
  k.box(-35.2, 3.35, 4.4, 2.4, 0.3, 1.2, 'scaffold');
  k.stairs(FX2, 5, 3.5, 3.5, 1.2, { dir: '+z', mat: 'metal' });
  k.box(-35.2, 6.85, 11.6, 2.4, 0.3, 1.2, 'scaffold');
  k.stairs(FX1, 11, 7, 3.5, 1.2, { dir: '-z', mat: 'metal' });
  k.box(-35.2, 10.35, 4.4, 2.4, 0.3, 1.2, 'scaffold');
  k.stairs(FX2, 5, 10.5, 3.5, 1.2, { dir: '+z', mat: 'metal' });
  k.box(-35.5, 13.85, 11.6, 3, 0.3, 1.2, 'scaffold');
  k.box(-43, 15.5, 6, 3, 3, 3, 'watertank');
  k.box(-46, 14.6, -4, 1.8, 1.2, 1.4, 'ac');
  k.box(-40, 14.6, -2, 1.8, 1.2, 1.4, 'ac');
  for (const z of [10.5, 12]) k.barrel(-25, z);
  on(-28, 11, 2, 1.4, 1.2, 'dumpster');

  // ================= East: arcade + tower =================
  k.building(29, 4, 14, 10, 4.2, 'w', 0, { divider: false, furniture: false });
  for (const x of [25, 26.2, 27.4, 31, 32.2, 33.4]) on(x, 0.4, 0.9, 1.8, 0.8, 'arcade');
  for (const x of [26.2, 32.2]) on(x, 6, 2.2, 0.9, 1.2, 'pooltable', { mat: 'feltBlue' });
  on(35.3, 4, 0.8, 1.05, 4, 'counter');
  k.deco('neon', { x: 21.75, y: 3.4, z: 4, nx: -1, nz: 0, text: 'ARCADE', color: 0x3dc8ff });
  tower(43, 0, 12, 26, 22, 0);
  for (const x of [26, 31]) on(x, 11.6, 2, 1.4, 1.2, 'dumpster');
  on(25, -9, 1.6, 2.2, 1.2, 'kiosk', { mat: 'plasticGreen' });
  k.trampoline(27, -3.6);
  k.box(31, 5.1, 2, 1.8, 1.2, 1.4, 'ac');

  // ================= South-west: basketball court + apartments =================
  k.floor(-30, 31, 14, 16, 0.025, 'court', 14);
  for (const [x, z, w, d] of [[-30, 22.6, 14, 0.2], [-37.1, 31, 0.2, 16.6], [-22.9, 26, 0.2, 6.6], [-22.9, 36, 0.2, 6.6]]) k.box(x, 1.5, z, w, 3, d, 'fence');
  k.deco('hoop', { x: -30, z: 24, dir: 1 }); k.deco('hoop', { x: -30, z: 38, dir: -1 });
  tower(-44, 40, 10, 18, 18, 2);
  for (const [x, z] of [[-26, 45], [-32, 46], [-38, 26]]) k.tree(x, z);
  for (const [x, z, w, d] of [[-30, 42, 12, 0.8], [-24, 47, 0.8, 5]]) k.box(x, 0.6, z, w, 1.2, d, 'hedge');

  // ================= South: plaza =================
  on(-6, 23, 4, 2.6, 1.4, 'busstop');
  k.box(-7, 1.5, 31, 5, 3, 2.4, 'foodtruck', { color: 0xff7a1a });
  k.box(7, 1.5, 31, 5, 3, 2.4, 'foodtruck', { color: 0x2bb3c0 });
  on(0, 37, 4, 0.8, 4, 'fountain');
  on(-4, 41.5, 2, 0.45, 0.6, 'bench'); on(4, 41.5, 2, 0.45, 0.6, 'bench');
  for (const [x, z] of [[-10, 26], [10, 26], [-10, 40], [10, 40]]) k.tree(x, z);
  on(5, 23.2, 1.2, 2.3, 1.2, 'kiosk', { mat: 'plasticRed' });
  tower(0, 48, 26, 4, 12, 1);

  // ================= South-east: gas station =================
  k.box(32, 4.65, 32, 12, 0.3, 8, 'canopy');
  for (const [x, z] of [[27, 29], [37, 29], [27, 35], [37, 35]]) k.box(x, 2.25, z, 0.5, 4.5, 0.5, 'dockleg');
  for (const x of [29.5, 34.5]) on(x, 32, 0.8, 1.6, 1.2, 'pump');
  k.car(29.5, 34.8, true, 0x6b2fb3);
  k.building(42, 43, 12, 10, 4.2, 'n', 2, { divider: false, furniture: true });
  k.trampoline(32, 25.4);
  on(25, 45, 1, 1.2, 1, 'fridge');
  k.deco('neon', { x: 42, y: 3.4, z: 37.75, nx: 0, nz: -1, text: 'GAS', color: 0xffc23d });

  // ================= Streets =================
  const cars = [
    [-19.8, -35, false, 0x2b5d9b], [-14.2, -28, false, 0xdddddd], [-14.2, 40, false, 0xf2c200], [-14.2, 5, false, 0x8b1e1e], [-19.8, -5, false, 0x2f3437],
    [14.2, -40, false, 0x3c6e47], [19.8, -30, false, 0xf2c200], [19.8, 6, false, 0xdddddd], [14.2, 35, false, 0x2b5d9b], [19.8, 42, false, 0x8b1e1e],
    [-35, -19.8, true, 0xdddddd], [-28, -14.2, true, 0x2f3437], [4, -19.8, true, 0xb8312f], [34, -14.2, true, 0xf2c200], [42, -19.8, true, 0x3c6e47],
    [-40, 19.8, true, 0x2b5d9b], [-30, 14.2, true, 0xf2c200], [8, 14.2, true, 0xdddddd], [-4, 19.8, true, 0x2f3437], [30, 19.8, true, 0xb8312f], [42, 14.2, true, 0x8a6d3b],
  ];
  for (const [x, z, ax, c] of cars) k.car(x, z, ax, c);
  k.bus(-19.4, 30, false);
  for (const [x, z] of [[-13.4, -13.4], [13.4, -13.4], [-13.4, 13.4], [13.4, 13.4], [-20.6, -20.6], [20.6, 20.6], [-20.6, 20.6], [20.6, -20.6]]) k.deco('trafficlight', { x, z });
  for (const [x, z] of [[-24, -21.6], [24, 21.6], [-21.6, 24], [21.6, -24], [-30, 21.6], [30, -21.6], [-8, -12.6], [8, 12.6], [-12.6, -2], [12.6, 2]]) k.deco('streetlamp', { x, z });

  k.pad(17, -30, 0, 1);
  k.pad(-30, 17, 1, 0);
  k.pad(0, 43.5, 0, -1);
  k.pad(40, -17, -1, 0);

  // ---- Lights ----
  for (const [x, z] of [[-17, -17], [17, -17], [-17, 17], [17, 17]]) k.light(x, 6.5, z, 0xffc98a, 55, 30);
  k.light(0, 3.5, 0, 0x7fe8ff, 30, 16);
  k.light(-26.5, 3.6, -38, 0xff8fb0, 25, 12);
  k.light(-29, 3.6, -5, 0xd8ffe8, 25, 14);
  k.light(29, 3.6, 4, 0x7fb8ff, 30, 14);
  k.light(32, 4.2, 32, 0xffffff, 45, 18);
  k.light(0, 5, 32, 0xffd59a, 35, 20);

  // ---- Power-ups ----
  for (const [t, x, z, y] of [
    ['speed', -3, -10], ['speed', 30, -40], ['speed', -30, -1.5], ['speed', 0, 28], ['speed', -43, 10, 14],
    ['jump', 8, -34, 2.5], ['jump', -24, -45], ['jump', 44, 25], ['jump', -30, 31], ['jump', 3, 3],
    ['shield', -26, -42.8], ['shield', 29, 8], ['shield', 32, 32, 4.8], ['shield', -9, 44], ['shield', 10, -36, 5.0], ['shield', -33, -2]]) k.pickup(t, x, z, y || 0);

  k.map.chameleonSpawn = { x: -5, y: 0, z: -31, yaw: Math.PI };
  k.map.survivorSpawns = [[-4, -3], [4, -3], [-4, 3], [4, 3], [0, -4.5], [0, 4.5], [-4.5, 0], [4.5, 0]].map(([x, z]) => ({ x, z }));
  return k.finish();
}
