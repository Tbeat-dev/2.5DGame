import * as THREE from 'three';
import { aimAngleToThreeRotY, type SkillAimState } from '../game/skillTargeting';
import type { HeroId } from '../game/types';
import {
  DEFAULT_SILVER_RING_COLOR,
  ORNATE_RING_BAND_SCALE_COMPENSATION,
  UNIFIED_ORNATE_RING_VARIANT,
  VISUAL_SKILL_RING_SCALE,
  getHeroRingColor,
  resolveHeroSkillRingVariant,
} from './ornateRingAtlas';
import {
  DIRECTION_ATLAS_HEIGHT,
  DIRECTION_ATLAS_URL,
  DIRECTION_ATLAS_WIDTH,
  VISUAL_DIRECTION_ARROW_LENGTH_SCALE,
  VISUAL_DIRECTION_ARROW_WIDTH_SCALE,
  buildDirectionBarGeometry3D,
  renderNormalizedDirectionAtlasToCanvas,
  resolveHeroDirectionBarSpec,
} from './directionBarAtlas';
import type { SkillRangeRing3D } from './SkillRangeRing3D';

const CANCEL_FILL_HEX = 0xef4444;
const CANCEL_BORDER_HEX = 0xfca5a5;
const CANCEL_RANGE_HEX = 0xf87171;
const CANCEL_ORNATE_HEX = 0xfecaca;

const GROUND_LIFT_BASE = 0.06;
const GROUND_LIFT_SHAPE = 0.09;
const GROUND_LIFT_LINE = 0.11;

function createFlatCircleFillGeometry(segments = 64): THREE.CircleGeometry {
  const geo = new THREE.CircleGeometry(1, segments);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createFlatRingGeometry(innerRatio: number, segments = 64): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerRatio, 1, segments);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createFlatCircleOutlineGeometry(segments = 64): THREE.BufferGeometry {
  const positions = new Float32Array((segments + 1) * 3);
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    positions[i * 3] = Math.cos(a);
    positions[i * 3 + 1] = 0;
    positions[i * 3 + 2] = Math.sin(a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

/**
 * Builds an arrow lying flat on the XZ plane facing +X from x=0 to x=length,
 * with total width matching `width` accurately, plus crisp internal directional chevrons.
 */
function buildDirectionArrowGeometry(
  length: number,
  width: number
): {
  fillGeo: THREE.BufferGeometry;
  outlineGeo: THREE.BufferGeometry;
  chevronGeo: THREE.BufferGeometry;
} {
  const safeLen = Math.max(0.5, length);
  const halfW = Math.max(0.2, width * 0.5);
  const headLen = Math.min(safeLen * 0.28, Math.max(halfW * 1.05, 1.1));
  const shaftLen = Math.max(0.1, safeLen - headLen);
  const headHalfW = halfW * 1.08;

  const verts = new Float32Array([
    0, 0, -halfW,
    shaftLen, 0, -halfW,
    shaftLen, 0, -headHalfW,
    safeLen, 0, 0,
    shaftLen, 0, headHalfW,
    shaftLen, 0, halfW,
    0, 0, halfW,
  ]);

  const indices = new Uint16Array([
    0, 1, 5,
    0, 5, 6,
    2, 3, 4,
  ]);

  const fillGeo = new THREE.BufferGeometry();
  fillGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  fillGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  fillGeo.computeVertexNormals();
  fillGeo.computeBoundingSphere();

  const outlineVerts = new Float32Array([
    0, 0, -halfW,
    shaftLen, 0, -halfW,
    shaftLen, 0, -headHalfW,
    safeLen, 0, 0,
    shaftLen, 0, headHalfW,
    shaftLen, 0, halfW,
    0, 0, halfW,
    0, 0, -halfW,
  ]);
  const outlineGeo = new THREE.BufferGeometry();
  outlineGeo.setAttribute('position', new THREE.BufferAttribute(outlineVerts, 3));
  outlineGeo.computeBoundingSphere();

  const chevronSpan = Math.min(halfW * 0.58, 2.2);
  const chevronDepth = Math.min(chevronSpan * 0.65, 1.35);
  const stops: number[] = [];
  const step = Math.min(Math.max(3.2, safeLen * 0.22), 5.5);
  for (let x = Math.min(3.0, shaftLen * 0.4); x < shaftLen - 0.6; x += step) {
    stops.push(x);
  }
  const segCoords: number[] = [];
  segCoords.push(0.4, 0, 0, Math.max(0.5, safeLen - 0.5), 0, 0);
  for (const cx of stops) {
    const tipX = Math.min(safeLen - 0.3, cx + chevronDepth);
    segCoords.push(cx, 0, -chevronSpan, tipX, 0, 0);
    segCoords.push(cx, 0, chevronSpan, tipX, 0, 0);
  }
  const chevronGeo = new THREE.BufferGeometry();
  chevronGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(segCoords), 3));
  chevronGeo.computeBoundingSphere();

  return { fillGeo, outlineGeo, chevronGeo };
}

