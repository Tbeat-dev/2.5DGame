// Single source of truth for Liên Quân-style range-based basic attack stats.
// No hero leveling or per-level stat scaling exists in this game.

export const BALANCE = {
  damage: 1,
  attackSpeed: 1,
  range: 1,
};

// Uniform distance conversion from config units to 2D engine world units
// (3 meters in Three.js world space per config unit, where 1m = WORLD_SCALE_K = 14).
export const HERO_UNIT_TO_WORLD = 42;

export const ARCHETYPE_CONFIG = {
  marksman: {
    label: 'Xạ Thủ',
    type: 'projectile',
    range: 2.5,
    damage: 70,
    attackSpeed: 1.0,
    hitDelay: 0.15,
    speed: 18,
    width: 0.3,
    dash: 0,
    coneDeg: 0,
    maxTargets: 1,
    critChance: 0.15,
    critMultiplier: 2.0,
  },
  assassin: {
    label: 'Sát Thủ',
    type: 'cone',
    coneDeg: 70,
    range: 2.2,
    damage: 85,
    attackSpeed: 1.1,
    hitDelay: 0.1,
    dash: 1.0,
    speed: 0,
    width: 0,
    maxTargets: 1,
    critChance: 0.1,
    critMultiplier: 1.9,
  },
  fighter: {
    label: 'Đấu Sĩ',
    type: 'cone',
    coneDeg: 120,
    range: 2.6,
    damage: 68,
    attackSpeed: 0.95,
    hitDelay: 0.18,
    dash: 0,
    speed: 0,
    width: 0,
    maxTargets: 3,
    critChance: 0.05,
    critMultiplier: 1.75,
  },
  mage: {
    label: 'Pháp Sư',
    type: 'projectile',
    range: 2.5,
    damage: 50,
    attackSpeed: 0.85,
    hitDelay: 0.22,
    speed: 13,
    width: 0.4,
    dash: 0,
    coneDeg: 0,
    maxTargets: 1,
    critChance: 0,
    critMultiplier: 1,
  },
};

export const HERO_ARCHETYPE_BY_ID = {
  apocalypse: 'marksman',
  naruto: 'assassin',
  kakashi: 'assassin',
  sasuke: 'assassin',
  zoro: 'fighter',
  panda: 'fighter',
  luffy: 'fighter',
  thor: 'mage',
  doraemon: 'mage',
  chopper: 'mage',
};

export const ARCHETYPE_SWITCH_HOTKEYS = [
  { keyCode: 'Digit1', archetype: 'marksman', heroId: 'apocalypse' },
  { keyCode: 'Digit2', archetype: 'assassin', heroId: 'naruto' },
  { keyCode: 'Digit3', archetype: 'fighter', heroId: 'zoro' },
  { keyCode: 'Digit4', archetype: 'mage', heroId: 'thor' },
];
