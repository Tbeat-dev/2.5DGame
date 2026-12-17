import * as THREE from 'three';

export const GRID_WORLD_WIDTH_2D = 1800;
export const GRID_WORLD_HEIGHT_2D = 1300;
export const GRID_ARENA_MARGIN_2D = 48;
export const GRID_CENTER_2D_X = 900;
export const GRID_CENTER_2D_Y = 700;
export const GRID_SCALE_K = 14;

export const GRID_MINOR_STEP_M = 2;
export const GRID_MAJOR_STEP_M = 10;
export const GRID_EXTENT_X_M = 80;
export const GRID_EXTENT_Z_M = 70;
export const GRID_CENTER_DUEL_RADIUS_M = 6.6;

export interface GridArenaBounds2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface GridArenaBounds3D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
}

export const GRID_ARENA_BOUNDS_2D: GridArenaBounds2D = {
  minX: GRID_ARENA_MARGIN_2D,
  maxX: GRID_WORLD_WIDTH_2D - GRID_ARENA_MARGIN_2D,
  minY: GRID_ARENA_MARGIN_2D,
  maxY: GRID_WORLD_HEIGHT_2D - GRID_ARENA_MARGIN_2D,
};

export function computeGridArenaBounds3D(
  bounds2D: GridArenaBounds2D = GRID_ARENA_BOUNDS_2D
): GridArenaBounds3D {
  const minX = (bounds2D.minX - GRID_CENTER_2D_X) / GRID_SCALE_K;
  const maxX = (bounds2D.maxX - GRID_CENTER_2D_X) / GRID_SCALE_K;
  const minZ = (bounds2D.minY - GRID_CENTER_2D_Y) / GRID_SCALE_K;
  const maxZ = (bounds2D.maxY - GRID_CENTER_2D_Y) / GRID_SCALE_K;
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
    width: maxX - minX,
    depth: maxZ - minZ,
  };
}

export interface GridLineCounts {
  minorSegments: number;
  majorSegments: number;
}

export function buildGridLinePositions(
  extentX = GRID_EXTENT_X_M,
  extentZ = GRID_EXTENT_Z_M,
  minorStep = GRID_MINOR_STEP_M,
  majorStep = GRID_MAJOR_STEP_M
): {
  minorPositions: Float32Array;
  majorPositions: Float32Array;
  counts: GridLineCounts;
} {
  const minorCoords: number[] = [];
  const majorCoords: number[] = [];

  for (let x = -extentX; x <= extentX + 1e-4; x += minorStep) {
    const rx = Math.round(x);
    if (rx === 0) continue; // Origin axis drawn separately
    const target = Math.abs(rx % majorStep) < 1e-4 ? majorCoords : minorCoords;
    target.push(rx, 0, -extentZ, rx, 0, extentZ);
  }

  for (let z = -extentZ; z <= extentZ + 1e-4; z += minorStep) {
    const rz = Math.round(z);
    if (rz === 0) continue;
    const target = Math.abs(rz % majorStep) < 1e-4 ? majorCoords : minorCoords;
    target.push(-extentX, 0, rz, extentX, 0, rz);
  }

  return {
    minorPositions: new Float32Array(minorCoords),
    majorPositions: new Float32Array(majorCoords),
    counts: {
      minorSegments: minorCoords.length / 6,
      majorSegments: majorCoords.length / 6,
    },
  };
}

export interface GridArenaSceneObjects {
  root: THREE.Group;
  accentGroup: THREE.Group;
  dispose: () => void;
}

