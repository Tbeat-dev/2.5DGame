import assert from 'node:assert/strict';
import test from 'node:test';
import { HERO_SKILL_TARGET_CONFIGS } from '../game/skillTargeting';
import type { HeroId, ZoneEffect } from '../game/types';
import {
  HERO_RING_COLORS,
  HERO_SKILL_RING_VARIANTS,
  ORNATE_RING_BORDER_THICKNESS_SCALE,
  ORNATE_RING_CELLS,
  ORNATE_RING_VARIANT_COUNT,
  VISUAL_SKILL_RING_SCALE,
  computeOrnateRingUVRect,
  computeSlimRingSourceSample,
  evaluateRingLifecycle,
  getHeroRingColor,
  resolveHeroSkillRingVariant,
  resolveSkillCastRingOptions,
  resolveZoneRingVariant,
  shouldRenderZoneRangeRing,
  shouldSpawnCastRingForSkill,
} from './ornateRingAtlas';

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

test('computeOrnateRingUVRect produces valid non-overlapping normalized UV rects for all 12 variants', () => {
  const rects: ReturnType<typeof computeOrnateRingUVRect>[] = [];
  for (let i = 0; i < ORNATE_RING_VARIANT_COUNT; i++) {
    const r = computeOrnateRingUVRect(i);
    assert.ok(r.u0 >= 0 && r.u1 <= 1 && r.u0 < r.u1, `variant ${i} U bounds invalid`);
    assert.ok(r.v0 >= 0 && r.v1 <= 1 && r.v0 < r.v1, `variant ${i} V bounds invalid`);
    assert.ok(r.aspect > 0.9 && r.aspect < 1.2, `variant ${i} aspect ${r.aspect} out of expected circular range`);
    rects.push(r);
  }

  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      const overlapX = a.u0 < b.u1 && a.u1 > b.u0;
      const overlapY = a.v0 < b.v1 && a.v1 > b.v0;
      assert.equal(overlapX && overlapY, false, `variants ${i} and ${j} overlap in UV space`);
    }
  }

  assert.deepEqual(computeOrnateRingUVRect(-1), computeOrnateRingUVRect(11));
  assert.deepEqual(computeOrnateRingUVRect(12), computeOrnateRingUVRect(0));
});

test('computeSlimRingSourceSample keeps circular perimeter invariant while slimming radial border width with zero cell bleed', () => {
  assert.ok(
    ORNATE_RING_BORDER_THICKNESS_SCALE > 0.4 && ORNATE_RING_BORDER_THICKNESS_SCALE < 0.7,
    'Border thickness scale should slim rings cleanly without vanishing'
  );

  for (let i = 0; i < ORNATE_RING_CELLS.length; i++) {
    const cell = ORNATE_RING_CELLS[i];
    const cx = (cell.minX + cell.maxX) * 0.5;
    const cy = (cell.minY + cell.maxY) * 0.5;
    const halfW = (cell.maxX - cell.minX) * 0.5;

    // On the main circular perimeter (normR = 0.85), source coordinate equals output coordinate
    const perimeterX = cx + halfW * 0.85;
    const onBand = computeSlimRingSourceSample(perimeterX, cy, cell);
    assert.ok(onBand, `cell ${i} perimeter sample should be valid`);
    assert.ok(Math.abs(onBand.srcX - perimeterX) < 1e-6);
    assert.ok(Math.abs(onBand.srcY - cy) < 1e-6);

    // A small radial offset from the band maps to a LARGER source radial offset (1 / thicknessScale),
    // meaning the rendered border is slimmer by thicknessScale.
    const delta = 4;
    const innerSample = computeSlimRingSourceSample(perimeterX - delta, cy, cell);
    assert.ok(innerSample, `cell ${i} inner rim sample should be valid`);
    const srcDelta = perimeterX - innerSample.srcX;
    assert.ok(
      Math.abs(srcDelta - delta / ORNATE_RING_BORDER_THICKNESS_SCALE) < 1e-4,
      `cell ${i} radial compression mismatch`
    );

    // Center & out-of-cell samples return null (transparent, zero bleed)
    assert.equal(computeSlimRingSourceSample(cx, cy, cell), null);
    assert.equal(computeSlimRingSourceSample(cell.cellMaxX + 20, cy, cell), null);
  }
});

