import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATLAS_FX_MAX_QUADS,
  computeAtlasLayerDuration,
  computeAtlasQuadDimensions,
  evaluateAtlasOpacity,
  expandAtlasFrameIndices,
  getAllExtraAtlasFxUrls,
  resolveAtlasDef,
} from './atlasFx';
import { COMBO_DATA_BY_HERO, COMBO_HERO_IDS } from '../game/combos';

test('every atlas referenced in all 6 hero combo files resolves and exists on disk', () => {
  const seenUrls = new Set<string>();

  for (const heroId of COMBO_HERO_IDS) {
    const combo = COMBO_DATA_BY_HERO[heroId];
    for (const step of combo.steps) {
      for (const layer of step.layers) {
        const { def } = resolveAtlasDef(layer.atlas);
        assert.ok(def, `Atlas "${layer.atlas}" in ${heroId} step ${step.step} (${layer.id}) failed to resolve`);
        assert.ok(def.frames.length > 0, `Atlas "${layer.atlas}" has zero frames`);

        const indices = expandAtlasFrameIndices(def.frames.length, layer.frames);
        assert.ok(indices.length > 0, `Frame filter for "${layer.atlas}" produced 0 frames`);

        const dur = computeAtlasLayerDuration(layer);
        assert.ok(dur > 0, `Layer duration for "${layer.atlas}" must be > 0`);

        for (const frame of def.frames) {
          if (frame.empty) continue;
          if (!seenUrls.has(frame.atlasUrl)) {
            seenUrls.add(frame.atlasUrl);
            const rel = frame.atlasUrl.replace(/^\/+/, '');
            const diskPath = path.resolve(process.cwd(), 'public', rel);
            assert.equal(fs.existsSync(diskPath), true, `Missing atlas PNG on disk: ${diskPath}`);
          }
        }
      }
    }
  }

  for (const extraUrl of getAllExtraAtlasFxUrls()) {
    const rel = extraUrl.replace(/^\/+/, '');
    const diskPath = path.resolve(process.cwd(), 'public', rel);
    assert.equal(fs.existsSync(diskPath), true, `Missing extra atlas PNG on disk: ${diskPath}`);
  }
});

