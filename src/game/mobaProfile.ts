import type { HeroSpec } from '../catalog/tanks/registry';
import type { HeroId } from './types';

export type CurrencyType = 'gold' | 'diamonds' | 'shards';

export interface Currencies {
  gold: number;
  diamonds: number;
  stamina: number;
  maxStamina: number;
  shards: number;
}

export interface MatchRecord {
  id: string;
  heroId: HeroId;
  enemyHeroId: HeroId;
  mode: 'pve' | 'pvp' | 'ranked';
  result: 'win' | 'loss' | 'training';
  kda: string;
  durationLabel: string;
  timestampLabel: string;
}

export interface MobaProfileState {
  uid: string;
  level: number;
  guildTag: string;
  guildName: string;
  vipLevel: number;
  bio: string;
  selectedTitle: string;
  rankName: string;
  rankTier: string;
  stars: number;
  maxStars: number;
  protectionPoints: number;
  protectionMax: number;
  winRatePct: number;
  totalMatches: number;
  avgKda: string;
  mvpCount: number;
  currencies: Currencies;
  claimedMilestones: string[];
  ownedShopItemIds: string[];
  equippedHeroSkinTag: string;
  matchHistory: MatchRecord[];
}

export interface ShopItem {
  id: string;
  name: string;
  subtitle: string;
  category: 'featured' | 'skins' | 'bundles' | 'shards';
  rarity: 'SSR' | 'SR' | 'R' | 'GÓI';
  currency: 'gold' | 'diamonds';
  price: number;
  originalPrice?: number;
  imageUrl: string;
  badge?: string;
  bonusText?: string;
}

export interface RankedMilestone {
  id: string;
  label: string;
  requirement: string;
  targetMatches: number;
  rewardGold: number;
  rewardDiamonds: number;
  rewardLabel: string;
}

export interface HeroRadarStats {
  offense: number; // 0..100
  durability: number; // 0..100
  ability: number; // 0..100
  mobility: number; // 0..100
  range: number; // 0..100
}

export const MOBA_PROFILE_STORAGE_KEY = 'sylvan-sanctum-moba-profile-v1';

export const DEFAULT_SHOP_ITEMS: ShopItem[] = [
  {
    id: 'skin_astral_valkyrie',
    name: 'Astral Valkyrie',
    subtitle: 'Ngoại trang Huyền Thoại · Hiệu ứng sao băng',
    category: 'featured',
    rarity: 'SSR',
    currency: 'diamonds',
    price: 1280,
    originalPrice: 1680,
    imageUrl: '/ui/celestial/shop/item_1.jpg',
    badge: 'GIẢM 24%',
  },
  {
    id: 'skin_frostblade_sovereign',
    name: 'Frostblade Sovereign',
    subtitle: 'Ngoại trang Kiếm Hoàng Băng Giá',
    category: 'skins',
    rarity: 'SR',
    currency: 'diamonds',
    price: 780,
    imageUrl: '/ui/celestial/shop/item_2.jpg',
    badge: 'MỚI',
  },
  {
    id: 'skin_solar_empress',
    name: 'Solar Empress',
    subtitle: 'Ngoại trang Nhật Hoàng Rực Lửa',
    category: 'skins',
    rarity: 'SSR',
    currency: 'diamonds',
    price: 1180,
    imageUrl: '/ui/celestial/shop/item_3.jpg',
    badge: 'HOT',
  },
  {
    id: 'bundle_astral_edge',
    name: 'Astral Edge Pack',
    subtitle: 'Gói 1.500 Vàng + Khung Tinh Tú + 30 Mảnh',
    category: 'bundles',
    rarity: 'GÓI',
    currency: 'diamonds',
    price: 450,
    originalPrice: 680,
    imageUrl: '/ui/celestial/shop/item_4.jpg',
    bonusText: '+1500 Vàng',
  },
  {
    id: 'bundle_starlight_vault',
    name: 'Starlight Vault',
    subtitle: 'Kho báu Tinh Quang · 3.200 Vàng + 60 Mảnh',
    category: 'bundles',
    rarity: 'GÓI',
    currency: 'diamonds',
    price: 890,
    imageUrl: '/ui/celestial/shop/item_5.jpg',
    bonusText: '+3200 Vàng',
  },
  {
    id: 'skin_zephyr_ranger',
    name: 'Zephyr Ranger',
    subtitle: 'Ngoại trang Phong Hành Xạ Thủ',
    category: 'skins',
    rarity: 'SR',
    currency: 'gold',
    price: 6800,
    imageUrl: '/ui/celestial/shop/item_6.jpg',
  },
  {
    id: 'kit_arcane_shards',
    name: 'Bộ Mảnh Pháp Lực',
    subtitle: 'Nhận 45 Mảnh Tinh Tú nâng cấp biểu tượng',
    category: 'shards',
    rarity: 'R',
    currency: 'gold',
    price: 2400,
    imageUrl: '/ui/celestial/shop/item_7.jpg',
    bonusText: '+45 Mảnh',
  },
];

