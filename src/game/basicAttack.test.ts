import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHETYPE_CONFIG,
  BALANCE,
  HERO_UNIT_TO_WORLD,
} from '../../heroes.config.js';
import {
  computeAssassinDashDistance,
  isKakashiEmpoweredActive,
  isNarutoQShotsActive,
  resolveActorBasicAttackStats,
  resolveHeroArchetype,
  resolveHeroBasicAttackStats,
  resolveHeroIdForSwitchHotkey,
  rollBasicAttackDamage,
  selectBasicAttackTarget,
  selectConeHitTargets,
  shouldAssassinDash,
  type BasicAttackTargetCandidate,
} from './basicAttack';
import { DEFAULT_KEY_BINDINGS } from './keybindings';

test('heroes.config.js defines the 4 Liên Quân archetypes and BALANCE scales damage, attackSpeed, and range uniformly', () => {
  const m = resolveHeroBasicAttackStats('apocalypse');
  assert.equal(m.archetype, 'marksman');
  assert.equal(m.type, 'projectile');
  assert.equal(m.rangeWorld, 8 * HERO_UNIT_TO_WORLD * BALANCE.range);
  assert.equal(m.damage, 70 * BALANCE.damage);
  assert.equal(m.attackSpeed, 1.0 * BALANCE.attackSpeed);
  assert.equal(m.hitDelay, 0.15);
  assert.equal(m.speedWorld, 18 * HERO_UNIT_TO_WORLD);
  assert.equal(m.widthWorld, 0.3 * HERO_UNIT_TO_WORLD);
  assert.equal(m.critChance, 0.15);
  assert.equal(m.critMultiplier, 2.0);
  assert.equal(m.maxTargets, 1);

  const a = resolveHeroBasicAttackStats('naruto');
  assert.equal(a.archetype, 'assassin');
  assert.equal(a.type, 'cone');
  assert.equal(a.coneDeg, 70);
  assert.equal(a.rangeWorld, 2.2 * HERO_UNIT_TO_WORLD);
  assert.equal(a.damage, 85);
  assert.equal(a.attackSpeed, 1.1);
  assert.equal(a.hitDelay, 0.1);
  assert.equal(a.dashWorld, 1.0 * HERO_UNIT_TO_WORLD);
  assert.equal(a.critChance, 0.1);
  assert.equal(a.critMultiplier, 1.9);
  assert.equal(a.maxTargets, 1);

  const f = resolveHeroBasicAttackStats('zoro');
  assert.equal(f.archetype, 'fighter');
  assert.equal(f.type, 'cone');
  assert.equal(f.coneDeg, 120);
  assert.equal(f.rangeWorld, 2.6 * HERO_UNIT_TO_WORLD);
  assert.equal(f.damage, 68);
  assert.equal(f.attackSpeed, 0.95);
  assert.equal(f.hitDelay, 0.18);
  assert.equal(f.maxTargets, 3);
  assert.equal(f.critChance, 0.05);
  assert.equal(f.critMultiplier, 1.75);

  const g = resolveHeroBasicAttackStats('thor');
  assert.equal(g.archetype, 'mage');
  assert.equal(g.type, 'projectile');
  assert.equal(g.rangeWorld, 6.5 * HERO_UNIT_TO_WORLD);
  assert.equal(g.damage, 50);
  assert.equal(g.attackSpeed, 0.85);
  assert.equal(g.hitDelay, 0.22);
  assert.equal(g.speedWorld, 13 * HERO_UNIT_TO_WORLD);
  assert.equal(g.widthWorld, 0.4 * HERO_UNIT_TO_WORLD);
  assert.equal(g.critChance, 0);
  assert.equal(g.maxTargets, 1);

  // Verify BALANCE override scales stats uniformly
  const boosted = resolveHeroBasicAttackStats('apocalypse', {
    damage: 1.5,
    attackSpeed: 2,
    range: 1.25,
  });
  assert.equal(boosted.damage, 105);
  assert.equal(boosted.attackSpeed, 2.0);
  assert.equal(boosted.cooldownSec, 0.5);
  assert.equal(boosted.rangeWorld, 8 * 1.25 * HERO_UNIT_TO_WORLD);
  assert.equal(Object.keys(ARCHETYPE_CONFIG).length, 4);
});