test('AtlasFX pool cap, frame expansion, opacity curves, and aspect-preserving quad dimensions work properly', () => {
  assert.equal(ATLAS_FX_MAX_QUADS, 64);

  assert.deepEqual(expandAtlasFrameIndices(10), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(expandAtlasFrameIndices(10, { start: 2, end: 5 }), [2, 3, 4, 5]);
  assert.deepEqual(expandAtlasFrameIndices(10, [1, 4, 99, -1]), [1, 4]);

  assert.equal(evaluateAtlasOpacity(0, 0.2, 1.0, 0, 0.2, 0.2), 0.2);
  assert.equal(evaluateAtlasOpacity(0.5, 0.2, 1.0, 0, 0.2, 0.2), 1.0);
  assert.equal(evaluateAtlasOpacity(1.0, 0.2, 1.0, 0, 0.2, 0.2), 0);

  const wide = computeAtlasQuadDimensions(400, 200, 4, 4);
  assert.equal(wide.widthMeters, 4);
  assert.equal(wide.heightMeters, 2);

  const explicit = computeAtlasQuadDimensions(400, 200, 5, 2.5);
  assert.equal(explicit.widthMeters, 5);
  assert.equal(explicit.heightMeters, 2.5);
});

test('Naruto combo uses only clean frames 0..14 of both shuriken atlases with previous watermarked atlases removed', () => {
  assert.equal(resolveAtlasDef('grid:naruto_combo_atlas').def, null, 'old grid:naruto_combo_atlas must be removed');
  assert.equal(resolveAtlasDef('grid:naruto_combo_atlas_2').def, null, 'old grid:naruto_combo_atlas_2 must be removed');

  const s1 = resolveAtlasDef('grid:naruto_shuriken_1');
  const s2 = resolveAtlasDef('grid:naruto_shuriken_2');
  assert.ok(s1.def, 'grid:naruto_shuriken_1 must resolve');
  assert.ok(s2.def, 'grid:naruto_shuriken_2 must resolve');
  assert.equal(s1.atlasW, 1024);
  assert.equal(s1.atlasH, 1024);
  assert.equal(s2.atlasW, 1024);
  assert.equal(s2.atlasH, 1024);
  assert.equal(s1.def.frames.length, 15, 'shuriken atlas 1 must exclude watermarked frame 15');
  assert.equal(s2.def.frames.length, 15, 'shuriken atlas 2 must exclude watermarked frame 15');
  assert.equal(s1.def.frames[14].sx, 2 * 256 + 1);
  assert.equal(s1.def.frames[14].sy, 3 * 256 + 1);
  assert.equal(s2.def.frames[14].sx, 2 * 256 + 1);
  assert.equal(s2.def.frames[14].sy, 3 * 256 + 1);

  const used1 = new Set<number>();
  const used2 = new Set<number>();
  for (const step of COMBO_DATA_BY_HERO.naruto.steps) {
    for (const layer of step.layers) {
      const rawIndices = expandAtlasFrameIndices(16, layer.frames);
      assert.equal(rawIndices.includes(15), false, 'Naruto combo must never reference watermarked frame 15');
      if (layer.atlas === 'grid:naruto_shuriken_1') {
        for (const idx of expandAtlasFrameIndices(s1.def.frames.length, layer.frames)) {
          used1.add(idx);
        }
      } else if (layer.atlas === 'grid:naruto_shuriken_2') {
        for (const idx of expandAtlasFrameIndices(s2.def.frames.length, layer.frames)) {
          used2.add(idx);
        }
      } else {
        assert.fail(`Unexpected atlas "${layer.atlas}" in Naruto combo`);
      }
    }
  }
  assert.equal(used1.size, 15, 'All 15 clean frames (0..14) of shuriken atlas 1 should be used');
  assert.equal(used2.size, 15, 'All 15 clean frames (0..14) of shuriken atlas 2 should be used');
});

test('Zoro combo uses only clean frames 0..14 of grid:zoro_combo_atlas with watermarked frame 15 excluded', () => {
  const zoroAtlas = resolveAtlasDef('grid:zoro_combo_atlas');
  assert.ok(zoroAtlas.def, 'grid:zoro_combo_atlas must resolve');
  assert.equal(zoroAtlas.atlasW, 1024);
  assert.equal(zoroAtlas.atlasH, 1024);
  assert.equal(zoroAtlas.def.frames.length, 15, 'zoro atlas must exclude watermarked frame 15');
  assert.equal(zoroAtlas.def.frames[14].sx, 2 * 256 + 1);
  assert.equal(zoroAtlas.def.frames[14].sy, 3 * 256 + 1);

  const used = new Set<number>();
  for (const step of COMBO_DATA_BY_HERO.zoro.steps) {
    for (const layer of step.layers) {
      assert.equal(layer.atlas, 'grid:zoro_combo_atlas', `Unexpected atlas "${layer.atlas}" in Zoro combo`);
      const rawIndices = expandAtlasFrameIndices(16, layer.frames);
      assert.equal(rawIndices.includes(15), false, 'Zoro combo must never reference watermarked frame 15');
      for (const idx of expandAtlasFrameIndices(zoroAtlas.def.frames.length, layer.frames)) {
        used.add(idx);
      }
    }
  }
  assert.equal(used.size, 15, 'All 15 clean frames (0..14) of zoro atlas should be used');
});

test('Kakashi combo uses all 23 clean frames (0..22) of grid:kakashi_combo_atlas with frame 23 excluded and extra VFX layered', () => {
  const kakashiAtlas = resolveAtlasDef('grid:kakashi_combo_atlas');
  assert.ok(kakashiAtlas.def, 'grid:kakashi_combo_atlas must resolve');
  assert.equal(kakashiAtlas.atlasW, 832);
  assert.equal(kakashiAtlas.atlasH, 1248);
  assert.equal(kakashiAtlas.def.frames.length, 23, 'kakashi atlas must exclude watermarked frame 23');
  assert.equal(kakashiAtlas.def.frames[22].sx, 2 * 208 + 1);
  assert.equal(kakashiAtlas.def.frames[22].sy, 5 * 208 + 1);

  const used = new Set<number>();
  let extraLayerCount = 0;
  for (const step of COMBO_DATA_BY_HERO.kakashi.steps) {
    for (const layer of step.layers) {
      if (layer.atlas === 'grid:kakashi_combo_atlas') {
        const rawIndices = expandAtlasFrameIndices(24, layer.frames);
        assert.equal(rawIndices.includes(23), false, 'Kakashi combo must never reference watermarked frame 23');
        for (const idx of expandAtlasFrameIndices(kakashiAtlas.def.frames.length, layer.frames)) {
          used.add(idx);
        }
      } else {
        extraLayerCount++;
      }
    }
  }
  assert.equal(used.size, 23, 'All 23 clean frames (0..22) of kakashi atlas should be used');
  assert.ok(extraLayerCount >= 4, 'Kakashi combo should pair extra thunder VFX layers with the new atlas');
});

test('Sasuke combo uses all 23 clean frames (0..22) of both Susanoo and Amaterasu atlases with frame 23 excluded and extra VFX layered', () => {
  const susanoo = resolveAtlasDef('grid:sasuke_susanoo_atlas');
  const amaterasu = resolveAtlasDef('grid:sasuke_amaterasu_atlas');
  assert.ok(susanoo.def, 'grid:sasuke_susanoo_atlas must resolve');
  assert.ok(amaterasu.def, 'grid:sasuke_amaterasu_atlas must resolve');
  assert.equal(susanoo.atlasW, 832);
  assert.equal(susanoo.atlasH, 1248);
  assert.equal(amaterasu.atlasW, 832);
  assert.equal(amaterasu.atlasH, 1248);
  assert.equal(susanoo.def.frames.length, 23, 'susanoo atlas must exclude watermarked frame 23');
  assert.equal(amaterasu.def.frames.length, 23, 'amaterasu atlas must exclude watermarked frame 23');
  assert.equal(susanoo.def.frames[22].sx, 2 * 208 + 1);
  assert.equal(susanoo.def.frames[22].sy, 5 * 208 + 1);
  assert.equal(amaterasu.def.frames[22].sx, 2 * 208 + 1);
  assert.equal(amaterasu.def.frames[22].sy, 5 * 208 + 1);

  const usedSusanoo = new Set<number>();
  const usedAmaterasu = new Set<number>();
  let extraLayerCount = 0;
  for (const step of COMBO_DATA_BY_HERO.sasuke.steps) {
    for (const layer of step.layers) {
      if (layer.atlas === 'grid:sasuke_susanoo_atlas') {
        const rawIndices = expandAtlasFrameIndices(24, layer.frames);
        assert.equal(rawIndices.includes(23), false, 'Sasuke combo must never reference watermarked frame 23');
        for (const idx of expandAtlasFrameIndices(susanoo.def.frames.length, layer.frames)) {
          usedSusanoo.add(idx);
        }
      } else if (layer.atlas === 'grid:sasuke_amaterasu_atlas') {
        const rawIndices = expandAtlasFrameIndices(24, layer.frames);
        assert.equal(rawIndices.includes(23), false, 'Sasuke combo must never reference watermarked frame 23');
        for (const idx of expandAtlasFrameIndices(amaterasu.def.frames.length, layer.frames)) {
          usedAmaterasu.add(idx);
        }
      } else {
        extraLayerCount++;
      }
    }
  }
  assert.equal(usedSusanoo.size, 23, 'All 23 clean frames (0..22) of susanoo atlas should be used');
  assert.equal(usedAmaterasu.size, 23, 'All 23 clean frames (0..22) of amaterasu atlas should be used');
  assert.ok(extraLayerCount >= 6, 'Sasuke combo should pair extra dark/thunder VFX layers with the new atlases');
});


