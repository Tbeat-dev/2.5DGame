import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NARUTO_CLONE_DAMAGE_RATIO,
  NARUTO_CLONE_DURATION_SEC,
  NARUTO_CLONE_E_RANGE_PX,
  NARUTO_CLONE_E_RETREAT_PX,
  NARUTO_CLONE_E_SPEED_PX,
  NARUTO_CLONE_HP_RATIO,
  createNarutoCloneEDashMotion,
  createNarutoCloneState,
  resolveNarutoCloneAnimState,
  resolveNarutoCloneEAimAngle,
  selectNarutoCloneTarget,
  stepNarutoCloneSunAI,
} from './narutoClone';
import { BASIC_NARUTO, computeAttackTiming, mobaMetersToWorld } from './basicAutoAttack';
import { applyLuffyRCooldownReset } from './rules';

test('Naruto Q shadow clone inherits HP, 5s limited duration, and 50% damage ratio', () => {
  assert.equal(NARUTO_CLONE_DURATION_SEC, 5.0);
  assert.equal(NARUTO_CLONE_DAMAGE_RATIO, 0.5);

  const clone = createNarutoCloneState(1, 'player', {
    x: 240,
    y: 300,
    facingAngle: 0.4,
    radius: 17,
    maxHp: 115,
  });
  assert.equal(clone.x, 240);
  assert.equal(clone.y, 300);
  assert.equal(clone.life, 5.0);
  assert.equal(clone.maxLife, 5.0);
  assert.equal(clone.maxHp, Math.round(115 * NARUTO_CLONE_HP_RATIO));
  assert.equal(clone.hp, clone.maxHp);
  assert.equal(resolveNarutoCloneAnimState(clone).animState, 'idle');
});

test('stepNarutoCloneSunAI chases nearby enemies, executes basic attacks at Naruto speed, takes death, and rallies when far', () => {
  const master = {
    x: 100,
    y: 100,
    facingAngle: 0,
    isMoving: false,
    radius: 17,
    maxHp: 115,
    moveSpeed: 120,
    attackCooldownSec: 0.9,
    attackRangeWorld: 92.4,
    dashRangeWorld: 42,
    focusTargetId: 42,
  };
  const clone = createNarutoCloneState(7, 'player', master);

  // Enemy at distance 210 -> clone chases independently while facing enemy
  const farEnemy = [
    { id: 42, x: 310, y: 100, radius: 15, hp: 100, isHero: false, alive: true },
  ];
  const chaseDec = stepNarutoCloneSunAI(clone, master, farEnemy, 0.1);
  assert.equal(chaseDec.alive, true);
  assert.equal(chaseDec.mode, 'chase');
  assert.equal(chaseDec.triggerBasicAttack, false);
  assert.equal(clone.isMoving, true);
  assert.ok(clone.x > 100);
  assert.equal(resolveNarutoCloneAnimState(clone).animState, 'running');

  // Enemy inside melee reach -> clone stops and triggers basic attack matching Naruto attackCooldownSec
  clone.x = 240;
  clone.attackCooldown = 0;
  const atkDec = stepNarutoCloneSunAI(clone, master, farEnemy, 0.1);
  assert.equal(atkDec.alive, true);
  assert.equal(atkDec.mode, 'attack');
  assert.equal(atkDec.triggerBasicAttack, true);
  assert.equal(atkDec.targetId, 42);
  assert.ok(clone.attackCooldown >= 0.85);

  // Prioritize Naruto's focus target / heroes over farther mobs
  const picked = selectNarutoCloneTarget(clone, { ...master, focusTargetId: 99 }, [
    { id: 10, x: 255, y: 100, radius: 15, hp: 80, isHero: false, alive: true },
    { id: 99, x: 320, y: 100, radius: 17, hp: 100, isHero: false, alive: true },
  ]);
  assert.equal(picked?.id, 99);

  // No enemies -> rallies/follows beside Naruto
  const followDec = stepNarutoCloneSunAI(clone, { ...master, x: 800, y: 100 }, [], 0.1);
  assert.equal(followDec.mode, 'follow');
  assert.ok(clone.x > 240);

  // Clone dies immediately when HP reaches 0
  clone.hp = 0;
  const deadDec = stepNarutoCloneSunAI(clone, master, farEnemy, 0.05);
  assert.equal(deadDec.alive, false);

  // Or dies when limited duration expires
  const timerClone = createNarutoCloneState(8, 'player', master);
  const expiredDec = stepNarutoCloneSunAI(timerClone, master, [], 5.1);
  assert.equal(expiredDec.alive, false);
});

