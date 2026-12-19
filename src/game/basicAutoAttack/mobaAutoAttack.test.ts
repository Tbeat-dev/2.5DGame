import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_SCALE_K } from '../combos/comboEngine';
import {
  BASIC_KAKASHI,
  BASIC_LUFFY,
  BASIC_NARUTO,
  BASIC_PO,
  BASIC_SASUKE,
  BASIC_ZORO,
  MOBA_BASIC_DATA_BY_HERO,
  MOBA_BASIC_HERO_IDS,
  MOBA_ENABLED_HERO_IDS,
  MOBA_MAX_ATTACK_SPEED,
  MOBA_WHITE_FLASH_SEC,
  USE_MOBA_BASIC_ATTACK,
  cancelMobaAutoAttackForSkill,
  clearMobaOnHitHooks,
  computeAttackTiming,
  computeEdgeToEdgeDistanceWorld,
  createMobaAutoAttackRuntime,
  emitMobaOnHit,
  mobaMetersToWorld,
  registerMobaOnHitHook,
  resetMobaAutoAttackCooldown,
  scaleAtlasLayerForCycle,
  selectMobaTarget,
  stepMobaAutoAttack,
  type MobaTargetCandidate,
} from './index';

function makeCandidate(
  id: number,
  xMeters: number,
  yMeters = 0,
  kind: MobaTargetCandidate['kind'] = 'creep',
  hp = 500,
  radiusMeters = 1.2
): MobaTargetCandidate {
  return {
    id,
    x: mobaMetersToWorld(xMeters),
    y: mobaMetersToWorld(yMeters),
    radius: mobaMetersToWorld(radiusMeters),
    hp,
    alive: hp > 0,
    targetable: true,
    kind,
  };
}