test('all 10 heroes map cleanly to the 4 archetypes and keys 1-4 resolve representative heroes', () => {
  assert.equal(resolveHeroArchetype('apocalypse'), 'marksman');
  assert.equal(resolveHeroArchetype('naruto'), 'assassin');
  assert.equal(resolveHeroArchetype('kakashi'), 'assassin');
  assert.equal(resolveHeroArchetype('sasuke'), 'assassin');
  assert.equal(resolveHeroArchetype('zoro'), 'fighter');
  assert.equal(resolveHeroArchetype('panda'), 'fighter');
  assert.equal(resolveHeroArchetype('luffy'), 'fighter');
  assert.equal(resolveHeroArchetype('thor'), 'mage');
  assert.equal(resolveHeroArchetype('doraemon'), 'mage');
  assert.equal(resolveHeroArchetype('chopper'), 'mage');

  assert.equal(resolveHeroIdForSwitchHotkey('Digit1'), 'apocalypse');
  assert.equal(resolveHeroIdForSwitchHotkey('Digit2'), 'naruto');
  assert.equal(resolveHeroIdForSwitchHotkey('Digit3'), 'zoro');
  assert.equal(resolveHeroIdForSwitchHotkey('Digit4'), 'thor');
  assert.equal(resolveHeroIdForSwitchHotkey('Digit5'), null);
});

test('selectBasicAttackTarget prioritizes lowest-HP enemy hero, then lowest-HP enemy, then nearest', () => {
  const stats = resolveHeroBasicAttackStats('apocalypse');
  const candidates: BasicAttackTargetCandidate[] = [
    { id: 1, x: 80, y: 0, radius: 15, hp: 50, isHero: false, alive: true }, // nearest mob
    { id: 2, x: 200, y: 0, radius: 15, hp: 20, isHero: false, alive: true }, // lower HP mob
    { id: 3, x: 150, y: 0, radius: 15, hp: 20, isHero: false, alive: true }, // tied low HP, closer
    { id: 4, x: 500, y: 0, radius: 15, hp: 5, isHero: false, alive: true }, // out of range (500 > 336 + 15)
  ];

  // Among non-heroes: picks lowest HP (#2/#3 have 20 HP), tie-broken by nearest (#3 at 150)
  const pickedMob = selectBasicAttackTarget(0, 0, stats, candidates);
  assert.equal(pickedMob?.candidate.id, 3);

  // Enemy hero in range always beats mob even with higher HP
  const withHero: BasicAttackTargetCandidate[] = [
    ...candidates,
    { id: 9, x: 280, y: 0, radius: 18, hp: 300, isHero: true, alive: true },
  ];
  const pickedHero = selectBasicAttackTarget(0, 0, stats, withHero);
  assert.equal(pickedHero?.candidate.id, 9);

  // Out of range returns null
  const outOnly = selectBasicAttackTarget(0, 0, stats, [candidates[3]]);
  assert.equal(outOnly, null);
});

test('assassin only dashes when enemy distance is between range and range + dash', () => {
  const assassin = resolveHeroBasicAttackStats('naruto');
  const range = assassin.rangeWorld; // 92.4
  const dash = assassin.dashWorld; // 42

  assert.equal(shouldAssassinDash(range - 10, range, dash), false);
  assert.equal(shouldAssassinDash(range, range, dash), false);
  assert.equal(shouldAssassinDash(range + 10, range, dash), true);
  assert.equal(shouldAssassinDash(range + dash, range, dash), true);
  assert.equal(shouldAssassinDash(range + dash + 1, range, dash), false);

  const stepDist = computeAssassinDashDistance(range + dash, range, dash);
  assert.ok(stepDist > 0 && stepDist <= dash);

  // Fighter has dash = 0 so never dashes
  const fighter = resolveHeroBasicAttackStats('zoro');
  assert.equal(shouldAssassinDash(fighter.rangeWorld + 10, fighter.rangeWorld, fighter.dashWorld), false);
});

