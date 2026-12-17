import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID_ARENA_BOUNDS_2D,
  GRID_CENTER_2D_X,
  GRID_CENTER_2D_Y,
  GRID_SCALE_K,
  buildGridLinePositions,
  computeGridArenaBounds3D,
} from './gridArena';

test('computeGridArenaBounds3D converts 2D playable bounds symmetrically around arena center', () => {
  const b = computeGridArenaBounds3D(GRID_ARENA_BOUNDS_2D);
  assert.equal(b.minX, (GRID_ARENA_BOUNDS_2D.minX - GRID_CENTER_2D_X) / GRID_SCALE_K);
  assert.equal(b.maxX, (GRID_ARENA_BOUNDS_2D.maxX - GRID_CENTER_2D_X) / GRID_SCALE_K);
  assert.equal(b.minZ, (GRID_ARENA_BOUNDS_2D.minY - GRID_CENTER_2D_Y) / GRID_SCALE_K);
  assert.equal(b.maxZ, (GRID_ARENA_BOUNDS_2D.maxY - GRID_CENTER_2D_Y) / GRID_SCALE_K);
  assert.ok(b.width > 120 && b.width < 125);
  assert.ok(b.depth > 84 && b.depth < 88);
});

test('buildGridLinePositions separates minor (2m) and major (10m) grid segments cleanly without origin overlap', () => {
  const { minorPositions, majorPositions, counts } = buildGridLinePositions(20, 20, 2, 10);
  assert.equal(minorPositions.length, counts.minorSegments * 6);
  assert.equal(majorPositions.length, counts.majorSegments * 6);

  // For range [-20..20] step 2: 21 lines per axis, minus origin (1), so 20 per axis = 40 total segments.
  // Major lines at -20, -10, 10, 20 -> 4 per axis = 8 major segments; remaining 32 minor segments.
  assert.equal(counts.majorSegments, 8);
  assert.equal(counts.minorSegments, 32);
});
