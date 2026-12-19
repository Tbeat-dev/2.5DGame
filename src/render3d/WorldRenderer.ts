import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  External3DCollisionConfig,
  ActorSnapshot,
  EnemySnapshot,
  GameEngine,
  GameWorldSnapshot,
  LuffyGear5CraterSnapshot,
} from '../game/engine';
import {
  LUFFY_GEAR5_CRATER_DURATION,
  LUFFY_GEAR5_IMPACT_RADIUS,
  computeLuffyGear5CraterProgress,
} from '../game/luffyGear5';
import { resolveTankAnim } from '../catalog/tanks/catalog';
import { ZORO_SKINS } from '../catalog/zoroCatalog';
import { isMeleeDuelistHero } from '../game/rules';
import {
  MELEE_SPRITE_IDLE_FPS,
  MELEE_SPRITE_WALK_DIST_PER_FRAME,
} from '../game/tankSpriteCatalog';
import type { GameMode, HeroId, ZoroSkinId } from '../game/types';
import { aimAngleToThreeRotY, type SkillAimState } from '../game/skillTargeting';
import { SkillIndicator3D } from './SkillIndicator3D';
import { SkillRangeRing3D } from './SkillRangeRing3D';
import {
  DEFAULT_SILVER_RING_COLOR,
  ORNATE_RING_BAND_SCALE_COMPENSATION,
  UNIFIED_ORNATE_RING_VARIANT,
  VISUAL_SKILL_RING_SCALE,
  getHeroRingColor,
  resolveHeroSkillRingVariant,
  resolveZoneRingVariant,
  shouldRenderZoneRangeRing,
} from './ornateRingAtlas';
import {
  GRID_ARENA_BOUNDS_2D,
  createGridArena,
  type GridArenaSceneObjects,
} from './gridArena';
import {
  NARUTO_Q_RING_LOOP_FRAMES,
  resolveNineTailsPlacement,
  type NineTailsPlacementOut,
} from './narutoVfx';
import {
  HERO_SPRITE_RENDER_ORDER,
  resolveAdditiveVfxOpacity,
  resolveBillboardSkillRenderOrder,
  resolvePandaVfxScaleBoost,
} from './heroSpriteScale';
import {
  computeSakugaSlashLocalAlignRad,
  getSakugaSpec,
  isSakugaAnimKey,
  isSakugaImpactAnim,
  isSakugaShieldAnim,
  isSakugaSlashAnim,
} from './sakugaVfx';
import { AtlasFxRenderer } from './atlasFx';
import {
  angleToDir8,
  DIRS_8,
  setPlaneSubRectUV,
  SpriteAssetBank,
  type Dir8,
  type SpriteAnimKey,
} from './spriteLoader';

/**
 * ============================================================================
 * ÁNH XẠ TOẠ ĐỘ 2D (engine.ts) <-> 3D (Three.js HD-2D World)
 * ============================================================================
 * - 2D Engine World: 1800 x 1300 px, tâm sân thánh địa (dais) tại (900, 700),
 *   bán kính dais 2D = 92 px.
 * - 3D World (`terrain.glb` + `sanctum_structures.glb`): 360 x 360 m, tâm tại (0, 0),
 *   daisRadius = 6.6 m.
 * - Tỉ lệ k = 14 (92 / 6.6 ≈ 13.94, chốt k = 14):
 *     x3D = (x2D - 900) / 14
 *     z3D = (y2D - 700) / 14
 *     y3D = groundHeightAt(x3D, z3D)
 *   Nghịch đảo (aim raycast 3D -> 2D):
 *     x2D = x3D * 14 + 900
 *     y2D = z3D * 14 + 700
 * - Quy ước trục hướng (KHÔNG đảo Z, KHÔNG lật scale.x):
 *     +X = Đông (east, angle = 0)
 *     +Z = Nam  (south, angle = +PI / 2)
 *     -Z = Bắc  (north, angle = -PI / 2)
 *     -X = Tây  (west,  angle = +-PI)
 * ============================================================================
 */
export const WORLD_BASE = '/';
export const WORLD_SCALE_K = 14;
export const WORLD_CENTER_2D_X = 900;
export const WORLD_CENTER_2D_Y = 700;

export { angleToDir8, DIRS_8, type Dir8 };

export const MIN_RENDER_DISTANCE_M = 15;
export const MAX_RENDER_DISTANCE_M = 120;
export const MIN_CAMERA_Y_ANGLE_DEG = -18;
export const MAX_CAMERA_Y_ANGLE_DEG = 30;
export const MIN_CAMERA_Y_YAW_DEG = -180;
export const MAX_CAMERA_Y_YAW_DEG = 180;

export type GraphicsQualityPreset = 'low' | 'medium' | 'high';
export type ShadowQuality = 'off' | 'low' | 'high';

export interface GraphicsSettings {
  preset: GraphicsQualityPreset;
  renderDistanceMeters: number;
  shadows: ShadowQuality;
  resolutionScale: number;
  brazierLights: boolean;
  unlockYAxis: boolean;
  cameraYOffsetDeg: number;
  cameraYYawDeg: number;
}

export const GRAPHICS_PRESETS: Record<GraphicsQualityPreset, GraphicsSettings> = {
  low: {
    preset: 'low',
    renderDistanceMeters: 15,
    shadows: 'off',
    resolutionScale: 0.75,
    brazierLights: false,
    unlockYAxis: false,
    cameraYOffsetDeg: 0,
    cameraYYawDeg: 0,
  },
  medium: {
    preset: 'medium',
    renderDistanceMeters: 35,
    shadows: 'low',
    resolutionScale: 0.85,
    brazierLights: true,
    unlockYAxis: false,
    cameraYOffsetDeg: 0,
    cameraYYawDeg: 0,
  },
  high: {
    preset: 'high',
    renderDistanceMeters: 70,
    shadows: 'high',
    resolutionScale: 1.0,
    brazierLights: true,
    unlockYAxis: false,
    cameraYOffsetDeg: 0,
    cameraYYawDeg: 0,
  },
};

export interface WorldLoadProgress {
  percent: number;
  stageLabel: string;
}

export interface WorldLoadOptions {
  heroId: HeroId;
  zoroSkin?: ZoroSkinId;
  mode: GameMode;
  botHeroId?: HeroId;
}

export type CameraPresetId = 'hd2d' | 'close' | 'iso';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  fov: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  yawOffset: number;
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  hd2d: {
    id: 'hd2d',
    label: 'HD-2D Chuẩn',
    fov: 44,
    offsetX: 0,
    offsetY: 19.5,
    offsetZ: 17.5,
    yawOffset: 0,
  },
  close: {
    id: 'close',
    label: 'Cận Chiến',
    fov: 45,
    offsetX: 0,
    offsetY: 13.2,
    offsetZ: 13.5,
    yawOffset: 0,
  },
  iso: {
    id: 'iso',
    label: 'Chéo 45°',
    fov: 42,
    offsetX: 12.5,
    offsetY: 20.6,
    offsetZ: 13.5,
    yawOffset: -Math.atan2(12.5, 13.5),
  },
};

export function world2DTo3D(
  x2d: number,
  y2d: number,
  out: { x: number; z: number } = { x: 0, z: 0 }
): { x: number; z: number } {
  out.x = (x2d - WORLD_CENTER_2D_X) / WORLD_SCALE_K;
  out.z = (y2d - WORLD_CENTER_2D_Y) / WORLD_SCALE_K;
  return out;
}

export function world3DTo2D(
  x3d: number,
  z3d: number,
  out: { x: number; y: number } = { x: 0, y: 0 }
): { x: number; y: number } {
  out.x = x3d * WORLD_SCALE_K + WORLD_CENTER_2D_X;
  out.y = z3d * WORLD_SCALE_K + WORLD_CENTER_2D_Y;
  return out;
}

// Lightweight 3D Grid Arena constants (no GLTF manifest needed)

interface ActorVisualRig {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  shadow: THREE.Mesh;
  ring: THREE.Mesh;
  ringMaterial: THREE.MeshBasicMaterial;
  hpBg?: THREE.Mesh;
  hpFill?: THREE.Mesh;
  hpFillMat?: THREE.MeshBasicMaterial;
}

interface EnemyVisualRig {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  targetOutline: THREE.Sprite;
  targetOutlineMat: THREE.SpriteMaterial;
  targetRing: THREE.Mesh;
  targetRingMat: THREE.MeshBasicMaterial;
  shadow: THREE.Mesh;
  hpBg: THREE.Mesh;
  hpFill: THREE.Mesh;
  hpFillMat: THREE.MeshBasicMaterial;
  dummyLabel: THREE.Sprite;
}

interface ChestVisualRig {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  shadow: THREE.Mesh;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
}

interface ProjectileVisualRig {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
}

interface SlashVisualRig {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
}

interface AfterImageVisualRig {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
}

interface ZoneVisualRig {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  innerMesh: THREE.Mesh;
  innerMat: THREE.MeshBasicMaterial;
  pulseMesh: THREE.Mesh;
  pulseMat: THREE.MeshBasicMaterial;
  kamuiDome?: THREE.Mesh;
  kamuiDomeMat?: THREE.MeshBasicMaterial;
  kamuiRingA?: THREE.Mesh;
  kamuiRingAMat?: THREE.MeshBasicMaterial;
  kamuiRingB?: THREE.Mesh;
  kamuiRingBMat?: THREE.MeshBasicMaterial;
}

interface DoraemonPylon3D {
  group: THREE.Group;
  shadow: THREE.Mesh;
  base: THREE.Mesh;
  collar: THREE.Mesh;
  collarMat: THREE.MeshStandardMaterial;
  post: THREE.Mesh;
  orb: THREE.Mesh;
  orbMat: THREE.MeshStandardMaterial;
  gyroRing: THREE.Mesh;
  gyroMat: THREE.MeshStandardMaterial;
}

interface DoraemonBarrier3DRig {
  root: THREE.Group;
  pylonA: DoraemonPylon3D;
  pylonB: DoraemonPylon3D;
  beamGroup: THREE.Group;
  floorGlow: THREE.Mesh;
  floorGlowMat: THREE.MeshBasicMaterial;
  curtainMesh: THREE.Mesh;
  curtainMat: THREE.MeshBasicMaterial;
  coreCylinder: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  arcMeshA: THREE.Mesh;
  arcGeoA: THREE.BufferGeometry;
  arcMeshB: THREE.Mesh;
  arcGeoB: THREE.BufferGeometry;
  arcMat: THREE.MeshBasicMaterial;
  beamPlane0: THREE.Mesh;
  beamPlane1: THREE.Mesh;
  beamPlane2: THREE.Mesh;
  beamGeo: THREE.PlaneGeometry;
  beamMat: THREE.MeshBasicMaterial;
}

interface DoraemonDoor3DRig {
  root: THREE.Group;
  frameMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  doorPivot: THREE.Group;
  doorLeafMat: THREE.MeshStandardMaterial;
  doorPanelMat: THREE.MeshStandardMaterial;
  portalBackdropMat: THREE.MeshBasicMaterial;
  portalMesh: THREE.Mesh;
  portalMat: THREE.MeshBasicMaterial;
  portalGlowMesh: THREE.Mesh;
  portalGlowMat: THREE.MeshBasicMaterial;
  thresholdMat: THREE.MeshBasicMaterial;
}

interface NarutoRasengan3DRig {
  root: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  shellMesh: THREE.Mesh;
  shellMat: THREE.MeshBasicMaterial;
  outerSwirlMesh: THREE.Mesh;
  outerSwirlMat: THREE.MeshBasicMaterial;
  orbitRingA: THREE.Mesh;
  orbitRingAMat: THREE.MeshBasicMaterial;
  orbitRingB: THREE.Mesh;
  orbitRingBMat: THREE.MeshBasicMaterial;
  shockTorus: THREE.Mesh;
  shockMat: THREE.MeshBasicMaterial;
}

interface SkillEffectVisualRig {
  mesh: THREE.Mesh;
  crossMeshA: THREE.Mesh;
  crossMeshB: THREE.Mesh;
  geometry: THREE.PlaneGeometry;
  material: THREE.MeshBasicMaterial;
}

interface BulletSheetVisualRig {
  mesh: THREE.Mesh;
  crossMeshA: THREE.Mesh;
  crossMeshB: THREE.Mesh;
  geometry: THREE.PlaneGeometry;
  material: THREE.MeshBasicMaterial;
}

interface FloatingTextVisualRig {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
}

export interface ChunkDebugStats {
  debugEnabled: boolean;
  chunkCullingEnabled: boolean;
  visibleChunks: number;
  totalChunks: number;
  lod0Chunks: number;
  lod1Chunks: number;
  lod2Chunks: number;
  arenaChunks: number;
  currentChunkKey: number;
  currentCx: number;
  currentCz: number;
  drawCalls: number;
  triangles: number;
  fps: number;
  renderMs: number;
  frameCount: number;
  activeVfxCount: number;
}

interface LuffyGear5ActorRig {
  root: THREE.Group;
  auraGroup: THREE.Group;
  auraGlowSprite: THREE.Sprite;
  auraGlowMat: THREE.SpriteMaterial;
  auraHalo: THREE.Mesh;
  auraHaloMat: THREE.MeshBasicMaterial;
  auraClouds: THREE.Sprite[];
  auraCloudMat: THREE.SpriteMaterial;
  targetGroup: THREE.Group;
  targetShadowMat: THREE.MeshBasicMaterial;
  targetOuterRingMat: THREE.MeshBasicMaterial;
  targetInnerRing: THREE.Mesh;
  targetInnerRingMat: THREE.MeshBasicMaterial;
  fistGroup: THREE.Group;
  forearmMesh: THREE.Mesh;
  fistCoreGroup: THREE.Group;
  fistBodyMat: THREE.MeshStandardMaterial;
  fistHakiGlow: THREE.Sprite;
  fistHakiGlowMat: THREE.SpriteMaterial;
  fistVortexGroup: THREE.Group;
  vortexPlaneA: THREE.Mesh;
  vortexPlaneB: THREE.Mesh;
  vortexRingMat: THREE.MeshBasicMaterial;
  vortexClouds: THREE.Sprite[];
  vortexCloudMat: THREE.SpriteMaterial;
  whiteBoltMesh: THREE.Mesh;
  whiteBoltPos: Float32Array;
  whiteBoltMat: THREE.MeshBasicMaterial;
  hakiRedBoltMesh: THREE.Mesh;
  hakiRedBoltPos: Float32Array;
  hakiRedBoltMat: THREE.MeshBasicMaterial;
  hakiDarkBoltMesh: THREE.Mesh;
  hakiDarkBoltPos: Float32Array;
  hakiDarkBoltMat: THREE.MeshBasicMaterial;
}

interface LuffyGear5CraterRig {
  root: THREE.Group;
  crackMesh: THREE.Mesh;
  crackMat: THREE.MeshBasicMaterial;
  shockOuterMesh: THREE.Mesh;
  shockOuterMat: THREE.MeshBasicMaterial;
  shockInnerMesh: THREE.Mesh;
  shockInnerMat: THREE.MeshBasicMaterial;
  dustGroup: THREE.Group;
  dustSprites: THREE.Sprite[];
  dustMats: THREE.SpriteMaterial[];
  rockMeshes: THREE.Mesh[];
  rockMat: THREE.MeshStandardMaterial;
  redBoltMesh: THREE.Mesh;
  redBoltPos: Float32Array;
  redBoltMat: THREE.MeshBasicMaterial;
  darkBoltMesh: THREE.Mesh;
  darkBoltPos: Float32Array;
  darkBoltMat: THREE.MeshBasicMaterial;
  whiteBoltMesh: THREE.Mesh;
  whiteBoltPos: Float32Array;
  whiteBoltMat: THREE.MeshBasicMaterial;
}

const UP_VECTOR = new THREE.Vector3(0, 1, 0);
const X_VECTOR = new THREE.Vector3(1, 0, 0);
const Z_VECTOR = new THREE.Vector3(0, 0, 1);
const MAX_PARTICLES = 420;
// Tỉ lệ px -> mét cho VFX/đạn khớp sát tỉ lệ sprite nhân vật 3D & hitbox thực tế
const VFX_PX_TO_3D = 0.45 / WORLD_SCALE_K;
const BULLET_PX_TO_3D = 0.56 / WORLD_SCALE_K;

const DIRECTIONAL_ANIMS = new Set([
  'skill_suolong01',
  'skill_suolong02',
  'skill_suolong03',
  'skill_tianqi01',
  'buff_xuanwo_r01',
  'buff_leiqie',
  'leiqie',
  'si_lanpangzi021_beam',
  'si_lanpangzi022_beam',
  'fxstart_xiangpijiguanqiang',
  'fxstart_xiangpijuquan',
  'skill_zuozhu05',
]);

const HORIZONTAL_BEAM_ANIMS = new Set(['si_lanpangzi021_beam', 'si_lanpangzi022_beam']);

// Tự động: các chiêu quét/đất nằm song song mặt đất; buff/hào quang/nổ/sét giáng hướng camera (Billboard)
const GROUND_SKILL_ANIMS = new Set([
  'skill_suolong01',
  'skill_suolong02',
  'skill_suolong03',
  'skill_tianqi01',
  'slow01',
  'si_xuanwo_k01',
  'xuanwo_buff',
  'buff_xuanwo_r01',
  'buff_speed',
  'si_fuzhirenzhe_k01',
  'si_fuzhirenzhe_k02',
  'buff_tishenshu',
  'buff_lanpangzi01',
  'buff_lanpangzi_b',
  'si_lanpangzi021',
  'si_lanpangzi021_beam',
  'si_lanpangzi022_beam',
  'fxstart_xiangpijiguanqiang',
  'fxstart_xiangpijuquan',
  'skill_zuozhu02',
  'skill_zuozhu05',
  'skill_zuozhu06',
  'buff_zuozhu',
  'buff_zuozhu01',
  'buff_zuozhu02',
  'buff_zuozhu06',
  'buff_xiongmao02',
]);

function probeSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const basic = String(gl.getParameter(gl.RENDERER) || '');
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|ANGLE \(.*SwiftShader/i.test(
      `${unmasked} ${basic}`
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSoft;
  } catch {
    return false;
  }
}