test('MOBA feature flag, all 6 heroes enabled, WORLD_SCALE_K=14, and preserved combo VFX', () => {
  assert.equal(USE_MOBA_BASIC_ATTACK, true);
  assert.equal(MOBA_WHITE_FLASH_SEC, 0.06);
  assert.equal(mobaMetersToWorld(1), WORLD_SCALE_K);
  for (const id of MOBA_BASIC_HERO_IDS) {
    assert.equal(MOBA_ENABLED_HERO_IDS.has(id), true, `Hero ${id} must be enabled in MOBA_ENABLED_HERO_IDS`);
  }

  // Check exact baseDamage values derived from legacy combo DPS / baseAS & 2.5m default melee range
  const expected: Record<string, { baseAS: number; windupRatio: number; rangeM: number; baseDamage: number }> = {
    zoro: { baseAS: 0.85, windupRatio: 0.30, rangeM: 2.5, baseDamage: 35 },
    panda: { baseAS: 0.75, windupRatio: 0.38, rangeM: 2.5, baseDamage: 40 },
    naruto: { baseAS: 0.95, windupRatio: 0.28, rangeM: 2.5, baseDamage: 31 },
    kakashi: { baseAS: 0.90, windupRatio: 0.28, rangeM: 2.5, baseDamage: 32 },
    sasuke: { baseAS: 0.90, windupRatio: 0.27, rangeM: 2.5, baseDamage: 33 },
    luffy: { baseAS: 0.80, windupRatio: 0.33, rangeM: 2.5, baseDamage: 36 },
  };
  for (const id of MOBA_BASIC_HERO_IDS) {
    const d = MOBA_BASIC_DATA_BY_HERO[id];
    assert.equal(d.baseAS, expected[id].baseAS);
    assert.equal(d.windupRatio, expected[id].windupRatio);
    assert.equal(d.attackRangeMeters, expected[id].rangeM);
    assert.equal(d.baseDamage, expected[id].baseDamage);
    assert.equal(d.passive, null);
    assert.equal(d.variants.length, 4);
    for (const v of d.variants) {
      assert.ok(v.swingLayers.length >= 1, `${id} variant ${v.name} missing swingLayers`);
      assert.ok(v.impactLayers.length >= 1, `${id} variant ${v.name} missing impactLayers`);
    }
  }

  // Naruto: clean frames 0..14 (frame 15 excluded)
  for (const v of BASIC_NARUTO.variants) {
    for (const l of [...v.swingLayers, ...v.impactLayers]) {
      assert.ok(l.atlas === 'grid:naruto_shuriken_1' || l.atlas === 'grid:naruto_shuriken_2');
      if (Array.isArray(l.frames)) {
        for (const f of l.frames) assert.ok(f >= 0 && f <= 14);
      }
    }
  }

  // Kakashi: all 23 clean frames 0..22 (frame 23 excluded) + extra thunder VFX
  const kakashiFrames = new Set<number>();
  let kakashiExtra = 0;
  for (const v of BASIC_KAKASHI.variants) {
    for (const l of [...v.swingLayers, ...v.impactLayers]) {
      if (l.atlas === 'grid:kakashi_combo_atlas' && Array.isArray(l.frames)) {
        for (const f of l.frames) {
          assert.ok(f >= 0 && f <= 22);
          kakashiFrames.add(f);
        }
      } else {
        kakashiExtra += 1;
      }
    }
  }
  assert.equal(kakashiFrames.size, 23);
  assert.ok(kakashiExtra >= 6);

  // Sasuke: all 23 clean frames 0..22 of BOTH susanoo and amaterasu (frame 23 excluded) + extra VFX
  const susanooFrames = new Set<number>();
  const amaterasuFrames = new Set<number>();
  let sasukeExtra = 0;
  for (const v of BASIC_SASUKE.variants) {
    for (const l of [...v.swingLayers, ...v.impactLayers]) {
      if (l.atlas === 'grid:sasuke_susanoo_atlas' && Array.isArray(l.frames)) {
        for (const f of l.frames) {
          assert.ok(f >= 0 && f <= 22);
          susanooFrames.add(f);
        }
      } else if (l.atlas === 'grid:sasuke_amaterasu_atlas' && Array.isArray(l.frames)) {
        for (const f of l.frames) {
          assert.ok(f >= 0 && f <= 22);
          amaterasuFrames.add(f);
        }
      } else {
        sasukeExtra += 1;
      }
    }
  }
  assert.equal(susanooFrames.size, 23);
  assert.equal(amaterasuFrames.size, 23);
  assert.ok(sasukeExtra >= 8);

  // Zoro: clean frames 0..14 (frame 15 excluded)
  const zoroFrames = new Set<number>();
  for (const v of BASIC_ZORO.variants) {
    for (const l of [...v.swingLayers, ...v.impactLayers]) {
      assert.equal(l.atlas, 'grid:zoro_combo_atlas');
      if (Array.isArray(l.frames)) {
        for (const f of l.frames) {
          assert.ok(f >= 0 && f <= 14);
          zoroFrames.add(f);
        }
      }
    }
  }
  assert.equal(zoroFrames.size, 15);

  // Luffy & Po preserved layers sanity
  assert.ok(BASIC_LUFFY.variants.some((v) => v.swingLayers.some((l) => l.atlas === 'catalog:10000046:fxstart_xiangpijuquan')));
  assert.ok(BASIC_PO.variants.some((v) => v.swingLayers.some((l) => l.atlas === 'catalog:10000003:blow_xiongmao_k')));
});

test('Case 1: AS 1.0 deals 10 continuous hits in 10.0s ± 0.05s', () => {
  const rt = createMobaAutoAttackRuntime('naruto');
  rt.debugASOverride = 1.0;
  const target = makeCandidate(1, 3.0, 0, 'creep', 9999);
  const dt = 0.01;
  const hitTimes: number[] = [];
  let t = 0;
  let elapsedAfterLast = 0;

  while (hitTimes.length < 10 && t < 15) {
    const ev = stepMobaAutoAttack({
      rt,
      heroData: BASIC_NARUTO,
      dt,
      originX: 0,
      originY: 0,
      originRadius: mobaMetersToWorld(1.2),
      facingAngle: 0,
      hasMoveInput: false,
      basicPressed: t === 0,
      basicHeld: true,
      candidates: [target],
    });
    if (ev.fireHit && ev.hitTargetId === 1) {
      hitTimes.push(t);
    }
    t += dt;
  }

  assert.equal(hitTimes.length, 10, 'Should land 10 hits');
  // 1st hit lands at ~0.28s (windup), 10th hit lands at ~9.28s (9.00s after 1st)
  const intervalSpan = hitTimes[9] - hitTimes[0];
  assert.ok(
    Math.abs(intervalSpan - 9.0) <= 0.05,
    `9 intervals between 1st and 10th hit at AS 1.0 must be 9.0s ±0.05s, got ${intervalSpan.toFixed(4)}s`
  );
  // Wait for 10th cycle cooldown to finish
  elapsedAfterLast = t;
  while (rt.cooldownRemainingSec > 0 && elapsedAfterLast < 12) {
    stepMobaAutoAttack({
      rt,
      heroData: BASIC_NARUTO,
      dt,
      originX: 0,
      originY: 0,
      originRadius: mobaMetersToWorld(1.2),
      facingAngle: 0,
      hasMoveInput: false,
      basicPressed: false,
      basicHeld: false,
      candidates: [target],
    });
    elapsedAfterLast += dt;
  }
  assert.ok(
    Math.abs(elapsedAfterLast - 10.0) <= 0.05,
    `Total 10 attack cycles at AS 1.0 must be 10.0s ±0.05s, got ${elapsedAfterLast.toFixed(4)}s`
  );
});

