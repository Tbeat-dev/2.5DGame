import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMBO_AUTO_FACE_RANGE_METERS,
  COMBO_CANCEL_START_RATIO,
  COMBO_CHAIN_END_GRACE_SEC,
  COMBO_CHAIN_START_RATIO,
  COMBO_INPUT_BUFFER_SEC,
  COMBO_TARGET_HITBOX_MAX_METERS,
  COMBO_TARGET_HITBOX_MIN_METERS,
  WORLD_SCALE_K,
  canCancelComboStep,
  canQueueNextComboStep,
  clampComboTargetHitboxRadius,
  computeComboKnockbackVector,
  evaluateComboPose,
  getResolvedComboStep,
  metersToWorld,
  nextComboStepNumber,
  resolveHeroComboRuntime,
  selectComboAutoFaceTarget,
  selectComboHitTargets,
} from './comboEngine';
import { COMBO_HERO_IDS } from './types';

test('WORLD_SCALE_K is 14 and all 6 combo heroes resolve 4 valid steps', () => {
  assert.equal(WORLD_SCALE_K, 14);
  assert.equal(metersToWorld(1), 14);
  assert.equal(COMBO_CHAIN_START_RATIO, 0.55);
  assert.equal(COMBO_CHAIN_END_GRACE_SEC, 0.25);
  assert.equal(COMBO_INPUT_BUFFER_SEC, 0.15);
  assert.equal(COMBO_CANCEL_START_RATIO, 0.7);

  assert.deepEqual([...COMBO_HERO_IDS], ['zoro', 'panda', 'naruto', 'kakashi', 'luffy', 'sasuke']);

  for (const heroId of COMBO_HERO_IDS) {
    const combo = resolveHeroComboRuntime(heroId);
    assert.equal(combo.steps.length, 4);
    assert.equal(combo.autoFaceRangeWorld, COMBO_AUTO_FACE_RANGE_METERS * 14);
    assert.equal(combo.targetHitboxMinWorld, COMBO_TARGET_HITBOX_MIN_METERS * 14);
    assert.equal(combo.targetHitboxMaxWorld, COMBO_TARGET_HITBOX_MAX_METERS * 14);

    for (let i = 0; i < 4; i++) {
      const s = combo.steps[i];
      assert.equal(s.step, i + 1);
      assert.ok(s.duration > 0);
      assert.ok(s.hitTimes.length >= 1);
      assert.ok(s.layers.length >= 2, `${heroId} step ${s.step} must have multiple VFX layers`);
      for (const ht of s.hitTimes) {
        assert.ok(ht > 0 && ht < s.duration, `${heroId} step ${s.step} hitTime ${ht} out of duration ${s.duration}`);
      }
      if (i === 3) {
        assert.equal(s.isFinisher, true, `${heroId} step 4 must be marked finisher`);
        assert.equal(s.hitstopSec, 0.12, `${heroId} finisher hitstop must be 120ms`);
      } else if (s.hitTimes.length > 1) {
        assert.equal(s.hitstopSec, 0.02, `${heroId} multi-hit step ${s.step} hitstop must be 20ms`);
      } else {
        assert.equal(s.hitstopSec, 0.045, `${heroId} single-hit step ${s.step} hitstop must be 45ms`);
      }
    }
  }
});

test('6 hero step timings, damages, stun, and special shapes match design spec', () => {
  const zoro = resolveHeroComboRuntime('zoro').steps;
  assert.deepEqual(zoro.map((s) => s.damage), [10, 12, 6, 30]);
  assert.deepEqual(zoro[2].hitTimes, [0.2, 0.3, 0.4]);

  const po = resolveHeroComboRuntime('panda').steps;
  assert.deepEqual(po.map((s) => s.damage), [11, 13, 7, 32]);
  assert.equal(po[1].aoeShape, 'circle');
  assert.equal(po[1].aoeRadiusMeters, 2.0);
  assert.equal(po[2].lungePassThrough, true);
  assert.equal(po[2].knockbackMode, 'sideways');
  assert.equal(po[3].stunDuration, 0.5);
  assert.equal(po[3].floatingText?.text, 'SKADOOSH!');

  const naruto = resolveHeroComboRuntime('naruto').steps;
  assert.deepEqual(naruto.map((s) => s.damage), [9, 11, 6, 28]);
  assert.deepEqual(naruto[2].hitTimes, [0.18, 0.3, 0.42]);

  const kakashi = resolveHeroComboRuntime('kakashi').steps;
  assert.deepEqual(kakashi.map((s) => s.damage), [9, 11, 8, 28]);
  assert.equal(kakashi[3].stunDuration, 0.25);

  const luffy = resolveHeroComboRuntime('luffy').steps;
  assert.deepEqual(luffy.map((s) => s.damage), [10, 12, 6, 30]);
  assert.deepEqual(luffy[2].hitTimes, [0.18, 0.3, 0.42]);

  const sasuke = resolveHeroComboRuntime('sasuke').steps;
  assert.deepEqual(sasuke.map((s) => s.damage), [9, 12, 8, 29]);
  assert.deepEqual(sasuke[2].hitTimes, [0.18, 0.35]);
});

