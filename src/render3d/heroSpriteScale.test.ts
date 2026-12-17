import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_SPRITE_RENDER_ORDER,
  HERO_SPRITE_SCALE_CONFIG,
  PANDA_VFX_SCALE_BOOSTS,
  resolveAdditiveVfxOpacity,
  resolveBillboardSkillRenderOrder,
  resolvePandaVfxScaleBoost,
} from './heroSpriteScale';
import type { HeroId } from '../game/types';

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

test('all 10 heroes have enlarged 3D sprite heights and valid foot anchors', () => {
  for (const heroId of ALL_HEROES) {
    const spec = HERO_SPRITE_SCALE_CONFIG[heroId];
    assert.ok(spec, `Missing scale spec for ${heroId}`);
    assert.ok(
      spec.heightMeters >= 4.8,
      `${heroId} heightMeters (${spec.heightMeters}) should be enlarged >= 4.8m`
    );
    assert.ok(spec.anchorY > 0 && spec.anchorY < 0.4, `${heroId} anchorY should sit near feet`);
  }
  assert.ok(
    HERO_SPRITE_SCALE_CONFIG.doraemon.heightMeters > HERO_SPRITE_SCALE_CONFIG.zoro.heightMeters,
    'Doraemon 200px sprite frame preserves proportional height compensation'
  );
});

test('character-centered auras, Susanoo, and Panda shield render behind hero sprite renderOrder', () => {
  assert.equal(HERO_SPRITE_RENDER_ORDER, 4);
  for (const auraAnim of [
    'buff_zuozhu5',
    'buff_zuozhu01',
    'buff_xiaolimao02',
    'buff_xiongmao01',
    'si_leishenk',
  ]) {
    const order = resolveBillboardSkillRenderOrder(auraAnim);
    assert.ok(
      order < HERO_SPRITE_RENDER_ORDER,
      `${auraAnim} renderOrder (${order}) must stay below hero sprite (${HERO_SPRITE_RENDER_ORDER})`
    );
  }
  assert.equal(resolveBillboardSkillRenderOrder('fxstart_huifu'), 5);
  assert.equal(resolveBillboardSkillRenderOrder('skill_xuanwo_r01'), 5);
});

test('Panda atlas VFX scale boosts stay compact so they never obstruct battlefield visibility', () => {
  assert.equal(resolvePandaVfxScaleBoost('buff_xiongmao01'), PANDA_VFX_SCALE_BOOSTS.shield);
  assert.equal(resolvePandaVfxScaleBoost('buff_xiongmao02'), PANDA_VFX_SCALE_BOOSTS.aura);
  assert.equal(resolvePandaVfxScaleBoost('buff_xiongmao03'), PANDA_VFX_SCALE_BOOSTS.roll);
  assert.equal(resolvePandaVfxScaleBoost('skill_xiongmao01'), PANDA_VFX_SCALE_BOOSTS.skill);
  assert.equal(resolvePandaVfxScaleBoost('blow_xiongmao_k'), PANDA_VFX_SCALE_BOOSTS.skill);
  assert.equal(resolvePandaVfxScaleBoost('other_fx'), PANDA_VFX_SCALE_BOOSTS.default);

  assert.ok(PANDA_VFX_SCALE_BOOSTS.shield <= 2.0, 'Panda Q shield scale must be <= 2.0');
  assert.ok(PANDA_VFX_SCALE_BOOSTS.aura <= 1.3, 'Panda aura scale must be <= 1.3');
  assert.ok(PANDA_VFX_SCALE_BOOSTS.roll <= 1.4, 'Panda roll scale must be <= 1.4');
  assert.ok(PANDA_VFX_SCALE_BOOSTS.skill <= 1.2, 'Panda skill scale must be <= 1.2');
});

test('additive burst VFX opacity is softened below 1.0 so heroes remain readable through flashes', () => {
  assert.ok(resolveAdditiveVfxOpacity(true, false) < 0.85);
  assert.ok(resolveAdditiveVfxOpacity(true, true) <= 0.92);
  assert.ok(resolveAdditiveVfxOpacity(false, false) >= 0.95);
});
