import { BASIC_KAKASHI } from './basic_kakashi';
import { BASIC_LUFFY } from './basic_luffy';
import { BASIC_NARUTO } from './basic_naruto';
import { BASIC_PO } from './basic_po';
import { BASIC_SASUKE } from './basic_sasuke';
import { BASIC_ZORO } from './basic_zoro';
import type { MobaBasicAttackHeroData, MobaBasicHeroId } from './types';

export * from './types';
export * from './mobaAutoAttack';
export { BASIC_ZORO, BASIC_PO, BASIC_NARUTO, BASIC_KAKASHI, BASIC_LUFFY, BASIC_SASUKE };

export const MOBA_BASIC_DATA_BY_HERO: Record<MobaBasicHeroId, MobaBasicAttackHeroData> = {
  zoro: BASIC_ZORO,
  panda: BASIC_PO,
  naruto: BASIC_NARUTO,
  kakashi: BASIC_KAKASHI,
  luffy: BASIC_LUFFY,
  sasuke: BASIC_SASUKE,
};

export function getMobaBasicAttackHeroData(heroId: MobaBasicHeroId): MobaBasicAttackHeroData {
  return MOBA_BASIC_DATA_BY_HERO[heroId];
}