test('cone hit detection enforces angle, range, and target cap (1 for assassin, 3 for fighter)', () => {
  const enemies: BasicAttackTargetCandidate[] = [
    { id: 1, x: 60, y: 0, radius: 15, hp: 90, isHero: false, alive: true }, // 0 deg
    { id: 2, x: 70, y: 20, radius: 15, hp: 50, isHero: false, alive: true }, // ~16 deg (inside 70 & 120)
    { id: 3, x: 60, y: 60, radius: 15, hp: 40, isHero: false, alive: true }, // 45 deg (outside 70, inside 120)
    { id: 4, x: 65, y: -55, radius: 15, hp: 70, isHero: false, alive: true }, // -40 deg (outside 70, inside 120)
    { id: 5, x: -60, y: 0, radius: 15, hp: 10, isHero: false, alive: true }, // behind
  ];

  // Assassin: 70° cone (half = 35°), maxTargets = 1 -> picks #2 (lowest HP inside ±35°)
  const assassin = resolveHeroBasicAttackStats('naruto');
  const assassinHits = selectConeHitTargets(
    0,
    0,
    0,
    assassin.rangeWorld,
    assassin.coneDeg,
    assassin.maxTargets,
    enemies
  );
  assert.deepEqual(
    assassinHits.map((e) => e.id),
    [2]
  );

  // Fighter: 120° cone (half = 60°), maxTargets = 3 -> #1, #2, #3, #4 match; lowest 3 HP (#3, #2, #4) win
  const fighter = resolveHeroBasicAttackStats('zoro');
  const fighterHits = selectConeHitTargets(
    0,
    0,
    0,
    fighter.rangeWorld,
    fighter.coneDeg,
    fighter.maxTargets,
    enemies
  );
  assert.deepEqual(
    fighterHits.map((e) => e.id),
    [3, 2, 4]
  );
});

test('crit math obeys heroes.config.js crit chance and multiplier (mage never crits)', () => {
  const marksman = resolveHeroBasicAttackStats('apocalypse');
  assert.deepEqual(rollBasicAttackDamage(marksman, 0.14), { damage: 140, isCrit: true });
  assert.deepEqual(rollBasicAttackDamage(marksman, 0.15), { damage: 70, isCrit: false });

  const assassin = resolveHeroBasicAttackStats('naruto');
  assert.deepEqual(rollBasicAttackDamage(assassin, 0.05), { damage: 162, isCrit: true });

  const fighter = resolveHeroBasicAttackStats('zoro');
  assert.deepEqual(rollBasicAttackDamage(fighter, 0.04), { damage: 119, isCrit: true });

  const mage = resolveHeroBasicAttackStats('thor');
  assert.deepEqual(rollBasicAttackDamage(mage, 0), { damage: 50, isCrit: false });
});

test('default keybindings bind Space to basicAttack and keep Digit1-Digit4 free for hero switching', () => {
  assert.equal(DEFAULT_KEY_BINDINGS.basicAttack, 'Space');
  const boundCodes = new Set(Object.values(DEFAULT_KEY_BINDINGS));
  assert.equal(boundCodes.has('Digit1'), false);
  assert.equal(boundCodes.has('Digit2'), false);
  assert.equal(boundCodes.has('Digit3'), false);
  assert.equal(boundCodes.has('Digit4'), false);
});

import { combineMovementInputs } from './rules';

