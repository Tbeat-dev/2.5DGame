import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BASIC_ATTACK_RING_FADE_SEC,
  BASIC_ATTACK_RING_HOLD_SEC,
  HERO_SKILL_TARGET_CONFIGS,
  HERO_TRUE_BASIC_ATTACK_RANGES,
  MELEE_DASH_SKILL_RANGE,
  MELEE_DISPLAY_BASIC_RANGE,
  RANGED_BASIC_ATTACK_RANGE,
  RANGED_SKILL_MAX_RANGE,
  SMART_CAST_THRESHOLD_MS,
  aimAngleToThreeRotY,
  clampAimPointToRange,
  computeBasicAttackRingAlpha,
  findTargetedEnemyIds,
  getEffectiveSkillTargetConfig,
  resolveEffectiveBasicAttackRange,
  resolveJoystickAimTarget,
  resolveSmartCastTarget,
  type SkillIndicatorType,
  type TargetableUnit,
} from './skillTargeting';
import { FLASH_SPELL_RANGE } from './keybindings';
import type { HeroId } from './types';

const ALL_HEROES: HeroId[] = [
  'zoro',
  'apocalypse',
  'chopper',
  'panda',
  'thor',
  'naruto',
  'kakashi',
  'doraemon',
  'luffy',
  'sasuke',
];

test('HERO_SKILL_TARGET_CONFIGS covers every hero and all 4 indicator types', () => {
  assert.equal(SMART_CAST_THRESHOLD_MS, 150);
  const seenTypes = new Set<SkillIndicatorType>();

  for (const heroId of ALL_HEROES) {
    const cfg = HERO_SKILL_TARGET_CONFIGS[heroId];
    assert.ok(cfg, `Missing targeting config for ${heroId}`);
    for (const slot of ['q', 'e', 'r'] as const) {
      const sk = cfg[slot];
      assert.equal(sk.key, slot.toUpperCase());
      assert.ok(sk.castRange > 0, `${heroId}.${slot} castRange must be > 0`);
      assert.ok(sk.cooldown >= 0, `${heroId}.${slot} cooldown must be >= 0`);
      seenTypes.add(sk.type);
      if (sk.type === 'direction') {
        assert.ok((sk.width ?? 0) > 0, `${heroId}.${slot} direction requires width`);
      } else if (sk.type === 'cone') {
        assert.ok((sk.angle ?? 0) > 0, `${heroId}.${slot} cone requires angle`);
      } else if (sk.type === 'area' || sk.type === 'self') {
        assert.ok((sk.radius ?? 0) > 0, `${heroId}.${slot} ${sk.type} requires radius`);
      }
    }
  }

  assert.deepEqual(
    [...seenTypes].sort(),
    ['area', 'cone', 'direction', 'self'],
    'All 4 indicator types must be represented'
  );
});

test('getEffectiveSkillTargetConfig resolves dynamic recasts for Zoro, Sasuke, and Kakashi', () => {
  const baseActor = {
    heroId: 'zoro' as HeroId,
    reflectCharges: 0,
    sasukeIndraReadyTimer: 0,
    sasukeCounterMarkTimer: 0,
    kakashiBorrowedHeroId: null as HeroId | null,
  };

  assert.equal(getEffectiveSkillTargetConfig(baseActor, 'r').type, 'self');
  const zoroReflect = getEffectiveSkillTargetConfig({ ...baseActor, reflectCharges: 2 }, 'r');
  assert.equal(zoroReflect.type, 'direction');
  assert.equal(zoroReflect.castRange, MELEE_DASH_SKILL_RANGE);

  const sasukeBase = { ...baseActor, heroId: 'sasuke' as HeroId };
  assert.equal(getEffectiveSkillTargetConfig(sasukeBase, 'e').type, 'self');
  assert.equal(
    getEffectiveSkillTargetConfig({ ...sasukeBase, sasukeCounterMarkTimer: 3 }, 'e').type,
    'area'
  );
  assert.equal(getEffectiveSkillTargetConfig(sasukeBase, 'r').type, 'self');
  assert.equal(
    getEffectiveSkillTargetConfig({ ...sasukeBase, sasukeIndraReadyTimer: 4 }, 'r').type,
    'area'
  );

  const kakashiCopy = getEffectiveSkillTargetConfig(
    { ...baseActor, heroId: 'kakashi', kakashiBorrowedHeroId: 'luffy' },
    'q'
  );
  assert.equal(kakashiCopy.key, 'Q');
  assert.equal(kakashiCopy.type, HERO_SKILL_TARGET_CONFIGS.luffy.e.type);
  assert.equal(kakashiCopy.width, HERO_SKILL_TARGET_CONFIGS.luffy.e.width);
});