test('Case 2: Canceling backswing by moving keeps cooldownRemainingSec so next hit cannot fire early', () => {
  const rt = createMobaAutoAttackRuntime('naruto');
  rt.debugASOverride = 1.0;
  const target = makeCandidate(1, 3.0, 0, 'creep', 9999);
  const dt = 0.01;
  let t = 0;
  let firstHitTime = -1;
  let secondHitTime = -1;

  // Run until 1st hit lands (enters backswing)
  while (firstHitTime < 0 && t < 1.0) {
    const ev = stepMobaAutoAttack({
      rt,
      heroData: BASIC_NARUTO,
      dt,
      originX: 0,
      originY: 0,
      originRadius: mobaMetersToWorld(1.2),
      facingAngle: 0,
      hasMoveInput: false,
      basicPressed: t === 0,
      basicHeld: true,
      candidates: [target],
    });
    if (ev.fireHit && ev.hitTargetId === 1) firstHitTime = t;
    t += dt;
  }
  assert.equal(rt.state, 'backswing');
  assert.ok(rt.cooldownRemainingSec > 0.6);

  // Cancel backswing with movement input
  const cancelEv = stepMobaAutoAttack({
    rt,
    heroData: BASIC_NARUTO,
    dt,
    originX: 0,
    originY: 0,
    originRadius: mobaMetersToWorld(1.2),
    facingAngle: 0,
    hasMoveInput: true,
    basicPressed: false,
    basicHeld: false,
    candidates: [target],
  });
  assert.equal(cancelEv.cancelActiveSwingFx, true);
  assert.equal(rt.state, 'idle');
  assert.ok(rt.cooldownRemainingSec > 0.6, 'Backswing cancel must preserve cooldownRemainingSec');
  t += dt;

  // Immediately spam attack again — 2nd hit must NOT arrive earlier than 1.0s after 1st
  while (secondHitTime < 0 && t < 2.5) {
    const ev = stepMobaAutoAttack({
      rt,
      heroData: BASIC_NARUTO,
      dt,
      originX: 0,
      originY: 0,
      originRadius: mobaMetersToWorld(1.2),
      facingAngle: 0,
      hasMoveInput: false,
      basicPressed: true,
      basicHeld: true,
      candidates: [target],
    });
    if (ev.fireHit && ev.hitTargetId === 1) secondHitTime = t;
    t += dt;
  }
  const delta = secondHitTime - firstHitTime;
  assert.ok(delta >= 0.99, `Next hit after backswing cancel fired too early: ${delta.toFixed(4)}s`);
});

