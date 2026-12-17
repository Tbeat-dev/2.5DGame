import * as THREE from 'three';
import {
  DEFAULT_SILVER_RING_COLOR,
  ORNATE_RING_ATLAS_HEIGHT,
  ORNATE_RING_ATLAS_URL,
  ORNATE_RING_ATLAS_WIDTH,
  ORNATE_RING_BAND_SCALE_COMPENSATION,
  ORNATE_RING_BORDER_THICKNESS_SCALE,
  ORNATE_RING_CELLS,
  ORNATE_RING_VARIANT_COUNT,
  computeOrnateRingUVRect,
  computeSlimRingSourceSample,
} from './ornateRingAtlas';

export const MAX_SKILL_CAST_RINGS = 16;

const RING_GROUND_LIFT = 0.068;
const GLOW_GROUND_LIFT = 0.056;

export interface SkillCastRingSnapshot {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  opacity: number;
  scaleMultiplier: number;
  color: number;
  variant: number;
  rotation: number;
}

interface PooledCastRingRig {
  group: THREE.Group;
  ornateMesh: THREE.Mesh;
  ornateMat: THREE.MeshBasicMaterial;
  glowMesh: THREE.Mesh;
  glowMat: THREE.MeshBasicMaterial;
  currentVariant: number;
}

/**
 * Builds a flat unit plane on the XZ ground plane (`[-1..+1]` on X & Z) whose UVs map
 * cleanly to one ornate ring variant in `line_atlas1_21ecefbd.png` with zero aspect distortion.
 */
function createOrnateRingVariantGeometry(variantIndex: number): THREE.PlaneGeometry {
  const rect = computeOrnateRingUVRect(variantIndex);
  const geo = new THREE.PlaneGeometry(2 * rect.aspect, 2);
  geo.rotateX(-Math.PI / 2);

  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // PlaneGeometry default UV order: (0,1), (1,1), (0,0), (1,0)
  uv.setXY(0, rect.u0, rect.v1);
  uv.setXY(1, rect.u1, rect.v1);
  uv.setXY(2, rect.u0, rect.v0);
  uv.setXY(3, rect.u1, rect.v0);
  uv.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a slim procedural soft ring halo texture (once)
 * placed subtly behind the slimmed ornate pattern for gentle hero-colored MOBA lighting.
 */
function createSoftHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, half * 0.76, half, half, half * 0.96);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.24)');
    grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.08)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Runs a single-pass radial border-slimming + crisp bevel-preserving normalization
 * across all 12 ornate ring cells on an offscreen canvas (executed ONCE on atlas image load).
 * Reduces rim & ornament thickness cleanly without changing the circle radius, and keeps
 * vibrant hero color tinting crisp with zero cell-to-cell bleed.
 */