test('clampAimPointToRange clamps distance to castRange and preserves interior points', () => {
  const inside = clampAimPointToRange(100, 200, 160, 280, 300, 0);
  assert.equal(inside.targetX, 160);
  assert.equal(inside.targetY, 280);
  assert.ok(Math.abs(inside.distance - 100) < 1e-6);

  const outside = clampAimPointToRange(100, 200, 700, 200, 250, 0);
  assert.ok(Math.abs(outside.targetX - 350) < 1e-6);
  assert.ok(Math.abs(outside.targetY - 200) < 1e-6);
  assert.ok(Math.abs(outside.distance - 250) < 1e-6);
  assert.ok(Math.abs(outside.aimAngle - 0) < 1e-6);

  const zero = clampAimPointToRange(100, 200, 100, 200, 250, Math.PI / 3);
  assert.equal(zero.targetX, 100);
  assert.equal(zero.targetY, 200);
  assert.equal(zero.aimAngle, Math.PI / 3);
});

test('resolveSmartCastTarget locks nearest alive enemy in range and falls back to facingAngle', () => {
  const cfg = HERO_SKILL_TARGET_CONFIGS.zoro.q; // direction, castRange 212
  const enemies: TargetableUnit[] = [
    { id: 1, x: 50, y: 0, radius: 18, alive: false }, // dead -> ignored
    { id: 2, x: 205, y: 0, radius: 18, alive: true }, // farther inside 212 + 18
    { id: 3, x: 0, y: 150, radius: 18, alive: true }, // nearest alive -> South (+PI/2)
  ];

  const locked = resolveSmartCastTarget(0, 0, 0, cfg, enemies);
  assert.equal(locked.lockedEnemyId, 3);
  assert.ok(Math.abs(locked.aimAngle - Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(locked.targetY - 150) < 1e-6);

  // Out of range -> fallback to facingAngle (-PI/2 = North)
  const farEnemies: TargetableUnit[] = [{ id: 9, x: 900, y: 0, radius: 18, alive: true }];
  const fallback = resolveSmartCastTarget(0, 0, -Math.PI / 2, cfg, farEnemies);
  assert.equal(fallback.lockedEnemyId, null);
  assert.ok(Math.abs(fallback.aimAngle - -Math.PI / 2) < 1e-6);
  assert.ok(Math.abs(fallback.targetY - -cfg.castRange) < 1e-6);

  // Self skill stays centered on player
  const selfRes = resolveSmartCastTarget(42, 84, 1.2, HERO_SKILL_TARGET_CONFIGS.panda.q, enemies);
  assert.equal(selfRes.targetX, 42);
  assert.equal(selfRes.targetY, 84);
  assert.equal(selfRes.aimAngle, 1.2);
});

test('findTargetedEnemyIds accurately matches self, direction, cone, area, and cancel states', () => {
  const enemies: TargetableUnit[] = [
    { id: 1, x: 120, y: 0, radius: 18, alive: true }, // directly East at 120
    { id: 2, x: 120, y: 110, radius: 18, alive: true }, // offset South-East (~42.5 deg, dist ~163)
    { id: 3, x: -120, y: 0, radius: 18, alive: true }, // behind (West)
    { id: 4, x: 400, y: 0, radius: 18, alive: true }, // East at 400
    { id: 5, x: 100, y: 0, radius: 18, alive: false }, // dead
  ];

  // Self circle radius 150 -> hits #1 and #3 (dist 120 <= 150+18), misses #2 (163 <= 168 hits!), let's use radius 130
  const selfHits = findTargetedEnemyIds(
    {
      active: true,
      isCanceled: false,
      type: 'self',
      castRange: 130,
      width: 0,
      angleDeg: 0,
      radius: 130,
      requiresTarget: false,
      originX: 0,
      originY: 0,
      targetX: 0,
      targetY: 0,
      aimAngle: 0,
    },
    enemies
  );
  assert.deepEqual(selfHits, [1, 3]);

  // Direction arrow East length 300, width 80 (halfWidth 40) -> hits only #1
  const dirHits = findTargetedEnemyIds(
    {
      active: true,
      isCanceled: false,
      type: 'direction',
      castRange: 300,
      width: 80,
      angleDeg: 0,
      radius: 0,
      requiresTarget: false,
      originX: 0,
      originY: 0,
      targetX: 300,
      targetY: 0,
      aimAngle: 0,
    },
    enemies
  );
  assert.deepEqual(dirHits, [1]);

  // Cone East length 260, angle 100 deg -> hits #1 and #2 (42.5 deg <= 50 deg), misses #3 (behind) & #4 (too far)
  const coneHits = findTargetedEnemyIds(
    {
      active: true,
      isCanceled: false,
      type: 'cone',
      castRange: 260,
      width: 0,
      angleDeg: 100,
      radius: 0,
      requiresTarget: false,
      originX: 0,
      originY: 0,
      targetX: 260,
      targetY: 0,
      aimAngle: 0,
    },
    enemies
  );
  assert.deepEqual(coneHits, [1, 2]);

  // Area AoE at (400, 0) radius 90 -> hits only #4
  const areaHits = findTargetedEnemyIds(
    {
      active: true,
      isCanceled: false,
      type: 'area',
      castRange: 500,
      width: 0,
      angleDeg: 0,
      radius: 90,
      requiresTarget: false,
      originX: 0,
      originY: 0,
      targetX: 400,
      targetY: 0,
      aimAngle: 0,
    },
    enemies
  );
  assert.deepEqual(areaHits, [4]);

  // Single-target area skill (e.g. Thor Q) locks nearest to cursor inside castRange
  const singleLock = findTargetedEnemyIds(
    {
      active: true,
      isCanceled: false,
      type: 'area',
      castRange: 500,
      width: 0,
      angleDeg: 0,
      radius: 90,
      requiresTarget: true,
      originX: 0,
      originY: 0,
      targetX: 115,
      targetY: 95,
      aimAngle: 0,
    },
    enemies
  );
  assert.deepEqual(singleLock, [2]);

  // Canceled indicator highlights nobody
  const canceled = findTargetedEnemyIds(
    {
      active: true,
      isCanceled: true,
      type: 'self',
      castRange: 500,
      width: 0,
      angleDeg: 0,
      radius: 500,
      requiresTarget: false,
      originX: 0,
      originY: 0,
      targetX: 0,
      targetY: 0,
      aimAngle: 0,
    },
    enemies
  );
  assert.deepEqual(canceled, []);
});

test('resolveJoystickAimTarget clamps magnitude and rotates by camera yaw', () => {
  // Deadzone keeps fallbackAngle
  const dead = resolveJoystickAimTarget(10, 20, 0.01, -0.02, 400, Math.PI / 4, 0);
  assert.equal(dead.aimAngle, Math.PI / 4);

  // Over-unit vector is clamped to castRange
  const full = resolveJoystickAimTarget(0, 0, 2, 0, 300, 0, 0);
  assert.ok(Math.abs(full.targetX - 300) < 1e-6);
  assert.ok(Math.abs(full.targetY) < 1e-6);

  // Rotated 90 deg by camera yaw maps +X drag to +Y
  const yawed = resolveJoystickAimTarget(0, 0, 1, 0, 200, 0, Math.PI / 2);
  assert.ok(Math.abs(yawed.targetX) < 1e-5);
  assert.ok(Math.abs(yawed.targetY - 200) < 1e-5);
});

test('aimAngleToThreeRotY maps 2D ground angles to matching Three.js +X rotated vectors', () => {
  // In Three.js, rotating local (1, 0, 0) around +Y by rotY yields (cos(rotY), 0, -sin(rotY)).
  // We need that to equal (cos(aimAngle), 0, sin(aimAngle)).
  for (const angle of [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2, -2.3]) {
    const rotY = aimAngleToThreeRotY(angle);
    const x3d = Math.cos(rotY);
    const z3d = -Math.sin(rotY);
    assert.ok(Math.abs(x3d - Math.cos(angle)) < 1e-6);
    assert.ok(Math.abs(z3d - Math.sin(angle)) < 1e-6);
  }
});

test('resolveEffectiveBasicAttackRange returns true hitbox range for all 10 heroes and dynamic buffs', () => {
  const baseState = {
    scatterShots: 0,
    narutoShots: 0,
    narutoQBuffTimer: 0,
    kakashiEmpowerTimer: 0,
    sasukeSusanooTimer: 0,
  };

  for (const heroId of ALL_HEROES) {
    const expected = HERO_TRUE_BASIC_ATTACK_RANGES[heroId];
    assert.ok(expected > 0, `${heroId} true attackRange must be positive`);
    assert.equal(resolveEffectiveBasicAttackRange({ heroId, ...baseState }), expected);
  }

  // Melee heroes match real hitbox reaches (NOT inflated AI range 336)
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'zoro', ...baseState }), 92);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'zoro', ...baseState, scatterShots: 3 }), 124);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'panda', ...baseState }), 100);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'naruto', ...baseState }), 114);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'kakashi', ...baseState }), 114);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'luffy', ...baseState }), 109);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'sasuke', ...baseState }), 118);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'sasuke', ...baseState, sasukeSusanooTimer: 5 }), 138);

  // Ranged heroes match 3x melee MOBA attack range (7.5m = 105 world units)
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'chopper', ...baseState }), 105);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'thor', ...baseState }), 105);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'doraemon', ...baseState }), 105);
  assert.equal(resolveEffectiveBasicAttackRange({ heroId: 'apocalypse', ...baseState }), 105);

  // Naruto Q summons a 3s Shadow Clone instead of switching to 480-range projectiles
  assert.equal(
    resolveEffectiveBasicAttackRange({
      heroId: 'naruto',
      ...baseState,
      narutoShots: 4,
      narutoQBuffTimer: 6,
    }),
    114
  );

  // Kakashi empowered basic attack extends range to 212 (4x melee basic)
  assert.equal(
    resolveEffectiveBasicAttackRange({
      heroId: 'kakashi',
      ...baseState,
      kakashiEmpowerTimer: 4,
    }),
    212
  );
});

