import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NARUTO_CLONE_DAMAGE_RATIO,
  NARUTO_CLONE_DURATION_SEC,
  NARUTO_CLONE_HP_RATIO,
  createNarutoCloneState,
  resolveNarutoCloneAnimState,
  selectNarutoCloneTarget,
  stepNarutoCloneSunAI,
} from './narutoClone';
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

test('applyLuffyRCooldownReset immediately resets R Ultimate cooldown for Luffy only', () => {
  const luffy = { heroId: 'luffy' as const, rCd: 18.5 };
  assert.equal(applyLuffyRCooldownReset(luffy), true);
  assert.equal(luffy.rCd, 0);

  const zoro = { heroId: 'zoro' as const, rCd: 8.2 };
  assert.equal(applyLuffyRCooldownReset(zoro), false);
  assert.equal(zoro.rCd, 8.2);
});