test('Case 3: Canceling windup by moving deals NO damage and allows immediate re-attack', () => {
  const rt = createMobaAutoAttackRuntime('naruto');
  rt.debugASOverride = 1.0;
  const target = makeCandidate(1, 3.0, 0, 'creep', 9999);
  const dt = 0.05;

  // Start windup
  let ev = stepMobaAutoAttack({
    rt,
    heroData: BASIC_NARUTO,
    dt,
    originX: 0,
    originY: 0,
    originRadius: mobaMetersToWorld(1.2),
    facingAngle: 0,
    hasMoveInput: false,
    basicPressed: true,
    basicHeld: true,
    candidates: [target],
  });
  assert.equal(rt.state, 'windup');
  assert.equal(ev.fireHit, false);

  // Move during windup -> cancel with zero cooldown and zero damage
  ev = stepMobaAutoAttack({
    rt,
    heroData: BASIC_NARUTO,
    dt,
    originX: 0,
    originY: 0,
    originRadius: mobaMetersToWorld(1.2),
    facingAngle: 0,
    hasMoveInput: true,
    basicPressed: false,
    basicHeld: false,
    candidates: [target],
  });
  assert.equal(rt.state, 'idle');
  assert.equal(rt.cooldownRemainingSec, 0, 'Windup cancel must NOT consume cycle');
  assert.equal(rt.lastHitResult, 'canceled_windup');
  assert.equal(ev.cancelActiveSwingFx, true);
  assert.equal(ev.fireHit, false);
  assert.equal(rt.hitsLanded, 0);

  // Immediately re-attack -> enters windup right away!
  ev = stepMobaAutoAttack({
    rt,
    heroData: BASIC_NARUTO,
    dt,
    originX: 0,
    originY: 0,
    originRadius: mobaMetersToWorld(1.2),
    facingAngle: 0,
    hasMoveInput: false,
    basicPressed: true,
    basicHeld: true,
    candidates: [target],
  });
  assert.equal(rt.state, 'windup');
});

test('Case 4: +100% bonusAS halves cycle, caps at 2.5 AS, and scales swing VFX timing', () => {
  const normal = computeAttackTiming(0.95, 0, 0.28);
  const doubled = computeAttackTiming(0.95, 1.0, 0.28);
  assert.ok(Math.abs(doubled.attackCycleSec - normal.attackCycleSec * 0.5) < 1e-6);
  assert.ok(Math.abs(doubled.windupSec - normal.windupSec * 0.5) < 1e-6);

  const capped = computeAttackTiming(0.95, 5.0, 0.28);
  assert.equal(capped.as, MOBA_MAX_ATTACK_SPEED);

  const swing = BASIC_NARUTO.variants[0].swingLayers[0];
  const scaled = scaleAtlasLayerForCycle(swing, normal.attackCycleSec, doubled.attackCycleSec);
  assert.ok(Math.abs((scaled.delay ?? 0) - (swing.delay ?? 0) * 0.5) < 1e-6);
  assert.ok(Math.abs(scaled.fps - swing.fps * 2) < 1e-6);
  assert.ok(Math.abs((scaled.duration ?? 0) - (swing.duration ?? 0) * 0.5) < 1e-6);
});

test('Case 5: Target running out of range (> attackRange + 0.4m) before hit point misses but consumes cycle', () => {
  const rt = createMobaAutoAttackRuntime('naruto');
  rt.debugASOverride = 1.0;
  const nearTarget = makeCandidate(1, 3.0, 0, 'creep', 9999);
  const dt = 0.05;

  // Start windup while target is in range
  stepMobaAutoAttack({
    rt,
    heroData: BASIC_NARUTO,
    dt,
    originX: 0,
    originY: 0,
    originRadius: mobaMetersToWorld(1.2),
    facingAngle: 0,
    hasMoveInput: false,
    basicPressed: true,
    basicHeld: true,
    candidates: [nearTarget],
  });
  assert.equal(rt.state, 'windup');

  // Target dashes far beyond attackRange (1.7m) + tolerance (0.4m) before windup finishes
  const farTarget = makeCandidate(1, 6.0, 0, 'creep', 9999);
  let missedEv = null;
  for (let i = 0; i < 8; i++) {
    const ev = stepMobaAutoAttack({
      rt,
      heroData: BASIC_NARUTO,
      dt,
      originX: 0,
      originY: 0,
      originRadius: mobaMetersToWorld(1.2),
      facingAngle: 0,
      hasMoveInput: false,
      basicPressed: false,
      basicHeld: false,
      candidates: [farTarget],
    });
    if (ev.fireHit) {
      missedEv = ev;
      break;
    }
  }
  assert.ok(missedEv, 'Hit point should still fire');
  assert.equal(missedEv.hitTargetId, null, 'Out-of-range target must NOT take damage');
  assert.equal(missedEv.hitMissedReason, 'miss_out_of_range');
  assert.equal(rt.hitsMissed, 1);
  assert.equal(rt.hitsLanded, 0);
  assert.ok(rt.cooldownRemainingSec > 0.6, 'Miss must still consume attack cycle');
});

