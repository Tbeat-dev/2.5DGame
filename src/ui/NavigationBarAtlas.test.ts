import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  NAV_ATLAS_HEIGHT,
  NAV_ATLAS_WIDTH,
  NAV_BAR_SPRITES,
  NAV_DIVIDER_SPRITES,
  NAV_EMBLEM_SPRITES,
} from './navAtlasManifest';
import {
  computeNavBarLayoutMetrics,
  ObjectPool,
  resolveNavBarByPreset,
  resolveNavBarSpec,
  resolveNavDividerSpec,
  resolveNavEmblemSpec,
} from './NavigationBarAtlas';

test('nav atlas manifest contains 22 navigation bars, 9 emblems, and 4 dividers within atlas bounds', () => {
  assert.equal(NAV_BAR_SPRITES.length, 22);
  assert.equal(NAV_EMBLEM_SPRITES.length, 9);
  assert.equal(NAV_DIVIDER_SPRITES.length, 4);

  for (const spec of NAV_BAR_SPRITES) {
    assert.ok(spec.x >= 0 && spec.y >= 0);
    assert.ok(spec.x + spec.width <= NAV_ATLAS_WIDTH, `${spec.name} exceeds atlas width`);
    assert.ok(spec.y + spec.height <= NAV_ATLAS_HEIGHT, `${spec.name} exceeds atlas height`);
    assert.ok(spec.leftCapW > 0 && spec.rightCapW > 0);
    assert.ok(spec.leftRailW > 0 && spec.rightRailW > 0);
    const pngPath = path.resolve('public', spec.file.replace(/^\//, ''));
    assert.ok(fs.existsSync(pngPath), `Missing sliced PNG: ${pngPath}`);
  }

  for (const emblem of NAV_EMBLEM_SPRITES) {
    assert.ok(emblem.x + emblem.width <= NAV_ATLAS_WIDTH);
    assert.ok(emblem.y + emblem.height <= NAV_ATLAS_HEIGHT);
    const pngPath = path.resolve('public', emblem.file.replace(/^\//, ''));
    assert.ok(fs.existsSync(pngPath), `Missing emblem PNG: ${pngPath}`);
  }

  for (const div of NAV_DIVIDER_SPRITES) {
    assert.ok(div.x + div.width <= NAV_ATLAS_WIDTH);
    assert.ok(div.y + div.height <= NAV_ATLAS_HEIGHT);
    const pngPath = path.resolve('public', div.file.replace(/^\//, ''));
    assert.ok(fs.existsSync(pngPath), `Missing divider PNG: ${pngPath}`);
  }
});

test('resolveNavBarSpec supports both numeric index and semantic name lookup', () => {
  assert.equal(resolveNavBarSpec(0).name, 'rune_vortex');
  assert.equal(resolveNavBarSpec('sylvan_leaf').index, 5);
  assert.equal(resolveNavBarSpec('winged').index, 9);
  assert.equal(resolveNavBarSpec('capsule_wide').index, 19);
  assert.equal(resolveNavBarByPreset('chapter').name, 'sylvan_leaf');
  assert.equal(resolveNavEmblemSpec('icon_flame').index, 6);
  assert.equal(resolveNavDividerSpec('divider_lotus').index, 3);
});

test('computeNavBarLayoutMetrics preserves center ornament aspect ratio without stretching across widths', () => {
  const sylvan = resolveNavBarSpec('sylvan_leaf'); // 5-zone bar
  const wide = computeNavBarLayoutMetrics(sylvan, 640, 48);
  const narrow = computeNavBarLayoutMetrics(sylvan, 220, 48);

  assert.equal(wide.mode, '5-zone');
  assert.equal(
    Math.round(wide.leftCapWidth + wide.leftRailWidth + wide.centerWidth + wide.rightRailWidth + wide.rightCapWidth),
    640
  );
  // Center emblem width must stay constant for the same bar height even when width grows 3x
  assert.equal(Math.round(wide.centerWidth), Math.round(narrow.centerWidth));
  assert.ok(wide.leftRailWidth > narrow.leftRailWidth);

  // Narrow fallback scales ornaments uniformly when width < sum of fixed ornaments
  const tight = computeNavBarLayoutMetrics(sylvan, 100, 48);
  assert.ok(
    Math.abs(
      tight.leftCapWidth + tight.leftRailWidth + tight.centerWidth + tight.rightRailWidth + tight.rightCapWidth - 100
    ) < 0.01
  );
  assert.ok(tight.renderHeight < 48);

  const capsule = resolveNavBarSpec('capsule_wide'); // 3-zone bar
  const capMetrics = computeNavBarLayoutMetrics(capsule, 300, 40);
  assert.equal(capMetrics.mode, '3-zone');
  assert.equal(capMetrics.centerWidth, 0);
  assert.ok(Math.abs(capMetrics.leftCapWidth + capMetrics.leftRailWidth + capMetrics.rightCapWidth - 300) < 0.01);
});

test('ObjectPool reuses released objects cleanly within maxSize', () => {
  let created = 0;
  const pool = new ObjectPool(() => ({ id: ++created }), 2);
  const a = pool.acquire();
  const b = pool.acquire();
  const c = pool.acquire();
  assert.equal(created, 3);
  pool.release(a);
  pool.release(b);
  pool.release(c); // exceeds maxSize 2
  assert.equal(pool.pooledCount, 2);
  const reused = pool.acquire();
  assert.equal(reused, b);
  assert.equal(created, 3);
});