test('balanced skill ranges enforce 4x basic (212) for dashes/melee and 2x basic (210) for ranged heroes', () => {
  assert.equal(MELEE_DISPLAY_BASIC_RANGE, 53);
  assert.equal(MELEE_DASH_SKILL_RANGE, MELEE_DISPLAY_BASIC_RANGE * 4);
  assert.equal(MELEE_DASH_SKILL_RANGE, 212);
  assert.equal(RANGED_BASIC_ATTACK_RANGE, 105);
  assert.equal(RANGED_SKILL_MAX_RANGE, RANGED_BASIC_ATTACK_RANGE * 2);
  assert.equal(RANGED_SKILL_MAX_RANGE, 210);
  assert.equal(FLASH_SPELL_RANGE, MELEE_DASH_SKILL_RANGE);

  const rangedHeroes: HeroId[] = ['apocalypse', 'chopper', 'thor', 'doraemon'];
  for (const heroId of rangedHeroes) {
    assert.equal(HERO_TRUE_BASIC_ATTACK_RANGES[heroId], RANGED_BASIC_ATTACK_RANGE);
    const cfg = HERO_SKILL_TARGET_CONFIGS[heroId];
    for (const slot of ['q', 'e', 'r'] as const) {
      assert.ok(
        cfg[slot].castRange <= RANGED_SKILL_MAX_RANGE,
        `${heroId}.${slot} range ${cfg[slot].castRange} exceeds 2x basic (${RANGED_SKILL_MAX_RANGE})`
      );
    }
  }

  const dashSlots: Array<[HeroId, 'q' | 'e' | 'r']> = [
    ['zoro', 'q'],
    ['panda', 'e'],
    ['panda', 'r'],
    ['naruto', 'e'],
    ['kakashi', 'e'],
    ['luffy', 'e'],
    ['sasuke', 'q'],
  ];
  for (const [heroId, slot] of dashSlots) {
    assert.equal(
      HERO_SKILL_TARGET_CONFIGS[heroId][slot].castRange,
      MELEE_DASH_SKILL_RANGE,
      `${heroId}.${slot} dash must equal 4x melee basic (${MELEE_DASH_SKILL_RANGE})`
    );
  }

  // Dynamic recasts also obey 4x basic cap
  assert.equal(
    getEffectiveSkillTargetConfig(
      { heroId: 'sasuke', reflectCharges: 0, sasukeIndraReadyTimer: 0, sasukeCounterMarkTimer: 3, kakashiBorrowedHeroId: null },
      'e'
    ).castRange,
    MELEE_DASH_SKILL_RANGE
  );
  assert.equal(
    getEffectiveSkillTargetConfig(
      { heroId: 'sasuke', reflectCharges: 0, sasukeIndraReadyTimer: 3, sasukeCounterMarkTimer: 0, kakashiBorrowedHeroId: null },
      'r'
    ).castRange,
    MELEE_DASH_SKILL_RANGE
  );
});

test('computeBasicAttackRingAlpha stays hidden at 0, solid during hold, and fades cleanly to 0', () => {
  assert.equal(computeBasicAttackRingAlpha(0), 0);
  assert.equal(computeBasicAttackRingAlpha(-0.5), 0);
  assert.equal(computeBasicAttackRingAlpha(BASIC_ATTACK_RING_HOLD_SEC), 1);
  assert.equal(computeBasicAttackRingAlpha(BASIC_ATTACK_RING_FADE_SEC), 1);
  const mid = computeBasicAttackRingAlpha(BASIC_ATTACK_RING_FADE_SEC * 0.5);
  assert.ok(mid > 0.45 && mid < 0.55);
});