export const RANKED_MILESTONES: RankedMilestone[] = [
  {
    id: 'ms_10',
    label: 'Khởi Động',
    requirement: '10 trận',
    targetMatches: 10,
    rewardGold: 1200,
    rewardDiamonds: 0,
    rewardLabel: '1.200 Vàng',
  },
  {
    id: 'ms_25',
    label: 'Tinh Anh',
    requirement: '25 trận',
    targetMatches: 25,
    rewardGold: 2000,
    rewardDiamonds: 150,
    rewardLabel: '150 Kim Cương',
  },
  {
    id: 'ms_50',
    label: 'Chiến Thần',
    requirement: '50 trận',
    targetMatches: 50,
    rewardGold: 3500,
    rewardDiamonds: 300,
    rewardLabel: '300 Kim Cương',
  },
  {
    id: 'ms_100',
    label: 'Huyền Thoại',
    requirement: '100 trận',
    targetMatches: 100,
    rewardGold: 6000,
    rewardDiamonds: 600,
    rewardLabel: '600 Kim Cương',
  },
];

export const DEFAULT_MOBA_PROFILE: MobaProfileState = {
  uid: '8842-9017-26',
  level: 42,
  guildTag: 'SYLVAN',
  guildName: 'Thánh Điện Tinh Quang',
  vipLevel: 6,
  bio: 'Kiếm khách lạc giữa trời tinh tú · Ưu tiên Tam Đao Lưu & Nhẫn Thuật.',
  selectedTitle: 'Hộ Vệ Tinh Tú',
  rankName: 'Thần Thoại',
  rankTier: 'III',
  stars: 3,
  maxStars: 5,
  protectionPoints: 340,
  protectionMax: 500,
  winRatePct: 64.2,
  totalMatches: 128,
  avgKda: '7.4 / 2.6 / 5.8',
  mvpCount: 38,
  currencies: {
    gold: 18500,
    diamonds: 2450,
    stamina: 112,
    maxStamina: 120,
    shards: 95,
  },
  claimedMilestones: ['ms_10'],
  ownedShopItemIds: [],
  equippedHeroSkinTag: 'Mặc định',
  matchHistory: [
    {
      id: 'm1',
      heroId: 'zoro',
      enemyHeroId: 'apocalypse',
      mode: 'ranked',
      result: 'win',
      kda: '9/2/4',
      durationLabel: '04:18',
      timestampLabel: '12 phút trước',
    },
    {
      id: 'm2',
      heroId: 'naruto',
      enemyHeroId: 'sasuke',
      mode: 'pvp',
      result: 'win',
      kda: '6/1/3',
      durationLabel: '03:52',
      timestampLabel: '45 phút trước',
    },
    {
      id: 'm3',
      heroId: 'panda',
      enemyHeroId: 'thor',
      mode: 'ranked',
      result: 'loss',
      kda: '3/4/2',
      durationLabel: '05:06',
      timestampLabel: '2 giờ trước',
    },
    {
      id: 'm4',
      heroId: 'kakashi',
      enemyHeroId: 'luffy',
      mode: 'pve',
      result: 'training',
      kda: '12/0/0',
      durationLabel: '02:40',
      timestampLabel: 'Hôm qua',
    },
  ],
};

export function clampPct(val: number): number {
  return Math.max(12, Math.min(100, Math.round(val)));
}

/**
 * Derive balanced 0-100 pentagon/diamond combat attributes directly from HeroSpec stats.
 */