test('combo chain window (55%), cancel threshold (70%), and step cycling', () => {
  assert.equal(canQueueNextComboStep(0.20, 0.40), false);
  assert.equal(canQueueNextComboStep(0.22, 0.40), true);
  assert.equal(canCancelComboStep(0.27, 0.40), false);
  assert.equal(canCancelComboStep(0.28, 0.40), true);

  assert.equal(nextComboStepNumber(0), 1);
  assert.equal(nextComboStepNumber(1), 2);
  assert.equal(nextComboStepNumber(2), 3);
  assert.equal(nextComboStepNumber(3), 4);
  assert.equal(nextComboStepNumber(4), 1);
});

test('auto-face snaps to nearest target within 4m (56px) and clamped hitbox respects 1.1m-1.4m', () => {
  const step1 = getResolvedComboStep('zoro', 1);
  const res = selectComboAutoFaceTarget(0, 0, Math.PI, 'zoro', step1, [
    { id: 1, x: 75, y: 0, radius: 16, hp: 50, isHero: false, alive: true }, // > 56px
    { id: 2, x: 0, y: 42, radius: 16, hp: 50, isHero: false, alive: true }, // 3m within 4m
  ]);
  assert.equal(res.targetId, 2);
  assert.ok(Math.abs(res.aimAngle - Math.PI * 0.5) < 1e-6);

  assert.equal(clampComboTargetHitboxRadius(8), metersToWorld(1.1));
  assert.equal(clampComboTargetHitboxRadius(17), 17);
  assert.equal(clampComboTargetHitboxRadius(30), metersToWorld(1.4));

  const coneHits = selectComboHitTargets(0, 0, 0, 'zoro', step1, [
    { id: 10, x: step1.rangeWorld + metersToWorld(1.25), y: 0, radius: 18, hp: 40, isHero: false, alive: true },
    { id: 11, x: step1.rangeWorld + metersToWorld(1.8), y: 0, radius: 18, hp: 40, isHero: false, alive: true },
  ]);
  assert.deepEqual(coneHits.map((h) => h.id), [10]);
});

test('Po step 3 sideways knockback pushes targets perpendicular to roll line and lunge integrates smoothly', () => {
  const po3 = getResolvedComboStep('panda', 3);
  const kbUp = computeComboKnockbackVector(0, 0, 40, 12, 0, 'sideways');
  const kbDown = computeComboKnockbackVector(0, 0, 40, -12, 0, 'sideways');
  assert.ok(Math.abs(kbUp.x) < 1e-6 && kbUp.y > 0.99);
  assert.ok(Math.abs(kbDown.x) < 1e-6 && kbDown.y < -0.99);

  // Numerical integration of lungeSpeedWorld across step duration approximates lungeWorld
  const dt = 0.002;
  let totalDist = 0;
  for (let t = 0; t < po3.duration; t += dt) {
    totalDist += evaluateComboPose(po3, t).lungeSpeedWorld * dt;
  }
  assert.ok(
    Math.abs(totalDist - po3.lungeWorld) < 2.5,
    `Integrated lunge ${totalDist}px should approximate ${po3.lungeWorld}px`
  );
});

test('basic combo poses stay level without tilt/bounce/squash and push melee slash VFX forward', () => {
  for (const heroId of COMBO_HERO_IDS) {
    const combo = resolveHeroComboRuntime(heroId);
    for (const step of combo.steps) {
      for (const ratio of [0, 0.25, 0.5, 0.75, 1]) {
        const pose = evaluateComboPose(step, step.duration * ratio);
        assert.equal(pose.tiltRad, 0, `${heroId} step ${step.step} must not tilt sprite`);
        assert.equal(pose.liftMeters, 0, `${heroId} step ${step.step} must not bounce sprite`);
        assert.equal(pose.squashX, 1, `${heroId} step ${step.step} must not squash X`);
        assert.equal(pose.squashY, 1, `${heroId} step ${step.step} must not squash Y`);
      }

      const forwardOffsets = step.layers
        .map((layer) => layer.offset?.forward ?? 0)
        .filter((f) => f > 0);
      assert.ok(
        forwardOffsets.some((f) => f >= 1.2),
        `${heroId} step ${step.step} should project VFX ahead of hero`
      );
      if (step.aoeShape === 'cone') {
        assert.ok(
          Math.max(...forwardOffsets) >= 3.8,
          `${heroId} step ${step.step} cone slash should extend at least 3.8m ahead`
        );
      }
    }
  }
});