function renderSlimmedAtlasToCanvas(
  img: HTMLImageElement,
  dstCanvas: HTMLCanvasElement,
  thicknessScale = ORNATE_RING_BORDER_THICKNESS_SCALE
): void {
  const width = ORNATE_RING_ATLAS_WIDTH;
  const height = ORNATE_RING_ATLAS_HEIGHT;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = width;
  srcCanvas.height = height;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const dstCtx = dstCanvas.getContext('2d');
  if (!srcCtx || !dstCtx) return;

  srcCtx.clearRect(0, 0, width, height);
  srcCtx.drawImage(img, 0, 0, width, height);
  const srcData = srcCtx.getImageData(0, 0, width, height).data;

  const dstImgData = dstCtx.createImageData(width, height);
  const dstData = dstImgData.data;

  for (let c = 0; c < ORNATE_RING_CELLS.length; c++) {
    const cell = ORNATE_RING_CELLS[c];
    const xStart = cell.cellMinX + 1;
    const xEnd = cell.cellMaxX - 1;
    const yStart = cell.cellMinY + 1;
    const yEnd = cell.cellMaxY - 1;

    for (let y = yStart; y <= yEnd; y++) {
      for (let x = xStart; x <= xEnd; x++) {
        const sample = computeSlimRingSourceSample(x, y, cell, thicknessScale);
        if (!sample) continue;

        const sx = sample.srcX;
        const sy = sample.srcY;
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const x1 = Math.min(width - 1, x0 + 1);
        const y1 = Math.min(height - 1, y0 + 1);
        const fx = sx - x0;
        const fy = sy - y0;

        const i00 = (y0 * width + x0) * 4;
        const i10 = (y0 * width + x1) * 4;
        const i01 = (y1 * width + x0) * 4;
        const i11 = (y1 * width + x1) * 4;

        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;

        const alphaNorm =
          (srcData[i00 + 3] * w00 +
            srcData[i10 + 3] * w10 +
            srcData[i01 + 3] * w01 +
            srcData[i11 + 3] * w11) /
          255;

        if (alphaNorm <= 0.015) continue;

        // Tighten soft outer halo fog so edges stay razor-crisp and delicate
        const crispAlpha = Math.pow(Math.min(1, alphaNorm), 1.3);
        const outA = Math.round(crispAlpha * 255);
        if (outA <= 2) continue;

        // Preserve subtle metallic bevel shading while normalizing luminance for vivid hero color tinting
        const r =
          srcData[i00] * w00 +
          srcData[i10] * w10 +
          srcData[i01] * w01 +
          srcData[i11] * w11;
        const g =
          srcData[i00 + 1] * w00 +
          srcData[i10 + 1] * w10 +
          srcData[i01 + 1] * w01 +
          srcData[i11 + 1] * w11;
        const b =
          srcData[i00 + 2] * w00 +
          srcData[i10 + 2] * w10 +
          srcData[i01 + 2] * w01 +
          srcData[i11 + 2] * w11;
        const lumNorm = Math.min(1, (r * 0.299 + g * 0.587 + b * 0.114) / 255);
        const bevelByte = Math.round((0.78 + 0.22 * lumNorm) * 255);

        const outIdx = (y * width + x) * 4;
        dstData[outIdx] = bevelByte;
        dstData[outIdx + 1] = bevelByte;
        dstData[outIdx + 2] = bevelByte;
        dstData[outIdx + 3] = outA;
      }
    }
  }

  dstCtx.putImageData(dstImgData, 0, 0);
}

/**
 * Pooled Three.js renderer for slimmed, hero-colored ornate skill range rings (all 12 atlas variants).
 * - Loads `/assets/aistudio/line_atlas1_21ecefbd.png` ONCE, slims the border stroke cleanly once
 *   on an offscreen canvas, and shares the single CanvasTexture across all rings, indicators & zones.
 * - Pre-allocates 12 shared UV-mapped geometries + a fixed pool of ring meshes (zero GC / zero leaks).
 */
export class SkillRangeRing3D {
  public readonly root: THREE.Group;

  private readonly atlasCanvas: HTMLCanvasElement;
  private readonly atlasTexture: THREE.CanvasTexture;
  private readonly softHaloTexture: THREE.CanvasTexture;
  private readonly variantGeometries: THREE.PlaneGeometry[] = [];
  private readonly haloGeo: THREE.PlaneGeometry;
  private readonly pool: PooledCastRingRig[] = [];
  private readonly tmp3D = { x: 0, z: 0 };
  private disposed = false;

  constructor(maxAnisotropy = 4) {
    this.root = new THREE.Group();

    this.atlasCanvas = document.createElement('canvas');
    this.atlasCanvas.width = ORNATE_RING_ATLAS_WIDTH;
    this.atlasCanvas.height = ORNATE_RING_ATLAS_HEIGHT;

    this.atlasTexture = new THREE.CanvasTexture(this.atlasCanvas);
    this.atlasTexture.colorSpace = THREE.SRGBColorSpace;
    this.atlasTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.atlasTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.atlasTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.atlasTexture.magFilter = THREE.LinearFilter;
    this.atlasTexture.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (this.disposed) return;
      renderSlimmedAtlasToCanvas(img, this.atlasCanvas, ORNATE_RING_BORDER_THICKNESS_SCALE);
      this.atlasTexture.needsUpdate = true;
    };
    img.src = ORNATE_RING_ATLAS_URL;

    this.softHaloTexture = createSoftHaloTexture();
    this.softHaloTexture.anisotropy = Math.max(1, Math.min(4, maxAnisotropy));

    for (let i = 0; i < ORNATE_RING_VARIANT_COUNT; i++) {
      this.variantGeometries.push(createOrnateRingVariantGeometry(i));
    }

