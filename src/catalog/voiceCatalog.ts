import type { HeroId } from '../game/types';

export type HeroVoiceEvent =
  | 'idle'
  | 'attack'
  | 'hit'
  | 'skillQ'
  | 'skillE'
  | 'skillR'
  | 'dead'
  | 'win';

export type HeroVoiceSet = Record<HeroVoiceEvent, readonly string[]>;

export const HERO_VOICE_CATALOG: Partial<Record<HeroId, HeroVoiceSet>> = {
  zoro: {
    idle: [
      '/heroes/zoro/voice/zoro_idle_1.mp3',
      '/heroes/zoro/voice/zoro_idle_2.mp3',
      '/heroes/zoro/voice/zoro_idle_3.mp3',
    ],
    attack: ['/heroes/zoro/voice/zoro_attack_1.mp3'],
    hit: ['/heroes/zoro/voice/zoro_attack_1.mp3'],
    skillQ: ['/heroes/zoro/voice/zoro_skill1.mp3'],
    skillE: ['/heroes/zoro/voice/zoro_skill2.mp3', '/heroes/zoro/voice/zoro_skill2_2.mp3'],
    skillR: ['/heroes/zoro/voice/zoro_skill3.mp3', '/heroes/zoro/voice/zoro_skill3_2.mp3'],
    dead: ['/heroes/zoro/voice/zoro_dead.mp3'],
    win: ['/heroes/zoro/voice/zoro_win.mp3'],
  },
  chopper: {
    idle: [
      '/heroes/chopper/voice/chopper_idle_1.mp3',
      '/heroes/chopper/voice/chopper_idle_2.mp3',
    ],
    attack: ['/heroes/chopper/voice/chopper_attack_1.mp3'],
    hit: ['/heroes/chopper/voice/chopper_hit_1.mp3'],
    skillQ: ['/heroes/chopper/voice/chopper_skill1.mp3'],
    skillE: ['/heroes/chopper/voice/chopper_skill2.mp3'],
    skillR: ['/heroes/chopper/voice/chopper_skill3.mp3', '/heroes/chopper/voice/chopper_skill3_2.mp3'],
    dead: ['/heroes/chopper/voice/chopper_dead.mp3'],
    win: ['/heroes/chopper/voice/chopper_win.mp3', '/heroes/chopper/voice/chopper_win_2.mp3'],
  },
};

export function hasHeroVoice(heroId: HeroId): boolean {
  return Boolean(HERO_VOICE_CATALOG[heroId]);
}

export function pickHeroVoiceUrl(
  heroId: HeroId,
  event: HeroVoiceEvent,
  variantIndex?: number
): string | null {
  const set = HERO_VOICE_CATALOG[heroId];
  if (!set) return null;
  const list = set[event];
  if (!list || list.length === 0) return null;
  if (variantIndex !== undefined) {
    const safeIdx = ((Math.floor(variantIndex) % list.length) + list.length) % list.length;
    return list[safeIdx];
  }
  const idx = Math.floor(Math.random() * list.length);
  return list[idx];
}

export function getAllHeroVoiceUrls(): string[] {
  const urls = new Set<string>();
  for (const set of Object.values(HERO_VOICE_CATALOG)) {
    if (!set) continue;
    for (const list of Object.values(set)) {
      for (const url of list) {
        urls.add(url);
      }
    }
  }
  return Array.from(urls);
}
