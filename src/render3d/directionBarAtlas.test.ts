import assert from 'node:assert/strict';
import test from 'node:test';
import { HERO_SKILL_TARGET_CONFIGS } from '../game/skillTargeting';
import type { HeroId } from '../game/types';
import { NAV_BAR_SPRITES } from '../ui/navAtlasManifest';
import {
  DIRECTION_ATLAS_HEIGHT,
  DIRECTION_ATLAS_WIDTH,
  DIRECTION_BAR_COUNT,
  DIRECTION_BAR_WIDTH_COMPENSATION,
  VISUAL_DIRECTION_ARROW_LENGTH_SCALE,
  VISUAL_DIRECTION_ARROW_WIDTH_SCALE,
  buildDirectionBarGeometry3D,
  computeDirectionBarLayout3D,
  resolveDirectionBarSpec,
  resolveHeroDirectionBarSpec,
} from './directionBarAtlas';

test('all 18 directional bar sprites resolve and have valid contiguous UV bounds inside atlas', () => {
  for (let i = 0; i < DIRECTION_BAR_COUNT; i++) {
    const byIdx = resolveDirectionBarSpec(i);
    const byName = resolveDirectionBarSpec(byIdx.name);
    assert.equal(byIdx.index, byName.index);
    assert.ok(byIdx.x >= 0 && byIdx.x + byIdx.width <= DIRECTION_ATLAS_WIDTH);
    assert.ok(byIdx.y >= 0 && byIdx.y + byIdx.height <= DIRECTION_ATLAS_HEIGHT);

    const layout = computeDirectionBarLayout3D(byIdx, 32, 6);
    assert.equal(layout.segments.length, byIdx.mode === '5-zone' ? 5 : 3);
    assert.equal(layout.segments[0].x0, 0);
    assert.ok(Math.abs(layout.segments[layout.segments.length - 1].x1 - 32) < 1e-6);

    for (let s = 0; s < layout.segments.length; s++) {
      const seg = layout.segments[s];
      assert.ok(seg.x1 >= seg.x0, `segment ${s} of ${byIdx.name} has valid X order`);
      assert.ok(seg.u0 >= 0 && seg.u1 <= 1 && seg.u1 > seg.u0, `segment ${s} UV within [0,1]`);
      if (s > 0) {
        assert.ok(Math.abs(seg.x0 - layout.segments[s - 1].x1) < 1e-6, 'contiguous vertex X seam');
        assert.ok(Math.abs(seg.u0 - layout.segments[s - 1].u1) < 1e-6, 'contiguous UV seam');
      }
    }
  }
});

test('all 10 heroes and every directional skill resolve valid directional bar geometries', () => {
  const heroes = Object.keys(HERO_SKILL_TARGET_CONFIGS) as HeroId[];
  for (const heroId of heroes) {
    for (const slot of ['q', 'e', 'r'] as const) {
      const cfg = HERO_SKILL_TARGET_CONFIGS[heroId][slot];
      const spec = resolveHeroDirectionBarSpec(heroId, slot);
      assert.ok(spec.index >= 0 && spec.index < DIRECTION_BAR_COUNT);
      if (cfg.type === 'direction') {
        const len3D = cfg.castRange / 14;
        const wid3D = (cfg.width ?? 72) / 14;
        const layout = computeDirectionBarLayout3D(spec, len3D, wid3D);
        assert.ok(layout.ornamentShrink > 0.7 && layout.ornamentShrink <= 1, `${heroId}.${slot} ornamentShrink=${layout.ornamentShrink}`);
        const geo = buildDirectionBarGeometry3D(spec, len3D, wid3D);
        const pos = geo.getAttribute('position');
        const uv = geo.getAttribute('uv');
        assert.ok(pos.count >= 8 && pos.count === uv.count);
        geo.dispose();
      }
    }
  }
});

test('computeDirectionBarLayout3D preserves center emblem 1:1 width-to-height ratio across different lengths', () => {
  const spec = resolveDirectionBarSpec('lightning');
  const shortLayout = computeDirectionBarLayout3D(spec, 24, 6);
  const longLayout = computeDirectionBarLayout3D(spec, 60, 6);

  // Center segment (index 2) keeps exact same physical length for same width across different cast ranges
  const shortCenterLen = shortLayout.segments[2].x1 - shortLayout.segments[2].x0;
  const longCenterLen = longLayout.segments[2].x1 - longLayout.segments[2].x0;
  assert.ok(Math.abs(shortCenterLen - longCenterLen) < 1e-6);

  // Only the shaft rails expand when cast length increases
  const shortLeftRail = shortLayout.segments[1].x1 - shortLayout.segments[1].x0;
  const longLeftRail = longLayout.segments[1].x1 - longLayout.segments[1].x0;
  assert.ok(longLeftRail > shortLeftRail);
  assert.ok(NAV_BAR_SPRITES.length >= 18);

  // Compact non-gaudy visual scale factors for directional aiming bars
  assert.ok(DIRECTION_BAR_WIDTH_COMPENSATION < 1.0);
  assert.ok(VISUAL_DIRECTION_ARROW_LENGTH_SCALE < 0.75);
  assert.ok(VISUAL_DIRECTION_ARROW_WIDTH_SCALE < 0.75);
});