export function computeHeroRadarStats(spec: HeroSpec): HeroRadarStats {
  const offense = clampPct((spec.baseAd / 85) * 85 + (spec.attackCooldown < 0.7 ? 15 : 6));
  const durability = clampPct((spec.baseHp / 950) * 95);
  const ability = clampPct((spec.baseAp / 90) * 82 + (spec.baseMana / 550) * 20);
  const mobility = clampPct((spec.speed / 260) * 95);
  const range = clampPct((spec.attackRange / 460) * 95);
  return { offense, durability, ability, mobility, range };
}

export function sanitizeMobaProfile(raw: unknown): MobaProfileState {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_MOBA_PROFILE,
      currencies: { ...DEFAULT_MOBA_PROFILE.currencies },
      claimedMilestones: [...DEFAULT_MOBA_PROFILE.claimedMilestones],
      ownedShopItemIds: [...DEFAULT_MOBA_PROFILE.ownedShopItemIds],
      matchHistory: [...DEFAULT_MOBA_PROFILE.matchHistory],
    };
  }
  const p = raw as Partial<MobaProfileState>;
  const c = (p.currencies ?? {}) as Partial<Currencies>;
  return {
    ...DEFAULT_MOBA_PROFILE,
    uid: typeof p.uid === 'string' && p.uid ? p.uid : DEFAULT_MOBA_PROFILE.uid,
    level: typeof p.level === 'number' && Number.isFinite(p.level) ? Math.max(1, Math.round(p.level)) : DEFAULT_MOBA_PROFILE.level,
    guildTag: typeof p.guildTag === 'string' && p.guildTag ? p.guildTag.slice(0, 8) : DEFAULT_MOBA_PROFILE.guildTag,
    guildName: typeof p.guildName === 'string' && p.guildName ? p.guildName : DEFAULT_MOBA_PROFILE.guildName,
    vipLevel: typeof p.vipLevel === 'number' ? Math.max(0, Math.min(12, Math.round(p.vipLevel))) : DEFAULT_MOBA_PROFILE.vipLevel,
    bio: typeof p.bio === 'string' ? p.bio.slice(0, 120) : DEFAULT_MOBA_PROFILE.bio,
    selectedTitle: typeof p.selectedTitle === 'string' && p.selectedTitle ? p.selectedTitle : DEFAULT_MOBA_PROFILE.selectedTitle,
    rankName: typeof p.rankName === 'string' && p.rankName ? p.rankName : DEFAULT_MOBA_PROFILE.rankName,
    rankTier: typeof p.rankTier === 'string' ? p.rankTier : DEFAULT_MOBA_PROFILE.rankTier,
    stars: typeof p.stars === 'number' ? Math.max(0, Math.min(5, Math.round(p.stars))) : DEFAULT_MOBA_PROFILE.stars,
    maxStars: 5,
    protectionPoints:
      typeof p.protectionPoints === 'number'
        ? Math.max(0, Math.min(500, Math.round(p.protectionPoints)))
        : DEFAULT_MOBA_PROFILE.protectionPoints,
    protectionMax: 500,
    winRatePct: typeof p.winRatePct === 'number' ? Math.max(0, Math.min(100, p.winRatePct)) : DEFAULT_MOBA_PROFILE.winRatePct,
    totalMatches: typeof p.totalMatches === 'number' ? Math.max(0, Math.round(p.totalMatches)) : DEFAULT_MOBA_PROFILE.totalMatches,
    avgKda: typeof p.avgKda === 'string' && p.avgKda ? p.avgKda : DEFAULT_MOBA_PROFILE.avgKda,
    mvpCount: typeof p.mvpCount === 'number' ? Math.max(0, Math.round(p.mvpCount)) : DEFAULT_MOBA_PROFILE.mvpCount,
    currencies: {
      gold: typeof c.gold === 'number' && Number.isFinite(c.gold) ? Math.max(0, Math.round(c.gold)) : DEFAULT_MOBA_PROFILE.currencies.gold,
      diamonds:
        typeof c.diamonds === 'number' && Number.isFinite(c.diamonds)
          ? Math.max(0, Math.round(c.diamonds))
          : DEFAULT_MOBA_PROFILE.currencies.diamonds,
      stamina:
        typeof c.stamina === 'number' && Number.isFinite(c.stamina)
          ? Math.max(0, Math.min(120, Math.round(c.stamina)))
          : DEFAULT_MOBA_PROFILE.currencies.stamina,
      maxStamina: 120,
      shards:
        typeof c.shards === 'number' && Number.isFinite(c.shards)
          ? Math.max(0, Math.round(c.shards))
          : DEFAULT_MOBA_PROFILE.currencies.shards,
    },
    claimedMilestones: Array.isArray(p.claimedMilestones)
      ? p.claimedMilestones.filter((x): x is string => typeof x === 'string')
      : [...DEFAULT_MOBA_PROFILE.claimedMilestones],
    ownedShopItemIds: Array.isArray(p.ownedShopItemIds)
      ? p.ownedShopItemIds.filter((x): x is string => typeof x === 'string')
      : [],
    equippedHeroSkinTag:
      typeof p.equippedHeroSkinTag === 'string' && p.equippedHeroSkinTag
        ? p.equippedHeroSkinTag
        : DEFAULT_MOBA_PROFILE.equippedHeroSkinTag,
    matchHistory: Array.isArray(p.matchHistory) && p.matchHistory.length > 0
      ? p.matchHistory.slice(0, 12)
      : [...DEFAULT_MOBA_PROFILE.matchHistory],
  };
}