/**
 * Builds a flat unit-radius circular sector (cone) on the XZ plane
 * centered along +X with full spread `angleDeg`.
 */
function buildConeGeometry(
  angleDeg: number,
  segments = 36
): { fillGeo: THREE.BufferGeometry; outlineGeo: THREE.BufferGeometry } {
  const halfRad = THREE.MathUtils.degToRad(Math.max(4, Math.min(350, angleDeg)) * 0.5);

  const positions = new Float32Array((segments + 2) * 3);
  positions[0] = 0;
  positions[1] = 0;
  positions[2] = 0;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = -halfRad + t * halfRad * 2;
    const idx = (i + 1) * 3;
    positions[idx] = Math.cos(a);
    positions[idx + 1] = 0;
    positions[idx + 2] = Math.sin(a);
  }

  const indices = new Uint16Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    indices[i * 3] = 0;
    indices[i * 3 + 1] = i + 1;
    indices[i * 3 + 2] = i + 2;
  }

  const fillGeo = new THREE.BufferGeometry();
  fillGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  fillGeo.setIndex(new THREE.BufferAttribute(indices, 1));
  fillGeo.computeVertexNormals();
  fillGeo.computeBoundingSphere();

  const outlineVerts = new Float32Array((segments + 3) * 3);
  outlineVerts[0] = 0;
  outlineVerts[1] = 0;
  outlineVerts[2] = 0;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = -halfRad + t * halfRad * 2;
    const idx = (i + 1) * 3;
    outlineVerts[idx] = Math.cos(a);
    outlineVerts[idx + 1] = 0;
    outlineVerts[idx + 2] = Math.sin(a);
  }
  const last = (segments + 2) * 3;
  outlineVerts[last] = 0;
  outlineVerts[last + 1] = 0;
  outlineVerts[last + 2] = 0;

  const outlineGeo = new THREE.BufferGeometry();
  outlineGeo.setAttribute('position', new THREE.BufferAttribute(outlineVerts, 3));
  outlineGeo.computeBoundingSphere();

  return { fillGeo, outlineGeo };
}

/**
 * Renders the Liên Quân Mobile-style ground skill indicator system in Three.js:
 * - Outer cast-range circle anchored under the player's feet (enhanced with ornate silver ring pattern)
 * - 4 distinct ground indicator shapes: self, direction, cone, area
 * - Translucent blue/silver when valid, translucent red when in cancel zone
 */
export class SkillIndicator3D {
  public readonly root: THREE.Group;

  private readonly unitCircleGeo: THREE.CircleGeometry;
  private readonly thinRingGeo: THREE.RingGeometry;
  private readonly areaRingGeo: THREE.RingGeometry;
  private readonly unitOutlineGeo: THREE.BufferGeometry;

