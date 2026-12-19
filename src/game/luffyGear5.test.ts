import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LUFFY_GEAR5_ASCEND_END,
  LUFFY_GEAR5_CAST_RANGE,
  LUFFY_GEAR5_CHARGE_END,
  LUFFY_GEAR5_CRATER_DURATION,
  LUFFY_GEAR5_DIVE_END,
  LUFFY_GEAR5_IMPACT_RADIUS,
  LUFFY_GEAR5_MAX_FIST_SCALE,
  LUFFY_GEAR5_PEAK_LIFT_METERS,
  LUFFY_GEAR5_TOTAL_DURATION,
  computeLuffyGear5CraterProgress,
  computeLuffyGear5Kinematics,
  computeLuffyGear5OutwardVector,
  resolveLuffyGear5Phase,
} from './luffyGear5';

test('resolveLuffyGear5Phase transitions across ascend, charge, dive, recover, and inactive', () => {
  assert.equal(resolveLuffyGear5Phase(false, 0.3), 'inactive');
  assert.equal(resolveLuffyGear5Phase(true, -0.05), 'inactive');
  assert.equal(resolveLuffyGear5Phase(true, 0.05), 'ascend');
  assert.equal(resolveLuffyGear5Phase(true, LUFFY_GEAR5_ASCEND_END + 0.05), 'charge');
  assert.equal(resolveLuffyGear5Phase(true, LUFFY_GEAR5_CHARGE_END + 0.05), 'dive');
  assert.equal(resolveLuffyGear5Phase(true, LUFFY_GEAR5_DIVE_END + 0.05), 'recover');
  assert.equal(resolveLuffyGear5Phase(true, LUFFY_GEAR5_TOTAL_DURATION), 'inactive');
});

test('computeLuffyGear5Kinematics leaps into air, grows colossal Haki fist, dives to target, and fades back to normal', () => {
  assert.equal(LUFFY_GEAR5_CAST_RANGE, 420);
  assert.equal(LUFFY_GEAR5_IMPACT_RADIUS, 195);

  const ascendMid = computeLuffyGear5Kinematics(true, 0.14, 100, 100, 420, 200);
  assert.equal(ascendMid.phase, 'ascend');
  assert.ok(ascendMid.liftMeters > 3.5);
  assert.ok(ascendMid.whiteBlend > 0.6);

  const chargeStart = computeLuffyGear5Kinematics(true, LUFFY_GEAR5_ASCEND_END + 0.01, 100, 100, 420, 200);
  const chargeEnd = computeLuffyGear5Kinematics(true, LUFFY_GEAR5_CHARGE_END - 0.01, 100, 100, 420, 200);
  assert.equal(chargeStart.phase, 'charge');
  assert.equal(chargeEnd.phase, 'charge');
  assert.ok(chargeEnd.liftMeters > LUFFY_GEAR5_PEAK_LIFT_METERS - 1.0);
  assert.ok(chargeEnd.fistScale > chargeStart.fistScale * 3);
  assert.ok(chargeEnd.fistScale <= LUFFY_GEAR5_MAX_FIST_SCALE + 0.01);
  assert.ok(chargeEnd.armPullback > 0.9);
  assert.ok(chargeEnd.vortexIntensity > 0.9);
  assert.equal(chargeEnd.whiteBlend, 1);

  const diveEnd = computeLuffyGear5Kinematics(true, LUFFY_GEAR5_DIVE_END - 0.005, 100, 100, 420, 200);
  assert.equal(diveEnd.phase, 'dive');
  assert.ok(Math.hypot(diveEnd.x - 420, diveEnd.y - 200) < 12);
  assert.ok(diveEnd.liftMeters < 0.6);

  const recoverMid = computeLuffyGear5Kinematics(true, LUFFY_GEAR5_DIVE_END + 0.25, 100, 100, 420, 200);
  assert.equal(recoverMid.phase, 'recover');
  assert.equal(recoverMid.x, 420);
  assert.equal(recoverMid.y, 200);
  assert.ok(recoverMid.whiteBlend > 0 && recoverMid.whiteBlend < 0.6);

  const ended = computeLuffyGear5Kinematics(true, LUFFY_GEAR5_TOTAL_DURATION + 0.05, 100, 100, 420, 200);
  assert.equal(ended.active, false);
  assert.equal(ended.phase, 'inactive');
  assert.equal(ended.whiteBlend, 0);
  assert.equal(ended.fistVisible, false);
});

test('computeLuffyGear5CraterProgress drives expanding shockwave, persistent cracks, dust cloud, and residual Haki lightning', () => {
  const start = computeLuffyGear5CraterProgress(0.05, LUFFY_GEAR5_CRATER_DURATION);
  const mid = computeLuffyGear5CraterProgress(0.8, LUFFY_GEAR5_CRATER_DURATION);
  const late = computeLuffyGear5CraterProgress(LUFFY_GEAR5_CRATER_DURATION - 0.08, LUFFY_GEAR5_CRATER_DURATION);

  assert.ok(start.shockwaveOpacity > mid.shockwaveOpacity);
  assert.ok(mid.shockwaveScale > start.shockwaveScale);
  assert.ok(mid.crackOpacity >= 0.9);
  assert.ok(mid.dustOpacity > 0.35);
  assert.ok(mid.lightningOpacity > 0.4);
  assert.ok(late.crackOpacity < 0.2);
  assert.ok(late.lightningOpacity < 0.1);
});

test('computeLuffyGear5OutwardVector pushes hit targets strongly outward away from impact center', () => {
  const east = computeLuffyGear5OutwardVector(300, 300, 350, 300);
  assert.ok(east.ux > 0.99);
  assert.ok(Math.abs(east.uy) < 1e-6);
  assert.ok(east.slideDist >= 120);

  // Unit standing dead-center still gets pushed along fallback direction
  const centered = computeLuffyGear5OutwardVector(300, 300, 300, 300, Math.PI / 2);
  assert.ok(Math.abs(centered.ux) < 1e-6);
  assert.ok(centered.uy > 0.99);
  assert.ok(centered.slideDist > east.slideDist);
});
