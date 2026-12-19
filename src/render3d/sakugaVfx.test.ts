import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { resolveTankAnim } from '../catalog/tanks/catalog';
import {
  buildSakugaGridFrames,
  computeSakugaSlashCanvasRotationRad,
  computeSakugaSlashLocalAlignRad,
  getAllSakugaAtlasUrls,
  getSakugaAnimDef,
  isSakugaAnimKey,
  isSakugaImpactAnim,
  isSakugaShieldAnim,
  isSakugaSlashAnim,
  MELEE_SAKUGA_HERO_IDS,
  resolveMeleeSakugaComboVfx,
  SAKUGA_FLIPBOOK_SPECS,
  type SakugaAnimKey,
} from './sakugaVfx';
import { resolveAtlasDef } from './atlasFx';

test('every Sakuga flipbook atlas exists in public/vfx/sakuga/ and builds valid 256x256 grid frames', () => {
  const keys = Object.keys(SAKUGA_FLIPBOOK_SPECS) as SakugaAnimKey[];
  assert.ok(keys.length >= 22);

  for (const key of keys) {
    const spec = SAKUGA_FLIPBOOK_SPECS[key];
    const rel = spec.url.replace(/^\/+/, '');
    const diskPath = path.resolve(process.cwd(), 'public', rel);
    assert.equal(fs.existsSync(diskPath), true, `Missing Sakuga atlas file: ${diskPath}`);

    const frames = buildSakugaGridFrames(spec);
    assert.equal(frames.length, spec.frames);
    assert.ok(frames.length > 0 && frames.length <= spec.cols * spec.rows);
    for (const f of frames) {
      assert.equal(f.w, spec.cellW);
      assert.equal(f.h, spec.cellH);
      assert.ok(f.sx >= 0 && f.sx + f.w <= spec.cols * spec.cellW);
      assert.ok(f.sy >= 0 && f.sy + f.h <= spec.rows * spec.cellH);
      assert.equal(f.atlasUrl, spec.url);
    }

    const def = getSakugaAnimDef(key);
    assert.ok(def);
    assert.equal(def.frames.length, spec.frames);
    assert.equal(isSakugaAnimKey(key), true);
    assert.equal(isSakugaSlashAnim(key), spec.kind === 'slash');
    assert.equal(isSakugaImpactAnim(key), spec.kind === 'impact');
    assert.equal(isSakugaShieldAnim(key), spec.kind === 'shield');
  }

  const shieldDef = resolveAtlasDef('sakuga_thunder_shield_01');
  assert.ok(shieldDef.def);
  assert.equal(shieldDef.def.frames.length, 40);
  assert.equal(shieldDef.def.fps, 30);
  assert.equal(shieldDef.atlasW, 2048);
  assert.equal(shieldDef.atlasH, 1280);

  const poisonShieldDef = resolveAtlasDef('sakuga_poison_shield_01');
  assert.ok(poisonShieldDef.def);
  assert.equal(isSakugaShieldAnim('sakuga_poison_shield_01'), true);
  assert.equal(poisonShieldDef.def.frames.length, 40);
  assert.equal(poisonShieldDef.def.fps, 30);
  assert.equal(poisonShieldDef.atlasW, 2048);
  assert.equal(poisonShieldDef.atlasH, 1280);

  const urls = getAllSakugaAtlasUrls();
  assert.equal(urls.length, keys.length);
});