  private readonly rangeFillMat: THREE.MeshBasicMaterial;
  private readonly rangeRingMat: THREE.MeshBasicMaterial;
  private readonly rangeLineMat: THREE.LineBasicMaterial;
  private readonly shapeFillMat: THREE.MeshBasicMaterial;
  private readonly shapeBorderMat: THREE.LineBasicMaterial;
  private readonly shapeRingMat: THREE.MeshBasicMaterial;
  private readonly chevronMat: THREE.LineBasicMaterial;
  private readonly ornateRangeMat: THREE.MeshBasicMaterial | null;
  private readonly ornateShapeMat: THREE.MeshBasicMaterial | null;
  private readonly directionAtlasCanvas: HTMLCanvasElement;
  private readonly directionAtlasTex: THREE.CanvasTexture;
  private readonly directionAtlasMat: THREE.MeshBasicMaterial;
  private directionAtlasReady = false;
  private disposed = false;

  private readonly rangeGroup: THREE.Group;
  private readonly rangeFillMesh: THREE.Mesh;
  private readonly rangeRingMesh: THREE.Mesh;
  private readonly rangeOutlineLine: THREE.Line;
  private readonly rangeOrnateMesh: THREE.Mesh | null = null;

  private readonly selfGroup: THREE.Group;
  private readonly selfFillMesh: THREE.Mesh;
  private readonly selfRingMesh: THREE.Mesh;
  private readonly selfOutlineLine: THREE.Line;
  private readonly selfOrnateMesh: THREE.Mesh | null = null;

  private readonly areaGroup: THREE.Group;
  private readonly areaFillMesh: THREE.Mesh;
  private readonly areaRingMesh: THREE.Mesh;
  private readonly areaOutlineLine: THREE.Line;
  private readonly areaCenterDot: THREE.Mesh;
  private readonly areaOrnateMesh: THREE.Mesh | null = null;

  private readonly directionGroup: THREE.Group;
  private readonly directionFillMesh: THREE.Mesh;
  private readonly directionOutlineLine: THREE.Line;
  private readonly directionChevrons: THREE.LineSegments;
  private readonly directionAtlasMesh: THREE.Mesh;
  private lastDirKey = '';
  private lastDirAtlasKey = '';

  private readonly coneGroup: THREE.Group;
  private readonly coneFillMesh: THREE.Mesh;
  private readonly coneOutlineLine: THREE.Line;
  private lastConeAngle = -1;

  private readonly ringAtlas: SkillRangeRing3D | null;
  private lastCanceledState: boolean | null = null;
  private currentHeroColor = DEFAULT_SILVER_RING_COLOR;
  private currentVariant = UNIFIED_ORNATE_RING_VARIANT;