export function createGridArena(): GridArenaSceneObjects {
  const root = new THREE.Group();
  root.name = 'grid_arena_root';

  const accentGroup = new THREE.Group();
  accentGroup.name = 'grid_arena_accents';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // 1. Matte dark studio ground plane (receives character & VFX cast shadows cleanly without Z-fighting)
  const floorGeo = new THREE.PlaneGeometry(GRID_EXTENT_X_M * 3, GRID_EXTENT_Z_M * 3);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x0d1520,
    roughness: 0.94,
    metalness: 0.05,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, -0.025, 0);
  floorMesh.receiveShadow = true;
  floorMesh.castShadow = false;
  root.add(floorMesh);
  geometries.push(floorGeo);
  materials.push(floorMat);

  // 2. Minor (2m) & Major (10m) coordinate grid lines
  const { minorPositions, majorPositions } = buildGridLinePositions();

  const minorGeo = new THREE.BufferGeometry();
  minorGeo.setAttribute('position', new THREE.BufferAttribute(minorPositions, 3));
  const minorMat = new THREE.LineBasicMaterial({
    color: 0x263b52,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const minorLines = new THREE.LineSegments(minorGeo, minorMat);
  minorLines.position.y = 0.0;
  minorLines.renderOrder = 1;
  root.add(minorLines);
  geometries.push(minorGeo);
  materials.push(minorMat);

  const majorGeo = new THREE.BufferGeometry();
  majorGeo.setAttribute('position', new THREE.BufferAttribute(majorPositions, 3));
  const majorMat = new THREE.LineBasicMaterial({
    color: 0x456b91,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const majorLines = new THREE.LineSegments(majorGeo, majorMat);
  majorLines.position.y = 0.004;
  majorLines.renderOrder = 1;
  root.add(majorLines);
  geometries.push(majorGeo);
  materials.push(majorMat);

  // 3. Center origin X/Z reference crosshairs (helpful both for character editing & combat orientation)
  const axisXGeo = new THREE.BufferGeometry();
  axisXGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-GRID_EXTENT_X_M, 0, 0, GRID_EXTENT_X_M, 0, 0]), 3)
  );
  const axisXMat = new THREE.LineBasicMaterial({
    color: 0x3bf0e4,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const axisXLine = new THREE.LineSegments(axisXGeo, axisXMat);
  axisXLine.position.y = 0.007;
  axisXLine.renderOrder = 1;
  root.add(axisXLine);
  geometries.push(axisXGeo);
  materials.push(axisXMat);

  const axisZGeo = new THREE.BufferGeometry();
  axisZGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, 0, -GRID_EXTENT_Z_M, 0, 0, GRID_EXTENT_Z_M]), 3)
  );
  const axisZMat = new THREE.LineBasicMaterial({
    color: 0x60a5fa,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const axisZLine = new THREE.LineSegments(axisZGeo, axisZMat);
  axisZLine.position.y = 0.007;
  axisZLine.renderOrder = 1;
  root.add(axisZLine);
  geometries.push(axisZGeo);
  materials.push(axisZMat);

  // 4. Center duel ring (radius 6.6m matching 2D dais = 92px) + 2m hero stand ring
  const outerRingGeo = new THREE.RingGeometry(
    GRID_CENTER_DUEL_RADIUS_M - 0.07,
    GRID_CENTER_DUEL_RADIUS_M + 0.07,
    72
  );
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0x3bf0e4,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.position.set(0, 0.009, 0);
  outerRing.renderOrder = 2;
  accentGroup.add(outerRing);
  geometries.push(outerRingGeo);
  materials.push(outerRingMat);

  const innerRingGeo = new THREE.RingGeometry(1.94, 2.02, 48);
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.position.set(0, 0.008, 0);
  innerRing.renderOrder = 2;
  accentGroup.add(innerRing);
  geometries.push(innerRingGeo);
  materials.push(innerRingMat);

  // 5. Playable Arena Perimeter Frame + Corner Anchors matching GRID_ARENA_BOUNDS_2D exactly
  const b = computeGridArenaBounds3D();
  const borderPositions = new Float32Array([
    b.minX, 0, b.minZ, b.maxX, 0, b.minZ,
    b.maxX, 0, b.minZ, b.maxX, 0, b.maxZ,
    b.maxX, 0, b.maxZ, b.minX, 0, b.maxZ,
    b.minX, 0, b.maxZ, b.minX, 0, b.minZ,
  ]);
  const borderGeo = new THREE.BufferGeometry();
  borderGeo.setAttribute('position', new THREE.BufferAttribute(borderPositions, 3));
  const borderMat = new THREE.LineBasicMaterial({
    color: 0x3bf0e4,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const borderLines = new THREE.LineSegments(borderGeo, borderMat);
  borderLines.position.y = 0.012;
  borderLines.renderOrder = 2;
  root.add(borderLines);
  geometries.push(borderGeo);
  materials.push(borderMat);

  // Subtle corner beacons on the playable perimeter
  const cornerLen = 3.5;
  const cornerPositions = new Float32Array([
    b.minX, 0, b.minZ, b.minX + cornerLen, 0, b.minZ,
    b.minX, 0, b.minZ, b.minX, 0, b.minZ + cornerLen,
    b.maxX, 0, b.minZ, b.maxX - cornerLen, 0, b.minZ,
    b.maxX, 0, b.minZ, b.maxX, 0, b.minZ + cornerLen,
    b.maxX, 0, b.maxZ, b.maxX - cornerLen, 0, b.maxZ,
    b.maxX, 0, b.maxZ, b.maxX, 0, b.maxZ - cornerLen,
    b.minX, 0, b.maxZ, b.minX + cornerLen, 0, b.maxZ,
    b.minX, 0, b.maxZ, b.minX, 0, b.maxZ - cornerLen,
  ]);
  const cornerGeo = new THREE.BufferGeometry();
  cornerGeo.setAttribute('position', new THREE.BufferAttribute(cornerPositions, 3));
  const cornerMat = new THREE.LineBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const cornerLines = new THREE.LineSegments(cornerGeo, cornerMat);
  cornerLines.position.y = 0.015;
  cornerLines.renderOrder = 2;
  accentGroup.add(cornerLines);
  geometries.push(cornerGeo);
  materials.push(cornerMat);

  root.add(accentGroup);

  return {
    root,
    accentGroup,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