test('all 6 melee heroes resolve 3-hit Sakuga combo chains with crossed finisher and burst VFX', () => {
  assert.deepEqual([...MELEE_SAKUGA_HERO_IDS].sort(), [
    'kakashi',
    'luffy',
    'naruto',
    'panda',
    'sasuke',
    'zoro',
  ]);

  for (const heroId of MELEE_SAKUGA_HERO_IDS) {
    const step1 = resolveMeleeSakugaComboVfx(heroId, 1);
    const step2 = resolveMeleeSakugaComboVfx(heroId, 2);
    const step3 = resolveMeleeSakugaComboVfx(heroId, 3);
    assert.ok(step1 && step2 && step3, `Missing Sakuga combo presets for ${heroId}`);

    // Alternate flipY cleanly between combo step 1 and step 2
    assert.equal(step1.flipY, false);
    assert.equal(step2.flipY, true);

    // Step 3 must be an escalated multi-layer finisher (crossed secondary slash + burst)
    assert.ok(step3.secondarySlash, `${heroId} step 3 should have secondarySlash`);
    assert.ok(step3.finisherBurst, `${heroId} step 3 should have finisherBurst`);
    assert.notEqual(
      step3.flipY,
      step3.secondarySlash.flipY,
      `${heroId} step 3 secondarySlash should cross against primary slash`
    );
    assert.ok(step3.slashScale > step2.slashScale && step2.slashScale > step1.slashScale);

    for (const step of [step1, step2, step3]) {
      assert.equal(isSakugaSlashAnim(step.slashAnim), true);
      assert.equal(isSakugaImpactAnim(step.impactAnim), true);
      const slashDef = resolveTankAnim(step.slashAnim, '10000044');
      const impactDef = resolveTankAnim(step.impactAnim, '10000044');
      assert.ok(slashDef && slashDef.frames.length > 0, `resolveTankAnim failed for ${step.slashAnim}`);
      assert.ok(impactDef && impactDef.frames.length > 0, `resolveTankAnim failed for ${step.impactAnim}`);

      if (step.secondarySlash) {
        assert.equal(isSakugaSlashAnim(step.secondarySlash.anim), true);
        const secDef = resolveTankAnim(step.secondarySlash.anim, '10000044');
        assert.ok(secDef && secDef.frames.length > 0);
      }
      if (step.finisherBurst) {
        assert.equal(isSakugaImpactAnim(step.finisherBurst.anim), true);
        const burstDef = resolveTankAnim(step.finisherBurst.anim, '10000044');
        assert.ok(burstDef && burstDef.frames.length > 0);
      }
    }
  }

  // Non-melee heroes return null
  assert.equal(resolveMeleeSakugaComboVfx('apocalypse', 1), null);
  assert.equal(resolveMeleeSakugaComboVfx('thor', 1), null);
  assert.equal(resolveMeleeSakugaComboVfx('doraemon', 1), null);
  assert.equal(resolveMeleeSakugaComboVfx('chopper', 1), null);
});

test('Sakuga 3D quaternion and 2D canvas rotation map the down-left cutting arc onto exact forward aim angle', () => {
  const UP = new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3(1, 0, 0);
  const Z = new THREE.Vector3(0, 0, 1);

  const angles = [
    0,
    Math.PI / 4,
    Math.PI / 2,
    (3 * Math.PI) / 4,
    Math.PI,
    (-3 * Math.PI) / 4,
    -Math.PI / 2,
    -Math.PI / 4,
  ];
  const tilts = [0, 0.24, -0.26];

  for (const angle of angles) {
    const expectedX = Math.cos(angle);
    const expectedZ = Math.sin(angle);

    for (const flipY of [false, true]) {
      for (const tiltRad of tilts) {
        // 3D: cutting arc center in PlaneGeometry local XY is (-1/sqrt(2), -1/sqrt(2), 0)
        const v3 = new THREE.Vector3(-Math.SQRT1_2, flipY ? Math.SQRT1_2 : -Math.SQRT1_2, 0);
        const q = new THREE.Quaternion().setFromAxisAngle(UP, -angle);
        const qRoll = new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2 + tiltRad);
        const qAlign = new THREE.Quaternion().setFromAxisAngle(
          Z,
          computeSakugaSlashLocalAlignRad(flipY)
        );
        q.multiply(qRoll).multiply(qAlign);
        v3.applyQuaternion(q);

        assert.ok(
          Math.abs(v3.x - expectedX) < 1e-6,
          `3D forward X mismatch at angle=${angle}, flipY=${flipY}, tilt=${tiltRad}: got ${v3.x}, expected ${expectedX}`
        );
        assert.ok(
          Math.abs(v3.z - expectedZ) < 1e-6,
          `3D forward Z mismatch at angle=${angle}, flipY=${flipY}, tilt=${tiltRad}: got ${v3.z}, expected ${expectedZ}`
        );
        assert.ok(Math.abs(v3.y) < 1e-6, `3D forward vector should stay horizontal: y=${v3.y}`);
      }

      // 2D Canvas: cutting arc center in canvas local coords (Y-down) is (-1/sqrt(2), +1/sqrt(2))
      const lx = -Math.SQRT1_2;
      const ly = flipY ? -Math.SQRT1_2 : Math.SQRT1_2;
      const rot = computeSakugaSlashCanvasRotationRad(angle, flipY);
      const wx = lx * Math.cos(rot) - ly * Math.sin(rot);
      const wy = lx * Math.sin(rot) + ly * Math.cos(rot);
      assert.ok(
        Math.abs(wx - expectedX) < 1e-6 && Math.abs(wy - expectedZ) < 1e-6,
        `2D canvas forward mismatch at angle=${angle}, flipY=${flipY}: got (${wx}, ${wy}), expected (${expectedX}, ${expectedZ})`
      );
    }
  }
});