  constructor(ringAtlas?: SkillRangeRing3D) {
    this.ringAtlas = ringAtlas ?? null;
    this.root = new THREE.Group();
    this.root.visible = false;

    this.unitCircleGeo = createFlatCircleFillGeometry(72);
    this.thinRingGeo = createFlatRingGeometry(0.985, 72);
    this.areaRingGeo = createFlatRingGeometry(0.96, 72);
    this.unitOutlineGeo = createFlatCircleOutlineGeometry(72);

    const commonMeshOpts = {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    };

    const commonLineOpts = {
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    };

    this.rangeFillMat = new THREE.MeshBasicMaterial({
      color: DEFAULT_SILVER_RING_COLOR,
      opacity: 0.012,
      ...commonMeshOpts,
    });

    this.rangeRingMat = new THREE.MeshBasicMaterial({
      color: DEFAULT_SILVER_RING_COLOR,
      opacity: 0.14,
      ...commonMeshOpts,
    });

    this.rangeLineMat = new THREE.LineBasicMaterial({
      color: DEFAULT_SILVER_RING_COLOR,
      opacity: 0.24,
      ...commonLineOpts,
    });

    this.shapeFillMat = new THREE.MeshBasicMaterial({
      color: DEFAULT_SILVER_RING_COLOR,
      opacity: ringAtlas ? 0.05 : 0.1,
      ...commonMeshOpts,
    });

    this.shapeRingMat = new THREE.MeshBasicMaterial({
      color: DEFAULT_SILVER_RING_COLOR,
      opacity: 0.2,
      ...commonMeshOpts,
    });

    this.shapeBorderMat = new THREE.LineBasicMaterial({
      color: DEFAULT_SILVER_RING_COLOR,
      opacity: 0.46,
      ...commonLineOpts,
    });

    this.chevronMat = new THREE.LineBasicMaterial({
      color: DEFAULT_SILVER_RING_COLOR,
      opacity: 0.36,
      ...commonLineOpts,
    });

    if (ringAtlas) {
      const sharedTex = ringAtlas.getAtlasTexture();
      this.ornateRangeMat = new THREE.MeshBasicMaterial({
        map: sharedTex,
        color: DEFAULT_SILVER_RING_COLOR,
        opacity: 0.34,
        ...commonMeshOpts,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      this.ornateShapeMat = new THREE.MeshBasicMaterial({
        map: sharedTex,
        color: DEFAULT_SILVER_RING_COLOR,
        opacity: 0.46,
        ...commonMeshOpts,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
    } else {
      this.ornateRangeMat = null;
      this.ornateShapeMat = null;
    }

    // 1. Cast range ring around caster
    this.rangeGroup = new THREE.Group();
    this.rangeFillMesh = new THREE.Mesh(this.unitCircleGeo, this.rangeFillMat);
    this.rangeFillMesh.renderOrder = 3;
    this.rangeFillMesh.frustumCulled = false;
    this.rangeRingMesh = new THREE.Mesh(this.thinRingGeo, this.rangeRingMat);
    this.rangeRingMesh.position.y = 0.005;
    this.rangeRingMesh.renderOrder = 3;
    this.rangeRingMesh.frustumCulled = false;
    this.rangeOutlineLine = new THREE.Line(this.unitOutlineGeo, this.rangeLineMat);
    this.rangeOutlineLine.position.y = 0.01;
    this.rangeOutlineLine.renderOrder = 4;
    this.rangeOutlineLine.frustumCulled = false;
    this.rangeGroup.add(this.rangeFillMesh, this.rangeRingMesh, this.rangeOutlineLine);
    if (ringAtlas && this.ornateRangeMat) {
      this.rangeRingMesh.visible = false;
      this.rangeOutlineLine.visible = false;
      this.rangeOrnateMesh = new THREE.Mesh(
        ringAtlas.getVariantGeometry(UNIFIED_ORNATE_RING_VARIANT),
        this.ornateRangeMat
      );
      this.rangeOrnateMesh.position.y = 0.014;
      this.rangeOrnateMesh.scale.setScalar(ORNATE_RING_BAND_SCALE_COMPENSATION);
      this.rangeOrnateMesh.renderOrder = 4;
      this.rangeOrnateMesh.frustumCulled = false;
      this.rangeGroup.add(this.rangeOrnateMesh);
    }
    this.root.add(this.rangeGroup);

    // 2. Self AoE circle
    this.selfGroup = new THREE.Group();
    this.selfFillMesh = new THREE.Mesh(this.unitCircleGeo, this.shapeFillMat);
    this.selfFillMesh.renderOrder = 4;
    this.selfFillMesh.frustumCulled = false;
    this.selfRingMesh = new THREE.Mesh(this.thinRingGeo, this.shapeRingMat);
    this.selfRingMesh.position.y = 0.008;
    this.selfRingMesh.renderOrder = 4;
    this.selfRingMesh.frustumCulled = false;
    this.selfOutlineLine = new THREE.Line(this.unitOutlineGeo, this.shapeBorderMat);
    this.selfOutlineLine.position.y = 0.014;
    this.selfOutlineLine.renderOrder = 5;
    this.selfOutlineLine.frustumCulled = false;
    this.selfGroup.add(this.selfFillMesh, this.selfRingMesh, this.selfOutlineLine);
    if (ringAtlas && this.ornateShapeMat) {
      this.selfRingMesh.visible = false;
      this.selfOutlineLine.visible = false;
      this.selfOrnateMesh = new THREE.Mesh(
        ringAtlas.getVariantGeometry(UNIFIED_ORNATE_RING_VARIANT),
        this.ornateShapeMat
      );
      this.selfOrnateMesh.position.y = 0.018;
      this.selfOrnateMesh.scale.setScalar(ORNATE_RING_BAND_SCALE_COMPENSATION);
      this.selfOrnateMesh.renderOrder = 5;
      this.selfOrnateMesh.frustumCulled = false;
      this.selfGroup.add(this.selfOrnateMesh);
    }
    this.root.add(this.selfGroup);

    // 3. Area AoE circle at target point
    this.areaGroup = new THREE.Group();
    this.areaFillMesh = new THREE.Mesh(this.unitCircleGeo, this.shapeFillMat);
    this.areaFillMesh.renderOrder = 4;
    this.areaFillMesh.frustumCulled = false;
    this.areaRingMesh = new THREE.Mesh(this.areaRingGeo, this.shapeRingMat);
    this.areaRingMesh.position.y = 0.008;
    this.areaRingMesh.renderOrder = 4;
    this.areaRingMesh.frustumCulled = false;
    this.areaOutlineLine = new THREE.Line(this.unitOutlineGeo, this.shapeBorderMat);
    this.areaOutlineLine.position.y = 0.014;
    this.areaOutlineLine.renderOrder = 5;
    this.areaOutlineLine.frustumCulled = false;
    this.areaCenterDot = new THREE.Mesh(this.unitCircleGeo, this.shapeRingMat);
    this.areaCenterDot.position.y = 0.012;
    this.areaCenterDot.scale.setScalar(0.08);
    this.areaCenterDot.renderOrder = 5;
    this.areaCenterDot.frustumCulled = false;
    this.areaGroup.add(
      this.areaFillMesh,
      this.areaRingMesh,
      this.areaOutlineLine,
      this.areaCenterDot
    );
    if (ringAtlas && this.ornateShapeMat) {
      this.areaRingMesh.visible = false;
      this.areaOutlineLine.visible = false;
      this.areaOrnateMesh = new THREE.Mesh(
        ringAtlas.getVariantGeometry(UNIFIED_ORNATE_RING_VARIANT),
        this.ornateShapeMat
      );
      this.areaOrnateMesh.position.y = 0.018;
      this.areaOrnateMesh.scale.setScalar(ORNATE_RING_BAND_SCALE_COMPENSATION);
      this.areaOrnateMesh.renderOrder = 5;
      this.areaOrnateMesh.frustumCulled = false;
      this.areaGroup.add(this.areaOrnateMesh);
    }
    this.root.add(this.areaGroup);

    // Shared directional navigation bar atlas texture (loaded once, normalized for hero tinting)
    this.directionAtlasCanvas = document.createElement('canvas');
    this.directionAtlasCanvas.width = DIRECTION_ATLAS_WIDTH;
    this.directionAtlasCanvas.height = DIRECTION_ATLAS_HEIGHT;

    this.directionAtlasTex = new THREE.CanvasTexture(this.directionAtlasCanvas);
    this.directionAtlasTex.colorSpace = THREE.SRGBColorSpace;
    this.directionAtlasTex.wrapS = THREE.ClampToEdgeWrapping;
    this.directionAtlasTex.wrapT = THREE.ClampToEdgeWrapping;
    this.directionAtlasTex.minFilter = THREE.LinearMipmapLinearFilter;
    this.directionAtlasTex.magFilter = THREE.LinearFilter;
    this.directionAtlasTex.anisotropy = 4;

    this.directionAtlasMat = new THREE.MeshBasicMaterial({
      map: this.directionAtlasTex,
      color: DEFAULT_SILVER_RING_COLOR,
      opacity: 0.5,
      ...commonMeshOpts,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });

    const dirAtlasImg = new Image();
    dirAtlasImg.decoding = 'async';
    dirAtlasImg.onload = () => {
      if (this.disposed) return;
      renderNormalizedDirectionAtlasToCanvas(dirAtlasImg, this.directionAtlasCanvas);
      this.directionAtlasTex.needsUpdate = true;
      this.directionAtlasReady = true;
      this.directionAtlasMesh.visible = true;
      this.directionFillMesh.visible = false;
      this.directionOutlineLine.visible = false;
      this.directionChevrons.visible = false;
    };
    dirAtlasImg.src = DIRECTION_ATLAS_URL;

    // 4. Direction arrow (atlas sprite primary, geometric fallback until image loads)
    this.directionGroup = new THREE.Group();
    const initDir = buildDirectionArrowGeometry(10, 2);
    this.directionFillMesh = new THREE.Mesh(initDir.fillGeo, this.shapeFillMat);
    this.directionFillMesh.renderOrder = 4;
    this.directionFillMesh.frustumCulled = false;
    this.directionOutlineLine = new THREE.Line(initDir.outlineGeo, this.shapeBorderMat);
    this.directionOutlineLine.position.y = 0.015;
    this.directionOutlineLine.renderOrder = 5;
    this.directionOutlineLine.frustumCulled = false;
    this.directionChevrons = new THREE.LineSegments(initDir.chevronGeo, this.chevronMat);
    this.directionChevrons.position.y = 0.016;
    this.directionChevrons.renderOrder = 5;
    this.directionChevrons.frustumCulled = false;

    const initDirSpec = resolveHeroDirectionBarSpec('zoro', 'q');
    this.directionAtlasMesh = new THREE.Mesh(
      buildDirectionBarGeometry3D(initDirSpec, 10, 2),
      this.directionAtlasMat
    );
    this.directionAtlasMesh.position.y = 0.02;
    this.directionAtlasMesh.renderOrder = 6;
    this.directionAtlasMesh.frustumCulled = false;
    this.directionAtlasMesh.visible = false;

    this.directionGroup.add(
      this.directionFillMesh,
      this.directionOutlineLine,
      this.directionChevrons,
      this.directionAtlasMesh
    );
    this.root.add(this.directionGroup);

    // 5. Cone sector
    this.coneGroup = new THREE.Group();
    const initCone = buildConeGeometry(60);
    this.coneFillMesh = new THREE.Mesh(initCone.fillGeo, this.shapeFillMat);
    this.coneFillMesh.renderOrder = 4;
    this.coneFillMesh.frustumCulled = false;
    this.coneOutlineLine = new THREE.Line(initCone.outlineGeo, this.shapeBorderMat);
    this.coneOutlineLine.position.y = 0.015;
    this.coneOutlineLine.renderOrder = 5;
    this.coneOutlineLine.frustumCulled = false;
    this.coneGroup.add(this.coneFillMesh, this.coneOutlineLine);
    this.root.add(this.coneGroup);

    this.applyColorScheme(false, DEFAULT_SILVER_RING_COLOR);
  }

  private applyColorScheme(isCanceled: boolean, heroColor: number): void {
    if (this.lastCanceledState === isCanceled && this.currentHeroColor === heroColor) return;
    this.lastCanceledState = isCanceled;
    this.currentHeroColor = heroColor;
    if (isCanceled) {
      this.rangeFillMat.color.setHex(CANCEL_RANGE_HEX);
      this.rangeRingMat.color.setHex(CANCEL_RANGE_HEX);
      this.rangeLineMat.color.setHex(CANCEL_BORDER_HEX);
      this.shapeFillMat.color.setHex(CANCEL_FILL_HEX);
      this.shapeRingMat.color.setHex(CANCEL_BORDER_HEX);
      this.shapeBorderMat.color.setHex(CANCEL_BORDER_HEX);
      this.chevronMat.color.setHex(CANCEL_BORDER_HEX);
      this.ornateRangeMat?.color.setHex(CANCEL_ORNATE_HEX);
      this.ornateShapeMat?.color.setHex(CANCEL_ORNATE_HEX);
      this.directionAtlasMat.color.setHex(CANCEL_FILL_HEX);
    } else {
      this.rangeFillMat.color.setHex(heroColor);
      this.rangeRingMat.color.setHex(heroColor);
      this.rangeLineMat.color.setHex(heroColor);
      this.shapeFillMat.color.setHex(heroColor);
      this.shapeRingMat.color.setHex(heroColor);
      this.shapeBorderMat.color.setHex(heroColor);
      this.chevronMat.color.setHex(heroColor);
      this.ornateRangeMat?.color.setHex(heroColor);
      this.ornateShapeMat?.color.setHex(heroColor);
      this.directionAtlasMat.color.setHex(heroColor);
    }
  }

  private applyRingVariant(variant: number): void {
    if (!this.ringAtlas || variant === this.currentVariant) return;
    this.currentVariant = variant;
    const geo = this.ringAtlas.getVariantGeometry(variant);
    if (this.rangeOrnateMesh) this.rangeOrnateMesh.geometry = geo;
    if (this.selfOrnateMesh) this.selfOrnateMesh.geometry = geo;
    if (this.areaOrnateMesh) this.areaOrnateMesh.geometry = geo;
  }

  public sync(
    aim: Readonly<SkillAimState>,
    worldScaleK: number,
    origin3DX: number,
    origin3DZ: number,
    originGroundY: number,
    target3DX: number,
    target3DZ: number,
    targetGroundY: number,
    simTime = 0,
    heroId: HeroId = 'zoro'
  ): void {
    if (!aim.active) {
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    this.applyColorScheme(aim.isCanceled, getHeroRingColor(heroId));
    this.applyRingVariant(resolveHeroSkillRingVariant(heroId, aim.slot));

    const castRange3D = Math.max(0.5, aim.castRange / worldScaleK);
    const visualRangeRing3D = Math.max(0.5, castRange3D * VISUAL_SKILL_RING_SCALE);

    // Outer cast-range circle follows player (compact visual footprint)
    this.rangeGroup.visible = aim.type !== 'self';
    if (this.rangeGroup.visible) {
      this.rangeGroup.position.set(origin3DX, originGroundY + GROUND_LIFT_BASE, origin3DZ);
      this.rangeGroup.scale.set(visualRangeRing3D, 1, visualRangeRing3D);
      if (this.rangeOrnateMesh) {
        this.rangeOrnateMesh.rotation.y = simTime * 0.08;
      }
    }

    this.selfGroup.visible = aim.type === 'self';
    this.directionGroup.visible = aim.type === 'direction';
    this.coneGroup.visible = aim.type === 'cone';
    this.areaGroup.visible = aim.type === 'area';

    if (aim.type === 'self') {
      const r3d = Math.max(
        0.5,
        ((aim.radius > 0 ? aim.radius : aim.castRange) / worldScaleK) * VISUAL_SKILL_RING_SCALE
      );
      this.selfGroup.position.set(origin3DX, originGroundY + GROUND_LIFT_SHAPE, origin3DZ);
      this.selfGroup.scale.set(r3d, 1, r3d);
      if (this.selfOrnateMesh) {
        this.selfOrnateMesh.rotation.y = simTime * 0.1;
      }
      return;
    }

    if (aim.type === 'direction') {
      const dirLength3D = Math.max(0.5, castRange3D * VISUAL_DIRECTION_ARROW_LENGTH_SCALE);
      const dirWidth3D = Math.max(
        0.32,
        (aim.width / worldScaleK) * VISUAL_DIRECTION_ARROW_WIDTH_SCALE
      );
      const dirSpec = resolveHeroDirectionBarSpec(heroId, aim.slot);
      const dirAtlasKey = `${dirSpec.name}|${dirLength3D.toFixed(2)}|${dirWidth3D.toFixed(2)}`;
      if (dirAtlasKey !== this.lastDirAtlasKey) {
        this.lastDirAtlasKey = dirAtlasKey;
        this.directionAtlasMesh.geometry.dispose();
        this.directionAtlasMesh.geometry = buildDirectionBarGeometry3D(
          dirSpec,
          dirLength3D,
          dirWidth3D
        );
      }
      if (!this.directionAtlasReady) {
        const dirKey = `${dirLength3D.toFixed(2)}|${dirWidth3D.toFixed(2)}`;
        if (dirKey !== this.lastDirKey) {
          this.lastDirKey = dirKey;
          const next = buildDirectionArrowGeometry(dirLength3D, dirWidth3D);
          this.directionFillMesh.geometry.dispose();
          this.directionOutlineLine.geometry.dispose();
          this.directionChevrons.geometry.dispose();
          this.directionFillMesh.geometry = next.fillGeo;
          this.directionOutlineLine.geometry = next.outlineGeo;
          this.directionChevrons.geometry = next.chevronGeo;
        }
      } else {
        this.directionAtlasMat.opacity = 0.5;
      }
      this.directionGroup.position.set(origin3DX, originGroundY + GROUND_LIFT_SHAPE, origin3DZ);
      this.directionGroup.rotation.set(0, aimAngleToThreeRotY(aim.aimAngle), 0);
      return;
    }

    if (aim.type === 'cone') {
      const roundedAngle = Math.round(aim.angleDeg);
      if (roundedAngle !== this.lastConeAngle) {
        this.lastConeAngle = roundedAngle;
        const next = buildConeGeometry(roundedAngle);
        this.coneFillMesh.geometry.dispose();
        this.coneOutlineLine.geometry.dispose();
        this.coneFillMesh.geometry = next.fillGeo;
        this.coneOutlineLine.geometry = next.outlineGeo;
      }
      const coneVisualRange3D = Math.max(0.5, castRange3D * VISUAL_DIRECTION_ARROW_LENGTH_SCALE);
      this.coneGroup.position.set(origin3DX, originGroundY + GROUND_LIFT_SHAPE, origin3DZ);
      this.coneGroup.rotation.set(0, aimAngleToThreeRotY(aim.aimAngle), 0);
      this.coneGroup.scale.set(coneVisualRange3D, 1, coneVisualRange3D);
      return;
    }

    // 'area'
    const areaR3D = Math.max(0.45, (aim.radius / worldScaleK) * VISUAL_SKILL_RING_SCALE);
    this.areaGroup.position.set(target3DX, targetGroundY + GROUND_LIFT_LINE, target3DZ);
    this.areaGroup.scale.set(areaR3D, 1, areaR3D);
    if (this.areaOrnateMesh) {
      this.areaOrnateMesh.rotation.y = -simTime * 0.12;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.unitCircleGeo.dispose();
    this.thinRingGeo.dispose();
    this.areaRingGeo.dispose();
    this.unitOutlineGeo.dispose();
    this.directionFillMesh.geometry.dispose();
    this.directionOutlineLine.geometry.dispose();
    this.directionChevrons.geometry.dispose();
    this.directionAtlasMesh.geometry.dispose();
    this.coneFillMesh.geometry.dispose();
    this.coneOutlineLine.geometry.dispose();

    this.rangeFillMat.dispose();
    this.rangeRingMat.dispose();
    this.rangeLineMat.dispose();
    this.shapeFillMat.dispose();
    this.shapeRingMat.dispose();
    this.shapeBorderMat.dispose();
    this.chevronMat.dispose();
    this.directionAtlasMat.dispose();
    this.directionAtlasTex.dispose();
    this.ornateRangeMat?.dispose();
    this.ornateShapeMat?.dispose();
  }
}