test('Case 6: Holding Đánh auto-switches target when current dies and never swings into empty air', () => {
  const rt = createMobaAutoAttackRuntime('naruto');
  rt.debugASOverride = 1.0;
  const targetA = makeCandidate(1, 3.0, 0, 'creep', 100);
  const targetB = makeCandidate(2, 3.2, 0.5, 'creep', 100);

  // Lock onto target 1
  stepMobaAutoAttack({
    rt,
    heroData: BASIC_NARUTO,
    dt: 0.05,
    originX: 0,
    originY: 0,
    originRadius: mobaMetersToWorld(1.2),
    facingAngle: 0,
    hasMoveInput: false,
    basicPressed: true,
    basicHeld: true,
    candidates: [targetA, targetB],
  });
  assert.equal(rt.targetId, 1);

  // Target 1 dies -> holding Đánh immediately switches to target 2
  stepMobaAutoAttack({
    rt,
    heroData: BASIC_NARUTO,
    dt: 0.05,
    originX: 0,
    originY: 0,
    originRadius: mobaMetersToWorld(1.2),
    facingAngle: 0,
    hasMoveInput: false,
    basicPressed: false,
    basicHeld: true,
    candidates: [{ ...targetA, alive: false, hp: 0 }, targetB],
  });
  assert.equal(rt.targetId, 2);

  // All targets dead -> idle, no windup, no swing into empty air
  rt.state = 'idle';
  rt.cooldownRemainingSec = 0;
  const emptyEv = stepMobaAutoAttack({
    rt,
    heroData: BASIC_NARUTO,
    dt: 0.05,
    originX: 0,
    originY: 0,
    originRadius: mobaMetersToWorld(1.2),
    facingAngle: 0,
    hasMoveInput: false,
    basicPressed: true,
    basicHeld: true,
    candidates: [],
  });
  assert.equal(rt.state, 'idle');
  assert.equal(rt.targetId, null);
  assert.equal(emptyEv.spawnSwingLayers.length, 0);
  assert.equal(emptyEv.fireHit, false);
});

test('Target priority (hero > creep > structure), edge-to-edge clamp, resetAutoAttack, and onHit hook', () => {
  const hero = makeCandidate(10, 4.5, 0, 'hero', 500);
  const creep = makeCandidate(11, 3.0, 0, 'creep', 500);
  const structure = makeCandidate(12, 2.8, 0, 'structure', 500);
  const picked = selectMobaTarget(
    0,
    0,
    mobaMetersToWorld(1.2),
    [structure, creep, hero],
    mobaMetersToWorld(4.0)
  );
  assert.equal(picked?.candidate.id, 10, 'Hero must out-prioritize closer creep and structure');

  // Edge distance clamps target radius to [1.1m, 1.4m]
  const clampedSmall = computeEdgeToEdgeDistanceWorld(0, 0, 0, mobaMetersToWorld(3.0), 0, mobaMetersToWorld(0.2));
  assert.ok(Math.abs(clampedSmall - mobaMetersToWorld(1.9)) < 1e-6);

  // resetAutoAttack clears cooldown; default false keeps cooldown on backswing
  const rt = createMobaAutoAttackRuntime('naruto');
  rt.state = 'backswing';
  rt.cooldownRemainingSec = 0.5;
  cancelMobaAutoAttackForSkill(rt, false);
  assert.equal(rt.cooldownRemainingSec, 0.5);
  resetMobaAutoAttackCooldown(rt);
  assert.equal(rt.cooldownRemainingSec, 0);

  // onHit hook fires cleanly
  clearMobaOnHitHooks();
  let called = 0;
  const unsub = registerMobaOnHitHook((a, t, info) => {
    if (a === 1 && t === 2 && info.damage === 31 && info.source === 'basicAutoAttack') called += 1;
  });
  emitMobaOnHit(1, 2, { heroId: 'naruto', damage: 31, attackIndex: 0, isCrit: false, source: 'basicAutoAttack' });
  unsub();
  emitMobaOnHit(1, 2, { heroId: 'naruto', damage: 31, attackIndex: 1, isCrit: false, source: 'basicAutoAttack' });
  assert.equal(called, 1);
});