test('evaluateRingLifecycle smoothly fades in, holds while skill executes, and fades out to 0', () => {
  const start = evaluateRingLifecycle(0, 0.5, 0.1, 0.3, 0.8, false);
  assert.equal(start.phase, 'fade-in');
  assert.equal(start.opacity, 0);

  const midFadeIn = evaluateRingLifecycle(0.05, 0.5, 0.1, 0.3, 0.8, false);
  assert.equal(midFadeIn.phase, 'fade-in');
  assert.ok(midFadeIn.opacity > 0 && midFadeIn.opacity < 0.8);

  const active = evaluateRingLifecycle(0.25, 0.5, 0.1, 0.3, 0.8, false);
  assert.equal(active.phase, 'active');
  assert.equal(active.opacity, 0.8);
  assert.equal(active.scaleMultiplier, 1);

  const heldBySkill = evaluateRingLifecycle(0.9, 0.5, 0.1, 0.3, 0.8, true);
  assert.equal(heldBySkill.phase, 'active');
  assert.equal(heldBySkill.opacity, 0.8);

  const fadeEarly = evaluateRingLifecycle(0.55, 0.5, 0.1, 0.3, 0.8, false);
  const fadeLate = evaluateRingLifecycle(0.72, 0.5, 0.1, 0.3, 0.8, false);
  assert.equal(fadeEarly.phase, 'fade-out');
  assert.equal(fadeLate.phase, 'fade-out');
  assert.ok(fadeEarly.opacity > fadeLate.opacity && fadeLate.opacity > 0);

  const done = evaluateRingLifecycle(0.85, 0.5, 0.1, 0.3, 0.8, false);
  assert.equal(done.phase, 'done');
  assert.equal(done.opacity, 0);
});

test('all 12 atlas ring variants and signature per-hero colors (Naruto yellow) are used while keeping player-only visibility', () => {
  assert.equal(getHeroRingColor('naruto'), 0xfacc15);
  assert.equal(shouldRenderZoneRangeRing('player'), true);
  assert.equal(shouldRenderZoneRangeRing(undefined), true);
  assert.equal(shouldRenderZoneRangeRing('bot'), false);

  const usedVariants = new Set<number>();

  for (const heroId of ALL_HEROES) {
    const heroColor = getHeroRingColor(heroId);
    assert.equal(heroColor, HERO_RING_COLORS[heroId]);
    assert.ok(heroColor > 0 && heroColor <= 0xffffff, `${heroId} color must be valid 24-bit hex`);

    for (const slot of ['q', 'e', 'r'] as const) {
      const cfg = HERO_SKILL_TARGET_CONFIGS[heroId][slot];
      const opt = resolveSkillCastRingOptions(heroId, slot, cfg);
      const expectedVariant = resolveHeroSkillRingVariant(heroId, slot);

      assert.equal(expectedVariant, HERO_SKILL_RING_VARIANTS[heroId][slot]);
      assert.equal(opt.color, heroColor);
      assert.equal(opt.variant, expectedVariant);
      assert.ok(opt.variant >= 0 && opt.variant < ORNATE_RING_VARIANT_COUNT);
      usedVariants.add(opt.variant);

      assert.ok(opt.opacity > 0.5 && opt.opacity <= 0.88, `${heroId}.${slot} opacity should be subtle`);
      assert.ok(opt.duration > 0.2);
      assert.ok(opt.fadeInDuration > 0 && opt.fadeOutDuration > 0);

      // Enemy/bot actors must NEVER spawn skill range rings
      assert.equal(shouldSpawnCastRingForSkill(heroId, slot, true), false);

      if (cfg.type === 'area') {
        assert.equal(opt.placement, 'target');
        assert.equal(opt.radius, cfg.radius);
      } else if (cfg.type === 'self') {
        assert.equal(opt.placement, 'caster');
        assert.equal(opt.radius, cfg.radius);
      } else {
        assert.equal(opt.placement, 'caster');
        assert.equal(opt.radius, cfg.castRange);
      }
    }
  }

  // Every single one of the 12 atlas rings (0..11) is utilized
  assert.equal(usedVariants.size, ORNATE_RING_VARIANT_COUNT, 'All 12 atlas ring variants must be covered');

  // Verify zone ring variants map cleanly across 0..11
  const zoneKinds: ZoneEffect['kind'][] = [
    'chopperAura',
    'thorStrikeCue',
    'thorField',
    'narutoVortex',
    'kakashiKamui',
    'doraemonSpaceCue',
    'doraemonPortal',
    'sasukeIndraCue',
    'sasukeSusanooRing',
  ];
  for (const kind of zoneKinds) {
    const v = resolveZoneRingVariant(kind, 'naruto');
    assert.ok(v >= 0 && v < ORNATE_RING_VARIANT_COUNT, `zone ${kind} variant out of bounds`);
  }

  // Persistent zone skills render via ZoneVisualRig directly (no duplicate cast ring)
  assert.ok(VISUAL_SKILL_RING_SCALE >= 0.4 && VISUAL_SKILL_RING_SCALE <= 0.6);
  assert.equal(shouldSpawnCastRingForSkill('chopper', 'r', false), false);
  assert.equal(shouldSpawnCastRingForSkill('thor', 'e', false), false);
  assert.equal(shouldSpawnCastRingForSkill('kakashi', 'r', false), false);
  assert.equal(shouldSpawnCastRingForSkill('doraemon', 'r', false), false);
  assert.equal(shouldSpawnCastRingForSkill('sasuke', 'r', false), false);
  // Non-zone player skills spawn transient cast ring
  assert.equal(shouldSpawnCastRingForSkill('panda', 'q', false), true);
  assert.equal(shouldSpawnCastRingForSkill('zoro', 'q', false), true);
});