    this.haloGeo = new THREE.PlaneGeometry(2.02, 2.02);
    this.haloGeo.rotateX(-Math.PI / 2);
    this.haloGeo.computeBoundingSphere();

    for (let i = 0; i < MAX_SKILL_CAST_RINGS; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const glowMat = new THREE.MeshBasicMaterial({
        map: this.softHaloTexture,
        color: DEFAULT_SILVER_RING_COLOR,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        fog: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const glowMesh = new THREE.Mesh(this.haloGeo, glowMat);
      glowMesh.position.y = GLOW_GROUND_LIFT - RING_GROUND_LIFT;
      glowMesh.renderOrder = 3;
      glowMesh.frustumCulled = false;

      const ornateMat = new THREE.MeshBasicMaterial({
        map: this.atlasTexture,
        color: DEFAULT_SILVER_RING_COLOR,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        fog: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const ornateMesh = new THREE.Mesh(this.variantGeometries[0], ornateMat);
      ornateMesh.renderOrder = 4;
      ornateMesh.frustumCulled = false;

      group.add(glowMesh, ornateMesh);
      this.root.add(group);
      this.pool.push({
        group,
        ornateMesh,
        ornateMat,
        glowMesh,
        glowMat,
        currentVariant: 0,
      });
    }
  }

  public getAtlasTexture(): THREE.Texture {
    return this.atlasTexture;
  }

  public getSoftHaloTexture(): THREE.Texture {
    return this.softHaloTexture;
  }

  public getVariantGeometry(variantIndex: number): THREE.PlaneGeometry {
    const idx =
      ((Math.floor(variantIndex) % ORNATE_RING_VARIANT_COUNT) + ORNATE_RING_VARIANT_COUNT) %
      ORNATE_RING_VARIANT_COUNT;
    return this.variantGeometries[idx];
  }

  public sync(
    rings: readonly SkillCastRingSnapshot[],
    worldScaleK: number,
    world2DTo3DFn: (x2d: number, y2d: number, out: { x: number; z: number }) => { x: number; z: number },
    resolveGroundY: (x3d: number, z3d: number) => number,
    simTime: number
  ): void {
    const count = Math.min(rings.length, this.pool.length);

    for (let i = 0; i < count; i++) {
      const snap = rings[i];
      const rig = this.pool[i];
      if (!snap.active || snap.opacity <= 0.002) {
        rig.group.visible = false;
        continue;
      }

      const variantIdx =
        ((Math.floor(snap.variant) % ORNATE_RING_VARIANT_COUNT) + ORNATE_RING_VARIANT_COUNT) %
        ORNATE_RING_VARIANT_COUNT;
      if (rig.currentVariant !== variantIdx) {
        rig.currentVariant = variantIdx;
        rig.ornateMesh.geometry = this.variantGeometries[variantIdx];
      }

      world2DTo3DFn(snap.x, snap.y, this.tmp3D);
      const groundY = resolveGroundY(this.tmp3D.x, this.tmp3D.z);
      const radius3D =
        Math.max(0.5, snap.radius / worldScaleK) *
        ORNATE_RING_BAND_SCALE_COMPENSATION *
        snap.scaleMultiplier;

      const shimmer = 0.94 + 0.06 * Math.sin(simTime * 5.2 + i * 1.1);

      rig.group.visible = true;
      rig.group.position.set(this.tmp3D.x, groundY + RING_GROUND_LIFT, this.tmp3D.z);
      rig.group.rotation.set(0, snap.rotation, 0);
      rig.group.scale.set(radius3D, 1, radius3D);

      rig.ornateMat.color.setHex(snap.color);
      rig.ornateMat.opacity = Math.min(0.92, snap.opacity * shimmer);

      rig.glowMat.color.setHex(snap.color);
      rig.glowMat.opacity = Math.min(0.32, snap.opacity * 0.3 * shimmer);
    }

    for (let i = count; i < this.pool.length; i++) {
      this.pool[i].group.visible = false;
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].ornateMat.dispose();
      this.pool[i].glowMat.dispose();
    }
    for (let i = 0; i < this.variantGeometries.length; i++) {
      this.variantGeometries[i].dispose();
    }
    this.haloGeo.dispose();
    this.atlasTexture.dispose();
    this.softHaloTexture.dispose();
  }
}
