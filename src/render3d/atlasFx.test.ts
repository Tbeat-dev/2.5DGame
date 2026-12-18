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
