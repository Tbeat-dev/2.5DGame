import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimRankedMilestone,
  computeHeroRadarStats,
  DEFAULT_MOBA_PROFILE,
  DEFAULT_SHOP_ITEMS,
  purchaseShopItem,
  RANKED_MILESTONES,
  sanitizeMobaProfile,
} from './mobaProfile';
import { getHeroSpec } from '../catalog/tanks/registry';

test('sanitizeMobaProfile falls back cleanly for invalid input', () => {
  const safe = sanitizeMobaProfile(null);
  assert.equal(safe.uid, DEFAULT_MOBA_PROFILE.uid);
  assert.equal(safe.currencies.gold, DEFAULT_MOBA_PROFILE.currencies.gold);
  assert.ok(safe.matchHistory.length > 0);
});

test('purchaseShopItem deducts diamonds and marks skin owned once', () => {
  const base = sanitizeMobaProfile(null);
  const skin = DEFAULT_SHOP_ITEMS[0]; // Astral Valkyrie, 1280 diamonds
  const res1 = purchaseShopItem(base, skin);
  assert.equal(res1.ok, true);
  if (!res1.ok) return;
  assert.equal(res1.next.currencies.diamonds, base.currencies.diamonds - skin.price);
  assert.ok(res1.next.ownedShopItemIds.includes(skin.id));

  const res2 = purchaseShopItem(res1.next, skin);
  assert.equal(res2.ok, false);
  if (!res2.ok) {
    assert.equal(res2.reason, 'owned');
  }
});

test('purchaseShopItem handles consumable bundles and insufficient funds', () => {
  const base = sanitizeMobaProfile({ ...DEFAULT_MOBA_PROFILE, currencies: { ...DEFAULT_MOBA_PROFILE.currencies, diamonds: 100 } });
  const skin = DEFAULT_SHOP_ITEMS[0];
  const fail = purchaseShopItem(base, skin);
  assert.equal(fail.ok, false);
  if (!fail.ok) assert.equal(fail.reason, 'insufficient');

  const rich = sanitizeMobaProfile(null);
  const bundle = DEFAULT_SHOP_ITEMS.find((i) => i.id === 'bundle_astral_edge')!;
  const ok = purchaseShopItem(rich, bundle);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.next.currencies.gold, rich.currencies.gold + 1500);
    assert.equal(ok.next.currencies.shards, rich.currencies.shards + 30);
  }
});

test('claimRankedMilestone unlocks and prevents double claiming', () => {
  const base = sanitizeMobaProfile({ ...DEFAULT_MOBA_PROFILE, totalMatches: 60, claimedMilestones: [] });
  const ms50 = RANKED_MILESTONES.find((m) => m.id === 'ms_50')!;
  const ms100 = RANKED_MILESTONES.find((m) => m.id === 'ms_100')!;

  const locked = claimRankedMilestone(base, ms100);
  assert.equal(locked.ok, false);
  if (!locked.ok) assert.equal(locked.reason, 'locked');

  const claimed = claimRankedMilestone(base, ms50);
  assert.equal(claimed.ok, true);
  if (!claimed.ok) return;
  assert.equal(claimed.next.currencies.diamonds, base.currencies.diamonds + ms50.rewardDiamonds);

  const dup = claimRankedMilestone(claimed.next, ms50);
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.equal(dup.reason, 'claimed');
});

test('computeHeroRadarStats bounds all axes to 12..100', () => {
  const stats = computeHeroRadarStats(getHeroSpec('zoro'));
  for (const val of Object.values(stats)) {
    assert.ok(val >= 12 && val <= 100);
  }
});