test('combineMovementInputs applies deadzone, analog joystick vector, normalization, and camera yaw rotation', () => {
  // Deadzone ignores micro jitter < 0.08
  assert.deepEqual(combineMovementInputs(0, 0, 0.05, -0.04, 0), { x: 0, y: 0 });

  // Preserves analog magnitude in [0.08, 1]
  const halfTilt = combineMovementInputs(0, 0, 0.5, 0, 0);
  assert.ok(Math.abs(halfTilt.x - 0.5) < 1e-6 && Math.abs(halfTilt.y) < 1e-6);

  // Clamps combined diagonal / oversized vector magnitude to <= 1
  const diag = combineMovementInputs(1, 1, 0.5, 0.5, 0);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.y) - 1) < 1e-6);

  // Rotates by camera yaw (90 deg -> (1, 0) becomes (0, 1))
  const rotated = combineMovementInputs(0, 0, 1, 0, Math.PI / 2);
  assert.ok(Math.abs(rotated.x) < 1e-6 && Math.abs(rotated.y - 1) < 1e-6);
});

test('Naruto Q buff switches Naruto basic attack into 480-range projectile mode until shots or timer expire', () => {
  const baseNaruto = resolveHeroBasicAttackStats('naruto');
  assert.equal(baseNaruto.type, 'cone');
  assert.equal(baseNaruto.rangeWorld, 92.4);

  const activeState = {
    heroId: 'naruto' as const,
    narutoShots: 4,
    narutoQBuffTimer: 5.5,
    kakashiEmpowerTimer: 0,
  };
  assert.equal(isNarutoQShotsActive(activeState), true);
  const qStats = resolveActorBasicAttackStats(activeState);
  assert.equal(qStats.type, 'projectile');
  assert.equal(qStats.rangeWorld, 480);
  assert.equal(qStats.dashWorld, 0);
  assert.equal(qStats.speedWorld, 840);
  assert.equal(qStats.label, 'Phân Thân Liên Đạn');

  // Shots exhausted -> reverts cleanly to melee cone
  const depleted = { ...activeState, narutoShots: 0 };
  assert.equal(isNarutoQShotsActive(depleted), false);
  assert.equal(resolveActorBasicAttackStats(depleted).type, 'cone');
  assert.equal(resolveActorBasicAttackStats(depleted).rangeWorld, baseNaruto.rangeWorld);

  // Buff timer expired even with leftover shots -> reverts to melee cone
  const expired = { ...activeState, narutoQBuffTimer: 0 };
  assert.equal(isNarutoQShotsActive(expired), false);
  assert.equal(resolveActorBasicAttackStats(expired).type, 'cone');
});

test('Kakashi passive empower switches basic attack to 300-range blink attack without normal assassin dash', () => {
  const baseKakashi = resolveHeroBasicAttackStats('kakashi');
  assert.equal(baseKakashi.type, 'cone');
  assert.equal(baseKakashi.rangeWorld, 92.4);
  assert.equal(baseKakashi.dashWorld, 42);

  const empowered = {
    heroId: 'kakashi' as const,
    narutoShots: 0,
    narutoQBuffTimer: 0,
    kakashiEmpowerTimer: 4.2,
  };
  assert.equal(isKakashiEmpoweredActive(empowered), true);
  const empStats = resolveActorBasicAttackStats(empowered);
  assert.equal(empStats.rangeWorld, 300);
  assert.equal(empStats.dashWorld, 0);
  assert.equal(empStats.hitDelay, 0.06);
  assert.equal(empStats.label, 'Lôi Độn Thuật');

  // When empower expires or is consumed, reverts to normal Kakashi melee stats
  const normal = { ...empowered, kakashiEmpowerTimer: 0 };
  assert.equal(isKakashiEmpoweredActive(normal), false);
  const normStats = resolveActorBasicAttackStats(normal);
  assert.equal(normStats.rangeWorld, baseKakashi.rangeWorld);
  assert.equal(normStats.dashWorld, baseKakashi.dashWorld);
});