export function loadMobaProfile(): MobaProfileState {
  if (typeof window === 'undefined') return sanitizeMobaProfile(null);
  try {
    const raw = window.localStorage.getItem(MOBA_PROFILE_STORAGE_KEY);
    if (!raw) return sanitizeMobaProfile(null);
    return sanitizeMobaProfile(JSON.parse(raw));
  } catch {
    return sanitizeMobaProfile(null);
  }
}

export function saveMobaProfile(profile: MobaProfileState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MOBA_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function purchaseShopItem(
  profile: MobaProfileState,
  item: ShopItem
): { ok: true; next: MobaProfileState } | { ok: false; reason: 'owned' | 'insufficient' } {
  const isConsumable = item.category === 'bundles' || item.category === 'shards';
  if (!isConsumable && profile.ownedShopItemIds.includes(item.id)) {
    return { ok: false, reason: 'owned' };
  }
  const bal = item.currency === 'gold' ? profile.currencies.gold : profile.currencies.diamonds;
  if (bal < item.price) {
    return { ok: false, reason: 'insufficient' };
  }
  const currencies: Currencies = {
    ...profile.currencies,
    gold: item.currency === 'gold' ? profile.currencies.gold - item.price : profile.currencies.gold,
    diamonds:
      item.currency === 'diamonds' ? profile.currencies.diamonds - item.price : profile.currencies.diamonds,
  };
  if (item.id === 'bundle_astral_edge') {
    currencies.gold += 1500;
    currencies.shards += 30;
  } else if (item.id === 'bundle_starlight_vault') {
    currencies.gold += 3200;
    currencies.shards += 60;
  } else if (item.id === 'kit_arcane_shards') {
    currencies.shards += 45;
  }
  const ownedShopItemIds = isConsumable
    ? profile.ownedShopItemIds
    : [...profile.ownedShopItemIds, item.id];

  return {
    ok: true,
    next: {
      ...profile,
      currencies,
      ownedShopItemIds,
      equippedHeroSkinTag: !isConsumable ? item.name : profile.equippedHeroSkinTag,
    },
  };
}

export function claimRankedMilestone(
  profile: MobaProfileState,
  milestone: RankedMilestone
): { ok: true; next: MobaProfileState } | { ok: false; reason: 'claimed' | 'locked' } {
  if (profile.claimedMilestones.includes(milestone.id)) {
    return { ok: false, reason: 'claimed' };
  }
  if (profile.totalMatches < milestone.targetMatches) {
    return { ok: false, reason: 'locked' };
  }
  return {
    ok: true,
    next: {
      ...profile,
      claimedMilestones: [...profile.claimedMilestones, milestone.id],
      currencies: {
        ...profile.currencies,
        gold: profile.currencies.gold + milestone.rewardGold,
        diamonds: profile.currencies.diamonds + milestone.rewardDiamonds,
      },
    },
  };
}

export function formatCompactNumber(n: number): string {
  return n.toLocaleString('vi-VN');
}
