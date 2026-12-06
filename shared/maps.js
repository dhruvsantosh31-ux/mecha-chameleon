// Map registry + rules shared by every map.
import yard from './maps/yard.js';
import mansion from './maps/mansion.js';
import city from './maps/city.js';
export { hasLineOfSight, bodyBlocked } from './mapkit.js';

export const MAPS = { yard: yard(), mansion: mansion(), city: city() };
export const MAP_IDS = Object.keys(MAPS);
export const getMap = (id) => MAPS[id] || MAPS.yard;

// Bouncing and launching
export const TRAMPOLINE_BOUNCE = 16;
export const LAUNCH_UP = 12;
export const LAUNCH_FORWARD = 15;

// Power-ups: speed (run faster), jump (jump & bounce higher), shield (survivors only, blocks one knife hit)
export const POWERUP_TYPES = {
  speed: { label: 'Speed Boost', seconds: 8, color: 0xffb020 },
  jump: { label: 'Jump Boost', seconds: 10, color: 0x40ff80 },
  shield: { label: 'Shield', seconds: 25, color: 0x40b0ff },
};
export const POWERUP_RESPAWN_MS = 25000;

// Special abilities (cooldowns are enforced by the server).
export const ABILITIES = {
  decoy: { role: 'survivor', key: 'KeyV', keyLabel: 'V', label: 'Decoy', icon: '👥', cooldownMs: 20000,
    hint: 'Send a running copy of yourself to fool the Chameleon' },
  smoke: { role: 'survivor', key: 'KeyB', keyLabel: 'B', label: 'Smoke', icon: '💨', cooldownMs: 25000,
    hint: 'Drop a smoke cloud that also blocks scans' },
  leap: { role: 'chameleon', key: 'KeyR', keyLabel: 'R', label: 'Leap', icon: '🦎', cooldownMs: 8000,
    hint: 'Pounce forward' },
  pulse: { role: 'chameleon', key: 'KeyT', keyLabel: 'T', label: 'Slow Pulse', icon: '🌀', cooldownMs: 20000,
    hint: 'Slow every survivor around you' },
};
export const DECOY = { seconds: 8, speed: 5.2 };
export const SMOKE = { seconds: 9, radius: 4.5 };
export const PULSE = { radius: 9, slowMs: 3500, slowFactor: 0.5 };

// Emotes: keys 1-4 for everyone; the Chameleon also plays a random kill emote on every elimination.
export const EMOTES = {
  wave: { icon: '👋', label: 'Wave' },
  dance: { icon: '🕺', label: 'Dance' },
  taunt: { icon: '😜', label: 'Taunt' },
  flex: { icon: '💪', label: 'Flex' },
  slash: { icon: '🔪', label: 'Blade Twirl' },
  stomp: { icon: '😈', label: 'Victory Stomp' },
};
export const EMOTE_KEYS = ['wave', 'dance', 'taunt', 'flex'];
export const KILL_EMOTES = ['slash', 'stomp', 'flex', 'dance'];
export const EMOTE_MS = 2200;