export class WorldRenderer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget;
  private spriteBank: SpriteAssetBank;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  private gridGroup = new THREE.Group();
  private gridArena: GridArenaSceneObjects | null = null;
  private entitiesGroup = new THREE.Group();
  private vfxGroup = new THREE.Group();

  private loadedTextures = new Map<string, THREE.Texture>();
  private chunkDebugEnabled = false;
  private lastDrawCalls = 0;
  private lastTriangles = 0;
  private lastWallMs = 0;
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;
  private currentFps = 0;
  private lastRenderMs = 0;
  private activeVfxCount = 0;
  private debugStressVfxCount = 0;
  private luffyGear5Pool: LuffyGear5ActorRig[] = [];
  private luffyGear5CraterPool: LuffyGear5CraterRig[] = [];

  // Shared lightweight geometries for contact shadows, ground rings, slashes, HP bars
  private shadowGeo: THREE.PlaneGeometry;
  private ringGeo: THREE.RingGeometry;
  private thinRingGeo: THREE.RingGeometry;
  private crispRingGeo: THREE.RingGeometry;
  private discGeo: THREE.CircleGeometry;
  private slashGeo: THREE.PlaneGeometry;
  private hpGeo: THREE.PlaneGeometry;

  // Entity & VFX visual rigs (zero steady-state GC)
  private playerRig: ActorVisualRig;
  private botRig: ActorVisualRig;
  private enemyPool: EnemyVisualRig[] = [];
  private dummyLabelTexture: THREE.CanvasTexture | null = null;
  private chestPool: ChestVisualRig[] = [];
  private projPool: ProjectileVisualRig[] = [];
  private bulletSheetPool: BulletSheetVisualRig[] = [];
  private slashPool: SlashVisualRig[] = [];
  private afterImagePool: AfterImageVisualRig[] = [];
  private zonePool: ZoneVisualRig[] = [];
  private doraemonBarrierPool: DoraemonBarrier3DRig[] = [];
  private doraemonDoorPool: DoraemonDoor3DRig[] = [];
  private narutoRasenganPool: NarutoRasengan3DRig[] = [];
  private sasukeDecoyPool: ActorVisualRig[] = [];
  private narutoClonePool: ActorVisualRig[] = [];
  private kakashiWoodPool: THREE.Group[] = [];
  private skillPool: SkillEffectVisualRig[] = [];
  private floatTextPool: FloatingTextVisualRig[] = [];
  private particleInstMesh: THREE.InstancedMesh;
  private aimCursorMesh: THREE.Mesh;
  private aimCursorMat: THREE.MeshBasicMaterial;
  private skillRangeRings: SkillRangeRing3D;
  private skillIndicator: SkillIndicator3D;
  private atlasFxRenderer: AtlasFxRenderer;
  private playerBasicAttackRing: THREE.LineLoop;
  private playerBasicAttackRingMat: THREE.LineBasicMaterial;
  private attackZoneDebugEnabled = false;
  private attackZoneDebugGroup: THREE.Group;
  private attackZoneRangeRing: THREE.LineLoop;
  private attackZoneDashRing: THREE.LineLoop;
  private attackZoneConeMesh: THREE.Mesh;
  private attackZoneConeOutline: THREE.LineLoop;
  private attackZoneConeDeg = -1;
  private attackZoneProjMesh: THREE.Mesh;
  private attackZoneProjOutline: THREE.LineLoop;
  private readonly resolveGroundYBound = (x3d: number, z3d: number): number =>
    this.resolveWalkableGroundY(x3d, z3d);
  private targetedEnemyIdSet = new Set<number>();
  private tmp3DTarget = { x: 0, z: 0 };
  private thorStrikeLight: THREE.PointLight;
  private pendingFlashIntensity = 0;
  private pendingFlashX = 0;
  private pendingFlashY = 0;
  private pendingFlashZ = 0;
  private pendingFlashColor = 0xbae6fd;

  // Reusable raycasters, frustum culler & scratch math objects (zero allocations per frame)
  private frustum = new THREE.Frustum();
  private projScreenMatrix = new THREE.Matrix4();
  private cullSphere = new THREE.Sphere();
  private tmpVec3A = new THREE.Vector3();
  private tmpVec3B = new THREE.Vector3();
  private tmpMat4 = new THREE.Matrix4();
  private tmpScale = new THREE.Vector3();
  private tmpColor = new THREE.Color();
  private tmpQuatA = new THREE.Quaternion();
  private tmpQuatB = new THREE.Quaternion();
  private tmpEuler = new THREE.Euler();

  private aimRaycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(UP_VECTOR, 0);
  private aimHitVec = new THREE.Vector3();
  private mouseNDC = new THREE.Vector2(0, 0);
  private hasPointer = false;

  private tmp3D = { x: 0, z: 0 };
  private tmp2D = { x: 0, y: 0 };
  private nineTailsOut: NineTailsPlacementOut = {
    centerX: 0,
    centerY: 0,
    centerZ: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    renderOrder: 3,
    backDirX: 0,
    backDirZ: 0,
    tipOffsetY: 0,
  };

  // Camera rig state
  private cameraPreset: CameraPresetId = 'hd2d';
  private zoomScale = 1.0;
  private unlockedYawDeg = 0;
  private unlockedPitchOffsetDeg = 0;
  private isOrbitDragging = false;
  private orbitButton: number | null = null;
  private orbitLastX = 0;
  private orbitLastY = 0;
  private onCameraYAnglesChange: ((pitchDeg: number, yawDeg: number) => void) | null = null;
  private camFocusPos = new THREE.Vector3(0, 0.4, 1.4);
  private camCurrentPos = new THREE.Vector3(0, 19.9, 18.9);
  private camLookTarget = new THREE.Vector3(0, 0.8, 1.4);
  private camInitialized = false;
  private shakeOffsetX = 0;
  private shakeOffsetZ = 0;

  private engineRef: GameEngine | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;
  private isSoftwareGl = false;
  private simTime = 0;
  private baseFogDensity = 0.0042;
  private graphicsSettings: GraphicsSettings = { ...GRAPHICS_PRESETS.medium };
  private frameCounter = 0;
  private lastShadowSnapX = 1e9;
  private lastShadowSnapZ = 1e9;
  private lastRenderedStateKey = '';
  private prioritizeNextSoftwareFrame = false;
  private preloadedHeroIds = new Set<HeroId>();

  constructor(container: HTMLElement) {
    this.container = container;

    const nativeDpr = window.devicePixelRatio || 1;
    this.isSoftwareGl = probeSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && nativeDpr < 1.5,
      powerPreference: 'high-performance',
    });

    this.renderer.setPixelRatio(Math.min(nativeDpr, this.isSoftwareGl ? 1 : 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.cursor = 'crosshair';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0x0d141f, this.baseFogDensity);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x0d141f);

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.3, 420);
    this.camera.position.copy(this.camCurrentPos);
    this.camera.lookAt(this.camLookTarget);
    this.renderer.setSize(width, height, false);

    // Lightweight environment reflection for metallic VFX / studio ground
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.24;

    this.hemiLight = new THREE.HemisphereLight(0xaecdf0, 0x1a2636, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.sunLight.position.set(28, 46, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isSoftwareGl ? 1024 : 1536;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.scene.add(this.gridGroup);
    this.scene.add(this.entitiesGroup);
    this.scene.add(this.vfxGroup);

    THREE.Cache.enabled = true;
    this.spriteBank = new SpriteAssetBank();

    // Shared geometries
    this.shadowGeo = new THREE.PlaneGeometry(1, 1);
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.ringGeo = new THREE.RingGeometry(0.72, 1.0, 28);
    this.ringGeo.rotateX(-Math.PI / 2);

    this.thinRingGeo = new THREE.RingGeometry(0.93, 1.0, 36);
    this.thinRingGeo.rotateX(-Math.PI / 2);

    this.crispRingGeo = new THREE.RingGeometry(0.978, 1.0, 64);
    this.crispRingGeo.rotateX(-Math.PI / 2);

    this.discGeo = new THREE.CircleGeometry(1, 28);
    this.discGeo.rotateX(-Math.PI / 2);

    this.slashGeo = new THREE.PlaneGeometry(2, 2);
    this.slashGeo.rotateX(-Math.PI / 2);

    this.hpGeo = new THREE.PlaneGeometry(1, 1);

    this.playerRig = this.createActorRig(false);
    this.botRig = this.createActorRig(true);

    const particleGeo = new THREE.PlaneGeometry(1, 1);
    const particleMat = new THREE.MeshBasicMaterial({
      map: this.spriteBank.getGlowDiscTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    this.particleInstMesh = new THREE.InstancedMesh(particleGeo, particleMat, MAX_PARTICLES);
    this.particleInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInstMesh.frustumCulled = false;
    this.particleInstMesh.count = 0;
    this.particleInstMesh.renderOrder = 5;
    this.tmpColor.setHex(0xffffff);
    this.particleInstMesh.setColorAt(0, this.tmpColor);
    if (this.particleInstMesh.instanceColor) {
      this.particleInstMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.vfxGroup.add(this.particleInstMesh);

    this.aimCursorMat = new THREE.MeshBasicMaterial({
      color: 0x3bf0e4,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.aimCursorMesh = new THREE.Mesh(this.ringGeo, this.aimCursorMat);
    this.aimCursorMesh.scale.setScalar(0.55);
    this.aimCursorMesh.visible = false;
    this.vfxGroup.add(this.aimCursorMesh);

    this.skillRangeRings = new SkillRangeRing3D(this.renderer.capabilities.getMaxAnisotropy());
    this.vfxGroup.add(this.skillRangeRings.root);

    this.skillIndicator = new SkillIndicator3D(this.skillRangeRings);
    this.vfxGroup.add(this.skillIndicator.root);

    this.atlasFxRenderer = new AtlasFxRenderer(this.vfxGroup);

    // Simple thin white circular line shared across all heroes for player basic-attack range
    const basicRingSegments = 96;
    const basicRingPositions = new Float32Array(basicRingSegments * 3);
    for (let i = 0; i < basicRingSegments; i++) {
      const a = (i / basicRingSegments) * Math.PI * 2;
      basicRingPositions[i * 3] = Math.cos(a);
      basicRingPositions[i * 3 + 1] = 0;
      basicRingPositions[i * 3 + 2] = Math.sin(a);
    }
    const basicRingGeo = new THREE.BufferGeometry();
    basicRingGeo.setAttribute('position', new THREE.BufferAttribute(basicRingPositions, 3));
    this.playerBasicAttackRingMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    this.playerBasicAttackRing = new THREE.LineLoop(basicRingGeo, this.playerBasicAttackRingMat);
    this.playerBasicAttackRing.renderOrder = 3;
    this.playerBasicAttackRing.frustumCulled = false;
    this.playerBasicAttackRing.visible = false;
    this.vfxGroup.add(this.playerBasicAttackRing);

    this.attackZoneDebugGroup = new THREE.Group();
    this.attackZoneDebugGroup.visible = false;
    this.attackZoneDebugGroup.renderOrder = 3;

    const azRangeMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    this.attackZoneRangeRing = new THREE.LineLoop(basicRingGeo, azRangeMat);
    this.attackZoneRangeRing.frustumCulled = false;
    this.attackZoneRangeRing.renderOrder = 3;
    this.attackZoneDebugGroup.add(this.attackZoneRangeRing);

    const azDashMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    this.attackZoneDashRing = new THREE.LineLoop(basicRingGeo, azDashMat);
    this.attackZoneDashRing.frustumCulled = false;
    this.attackZoneDashRing.renderOrder = 3;
    this.attackZoneDashRing.visible = false;
    this.attackZoneDebugGroup.add(this.attackZoneDashRing);

    const azConeFillMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const azConeOutlineMat = new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    this.attackZoneConeMesh = new THREE.Mesh(new THREE.BufferGeometry(), azConeFillMat);
    this.attackZoneConeMesh.frustumCulled = false;
    this.attackZoneConeMesh.renderOrder = 3;
    this.attackZoneConeOutline = new THREE.LineLoop(new THREE.BufferGeometry(), azConeOutlineMat);
    this.attackZoneConeOutline.frustumCulled = false;
    this.attackZoneConeOutline.renderOrder = 3;
    this.attackZoneDebugGroup.add(this.attackZoneConeMesh, this.attackZoneConeOutline);

    // Unit-length projectile corridor along +X from x=0..1, z=-0.5..0.5
    const projFillGeo = new THREE.PlaneGeometry(1, 1);
    projFillGeo.rotateX(-Math.PI / 2);
    projFillGeo.translate(0.5, 0, 0);
    const projOutlineVerts = new Float32Array([
      0, 0, -0.5,
      1, 0, -0.5,
      1, 0, 0.5,
      0, 0, 0.5,
    ]);
    const projOutlineGeo = new THREE.BufferGeometry();
    projOutlineGeo.setAttribute('position', new THREE.BufferAttribute(projOutlineVerts, 3));
    this.attackZoneProjMesh = new THREE.Mesh(
      projFillGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        fog: false,
      })
    );
    this.attackZoneProjMesh.frustumCulled = false;
    this.attackZoneProjMesh.renderOrder = 3;
    this.attackZoneProjOutline = new THREE.LineLoop(
      projOutlineGeo,
      new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      })
    );
    this.attackZoneProjOutline.frustumCulled = false;
    this.attackZoneProjOutline.renderOrder = 3;
    this.attackZoneDebugGroup.add(this.attackZoneProjMesh, this.attackZoneProjOutline);
    this.vfxGroup.add(this.attackZoneDebugGroup);

    this.thorStrikeLight = new THREE.PointLight(0xbae6fd, 0, 26, 1.5);
    this.thorStrikeLight.visible = false;
    this.vfxGroup.add(this.thorStrikeLight);

    this.bindInputEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private createActorRig(withHpBar: boolean): ActorVisualRig {
    const material = new THREE.SpriteMaterial({
      map: this.spriteBank.getFallbackTexture(),
      transparent: true,
      alphaTest: 0.08,
    });
    const sprite = new THREE.Sprite(material);
    sprite.center.set(0.5, 11 / 68);
    sprite.renderOrder = HERO_SPRITE_RENDER_ORDER;
    this.entitiesGroup.add(sprite);

    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.spriteBank.getContactShadowTexture(),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(this.shadowGeo, shadowMat);
    shadow.scale.set(2.55, 1, 1.85);
    shadow.renderOrder = 2;
    this.entitiesGroup.add(shadow);

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: withHpBar ? 0xff4769 : 0x3bf0e4,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMaterial);
    ring.scale.setScalar(1.75);
    ring.renderOrder = 2;
    this.entitiesGroup.add(ring);

    let hpBg: THREE.Mesh | undefined;
    let hpFill: THREE.Mesh | undefined;
    let hpFillMat: THREE.MeshBasicMaterial | undefined;
    if (withHpBar) {
      hpBg = new THREE.Mesh(
        this.hpGeo,
        new THREE.MeshBasicMaterial({ color: 0x090e16, transparent: true, opacity: 0.85, depthWrite: false })
      );
      hpBg.scale.set(2.35, 0.21, 1);
      hpBg.renderOrder = 6;
      this.entitiesGroup.add(hpBg);

      hpFillMat = new THREE.MeshBasicMaterial({ color: 0xff4769, transparent: true, depthWrite: false });
      hpFill = new THREE.Mesh(this.hpGeo, hpFillMat);
      hpFill.scale.set(2.25, 0.13, 1);
      hpFill.renderOrder = 7;
      this.entitiesGroup.add(hpFill);
    }

    return { sprite, material, shadow, ring, ringMaterial, hpBg, hpFill, hpFillMat };
  }

  private bindInputEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('mousedown', this.handleMouseDown);
    dom.addEventListener('auxclick', this.handleAuxClick);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('pointermove', this.handleWindowPointerMove);
    window.addEventListener('mouseup', this.handleWindowMouseUp);
    window.addEventListener('keydown', this.handleWindowKeyDown);
  }

  private unbindInputEvents(): void {
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('mousedown', this.handleMouseDown);
    dom.removeEventListener('auxclick', this.handleAuxClick);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('pointermove', this.handleWindowPointerMove);
    window.removeEventListener('mouseup', this.handleWindowMouseUp);
    window.removeEventListener('keydown', this.handleWindowKeyDown);
    this.isOrbitDragging = false;
    this.orbitButton = null;
  }

  private static wrapDeg180(deg: number): number {
    let d = ((deg + 180) % 360 + 360) % 360 - 180;
    if (d === -180 && deg > 0) d = 180;
    return d;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.hasPointer = true;
    if (this.engineRef?.isSkillAiming()) {
      this.syncAimPoint();
    }
  };

  private handleWindowPointerMove = (e: PointerEvent): void => {
    if (!this.isOrbitDragging || !this.graphicsSettings.unlockYAxis) return;
    const dx = e.clientX - this.orbitLastX;
    const dy = e.clientY - this.orbitLastY;
    this.orbitLastX = e.clientX;
    this.orbitLastY = e.clientY;
    this.unlockedYawDeg = WorldRenderer.wrapDeg180(this.unlockedYawDeg + dx * 0.35);
    this.unlockedPitchOffsetDeg = THREE.MathUtils.clamp(
      this.unlockedPitchOffsetDeg + dy * 0.22,
      MIN_CAMERA_Y_ANGLE_DEG,
      MAX_CAMERA_Y_ANGLE_DEG
    );
    this.engineRef?.setCameraYawOffset(this.getActiveCamYaw());
  };

  private handleWindowMouseUp = (e: MouseEvent): void => {
    if (e.button === 0 || e.button === 2) {
      this.engineRef?.releaseExternalMouseButton(e.button);
    }
    if (this.isOrbitDragging && (this.orbitButton === null || e.button === this.orbitButton)) {
      this.isOrbitDragging = false;
      this.orbitButton = null;
      this.onCameraYAnglesChange?.(
        Math.round(this.unlockedPitchOffsetDeg),
        Math.round(this.unlockedYawDeg)
      );
    }
  };

  private handleWindowKeyDown = (e: KeyboardEvent): void => {
    if (!this.graphicsSettings.unlockYAxis) return;
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
      return;
    }
    if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      e.preventDefault();
      const step = e.code === 'BracketLeft' ? -15 : 15;
      this.unlockedYawDeg = WorldRenderer.wrapDeg180(this.unlockedYawDeg + step);
      this.engineRef?.setCameraYawOffset(this.getActiveCamYaw());
      this.onCameraYAnglesChange?.(
        Math.round(this.unlockedPitchOffsetDeg),
        Math.round(this.unlockedYawDeg)
      );
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.hasPointer = true;
    }
    this.syncAimPoint();
    if (this.graphicsSettings.unlockYAxis && (e.button === 1 || (e.button === 0 && e.altKey))) {
      e.preventDefault();
      this.isOrbitDragging = true;
      this.orbitButton = e.button;
      this.orbitLastX = e.clientX;
      this.orbitLastY = e.clientY;
      return;
    }
    if (e.button === 0 || e.button === 2) {
      this.engineRef?.triggerExternalMouseButton(e.button);
    }
  };

  private handleAuxClick = (e: MouseEvent): void => {
    if (e.button === 1) {
      e.preventDefault();
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.graphicsSettings.unlockYAxis && e.altKey) {
      this.unlockedYawDeg = WorldRenderer.wrapDeg180(
        this.unlockedYawDeg - Math.sign(e.deltaY) * 12
      );
      this.engineRef?.setCameraYawOffset(this.getActiveCamYaw());
      this.onCameraYAnglesChange?.(
        Math.round(this.unlockedPitchOffsetDeg),
        Math.round(this.unlockedYawDeg)
      );
      return;
    }
    if (this.graphicsSettings.unlockYAxis && e.shiftKey) {
      this.unlockedPitchOffsetDeg = THREE.MathUtils.clamp(
        this.unlockedPitchOffsetDeg - Math.sign(e.deltaY) * 3,
        MIN_CAMERA_Y_ANGLE_DEG,
        MAX_CAMERA_Y_ANGLE_DEG
      );
      this.onCameraYAnglesChange?.(
        Math.round(this.unlockedPitchOffsetDeg),
        Math.round(this.unlockedYawDeg)
      );
      return;
    }
    this.zoomScale = THREE.MathUtils.clamp(this.zoomScale + e.deltaY * 0.0009, 0.65, 1.65);
  };

  private getActiveCamYaw(): number {
    const baseYaw = CAMERA_PRESETS[this.cameraPreset].yawOffset;
    return this.graphicsSettings.unlockYAxis
      ? baseYaw + THREE.MathUtils.degToRad(this.unlockedYawDeg)
      : baseYaw;
  }

  public setOnCameraYAnglesChange(cb: ((pitchDeg: number, yawDeg: number) => void) | null): void {
    this.onCameraYAnglesChange = cb;
  }

  public attachEngine(engine: GameEngine | null): void {
    this.engineRef = engine;
    if (engine) {
      engine.setCameraYawOffset(this.getActiveCamYaw());
    }
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.cameraPreset = preset;
    const yawChanged = Math.round(this.unlockedYawDeg) !== 0;
    this.unlockedYawDeg = 0;
    const cfg = CAMERA_PRESETS[preset];
    this.camera.fov = cfg.fov;
    this.camera.updateProjectionMatrix();
    this.engineRef?.setCameraYawOffset(this.getActiveCamYaw());
    if (yawChanged) {
      this.onCameraYAnglesChange?.(Math.round(this.unlockedPitchOffsetDeg), 0);
    }
  }

  public getCameraPreset(): CameraPresetId {
    return this.cameraPreset;
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public isSoftwareRenderer(): boolean {
    return this.isSoftwareGl;
  }

  public requestImmediateSync(): void {
    this.prioritizeNextSoftwareFrame = true;
  }

  /**
   * When running on software WebGL (SwiftShader/llvmpipe), wait for GPU command fence completion
   * before pausing briefly so queued frames never starve compositor or screenshot capture.
   */
  public afterDraw(cb: () => void): () => void {
    if (!this.isSoftwareGl || this.disposed) {
      const raf = requestAnimationFrame(cb);
      return () => cancelAnimationFrame(raf);
    }

    let timerId = 0;
    let rafId = 0;
    let cancelled = false;
    const cancel = () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      if (rafId) cancelAnimationFrame(rafId);
    };

    const scheduleNext = () => {
      if (cancelled || this.disposed) return;
      const snap = this.engineRef?.getSnapshot();
      const aimKey = snap?.skillAim.active
        ? `${snap.skillAim.slot}|${snap.skillAim.isCanceled ? 1 : 0}|${Math.round(snap.skillAim.aimAngle * 10)}|${Math.round(snap.skillAim.targetX)}|${Math.round(snap.skillAim.targetY)}`
        : '';
      let playerZoneCount = 0;
      if (snap) {
        for (let i = 0; i < snap.zones.length; i++) {
          if (shouldRenderZoneRangeRing(snap.zones[i].owner)) playerZoneCount++;
        }
      }
      const ringKey =
        snap && (snap.castRings.length > 0 || playerZoneCount > 0)
          ? `${snap.castRings.length}:${snap.castRings[0] ? Math.round(snap.castRings[0].opacity * 10) : 0}:${playerZoneCount}`
          : '';
      const basicRingKey =
        snap && snap.player.basicAttackRingAlpha > 0.01
          ? `${Math.round(snap.player.basicAttackRange)}:${Math.round(snap.player.basicAttackRingAlpha * 10)}`
          : '0';
      const currentStateKey = snap
        ? `${snap.phase}|${snap.player.heroId}|${basicRingKey}|${this.attackZoneDebugEnabled ? 1 : 0}|${snap.bot?.heroId ?? ''}|${aimKey}|${ringKey}`
        : this.lastRenderedStateKey;
      const urgent = this.prioritizeNextSoftwareFrame || currentStateKey !== this.lastRenderedStateKey;
      this.prioritizeNextSoftwareFrame = false;
      if (urgent) {
        rafId = requestAnimationFrame(cb);
      } else {
        timerId = window.setTimeout(() => {
          if (!cancelled && !this.disposed) {
            rafId = requestAnimationFrame(cb);
          }
        }, 80);
      }
    };

    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (cancelled || this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          scheduleNext();
        }
      };
      timerId = window.setTimeout(poll, 5);
      return cancel;
    }

    scheduleNext();
    return cancel;
  }

  public buildExternalCollisionConfig(): External3DCollisionConfig {
    return {
      enabled: true,
      obstacles: [],
      circles: [],
      bounds: { ...GRID_ARENA_BOUNDS_2D },
      isWaterAt2D: () => false,
    };
  }

  public isPointInWater(_x3d: number, _z3d: number): boolean {
    return false;
  }

  public setGraphicsSettings(next: GraphicsSettings): void {
    const prev = this.graphicsSettings;
    const clampedDist = THREE.MathUtils.clamp(
      Math.round(next.renderDistanceMeters),
      MIN_RENDER_DISTANCE_M,
      MAX_RENDER_DISTANCE_M
    );
    const clampedRes = THREE.MathUtils.clamp(next.resolutionScale, 0.5, 1.0);
    const clampedYDeg = THREE.MathUtils.clamp(
      Math.round(next.cameraYOffsetDeg ?? 0),
      MIN_CAMERA_Y_ANGLE_DEG,
      MAX_CAMERA_Y_ANGLE_DEG
    );
    const clampedYawDeg = THREE.MathUtils.clamp(
      Math.round(next.cameraYYawDeg ?? 0),
      MIN_CAMERA_Y_YAW_DEG,
      MAX_CAMERA_Y_YAW_DEG
    );
    const unlockYAxis = Boolean(next.unlockYAxis);

    this.graphicsSettings = {
      preset: next.preset,
      renderDistanceMeters: clampedDist,
      shadows: next.shadows,
      resolutionScale: clampedRes,
      brazierLights: next.brazierLights,
      unlockYAxis,
      cameraYOffsetDeg: clampedYDeg,
      cameraYYawDeg: clampedYawDeg,
    };

    this.unlockedPitchOffsetDeg = unlockYAxis ? clampedYDeg : 0;
    this.unlockedYawDeg = unlockYAxis ? clampedYawDeg : 0;
    if (!unlockYAxis) {
      this.isOrbitDragging = false;
      this.orbitButton = null;
    }
    this.engineRef?.setCameraYawOffset(this.getActiveCamYaw());

    const renderGraphicsChanged =
      prev.preset !== next.preset ||
      prev.renderDistanceMeters !== clampedDist ||
      prev.shadows !== next.shadows ||
      Math.abs(prev.resolutionScale - clampedRes) > 0.001 ||
      prev.brazierLights !== next.brazierLights;

    if (!renderGraphicsChanged) {
      return;
    }

    const shadowsOn = next.shadows !== 'off' && !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.autoUpdate = shadowsOn && next.shadows === 'high';
    this.sunLight.castShadow = shadowsOn;
    this.sunLight.shadow.autoUpdate = shadowsOn;
    if (shadowsOn) {
      const targetSize = next.shadows === 'high' ? 1536 : 1024;
      if (this.sunLight.shadow.mapSize.x !== targetSize) {
        this.sunLight.shadow.mapSize.set(targetSize, targetSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.renderer.shadowMap.needsUpdate = shadowsOn;

    const maxDpr = this.isSoftwareGl ? 1 : next.preset === 'high' ? 1.5 : 1.25;
    const baseDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.renderer.setPixelRatio(Math.max(0.5, baseDpr * clampedRes));
    this.handleResize();

    if (this.gridArena) {
      this.gridArena.accentGroup.visible = next.brazierLights;
    }
    this.scene.environmentIntensity = next.brazierLights ? 0.24 : 0.14;
  }

  public getGraphicsSettings(): GraphicsSettings {
    return { ...this.graphicsSettings };
  }

  public setChunkDebugEnabled(enabled: boolean): void {
    this.chunkDebugEnabled = enabled;
  }

  public toggleChunkDebug(): boolean {
    this.setChunkDebugEnabled(!this.chunkDebugEnabled);
    return this.chunkDebugEnabled;
  }

  public isChunkDebugEnabled(): boolean {
    return this.chunkDebugEnabled;
  }

  public setAttackZoneDebugEnabled(enabled: boolean): void {
    this.attackZoneDebugEnabled = enabled;
    this.prioritizeNextSoftwareFrame = true;
  }

  public toggleAttackZoneDebug(): boolean {
    this.setAttackZoneDebugEnabled(!this.attackZoneDebugEnabled);
    return this.attackZoneDebugEnabled;
  }

  public isAttackZoneDebugEnabled(): boolean {
    return this.attackZoneDebugEnabled;
  }

  public setChunkCullingEnabled(_enabled: boolean, _bypassFrustum = false): void {
    // Open 3D Grid Arena uses lightweight single-pass grid rendering without forest chunks
  }

  public setDebugStressVfxCount(count: number): void {
    this.debugStressVfxCount = Math.max(0, Math.min(40, Math.floor(count)));
  }

  public getChunkDebugStats(): ChunkDebugStats {
    return {
      debugEnabled: this.chunkDebugEnabled,
      chunkCullingEnabled: false,
      visibleChunks: 1,
      totalChunks: 1,
      lod0Chunks: 1,
      lod1Chunks: 0,
      lod2Chunks: 0,
      arenaChunks: 1,
      currentChunkKey: 0,
      currentCx: 0,
      currentCz: 0,
      drawCalls: this.lastDrawCalls,
      triangles: this.lastTriangles,
      fps: Math.round(this.currentFps),
      renderMs: Number(this.lastRenderMs.toFixed(1)),
      frameCount: this.frameCounter,
      activeVfxCount: this.activeVfxCount,
    };
  }

  public handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  public async loadWorld(
    onProgress?: (progress: WorldLoadProgress) => void,
    options?: WorldLoadOptions
  ): Promise<void> {
    onProgress?.({ percent: 8, stageLabel: 'Đang dựng đấu trường lưới 3D...' });
    if (!this.gridArena) {
      this.gridArena = createGridArena();
      this.gridArena.accentGroup.visible = this.graphicsSettings.brazierLights;
      this.gridGroup.add(this.gridArena.root);
    }
    if (this.disposed) return;

    if (this.engineRef) {
      this.engineRef.setExternal3DCollision(this.buildExternalCollisionConfig());
    }

    const matchHeroes: HeroId[] = [];
    if (options?.heroId) {
      matchHeroes.push(options.heroId);
      if (options.mode === 'pvp' && options.botHeroId && options.botHeroId !== options.heroId) {
        matchHeroes.push(options.botHeroId);
      }
    }

    if (matchHeroes.length > 0) {
      for (const h of matchHeroes) {
        this.preloadedHeroIds.add(h);
      }
      onProgress?.({ percent: 14, stageLabel: 'Đang nạp sprite & kỹ năng trận hiện tại...' });
      await this.spriteBank.preloadMatchAssets(matchHeroes, options?.zoroSkin, (loaded, total) => {
        if (this.disposed || total === 0) return;
        const pct = 14 + Math.round((loaded / total) * 74);
        onProgress?.({
          percent: Math.min(88, pct),
          stageLabel: `Đang nạp tài nguyên trận đấu (${loaded}/${total})...`,
        });
      });
    } else {
      onProgress?.({ percent: 14, stageLabel: 'Đang nạp sprite & kỹ năng nhân vật...' });
      await this.spriteBank.preloadAll((loaded, total) => {
        if (this.disposed || total === 0) return;
        const pct = 14 + Math.round((loaded / total) * 74);
        onProgress?.({
          percent: Math.min(88, pct),
          stageLabel: `Đang nạp sprite tướng (${loaded}/${total})...`,
        });
      });
    }
    if (this.disposed) return;

    onProgress?.({ percent: 92, stageLabel: 'Đang khởi tạo bộ nhớ GPU cho hiệu ứng...' });
    this.warmupVfxPoolsAndTextures();

    onProgress?.({ percent: 100, stageLabel: 'Sẵn sàng chiến đấu!' });
  }

  private warmupVfxPoolsAndTextures(): void {
    for (let i = 0; i < 16; i++) {
      const rig = this.getOrCreateSkillRig(i);
      rig.mesh.visible = false;
      rig.crossMeshA.visible = false;
      rig.crossMeshB.visible = false;
    }
    for (let i = 0; i < 12; i++) {
      const rig = this.getOrCreateBulletSheetRig(i);
      rig.mesh.visible = false;
      rig.crossMeshA.visible = false;
      rig.crossMeshB.visible = false;
    }
    for (let i = 0; i < 4; i++) {
      const zRig = this.getOrCreateZoneRig(i);
      zRig.mesh.visible = false;
      zRig.innerMesh.visible = false;
      zRig.pulseMesh.visible = false;
      const sRig = this.getOrCreateSlashRig(i);
      sRig.mesh.visible = false;
    }
    for (let i = 0; i < 2; i++) {
      const pRig = this.getOrCreateGlowProjRig(i);
      pRig.sprite.visible = false;
      const bRig = this.getOrCreateDoraemonBarrierRig(i);
      bRig.root.visible = false;
    }

    const textures = this.spriteBank.getAllLoadedTextures();
    for (let i = 0; i < textures.length; i++) {
      try {
        this.renderer.initTexture(textures[i]);
      } catch {
        // Ignore software WebGL fallback limits
      }
    }

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Ignore shader precompile warnings
      }
    }
  }

  private isInScene(x3d: number, y3d: number, z3d: number, radius = 2.0): boolean {
    const dx = x3d - this.camFocusPos.x;
    const dz = z3d - this.camFocusPos.z;
    const maxR = Math.max(this.graphicsSettings.renderDistanceMeters + 24, 96) + Math.min(radius, 8);
    if (dx * dx + dz * dz > maxR * maxR) {
      return false;
    }
    this.cullSphere.center.set(x3d, y3d, z3d);
    this.cullSphere.radius = radius;
    return this.frustum.intersectsSphere(this.cullSphere);
  }

  public groundHeightAt(_x: number, _z: number): number {
    return 0;
  }

  private resolveWalkableGroundY(_x3d: number, _z3d: number): number {
    return 0;
  }

  private resolveActorAnimClip(actor: ActorSnapshot): {
    anim: SpriteAnimKey;
    frameIndex: number;
    anchorY: number;
    heightMeters: number;
  } {
    const anim: SpriteAnimKey =
      actor.animState === 'attack'
        ? 'attack'
        : actor.animState === 'running'
          ? 'running'
          : 'idle';

    const info = this.spriteBank.getHeroSpriteClipInfo(actor.heroId, anim);
    let frameIndex = 0;

    if (actor.heroId === 'doraemon') {
      if (actor.doraemonFlightActive) {
        frameIndex = Math.floor(this.simTime * 18) % 7;
      } else if (anim === 'attack') {
        frameIndex = Math.min(6, Math.floor(actor.attackProgress * 7));
      } else if (anim === 'running') {
        frameIndex = Math.floor((actor.walkDist / 16) % 7);
      } else {
        frameIndex = 7;
      }
    } else if (anim === 'attack') {
      frameIndex = Math.min(info.frameCount - 1, Math.floor(actor.attackProgress * info.frameCount));
    } else if (anim === 'running') {
      // Frame synced to distance traveled so feet never slide
      const walkDistPerFrame = isMeleeDuelistHero(actor.heroId)
        ? MELEE_SPRITE_WALK_DIST_PER_FRAME
        : 16;
      frameIndex = Math.floor((actor.walkDist / walkDistPerFrame) % info.frameCount);
    } else {
      const idleFps = isMeleeDuelistHero(actor.heroId) ? MELEE_SPRITE_IDLE_FPS : 8;
      frameIndex = Math.floor(this.simTime * idleFps) % info.frameCount;
    }

    return {
      anim,
      frameIndex,
      anchorY: info.anchorY,
      heightMeters: info.heightMeters,
    };
  }

  private updateActorRig(
    rig: ActorVisualRig,
    actor: ActorSnapshot | null,
    camYaw: number,
    showTeamRing: boolean,
    isSkillTargeted = false
  ): void {
    if (!actor || actor.hp <= 0 || actor.kakashiVanishActive) {
      rig.sprite.visible = false;
      rig.shadow.visible = false;
      rig.ring.visible = false;
      if (rig.hpBg) rig.hpBg.visible = false;
      if (rig.hpFill) rig.hpFill.visible = false;
      return;
    }

    world2DTo3D(actor.x, actor.y, this.tmp3D);
    const groundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);

    const clip = this.resolveActorAnimClip(actor);
    const dir = angleToDir8(actor.facingAngle - camYaw);
    const isLuffyGear5Visual =
      actor.heroId === 'luffy' && actor.luffyGear5Active && actor.luffyGear5WhiteBlend > 0.05;
    const tex = isLuffyGear5Visual
      ? this.spriteBank.getLuffyGear5Texture(
          clip.anim,
          clip.frameIndex,
          actor.luffyGear5Phase !== 'recover'
        )
      : this.spriteBank.getHeroTexture(
          actor.heroId,
          actor.zoroSkin,
          clip.anim,
          dir,
          clip.frameIndex
        );

    rig.material.map = tex;
    if (actor.whiteFlash) {
      rig.material.toneMapped = false;
      rig.material.color.setRGB(2.8, 2.8, 2.8);
    } else {
      rig.material.toneMapped = true;
      if (actor.flashTimer > 0) {
        rig.material.color.setHex(0xff4d6d);
      } else if (actor.kakashiStasisActive) {
        rig.material.color.setHex(0x818cf8);
      } else if (actor.stunTimer > 0) {
        rig.material.color.setHex(0x93c5fd);
      } else if (actor.rootTimer > 0) {
        rig.material.color.setHex(0x67e8f9);
      } else if (actor.kakashiStealthActive) {
        rig.material.color.setHex(0x7dd3fc);
      } else if (actor.sasukeStealthActive) {
        rig.material.color.setHex(0xc4b5fd);
      } else if (isLuffyGear5Visual) {
        rig.material.color.setHex(0xffffff);
      } else if (isSkillTargeted) {
        rig.material.color.setHex(0xe0f2fe);
      } else {
        rig.material.color.setHex(0xffffff);
      }
    }
    const flightLift =
      actor.heroId === 'doraemon' && actor.doraemonFlightActive
        ? 0.52 + 0.09 * Math.sin(this.simTime * 11)
        : 0;
    const gear5Lift = isLuffyGear5Visual ? actor.luffyGear5LiftMeters : 0;
    const totalLift = flightLift + (actor.spriteLiftMeters || 0) + gear5Lift;
    const tiltRad = isLuffyGear5Visual ? actor.luffyGear5CartoonTiltRad : (actor.spriteTiltRad || 0);
    const isSpinning = Math.abs(tiltRad) > 0.4;
    const pivotY = isSpinning ? 0.5 : clip.anchorY;
    const spinCenterLift = isSpinning
      ? (0.5 - clip.anchorY) * clip.heightMeters * actor.squashY
      : 0;
    rig.material.rotation = tiltRad;
    rig.material.opacity =
      actor.kakashiStealthActive
        ? actor.isBot
          ? 0.18
          : 0.42
        : actor.heroId === 'doraemon' && actor.doraemonPortalActive
          ? 0.68
          : actor.sasukeStealthActive
            ? 0.44
            : 1;

    rig.sprite.visible = true;
    rig.sprite.center.set(0.5, pivotY);
    rig.sprite.position.set(this.tmp3D.x, groundY + totalLift + spinCenterLift, this.tmp3D.z);
    rig.sprite.scale.set(
      clip.heightMeters * actor.squashX,
      clip.heightMeters * actor.squashY,
      1
    );

    rig.shadow.visible = true;
    rig.shadow.position.set(this.tmp3D.x, groundY + 0.02, this.tmp3D.z);
    const shadowShrink = gear5Lift > 0.05 ? 1 / (1 + gear5Lift * 0.14) : 1;
    rig.shadow.scale.set(2.55 * shadowShrink, 1, 1.85 * shadowShrink);

    const hasPortalPostIframe =
      actor.heroId === 'doraemon' && actor.iframeTimer > 0 && !actor.doraemonPortalActive && !actor.doraemonFlightActive;

    if (
      isSkillTargeted ||
      showTeamRing ||
      actor.parryActive ||
      actor.shield > 0 ||
      actor.auraActive ||
      actor.doraemonFlightActive ||
      actor.doraemonPortalActive ||
      actor.luffyChanneling ||
      actor.luffyGear5Active ||
      actor.sasukeSusanooActive ||
      actor.sasukeCounterStanceActive ||
      actor.sasukeStealthActive ||
      actor.kakashiStealthActive ||
      actor.kakashiStasisActive ||
      actor.sasukeWards > 0 ||
      actor.rootTimer > 0 ||
      hasPortalPostIframe
    ) {
      rig.ring.visible = true;
      const ringY = groundY + 0.04;
      rig.ring.position.set(this.tmp3D.x, ringY, this.tmp3D.z);
      if (isSkillTargeted) {
        rig.ringMaterial.color.setHex(0xfef08a);
        rig.ringMaterial.opacity = 0.88 + 0.12 * Math.sin(this.simTime * 14);
        rig.ring.scale.setScalar(2.05 + 0.1 * Math.sin(this.simTime * 10));
      } else if (actor.parryActive) {
        rig.ringMaterial.color.setHex(0xfbbf24);
        rig.ringMaterial.opacity = 0.85;
        rig.ring.scale.setScalar(1.75);
      } else if (actor.rootTimer > 0) {
        rig.ringMaterial.color.setHex(0x22d3ee);
        rig.ringMaterial.opacity = 0.78 + 0.16 * Math.sin(this.simTime * 12);
        rig.ring.scale.setScalar(1.82);
      } else if (actor.heroId === 'luffy' && actor.luffyGear5Active) {
        rig.ringMaterial.color.setHex(0xf8fafc);
        rig.ringMaterial.opacity = 0.72 + 0.2 * Math.sin(this.simTime * 14);
        rig.ring.scale.setScalar(1.98);
      } else if (actor.heroId === 'luffy' && (actor.luffyChanneling || actor.shield > 0)) {
        rig.ringMaterial.color.setHex(actor.luffyChanneling ? 0xef4444 : 0xcfaeff);
        rig.ringMaterial.opacity = 0.78 + 0.16 * Math.sin(this.simTime * 12);
        rig.ring.scale.setScalar(1.85);
      } else if (actor.heroId === 'sasuke' && actor.sasukeSusanooActive) {
        rig.ringMaterial.color.setHex(0xa855f7);
        rig.ringMaterial.opacity = 0.34 + 0.08 * Math.sin(this.simTime * 12);
        rig.ring.scale.setScalar(1.8);
      } else if (actor.heroId === 'sasuke' && actor.sasukeCounterStanceActive) {
        if (!showTeamRing) {
          rig.ring.visible = false;
        } else {
          rig.ringMaterial.color.setHex(0x818cf8);
          rig.ringMaterial.opacity = 0.28;
          rig.ring.scale.setScalar(1.55);
        }
      } else if (actor.heroId === 'sasuke' && (actor.sasukeStealthActive || actor.sasukeWards > 0)) {
        rig.ringMaterial.color.setHex(0xc084fc);
        rig.ringMaterial.opacity = 0.68 + 0.15 * Math.sin(this.simTime * 10);
        rig.ring.scale.setScalar(1.8);
      } else if (actor.shield > 0) {
        rig.ringMaterial.color.setHex(0xe2e8f0);
        rig.ringMaterial.opacity = 0.72;
        rig.ring.scale.setScalar(1.75);
      } else if (actor.heroId === 'doraemon' && (actor.doraemonPortalActive || hasPortalPostIframe)) {
        rig.ringMaterial.color.setHex(0xe879f9);
        rig.ringMaterial.opacity = 0.78 + 0.16 * Math.sin(this.simTime * 12);
        rig.ring.scale.setScalar(1.9);
      } else if (actor.heroId === 'doraemon' && actor.doraemonFlightActive) {
        rig.ringMaterial.color.setHex(0x38bdf8);
        rig.ringMaterial.opacity = 0.76 + 0.16 * Math.sin(this.simTime * 14);
        rig.ring.scale.setScalar(1.84);
      } else if (actor.heroId === 'naruto' && actor.auraActive) {
        rig.ringMaterial.color.setHex(0xf97316);
        rig.ringMaterial.opacity = 0.72 + 0.18 * Math.sin(this.simTime * 10);
        rig.ring.scale.setScalar(1.85);
      } else if (actor.kakashiStasisActive) {
        rig.ringMaterial.color.setHex(0x818cf8);
        rig.ringMaterial.opacity = 0.78 + 0.16 * Math.sin(this.simTime * 10);
        rig.ring.scale.setScalar(1.82);
      } else if (actor.heroId === 'kakashi' && actor.kakashiStealthActive) {
        rig.ringMaterial.color.setHex(0x38bdf8);
        rig.ringMaterial.opacity = actor.isBot ? 0.16 : 0.62 + 0.14 * Math.sin(this.simTime * 10);
        rig.ring.scale.setScalar(1.76);
      } else if (actor.heroId === 'kakashi' && actor.auraActive) {
        rig.ringMaterial.color.setHex(0x38bdf8);
        rig.ringMaterial.opacity = 0.74 + 0.2 * Math.sin(this.simTime * 12);
        rig.ring.scale.setScalar(1.96 + 0.14 * Math.sin(this.simTime * 8));
      } else {
        rig.ringMaterial.color.setHex(actor.isBot ? 0xff4769 : 0x3bf0e4);
        rig.ringMaterial.opacity = 0.55;
        rig.ring.scale.setScalar(1.75);
      }
    } else {
      rig.ring.visible = false;
    }

    if (rig.hpBg && rig.hpFill && rig.hpFillMat) {
      const ratio = THREE.MathUtils.clamp(actor.hp / Math.max(1, actor.maxHp), 0, 1);
      rig.hpBg.visible = true;
      rig.hpFill.visible = true;
      const hpY = groundY + flightLift + clip.heightMeters * 0.88;
      rig.hpBg.position.set(this.tmp3D.x, hpY, this.tmp3D.z);
      rig.hpBg.quaternion.copy(this.camera.quaternion);
      const fillW = 2.25 * ratio;
      rig.hpFill.position.set(
        this.tmp3D.x - (2.25 - fillW) * 0.5,
        hpY,
        this.tmp3D.z
      );
      rig.hpFill.quaternion.copy(this.camera.quaternion);
      rig.hpFill.scale.set(Math.max(0.01, fillW), 0.13, 1);
    }
  }

  private getOrCreateEnemyRig(index: number): EnemyVisualRig {
    let rig = this.enemyPool[index];
    if (rig) return rig;

    const material = new THREE.SpriteMaterial({
      map: this.spriteBank.getFallbackTexture(),
      transparent: true,
      alphaTest: 0.08,
    });
    const sprite = new THREE.Sprite(material);
    sprite.center.set(0.5, 12 / 64);
    sprite.renderOrder = 4;
    this.entitiesGroup.add(sprite);

    const targetOutlineMat = new THREE.SpriteMaterial({
      map: this.spriteBank.getFallbackTexture(),
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      alphaTest: 0.08,
      toneMapped: false,
    });
    const targetOutline = new THREE.Sprite(targetOutlineMat);
    targetOutline.center.set(0.5, 12 / 64);
    targetOutline.renderOrder = 3;
    targetOutline.visible = false;
    this.entitiesGroup.add(targetOutline);

    const targetRingMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const targetRing = new THREE.Mesh(this.ringGeo, targetRingMat);
    targetRing.renderOrder = 5;
    targetRing.visible = false;
    this.entitiesGroup.add(targetRing);

    const shadow = new THREE.Mesh(
      this.shadowGeo,
      new THREE.MeshBasicMaterial({
        map: this.spriteBank.getContactShadowTexture(),
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      })
    );
    shadow.renderOrder = 2;
    this.entitiesGroup.add(shadow);

    const hpBg = new THREE.Mesh(
      this.hpGeo,
      new THREE.MeshBasicMaterial({ color: 0x090e16, transparent: true, opacity: 0.8, depthWrite: false })
    );
    hpBg.scale.set(1.85, 0.16, 1);
    hpBg.renderOrder = 6;
    this.entitiesGroup.add(hpBg);

    const hpFillMat = new THREE.MeshBasicMaterial({ color: 0xff4769, transparent: true, depthWrite: false });
    const hpFill = new THREE.Mesh(this.hpGeo, hpFillMat);
    hpFill.scale.set(1.75, 0.1, 1);
    hpFill.renderOrder = 7;
    this.entitiesGroup.add(hpFill);

    if (!this.dummyLabelTexture) {
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 256;
      labelCanvas.height = 64;
      const lctx = labelCanvas.getContext('2d')!;
      lctx.clearRect(0, 0, 256, 64);
      lctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      lctx.strokeStyle = '#f59e0b';
      lctx.lineWidth = 3;
      lctx.beginPath();
      lctx.roundRect(18, 10, 220, 44, 12);
      lctx.fill();
      lctx.stroke();
      lctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
      lctx.textAlign = 'center';
      lctx.textBaseline = 'middle';
      lctx.fillStyle = '#fde68a';
      lctx.fillText('HÌNH NHÂN', 128, 33);
      const labelTex = new THREE.CanvasTexture(labelCanvas);
      labelTex.colorSpace = THREE.SRGBColorSpace;
      this.dummyLabelTexture = labelTex;
    }
    const dummyLabel = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.dummyLabelTexture,
        transparent: true,
        depthWrite: false,
      })
    );
    dummyLabel.scale.set(2.35, 0.58, 1);
    dummyLabel.renderOrder = 8;
    dummyLabel.visible = false;
    this.entitiesGroup.add(dummyLabel);

    rig = {
      sprite,
      material,
      targetOutline,
      targetOutlineMat,
      targetRing,
      targetRingMat,
      shadow,
      hpBg,
      hpFill,
      hpFillMat,
      dummyLabel,
    };
    this.enemyPool[index] = rig;
    return rig;
  }

  private updateEnemies(
    enemies: readonly EnemySnapshot[],
    targetedIds: ReadonlySet<number>
  ): void {
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      const rig = this.getOrCreateEnemyRig(i);
      world2DTo3D(en.x, en.y, this.tmp3D);

      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 10)) {
        rig.sprite.visible = false;
        rig.targetOutline.visible = false;
        rig.targetRing.visible = false;
        rig.shadow.visible = false;
        rig.hpBg.visible = false;
        rig.hpFill.visible = false;
        rig.dummyLabel.visible = false;
        continue;
      }

      const groundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);

      const anim: SpriteAnimKey =
        en.animState === 'attack'
          ? 'attack'
          : en.animState === 'running'
            ? 'running'
            : 'idle';
      const frameIndex =
        anim === 'attack'
          ? Math.floor(en.attackProgress * 2)
          : anim === 'running'
            ? Math.floor((en.walkDist / 18) % 2)
            : Math.floor(this.simTime * 4) % 2;

      const isTargeted = en.animState !== 'ko' && en.hp > 0 && targetedIds.has(en.id);
      const tex = this.spriteBank.getEnemyTexture(en.kind, anim, frameIndex);
      rig.material.map = tex;
      if (en.whiteFlash) {
        rig.material.toneMapped = false;
        rig.material.color.setRGB(2.8, 2.8, 2.8);
      } else {
        rig.material.toneMapped = true;
        if (en.flashTimer > 0) {
          rig.material.color.setHex(0xff4d6d);
        } else if (en.stasisActive) {
          rig.material.color.setHex(0x818cf8);
        } else if (en.stunTimer > 0) {
          rig.material.color.setHex(0x93c5fd);
        } else if (en.rootTimer > 0) {
          rig.material.color.setHex(0x67e8f9);
        } else if (isTargeted) {
          rig.material.color.setHex(0xfffbeb);
        } else {
          rig.material.color.setHex(0xffffff);
        }
      }

      const koFade = en.animState === 'ko' ? THREE.MathUtils.clamp(en.koTimer / 0.35, 0, 1) : 1;
      rig.material.opacity = koFade;

      const isDummy = en.kind === 'dummy';
      const size = en.kind === 'slime' ? 2.65 : isDummy ? 3.65 : 3.45;
      rig.sprite.visible = koFade > 0.01;
      rig.sprite.position.set(this.tmp3D.x, groundY, this.tmp3D.z);
      rig.sprite.scale.set(size * en.squashX, size * en.squashY * (0.4 + 0.6 * koFade), 1);

      if (isTargeted) {
        rig.targetOutline.visible = true;
        rig.targetOutlineMat.map = tex;
        rig.targetOutlineMat.color.setHex(0x7dd3fc);
        rig.targetOutlineMat.opacity = 0.45;
        rig.targetOutline.position.set(this.tmp3D.x, groundY, this.tmp3D.z);
        rig.targetOutline.scale.set(
          size * en.squashX * 1.12,
          size * en.squashY * 1.1,
          1
        );

        rig.targetRing.visible = true;
        rig.targetRing.position.set(this.tmp3D.x, groundY + 0.06, this.tmp3D.z);
        const ringScale = Math.max(1.2, (en.radius * 1.75) / WORLD_SCALE_K);
        rig.targetRing.scale.setScalar(ringScale);
        rig.targetRingMat.color.setHex(0xfef08a);
        rig.targetRingMat.opacity = 0.42;
      } else {
        rig.targetOutline.visible = false;
        rig.targetRing.visible = false;
      }

      rig.shadow.visible = en.animState !== 'ko';
      rig.shadow.position.set(this.tmp3D.x, groundY + 0.03, this.tmp3D.z);
      const shadowScale = Math.max(1.45, (en.radius * 2.4) / WORLD_SCALE_K);
      rig.shadow.scale.set(shadowScale, 1, shadowScale * 0.75);

      const showHp = en.animState !== 'ko' && (en.hp < en.maxHp || isDummy);
      rig.hpBg.visible = showHp;
      rig.hpFill.visible = showHp;
      if (showHp) {
        const ratio = THREE.MathUtils.clamp(en.hp / Math.max(1, en.maxHp), 0, 1);
        const hpY = groundY + size * 0.9;
        rig.hpBg.position.set(this.tmp3D.x, hpY, this.tmp3D.z);
        rig.hpBg.quaternion.copy(this.camera.quaternion);
        rig.hpFillMat.color.setHex(
          en.kind === 'slime' ? 0x7cf25b : isDummy ? 0xf59e0b : 0xff4769
        );
        const fillW = 1.75 * ratio;
        rig.hpFill.position.set(this.tmp3D.x - (1.75 - fillW) * 0.5, hpY, this.tmp3D.z);
        rig.hpFill.quaternion.copy(this.camera.quaternion);
        rig.hpFill.scale.set(Math.max(0.01, fillW), 0.1, 1);
      }

      rig.dummyLabel.visible = isDummy && en.animState !== 'ko';
      if (rig.dummyLabel.visible) {
        rig.dummyLabel.position.set(this.tmp3D.x, groundY + size * 0.9 + 0.42, this.tmp3D.z);
      }
    }

    for (let i = enemies.length; i < this.enemyPool.length; i++) {
      const rig = this.enemyPool[i];
      rig.sprite.visible = false;
      rig.targetOutline.visible = false;
      rig.targetRing.visible = false;
      rig.shadow.visible = false;
      rig.hpBg.visible = false;
      rig.hpFill.visible = false;
      rig.dummyLabel.visible = false;
    }
  }

  private updateChests(snap: GameWorldSnapshot): void {
    const chests = snap.chests;
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      let rig = this.chestPool[i];
      if (!rig) {
        const material = new THREE.SpriteMaterial({
          map: this.spriteBank.getChestTexture(ch.reward, ch.opened),
          transparent: true,
          alphaTest: 0.08,
        });
        const sprite = new THREE.Sprite(material);
        sprite.center.set(0.5, 12 / 64);
        sprite.renderOrder = 4;
        this.entitiesGroup.add(sprite);

        const shadow = new THREE.Mesh(
          this.shadowGeo,
          new THREE.MeshBasicMaterial({
            map: this.spriteBank.getContactShadowTexture(),
            transparent: true,
            opacity: 0.58,
            depthWrite: false,
          })
        );
        shadow.scale.set(2.5, 1, 1.8);
        shadow.renderOrder = 2;
        this.entitiesGroup.add(shadow);

        const ringMat = new THREE.MeshBasicMaterial({
          color: ch.reward === 'sword' ? 0x3bf0e4 : 0xffd166,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(this.ringGeo, ringMat);
        ring.scale.setScalar(1.68);
        ring.renderOrder = 2;
        this.entitiesGroup.add(ring);

        rig = { sprite, material, shadow, ring, ringMat };
        this.chestPool[i] = rig;
      }

      world2DTo3D(ch.x, ch.y, this.tmp3D);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 10)) {
        rig.sprite.visible = false;
        rig.shadow.visible = false;
        rig.ring.visible = false;
        continue;
      }

      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);
      rig.material.map = this.spriteBank.getChestTexture(ch.reward, ch.opened);
      rig.sprite.visible = true;
      rig.sprite.position.set(this.tmp3D.x, groundY, this.tmp3D.z);
      rig.sprite.scale.set(2.75, 2.75, 1);

      rig.shadow.visible = true;
      rig.shadow.position.set(this.tmp3D.x, groundY + 0.03, this.tmp3D.z);

      rig.ring.visible = !ch.opened;
      if (!ch.opened) {
        rig.ring.position.set(this.tmp3D.x, groundY + 0.04, this.tmp3D.z);
        rig.ringMat.color.setHex(ch.reward === 'sword' ? 0x3bf0e4 : 0xffd166);
        rig.ringMat.opacity = 0.4 + 0.3 * Math.sin(this.simTime * 4 + ch.x);
      }
    }

    for (let i = chests.length; i < this.chestPool.length; i++) {
      this.chestPool[i].sprite.visible = false;
      this.chestPool[i].shadow.visible = false;
      this.chestPool[i].ring.visible = false;
    }
  }

  private getOrCreateBulletSheetRig(index: number): BulletSheetVisualRig {
    let rig = this.bulletSheetPool[index];
    if (rig) return rig;

    const geometry = new THREE.PlaneGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 5;
    this.vfxGroup.add(mesh);

    const crossMeshA = new THREE.Mesh(geometry, material);
    crossMeshA.renderOrder = 5;
    crossMeshA.visible = false;
    this.vfxGroup.add(crossMeshA);

    const crossMeshB = new THREE.Mesh(geometry, material);
    crossMeshB.renderOrder = 5;
    crossMeshB.visible = false;
    this.vfxGroup.add(crossMeshB);

    rig = { mesh, crossMeshA, crossMeshB, geometry, material };
    this.bulletSheetPool[index] = rig;
    return rig;
  }

  private getOrCreateGlowProjRig(index: number): ProjectileVisualRig {
    let rig = this.projPool[index];
    if (rig) return rig;

    const material = new THREE.SpriteMaterial({
      map: this.spriteBank.getGlowDiscTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 5;
    this.vfxGroup.add(sprite);
    rig = { sprite, material };
    this.projPool[index] = rig;
    return rig;
  }

  private updateProjectiles(snap: GameWorldSnapshot): void {
    const projs = snap.projectiles;
    let sheetIdx = 0;
    let glowIdx = 0;

    for (let i = 0; i < projs.length; i++) {
      const pr = projs[i];
      world2DTo3D(pr.x, pr.y, this.tmp3D);

      let url = pr.bulletUrl;
      let cols = pr.bulletCols ?? 1;
      let rw = pr.bulletRenderWidth ?? pr.radius * 2.4;
      let rh = pr.bulletRenderHeight ?? pr.radius * 2.4;

      if (pr.zoroSkin && pr.tankId === '10000077') {
        const skin = ZORO_SKINS[pr.zoroSkin];
        if (pr.isZoroBasic) {
          url = skin.bullet1Url;
          cols = skin.bullet1Cols;
          rw = 22;
          rh = 36;
        } else if (pr.hasTrueDmgMissingPct) {
          url = skin.bullet2Url;
          cols = skin.bullet2Cols;
          rw = 222;
          rh = 196;
        } else {
          url = skin.bullet3Url;
          cols = skin.bullet3Cols;
          rw = 184;
          rh = 148;
        }
      }

      const cullRadius = Math.max(10, Math.max(rw, rh) * BULLET_PX_TO_3D * 0.8);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, cullRadius)) {
        continue;
      }

      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);

      if (url) {
        const tex = this.spriteBank.getVfxAtlasTexture(url);
        if (tex) {
          const img = tex.image as HTMLImageElement;
          const safeCols = Math.max(1, cols);
          const fps = pr.bulletFps ?? 24;
          const frameIdx = Math.floor(pr.elapsed * fps) % safeCols;
          const sw = pr.bulletFrameWidth ?? img.naturalWidth / safeCols;
          const sh = pr.bulletFrameHeight ?? img.naturalHeight;
          const sx = frameIdx * sw;
          const alpha = Math.atan2(pr.vy, pr.vx) + Math.PI / 2;

          const rig = this.getOrCreateBulletSheetRig(sheetIdx++);
          rig.material.map = tex;
          rig.material.color.setHex(0xffffff);
          rig.material.opacity = 1;
          const isChopperSphereWave = pr.tankId === '10000029' && rw >= 100;
          const isNarutoGlowBullet = pr.tankId === '10000044' && rw >= 40;
          rig.material.blending =
            (isChopperSphereWave || isNarutoGlowBullet || pr.isSpherical) &&
            pr.tankId !== '10000055' &&
            pr.tankId !== '10000046'
              ? THREE.AdditiveBlending
              : THREE.NormalBlending;
          setPlaneSubRectUV(rig.geometry, sx, 0, sw, sh, img.naturalWidth, img.naturalHeight);

          const wM = rw * BULLET_PX_TO_3D;
          const hM = rh * BULLET_PX_TO_3D;

          if (pr.isSpherical) {
            const centerY =
              groundY + (pr.tankId === '10000072' ? 1.9 : pr.tankId === '10000046' ? 1.78 : 1.2);
            const isRoundOrb = Math.abs(wM - hM) <= Math.max(wM, hM) * 0.25;
            const sx3 = isRoundOrb ? Math.max(wM, hM) : wM * 1.3;
            const sy3 = isRoundOrb ? Math.max(wM, hM) : hM * 1.08;

            // Plane 1: Horizontal XZ along heading
            rig.mesh.visible = true;
            rig.mesh.position.set(this.tmp3D.x, centerY, this.tmp3D.z);
            this.tmpQuatA.setFromEuler(this.tmpEuler.set(-Math.PI / 2, -alpha, 0, 'YXZ'));
            rig.mesh.quaternion.copy(this.tmpQuatA);
            rig.mesh.scale.set(sx3, sy3, 1);

            // Plane 2 & 3: Roll around forward axis (+60deg / -60deg) to lift animation height into a 3D sphere
            this.tmpQuatB.setFromAxisAngle(UP_VECTOR, Math.PI / 3);
            rig.crossMeshA.visible = true;
            rig.crossMeshA.position.set(this.tmp3D.x, centerY, this.tmp3D.z);
            rig.crossMeshA.quaternion.copy(this.tmpQuatA).multiply(this.tmpQuatB);
            rig.crossMeshA.scale.set(sx3, sy3, 1);

            this.tmpQuatB.setFromAxisAngle(UP_VECTOR, -Math.PI / 3);
            rig.crossMeshB.visible = true;
            rig.crossMeshB.position.set(this.tmp3D.x, centerY, this.tmp3D.z);
            rig.crossMeshB.quaternion.copy(this.tmpQuatA).multiply(this.tmpQuatB);
            rig.crossMeshB.scale.set(sx3, sy3, 1);
          } else {
            const bulletY =
              groundY + (pr.tankId === '10000072' ? 1.82 : pr.tankId === '10000046' ? 1.72 : 1.05);
            rig.mesh.visible = true;
            rig.mesh.position.set(this.tmp3D.x, bulletY, this.tmp3D.z);
            rig.mesh.rotation.order = 'YXZ';
            rig.mesh.rotation.set(-Math.PI / 2, -alpha, 0);
            rig.mesh.scale.set(wM, hM, 1);
            rig.crossMeshA.visible = false;
            rig.crossMeshB.visible = false;
          }
          continue;
        }
      }

      // Fallback glowing orb (e.g. enemy acolyte projectile)
      const rig = this.getOrCreateGlowProjRig(glowIdx++);
      rig.sprite.visible = true;
      rig.sprite.position.set(this.tmp3D.x, groundY + 1.05, this.tmp3D.z);
      if (pr.zoroSkin && pr.tankId === '10000077') {
        rig.material.color.set(ZORO_SKINS[pr.zoroSkin].accentColor);
      } else {
        rig.material.color.set(pr.color || '#3bf0e4');
      }
      rig.material.opacity = 0.95;
      const scale = Math.max(0.75, (pr.radius * 2.8) / WORLD_SCALE_K);
      rig.sprite.scale.set(scale, scale, 1);
    }

    for (let i = sheetIdx; i < this.bulletSheetPool.length; i++) {
      this.bulletSheetPool[i].mesh.visible = false;
      this.bulletSheetPool[i].crossMeshA.visible = false;
      this.bulletSheetPool[i].crossMeshB.visible = false;
    }
    for (let i = glowIdx; i < this.projPool.length; i++) {
      this.projPool[i].sprite.visible = false;
    }
  }

  private getOrCreateSlashRig(index: number): SlashVisualRig {
    let rig = this.slashPool[index];
    if (rig) return rig;

    const material = new THREE.MeshBasicMaterial({
      map: this.spriteBank.getSlashArcTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.slashGeo, material);
    mesh.renderOrder = 3;
    this.vfxGroup.add(mesh);
    rig = { mesh, material };
    this.slashPool[index] = rig;
    return rig;
  }

  private updateSlashes(snap: GameWorldSnapshot): void {
    const slashes = snap.slashes;
    for (let i = 0; i < slashes.length; i++) {
      const sl = slashes[i];
      const rig = this.getOrCreateSlashRig(i);

      world2DTo3D(sl.x, sl.y, this.tmp3D);
      const radius3D = sl.radius / WORLD_SCALE_K;
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, Math.max(10, radius3D))) {
        rig.mesh.visible = false;
        continue;
      }

      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);
      const t = THREE.MathUtils.clamp(sl.life / Math.max(0.001, sl.maxLife), 0, 1);
      const isFinisher = sl.comboStep === 3;
      const progress = 1 - t;
      const animatedRadius = radius3D * (0.9 + progress * 0.16);

      rig.mesh.visible = true;
      rig.mesh.position.set(this.tmp3D.x, groundY + 0.85, this.tmp3D.z);
      // In XZ plane, +X = angle 0, +Z = +PI/2 -> rotation.y = -sl.angle
      rig.mesh.rotation.set(0, -sl.angle, 0);
      rig.mesh.scale.setScalar(animatedRadius);

      if (sl.color) {
        rig.material.color.set(sl.color);
      } else {
        rig.material.color.setHex(isFinisher || sl.swordLevel > 1 ? 0xffd166 : 0x3bf0e4);
      }
      rig.material.opacity = Math.min(1, t * 1.35);
    }

    for (let i = slashes.length; i < this.slashPool.length; i++) {
      this.slashPool[i].mesh.visible = false;
    }
  }

  private updateAfterImages(snap: GameWorldSnapshot, camYaw: number): void {
    const list = snap.afterImages;
    const player = snap.player;

    for (let i = 0; i < list.length; i++) {
      const af = list[i];
      const afHeroId = af.heroId ?? player.heroId;
      const afSkin = af.zoroSkin ?? player.zoroSkin;
      const clipInfo = this.spriteBank.getHeroSpriteClipInfo(afHeroId, 'running');
      let rig = this.afterImagePool[i];
      if (!rig) {
        const material = new THREE.SpriteMaterial({
          map: this.spriteBank.getFallbackTexture(),
          color: 0x3bf0e4,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          alphaTest: 0.05,
        });
        const sprite = new THREE.Sprite(material);
        sprite.center.set(0.5, clipInfo.anchorY);
        sprite.renderOrder = 3;
        this.vfxGroup.add(sprite);
        rig = { sprite, material };
        this.afterImagePool[i] = rig;
      }

      world2DTo3D(af.x, af.y, this.tmp3D);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 10)) {
        rig.sprite.visible = false;
        continue;
      }

      const groundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);
      const dir = angleToDir8(af.facingAngle - camYaw);

      rig.material.map = this.spriteBank.getHeroTexture(
        afHeroId,
        afSkin,
        'running',
        dir,
        i % clipInfo.frameCount
      );
      rig.material.color.set(af.tint || '#3bf0e4');
      rig.material.opacity = THREE.MathUtils.clamp(af.alpha * 0.85, 0, 1);

      rig.sprite.visible = true;
      rig.sprite.center.set(0.5, clipInfo.anchorY);
      rig.sprite.position.set(this.tmp3D.x, groundY, this.tmp3D.z);
      rig.sprite.scale.set(clipInfo.heightMeters, clipInfo.heightMeters, 1);
    }

    for (let i = list.length; i < this.afterImagePool.length; i++) {
      this.afterImagePool[i].sprite.visible = false;
    }
  }

  private getOrCreateZoneRig(index: number): ZoneVisualRig {
    let rig = this.zonePool[index];
    if (rig) return rig;

    const material = new THREE.MeshBasicMaterial({
      map: this.skillRangeRings.getAtlasTexture(),
      color: DEFAULT_SILVER_RING_COLOR,
      transparent: true,
      opacity: 0.78,
      blending: THREE.NormalBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(
      this.skillRangeRings.getVariantGeometry(UNIFIED_ORNATE_RING_VARIANT),
      material
    );
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    this.vfxGroup.add(mesh);

    const innerMat = new THREE.MeshBasicMaterial({
      color: DEFAULT_SILVER_RING_COLOR,
      transparent: true,
      opacity: 0.08,
      blending: THREE.NormalBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
    const innerMesh = new THREE.Mesh(this.discGeo, innerMat);
    innerMesh.renderOrder = 3;
    innerMesh.frustumCulled = false;
    this.vfxGroup.add(innerMesh);

    const pulseMat = new THREE.MeshBasicMaterial({
      color: DEFAULT_SILVER_RING_COLOR,
      transparent: true,
      opacity: 0.35,
      blending: THREE.NormalBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
    const pulseMesh = new THREE.Mesh(this.crispRingGeo, pulseMat);
    pulseMesh.renderOrder = 3;
    pulseMesh.frustumCulled = false;
    this.vfxGroup.add(pulseMesh);

    rig = { mesh, material, innerMesh, innerMat, pulseMesh, pulseMat };
    this.zonePool[index] = rig;
    return rig;
  }

  private updateZones(snap: GameWorldSnapshot): void {
    const zones = snap.zones;
    let bestFlashIntensity = 0;
    let bestFlashX = 0;
    let bestFlashY = 0;
    let bestFlashZ = 0;
    let visiblePlayerZones = 0;

    const hideKamuiMeshes = (r: ZoneVisualRig) => {
      if (r.kamuiDome) r.kamuiDome.visible = false;
      if (r.kamuiRingA) r.kamuiRingA.visible = false;
      if (r.kamuiRingB) r.kamuiRingB.visible = false;
    };

    const playerHeroId = snap.player.heroId;
    const playerHeroColor = getHeroRingColor(playerHeroId);

    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const rig = this.getOrCreateZoneRig(i);

      // Player-only skill range rings: never display enemy/bot range rings on the ground
      if (!shouldRenderZoneRangeRing(z.owner)) {
        rig.mesh.visible = false;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
        hideKamuiMeshes(rig);
        continue;
      }

      world2DTo3D(z.x, z.y, this.tmp3D);
      const r3d = z.radius / WORLD_SCALE_K;
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, Math.max(10, r3d))) {
        rig.mesh.visible = false;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
        hideKamuiMeshes(rig);
        continue;
      }
      if (z.kind !== 'kakashiKamui') {
        hideKamuiMeshes(rig);
      }

      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);
      const visualZoneR3d = Math.max(0.45, r3d * VISUAL_SKILL_RING_SCALE);
      const ornateR3d = visualZoneR3d * ORNATE_RING_BAND_SCALE_COMPENSATION;
      const shimmer = 1.0;
      const fadeIn =
        z.delay > 0
          ? 1
          : THREE.MathUtils.clamp((z.maxLife - z.life) / 0.14, 0.15, 1);

      const zoneVariant = resolveZoneRingVariant(z.kind, playerHeroId);
      rig.mesh.geometry = this.skillRangeRings.getVariantGeometry(zoneVariant);
      rig.material.blending = THREE.NormalBlending;
      rig.material.color.setHex(playerHeroColor);
      rig.mesh.position.set(this.tmp3D.x, groundY + 0.068, this.tmp3D.z);
      rig.mesh.rotation.set(0, this.simTime * 0.1 + z.id * 0.7, 0);
      rig.innerMesh.position.set(this.tmp3D.x, groundY + 0.055, this.tmp3D.z);
      rig.pulseMesh.geometry = this.crispRingGeo;
      rig.pulseMesh.position.set(this.tmp3D.x, groundY + 0.062, this.tmp3D.z);

      if (z.kind === 'thorStrikeCue' && !z.detonated) {
        const prog = THREE.MathUtils.clamp(1 - z.delay / 0.6, 0, 1);
        rig.mesh.visible = true;
        rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
        rig.material.opacity = (0.44 + 0.1 * prog) * shimmer;

        rig.innerMesh.visible = true;
        rig.innerMesh.scale.setScalar(Math.max(0.05, visualZoneR3d * prog));
        rig.innerMat.color.setHex(playerHeroColor);
        rig.innerMat.opacity = 0.03 + prog * 0.04;

        rig.pulseMesh.visible = true;
        rig.pulseMesh.scale.setScalar(visualZoneR3d * (1.02 - prog * 0.48));
        rig.pulseMat.color.setHex(playerHeroColor);
        rig.pulseMat.opacity = 0.16 + prog * 0.14;
        visiblePlayerZones++;
      } else if (z.kind === 'thorStrikeCue' && z.detonated) {
        const detProg = THREE.MathUtils.clamp(1 - z.life / Math.max(0.001, z.maxLife), 0, 1);
        const fade = Math.pow(1 - detProg, 1.4);
        const expScale = ornateR3d * (1.0 + detProg * 0.08);
        rig.mesh.visible = fade > 0.01;
        rig.mesh.scale.set(expScale, 1, expScale);
        rig.material.opacity = 0.54 * fade;

        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;

        const flash = 8.5 * fade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 2.6;
          bestFlashZ = this.tmp3D.z;
        }
        if (rig.mesh.visible) visiblePlayerZones++;
      } else if (z.kind === 'chopperAura') {
        const fade = THREE.MathUtils.clamp(z.life / 0.45, 0, 1);
        rig.mesh.visible = fade > 0.01;
        rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
        rig.material.opacity = 0.5 * shimmer * fadeIn * fade;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
        if (rig.mesh.visible) visiblePlayerZones++;
      } else if (z.kind === 'narutoVortex') {
        const fade = THREE.MathUtils.clamp(z.life / 0.45, 0, 1);
        rig.mesh.visible = fade > 0.01;
        rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
        rig.material.opacity = 0.48 * shimmer * fadeIn * fade;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
        if (rig.mesh.visible) visiblePlayerZones++;
      } else if (z.kind === 'kakashiKamui') {
        if (!rig.kamuiDome) {
          rig.kamuiDomeMat = new THREE.MeshBasicMaterial({
            color: 0x6366f1,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
          });
          rig.kamuiDome = new THREE.Mesh(
            new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
            rig.kamuiDomeMat
          );
          rig.kamuiDome.renderOrder = 5;
          this.vfxGroup.add(rig.kamuiDome);

          rig.kamuiRingAMat = new THREE.MeshBasicMaterial({
            color: 0x818cf8,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          rig.kamuiRingA = new THREE.Mesh(new THREE.TorusGeometry(1, 0.024, 8, 48), rig.kamuiRingAMat);
          rig.kamuiRingA.renderOrder = 6;
          this.vfxGroup.add(rig.kamuiRingA);

          rig.kamuiRingBMat = new THREE.MeshBasicMaterial({
            color: 0xc084fc,
            transparent: true,
            opacity: 0.78,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          rig.kamuiRingB = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 8, 48), rig.kamuiRingBMat);
          rig.kamuiRingB.renderOrder = 6;
          this.vfxGroup.add(rig.kamuiRingB);
        }

        if (z.delay > 0) {
          hideKamuiMeshes(rig);
          const prog = THREE.MathUtils.clamp(1 - z.delay / 0.25, 0, 1);
          rig.mesh.visible = true;
          rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
          rig.material.opacity = (0.38 + prog * 0.16) * shimmer;
          rig.innerMesh.visible = false;
          rig.pulseMesh.visible = false;
          visiblePlayerZones++;
        } else {
          const fade = THREE.MathUtils.clamp(z.life / 0.35, 0, 1);
          rig.mesh.visible = fade > 0.01;
          rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
          rig.material.opacity = 0.5 * shimmer * fade;
          rig.innerMesh.visible = false;
          rig.pulseMesh.visible = false;

          rig.kamuiDome.visible = true;
          rig.kamuiDome.position.set(this.tmp3D.x, groundY + 0.04, this.tmp3D.z);
          rig.kamuiDome.scale.set(r3d, r3d * 0.82, r3d);
          rig.kamuiDome.rotation.y = this.simTime * 0.85;
          if (rig.kamuiDomeMat) {
            rig.kamuiDomeMat.opacity = (0.22 + 0.06 * Math.sin(this.simTime * 9 + z.id)) * fade;
          }

          if (rig.kamuiRingA && rig.kamuiRingAMat) {
            rig.kamuiRingA.visible = true;
            rig.kamuiRingA.position.set(this.tmp3D.x, groundY + r3d * 0.36, this.tmp3D.z);
            rig.kamuiRingA.scale.setScalar(r3d * 0.96);
            rig.kamuiRingA.rotation.set(0.75 + Math.sin(this.simTime * 2.2) * 0.16, this.simTime * 2.1, 0.45);
            rig.kamuiRingAMat.opacity = 0.78 * fade;
          }

          if (rig.kamuiRingB && rig.kamuiRingBMat) {
            rig.kamuiRingB.visible = true;
            rig.kamuiRingB.position.set(this.tmp3D.x, groundY + r3d * 0.42, this.tmp3D.z);
            rig.kamuiRingB.scale.setScalar(r3d * 0.84);
            rig.kamuiRingB.rotation.set(-0.85, -this.simTime * 2.7, 0.65);
            rig.kamuiRingBMat.opacity = 0.68 * fade;
          }
          if (rig.mesh.visible) visiblePlayerZones++;
        }
      } else if (z.kind === 'doraemonTrap') {
        // Rendered strictly as a single 3D straight-line electric barrier in updateDoraemonBarriers()
        rig.mesh.visible = false;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
      } else if (z.kind === 'doraemonSpaceCue') {
        const fade = THREE.MathUtils.clamp(z.life / 0.35, 0, 1);
        rig.mesh.visible = fade > 0.01;
        rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
        rig.material.opacity = 0.5 * shimmer * fadeIn * fade;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
        if (rig.mesh.visible) visiblePlayerZones++;
      } else if (z.kind === 'doraemonPortal') {
        const fade = THREE.MathUtils.clamp(z.life / 0.45, 0, 1);
        rig.mesh.visible = fade > 0.01;
        rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
        rig.material.opacity = 0.48 * shimmer * fadeIn * fade;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
        if (rig.mesh.visible) visiblePlayerZones++;
      } else if (z.kind === 'sasukeIndraCue' && !z.detonated) {
        const prog = THREE.MathUtils.clamp(1 - z.delay / 0.45, 0, 1);
        rig.mesh.visible = true;
        rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
        rig.material.opacity = (0.44 + 0.1 * prog) * shimmer;

        rig.innerMesh.visible = true;
        rig.innerMesh.scale.setScalar(Math.max(0.05, visualZoneR3d * prog));
        rig.innerMat.color.setHex(playerHeroColor);
        rig.innerMat.opacity = 0.03 + prog * 0.04;

        rig.pulseMesh.visible = true;
        rig.pulseMesh.scale.setScalar(visualZoneR3d * (1.02 - prog * 0.5));
        rig.pulseMat.color.setHex(playerHeroColor);
        rig.pulseMat.opacity = 0.16 + prog * 0.14;
        visiblePlayerZones++;
      } else if (z.kind === 'sasukeIndraCue' && z.detonated) {
        const detProg = THREE.MathUtils.clamp(1 - z.life / Math.max(0.001, z.maxLife), 0, 1);
        const fade = Math.pow(1 - detProg, 1.4);
        const expScale = ornateR3d * (1 + detProg * 0.08);
        rig.mesh.visible = fade > 0.01;
        rig.mesh.scale.set(expScale, 1, expScale);
        rig.material.opacity = 0.54 * fade;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;

        const flash = 8.4 * fade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 2.6;
          bestFlashZ = this.tmp3D.z;
        }
        if (rig.mesh.visible) visiblePlayerZones++;
      } else if (z.kind === 'sasukeSusanooRing') {
        const prog = THREE.MathUtils.clamp(1 - z.life / Math.max(0.001, z.maxLife), 0, 1);
        const fade = Math.pow(Math.max(0, 1 - prog), 0.55);
        rig.mesh.visible = fade > 0.01;
        rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
        rig.material.opacity = 0.52 * shimmer * fade;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
        if (rig.mesh.visible) visiblePlayerZones++;
      } else if (z.kind === 'sasukeDecoy' || z.kind === 'kakashiWood') {
        // Decoy visual is rendered cleanly in 3D via updateSasukeDecoys / updateKakashiWoodDecoys
        rig.mesh.visible = false;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
      } else {
        // thorField and any other player area field
        const fade = THREE.MathUtils.clamp(z.life / 0.45, 0, 1);
        rig.mesh.visible = fade > 0.01;
        rig.mesh.scale.set(ornateR3d, 1, ornateR3d);
        rig.material.opacity = 0.48 * shimmer * fadeIn * fade;
        rig.innerMesh.visible = false;
        rig.pulseMesh.visible = false;
        if (rig.mesh.visible) visiblePlayerZones++;
      }
    }

    let extraZoneIdx = zones.length;
    const renderMarkedTargetRings = (tx: number, ty: number, radius: number) => {
      world2DTo3D(tx, ty, this.tmp3D);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 12)) return;
      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);
      const markOuterGeo = this.skillRangeRings.getVariantGeometry(
        resolveHeroSkillRingVariant(playerHeroId, 'r')
      );
      const markInnerGeo = this.skillRangeRings.getVariantGeometry(
        resolveHeroSkillRingVariant(playerHeroId, 'q')
      );

      const outerRig = this.getOrCreateZoneRig(extraZoneIdx++);
      outerRig.mesh.visible = true;
      outerRig.innerMesh.visible = false;
      outerRig.pulseMesh.visible = false;
      outerRig.mesh.geometry = markOuterGeo;
      outerRig.material.blending = THREE.NormalBlending;
      outerRig.mesh.position.set(this.tmp3D.x, groundY + 0.068, this.tmp3D.z);
      outerRig.mesh.rotation.set(0, this.simTime * 0.14, 0);
      const outerScale = ((185 * VISUAL_SKILL_RING_SCALE) / WORLD_SCALE_K) * ORNATE_RING_BAND_SCALE_COMPENSATION;
      outerRig.mesh.scale.set(outerScale, 1, outerScale);
      outerRig.material.color.setHex(playerHeroColor);
      outerRig.material.opacity = 0.52;

      const innerRig = this.getOrCreateZoneRig(extraZoneIdx++);
      innerRig.mesh.visible = true;
      innerRig.innerMesh.visible = false;
      innerRig.pulseMesh.visible = false;
      innerRig.mesh.geometry = markInnerGeo;
      innerRig.material.blending = THREE.NormalBlending;
      const innerScale = (((radius + 14) * VISUAL_SKILL_RING_SCALE) / WORLD_SCALE_K) * ORNATE_RING_BAND_SCALE_COMPENSATION;
      innerRig.mesh.position.set(this.tmp3D.x, groundY + 0.072, this.tmp3D.z);
      innerRig.mesh.rotation.set(0, -this.simTime * 0.18, 0);
      innerRig.mesh.scale.set(innerScale, 1, innerScale);
      innerRig.material.color.setHex(playerHeroColor);
      innerRig.material.opacity = 0.48;
    };

    const collectCounterTargets = (caster: ActorSnapshot | null) => {
      if (!caster || caster.isBot || caster.hp <= 0 || caster.sasukeCounterMarkTimer <= 0) return;
      if (snap.mode === 'pvp') {
        const opp = snap.bot;
        if (opp && opp.hp > 0 && (caster.sasukeCounterTargetId === 0 || opp.id === caster.sasukeCounterTargetId)) {
          renderMarkedTargetRings(opp.x, opp.y, opp.radius);
        }
      } else {
        let target = snap.enemies.find((e) => e.animState !== 'ko' && e.id === caster.sasukeCounterTargetId);
        if (!target) {
          let bestDist = 212;
          for (const en of snap.enemies) {
            if (en.animState === 'ko') continue;
            const d = Math.hypot(en.x - caster.x, en.y - caster.y);
            if (d <= bestDist) {
              bestDist = d;
              target = en;
            }
          }
        }
        if (target) {
          renderMarkedTargetRings(target.x, target.y, target.radius);
        }
      }
    };
    collectCounterTargets(snap.player);

    if (typeof document !== 'undefined') {
      const nextZoneAttr = String(visiblePlayerZones);
      if (document.body.dataset.playerZones !== nextZoneAttr) {
        document.body.dataset.playerZones = nextZoneAttr;
      }
    }

    this.pendingFlashIntensity = bestFlashIntensity;
    this.pendingFlashX = bestFlashX;
    this.pendingFlashY = bestFlashY;
    this.pendingFlashZ = bestFlashZ;
    this.pendingFlashColor = 0xbae6fd;

    for (let i = extraZoneIdx; i < this.zonePool.length; i++) {
      const rig = this.zonePool[i];
      rig.mesh.visible = false;
      rig.innerMesh.visible = false;
      rig.pulseMesh.visible = false;
      hideKamuiMeshes(rig);
    }
  }

  private updateSasukeDecoys(snap: GameWorldSnapshot, camYaw: number): void {
    let decoyIdx = 0;
    const clipInfo = this.spriteBank.getHeroSpriteClipInfo('sasuke', 'idle');
    const frameIndex = Math.floor(this.simTime * 6) % clipInfo.frameCount;

    for (let i = 0; i < snap.zones.length; i++) {
      const z = snap.zones[i];
      if (z.kind !== 'sasukeDecoy' || z.detonated) continue;
      let rig = this.sasukeDecoyPool[decoyIdx];
      if (!rig) {
        rig = this.createActorRig(true);
        this.sasukeDecoyPool[decoyIdx] = rig;
      }
      decoyIdx++;

      world2DTo3D(z.x, z.y, this.tmp3D);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 10)) {
        rig.sprite.visible = false;
        rig.shadow.visible = false;
        rig.ring.visible = false;
        if (rig.hpBg) rig.hpBg.visible = false;
        if (rig.hpFill) rig.hpFill.visible = false;
        continue;
      }

      const groundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);
      const dir = angleToDir8((z.facingAngle ?? 0) - camYaw);
      const tex = this.spriteBank.getHeroTexture('sasuke', '593', 'idle', dir, frameIndex);

      rig.material.map = tex;
      rig.material.color.setHex(0xffffff);
      rig.material.opacity = 1;
      rig.sprite.visible = true;
      rig.sprite.center.set(0.5, clipInfo.anchorY);
      rig.sprite.position.set(this.tmp3D.x, groundY, this.tmp3D.z);
      rig.sprite.scale.set(clipInfo.heightMeters, clipInfo.heightMeters, 1);

      rig.shadow.visible = true;
      rig.shadow.position.set(this.tmp3D.x, groundY + 0.02, this.tmp3D.z);

      rig.ring.visible = true;
      rig.ring.position.set(this.tmp3D.x, groundY + 0.04, this.tmp3D.z);
      rig.ringMaterial.color.setHex(0xa855f7);
      rig.ringMaterial.opacity = 0.55;
      rig.ring.scale.setScalar(1.78);

      if (rig.hpBg && rig.hpFill && rig.hpFillMat) {
        const ratio = THREE.MathUtils.clamp(z.life / Math.max(0.001, z.maxLife), 0, 1);
        rig.hpBg.visible = true;
        rig.hpFill.visible = true;
        const hpY = groundY + clipInfo.heightMeters * 0.88;
        rig.hpBg.position.set(this.tmp3D.x, hpY, this.tmp3D.z);
        rig.hpBg.quaternion.copy(this.camera.quaternion);
        rig.hpFillMat.color.setHex(0x38bdf8);
        const fillW = 2.25 * ratio;
        rig.hpFill.position.set(
          this.tmp3D.x - (2.25 - fillW) * 0.5,
          hpY,
          this.tmp3D.z
        );
        rig.hpFill.quaternion.copy(this.camera.quaternion);
        rig.hpFill.scale.set(Math.max(0.01, fillW), 0.13, 1);
      }
    }

    for (let i = decoyIdx; i < this.sasukeDecoyPool.length; i++) {
      const rig = this.sasukeDecoyPool[i];
      rig.sprite.visible = false;
      rig.shadow.visible = false;
      rig.ring.visible = false;
      if (rig.hpBg) rig.hpBg.visible = false;
      if (rig.hpFill) rig.hpFill.visible = false;
    }
  }

  private updateNarutoClones(snap: GameWorldSnapshot, camYaw: number): void {
    const countStr = String(snap.narutoClones.length);
    if (document.body.dataset.narutoClones !== countStr) {
      document.body.dataset.narutoClones = countStr;
    }

    let cloneIdx = 0;
    for (let i = 0; i < snap.narutoClones.length; i++) {
      const clone = snap.narutoClones[i];
      if (clone.life <= 0) continue;
      let rig = this.narutoClonePool[cloneIdx];
      if (!rig) {
        rig = this.createActorRig(true);
        this.narutoClonePool[cloneIdx] = rig;
      }
      cloneIdx++;

      world2DTo3D(clone.x, clone.y, this.tmp3D);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 10)) {
        rig.sprite.visible = false;
        rig.shadow.visible = false;
        rig.ring.visible = false;
        if (rig.hpBg) rig.hpBg.visible = false;
        if (rig.hpFill) rig.hpFill.visible = false;
        continue;
      }

      const groundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);
      const anim: SpriteAnimKey =
        clone.animState === 'attack'
          ? 'attack'
          : clone.animState === 'running'
            ? 'running'
            : 'idle';
      const clipInfo = this.spriteBank.getHeroSpriteClipInfo('naruto', anim);
      let frameIndex = 0;
      if (anim === 'attack') {
        frameIndex = Math.min(
          clipInfo.frameCount - 1,
          Math.floor(clone.attackProgress * clipInfo.frameCount)
        );
      } else if (anim === 'running') {
        frameIndex = Math.floor(
          (clone.walkDist / MELEE_SPRITE_WALK_DIST_PER_FRAME) % clipInfo.frameCount
        );
      } else {
        frameIndex = Math.floor(this.simTime * MELEE_SPRITE_IDLE_FPS) % clipInfo.frameCount;
      }

      const dir = angleToDir8(clone.facingAngle - camYaw);
      const tex = this.spriteBank.getHeroTexture('naruto', '593', anim, dir, frameIndex);

      rig.material.map = tex;
      rig.material.color.setHex(0xffffff);
      rig.material.opacity = 1;
      rig.sprite.visible = true;
      rig.sprite.center.set(0.5, clipInfo.anchorY);
      rig.sprite.position.set(this.tmp3D.x, groundY, this.tmp3D.z);
      rig.sprite.scale.set(clipInfo.heightMeters, clipInfo.heightMeters, 1);

      rig.shadow.visible = true;
      rig.shadow.position.set(this.tmp3D.x, groundY + 0.02, this.tmp3D.z);

      rig.ring.visible = true;
      rig.ring.position.set(this.tmp3D.x, groundY + 0.04, this.tmp3D.z);
      rig.ringMaterial.color.setHex(0xf97316);
      rig.ringMaterial.opacity = 0.65;
      rig.ring.scale.setScalar(1.78);

      if (rig.hpBg && rig.hpFill && rig.hpFillMat) {
        const ratio = THREE.MathUtils.clamp(clone.hp / Math.max(1, clone.maxHp), 0, 1);
        rig.hpBg.visible = true;
        rig.hpFill.visible = true;
        const hpY = groundY + clipInfo.heightMeters * 0.98;
        rig.hpBg.position.set(this.tmp3D.x, hpY, this.tmp3D.z);
        rig.hpBg.quaternion.copy(this.camera.quaternion);
        rig.hpFillMat.color.setHex(0xfb923c);
        const fillW = 2.25 * ratio;
        const m = this.camera.matrixWorld.elements;
        const shift = (2.25 - fillW) * 0.5;
        rig.hpFill.position.set(
          this.tmp3D.x - m[0] * shift,
          hpY - m[1] * shift,
          this.tmp3D.z - m[2] * shift
        );
        rig.hpFill.quaternion.copy(this.camera.quaternion);
        rig.hpFill.scale.set(Math.max(0.01, fillW), 0.13, 1);
      }
    }

    for (let i = cloneIdx; i < this.narutoClonePool.length; i++) {
      const rig = this.narutoClonePool[i];
      rig.sprite.visible = false;
      rig.shadow.visible = false;
      rig.ring.visible = false;
      if (rig.hpBg) rig.hpBg.visible = false;
      if (rig.hpFill) rig.hpFill.visible = false;
    }
  }

  private updateKakashiWoodDecoys(snap: GameWorldSnapshot): void {
    let woodIdx = 0;
    for (let i = 0; i < snap.zones.length; i++) {
      const z = snap.zones[i];
      if (z.kind !== 'kakashiWood') continue;
      let group = this.kakashiWoodPool[woodIdx];
      if (!group) {
        group = new THREE.Group();
        const barkMat = new THREE.MeshStandardMaterial({
          color: 0x78492a,
          roughness: 0.88,
          metalness: 0.05,
          transparent: true,
          opacity: 1,
        });
        const barkMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 1.55, 14), barkMat);
        barkMesh.position.y = 0.78;
        barkMesh.castShadow = true;
        barkMesh.receiveShadow = true;
        group.add(barkMesh);

        const capMat = new THREE.MeshStandardMaterial({
          color: 0xd6b48c,
          roughness: 0.75,
          transparent: true,
          opacity: 1,
        });
        const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 14), capMat);
        topCap.position.y = 1.56;
        group.add(topCap);

        const bandMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          roughness: 0.5,
          transparent: true,
          opacity: 1,
        });
        const bandMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.455, 0.465, 0.3, 14), bandMat);
        bandMesh.position.y = 0.82;
        group.add(bandMesh);

        const shadowMat = new THREE.MeshBasicMaterial({
          map: this.spriteBank.getContactShadowTexture(),
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        });
        const shadowMesh = new THREE.Mesh(this.shadowGeo, shadowMat);
        shadowMesh.position.y = 0.03;
        shadowMesh.scale.set(1.5, 1, 1.15);
        shadowMesh.renderOrder = 2;
        group.add(shadowMesh);

        group.userData.mats = [barkMat, capMat, bandMat];
        group.userData.shadowMat = shadowMat;
        this.entitiesGroup.add(group);
        this.kakashiWoodPool[woodIdx] = group;
      }
      woodIdx++;

      world2DTo3D(z.x, z.y, this.tmp3D);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 10)) {
        group.visible = false;
        continue;
      }

      const groundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);
      const age = Math.max(0, z.maxLife - z.life);
      const popScale = age < 0.18 ? 0.65 + (age / 0.18) * 0.35 : 1;
      const bounceY = age < 0.22 ? Math.sin((age / 0.22) * Math.PI) * 0.38 : 0;
      const fade = THREE.MathUtils.clamp(z.life / 0.4, 0, 1);

      group.visible = true;
      group.position.set(this.tmp3D.x, groundY + bounceY, this.tmp3D.z);
      group.rotation.set(0.08, (z.facingAngle ?? 0) * 0.5, -0.06);
      group.scale.setScalar(popScale);

      const mats = group.userData.mats as THREE.MeshStandardMaterial[];
      for (let m = 0; m < mats.length; m++) {
        mats[m].opacity = fade;
      }
      const shadowMat = group.userData.shadowMat as THREE.MeshBasicMaterial;
      shadowMat.opacity = 0.55 * fade;
    }

    for (let i = woodIdx; i < this.kakashiWoodPool.length; i++) {
      this.kakashiWoodPool[i].visible = false;
    }
  }

  private getOrCreateSkillRig(index: number): SkillEffectVisualRig {
    let rig = this.skillPool[index];
    if (rig) return rig;

    const geometry = new THREE.PlaneGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 5;
    this.vfxGroup.add(mesh);

    const crossMeshA = new THREE.Mesh(geometry, material);
    crossMeshA.renderOrder = 5;
    crossMeshA.visible = false;
    this.vfxGroup.add(crossMeshA);

    const crossMeshB = new THREE.Mesh(geometry, material);
    crossMeshB.renderOrder = 5;
    crossMeshB.visible = false;
    this.vfxGroup.add(crossMeshB);

    rig = { mesh, crossMeshA, crossMeshB, geometry, material };
    this.skillPool[index] = rig;
    return rig;
  }

  private updateSpriteEffects(snap: GameWorldSnapshot): void {
    const effects = snap.spriteEffects;
    let poolIdx = 0;

    // Camera basis vectors for billboarded auras/buffs
    this.tmpVec3A.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.tmpVec3B.set(0, 1, 0).applyQuaternion(this.camera.quaternion);

    let bestFlashIntensity = this.pendingFlashIntensity;
    let bestFlashX = this.pendingFlashX;
    let bestFlashY = this.pendingFlashY;
    let bestFlashZ = this.pendingFlashZ;
    let bestFlashColor = this.pendingFlashColor;

    for (let i = 0; i < effects.length; i++) {
      const fx = effects[i];
      if (fx.tankId === '10000080' && fx.anim === 'si_lanpangzi01') continue;
      const def = resolveTankAnim(fx.anim, fx.tankId);
      if (!def || def.frames.length === 0) continue;

      const isNarutoQBuffRing = fx.tankId === '10000044' && fx.anim === 'xuanwo_buff' && fx.loop;
      const isSasukeCounterRing = fx.tankId === '10000093' && fx.anim === 'buff_zuozhu01' && fx.loop;
      const isSasukeSusanooSpirit = fx.tankId === '10000093' && fx.anim === 'buff_zuozhu5';
      const rawIdx = Math.floor(fx.elapsed * def.fps);
      let idx: number;
      if (isNarutoQBuffRing) {
        const effectiveLen = Math.min(def.frames.length, NARUTO_Q_RING_LOOP_FRAMES);
        idx = rawIdx % effectiveLen;
      } else if (isSasukeCounterRing && def.frames.length >= 97) {
        // Start immediately in the formed 2-arc phase and smoothly loop the rotating Sharingan arcs (frames 54..91)
        idx = rawIdx < 16 ? 38 + rawIdx : 54 + ((rawIdx - 16) % 38);
      } else {
        idx = fx.loop
          ? rawIdx % def.frames.length
          : Math.min(def.frames.length - 1, Math.max(0, rawIdx));
      }
      const frame = def.frames[idx];
      if (!frame || frame.empty) continue;

      const isDoraemonBeamAnim =
        fx.tankId === '10000080' &&
        (fx.anim === 'si_lanpangzi021_beam' || fx.anim === 'si_lanpangzi022_beam');
      const tex = isDoraemonBeamAnim
        ? this.spriteBank.getDoraemonCleanBeamTexture(frame.atlasUrl, def.frames)
        : this.spriteBank.getVfxAtlasTexture(frame.atlasUrl);
      if (!tex) continue;

      const img = tex.image as HTMLImageElement;
      const imgW = img.naturalWidth;
      const imgH = img.naturalHeight;
      if (imgW <= 0 || imgH <= 0) continue;

      world2DTo3D(fx.x, fx.y, this.tmp3D);
      const isThorAoe =
        fx.tankId === '10000039' &&
        (fx.anim === 'si_leishenk' || fx.anim === 'si_leishenr' || fx.anim === 'slow01');
      const isApocRail = fx.tankId === '10000072' && fx.anim === 'skill_tianqi01';
      const isApocAoe =
        fx.tankId === '10000072' &&
        (fx.anim === 'si_tianqi01_blow' || fx.anim === 'skill_tianqi03' || fx.anim === 'slow01');
      const isChopperSphere =
        fx.tankId === '10000029' &&
        (fx.anim === 'skill_xiaolimao01' ||
          fx.anim === 'buff_xiaolimao01' ||
          fx.anim === 'normal_bullet_blow02' ||
          fx.anim === 'slow01');
      const isNarutoAoe =
        fx.tankId === '10000044' &&
        (fx.anim === 'si_xuanwo_k01' ||
          fx.anim === 'skill_xuanwo_k01' ||
          fx.anim === 'skill_xuanwo_r01' ||
          fx.anim === 'xuanwo_buff' ||
          fx.anim === 'yingfenshenjiansu' ||
          fx.anim === 'buff_xuanwo_r01' ||
          fx.anim === 'slow01');
      const isNarutoNineTails = fx.tankId === '10000044' && fx.anim === 'buff_xuanwo_b01';
      const isKakashiAoe =
        fx.tankId === '10000055' &&
        (fx.anim === 'si_fuzhirenzhe_k01' ||
          fx.anim === 'si_fuzhirenzhe_k02' ||
          fx.anim === 'si_fuzhirenzhe_k03' ||
          fx.anim === 'si_fuzhirenzhe_r02' ||
          fx.anim === 'leiqie' ||
          fx.anim === 'slow01');
      const isDoraemonSpace =
        fx.tankId === '10000080' && (fx.anim === 'si_lanpangzi02' || fx.anim === 'si_lanpangzi022');
      const isDoraemonLarge =
        fx.tankId === '10000080' &&
        (fx.anim === 'si_lanpangzi021' ||
          fx.anim === 'si_lanpangzi021_beam' ||
          fx.anim === 'buff_lanpangzi01' ||
          fx.anim === 'si_lanpangzi022_beam');
      const isDoraemonDoor = fx.tankId === '10000080' && fx.anim === 'si_lanpangzi01';
      const isZoroSkill =
        fx.tankId === '10000077' &&
        (fx.anim === 'skill_suolong01' ||
          fx.anim === 'skill_suolong02' ||
          fx.anim === 'skill_suolong03' ||
          fx.anim === 'skill_suolong04' ||
          fx.anim === 'skill_suolong05');
      const isLuffyBig =
        fx.tankId === '10000046' &&
        (fx.anim === 'fxstart_xiangpijuquan' || fx.anim === 'fxstart_xiangpijiguanqiang');
      const isSasukeStrike =
        fx.tankId === '10000093' &&
        (fx.anim === 'si_zuozhu01' || fx.anim === 'skill_zuozhu06' || fx.anim === 'skill_zuozhu05' || fx.anim === 'skill_zuozhu01');
      const sakugaSpec = getSakugaSpec(fx.anim);
      const scale3dBoost = sakugaSpec
        ? 1.0
        : fx.tankId === '10000039'
          ? isThorAoe
            ? 1.55
            : 1.18
          : fx.tankId === '10000077'
            ? isZoroSkill
              ? 1.34
              : 1.22
            : fx.tankId === '10000003'
              ? resolvePandaVfxScaleBoost(fx.anim)
              : fx.tankId === '10000072'
                ? isApocRail
                  ? 1.55
                  : isApocAoe
                    ? 1.28
                    : 1.12
                : fx.tankId === '10000029'
                  ? isChopperSphere
                    ? 1.45
                    : 1.35
                  : fx.tankId === '10000044'
                    ? isNarutoNineTails
                      ? 1.18
                      : isNarutoQBuffRing
                        ? 1.35
                        : isNarutoAoe
                          ? 1.35
                          : 1.22
                    : fx.tankId === '10000055'
                      ? isKakashiAoe
                        ? 1.28
                        : 1.14
                      : fx.tankId === '10000080'
                        ? isDoraemonSpace
                          ? 1.32
                          : isDoraemonLarge
                            ? 1.1
                            : isDoraemonDoor
                              ? 1.0
                              : 1.12
                        : fx.tankId === '10000046'
                          ? isLuffyBig
                            ? 1.22
                            : 1.18
                          : fx.tankId === '10000093'
                            ? isSasukeStrike
                              ? 1.28
                              : isSasukeSusanooSpirit
                                ? 1.22
                                : isSasukeCounterRing
                                  ? 1.26
                                  : 1.15
                            : 1.0;
      const effScale = fx.scale * scale3dBoost;
      const wM = frame.w * effScale * VFX_PX_TO_3D;
      const hM = frame.h * effScale * VFX_PX_TO_3D;
      const cullRadius = Math.max(12, Math.hypot(wM, hM) * 0.85);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, cullRadius)) {
        continue;
      }

      const elevOffset = fx.elevationMeters ?? 0;
      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z) + elevOffset;
      const rig = this.getOrCreateSkillRig(poolIdx++);
      rig.material.map = tex;
      const isThorGlowSprite =
        fx.tankId === '10000039' &&
        (fx.anim === 'si_leishenr' || fx.anim === 'normal_bullet_blow02' || fx.anim === 'slow01');
      const isApocGlowSprite =
        fx.tankId === '10000072' &&
        (fx.anim === 'si_tianqi01_blow' ||
          fx.anim === 'skill_tianqi01' ||
          fx.anim === 'skill_tianqi02' ||
          fx.anim === 'skill_tianqi03' ||
          fx.anim === 'tianqi02_blow' ||
          fx.anim === 'slow01');
      const isChopperGlowSprite =
        fx.tankId === '10000029' &&
        (fx.anim === 'skill_xiaolimao01' ||
          fx.anim === 'skill_xiaolimao02' ||
          fx.anim === 'buff_xiaolimao01' ||
          fx.anim === 'normal_bullet_blow02' ||
          fx.anim === 'slow01');
      const isNarutoGlowSprite =
        fx.tankId === '10000044' &&
        (fx.anim === 'si_xuanwo_k01' ||
          fx.anim === 'buff_xuanwo_b01' ||
          fx.anim === 'buff_xuanwo_r01' ||
          fx.anim === 'xuanwo_buff' ||
          fx.anim === 'yingfenshenjiansu' ||
          fx.anim === 'buff_speed' ||
          fx.anim === 'slow01' ||
          fx.anim === 'skill_xuanwo_k01' ||
          fx.anim === 'skill_xuanwo_r01' ||
          fx.anim === 'normal_bullet_blow');
      const isKakashiGlowSprite = fx.tankId === '10000055' && fx.anim !== 'fxstart_tishenshu';
      const isDoraemonGlowSprite =
        fx.tankId === '10000080' &&
        fx.anim !== 'si_lanpangzi01' &&
        fx.anim !== 'buff_chenmo' &&
        fx.anim !== 'buff_lanpangzi01' &&
        fx.anim !== 'si_lanpangzi021_beam' &&
        fx.anim !== 'si_lanpangzi022_beam';
      const isLuffyGlowSprite =
        fx.tankId === '10000046' &&
        (fx.anim === 'normal_bullet_blow' || fx.anim === 'slow01');
      const isPandaGlowSprite =
        fx.tankId === '10000003' &&
        (fx.anim === 'buff_xiongmao01' || fx.anim === 'buff_xiongmao03' || fx.anim === 'blow_xiongmao_k');
      const isSasukeGlowSprite =
        fx.tankId === '10000093' &&
        fx.anim !== 'buff_zuozhu01' &&
        fx.anim !== 'buff_zuozhu6' &&
        fx.anim !== 'buff_zuozhu';
      const useAdditive =
        !sakugaSpec &&
        (isThorGlowSprite ||
          isApocGlowSprite ||
          isChopperGlowSprite ||
          isNarutoGlowSprite ||
          isKakashiGlowSprite ||
          isDoraemonGlowSprite ||
          isLuffyGlowSprite ||
          isPandaGlowSprite ||
          isSasukeGlowSprite);
      rig.material.blending = useAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
      const billboardOrder = resolveBillboardSkillRenderOrder(fx.anim);
      rig.material.opacity = sakugaSpec
        ? fx.anim === 'sakuga_poison_shield_01'
          ? 0.86
          : sakugaSpec.kind === 'shield'
            ? 0.92
            : 0.96
        : resolveAdditiveVfxOpacity(useAdditive, billboardOrder < HERO_SPRITE_RENDER_ORDER);
      setPlaneSubRectUV(rig.geometry, frame.sx, frame.sy, frame.w, frame.h, imgW, imgH, false);

      if (fx.tankId === '10000072' && fx.anim === 'si_tianqi01_blow' && fx.elapsed < 0.65) {
        const apocFade = Math.pow(Math.max(0, 1 - fx.elapsed / 0.65), 1.35);
        const flash = 9.0 * apocFade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 2.8;
          bestFlashZ = this.tmp3D.z;
          bestFlashColor = 0xfb923c;
        }
      } else if (fx.tankId === '10000029' && fx.anim === 'skill_xiaolimao01' && fx.elapsed < 0.42) {
        const chopFade = Math.pow(Math.max(0, 1 - fx.elapsed / 0.42), 1.3);
        const flash = 7.2 * chopFade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 2.2;
          bestFlashZ = this.tmp3D.z;
          bestFlashColor = 0xf472b6;
        }
      } else if (
        fx.tankId === '10000044' &&
        (fx.anim === 'skill_xuanwo_r01' || fx.anim === 'skill_xuanwo_k01' || fx.anim === 'yingfenshenjiansu') &&
        fx.elapsed < 0.55
      ) {
        const narutoFade = Math.pow(Math.max(0, 1 - fx.elapsed / 0.55), 1.3);
        const flash = (fx.anim === 'yingfenshenjiansu' ? 6.2 : 8.4) * narutoFade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 2.4;
          bestFlashZ = this.tmp3D.z;
          bestFlashColor = 0xf97316;
        }
      } else if (
        fx.tankId === '10000055' &&
        (fx.anim === 'leiqie' || fx.anim === 'si_fuzhirenzhe_k03' || fx.anim === 'si_fuzhirenzhe_r02') &&
        fx.elapsed < 0.55
      ) {
        const kakashiFade = Math.pow(Math.max(0, 1 - fx.elapsed / 0.55), 1.3);
        const flash = (fx.anim === 'si_fuzhirenzhe_k03' ? 8.8 : 7.4) * kakashiFade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 2.5;
          bestFlashZ = this.tmp3D.z;
          bestFlashColor = fx.anim === 'si_fuzhirenzhe_k03' ? 0x818cf8 : 0x38bdf8;
        }
      } else if (
        fx.tankId === '10000080' &&
        (fx.anim === 'si_lanpangzi02' ||
          fx.anim === 'si_lanpangzi021' ||
          fx.anim === 'si_lanpangzi022' ||
          fx.anim === 'si_lanpangzi022_beam' ||
          fx.anim === 'lanpangzi_bullet_blow' ||
          fx.anim === 'si_lanpangzi01') &&
        fx.elapsed < 0.55
      ) {
        const doraFade = Math.pow(Math.max(0, 1 - fx.elapsed / 0.55), 1.3);
        const flash = (fx.anim === 'si_lanpangzi01' ? 6.0 : 8.2) * doraFade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 2.4;
          bestFlashZ = this.tmp3D.z;
          bestFlashColor =
            fx.anim === 'si_lanpangzi01'
              ? 0xe879f9
              : fx.anim === 'lanpangzi_bullet_blow' || fx.anim === 'si_lanpangzi022'
                ? 0x38bdf8
                : 0x818cf8;
        }
      } else if (
        fx.tankId === '10000046' &&
        (fx.anim === 'fxstart_xiangpijuquan' || fx.anim === 'fxstart_xiangpijiguanqiang') &&
        fx.elapsed < 0.48
      ) {
        const luffyFade = Math.pow(Math.max(0, 1 - fx.elapsed / 0.48), 1.3);
        const flash = 7.6 * luffyFade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 2.2;
          bestFlashZ = this.tmp3D.z;
          bestFlashColor = 0xef4444;
        }
      } else if (
        fx.tankId === '10000093' &&
        (fx.anim === 'si_zuozhu01' || fx.anim === 'skill_zuozhu06' || fx.anim === 'skill_zuozhu05' || fx.anim === 'skill_zuozhu02') &&
        fx.elapsed < 0.55
      ) {
        const sasukeFade = Math.pow(Math.max(0, 1 - fx.elapsed / 0.55), 1.3);
        const flash = (fx.anim === 'si_zuozhu01' || fx.anim === 'skill_zuozhu06' ? 8.8 : 7.0) * sasukeFade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 2.5;
          bestFlashZ = this.tmp3D.z;
          bestFlashColor = fx.anim === 'skill_zuozhu05' ? 0x38bdf8 : 0xa855f7;
        }
      } else if (sakugaSpec && fx.elapsed < 0.22) {
        const sakugaFade = Math.pow(Math.max(0, 1 - fx.elapsed / 0.22), 1.3);
        const flash = (sakugaSpec.kind === 'impact' ? 4.8 : 3.6) * sakugaFade;
        if (flash > bestFlashIntensity) {
          bestFlashIntensity = flash;
          bestFlashX = this.tmp3D.x;
          bestFlashY = groundY + 1.85;
          bestFlashZ = this.tmp3D.z;
          bestFlashColor = sakugaSpec.flashHex;
        }
      }

      const cxM = (frame.offsetX + frame.w * 0.5) * effScale * VFX_PX_TO_3D;
      const cyM = (frame.offsetY + frame.h * 0.5) * effScale * VFX_PX_TO_3D;

      rig.mesh.visible = true;
      rig.mesh.scale.set(wM, hM, 1);

      const isSakugaSlash = isSakugaSlashAnim(fx.anim);
      const isSakugaImpact = isSakugaImpactAnim(fx.anim);
      const isSakugaShield = isSakugaShieldAnim(fx.anim);
      const isFlatGround =
        !isSakugaSlash &&
        !isSakugaImpact &&
        !isSakugaShield &&
        GROUND_SKILL_ANIMS.has(fx.anim) &&
        !(fx.tankId === '10000055' && fx.anim === 'slow01');

      if (isSakugaSlash) {
        const alpha = fx.angle;
        const slashY = groundY + 1.48 + (fx.id % 10) * 0.006;
        const rzAlign = computeSakugaSlashLocalAlignRad(Boolean(fx.flipY));
        this.tmpQuatA.setFromAxisAngle(UP_VECTOR, -alpha);
        this.tmpQuatB.setFromAxisAngle(X_VECTOR, -Math.PI / 2 + (fx.tiltRad ?? 0));
        this.tmpQuatA.multiply(this.tmpQuatB);
        this.tmpQuatB.setFromAxisAngle(Z_VECTOR, rzAlign);
        this.tmpQuatA.multiply(this.tmpQuatB);
        rig.mesh.position.set(this.tmp3D.x, slashY, this.tmp3D.z);
        rig.mesh.quaternion.copy(this.tmpQuatA);
        rig.mesh.scale.set(wM, fx.flipY ? -hM : hM, 1);
        rig.mesh.renderOrder = 6;
        rig.crossMeshA.visible = false;
        rig.crossMeshB.visible = false;
      } else if (isFlatGround) {
        const isHorizontalBeam = HORIZONTAL_BEAM_ANIMS.has(fx.anim);
        const alpha = DIRECTIONAL_ANIMS.has(fx.anim)
          ? isHorizontalBeam
            ? fx.angle
            : fx.angle + Math.PI / 2
          : 0;
        const cosA = Math.cos(alpha);
        const sinA = Math.sin(alpha);
        const ox = cxM * cosA - cyM * sinA;
        const oz = cxM * sinA + cyM * cosA;

        const isLuffyPunchFlat =
          fx.tankId === '10000046' &&
          (fx.anim === 'fxstart_xiangpijuquan' || fx.anim === 'fxstart_xiangpijiguanqiang');

        if (fx.isSpherical || isHorizontalBeam) {
          // Lift beam/ground skill animation height using 3 intersecting planes rolled around the forward axis
          const baseY =
            groundY +
            (fx.tankId === '10000072' ? 1.85 : isLuffyPunchFlat ? 1.85 : 1.05) +
            (fx.id % 12) * 0.005;
          const posX = this.tmp3D.x + ox;
          const posZ = this.tmp3D.z + oz;
          const rollAxis = isHorizontalBeam ? X_VECTOR : UP_VECTOR;

          this.tmpQuatA.setFromEuler(this.tmpEuler.set(-Math.PI / 2, -alpha, 0, 'YXZ'));
          rig.mesh.position.set(posX, baseY, posZ);
          rig.mesh.quaternion.copy(this.tmpQuatA);
          rig.mesh.renderOrder = 3;

          this.tmpQuatB.setFromAxisAngle(rollAxis, Math.PI / 3);
          rig.crossMeshA.visible = true;
          rig.crossMeshA.position.set(posX, baseY, posZ);
          rig.crossMeshA.quaternion.copy(this.tmpQuatA).multiply(this.tmpQuatB);
          rig.crossMeshA.scale.set(wM, hM, 1);
          rig.crossMeshA.renderOrder = 3;

          this.tmpQuatB.setFromAxisAngle(rollAxis, -Math.PI / 3);
          rig.crossMeshB.visible = true;
          rig.crossMeshB.position.set(posX, baseY, posZ);
          rig.crossMeshB.quaternion.copy(this.tmpQuatA).multiply(this.tmpQuatB);
          rig.crossMeshB.scale.set(wM, hM, 1);
          rig.crossMeshB.renderOrder = 3;
        } else {
          const isDoraemonFlightHalo = fx.tankId === '10000080' && fx.anim === 'buff_lanpangzi_b';
          const flatY = isDoraemonFlightHalo
            ? groundY + 3.4 + 0.09 * Math.sin(this.simTime * 11)
            : isSasukeCounterRing
              ? groundY + 0.14
              : groundY +
                (fx.tankId === '10000072'
                  ? 0.72
                  : isLuffyPunchFlat
                    ? 1.82
                    : fx.tankId === '10000029'
                      ? 0.68
                      : 0.38) +
                (fx.id % 12) * 0.005;
          rig.mesh.position.set(this.tmp3D.x + ox, flatY, this.tmp3D.z + oz);
          rig.mesh.rotation.order = 'YXZ';
          rig.mesh.rotation.set(-Math.PI / 2, isDoraemonFlightHalo ? this.simTime * 6 : -alpha, 0);
          rig.mesh.renderOrder = 3;
          rig.crossMeshA.visible = false;
          rig.crossMeshB.visible = false;
        }
      } else if (fx.tankId === '10000055' && fx.anim === 'si_fuzhirenzhe_r02') {
        // Vertical 3D crossed lightning pillar anchored at ground level
        const pillarY = groundY + hM * 0.48;
        rig.material.blending = THREE.AdditiveBlending;

        rig.mesh.position.set(this.tmp3D.x, pillarY, this.tmp3D.z);
        rig.mesh.rotation.order = 'YXZ';
        rig.mesh.rotation.set(0, fx.angle + Math.PI / 4, 0);
        rig.mesh.scale.set(wM, hM, 1);
        rig.mesh.renderOrder = 6;

        rig.crossMeshA.visible = true;
        rig.crossMeshA.position.set(this.tmp3D.x, pillarY, this.tmp3D.z);
        rig.crossMeshA.rotation.order = 'YXZ';
        rig.crossMeshA.rotation.set(0, fx.angle + (3 * Math.PI) / 4, 0);
        rig.crossMeshA.scale.set(wM, hM, 1);
        rig.crossMeshA.renderOrder = 6;

        rig.crossMeshB.visible = false;

        if (fx.elapsed < 0.45) {
          const strikeFade = Math.pow(Math.max(0, 1 - fx.elapsed / 0.45), 1.3);
          const flash = 8.0 * strikeFade;
          if (flash > bestFlashIntensity) {
            bestFlashIntensity = flash;
            bestFlashX = this.tmp3D.x;
            bestFlashY = groundY + 2.8;
            bestFlashZ = this.tmp3D.z;
            bestFlashColor = 0x38bdf8;
          }
        }
      } else if (fx.isSpherical) {
        // Render spherical energy orbs/explosions with 3 orthogonal crossed planes (horizontal XZ + 2 perpendicular vertical planes)
        const side = Math.max(wM, hM);
        const centerY =
          groundY +
          (fx.tankId === '10000072'
            ? 1.92
            : fx.tankId === '10000029'
              ? 1.55
              : fx.tankId === '10000046'
                ? 1.85
                : 1.25);
        rig.material.blending =
          fx.tankId === '10000046' && fx.anim !== 'normal_bullet_blow'
            ? THREE.NormalBlending
            : THREE.AdditiveBlending;

        rig.mesh.position.set(this.tmp3D.x, centerY, this.tmp3D.z);
        rig.mesh.rotation.order = 'YXZ';
        rig.mesh.rotation.set(-Math.PI / 2, 0, 0);
        rig.mesh.scale.set(side, side, 1);
        rig.mesh.renderOrder = 6;

        rig.crossMeshA.visible = true;
        rig.crossMeshA.position.set(this.tmp3D.x, centerY, this.tmp3D.z);
        rig.crossMeshA.rotation.order = 'YXZ';
        rig.crossMeshA.rotation.set(0, fx.angle, 0);
        rig.crossMeshA.scale.set(side, side, 1);
        rig.crossMeshA.renderOrder = 6;

        rig.crossMeshB.visible = true;
        rig.crossMeshB.position.set(this.tmp3D.x, centerY, this.tmp3D.z);
        rig.crossMeshB.rotation.order = 'YXZ';
        rig.crossMeshB.rotation.set(0, fx.angle + Math.PI / 2, 0);
        rig.crossMeshB.scale.set(side, side, 1);
        rig.crossMeshB.renderOrder = 6;
      } else if (isNarutoNineTails) {
        const nt = resolveNineTailsPlacement(
          this.tmp3D.x,
          groundY,
          this.tmp3D.z,
          fx.angle,
          this.getActiveCamYaw(),
          hM,
          this.nineTailsOut
        );
        const pulse = 1 + 0.045 * Math.sin(this.simTime * 8.5);
        this.tmpQuatA.setFromEuler(this.tmpEuler.set(nt.rotX, nt.rotY, nt.rotZ, 'YXZ'));

        rig.mesh.position.set(nt.centerX, nt.centerY, nt.centerZ);
        rig.mesh.quaternion.copy(this.tmpQuatA);
        rig.mesh.scale.set(wM * pulse, hM * pulse, 1);
        rig.mesh.renderOrder = nt.renderOrder;

        // 3D volumetric Nine-Tails chakra mantle: two crossed planes rolled around the tail spine axis
        const sideScale = 1.06 * pulse;
        this.tmpQuatB.setFromAxisAngle(UP_VECTOR, Math.PI / 5.2);
        rig.crossMeshA.visible = true;
        rig.crossMeshA.position.set(nt.centerX, nt.centerY + 0.14, nt.centerZ);
        rig.crossMeshA.quaternion.copy(this.tmpQuatA).multiply(this.tmpQuatB);
        rig.crossMeshA.scale.set(wM * sideScale, hM * sideScale, 1);
        rig.crossMeshA.renderOrder = nt.renderOrder;

        this.tmpQuatB.setFromAxisAngle(UP_VECTOR, -Math.PI / 5.2);
        rig.crossMeshB.visible = true;
        rig.crossMeshB.position.set(nt.centerX, nt.centerY + 0.14, nt.centerZ);
        rig.crossMeshB.quaternion.copy(this.tmpQuatA).multiply(this.tmpQuatB);
        rig.crossMeshB.scale.set(wM * sideScale, hM * sideScale, 1);
        rig.crossMeshB.renderOrder = nt.renderOrder;

        const kyubiFlash = 5.4 + 1.3 * Math.sin(this.simTime * 11);
        if (kyubiFlash > bestFlashIntensity) {
          bestFlashIntensity = kyubiFlash;
          bestFlashX = this.tmp3D.x + nt.backDirX * 1.1;
          bestFlashY = groundY + 2.2;
          bestFlashZ = this.tmp3D.z + nt.backDirZ * 1.1;
          bestFlashColor = 0xf97316;
        }
      } else {
        // Anchor billboard aura/buff/explosion at torso height (or ground center for vertical sky strikes / Any-Door / Susanoo)
        const isChopperAuraTall =
          fx.tankId === '10000029' &&
          (fx.anim === 'buff_xiaolimao02' || fx.anim === 'fxstart_huifu' || fx.anim === 'skill_xiaolimao02');
        const isLuffyShield =
          (fx.tankId === '10000046' && fx.anim === 'protect_time') ||
          fx.anim === 'sakuga_thunder_shield_01';
        const isPandaShield =
          (fx.tankId === '10000003' && (fx.anim === 'buff_xiongmao01' || fx.anim === 'buff_xiongmao02')) ||
          fx.anim === 'sakuga_poison_shield_01';
        const isApocVertical =
          fx.tankId === '10000072' &&
          (fx.anim === 'skill_tianqi02' || fx.anim === 'si_tianqi01_blow' || fx.anim === 'buff_tianqi03');
        const basePivotY = isSasukeSusanooSpirit
          ? groundY + 2.35
          : isSasukeCounterRing
            ? groundY + 1.45
            : isChopperAuraTall
              ? groundY + 2.35
              : isLuffyShield || isPandaShield
                ? groundY + 2.22
                : isApocVertical
                  ? groundY + (fx.anim === 'skill_tianqi02' ? 1.55 : 2.1)
                  : isDoraemonDoor
                    ? groundY + 0.35
                    : fx.anim === 'si_leishenr' || fx.anim === 'si_leishenk'
                      ? groundY + 0.3
                      : isSakugaImpact
                        ? groundY + 1.62
                        : groundY + 1.45;
        const rawCenterY = basePivotY - this.tmpVec3B.y * cyM;
        const centerY =
          isChopperAuraTall ||
          isDoraemonDoor ||
          isSasukeSusanooSpirit ||
          isLuffyShield ||
          isPandaShield
            ? Math.max(
                groundY +
                  hM *
                    (isDoraemonDoor
                      ? 0.45
                      : isSasukeSusanooSpirit
                        ? 0.48
                        : 0.44),
                rawCenterY
              )
            : rawCenterY;
        rig.mesh.position.set(
          this.tmp3D.x + this.tmpVec3A.x * cxM - this.tmpVec3B.x * cyM,
          centerY,
          this.tmp3D.z + this.tmpVec3A.z * cxM - this.tmpVec3B.z * cyM
        );
        rig.mesh.quaternion.copy(this.camera.quaternion);
        rig.mesh.renderOrder = isSakugaImpact
          ? 7
          : isSakugaShield
            ? 5
            : isSakugaAnimKey(fx.anim)
              ? 6
              : billboardOrder;
        rig.crossMeshA.visible = false;
        rig.crossMeshB.visible = false;
      }
    }

    if (!this.isSoftwareGl && this.graphicsSettings.preset !== 'low' && bestFlashIntensity > 0.15) {
      this.thorStrikeLight.visible = true;
      this.thorStrikeLight.color.setHex(bestFlashColor);
      this.thorStrikeLight.position.set(bestFlashX, bestFlashY, bestFlashZ);
      this.thorStrikeLight.intensity = bestFlashIntensity;
    } else {
      this.thorStrikeLight.visible = false;
    }

    // Optional stress VFX ring for deterministic 20-VFX FPS benchmarking
    if (this.debugStressVfxCount > 0) {
      const def = resolveTankAnim('skill_suolong01', '10000077');
      if (def && def.frames.length > 0) {
        const frame = def.frames[Math.floor(this.simTime * def.fps) % def.frames.length];
        const tex = frame && !frame.empty ? this.spriteBank.getVfxAtlasTexture(frame.atlasUrl) : null;
        if (tex) {
          const img = tex.image as HTMLImageElement;
          const imgW = img.naturalWidth;
          const imgH = img.naturalHeight;
          if (imgW > 0 && imgH > 0) {
            const wM = frame.w * 0.85 * VFX_PX_TO_3D;
            const hM = frame.h * 0.85 * VFX_PX_TO_3D;
            for (let k = 0; k < this.debugStressVfxCount; k++) {
              const ang = (k / this.debugStressVfxCount) * Math.PI * 2 + this.simTime * 0.9;
              const rad = 3.2 + (k % 3) * 1.4;
              const vx = this.camFocusPos.x + Math.cos(ang) * rad;
              const vz = this.camFocusPos.z + Math.sin(ang) * rad;
              const groundY = this.groundHeightAt(vx, vz);
              const rig = this.getOrCreateSkillRig(poolIdx++);
              rig.material.map = tex;
              rig.material.opacity = 1;
              setPlaneSubRectUV(rig.geometry, frame.sx, frame.sy, frame.w, frame.h, imgW, imgH);
              rig.mesh.visible = true;
              rig.mesh.scale.set(wM, hM, 1);
              rig.mesh.position.set(vx, groundY + 0.42 + (k % 6) * 0.01, vz);
              rig.mesh.rotation.order = 'YXZ';
              rig.mesh.rotation.set(-Math.PI / 2, -ang, 0);
              rig.mesh.renderOrder = 3;
              rig.crossMeshA.visible = false;
              rig.crossMeshB.visible = false;
            }
          }
        }
      }
    }

    const renderStaticLoopVfx = (
      anim: string,
      tankId: ActorSnapshot['tankId'],
      x2d: number,
      y2d: number,
      heightOffset: number,
      scaleFactor: number,
      additive: boolean,
      renderOrder: number,
      bobAmp = 0
    ) => {
      const def = resolveTankAnim(anim, tankId);
      if (!def || def.frames.length === 0) return;
      const frame = def.frames[Math.floor(this.simTime * def.fps) % def.frames.length];
      const tex = frame && !frame.empty ? this.spriteBank.getVfxAtlasTexture(frame.atlasUrl) : null;
      if (!tex) return;
      const img = tex.image as HTMLImageElement;
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
      world2DTo3D(x2d, y2d, this.tmp3D);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 10)) return;
      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);
      const rig = this.getOrCreateSkillRig(poolIdx++);
      rig.material.map = tex;
      rig.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
      rig.material.opacity = additive ? 0.88 : 1;
      setPlaneSubRectUV(rig.geometry, frame.sx, frame.sy, frame.w, frame.h, img.naturalWidth, img.naturalHeight, false);
      const s = scaleFactor * VFX_PX_TO_3D;
      rig.mesh.visible = true;
      rig.mesh.scale.set(frame.w * s, frame.h * s, 1);
      rig.mesh.position.set(
        this.tmp3D.x,
        groundY + heightOffset + (bobAmp > 0 ? bobAmp * Math.sin(this.simTime * 7) : 0),
        this.tmp3D.z
      );
      rig.mesh.quaternion.copy(this.camera.quaternion);
      rig.mesh.renderOrder = renderOrder;
      rig.crossMeshA.visible = false;
      rig.crossMeshB.visible = false;
    };

    if (snap.player.hp > 0 && snap.player.silenceTimer > 0) {
      const lift = snap.player.heroId === 'doraemon' && snap.player.doraemonFlightActive ? 0.55 : 0;
      renderStaticLoopVfx('buff_chenmo', '10000080', snap.player.x, snap.player.y, 4.05 + lift, 1.05, false, 8, 0.08);
    }
    if (snap.bot && snap.bot.hp > 0 && snap.bot.silenceTimer > 0) {
      const lift = snap.bot.heroId === 'doraemon' && snap.bot.doraemonFlightActive ? 0.55 : 0;
      renderStaticLoopVfx('buff_chenmo', '10000080', snap.bot.x, snap.bot.y, 4.05 + lift, 1.05, false, 8, 0.08);
    }
    for (let i = 0; i < snap.enemies.length; i++) {
      const en = snap.enemies[i];
      if (en.animState === 'ko') continue;
      if (en.silenceTimer > 0) {
        renderStaticLoopVfx('buff_chenmo', '10000080', en.x, en.y, en.kind === 'slime' ? 2.65 : 3.25, 1.05, false, 8, 0.08);
      }
      if (en.amaterasuTimer > 0) {
        renderStaticLoopVfx('buff_zuozhu6', '10000093', en.x, en.y, 1.45, 0.9, false, 3);
      }
    }

    if (snap.player.hp > 0 && snap.player.amaterasuTimer > 0) {
      renderStaticLoopVfx('buff_zuozhu6', '10000093', snap.player.x, snap.player.y, 1.85, 0.95, false, 3);
    }
    if (snap.bot && snap.bot.hp > 0 && snap.bot.amaterasuTimer > 0) {
      renderStaticLoopVfx('buff_zuozhu6', '10000093', snap.bot.x, snap.bot.y, 1.85, 0.95, false, 3);
    }

    const renderCounterTargetOverhead = (caster: ActorSnapshot | null) => {
      if (!caster || caster.hp <= 0 || caster.sasukeCounterMarkTimer <= 0) return;
      let tx = 0;
      let ty = 0;
      let found = false;
      const isActorTarget = snap.mode === 'pvp';
      if (isActorTarget) {
        const opp = caster.isBot ? snap.player : snap.bot;
        if (opp && opp.hp > 0 && (caster.sasukeCounterTargetId === 0 || opp.id === caster.sasukeCounterTargetId)) {
          tx = opp.x;
          ty = opp.y;
          found = true;
        }
      } else if (!caster.isBot) {
        let target = snap.enemies.find((e) => e.animState !== 'ko' && e.id === caster.sasukeCounterTargetId);
        if (!target) {
          let bestDist = 212;
          for (const en of snap.enemies) {
            if (en.animState === 'ko') continue;
            const d = Math.hypot(en.x - caster.x, en.y - caster.y);
            if (d <= bestDist) {
              bestDist = d;
              target = en;
            }
          }
        }
        if (target) {
          tx = target.x;
          ty = target.y;
          found = true;
        }
      }
      if (!found) return;
      const crestY = isActorTarget ? 4.25 : 3.2;
      const kunaiY = isActorTarget ? 4.45 : 3.4;
      // Dark purple flame wing crest behind the glowing kunai
      renderStaticLoopVfx('buff_zuozhu6', '10000093', tx, ty, crestY, 1.02, false, 7);
      // Glowing white-violet downward kunai above marked enemy
      renderStaticLoopVfx('buff_zuozhu05', '10000093', tx, ty, kunaiY, 1.15, true, 8, 0.06);
    };
    renderCounterTargetOverhead(snap.player);
    renderCounterTargetOverhead(snap.bot);

    for (let i = poolIdx; i < this.skillPool.length; i++) {
      this.skillPool[i].mesh.visible = false;
      this.skillPool[i].crossMeshA.visible = false;
      this.skillPool[i].crossMeshB.visible = false;
    }
  }

  private getDoraemonBarrierTextures(): {
    curtainTex: THREE.Texture;
    floorGlowTex: THREE.Texture;
  } {
    const curtainKey = 'doraemon:barrierCurtain';
    const floorKey = 'doraemon:barrierFloorGlow';
    let curtainTex = this.loadedTextures.get(curtainKey);
    if (!curtainTex) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      const vertGrad = ctx.createLinearGradient(0, 0, 0, c.height);
      vertGrad.addColorStop(0.0, 'rgba(224, 242, 254, 0.92)');
      vertGrad.addColorStop(0.14, 'rgba(56, 189, 248, 0.48)');
      vertGrad.addColorStop(0.52, 'rgba(14, 165, 233, 0.16)');
      vertGrad.addColorStop(0.88, 'rgba(56, 189, 248, 0.34)');
      vertGrad.addColorStop(1.0, 'rgba(186, 230, 253, 0.75)');
      ctx.fillStyle = vertGrad;
      ctx.fillRect(0, 0, c.width, c.height);

      // Subtle vertical laser curtain ribs
      for (let x = 16; x < c.width; x += 16) {
        const rib = ctx.createLinearGradient(x - 3, 0, x + 3, 0);
        rib.addColorStop(0, 'rgba(125, 211, 252, 0)');
        rib.addColorStop(0.5, 'rgba(186, 230, 253, 0.24)');
        rib.addColorStop(1, 'rgba(125, 211, 252, 0)');
        ctx.fillStyle = rib;
        ctx.fillRect(x - 3, 0, 6, c.height);
      }

      // Smooth fade at both ends so curtain blends cleanly into the 3D pylons
      ctx.globalCompositeOperation = 'destination-in';
      const horizMask = ctx.createLinearGradient(0, 0, c.width, 0);
      horizMask.addColorStop(0.0, 'rgba(255,255,255,0)');
      horizMask.addColorStop(0.08, 'rgba(255,255,255,1)');
      horizMask.addColorStop(0.92, 'rgba(255,255,255,1)');
      horizMask.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = horizMask;
      ctx.fillRect(0, 0, c.width, c.height);

      curtainTex = new THREE.CanvasTexture(c);
      curtainTex.colorSpace = THREE.SRGBColorSpace;
      curtainTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      this.loadedTextures.set(curtainKey, curtainTex);
    }

    let floorGlowTex = this.loadedTextures.get(floorKey);
    if (!floorGlowTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      const yGrad = ctx.createLinearGradient(0, 0, 0, c.height);
      yGrad.addColorStop(0.0, 'rgba(56, 189, 248, 0)');
      yGrad.addColorStop(0.28, 'rgba(56, 189, 248, 0.35)');
      yGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.96)');
      yGrad.addColorStop(0.72, 'rgba(56, 189, 248, 0.35)');
      yGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = yGrad;
      ctx.fillRect(0, 0, c.width, c.height);

      ctx.globalCompositeOperation = 'destination-in';
      const xMask = ctx.createLinearGradient(0, 0, c.width, 0);
      xMask.addColorStop(0.0, 'rgba(255,255,255,0)');
      xMask.addColorStop(0.1, 'rgba(255,255,255,1)');
      xMask.addColorStop(0.9, 'rgba(255,255,255,1)');
      xMask.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = xMask;
      ctx.fillRect(0, 0, c.width, c.height);

      floorGlowTex = new THREE.CanvasTexture(c);
      floorGlowTex.colorSpace = THREE.SRGBColorSpace;
      floorGlowTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      this.loadedTextures.set(floorKey, floorGlowTex);
    }

    return { curtainTex, floorGlowTex };
  }

  private createDoraemonPylon(): DoraemonPylon3D {
    const group = new THREE.Group();

    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.spriteBank.getContactShadowTexture(),
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(this.shadowGeo, shadowMat);
    shadow.position.y = 0.02;
    shadow.scale.set(1.05, 1, 1.05);
    shadow.renderOrder = 2;
    group.add(shadow);

    const baseGeo = new THREE.CylinderGeometry(0.28, 0.39, 0.16, 16);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      metalness: 0.78,
      roughness: 0.28,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.08;
    group.add(base);

    const collarGeo = new THREE.TorusGeometry(0.27, 0.045, 10, 24);
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.6,
      metalness: 0.35,
      roughness: 0.22,
    });
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.16;
    group.add(collar);

    const postGeo = new THREE.CylinderGeometry(0.06, 0.105, 1.0, 12);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      metalness: 0.85,
      roughness: 0.18,
    });
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.y = 0.62;
    group.add(post);

    const orbGeo = new THREE.IcosahedronGeometry(0.27, 2);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.3,
      metalness: 0.12,
      roughness: 0.14,
    });
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.y = 1.18;
    group.add(orb);

    const gyroGeo = new THREE.TorusGeometry(0.41, 0.036, 10, 28);
    const gyroMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.7,
      metalness: 0.52,
      roughness: 0.2,
    });
    const gyroRing = new THREE.Mesh(gyroGeo, gyroMat);
    gyroRing.position.y = 1.18;
    group.add(gyroRing);

    return { group, shadow, base, collar, collarMat, post, orb, orbMat, gyroRing, gyroMat };
  }

  private static createDynamicRibbonGeometry(segments: number): THREE.BufferGeometry {
    const vertCount = (segments + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const indices = new Uint16Array(segments * 6);
    for (let i = 0; i < segments; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      const base = i * 6;
      indices[base] = a;
      indices[base + 1] = c;
      indices[base + 2] = b;
      indices[base + 3] = b;
      indices[base + 4] = c;
      indices[base + 5] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    return geo;
  }

  private static updateDynamicLightningRibbon(
    geo: THREE.BufferGeometry,
    segments: number,
    phase: number,
    amp: number,
    halfThick: number,
    vertical: boolean
  ): void {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const x = u - 0.5;
      const env = Math.sin(u * Math.PI);
      const wave =
        (Math.sin(u * 23 + phase) * 0.58 + Math.sin(u * 47 - phase * 1.45) * 0.42) * amp * env;
      const hw = halfThick * (0.55 + 0.45 * env);
      const idx = i * 2;
      if (vertical) {
        pos.setXYZ(idx, x, wave - hw, 0);
        pos.setXYZ(idx + 1, x, wave + hw, 0);
      } else {
        pos.setXYZ(idx, x, 0, wave - hw);
        pos.setXYZ(idx + 1, x, 0, wave + hw);
      }
    }
    pos.needsUpdate = true;
  }

  private getOrCreateDoraemonBarrierRig(index: number): DoraemonBarrier3DRig {
    let rig = this.doraemonBarrierPool[index];
    if (rig) return rig;

    const { curtainTex, floorGlowTex } = this.getDoraemonBarrierTextures();
    const root = new THREE.Group();
    this.vfxGroup.add(root);

    const pylonA = this.createDoraemonPylon();
    const pylonB = this.createDoraemonPylon();
    root.add(pylonA.group);
    root.add(pylonB.group);

    const beamGroup = new THREE.Group();
    root.add(beamGroup);

    const floorGlowMat = new THREE.MeshBasicMaterial({
      map: floorGlowTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.72), floorGlowMat);
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.renderOrder = 3;
    beamGroup.add(floorGlow);

    const curtainMat = new THREE.MeshBasicMaterial({
      map: curtainTex,
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const curtainMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), curtainMat);
    curtainMesh.renderOrder = 4;
    beamGroup.add(curtainMesh);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
    });
    const coreCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 1, 12, 1, true),
      coreMat
    );
    coreCylinder.rotation.z = Math.PI / 2;
    coreCylinder.renderOrder = 5;
    beamGroup.add(coreCylinder);

    const ARC_SEGMENTS = 18;
    const arcGeoA = WorldRenderer.createDynamicRibbonGeometry(ARC_SEGMENTS);
    const arcGeoB = WorldRenderer.createDynamicRibbonGeometry(ARC_SEGMENTS);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const arcMeshA = new THREE.Mesh(arcGeoA, arcMat);
    arcMeshA.renderOrder = 6;
    beamGroup.add(arcMeshA);

    const arcMeshB = new THREE.Mesh(arcGeoB, arcMat);
    arcMeshB.renderOrder = 6;
    beamGroup.add(arcMeshB);

    const beamGeo = new THREE.PlaneGeometry(1, 1);
    const beamMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const beamPlane0 = new THREE.Mesh(beamGeo, beamMat);
    beamPlane0.renderOrder = 5;
    beamGroup.add(beamPlane0);

    const beamPlane1 = new THREE.Mesh(beamGeo, beamMat);
    beamPlane1.rotation.x = Math.PI / 3;
    beamPlane1.renderOrder = 5;
    beamGroup.add(beamPlane1);

    const beamPlane2 = new THREE.Mesh(beamGeo, beamMat);
    beamPlane2.rotation.x = -Math.PI / 3;
    beamPlane2.renderOrder = 5;
    beamGroup.add(beamPlane2);

    rig = {
      root,
      pylonA,
      pylonB,
      beamGroup,
      floorGlow,
      floorGlowMat,
      curtainMesh,
      curtainMat,
      coreCylinder,
      coreMat,
      arcMeshA,
      arcGeoA,
      arcMeshB,
      arcGeoB,
      arcMat,
      beamPlane0,
      beamPlane1,
      beamPlane2,
      beamGeo,
      beamMat,
    };
    this.doraemonBarrierPool[index] = rig;
    return rig;
  }

  private updateDoraemonBarriers(snap: GameWorldSnapshot): void {
    const trapBeamDef = resolveTankAnim('si_lanpangzi021_beam', '10000080');
    let barrierIdx = 0;

    for (let zi = 0; zi < snap.zones.length; zi++) {
      const z = snap.zones[zi];
      if (z.kind !== 'doraemonTrap') continue;
      world2DTo3D(z.x, z.y, this.tmp3D);
      const r3d = z.radius / WORLD_SCALE_K;
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, r3d + 6)) continue;

      const rig = this.getOrCreateDoraemonBarrierRig(barrierIdx++);
      rig.root.visible = true;

      const angle = z.facingAngle ?? 0;
      const dirX = Math.cos(angle);
      const dirZ = Math.sin(angle);
      const halfSpan = r3d * 0.88;

      const ax = this.tmp3D.x - dirX * halfSpan;
      const az = this.tmp3D.z - dirZ * halfSpan;
      const bx = this.tmp3D.x + dirX * halfSpan;
      const bz = this.tmp3D.z + dirZ * halfSpan;
      const ayGround = this.groundHeightAt(ax, az);
      const byGround = this.groundHeightAt(bx, bz);

      const armed = z.detonated;
      const armProg = armed ? 1 : THREE.MathUtils.clamp(1 - z.delay / 0.5, 0, 1);
      const fade = armed ? THREE.MathUtils.clamp(z.life / 0.35, 0, 1) : 1;
      const orbH = armed ? 1.18 : 0.3 + armProg * 0.88;
      const pylonScale = (0.75 + 0.25 * armProg) * fade;

      const updatePylon = (pylon: DoraemonPylon3D, px: number, py: number, pz: number, phaseShift: number) => {
        pylon.group.position.set(px, py, pz);
        pylon.group.scale.setScalar(Math.max(0.01, pylonScale));
        const postH = Math.max(0.18, orbH - 0.14);
        pylon.post.scale.set(1, postH, 1);
        pylon.post.position.y = 0.12 + postH * 0.5;
        pylon.orb.position.y = orbH;
        const orbPulse = 1 + 0.08 * Math.sin(this.simTime * 14 + phaseShift);
        pylon.orb.scale.setScalar(orbPulse);
        pylon.gyroRing.position.y = orbH;
        pylon.gyroRing.rotation.set(0.62, this.simTime * 4.6 + phaseShift, this.simTime * 2.1);

        if (armed) {
          pylon.orbMat.color.setHex(0xbae6fd);
          pylon.orbMat.emissive.setHex(0x38bdf8);
          pylon.orbMat.emissiveIntensity = 2.3 * fade;
          pylon.collarMat.emissive.setHex(0x0284c7);
          pylon.gyroMat.emissive.setHex(0x0ea5e9);
        } else {
          pylon.orbMat.color.setHex(0xfef08a);
          pylon.orbMat.emissive.setHex(0xfacc15);
          pylon.orbMat.emissiveIntensity = 1.6 + 0.6 * Math.sin(this.simTime * 18);
          pylon.collarMat.emissive.setHex(0xca8a04);
          pylon.gyroMat.emissive.setHex(0xfacc15);
        }
      };

      updatePylon(rig.pylonA, ax, ayGround, az, z.id * 0.7);
      updatePylon(rig.pylonB, bx, byGround, bz, z.id * 0.7 + Math.PI * 0.5);

      const dx = bx - ax;
      const dy = byGround + orbH - (ayGround + orbH);
      const dz = bz - az;
      const span3D = Math.max(0.5, Math.hypot(dx, dy, dz));
      const yaw = -Math.atan2(dz, dx);
      const pitchZ = Math.atan2(dy, Math.hypot(dx, dz));

      rig.beamGroup.position.set(
        (ax + bx) * 0.5,
        (ayGround + byGround) * 0.5 + orbH,
        (az + bz) * 0.5
      );
      rig.beamGroup.rotation.order = 'YXZ';
      rig.beamGroup.rotation.set(0, yaw, pitchZ);

      rig.floorGlow.position.set(0, -orbH + 0.06, 0);
      rig.floorGlow.scale.set(span3D + 0.65, armed ? 1.0 : 0.45, 1);
      rig.floorGlowMat.color.setHex(armed ? 0x38bdf8 : 0xfacc15);
      rig.floorGlowMat.opacity = (armed ? 0.78 : 0.55) * fade;

      const curtainH = Math.max(0.15, orbH - 0.1);
      rig.curtainMesh.position.set(0, -curtainH * 0.5, 0);
      rig.curtainMesh.scale.set(span3D, curtainH, 1);
      rig.curtainMat.color.setHex(armed ? 0x7dd3fc : 0xfde047);
      rig.curtainMat.opacity = (armed ? 0.54 + 0.08 * Math.sin(this.simTime * 16) : 0.24) * fade;

      if (!armed) {
        rig.coreCylinder.visible = true;
        rig.coreCylinder.scale.set(0.38, span3D, 0.38);
        rig.coreMat.color.setHex(0xfef08a);
        rig.coreMat.opacity = 0.55 * armProg;
        rig.arcMeshA.visible = false;
        rig.arcMeshB.visible = false;
        rig.beamPlane0.visible = false;
        rig.beamPlane1.visible = false;
        rig.beamPlane2.visible = false;
        continue;
      }

      const corePulse = 0.88 + 0.24 * Math.sin(this.simTime * 22 + z.id);
      rig.coreCylinder.visible = true;
      rig.coreCylinder.scale.set(corePulse, span3D, corePulse);
      rig.coreMat.color.setHex(0xe0f2fe);
      rig.coreMat.opacity = 0.88 * fade;

      rig.arcMeshA.visible = true;
      rig.arcMeshB.visible = true;
      rig.arcMeshA.scale.set(span3D, 1, 1);
      rig.arcMeshB.scale.set(span3D, 1, 1);
      rig.arcMat.opacity = 0.92 * fade;
      const arcPhase = this.simTime * 28 + z.id * 1.9;
      WorldRenderer.updateDynamicLightningRibbon(rig.arcGeoA, 18, arcPhase, 0.24, 0.055, true);
      WorldRenderer.updateDynamicLightningRibbon(rig.arcGeoB, 18, arcPhase + 2.3, 0.24, 0.055, false);

      let hasBeamSprite = false;
      if (trapBeamDef && trapBeamDef.frames.length > 4) {
        const trapAge = Math.max(0, z.maxLife - z.life);
        const rawIdx = Math.floor(trapAge * trapBeamDef.fps);
        const frameIdx =
          rawIdx < 4 ? 4 + rawIdx : 4 + ((rawIdx - 4) % (trapBeamDef.frames.length - 4));
        const frame = trapBeamDef.frames[frameIdx];
        const tex =
          frame && !frame.empty
            ? this.spriteBank.getDoraemonCleanBeamTexture(frame.atlasUrl, trapBeamDef.frames)
            : null;
        if (tex) {
          const texImg = tex.image as {
            naturalWidth?: number;
            naturalHeight?: number;
            width?: number;
            height?: number;
          };
          const imgW = texImg.naturalWidth || texImg.width || 0;
          const imgH = texImg.naturalHeight || texImg.height || 0;
          if (imgW > 0 && imgH > 0) {
            const cxL = frame.w < 260 ? 27 : 33;
            const orbSpanRatio = Math.max(0.45, 1 - (2 * cxL) / frame.w);
            const wM = span3D / orbSpanRatio;
            const hM = frame.h * (wM / frame.w) * 0.62;
            rig.beamMat.map = tex;
            rig.beamMat.opacity = 0.94 * fade;
            setPlaneSubRectUV(rig.beamGeo, frame.sx, frame.sy, frame.w, frame.h, imgW, imgH, false);
            rig.beamPlane0.scale.set(wM, hM, 1);
            rig.beamPlane1.scale.set(wM, hM, 1);
            rig.beamPlane2.scale.set(wM, hM, 1);
            hasBeamSprite = true;
          }
        }
      }
      rig.beamPlane0.visible = hasBeamSprite;
      rig.beamPlane1.visible = hasBeamSprite;
      rig.beamPlane2.visible = hasBeamSprite;
    }

    for (let i = barrierIdx; i < this.doraemonBarrierPool.length; i++) {
      this.doraemonBarrierPool[i].root.visible = false;
    }
  }

  private getDoraemonDoorTextures(): {
    backdropTex: THREE.Texture;
    vortexTex: THREE.Texture;
  } {
    const backdropKey = 'doraemon:doorBackdrop';
    const vortexKey = 'doraemon:doorVortex';
    let backdropTex = this.loadedTextures.get(backdropKey);
    if (!backdropTex) {
      const c = document.createElement('canvas');
      c.width = 192;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const bg = ctx.createRadialGradient(96, 128, 12, 96, 128, 145);
      bg.addColorStop(0.0, '#1e3a8a');
      bg.addColorStop(0.45, '#312e81');
      bg.addColorStop(0.82, '#1e1b4b');
      bg.addColorStop(1.0, '#090d24');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, c.width, c.height);

      for (let i = 0; i < 42; i++) {
        const sx = ((i * 73 + 19) % 172) + 10;
        const sy = ((i * 109 + 31) % 236) + 10;
        const r = i % 5 === 0 ? 2.2 : 1.1;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(224,242,254,0.92)' : 'rgba(125,211,252,0.75)';
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      backdropTex = new THREE.CanvasTexture(c);
      backdropTex.colorSpace = THREE.SRGBColorSpace;
      this.loadedTextures.set(backdropKey, backdropTex);
    }

    let vortexTex = this.loadedTextures.get(vortexKey);
    if (!vortexTex) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const cx = 128;
      const cy = 128;
      const coreGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 124);
      coreGlow.addColorStop(0.0, 'rgba(224, 242, 254, 0.96)');
      coreGlow.addColorStop(0.28, 'rgba(96, 165, 250, 0.72)');
      coreGlow.addColorStop(0.65, 'rgba(99, 102, 241, 0.28)');
      coreGlow.addColorStop(1.0, 'rgba(30, 27, 75, 0)');
      ctx.fillStyle = coreGlow;
      ctx.fillRect(0, 0, c.width, c.height);

      for (let arm = 0; arm < 4; arm++) {
        const baseAng = (arm / 4) * Math.PI * 2;
        ctx.beginPath();
        for (let s = 0; s <= 40; s++) {
          const t = s / 40;
          const r = 8 + t * 108;
          const a = baseAng + t * Math.PI * 2.25;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = arm % 2 === 0 ? 'rgba(186, 230, 253, 0.85)' : 'rgba(129, 140, 248, 0.7)';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      vortexTex = new THREE.CanvasTexture(c);
      vortexTex.colorSpace = THREE.SRGBColorSpace;
      this.loadedTextures.set(vortexKey, vortexTex);
    }

    return { backdropTex, vortexTex };
  }

  private getOrCreateDoraemonDoorRig(index: number): DoraemonDoor3DRig {
    let rig = this.doraemonDoorPool[index];
    if (rig) return rig;

    const { backdropTex, vortexTex } = this.getDoraemonDoorTextures();
    const root = new THREE.Group();
    this.vfxGroup.add(root);

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0.18,
      transparent: true,
      opacity: 1,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.8,
      roughness: 0.16,
      metalness: 0.25,
      transparent: true,
      opacity: 1,
    });

    const jambGeo = new THREE.BoxGeometry(0.24, 3.05, 0.26);
    const jambL = new THREE.Mesh(jambGeo, frameMat);
    jambL.position.set(-1.04, 1.525, 0);
    jambL.castShadow = true;
    root.add(jambL);

    const jambR = new THREE.Mesh(jambGeo, frameMat);
    jambR.position.set(1.04, 1.525, 0);
    jambR.castShadow = true;
    root.add(jambR);

    const footGeo = new THREE.BoxGeometry(0.42, 0.22, 0.42);
    const footL = new THREE.Mesh(footGeo, trimMat);
    footL.position.set(-1.04, 0.11, 0);
    root.add(footL);

    const footR = new THREE.Mesh(footGeo, trimMat);
    footR.position.set(1.04, 0.11, 0);
    root.add(footR);

    const lintelMain = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.26, 0.32), frameMat);
    lintelMain.position.set(0, 3.08, 0);
    lintelMain.castShadow = true;
    root.add(lintelMain);

    const lintelCrown = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.11, 0.36), trimMat);
    lintelCrown.position.set(0, 3.24, 0);
    root.add(lintelCrown);

    const sillBar = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.1, 0.32), trimMat);
    sillBar.position.set(0, 0.05, 0);
    root.add(sillBar);

    const portalBackdropMat = new THREE.MeshBasicMaterial({
      map: backdropTex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const portalBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 2.86), portalBackdropMat);
    portalBackdrop.position.set(0, 1.52, -0.02);
    portalBackdrop.renderOrder = 3;
    root.add(portalBackdrop);

    const portalMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const portalMesh = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), portalMat);
    portalMesh.position.set(0, 1.52, 0.03);
    portalMesh.renderOrder = 5;
    root.add(portalMesh);

    const portalGlowMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const portalGlowMesh = new THREE.Mesh(new THREE.CircleGeometry(0.62, 28), portalGlowMat);
    portalGlowMesh.position.set(0, 1.52, 0.06);
    portalGlowMesh.renderOrder = 5;
    root.add(portalGlowMesh);

    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.92, 1.52, 0.08);
    root.add(doorPivot);

    const doorLeafMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
    });
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.82, 2.82, 0.09), doorLeafMat);
    doorLeaf.position.set(0.91, 0, 0);
    doorLeaf.castShadow = true;
    doorPivot.add(doorLeaf);

    const doorPanelMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.2,
      transparent: true,
      opacity: 0.95,
    });
    const panelTop = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.02, 0.13), doorPanelMat);
    panelTop.position.set(0.91, 0.66, 0);
    doorPivot.add(panelTop);

    const panelBot = new THREE.Mesh(new THREE.BoxGeometry(1.28, 1.02, 0.13), doorPanelMat);
    panelBot.position.set(0.91, -0.66, 0);
    doorPivot.add(panelBot);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), trimMat);
    knob.position.set(1.62, -0.04, 0.08);
    doorPivot.add(knob);

    const thresholdMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const threshold = new THREE.Mesh(new THREE.CircleGeometry(1.25, 28), thresholdMat);
    threshold.rotation.x = -Math.PI / 2;
    threshold.position.set(0, 0.03, 0.18);
    threshold.renderOrder = 2;
    root.add(threshold);

    rig = {
      root,
      frameMat,
      trimMat,
      doorPivot,
      doorLeafMat,
      doorPanelMat,
      portalBackdropMat,
      portalMesh,
      portalMat,
      portalGlowMesh,
      portalGlowMat,
      thresholdMat,
    };
    this.doraemonDoorPool[index] = rig;
    return rig;
  }

  private updateDoraemonDoors(snap: GameWorldSnapshot, camYaw: number): void {
    let doorIdx = 0;
    const activePortals: Array<{ x: number; y: number }> = [];

    const placeDoor = (
      x2d: number,
      y2d: number,
      age: number,
      life: number,
      scaleMult: number,
      backOffsetM = 0
    ) => {
      world2DTo3D(x2d, y2d, this.tmp3D);
      const px = this.tmp3D.x + Math.sin(camYaw) * backOffsetM;
      const pz = this.tmp3D.z - Math.cos(camYaw) * backOffsetM;
      if (!this.isInScene(px, this.camFocusPos.y, pz, 10)) return;
      const groundY = this.groundHeightAt(px, pz);
      const rig = this.getOrCreateDoraemonDoorRig(doorIdx++);

      const popIn = THREE.MathUtils.clamp(age / 0.18, 0.15, 1);
      const fadeOut = THREE.MathUtils.clamp(life / 0.3, 0, 1);
      const alpha = fadeOut;
      const swingProg = THREE.MathUtils.clamp(age / 0.24, 0, 1);
      const easedSwing = 1 - Math.pow(1 - swingProg, 2.2);

      rig.root.visible = true;
      rig.root.position.set(px, groundY + 0.04 * Math.sin(this.simTime * 3.4), pz);
      rig.root.rotation.set(0, -camYaw + 0.24, 0);
      rig.root.scale.setScalar(scaleMult * (0.55 + 0.45 * popIn));

      rig.doorPivot.rotation.y = -easedSwing * 2.15;
      rig.portalMesh.rotation.z = this.simTime * 2.2;
      rig.portalGlowMesh.rotation.z = -this.simTime * 3.6;

      rig.frameMat.opacity = alpha;
      rig.trimMat.opacity = alpha;
      rig.doorLeafMat.opacity = 0.92 * alpha;
      rig.doorPanelMat.opacity = 0.95 * alpha;
      rig.portalBackdropMat.opacity = 0.96 * alpha;
      rig.portalMat.opacity = (0.82 + 0.14 * Math.sin(this.simTime * 8)) * alpha;
      rig.portalGlowMat.opacity = (0.64 + 0.16 * Math.cos(this.simTime * 11)) * alpha;
      rig.thresholdMat.opacity = (0.38 + 0.12 * Math.sin(this.simTime * 7)) * alpha;
    };

    for (let i = 0; i < snap.zones.length; i++) {
      const z = snap.zones[i];
      if (z.kind !== 'doraemonPortal') continue;
      activePortals.push({ x: z.x, y: z.y });
      const age = Math.max(0, z.maxLife - z.life);
      placeDoor(z.x, z.y, age, z.life, 1.42, 0);
    }

    for (let i = 0; i < snap.spriteEffects.length; i++) {
      const fx = snap.spriteEffects[i];
      if (fx.tankId !== '10000080' || fx.anim !== 'si_lanpangzi01') continue;
      let overlapsZone = false;
      for (let k = 0; k < activePortals.length; k++) {
        if (Math.hypot(fx.x - activePortals[k].x, fx.y - activePortals[k].y) < 12) {
          overlapsZone = true;
          break;
        }
      }
      if (overlapsZone) continue;
      const lifeRemaining = Math.max(0, 1.0 - fx.elapsed);
      placeDoor(fx.x, fx.y, fx.elapsed, lifeRemaining, 1.32, 1.2);
    }

    for (let i = doorIdx; i < this.doraemonDoorPool.length; i++) {
      this.doraemonDoorPool[i].root.visible = false;
    }
  }

  private getNarutoRasenganTexture(): THREE.Texture {
    const key = 'naruto:rasenganSwirl';
    let tex = this.loadedTextures.get(key);
    if (tex) return tex;

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const cx = 128;
    const cy = 128;

    const radGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 122);
    radGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.98)');
    radGrad.addColorStop(0.32, 'rgba(186, 230, 253, 0.84)');
    radGrad.addColorStop(0.7, 'rgba(56, 189, 248, 0.35)');
    radGrad.addColorStop(1.0, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, c.width, c.height);

    for (let band = 0; band < 5; band++) {
      const a0 = (band / 5) * Math.PI * 2;
      ctx.beginPath();
      for (let s = 0; s <= 32; s++) {
        const t = s / 32;
        const r = 16 + t * 102;
        const a = a0 + t * Math.PI * 2.4;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = band % 2 === 0 ? 'rgba(240, 249, 255, 0.9)' : 'rgba(56, 189, 248, 0.82)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.loadedTextures.set(key, tex);
    return tex;
  }

  private getOrCreateNarutoRasenganRig(index: number): NarutoRasengan3DRig {
    let rig = this.narutoRasenganPool[index];
    if (rig) return rig;

    const swirlTex = this.getNarutoRasenganTexture();
    const root = new THREE.Group();
    this.vfxGroup.add(root);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), coreMat);
    coreMesh.renderOrder = 6;
    root.add(coreMesh);

    const shellMat = new THREE.MeshBasicMaterial({
      map: swirlTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const shellMesh = new THREE.Mesh(new THREE.SphereGeometry(0.78, 22, 16), shellMat);
    shellMesh.renderOrder = 6;
    root.add(shellMesh);

    const outerSwirlMat = new THREE.MeshBasicMaterial({
      map: swirlTex,
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const outerSwirlMesh = new THREE.Mesh(new THREE.SphereGeometry(0.98, 22, 16), outerSwirlMat);
    outerSwirlMesh.renderOrder = 6;
    root.add(outerSwirlMesh);

    const orbitRingAMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const orbitRingA = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.045, 10, 40), orbitRingAMat);
    orbitRingA.renderOrder = 6;
    root.add(orbitRingA);

    const orbitRingBMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const orbitRingB = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.038, 10, 40), orbitRingBMat);
    orbitRingB.renderOrder = 6;
    root.add(orbitRingB);

    const shockMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const shockTorus = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.08, 10, 44), shockMat);
    shockTorus.rotation.x = Math.PI / 2;
    shockTorus.renderOrder = 5;
    root.add(shockTorus);

    rig = {
      root,
      coreMesh,
      coreMat,
      shellMesh,
      shellMat,
      outerSwirlMesh,
      outerSwirlMat,
      orbitRingA,
      orbitRingAMat,
      orbitRingB,
      orbitRingBMat,
      shockTorus,
      shockMat,
    };
    this.narutoRasenganPool[index] = rig;
    return rig;
  }

  private updateNarutoRasengans(snap: GameWorldSnapshot): void {
    let idx = 0;

    for (let i = 0; i < snap.spriteEffects.length; i++) {
      const fx = snap.spriteEffects[i];
      if (fx.tankId !== '10000044') continue;
      const isDash = fx.anim === 'buff_xuanwo_r01';
      const isImpact = fx.anim === 'skill_xuanwo_r01';
      if (!isDash && !isImpact) continue;

      world2DTo3D(fx.x, fx.y, this.tmp3D);
      const ahead = isDash ? 1.55 : 0;
      const px = this.tmp3D.x + Math.cos(fx.angle) * ahead;
      const pz = this.tmp3D.z + Math.sin(fx.angle) * ahead;
      if (!this.isInScene(px, this.camFocusPos.y, pz, 10)) continue;

      const groundY = this.groundHeightAt(px, pz);
      const rig = this.getOrCreateNarutoRasenganRig(idx++);
      rig.root.visible = true;
      rig.root.position.set(px, groundY + 1.9, pz);

      const spin = this.simTime * 16;
      rig.shellMesh.rotation.set(spin * 0.7, spin, spin * 0.45);
      rig.outerSwirlMesh.rotation.set(-spin * 0.6, -spin * 1.15, spin * 0.5);
      rig.orbitRingA.rotation.set(0.75 + spin * 0.5, spin * 0.9, 0.35);
      rig.orbitRingB.rotation.set(-0.85, -spin * 1.15, 0.6 + spin * 0.4);

      if (isDash) {
        const pulse = 1.05 + 0.14 * Math.sin(this.simTime * 28);
        rig.root.scale.setScalar(pulse);
        rig.coreMat.opacity = 0.96;
        rig.shellMat.opacity = 0.85;
        rig.outerSwirlMat.opacity = 0.58;
        rig.orbitRingAMat.opacity = 0.92;
        rig.orbitRingBMat.opacity = 0.75;
        rig.shockTorus.visible = false;
      } else {
        const prog = THREE.MathUtils.clamp(fx.elapsed / 0.46, 0, 1);
        const fade = Math.pow(Math.max(0, 1 - prog), 1.15);
        const sphereScale = 0.9 + prog * 1.55;
        rig.root.scale.setScalar(sphereScale);
        rig.coreMat.opacity = 0.95 * fade;
        rig.shellMat.opacity = 0.88 * fade;
        rig.outerSwirlMat.opacity = 0.66 * fade;
        rig.orbitRingAMat.opacity = 0.9 * fade;
        rig.orbitRingBMat.opacity = 0.82 * fade;

        rig.shockTorus.visible = true;
        rig.shockTorus.position.set(0, -1.62 / sphereScale, 0);
        rig.shockTorus.scale.setScalar((1.05 + prog * 2.3) / sphereScale);
        rig.shockMat.opacity = 0.88 * fade;
      }
    }

    for (let i = idx; i < this.narutoRasenganPool.length; i++) {
      this.narutoRasenganPool[i].root.visible = false;
    }
  }

  private updateParticles(snap: GameWorldSnapshot): void {
    const particles = snap.particles;
    let count = 0;

    for (let i = 0; i < particles.length && count < MAX_PARTICLES; i++) {
      const pt = particles[i];
      const ratio = pt.maxLife > 0 ? Math.max(0, pt.life / pt.maxLife) : 0;
      if (ratio <= 0.01) continue;

      world2DTo3D(pt.x, pt.y, this.tmp3D);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 10)) {
        continue;
      }

      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);
      const size3D = Math.max(0.14, ((pt.size * 2.2) / WORLD_SCALE_K) * (0.4 + ratio * 0.6));

      this.tmpVec3A.set(this.tmp3D.x, groundY + 0.72, this.tmp3D.z);
      this.tmpScale.set(size3D, size3D, 1);
      this.tmpMat4.compose(this.tmpVec3A, this.camera.quaternion, this.tmpScale);
      this.particleInstMesh.setMatrixAt(count, this.tmpMat4);

      const fade = THREE.MathUtils.clamp(pt.alpha * ratio * (pt.glow ? 0.72 : 0.56), 0, 0.78);
      this.tmpColor.set(pt.color || '#ffffff').multiplyScalar(fade);
      this.particleInstMesh.setColorAt(count, this.tmpColor);
      count++;
    }

    this.particleInstMesh.count = count;
    if (count > 0) {
      this.particleInstMesh.instanceMatrix.needsUpdate = true;
      if (this.particleInstMesh.instanceColor) {
        this.particleInstMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private updateFloatingTexts(snap: GameWorldSnapshot): void {
    const texts = snap.floatingTexts;
    let poolIdx = 0;

    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      if (ft.life <= 0 || ft.maxLife <= 0) continue;

      world2DTo3D(ft.x, ft.y, this.tmp3D);
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, 10)) {
        continue;
      }

      let rig = this.floatTextPool[poolIdx];
      if (!rig) {
        const material = new THREE.SpriteMaterial({
          map: this.spriteBank.getFallbackTexture(),
          transparent: true,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        });
        const sprite = new THREE.Sprite(material);
        sprite.renderOrder = 8;
        this.vfxGroup.add(sprite);
        rig = { sprite, material };
        this.floatTextPool[poolIdx] = rig;
      }
      poolIdx++;

      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);
      const entry = this.spriteBank.getFloatingTextTexture(ft.text, ft.color);
      const ratio = THREE.MathUtils.clamp(ft.life / ft.maxLife, 0, 1);
      const riseY = (1 - ratio) * 1.45;
      const heightM = 0.9 * ft.scale;

      rig.material.map = entry.texture;
      rig.material.opacity = Math.min(1, ratio * 1.5);
      rig.sprite.visible = true;
      rig.sprite.position.set(this.tmp3D.x, groundY + 3.45 + riseY, this.tmp3D.z);
      rig.sprite.scale.set(heightM * entry.aspect, heightM, 1);
    }

    for (let i = poolIdx; i < this.floatTextPool.length; i++) {
      this.floatTextPool[i].sprite.visible = false;
    }
  }

  private updateCameraRig(snap: GameWorldSnapshot, dt: number): void {
    const preset = CAMERA_PRESETS[this.cameraPreset];
    const activeYaw = this.getActiveCamYaw();
    const baseHoriz = Math.hypot(preset.offsetX, preset.offsetZ);
    const baseDist = Math.hypot(baseHoriz, preset.offsetY);
    const basePitch = Math.atan2(preset.offsetY, baseHoriz);
    const pitchOffsetRad = this.graphicsSettings.unlockYAxis
      ? THREE.MathUtils.degToRad(this.unlockedPitchOffsetDeg)
      : 0;
    const pitch = THREE.MathUtils.clamp(
      basePitch + pitchOffsetRad,
      THREE.MathUtils.degToRad(18),
      THREE.MathUtils.degToRad(78)
    );
    const horizDist = baseDist * Math.cos(pitch);
    const azimuth = -activeYaw;
    const effOffsetX = horizDist * Math.sin(azimuth);
    const effOffsetY = baseDist * Math.sin(pitch);
    const effOffsetZ = horizDist * Math.cos(azimuth);

    world2DTo3D(snap.player.x, snap.player.y, this.tmp3D);
    const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);

    // Subtle look-ahead along aim vector (capped at ~1.15m)
    const aimDx3D = (snap.mouseWorldX - snap.player.x) / WORLD_SCALE_K;
    const aimDz3D = (snap.mouseWorldY - snap.player.y) / WORLD_SCALE_K;
    const aimLen = Math.hypot(aimDx3D, aimDz3D);
    const leadMax = 1.15;
    const leadScale = aimLen > 0.01 ? Math.min(leadMax, aimLen * 0.16) / aimLen : 0;

    const gear5LiftRatio = snap.player.luffyGear5Active
      ? THREE.MathUtils.clamp(snap.player.luffyGear5LiftMeters / 6.4, 0, 1)
      : 0;
    const effZoom = this.zoomScale * (1 + 0.72 * gear5LiftRatio);

    const targetX = this.tmp3D.x + aimDx3D * leadScale;
    const targetY = groundY + 1.05 + snap.player.luffyGear5LiftMeters * 0.44;
    const targetZ = this.tmp3D.z + aimDz3D * leadScale;

    if (!this.camInitialized) {
      this.camFocusPos.set(targetX, targetY, targetZ);
      this.camLookTarget.set(targetX, targetY, targetZ);
      this.camCurrentPos.set(
        targetX + effOffsetX * effZoom,
        targetY + effOffsetY * effZoom,
        targetZ + effOffsetZ * effZoom
      );
      this.camInitialized = true;
    } else {
      this.camFocusPos.x = THREE.MathUtils.damp(this.camFocusPos.x, targetX, 10, dt);
      this.camFocusPos.y = THREE.MathUtils.damp(this.camFocusPos.y, targetY, 8, dt);
      this.camFocusPos.z = THREE.MathUtils.damp(this.camFocusPos.z, targetZ, 10, dt);
    }

    const desiredCamX = this.camFocusPos.x + effOffsetX * effZoom;
    const desiredCamY = this.camFocusPos.y + effOffsetY * effZoom;
    const desiredCamZ = this.camFocusPos.z + effOffsetZ * effZoom;

    this.camCurrentPos.x = THREE.MathUtils.damp(this.camCurrentPos.x, desiredCamX, 9, dt);
    this.camCurrentPos.y = THREE.MathUtils.damp(this.camCurrentPos.y, desiredCamY, 9, dt);
    this.camCurrentPos.z = THREE.MathUtils.damp(this.camCurrentPos.z, desiredCamZ, 9, dt);

    const shakeMag = snap.shakeTrauma * snap.shakeTrauma * 0.45;
    this.shakeOffsetX = (Math.random() * 2 - 1) * shakeMag;
    this.shakeOffsetZ = (Math.random() * 2 - 1) * shakeMag;

    this.camera.position.set(
      this.camCurrentPos.x + this.shakeOffsetX,
      this.camCurrentPos.y,
      this.camCurrentPos.z + this.shakeOffsetZ
    );
    this.camLookTarget.set(
      this.camFocusPos.x + this.shakeOffsetX * 0.5,
      this.camFocusPos.y,
      this.camFocusPos.z + this.shakeOffsetZ * 0.5
    );
    this.camera.lookAt(this.camLookTarget);
    this.camera.updateMatrixWorld(true);

    // Sync far plane & fog smoothly with renderDistanceMeters
    const camDist = this.camera.position.distanceTo(this.camFocusPos);
    const maxDist = this.graphicsSettings.renderDistanceMeters;
    const desiredFar = Math.max(140, camDist + maxDist + 48);
    if (Math.abs(this.camera.far - desiredFar) > 0.5) {
      this.camera.far = desiredFar;
      this.camera.updateProjectionMatrix();
    }
    this.fog.density = Math.max(this.baseFogDensity, 0.45 / (camDist + maxDist * 1.4));

    // Update camera frustum for dynamic entities
    this.projScreenMatrix.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse
    );
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    // Follow player with tight directional shadow frustum; throttle shadow-map passes on 'low' quality
    if (this.graphicsSettings.shadows !== 'off' && !this.isSoftwareGl) {
      const movedShadowDist = Math.hypot(
        this.tmp3D.x - this.lastShadowSnapX,
        this.tmp3D.z - this.lastShadowSnapZ
      );
      if (this.graphicsSettings.shadows === 'high' || (this.frameCounter & 1) === 0 || movedShadowDist > 1.5) {
        this.lastShadowSnapX = this.tmp3D.x;
        this.lastShadowSnapZ = this.tmp3D.z;
        this.sunLight.position.set(this.tmp3D.x + 22, groundY + 38, this.tmp3D.z + 18);
        this.sunLight.target.position.set(this.tmp3D.x, groundY, this.tmp3D.z);
        this.sunLight.target.updateMatrixWorld();
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
  }

  /**
   * Raycast chuột xuống plane ngang tại độ cao chân người chơi mỗi frame.
   */
  private syncAimPoint(): void {
    const engine = this.engineRef;
    if (!engine || !this.hasPointer) return;

    const snap = engine.getSnapshot();
    if (snap.phase !== 'playing') {
      this.aimCursorMesh.visible = false;
      return;
    }

    world2DTo3D(snap.player.x, snap.player.y, this.tmp3D);
    const playerGroundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);

    this.aimPlane.set(UP_VECTOR, -playerGroundY);
    this.aimRaycaster.setFromCamera(this.mouseNDC, this.camera);
    if (this.aimRaycaster.ray.intersectPlane(this.aimPlane, this.aimHitVec)) {
      world3DTo2D(this.aimHitVec.x, this.aimHitVec.z, this.tmp2D);
      engine.setAimPoint(this.tmp2D.x, this.tmp2D.y);
    }
    // Liên Quân Mobile targeting: permanent mouse reticle is hidden; indicators appear only when holding a skill.
    this.aimCursorMesh.visible = false;
  }

  private updateSkillIndicator(aim: Readonly<SkillAimState>, heroId: HeroId): void {
    this.targetedEnemyIdSet.clear();
    if (!aim.active) {
      this.skillIndicator.sync(aim, WORLD_SCALE_K, 0, 0, 0, 0, 0, 0, this.simTime, heroId);
      return;
    }
    for (let i = 0; i < aim.targetedEnemyIds.length; i++) {
      this.targetedEnemyIdSet.add(aim.targetedEnemyIds[i]);
    }
    world2DTo3D(aim.originX, aim.originY, this.tmp3D);
    const originGroundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);
    world2DTo3D(aim.targetX, aim.targetY, this.tmp3DTarget);
    const targetGroundY = this.resolveWalkableGroundY(this.tmp3DTarget.x, this.tmp3DTarget.z);
    this.skillIndicator.sync(
      aim,
      WORLD_SCALE_K,
      this.tmp3D.x,
      this.tmp3D.z,
      originGroundY,
      this.tmp3DTarget.x,
      this.tmp3DTarget.z,
      targetGroundY,
      this.simTime,
      heroId
    );
  }

  private updatePlayerBasicAttackRing(
    player: ActorSnapshot,
    phase: GameWorldSnapshot['phase'],
    aimActive: boolean
  ): void {
    const visible =
      phase === 'playing' &&
      !player.isBot &&
      player.hp > 0 &&
      !player.kakashiVanishActive &&
      player.basicAttackRange > 0 &&
      player.basicAttackRingAlpha > 0.01;
    this.playerBasicAttackRing.visible = visible;

    if (typeof document !== 'undefined') {
      const nextVis = visible ? '1' : '0';
      if (document.body.dataset.basicAttackRingVisible !== nextVis) {
        document.body.dataset.basicAttackRingVisible = nextVis;
      }
      const nextVal = visible ? String(Math.round(player.basicAttackRange)) : '0';
      if (document.body.dataset.basicAttackRange !== nextVal) {
        document.body.dataset.basicAttackRange = nextVal;
      }
    }

    if (!visible) return;

    world2DTo3D(player.x, player.y, this.tmp3D);
    const groundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);
    const r3d = Math.max(0.5, player.basicAttackRange / WORLD_SCALE_K);
    this.playerBasicAttackRing.position.set(this.tmp3D.x, groundY + 0.048, this.tmp3D.z);
    this.playerBasicAttackRing.scale.set(r3d, 1, r3d);
    this.playerBasicAttackRingMat.opacity = (aimActive ? 0.16 : 0.36) * player.basicAttackRingAlpha;
  }

  private ensureAttackZoneConeGeometry(coneDeg: number): void {
    const safeDeg = Math.max(8, Math.min(350, Math.round(coneDeg)));
    if (this.attackZoneConeDeg === safeDeg) return;
    this.attackZoneConeDeg = safeDeg;

    const segments = 28;
    const halfRad = THREE.MathUtils.degToRad(safeDeg * 0.5);
    const fillVerts = new Float32Array((segments + 2) * 3);
    fillVerts[0] = 0;
    fillVerts[1] = 0;
    fillVerts[2] = 0;
    for (let i = 0; i <= segments; i++) {
      const a = -halfRad + (i / segments) * halfRad * 2;
      const idx = (i + 1) * 3;
      fillVerts[idx] = Math.cos(a);
      fillVerts[idx + 1] = 0;
      fillVerts[idx + 2] = Math.sin(a);
    }
    const indices = new Uint16Array(segments * 3);
    for (let i = 0; i < segments; i++) {
      indices[i * 3] = 0;
      indices[i * 3 + 1] = i + 1;
      indices[i * 3 + 2] = i + 2;
    }
    const nextFill = new THREE.BufferGeometry();
    nextFill.setAttribute('position', new THREE.BufferAttribute(fillVerts, 3));
    nextFill.setIndex(new THREE.BufferAttribute(indices, 1));

    const outlineVerts = new Float32Array((segments + 2) * 3);
    outlineVerts.set(fillVerts);
    const nextOutline = new THREE.BufferGeometry();
    nextOutline.setAttribute('position', new THREE.BufferAttribute(outlineVerts, 3));

    this.attackZoneConeMesh.geometry.dispose();
    this.attackZoneConeMesh.geometry = nextFill;
    this.attackZoneConeOutline.geometry.dispose();
    this.attackZoneConeOutline.geometry = nextOutline;
  }

  private updateAttackZoneDebug(
    player: ActorSnapshot,
    phase: GameWorldSnapshot['phase']
  ): void {
    if (typeof document !== 'undefined') {
      const dbgFlag = this.attackZoneDebugEnabled ? '1' : '0';
      if (document.body.dataset.attackZoneDebug !== dbgFlag) {
        document.body.dataset.attackZoneDebug = dbgFlag;
      }
      if (document.body.dataset.heroArchetype !== player.basicAttackArchetype) {
        document.body.dataset.heroArchetype = player.basicAttackArchetype;
      }
    }

    const visible = this.attackZoneDebugEnabled && phase === 'playing' && !player.isBot && player.hp > 0;
    this.attackZoneDebugGroup.visible = visible;
    if (!visible) return;

    world2DTo3D(player.x, player.y, this.tmp3D);
    const groundY = this.resolveWalkableGroundY(this.tmp3D.x, this.tmp3D.z);
    const range3d = Math.max(0.5, player.basicAttackRange / WORLD_SCALE_K);
    const dashRange3d =
      player.basicAttackDashRange > 0
        ? (player.basicAttackRange + player.basicAttackDashRange) / WORLD_SCALE_K
        : 0;
    const rotY = aimAngleToThreeRotY(player.facingAngle);

    this.attackZoneDebugGroup.position.set(this.tmp3D.x, groundY + 0.06, this.tmp3D.z);
    this.attackZoneRangeRing.scale.set(range3d, 1, range3d);

    if (dashRange3d > range3d) {
      this.attackZoneDashRing.visible = true;
      this.attackZoneDashRing.scale.set(dashRange3d, 1, dashRange3d);
    } else {
      this.attackZoneDashRing.visible = false;
    }

    if (player.basicAttackType === 'cone') {
      this.ensureAttackZoneConeGeometry(player.basicAttackConeDeg || 90);
      this.attackZoneConeMesh.visible = true;
      this.attackZoneConeOutline.visible = true;
      this.attackZoneConeMesh.scale.set(range3d, 1, range3d);
      this.attackZoneConeOutline.scale.set(range3d, 1, range3d);
      this.attackZoneConeMesh.rotation.set(0, rotY, 0);
      this.attackZoneConeOutline.rotation.set(0, rotY, 0);
      this.attackZoneProjMesh.visible = false;
      this.attackZoneProjOutline.visible = false;
    } else {
      const width3d = Math.max(0.25, player.basicAttackWidth / WORLD_SCALE_K);
      this.attackZoneConeMesh.visible = false;
      this.attackZoneConeOutline.visible = false;
      this.attackZoneProjMesh.visible = true;
      this.attackZoneProjOutline.visible = true;
      this.attackZoneProjMesh.scale.set(range3d, 1, width3d);
      this.attackZoneProjOutline.scale.set(range3d, 1, width3d);
      this.attackZoneProjMesh.rotation.set(0, rotY, 0);
      this.attackZoneProjOutline.rotation.set(0, rotY, 0);
    }
  }

  public renderFrameFromEngine(engine: GameEngine, dt: number): void {
    if (this.disposed) return;
    this.engineRef = engine;
    this.frameCounter++;
    const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);
    this.simTime += clampedDt;

    this.syncAimPoint();
    const snap = engine.getSnapshot();
    if (!this.preloadedHeroIds.has(snap.player.heroId)) {
      this.preloadedHeroIds.add(snap.player.heroId);
      void this.spriteBank.preloadHero(snap.player.heroId, snap.player.zoroSkin);
    }
    if (snap.bot && !this.preloadedHeroIds.has(snap.bot.heroId)) {
      this.preloadedHeroIds.add(snap.bot.heroId);
      void this.spriteBank.preloadHero(snap.bot.heroId, snap.bot.zoroSkin);
    }
    const aimKey = snap.skillAim.active
      ? `${snap.skillAim.slot}|${snap.skillAim.isCanceled ? 1 : 0}|${Math.round(snap.skillAim.aimAngle * 10)}|${Math.round(snap.skillAim.targetX)}|${Math.round(snap.skillAim.targetY)}`
      : '';
    let playerZoneCount = 0;
    for (let i = 0; i < snap.zones.length; i++) {
      if (shouldRenderZoneRangeRing(snap.zones[i].owner)) playerZoneCount++;
    }
    const ringKey =
      snap.castRings.length > 0 || playerZoneCount > 0
        ? `${snap.castRings.length}:${snap.castRings[0] ? Math.round(snap.castRings[0].opacity * 10) : 0}:${playerZoneCount}`
        : '';
    const basicRingKey =
      snap.player.basicAttackRingAlpha > 0.01
        ? `${Math.round(snap.player.basicAttackRange)}:${Math.round(snap.player.basicAttackRingAlpha * 10)}`
        : '0';
    const g5Key = snap.player.luffyGear5Active
      ? `g5:${snap.player.luffyGear5Phase}:${snap.luffyGear5Craters.length}`
      : snap.luffyGear5Craters.length > 0
        ? `c:${snap.luffyGear5Craters.length}`
        : '';
    this.lastRenderedStateKey = `${snap.phase}|${snap.player.heroId}|${basicRingKey}|${this.attackZoneDebugEnabled ? 1 : 0}|${snap.bot?.heroId ?? ''}|${aimKey}|${ringKey}|${g5Key}`;
    const camYaw = this.getActiveCamYaw();

    this.updateCameraRig(snap, clampedDt);
    this.updatePlayerBasicAttackRing(snap.player, snap.phase, snap.skillAim.active);
    this.updateAttackZoneDebug(snap.player, snap.phase);
    this.updateSkillIndicator(snap.skillAim, snap.player.heroId);
    this.skillRangeRings.sync(
      snap.castRings,
      WORLD_SCALE_K,
      world2DTo3D,
      this.resolveGroundYBound,
      this.simTime
    );

    this.updateActorRig(this.playerRig, snap.player, camYaw, Boolean(snap.bot), false);
    const botTargeted = Boolean(snap.bot && this.targetedEnemyIdSet.has(snap.bot.id));
    this.updateActorRig(this.botRig, snap.bot, camYaw, true, botTargeted);
    this.updateLuffyGear5Actors(snap);
    this.updateLuffyGear5Craters(snap);
    this.updateSasukeDecoys(snap, camYaw);
    this.updateNarutoClones(snap, camYaw);
    this.updateKakashiWoodDecoys(snap);
    this.updateEnemies(snap.enemies, this.targetedEnemyIdSet);
    this.updateChests(snap);
    this.updateProjectiles(snap);
    this.updateSlashes(snap);
    this.updateAfterImages(snap, camYaw);
    this.updateZones(snap);
    this.updateDoraemonBarriers(snap);
    this.updateDoraemonDoors(snap, camYaw);
    this.updateNarutoRasengans(snap);
    this.updateSpriteEffects(snap);
    this.atlasFxRenderer.update(
      snap.atlasFx,
      this.camera,
      (url) => this.spriteBank.getVfxAtlasTexture(url),
      this.spriteBank.getFallbackTexture(),
      world2DTo3D,
      this.resolveGroundYBound,
      (x, y, z, r) => this.isInScene(x, y, z, r)
    );
    this.updateParticles(snap);
    this.updateFloatingTexts(snap);

    this.activeVfxCount =
      snap.spriteEffects.length +
      snap.atlasFx.length +
      snap.projectiles.length +
      snap.slashes.length +
      snap.zones.length +
      snap.luffyGear5Craters.length +
      this.debugStressVfxCount;

    const tRenderStart = performance.now();
    this.renderer.render(this.scene, this.camera);
    this.lastRenderMs = performance.now() - tRenderStart;
    this.lastDrawCalls = this.renderer.info.render.calls;
    this.lastTriangles = this.renderer.info.render.triangles;

    const nowWallMs = performance.now();
    if (this.lastWallMs > 0) {
      const wallDt = Math.max(0.0001, (nowWallMs - this.lastWallMs) / 1000);
      this.fpsAccumTime += wallDt;
      this.fpsAccumFrames++;
      if (this.fpsAccumTime >= 0.4) {
        this.currentFps = this.fpsAccumFrames / this.fpsAccumTime;
        this.fpsAccumTime = 0;
        this.fpsAccumFrames = 0;
      }
    }
    this.lastWallMs = nowWallMs;
  }

  private static fillBoltRibbons(
    arr: Float32Array,
    boltCount: number,
    segsPerBolt: number,
    minR: number,
    maxR: number,
    yCenter: number,
    ySpread: number,
    baseWidth: number,
    seed: number,
    tick: number,
    groundFan: boolean
  ): void {
    // Each segment emits 2 triangles (6 vertices = 18 floats) forming a crisp tapered ribbon
    let ptr = 0;
    for (let b = 0; b < boltCount; b++) {
      const h0 = Math.sin((b + 1) * 12.9898 + tick * 7.23 + seed * 3.17) * 43758.5453;
      const f0 = h0 - Math.floor(h0);
      const baseTheta = groundFan
        ? (b / boltCount) * Math.PI * 2 + (f0 - 0.5) * 0.45
        : f0 * Math.PI * 2;
      const h1 = Math.sin((b + 1) * 78.233 + tick * 11.41 + seed * 5.13) * 29831.19;
      const f1 = h1 - Math.floor(h1);
      const basePhi = groundFan ? 0.08 + f1 * 0.28 : (f1 - 0.5) * Math.PI * 0.85;

      let prevX = Math.cos(baseTheta) * minR * Math.cos(basePhi);
      let prevY = yCenter + Math.sin(basePhi) * minR * (groundFan ? 0.35 : 1);
      let prevZ = Math.sin(baseTheta) * minR * Math.cos(basePhi);

      for (let s = 1; s <= segsPerBolt; s++) {
        const u = s / segsPerBolt;
        const jhA = Math.sin((b * 17 + s) * 43.17 + tick * 19.7 + seed) * 19432.7;
        const jA = jhA - Math.floor(jhA) - 0.5;
        const jhB = Math.sin((b * 29 + s) * 91.53 + tick * 23.1 + seed * 2) * 31942.3;
        const jB = jhB - Math.floor(jhB) - 0.5;

        const rad = THREE.MathUtils.lerp(minR, maxR, u);
        const theta = baseTheta + jA * (groundFan ? 0.48 : 0.78) * (1 - u * 0.28);
        const curY =
          yCenter +
          (groundFan
            ? Math.sin(u * Math.PI) * ySpread + jB * 0.45
            : Math.sin(basePhi) * rad + jB * ySpread);
        const curX = Math.cos(theta) * rad;
        const curZ = Math.sin(theta) * rad;

        const tx = curX - prevX;
        const ty = curY - prevY;
        const tz = curZ - prevZ;
        let sx = -tz;
        let sy = 0;
        let sz = tx;
        let slen = Math.hypot(sx, sy, sz);
        if (slen < 1e-4) {
          sx = 0;
          sy = 1;
          sz = 0;
          slen = 1;
        } else if (!groundFan) {
          sy = Math.abs(ty) * 0.35 + slen * 0.35;
          slen = Math.hypot(sx, sy, sz);
        }
        const inv = 1 / slen;
        const w0 = baseWidth * (1 - ((s - 1) / segsPerBolt) * 0.68);
        const w1 = baseWidth * (1 - u * 0.85);
        const px0 = sx * inv * w0;
        const py0 = sy * inv * w0;
        const pz0 = sz * inv * w0;
        const px1 = sx * inv * w1;
        const py1 = sy * inv * w1;
        const pz1 = sz * inv * w1;

        const ax = prevX - px0, ay = prevY - py0, az = prevZ - pz0;
        const bx = prevX + px0, by = prevY + py0, bz = prevZ + pz0;
        const cx = curX - px1, cy = curY - py1, cz = curZ - pz1;
        const dx = curX + px1, dy = curY + py1, dz = curZ + pz1;

        arr[ptr++] = ax; arr[ptr++] = ay; arr[ptr++] = az;
        arr[ptr++] = bx; arr[ptr++] = by; arr[ptr++] = bz;
        arr[ptr++] = cx; arr[ptr++] = cy; arr[ptr++] = cz;
        arr[ptr++] = bx; arr[ptr++] = by; arr[ptr++] = bz;
        arr[ptr++] = dx; arr[ptr++] = dy; arr[ptr++] = dz;
        arr[ptr++] = cx; arr[ptr++] = cy; arr[ptr++] = cz;

        prevX = curX;
        prevY = curY;
        prevZ = curZ;
      }
    }
  }

  private getGear5CloudTexture(): THREE.Texture {
    const key = 'luffy:gear5Cloud';
    const existing = this.loadedTextures.get(key);
    if (existing) return existing;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    const puffs: Array<[number, number, number, string, string]> = [
      [128, 148, 72, 'rgba(203,213,225,0.68)', 'rgba(148,163,184,0)'],
      [84, 134, 58, 'rgba(226,232,240,0.78)', 'rgba(203,213,225,0)'],
      [172, 134, 58, 'rgba(226,232,240,0.78)', 'rgba(203,213,225,0)'],
      [108, 108, 62, 'rgba(255,255,255,0.92)', 'rgba(241,245,249,0)'],
      [152, 110, 56, 'rgba(255,255,255,0.9)', 'rgba(241,245,249,0)'],
      [128, 92, 54, 'rgba(255,255,255,0.96)', 'rgba(255,255,255,0)'],
    ];
    for (const [px, py, pr, inner, outer] of puffs) {
      const g = ctx.createRadialGradient(px, py - pr * 0.14, pr * 0.08, px, py, pr);
      g.addColorStop(0, inner);
      g.addColorStop(0.58, inner.replace(/0\.\d+\)$/, '0.45)'));
      g.addColorStop(1, outer);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    this.loadedTextures.set(key, tex);
    return tex;
  }

  private getGear5HakiGlowTexture(): THREE.Texture {
    const key = 'luffy:gear5HakiGlow';
    const existing = this.loadedTextures.get(key);
    if (existing) return existing;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cx, 12, cx, cx, 124);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.28, 'rgba(239, 68, 68, 0.62)');
    grad.addColorStop(0.62, 'rgba(153, 27, 27, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cx, 124, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    this.loadedTextures.set(key, tex);
    return tex;
  }

  private getGear5VortexTexture(): THREE.Texture {
    const key = 'luffy:gear5Vortex';
    const existing = this.loadedTextures.get(key);
    if (existing) return existing;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size * 0.5;
    const cy = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    ctx.lineCap = 'round';
    const arms = 6;
    for (let a = 0; a < arms; a++) {
      const startAng = (a / arms) * Math.PI * 2;
      const steps = 22;
      for (let s = 0; s < steps; s++) {
        const u0 = s / steps;
        const u1 = (s + 1) / steps;
        const ang0 = startAng + u0 * 2.15;
        const ang1 = startAng + u1 * 2.15;
        const r0 = 58 + u0 * 54 + (a % 2) * 8;
        const r1 = 58 + u1 * 54 + (a % 2) * 8;
        const alpha = Math.sin(u0 * Math.PI) * 0.78;
        const width = (1 - Math.abs(u0 - 0.5) * 1.7) * 10 + 1.5;
        ctx.strokeStyle = a % 3 === 0 ? `rgba(254,226,226,${alpha})` : `rgba(248,250,252,${alpha})`;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang0) * r0, cy + Math.sin(ang0) * r0);
        ctx.lineTo(cx + Math.cos(ang1) * r1, cy + Math.sin(ang1) * r1);
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    this.loadedTextures.set(key, tex);
    return tex;
  }

  private getGear5ShockwaveTexture(): THREE.Texture {
    const key = 'luffy:gear5Shockwave';
    const existing = this.loadedTextures.get(key);
    if (existing) return existing;

    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size * 0.5;
    const cy = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(cx, cy, 130, cx, cy, 248);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(0.76, 'rgba(255, 255, 255, 0.94)');
    grad.addColorStop(0.84, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 248, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineCap = 'round';
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2 + Math.sin(i * 5.7) * 0.04;
      const rIn = 185 + ((i * 19) % 24);
      const rOut = 232 + ((i * 11) % 20);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 2 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
      ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    this.loadedTextures.set(key, tex);
    return tex;
  }

  private getGear5CrackTexture(): THREE.Texture {
    const key = 'luffy:gear5CrackV2';
    const existing = this.loadedTextures.get(key);
    if (existing) return existing;

    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size * 0.5;
    const cy = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    const pitGrad = ctx.createRadialGradient(cx, cy, 6, cx, cy, 228);
    pitGrad.addColorStop(0, 'rgba(7, 6, 9, 0.94)');
    pitGrad.addColorStop(0.18, 'rgba(20, 14, 16, 0.78)');
    pitGrad.addColorStop(0.36, 'rgba(42, 34, 30, 0.44)');
    pitGrad.addColorStop(0.58, 'rgba(120, 113, 108, 0.14)');
    pitGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = pitGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 232, 0, Math.PI * 2);
    ctx.fill();

    const drawTaperedFissure = (
      x0: number,
      y0: number,
      angle: number,
      length: number,
      baseW: number,
      seed: number,
      depth: number
    ) => {
      const steps = depth === 0 ? 10 : 6;
      const pts: Array<[number, number]> = [[x0, y0]];
      let px = x0;
      let py = y0;
      let ang = angle;
      const segLen = length / steps;
      for (let s = 1; s <= steps; s++) {
        const h = Math.sin(seed * 31.7 + s * 17.3) * 43758.5453;
        const j = h - Math.floor(h) - 0.5;
        ang += j * (depth === 0 ? 0.42 : 0.52);
        px += Math.cos(ang) * segLen;
        py += Math.sin(ang) * segLen;
        pts.push([px, py]);
      }

      const left: Array<[number, number]> = [];
      const right: Array<[number, number]> = [];
      for (let i = 0; i < pts.length; i++) {
        const u = i / (pts.length - 1);
        const w = baseW * Math.pow(1 - u, 1.45);
        const pPrev = pts[Math.max(0, i - 1)];
        const pNext = pts[Math.min(pts.length - 1, i + 1)];
        const tx = pNext[0] - pPrev[0];
        const ty = pNext[1] - pPrev[1];
        const tl = Math.max(1e-3, Math.hypot(tx, ty));
        const nx = -ty / tl;
        const ny = tx / tl;
        left.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
        right.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
      }

      ctx.save();
      ctx.translate(1.5, 1.5);
      ctx.fillStyle = 'rgba(214, 211, 209, 0.24)';
      ctx.beginPath();
      ctx.moveTo(left[0][0], left[0][1]);
      for (let i = 1; i < left.length; i++) ctx.lineTo(left[i][0], left[i][1]);
      for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.moveTo(left[0][0], left[0][1]);
      for (let i = 1; i < left.length; i++) ctx.lineTo(left[i][0], left[i][1]);
      for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath();
      ctx.fill();

      if (depth === 0) {
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.62)';
        ctx.lineWidth = Math.max(0.8, baseW * 0.26);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        const endIdx = Math.max(2, Math.floor(pts.length * 0.48));
        for (let i = 1; i <= endIdx; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        const b1 = pts[Math.min(pts.length - 2, 3)];
        const b2 = pts[Math.min(pts.length - 2, 5)];
        drawTaperedFissure(b1[0], b1[1], angle + 0.58, length * 0.36, baseW * 0.48, seed + 13, 1);
        drawTaperedFissure(b2[0], b2[1], angle - 0.62, length * 0.28, baseW * 0.38, seed + 29, 1);
      }
    };

    const primaryRays = 13;
    for (let i = 0; i < primaryRays; i++) {
      const h = Math.sin(i * 19.3 + 4.1) * 43758.5453;
      const f = h - Math.floor(h);
      const ang = (i / primaryRays) * Math.PI * 2 + (f - 0.5) * 0.26;
      const len = 148 + f * 82;
      const baseW = 5.5 + (i % 3) * 2.2;
      drawTaperedFissure(cx + Math.cos(ang) * 14, cy + Math.sin(ang) * 14, ang, len, baseW, i * 7 + 1, 0);
    }

    ctx.strokeStyle = 'rgba(9, 9, 11, 0.85)';
    ctx.lineWidth = 3.2;
    for (let c = 0; c < 6; c++) {
      const a0 = (c / 6) * Math.PI * 2 + 0.12;
      ctx.beginPath();
      ctx.arc(cx, cy, 42 + (c % 2) * 10, a0, a0 + 0.68);
      ctx.stroke();
    }

    for (let p = 0; p < 48; p++) {
      const h1 = Math.sin(p * 12.7 + 1.3) * 43758.5453;
      const h2 = Math.sin(p * 78.2 + 9.1) * 29831.19;
      const ang = (h1 - Math.floor(h1)) * Math.PI * 2;
      const dist = 24 + (h2 - Math.floor(h2)) * 185;
      const r = 1.4 + (p % 4) * 1.1;
      ctx.fillStyle = p % 3 === 0 ? 'rgba(168,162,158,0.48)' : 'rgba(28,25,23,0.68)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    this.loadedTextures.set(key, tex);
    return tex;
  }

  private getOrCreateLuffyGear5Rig(index: number): LuffyGear5ActorRig {
    let rig = this.luffyGear5Pool[index];
    if (rig) return rig;

    const root = new THREE.Group();
    this.vfxGroup.add(root);
    const cloudTex = this.getGear5CloudTexture();
    const hakiGlowTex = this.getGear5HakiGlowTexture();
    const vortexTex = this.getGear5VortexTexture();

    const auraGroup = new THREE.Group();
    root.add(auraGroup);

    const auraGlowMat = new THREE.SpriteMaterial({
      map: hakiGlowTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const auraGlowSprite = new THREE.Sprite(auraGlowMat);
    auraGlowSprite.scale.setScalar(3.6);
    auraGlowSprite.renderOrder = 5;
    auraGroup.add(auraGlowSprite);

    const auraHaloMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const auraHalo = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), auraHaloMat);
    auraHalo.renderOrder = 5;
    auraGroup.add(auraHalo);

    const auraCloudMat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const auraClouds: THREE.Sprite[] = [];
    for (let c = 0; c < 6; c++) {
      const s = new THREE.Sprite(auraCloudMat);
      s.renderOrder = 6;
      auraGroup.add(s);
      auraClouds.push(s);
    }

    const targetGroup = new THREE.Group();
    root.add(targetGroup);

    const targetShadowMat = new THREE.MeshBasicMaterial({
      color: 0x05070a,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const targetShadow = new THREE.Mesh(this.discGeo, targetShadowMat);
    targetShadow.renderOrder = 2;
    targetGroup.add(targetShadow);

    const targetOuterRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const targetOuterRing = new THREE.Mesh(this.crispRingGeo, targetOuterRingMat);
    targetOuterRing.renderOrder = 3;
    targetGroup.add(targetOuterRing);

    const targetInnerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const targetInnerRing = new THREE.Mesh(this.crispRingGeo, targetInnerRingMat);
    targetInnerRing.renderOrder = 3;
    targetGroup.add(targetInnerRing);

    // Colossal Bajrang Gun Arm & Fist — Matte Obsidian Armament Haki + Crimson Rim Glow
    const fistGroup = new THREE.Group();
    root.add(fistGroup);

    const fistBodyMat = new THREE.MeshStandardMaterial({
      color: 0x0e0914,
      emissive: 0x5c0a14,
      emissiveIntensity: 0.45,
      roughness: 0.58,
      metalness: 0.38,
    });

    const forearmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.0, 14), fistBodyMat);
    forearmMesh.renderOrder = 6;
    fistGroup.add(forearmMesh);

    const fistCoreGroup = new THREE.Group();
    fistCoreGroup.renderOrder = 6;
    fistGroup.add(fistCoreGroup);

    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x1c0810,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.55,
      roughness: 0.52,
      metalness: 0.4,
      transparent: true,
      opacity: 0.92,
    });
    const wristCollar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.085, 10, 22), cuffMat);
    wristCollar.rotation.x = Math.PI / 2;
    wristCollar.position.set(0, 0.52, 0);
    fistCoreGroup.add(wristCollar);

    const palmMesh = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 14), fistBodyMat);
    palmMesh.scale.set(1.08, 0.9, 0.92);
    fistCoreGroup.add(palmMesh);

    const knuckleGeo = new THREE.SphereGeometry(0.3, 12, 10);
    for (let k = 0; k < 4; k++) {
      const kn = new THREE.Mesh(knuckleGeo, fistBodyMat);
      kn.position.set(-0.52 + k * 0.35, -0.66, 0.28);
      kn.scale.set(0.95, 1.12, 0.96);
      fistCoreGroup.add(kn);
    }
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 10), fistBodyMat);
    thumb.position.set(0.74, -0.26, 0.34);
    thumb.scale.set(0.9, 1.18, 0.94);
    fistCoreGroup.add(thumb);

    const fistHakiGlowMat = new THREE.SpriteMaterial({
      map: hakiGlowTex,
      color: 0xef4444,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const fistHakiGlow = new THREE.Sprite(fistHakiGlowMat);
    fistHakiGlow.scale.setScalar(3.4);
    fistHakiGlow.renderOrder = 5;
    fistCoreGroup.add(fistHakiGlow);

    const fistVortexGroup = new THREE.Group();
    fistCoreGroup.add(fistVortexGroup);

    const vortexRingMat = new THREE.MeshBasicMaterial({
      map: vortexTex,
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const vortexGeo = new THREE.PlaneGeometry(4.2, 4.2);
    const vortexPlaneA = new THREE.Mesh(vortexGeo, vortexRingMat);
    vortexPlaneA.rotation.x = Math.PI * 0.44;
    vortexPlaneA.renderOrder = 7;
    fistVortexGroup.add(vortexPlaneA);

    const vortexPlaneB = new THREE.Mesh(vortexGeo, vortexRingMat);
    vortexPlaneB.rotation.set(Math.PI * 0.54, 0.35, 0.25);
    vortexPlaneB.scale.setScalar(1.18);
    vortexPlaneB.renderOrder = 7;
    fistVortexGroup.add(vortexPlaneB);

    const vortexCloudMat = new THREE.SpriteMaterial({
      map: cloudTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const vortexClouds: THREE.Sprite[] = [];
    for (let c = 0; c < 8; c++) {
      const sp = new THREE.Sprite(vortexCloudMat);
      sp.renderOrder = 7;
      fistVortexGroup.add(sp);
      vortexClouds.push(sp);
    }

    const createBoltRibbon = (
      boltCount: number,
      segs: number,
      color: number,
      opacity: number,
      additive: boolean,
      order: number
    ) => {
      const arr = new Float32Array(boltCount * segs * 18);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      fistCoreGroup.add(mesh);
      return { mesh, arr, mat };
    };

    const dBolts = createBoltRibbon(5, 4, 0x09040c, 0.94, false, 8);
    const rBolts = createBoltRibbon(7, 4, 0xef4444, 0.94, true, 9);
    const wBolts = createBoltRibbon(6, 4, 0xffffff, 0.98, true, 10);

    rig = {
      root,
      auraGroup,
      auraGlowSprite,
      auraGlowMat,
      auraHalo,
      auraHaloMat,
      auraClouds,
      auraCloudMat,
      targetGroup,
      targetShadowMat,
      targetOuterRingMat,
      targetInnerRing,
      targetInnerRingMat,
      fistGroup,
      forearmMesh,
      fistCoreGroup,
      fistBodyMat,
      fistHakiGlow,
      fistHakiGlowMat,
      fistVortexGroup,
      vortexPlaneA,
      vortexPlaneB,
      vortexRingMat,
      vortexClouds,
      vortexCloudMat,
      whiteBoltMesh: wBolts.mesh,
      whiteBoltPos: wBolts.arr,
      whiteBoltMat: wBolts.mat,
      hakiRedBoltMesh: rBolts.mesh,
      hakiRedBoltPos: rBolts.arr,
      hakiRedBoltMat: rBolts.mat,
      hakiDarkBoltMesh: dBolts.mesh,
      hakiDarkBoltPos: dBolts.arr,
      hakiDarkBoltMat: dBolts.mat,
    };
    this.luffyGear5Pool[index] = rig;
    return rig;
  }

  private updateLuffyGear5Actors(snap: GameWorldSnapshot): void {
    let idx = 0;
    const actors = snap.bot ? [snap.player, snap.bot] : [snap.player];

    for (let ai = 0; ai < actors.length; ai++) {
      const actor = actors[ai];
      if (!actor || actor.hp <= 0 || actor.heroId !== 'luffy' || !actor.luffyGear5Active) continue;

      const rig = this.getOrCreateLuffyGear5Rig(idx++);
      rig.root.visible = true;

      world2DTo3D(actor.x, actor.y, this.tmp3D);
      const luffyX = this.tmp3D.x;
      const luffyZ = this.tmp3D.z;
      const luffyGroundY = this.resolveWalkableGroundY(luffyX, luffyZ);
      const luffyY = luffyGroundY + actor.luffyGear5LiftMeters + 1.1;

      rig.auraGroup.visible = actor.luffyGear5ChakraIntensity > 0.03;
      if (rig.auraGroup.visible) {
        const ci = actor.luffyGear5ChakraIntensity;
        rig.auraGroup.position.set(luffyX, luffyY, luffyZ);
        rig.auraGlowMat.opacity = 0.68 * Math.min(1.15, ci);
        const gs = 3.5 + 0.45 * Math.sin(this.simTime * 10);
        rig.auraGlowSprite.scale.setScalar(gs);
        rig.auraHaloMat.opacity = 0.56 * Math.min(1.15, ci);
        rig.auraHalo.quaternion.copy(this.camera.quaternion);
        rig.auraHalo.rotateZ(this.simTime * 3.8);
        rig.auraCloudMat.opacity = 0.86 * Math.min(1, ci);

        for (let c = 0; c < rig.auraClouds.length; c++) {
          const ang = this.simTime * 3.1 + (c / rig.auraClouds.length) * Math.PI * 2;
          const rOrb = 1.18 + 0.16 * Math.sin(this.simTime * 8 + c);
          rig.auraClouds[c].position.set(
            Math.cos(ang) * rOrb,
            0.12 + 0.34 * Math.sin(ang * 2 + this.simTime * 4.5),
            Math.sin(ang) * rOrb * 0.72
          );
          const s = 1.1 + 0.25 * Math.sin(this.simTime * 9 + c * 1.4);
          rig.auraClouds[c].scale.set(s * 1.25, s * 0.9, 1);
        }
      }

      world2DTo3D(actor.luffyGear5TargetX, actor.luffyGear5TargetY, this.tmp3DTarget);
      const tGroundY = this.resolveWalkableGroundY(this.tmp3DTarget.x, this.tmp3DTarget.z);
      const tRadius3d = LUFFY_GEAR5_IMPACT_RADIUS / WORLD_SCALE_K;
      const showTelegraph =
        actor.luffyGear5Phase === 'ascend' ||
        actor.luffyGear5Phase === 'charge' ||
        actor.luffyGear5Phase === 'dive';
      rig.targetGroup.visible = showTelegraph;
      if (showTelegraph) {
        rig.targetGroup.position.set(this.tmp3DTarget.x, tGroundY + 0.055, this.tmp3DTarget.z);
        rig.targetGroup.scale.set(tRadius3d, 1, tRadius3d);
        const pulse = (this.simTime * 1.8) % 1;
        rig.targetInnerRing.scale.setScalar(0.32 + pulse * 0.68);
        rig.targetInnerRingMat.opacity = (1 - pulse) * 0.78;
        rig.targetShadowMat.opacity = actor.luffyGear5Phase === 'dive' ? 0.56 : 0.32;
        rig.targetOuterRingMat.opacity = 0.78 + 0.16 * Math.sin(this.simTime * 14);
      }

      const recScale =
        actor.luffyGear5Phase === 'recover'
          ? Math.max(0, 1 - (actor.luffyGear5Elapsed - 1.02) / 0.18)
          : 1;
      const showFist =
        actor.luffyGear5FistVisible && actor.luffyGear5FistScale > 0.05 && recScale > 0.02;
      rig.fistGroup.visible = showFist;
      if (showFist) {
        const aim = actor.luffyGear5AimAngle;
        const backX = -Math.cos(aim);
        const backZ = -Math.sin(aim);
        const pullbackM = actor.luffyGear5ArmPullback * 4.8;

        let fistX: number;
        let fistY: number;
        let fistZ: number;
        if (actor.luffyGear5Phase === 'dive') {
          const p = THREE.MathUtils.clamp((actor.luffyGear5Elapsed - 0.78) / 0.24, 0, 1);
          const shoulderX = luffyX + backX * 2.4;
          const shoulderZ = luffyZ + backZ * 2.4 - 0.6;
          const shoulderY = luffyY + 1.75 + pullbackM * 0.24;
          fistX = THREE.MathUtils.lerp(shoulderX, this.tmp3DTarget.x, p);
          fistZ = THREE.MathUtils.lerp(shoulderZ, this.tmp3DTarget.z, p);
          fistY = THREE.MathUtils.lerp(shoulderY, tGroundY + 2.0, p);
        } else if (actor.luffyGear5Phase === 'recover') {
          fistX = this.tmp3DTarget.x;
          fistZ = this.tmp3DTarget.z;
          fistY = tGroundY + 1.4;
        } else {
          fistX = luffyX + backX * (2.2 + pullbackM * 0.65);
          fistZ = luffyZ + backZ * (2.2 + pullbackM * 0.65) - 1.1;
          fistY = luffyY + 1.55 + pullbackM * 0.26;
        }

        const fScale = actor.luffyGear5FistScale * 0.7 * recScale;
        rig.fistCoreGroup.position.set(fistX, fistY, fistZ);
        rig.fistCoreGroup.scale.setScalar(fScale);
        rig.fistCoreGroup.rotation.set(0.32, -aim, 0);

        const armDx = fistX - luffyX;
        const armDy = fistY - (luffyY + 0.35);
        const armDz = fistZ - luffyZ;
        const armLen = Math.max(0.2, Math.hypot(armDx, armDy, armDz));
        rig.forearmMesh.visible = actor.luffyGear5Phase !== 'recover';
        this.tmpVec3A.set(armDx / armLen, armDy / armLen, armDz / armLen);
        rig.forearmMesh.quaternion.setFromUnitVectors(UP_VECTOR, this.tmpVec3A);
        rig.forearmMesh.scale.set(
          Math.max(0.38, fScale * 0.4),
          armLen * 0.5,
          Math.max(0.38, fScale * 0.4)
        );
        rig.forearmMesh.position.set(
          (luffyX + fistX) * 0.5,
          (luffyY + 0.35 + fistY) * 0.5,
          (luffyZ + fistZ) * 0.5
        );

        rig.fistBodyMat.emissiveIntensity = 0.4 + 0.25 * Math.sin(this.simTime * 18);
        rig.fistHakiGlowMat.opacity = (0.62 + 0.18 * Math.sin(this.simTime * 20)) * recScale;
        rig.fistHakiGlow.scale.setScalar(3.35 + 0.25 * Math.sin(this.simTime * 16));

        const vInt = actor.luffyGear5VortexIntensity * recScale;
        rig.fistVortexGroup.visible = vInt > 0.04;
        if (rig.fistVortexGroup.visible) {
          rig.vortexPlaneA.rotation.z = this.simTime * 6.8;
          rig.vortexPlaneB.rotation.z = -this.simTime * 5.6;
          rig.vortexRingMat.opacity = 0.72 * Math.min(1, vInt);
          rig.vortexCloudMat.opacity = 0.85 * Math.min(1, vInt);
          for (let c = 0; c < rig.vortexClouds.length; c++) {
            const a = this.simTime * 5.2 + (c / rig.vortexClouds.length) * Math.PI * 2;
            const rr = 1.65 + (c % 2) * 0.36;
            rig.vortexClouds[c].position.set(
              Math.cos(a) * rr,
              Math.sin(a * 2 + this.simTime * 4) * 0.45,
              Math.sin(a) * rr
            );
            const cs = 1.15 + (c % 3) * 0.26;
            rig.vortexClouds[c].scale.set(cs * 1.35, cs * 0.92, 1);
          }
        }

        const boltTick = Math.floor(this.simTime * 22);
        rig.hakiDarkBoltMat.opacity = 0.92 * recScale;
        rig.hakiRedBoltMat.opacity = 0.94 * recScale;
        rig.whiteBoltMat.opacity = 0.98 * recScale;

        WorldRenderer.fillBoltRibbons(
          rig.hakiDarkBoltPos, 5, 4, 0.85, 2.55, 0, 0.75, 0.105, ai * 23 + 19, boltTick + 5, false
        );
        (rig.hakiDarkBoltMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

        WorldRenderer.fillBoltRibbons(
          rig.hakiRedBoltPos, 7, 4, 0.85, 2.75, 0, 0.85, 0.085, ai * 17 + 7, boltTick + 3, false
        );
        (rig.hakiRedBoltMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

        WorldRenderer.fillBoltRibbons(
          rig.whiteBoltPos, 6, 4, 0.8, 2.35, 0, 0.7, 0.064, ai * 13 + 1, boltTick, false
        );
        (rig.whiteBoltMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    for (let i = idx; i < this.luffyGear5Pool.length; i++) {
      this.luffyGear5Pool[i].root.visible = false;
    }
  }

  private getOrCreateLuffyGear5CraterRig(index: number): LuffyGear5CraterRig {
    let rig = this.luffyGear5CraterPool[index];
    if (rig) return rig;

    const root = new THREE.Group();
    this.vfxGroup.add(root);
    const cloudTex = this.getGear5CloudTexture();
    const shockTex = this.getGear5ShockwaveTexture();

    const crackMat = new THREE.MeshBasicMaterial({
      map: this.getGear5CrackTexture(),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const crackMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), crackMat);
    crackMesh.rotation.x = -Math.PI / 2;
    crackMesh.renderOrder = 3;
    root.add(crackMesh);

    const shockOuterMat = new THREE.MeshBasicMaterial({
      map: shockTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const shockOuterMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shockOuterMat);
    shockOuterMesh.rotation.x = -Math.PI / 2;
    shockOuterMesh.renderOrder = 7;
    root.add(shockOuterMesh);

    const shockInnerMat = new THREE.MeshBasicMaterial({
      map: shockTex,
      color: 0xef4444,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const shockInnerMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shockInnerMat);
    shockInnerMesh.rotation.x = -Math.PI / 2;
    shockInnerMesh.renderOrder = 6;
    root.add(shockInnerMesh);

    const dustGroup = new THREE.Group();
    root.add(dustGroup);
    const dustSprites: THREE.Sprite[] = [];
    const dustMats: THREE.SpriteMaterial[] = [];
    const dustColors = [0xffffff, 0xf5f5f4, 0xe7e5e4, 0xd6d3d1];
    for (let d = 0; d < 18; d++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: dustColors[d % dustColors.length],
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.renderOrder = 6;
      dustGroup.add(sp);
      dustSprites.push(sp);
      dustMats.push(mat);
    }

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x57534e,
      roughness: 0.94,
      metalness: 0.06,
      transparent: true,
      opacity: 0.95,
    });
    const rockGeo = new THREE.DodecahedronGeometry(0.42, 0);
    const rockMeshes: THREE.Mesh[] = [];
    for (let r = 0; r < 14; r++) {
      const rm = new THREE.Mesh(rockGeo, rockMat);
      rm.renderOrder = 5;
      root.add(rm);
      rockMeshes.push(rm);
    }

    const createCraterRibbon = (
      boltCount: number,
      segs: number,
      color: number,
      opacity: number,
      additive: boolean,
      order: number
    ) => {
      const arr = new Float32Array(boltCount * segs * 18);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      root.add(mesh);
      return { mesh, arr, mat };
    };

    const darkB = createCraterRibbon(6, 4, 0x09040c, 0.92, false, 7);
    const redB = createCraterRibbon(8, 4, 0xef4444, 0.94, true, 8);
    const whiteB = createCraterRibbon(5, 4, 0xffffff, 0.96, true, 9);

    rig = {
      root,
      crackMesh,
      crackMat,
      shockOuterMesh,
      shockOuterMat,
      shockInnerMesh,
      shockInnerMat,
      dustGroup,
      dustSprites,
      dustMats,
      rockMeshes,
      rockMat,
      redBoltMesh: redB.mesh,
      redBoltPos: redB.arr,
      redBoltMat: redB.mat,
      darkBoltMesh: darkB.mesh,
      darkBoltPos: darkB.arr,
      darkBoltMat: darkB.mat,
      whiteBoltMesh: whiteB.mesh,
      whiteBoltPos: whiteB.arr,
      whiteBoltMat: whiteB.mat,
    };
    this.luffyGear5CraterPool[index] = rig;
    return rig;
  }

  private updateLuffyGear5Craters(snap: GameWorldSnapshot): void {
    const craters: readonly LuffyGear5CraterSnapshot[] = snap.luffyGear5Craters;
    let poolIdx = 0;

    for (let i = 0; i < craters.length; i++) {
      const cr = craters[i];
      world2DTo3D(cr.x, cr.y, this.tmp3D);
      const r3d = cr.radius / WORLD_SCALE_K;
      if (!this.isInScene(this.tmp3D.x, this.camFocusPos.y, this.tmp3D.z, r3d + 10)) continue;

      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z);
      const prog = computeLuffyGear5CraterProgress(
        cr.elapsed,
        cr.duration || LUFFY_GEAR5_CRATER_DURATION
      );
      const rig = this.getOrCreateLuffyGear5CraterRig(poolIdx++);
      rig.root.visible = true;
      rig.root.position.set(this.tmp3D.x, groundY + 0.04, this.tmp3D.z);

      rig.crackMesh.visible = prog.crackOpacity > 0.01;
      rig.crackMesh.scale.setScalar(r3d * 1.24);
      rig.crackMesh.rotation.z = (cr.id % 7) * 0.45;
      rig.crackMat.opacity = prog.crackOpacity;

      const showShock = prog.shockwaveOpacity > 0.01;
      rig.shockOuterMesh.visible = showShock;
      rig.shockInnerMesh.visible = showShock;
      if (showShock) {
        const sr = r3d * prog.shockwaveScale * 1.15;
        rig.shockOuterMesh.position.set(0, 0.16, 0);
        rig.shockOuterMesh.scale.setScalar(sr);
        rig.shockOuterMat.opacity = prog.shockwaveOpacity * 0.94;

        rig.shockInnerMesh.position.set(0, 0.1, 0);
        rig.shockInnerMesh.scale.setScalar(sr * 0.78);
        rig.shockInnerMat.opacity = prog.shockwaveOpacity * 0.88;
      }

      rig.dustGroup.visible = prog.dustOpacity > 0.01;
      if (rig.dustGroup.visible) {
        for (let d = 0; d < rig.dustSprites.length; d++) {
          const sp = rig.dustSprites[d];
          const mat = rig.dustMats[d];
          const ringTier = d < 7 ? 0.32 : 0.78;
          const ang = (d / rig.dustSprites.length) * Math.PI * 2 + cr.id * 0.7 + prog.progress * 0.3;
          const radial = r3d * ringTier * prog.dustScale;
          const lift = (0.85 + (d % 4) * 0.42) * (0.45 + prog.progress * 1.15);
          sp.position.set(Math.cos(ang) * radial, lift, Math.sin(ang) * radial);
          const puffScale = (4.6 + (d % 3) * 1.85) * prog.dustScale;
          sp.scale.set(puffScale * 1.25, puffScale * 0.88, 1);
          mat.opacity = prog.dustOpacity * (ringTier < 0.5 ? 0.72 : 0.58);
        }
      }

      const rockActive = cr.elapsed < 2.0;
      rig.rockMat.opacity = rockActive ? Math.min(1, (2.0 - cr.elapsed) / 0.45) : 0;
      for (let r = 0; r < rig.rockMeshes.length; r++) {
        const rm = rig.rockMeshes[r];
        rm.visible = rockActive;
        if (!rockActive) continue;
        const ang = (r / rig.rockMeshes.length) * Math.PI * 2 + (cr.id % 5) * 0.37;
        const speed = 5.0 + (r % 4) * 1.9;
        const vUp = 7.4 + (r % 3) * 2.2;
        const g = 21.0;
        const t = cr.elapsed;
        const tLand1 = (2 * vUp) / g;
        const vBounce = vUp * 0.34;
        const tLand2 = tLand1 + (2 * vBounce) / g;
        let h = 0.16;
        let dist = 0;
        let spin = 0;
        if (t < tLand1) {
          h = Math.max(0.16, 0.16 + vUp * t - 0.5 * g * t * t);
          dist = speed * t;
          spin = t;
        } else if (t < tLand2) {
          const tb = t - tLand1;
          h = Math.max(0.16, 0.16 + vBounce * tb - 0.5 * g * tb * tb);
          dist = speed * tLand1 + speed * 0.42 * tb;
          spin = tLand1 + tb * 0.5;
        } else {
          h = 0.16;
          dist = speed * tLand1 + speed * 0.42 * (tLand2 - tLand1);
          spin = tLand1 + (tLand2 - tLand1) * 0.5;
        }
        rm.position.set(Math.cos(ang) * dist, h, Math.sin(ang) * dist);
        rm.rotation.set(spin * (4 + r), spin * (3 + r * 0.5), 0);
        const s = 0.68 + (r % 3) * 0.28;
        rm.scale.set(s, s * 0.78, s * 0.88);
      }

      const showBolts = prog.lightningOpacity > 0.02;
      rig.redBoltMesh.visible = showBolts;
      rig.darkBoltMesh.visible = showBolts;
      rig.whiteBoltMesh.visible = showBolts;
      if (showBolts) {
        const boltTick = Math.floor(this.simTime * 16);
        rig.darkBoltMat.opacity = prog.lightningOpacity * 0.92;
        rig.redBoltMat.opacity = prog.lightningOpacity * 0.96;
        rig.whiteBoltMat.opacity = prog.lightningOpacity * 0.94;

        WorldRenderer.fillBoltRibbons(
          rig.darkBoltPos, 6, 4, 0.9, r3d * 0.92, 0.25, 1.35, 0.24, cr.id * 17 + 5, boltTick + 2, true
        );
        (rig.darkBoltMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

        WorldRenderer.fillBoltRibbons(
          rig.redBoltPos, 8, 4, 1.0, r3d * 1.02, 0.35, 1.75, 0.19, cr.id * 11 + 1, boltTick, true
        );
        (rig.redBoltMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

        WorldRenderer.fillBoltRibbons(
          rig.whiteBoltPos, 5, 4, 0.8, r3d * 0.84, 0.45, 1.55, 0.12, cr.id * 23 + 9, boltTick + 4, true
        );
        (rig.whiteBoltMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    for (let i = poolIdx; i < this.luffyGear5CraterPool.length; i++) {
      this.luffyGear5CraterPool[i].root.visible = false;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.unbindInputEvents();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.engineRef?.clearAimPoint();
    this.engineRef?.setExternalRenderMode(false);
    this.engineRef = null;

    this.vfxGroup.remove(this.skillIndicator.root);
    this.skillIndicator.dispose();
    this.vfxGroup.remove(this.skillRangeRings.root);
    this.skillRangeRings.dispose();
    this.atlasFxRenderer.dispose();

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      } else if (obj instanceof THREE.Sprite) {
        if (!disposedMats.has(obj.material)) {
          disposedMats.add(obj.material);
          obj.material.dispose();
        }
      }
    });

    this.gridArena?.dispose();
    this.gridArena = null;

    this.shadowGeo.dispose();
    this.ringGeo.dispose();
    this.thinRingGeo.dispose();
    this.crispRingGeo.dispose();
    this.discGeo.dispose();
    this.slashGeo.dispose();
    this.hpGeo.dispose();
    this.spriteBank.dispose();

    for (const tex of this.loadedTextures.values()) {
      tex.dispose();
    }
    this.loadedTextures.clear();

    this.skillPool.length = 0;
    this.doraemonBarrierPool.length = 0;
    this.doraemonDoorPool.length = 0;
    this.narutoRasenganPool.length = 0;
    this.kakashiWoodPool.length = 0;
    this.sasukeDecoyPool.length = 0;
    this.narutoClonePool.length = 0;
    this.bulletSheetPool.length = 0;
    this.floatTextPool.length = 0;
    this.luffyGear5Pool.length = 0;
    this.luffyGear5CraterPool.length = 0;

    this.envTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
