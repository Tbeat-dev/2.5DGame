export type TankSpriteHeroId =
  | 'chopper'
  | 'apocalypse'
  | 'panda'
  | 'thor'
  | 'kakashi'
  | 'naruto'
  | 'luffy'
  | 'sasuke';
export type TankSpriteState = 'idle' | 'running' | 'attack';
export type TankSpriteDirection =
  | 'east'
  | 'south-east'
  | 'south'
  | 'south-west'
  | 'west'
  | 'north-west'
  | 'north'
  | 'north-east';

interface TankSpriteClip {
  frameCount: number;
  fps: number;
  folder?: string;
}

interface TankSpriteConfigEntry {
  tankId: string;
  basePath?: string;
  clips: Record<TankSpriteState, TankSpriteClip>;
}

export const MELEE_SPRITE_IDLE_FPS = 6;
export const MELEE_SPRITE_RUNNING_FPS = 9;
export const MELEE_SPRITE_WALK_DIST_PER_FRAME = 22;
export const MELEE_SPRITE_ATTACK_FPS = 12;
export const MELEE_SPRITE_ATTACK_DURATION_SEC = 9 / MELEE_SPRITE_ATTACK_FPS;

export const TANK_SPRITE_CONFIG: Record<TankSpriteHeroId, TankSpriteConfigEntry> = {
  chopper: {
    tankId: '10000029',
    clips: {
      idle: { frameCount: 8, fps: 8 },
      running: { frameCount: 8, fps: 13 },
      attack: { frameCount: 16, fps: 24 },
    },
  },
  apocalypse: {
    tankId: '10000072',
    clips: {
      idle: { frameCount: 8, fps: 8 },
      running: { frameCount: 8, fps: 13 },
      attack: { frameCount: 9, fps: 24 },
    },
  },
  panda: {
    tankId: '10000003',
    clips: {
      idle: { frameCount: 8, fps: MELEE_SPRITE_IDLE_FPS },
      running: { frameCount: 8, fps: MELEE_SPRITE_RUNNING_FPS },
      attack: { frameCount: 9, fps: MELEE_SPRITE_ATTACK_FPS },
    },
  },
  thor: {
    tankId: '10000039',
    clips: {
      idle: { frameCount: 8, fps: 8 },
      running: { frameCount: 8, fps: 13 },
      attack: { frameCount: 9, fps: 24 },
    },
  },
  kakashi: {
    tankId: '10000055',
    clips: {
      idle: { frameCount: 8, fps: MELEE_SPRITE_IDLE_FPS },
      running: { frameCount: 8, fps: MELEE_SPRITE_RUNNING_FPS },
      attack: { frameCount: 9, fps: MELEE_SPRITE_ATTACK_FPS },
    },
  },
  naruto: {
    tankId: '10000044',
    clips: {
      idle: { frameCount: 8, fps: MELEE_SPRITE_IDLE_FPS },
      running: { frameCount: 8, fps: MELEE_SPRITE_RUNNING_FPS },
      attack: { frameCount: 9, fps: MELEE_SPRITE_ATTACK_FPS },
    },
  },
  luffy: {
    tankId: '10000046',
    basePath: '/heroes/luffy/sprites/luffy/Idle/animations',
    clips: {
      idle: { frameCount: 8, fps: MELEE_SPRITE_IDLE_FPS, folder: 'Idle' },
      running: { frameCount: 8, fps: MELEE_SPRITE_RUNNING_FPS, folder: 'Running' },
      attack: {
        frameCount: 9,
        fps: MELEE_SPRITE_ATTACK_FPS,
        folder: 'Pixel_art_anime_Luffy_Gear_5_spins_rapidly_enlarge',
      },
    },
  },
  sasuke: {
    tankId: '10000093',
    basePath: '/heroes/sasuke/sprite/Idle/animations',
    clips: {
      idle: { frameCount: 8, fps: MELEE_SPRITE_IDLE_FPS, folder: 'Idle' },
      running: {
        frameCount: 7,
        fps: MELEE_SPRITE_RUNNING_FPS,
        folder: 'Sasuke_Uchiha_2D_pixel_art_running_animation_full',
      },
      attack: {
        frameCount: 7,
        fps: MELEE_SPRITE_ATTACK_FPS,
        folder: 'Sasuke_Uchiha_2D_pixel_art_anime_game_character_pe',
      },
    },
  },
};

