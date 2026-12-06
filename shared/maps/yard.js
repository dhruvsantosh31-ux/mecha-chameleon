// Rustwater Yard: a daylight shipping yard with five buildings, containers and a water tower.
import { MapBuilder } from '../mapkit.js';

export default function build() {
  const k = new MapBuilder('yard', 'Rustwater Yard', 45);
  k.map.blurb = 'Sunny shipping yard: containers, rooftops, a water tower.';
  k.map.theme = { sky: 'day', ground: 'asphalt', grassEdge: true, skyline: true, lamps: true };
  k.perimeter(6);

  k.building(-26, -26, 14, 10, 4.2, 'se', 0);
  k.building(26, -24, 12, 12, 4.2, 'sw', 1);
  k.building(-24, 24, 12, 12, 4.2, 'ne', 2);
  k.building(26, 26, 14, 10, 4.2, 'nw', 0);
  // Warehouse: the Chameleon's start. No inner wall and wide garage doors so it can get out fast.
  k.building(0, -34, 16, 8, 5, 'sn', 3, { divider: false, doorW: 4 });
  k.map.gates = k.map.gates.filter((g) => g.z > -34); // shutter only on the yard-facing door

  // Rooftop AC units
  k.box(28.5, 5.1, -27, 1.8, 1.2, 1.4, 'ac');
  k.box(23, 5.0, -21, 1.2, 1.0, 1.2, 'ac');
  k.box(-21, 5.1, 27, 1.8, 1.2, 1.4, 'ac');
  k.box(30, 5.1, 24, 1.8, 1.2, 1.4, 'ac');
  k.box(-22, 5.0, -29, 1.4, 1.0, 1.2, 'ac');
  k.box(-4, 5.9, -35, 2.2, 1.2, 1.6, 'ac');

  // Stairs up the west side of the first building
  for (let i = 1; i <= 11; i++) {
    const hgt = 0.4 * i;
    k.box(-34.4, hgt / 2, -21.2 - 0.6 * (i - 1), 1.4, hgt, 0.6, 'stairs');
  }

  // Shipping containers
  k.box(-6, 1.3, -14, 12, 2.6, 2.6, 'container');
  k.box(8, 1.3, -10, 2.6, 2.6, 12, 'container');
  k.box(8, 3.9, -12, 2.6, 2.6, 6, 'container');
  k.box(-12, 1.3, 6, 2.6, 2.6, 12, 'container');
  k.box(4, 1.3, 14, 12, 2.6, 2.6, 'container');
  k.box(-34, 1.3, 0, 2.6, 2.6, 10, 'container');
  k.box(36, 1.3, 2, 2.6, 2.6, 12, 'container');
  k.box(16, 1.3, 36, 12, 2.6, 2.6, 'container');
  k.box(-14, 1.3, 38, 10, 2.6, 2.6, 'container');

  k.crates(0, 0, [[0, 0, 1.6, true], [1.8, 0.4, 1.2, false], [-1.4, 1.5, 1.2, false], [0.6, -1.9, 1.4, true]]);
  k.crates(18, 8, [[0, 0, 1.4, false], [1.6, 0, 1.4, true], [0.8, 1.6, 1.2, false]]);
  k.crates(-20, -8, [[0, 0, 1.6, true], [-1.8, 0.4, 1.2, false], [0, 2, 1.2, false]]);
  k.crates(-4, 26, [[0, 0, 1.4, true], [1.8, -0.6, 1.2, false]]);
  k.crates(22, -6, [[0, 0, 1.2, false], [0, 1.4, 1.2, true]]);
  k.crates(-38, -38, [[0, 0, 1.6, true], [2, 0, 1.4, false]]);
  k.crates(38, -38, [[0, 0, 1.6, false], [0, 2, 1.4, true]]);
  k.crates(38, 38, [[0, 0, 1.4, true]]);
  k.crates(-38, 38, [[0, 0, 1.4, false], [1.6, 0.4, 1.2, true]]);
  k.crates(-30, 12, [[0, 0, 1.2, false], [1.3, 0.2, 1.2, true]]);

  for (const [x, z, w, d] of [[-2, -24, 10, 0.8], [16, 20, 0.8, 10], [-24, 12, 8, 0.8], [30, -10, 0.8, 8], [-36, -18, 0.8, 10], [0, 32, 10, 0.8]]) {
    k.box(x, 0.6, z, w, 1.2, d, 'hedge');
  }
  for (const [x, z] of [[-16, -32], [16, -36], [34, 14], [-36, 24], [12, 28], [-8, -4]]) k.box(x, 2.5, z, 1.8, 5, 1.8, 'pillar');

  k.dock(-18, -18, 6, 4);
  k.dock(20, 14, 4, 6);
  k.dock(-6, 18, 6, 4);
  k.dock(30, -32, 6, 4);

  // Water tower
  k.box(38, 8, -20, 5, 0.3, 5, 'dock');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(38 + sx * 2.2, 3.925, -20 + sz * 2.2, 0.35, 7.85, 0.35, 'dockleg');
  k.box(38, 9.65, -20, 3, 3, 3, 'watertank');

  k.car(-8, 34, true, 0xb8312f);
  k.car(14, -28, false, 0x2b5d9b);
  k.car(-30, 6, false, 0xe0e0e0);
  k.car(30, 8, true, 0x2f3437);
  k.car(-20, -38, true, 0xd9a52b);

  for (const [x, z] of [[-42, -8], [-42, 10], [-42, 32], [42, -30], [42, 26], [-10, -42], [24, -42],
    [-28, 42], [32, 42], [4, 42], [-10, -24], [20, -12], [-20, 0], [6, 24], [-30, -40], [42, 40]]) k.tree(x, z);
  for (const [x, z] of [[10, -20], [10.9, -20.5], [10.3, -21.3], [-26, -14], [-25.2, -14.4], [24, 33], [24.8, 33.3], [-38, 14], [-37.2, 14.6]]) k.barrel(x, z);
  for (const [x, z] of [[-26, -19], [26, -16], [-24, 16], [26, 18.5], [11, -33], [14, 0], [38, -14.5]]) k.trampoline(x, z);

  k.pad(-2, -19, 0, -1);
  k.pad(24, 10, -1, 0);
  k.pad(-12, 30, 1, 0);
  k.pad(-38, -6, 0, 1);

  for (const [t, x, z, y] of [['speed', -14, -22], ['speed', 20, -14], ['speed', -22, 35], ['speed', 32, -2], ['speed', 24, -27, 4.5],
    ['jump', -29, -23.5], ['jump', 8, 24], ['jump', 38, -30], ['jump', 0, -27],
    ['shield', -37, -30], ['shield', -24, 33], ['shield', 40, 12], ['shield', 6, -26], ['shield', 38, -18, 8.15]]) k.pickup(t, x, z, y || 0);

  for (const [x, z] of [[-12, -4], [12, 4], [-12, 22], [14, -22], [-30, -12], [32, 18]]) k.deco('lamp', { x, z });

  k.map.chameleonSpawn = { x: -3, y: 0, z: -33, yaw: Math.PI };
  k.map.survivorSpawns = [[-3, 6], [3, 6], [-3, 9], [3, 9], [0, 4], [-6, 10], [6, 10], [0, 11]].map(([x, z]) => ({ x, z }));
  return k.finish();
}