test('Naruto clone matches current MOBA auto-attack range/timing with no legacy lunge dash', () => {
  const timing = computeAttackTiming(BASIC_NARUTO.baseAS, 0, BASIC_NARUTO.windupRatio);
  const master = {
    x: 100,
    y: 100,
    facingAngle: 0,
    isMoving: false,
    radius: 17,
    maxHp: 115,
    moveSpeed: 117.5,
    attackCooldownSec: timing.attackCycleSec,
    attackRangeWorld: mobaMetersToWorld(BASIC_NARUTO.attackRangeMeters) + 17,
    dashRangeWorld: 0,
    focusTargetId: null,
  };
  const clone = createNarutoCloneState(21, 'player', master);
  // Enemy just outside MOBA reach (distance = 52 + 15 + 25 = 92) -> chases without lunge dash
  const enemies = [
    { id: 5, x: 192, y: 100, radius: 15, hp: 100, isHero: false, alive: true },
  ];
  clone.attackCooldown = 0;
  const chaseDec = stepNarutoCloneSunAI(clone, master, enemies, 0.1);
  assert.equal(chaseDec.mode, 'chase');
  assert.equal(chaseDec.triggerBasicAttack, false);
  assert.equal(chaseDec.dashDistance, 0);

  // Move into MOBA reach (distance = 52 + 15 - 5 = 62) -> attacks with dashDistance 0
  clone.x = 130;
  clone.attackCooldown = 0;
  const atkDec = stepNarutoCloneSunAI(clone, master, enemies, 0.05);
  assert.equal(atkDec.mode, 'attack');
  assert.equal(atkDec.triggerBasicAttack, true);
  assert.equal(atkDec.dashDistance, 0);
  assert.ok(Math.abs(clone.attackCooldown - timing.attackCycleSec) < 0.001);
});

test('Naruto clone mirrors E skill aim, dash/retreat velocity, and pauses AI while dashing', () => {
  // Aim toward player target point when distinct from clone position
  const convergedAngle = resolveNarutoCloneEAimAngle(100, 100, 200, 100, Math.PI / 2);
  assert.ok(Math.abs(convergedAngle - 0) < 1e-6);

  // Falls back to player's cast angle when clone is right on top of the aim point
  const fallback = resolveNarutoCloneEAimAngle(100, 100, 105, 104, 1.2);
  assert.equal(fallback, 1.2);

  // Dash motion matches Naruto E velocity (960 px/s) and duration
  const dash = createNarutoCloneEDashMotion(
    100,
    100,
    100 + NARUTO_CLONE_E_RANGE_PX,
    100,
    25,
    'narutoDash'
  );
  assert.ok(dash);
  assert.equal(dash.kind, 'narutoDash');
  assert.ok(Math.abs(dash.vx - NARUTO_CLONE_E_SPEED_PX) < 1e-6);
  assert.ok(Math.abs(dash.vy) < 1e-6);
  assert.ok(Math.abs(dash.remaining - NARUTO_CLONE_E_RANGE_PX / NARUTO_CLONE_E_SPEED_PX) < 1e-6);

  // Retreat motion matches Naruto E backstep
  const retreat = createNarutoCloneEDashMotion(
    200,
    100,
    200 - NARUTO_CLONE_E_RETREAT_PX,
    100,
    25,
    'narutoRetreat'
  );
  assert.ok(retreat);
  assert.equal(retreat.kind, 'narutoRetreat');
  assert.ok(Math.abs(retreat.vx + NARUTO_CLONE_E_SPEED_PX) < 1e-6);
  assert.ok(Math.abs(retreat.remaining - NARUTO_CLONE_E_RETREAT_PX / NARUTO_CLONE_E_SPEED_PX) < 1e-6);

  // Tiny retreat distance below threshold returns null
  assert.equal(createNarutoCloneEDashMotion(200, 100, 208, 100, 25, 'narutoRetreat'), null);

  // While clone.forcedMotion is active, stepNarutoCloneSunAI does not override position or trigger basic attack
  const master = {
    x: 100,
    y: 100,
    facingAngle: 0,
    isMoving: false,
    radius: 17,
    maxHp: 115,
    moveSpeed: 117.5,
    attackCooldownSec: 1.05,
    attackRangeWorld: 52,
    dashRangeWorld: 0,
  };
  const clone = createNarutoCloneState(33, 'player', master);
  clone.forcedMotion = dash;
  clone.attackCooldown = 0;
  const duringDash = stepNarutoCloneSunAI(
    clone,
    master,
    [{ id: 1, x: 120, y: 100, radius: 15, hp: 100, isHero: false, alive: true }],
    0.05
  );
  assert.equal(duringDash.alive, true);
  assert.equal(duringDash.triggerBasicAttack, false);
  assert.equal(clone.x, 100);
  assert.equal(clone.y, 100);
});

test('applyLuffyRCooldownReset immediately resets R Ultimate cooldown for Luffy only', () => {
  const luffy = { heroId: 'luffy' as const, rCd: 18.5 };
  assert.equal(applyLuffyRCooldownReset(luffy), true);
  assert.equal(luffy.rCd, 0);

  const zoro = { heroId: 'zoro' as const, rCd: 8.2 };
  assert.equal(applyLuffyRCooldownReset(zoro), false);
  assert.equal(zoro.rCd, 8.2);
});