export function isTankSpriteHero(heroId: string): heroId is TankSpriteHeroId {
  return (
    heroId === 'chopper' ||
    heroId === 'apocalypse' ||
    heroId === 'panda' ||
    heroId === 'thor' ||
    heroId === 'kakashi' ||
    heroId === 'naruto' ||
    heroId === 'luffy' ||
    heroId === 'sasuke'
  );
}

export const TANK_SPRITE_DIRECTIONS: readonly TankSpriteDirection[] = [
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
  'north',
  'north-east',
];

export function resolveTankSpriteDirection(angleRad: number): TankSpriteDirection {
  const twoPi = Math.PI * 2;
  const norm = ((angleRad % twoPi) + twoPi) % twoPi;
  const octant = Math.round(norm / (Math.PI / 4)) % 8;
  return TANK_SPRITE_DIRECTIONS[octant] ?? 'south';
}

export function getTankSpriteFrameUrl(
  heroId: TankSpriteHeroId,
  state: TankSpriteState,
  direction: TankSpriteDirection,
  frameIndex: number
): string {
  const config = TANK_SPRITE_CONFIG[heroId];
  const clip = config.clips[state];
  const safeIndex = Math.max(0, Math.min(clip.frameCount - 1, Math.floor(frameIndex)));
  const padded = String(safeIndex).padStart(3, '0');
  const basePath = config.basePath ?? `/heroes/${heroId}/sprites`;
  const folder = clip.folder ?? state;
  return `${basePath}/${folder}/${direction}/frame_${padded}.png`;
}

export function getTankSpriteAttackDuration(heroId: string): number {
  if (!isTankSpriteHero(heroId)) return 0;
  const clip = TANK_SPRITE_CONFIG[heroId].clips.attack;
  return clip.frameCount / clip.fps;
}

export function getHeroSpriteAttackDuration(heroId: string): number {
  if (isTankSpriteHero(heroId)) {
    return getTankSpriteAttackDuration(heroId);
  }
  if (heroId === 'zoro') {
    return MELEE_SPRITE_ATTACK_DURATION_SEC;
  }
  return 0;
}

export function getTankSpriteFrameSpec(
  actor: {
    heroId: string;
    facingAngle: number;
    isMoving: boolean;
    moveAnimTime: number;
    spriteAttackTimer?: number;
  },
  time: number
): {
  state: TankSpriteState;
  direction: TankSpriteDirection;
  frameIndex: number;
  url: string;
} | null {
  if (!isTankSpriteHero(actor.heroId)) return null;
  const heroId = actor.heroId;
  const direction = resolveTankSpriteDirection(actor.facingAngle);
  let state: TankSpriteState;
  let frameIndex: number;

  if ((actor.spriteAttackTimer ?? 0) > 0) {
    state = 'attack';
    const clip = TANK_SPRITE_CONFIG[heroId].clips.attack;
    const duration = clip.frameCount / clip.fps;
    const progress = 1 - Math.min(1, Math.max(0, (actor.spriteAttackTimer ?? 0) / duration));
    frameIndex = Math.min(clip.frameCount - 1, Math.floor(progress * clip.frameCount));
  } else if (actor.isMoving) {
    state = 'running';
    const clip = TANK_SPRITE_CONFIG[heroId].clips.running;
    frameIndex = Math.floor(Math.max(0, actor.moveAnimTime) * clip.fps) % clip.frameCount;
  } else {
    state = 'idle';
    const clip = TANK_SPRITE_CONFIG[heroId].clips.idle;
    frameIndex = Math.floor(Math.max(0, time) * clip.fps) % clip.frameCount;
  }

  return {
    state,
    direction,
    frameIndex,
    url: getTankSpriteFrameUrl(heroId, state, direction, frameIndex),
  };
}

export function getAllTankSpriteUrls(): string[] {
  const urls: string[] = [];
  for (const heroId of Object.keys(TANK_SPRITE_CONFIG) as TankSpriteHeroId[]) {
    for (const state of Object.keys(TANK_SPRITE_CONFIG[heroId].clips) as TankSpriteState[]) {
      const clip = TANK_SPRITE_CONFIG[heroId].clips[state];
      for (const direction of TANK_SPRITE_DIRECTIONS) {
        for (let frame = 0; frame < clip.frameCount; frame++) {
          urls.push(getTankSpriteFrameUrl(heroId, state, direction, frame));
        }
      }
    }
  }
  return urls;
}