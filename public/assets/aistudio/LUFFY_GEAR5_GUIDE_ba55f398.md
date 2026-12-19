# Hướng Dẫn Tích Hợp Kỹ Năng R Luffy: Gear 5 · Bajrang Gun

Tài liệu này gom **toàn bộ code chính xác**, danh sách tài nguyên (assets), vị trí gắn hook và các lưu ý kỹ thuật/đồ họa quan trọng để bạn đưa cho AI khác tích hợp kỹ năng **R của Luffy (Gear 5 · Bajrang Gun)** vào phiên bản game mới mà không cần copy cả repo.

## 0. Tổng quan cơ chế & hiệu ứng
- **Tầm thi triển (Area targeting)**: `420px`, bán kính vùng nổ `195px`, hồi chiêu `10s`, tiêu hao `40 MP`.
- **Hiệu quả gameplay**:
  - Ngay khi bấm R: **lập tức hồi lại chiêu E** (`applyLuffyRCooldownReset(p)` -> `eCd = 0`).
  - Miễn nhiễm sát thương tạm thời (`iframeTimer`) trong khi nhảy lên không trung và lao xuống.
  - Khi chạm đất (`1.02s`): gây **255% Công** trong vùng `195px`, **hất văng mạnh ra ngoài** tâm nổ, **choáng `1.1s`**, tạo **khiên `15% Máu tối đa` trong `3.0s`**.
  - Các pha animation (`LUFFY_GEAR5_TOTAL_DURATION = 1.48s`):
    1. `ascend` (`0 → 0.22s`): hóa trắng Gear 5, bật nhảy lên không trung (`6.4m`).
    2. `charge` (`0.22 → 0.78s`): lơ lửng tự do, kéo tay ra sau, phóng đại nắm đấm Haki Bá Vương (`4.6x`), vòng xoáy gió + mây trắng + tia sét đen-đỏ-trắng.
    3. `dive` (`0.78 → 1.02s`): lao thẳng xuống vùng mục tiêu, tạo tàn ảnh trắng.
    4. `recover` (`1.02 → 1.48s`): đáp đất, hố nứt + sóng xung kích + đám mây bụi + mảnh đá văng + sét Haki còn sót lại (`2.4s`), Luffy bật nảy nhẹ và có thể di chuyển/nối chiêu ngay trong lúc hào quang trắng mờ dần.

---

## 1. Checklist Tài Nguyên (Assets) Cần Copy
Copy các file ảnh sau sang repo mới (giữ nguyên đường dẫn trong `public/`):

### a) Flipbook từ `kanaworks-sakuga-vfx` (`public/vfx/sakuga/`)
Tất cả đều là spritesheet lưới `8x8` (cell `256x256`):
| Animation key | File | frames | fps | flashHex | Dùng ở đâu |
| --- | --- | --- | --- | --- | --- |
| `sakuga_wind_vortex_01` | `/vfx/sakuga/wind_vortex_01.png` | 56 | 112 | `0x2dd4bf` | Vòng xoáy gió quanh nắm đấm trên không (`charge`/`dive`) |
| `sakuga_dark_impact_03` | `/vfx/sakuga/dark_impact_03.png` | 56 | 108 | `0xf43f5e` | Vụ nổ chạm đất |
| `sakuga_thunder_impact_02` | `/vfx/sakuga/thunder_impact_02.png` | 54 | 108 | `0xbae6fd` | Tia sét nổ chạm đất |
| `sakuga_rock_impact_03` | `/vfx/sakuga/rock_impact_03.png` | 50 | 102 | `0xfde047` | Đá vỡ chạm đất |
| `sakuga_wind_impact_02` | `/vfx/sakuga/wind_impact_02.png` | 30 | 88 | `0x99f6e4` | Sóng gió tỏa ra |
| `sakuga_light_impact_02` | `/vfx/sakuga/light_impact_02.png` | 46 | 102 | `0xd9f99d` | Chớp sáng tâm nổ |

*(Lưu ý: đảm bảo 6 key trên đã được khai báo trong `src/render3d/sakugaVfx.ts` của repo mới — mẫu định nghĩa xem bên dưới nếu thiếu.)*

### b) Atlas Luffy có sẵn (`public/heroes/luffy/vfx/`)
Dùng tankId `'10000046'` cho 3 hiệu ứng:
- `slow01` (vòng bật nhảy ban đầu khi cast R)
- `normal_bullet_blow` (vụ nổ tròn khi chạm đất)
- `protect_time` (hiệu ứng khiên `15% HP` gắn tag `'luffyShield'`)

*(Trong repo gốc, `public/heroes/luffy/vfx/` gồm: `assets_m4_aecd6b61e8592c32c6cf_root_0.png`, `assets_m4_ec7614714366642c71d7_root_0.png`, `assets_m5_14238d86ee593097b087_root_0.png`, `assets_m5_6702210bc6c0262e8941_root_0.png`, `assets_m5_87aa82b44d2628931037_root_0.png`, `lufei03_body_vn.png`, `lufei03_cannon_vn.png`, `lufei.png`.)*

### c) Icon kỹ năng
- `/heroes/luffy/icons/buff_jurenzhiqiang.jpg`

---

## 2. Tạo file mới: `src/game/luffyGear5.ts`

```ts
export const LUFFY_GEAR5_CAST_RANGE = 420;
export const LUFFY_GEAR5_IMPACT_RADIUS = 195;
export const LUFFY_GEAR5_KNOCKBACK_IMPULSE = 360;
export const LUFFY_GEAR5_KNOCKBACK_SLIDE_MAX = 175;
export const LUFFY_GEAR5_STUN_SEC = 1.1;
export const LUFFY_GEAR5_SHIELD_SEC = 3.0;
export const LUFFY_GEAR5_DAMAGE_MULT = 2.55;

export const LUFFY_GEAR5_ASCEND_END = 0.22;
export const LUFFY_GEAR5_CHARGE_END = 0.78;
export const LUFFY_GEAR5_DIVE_END = 1.02;
export const LUFFY_GEAR5_TOTAL_DURATION = 1.48;
export const LUFFY_GEAR5_CRATER_DURATION = 2.4;

export const LUFFY_GEAR5_PEAK_LIFT_METERS = 6.4;
export const LUFFY_GEAR5_MAX_FIST_SCALE = 4.6;

export type LuffyGear5Phase = 'inactive' | 'ascend' | 'charge' | 'dive' | 'recover';

export interface LuffyGear5Kinematics {
  active: boolean;
  phase: LuffyGear5Phase;
  phaseProgress: number;
  x: number;
  y: number;
  liftMeters: number;
  fistScale: number;
  armPullback: number;
  whiteBlend: number;
  chakraIntensity: number;
  cartoonTiltRad: number;
  cartoonSquashX: number;
  cartoonSquashY: number;
  vortexIntensity: number;
  fistVisible: boolean;
  aimAngle: number;
}

export interface LuffyGear5CraterProgress {
  progress: number;
  shockwaveScale: number;
  shockwaveOpacity: number;
  dustScale: number;
  dustOpacity: number;
  crackOpacity: number;
  lightningOpacity: number;
}

export interface LuffyGear5CraterState {
  id: number;
  x: number;
  y: number;
  radius: number;
  elapsed: number;
  duration: number;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

function easeInQuart(t: number): number {
  const c = clamp01(t);
  return c * c * c * c;
}

function easeOutBack(t: number): number {
  const c = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

export function resolveLuffyGear5Phase(active: boolean, elapsed: number): LuffyGear5Phase {
  if (!active || elapsed < 0 || elapsed >= LUFFY_GEAR5_TOTAL_DURATION) {
    return 'inactive';
  }
  if (elapsed < LUFFY_GEAR5_ASCEND_END) return 'ascend';
  if (elapsed < LUFFY_GEAR5_CHARGE_END) return 'charge';
  if (elapsed < LUFFY_GEAR5_DIVE_END) return 'dive';
  return 'recover';
}

export function computeLuffyGear5Kinematics(
  active: boolean,
  elapsed: number,
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  fallbackAngle = 0
): LuffyGear5Kinematics {
  const dx = targetX - startX;
  const dy = targetY - startY;
  const dist = Math.hypot(dx, dy);
  const aimAngle = dist > 1e-3 ? Math.atan2(dy, dx) : fallbackAngle;

  const phase = resolveLuffyGear5Phase(active, elapsed);
  if (phase === 'inactive') {
    return {
      active: false,
      phase: 'inactive',
      phaseProgress: 0,
      x: startX,
      y: startY,
      liftMeters: 0,
      fistScale: 0,
      armPullback: 0,
      whiteBlend: 0,
      chakraIntensity: 0,
      cartoonTiltRad: 0,
      cartoonSquashX: 1,
      cartoonSquashY: 1,
      vortexIntensity: 0,
      fistVisible: false,
      aimAngle,
    };
  }

  if (phase === 'ascend') {
    const t = clamp01(elapsed / LUFFY_GEAR5_ASCEND_END);
    const e = easeOutBack(t);
    const x = startX + dx * 0.14 * easeOutCubic(t);
    const y = startY + dy * 0.14 * easeOutCubic(t);
    return {
      active: true,
      phase,
      phaseProgress: t,
      x,
      y,
      liftMeters: LUFFY_GEAR5_PEAK_LIFT_METERS * e,
      fistScale: 0.35 + 0.55 * easeOutCubic(t),
      armPullback: 0.35 * t,
      whiteBlend: easeOutCubic(clamp01(t * 1.45)),
      chakraIntensity: 0.65 + 0.35 * t,
      cartoonTiltRad: Math.sin(t * Math.PI * 2.2) * 0.28,
      cartoonSquashX: 0.84 + 0.28 * t,
      cartoonSquashY: 1.24 - 0.18 * t,
      vortexIntensity: 0.2 * t,
      fistVisible: true,
      aimAngle,
    };
  }

  if (phase === 'charge') {
    const dur = LUFFY_GEAR5_CHARGE_END - LUFFY_GEAR5_ASCEND_END;
    const t = clamp01((elapsed - LUFFY_GEAR5_ASCEND_END) / dur);
    const hoverX = startX + dx * (0.14 + 0.14 * t);
    const hoverY = startY + dy * (0.14 + 0.14 * t);
    const floatBob = Math.sin(t * Math.PI * 4.5) * 0.42;
    const cartoonWiggle = Math.sin(t * Math.PI * 5.2);
    return {
      active: true,
      phase,
      phaseProgress: t,
      x: hoverX,
      y: hoverY,
      liftMeters: LUFFY_GEAR5_PEAK_LIFT_METERS + floatBob,
      fistScale: 0.9 + (LUFFY_GEAR5_MAX_FIST_SCALE - 0.9) * easeOutCubic(t),
      armPullback: 0.35 + 0.65 * easeOutCubic(t),
      whiteBlend: 1,
      chakraIntensity: 1 + 0.35 * Math.sin(t * Math.PI * 6),
      cartoonTiltRad: cartoonWiggle * 0.34,
      cartoonSquashX: 1 + 0.11 * cartoonWiggle,
      cartoonSquashY: 1 - 0.09 * cartoonWiggle,
      vortexIntensity: 0.25 + 0.75 * easeOutCubic(t),
      fistVisible: true,
      aimAngle,
    };
  }

  if (phase === 'dive') {
    const dur = LUFFY_GEAR5_DIVE_END - LUFFY_GEAR5_CHARGE_END;
    const t = clamp01((elapsed - LUFFY_GEAR5_CHARGE_END) / dur);
    const dropEase = easeInQuart(t);
    const horizEase = easeOutCubic(t);
    const diveStartX = startX + dx * 0.28;
    const diveStartY = startY + dy * 0.28;
    return {
      active: true,
      phase,
      phaseProgress: t,
      x: diveStartX + (targetX - diveStartX) * horizEase,
      y: diveStartY + (targetY - diveStartY) * horizEase,
      liftMeters: Math.max(0, LUFFY_GEAR5_PEAK_LIFT_METERS * (1 - dropEase)),
      fistScale: LUFFY_GEAR5_MAX_FIST_SCALE * (1 + 0.08 * Math.sin(t * Math.PI)),
      armPullback: Math.max(0, 1 - t * 1.15),
      whiteBlend: 1,
      chakraIntensity: 1.35,
      cartoonTiltRad: -0.22 * (1 - t),
      cartoonSquashX: 0.88,
      cartoonSquashY: 1.18,
      vortexIntensity: 1.15 - 0.2 * t,
      fistVisible: true,
      aimAngle,
    };
  }

  // 'recover': Giant fist impact settled; Luffy rebounds playfully & smoothly fades out Gear 5 state back to normal combat.
  const recDur = LUFFY_GEAR5_TOTAL_DURATION - LUFFY_GEAR5_DIVE_END;
  const t = clamp01((elapsed - LUFFY_GEAR5_DIVE_END) / recDur);
  const fade = Math.pow(1 - t, 1.35);
  const reboundHop = Math.sin(t * Math.PI) * 0.72 * (1 - t * 0.35);
  return {
    active: true,
    phase: 'recover',
    phaseProgress: t,
    x: targetX,
    y: targetY,
    liftMeters: reboundHop,
    fistScale: LUFFY_GEAR5_MAX_FIST_SCALE * Math.max(0, 1 - t * 2.3),
    armPullback: 0,
    whiteBlend: fade,
    chakraIntensity: fade * 0.9,
    cartoonTiltRad: Math.sin(t * Math.PI * 2) * 0.14 * fade,
    cartoonSquashX: 1 + 0.26 * Math.exp(-t * 5) * Math.cos(t * 14),
    cartoonSquashY: 1 - 0.22 * Math.exp(-t * 5) * Math.cos(t * 14),
    vortexIntensity: Math.max(0, (1 - t * 2.8) * 0.5),
    fistVisible: t < 0.42,
    aimAngle,
  };
}

export function computeLuffyGear5CraterProgress(
  elapsed: number,
  duration = LUFFY_GEAR5_CRATER_DURATION
): LuffyGear5CraterProgress {
  const safeDur = Math.max(0.1, duration);
  const p = clamp01(elapsed / safeDur);

  const shockT = clamp01(elapsed / 0.58);
  const dustT = clamp01(elapsed / 1.85);
  const crackFadeStart = 0.65;

  return {
    progress: p,
    shockwaveScale: 0.22 + 1.08 * easeOutCubic(shockT),
    shockwaveOpacity: Math.pow(1 - shockT, 1.45),
    dustScale: 0.42 + 0.78 * easeOutCubic(dustT),
    dustOpacity:
      elapsed < 0.18
        ? clamp01(elapsed / 0.18) * 0.92
        : Math.pow(1 - dustT, 1.25) * 0.92,
    crackOpacity:
      p < 0.08
        ? clamp01(p / 0.08)
        : p <= crackFadeStart
          ? 0.95
          : Math.max(0, (1 - p) / (1 - crackFadeStart)) * 0.95,
    lightningOpacity: Math.pow(1 - p, 1.35) * 0.95,
  };
}

export function computeLuffyGear5OutwardVector(
  centerX: number,
  centerY: number,
  unitX: number,
  unitY: number,
  fallbackAngle = 0,
  impactRadius = LUFFY_GEAR5_IMPACT_RADIUS
): { ux: number; uy: number; angle: number; slideDist: number } {
  const dx = unitX - centerX;
  const dy = unitY - centerY;
  const dist = Math.hypot(dx, dy);
  const ux = dist > 1e-3 ? dx / dist : Math.cos(fallbackAngle);
  const uy = dist > 1e-3 ? dy / dist : Math.sin(fallbackAngle);
  const closeness = 1 - clamp01(dist / Math.max(1, impactRadius));
  const slideDist = Math.round(92 + closeness * (LUFFY_GEAR5_KNOCKBACK_SLIDE_MAX - 92));
  return {
    ux,
    uy,
    angle: Math.atan2(uy, ux),
    slideDist,
  };
}
```

### (Tùy chọn) Unit Test: `src/game/luffyGear5.test.ts`

```ts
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
```

---

## 3. Cập nhật Types, HUD, Targeting, Registry & Rules

### 3.1 `src/game/types.ts`
1. Trong interface `SpriteEffect` (quanh dòng 111), thêm trường:
```ts
  elevationMeters?: number;
```
2. Trong interface `Player` (phần Luffy), thêm các trường Gear 5:
```ts
  // Luffy
  luffyPassiveCd: number;
  luffyChannelTimer: number;
  luffyChannelAngle: number;
  luffyGear5Active: boolean;
  luffyGear5Elapsed: number;
  luffyGear5StartX: number;
  luffyGear5StartY: number;
  luffyGear5TargetX: number;
  luffyGear5TargetY: number;
  luffyGear5Power: number;
  luffyGear5Impacted: boolean;
```
3. Trong interface `HUDState`, thêm:
```ts
  luffyGear5Active: boolean;
```

### 3.2 `src/App.tsx`
Trong `INITIAL_HUD`, thêm:
```ts
  luffyGear5Active: false,
```

### 3.3 `src/game/skillTargeting.ts`
Trong `HERO_SKILL_TARGET_CONFIGS.luffy`, đổi `r` thành **area**:
```ts
  luffy: {
    // Gomu Gomu straight punch length 360, half-width 44 -> width 88
    q: { key: 'Q', type: 'direction', castRange: 360, width: 88, cooldown: 8 },
    // Gatling 5-wave cone range 360, full angle 80°
    e: { key: 'E', type: 'cone', castRange: 360, angle: 80, cooldown: 25 },
    // Gear 5 Bajrang Gun area slam up to 420px, impact radius 195px
    r: { key: 'R', type: 'area', castRange: 420, radius: 195, cooldown: 10 },
  },
```

### 3.4 `src/catalog/tanks/registry.ts`
Cập nhật `luffy.skills.r`:
```ts
      r: {
        key: 'R',
        nativeId: 320301,
        iconUrl: '/heroes/luffy/icons/buff_jurenzhiqiang.jpg',
        name: 'Gear 5 · Bajrang Gun (320301)',
        shortName: 'Gear 5',
        cooldownLabel: '10s',
        cost: 40,
        costLabel: '40 MP',
        color: '#f8fafc',
        description:
          'Hóa Gear 5 trắng phát sáng bật nhảy lên không trung, tụ Haki Bá Vương đỏ đen & sét trắng tạo nắm đấm khổng lồ giáng xuống vùng chỉ định (195px, 255% Công), hất văng mạnh & choáng 1.1s, tạo khiên 15% Máu và lập tức hồi lại chiêu E.',
      },
```

### 3.5 `src/game/rules.ts`
1. Trong `createInitialPlayer`:
```ts
    luffyPassiveCd: 0,
    luffyChannelTimer: 0,
    luffyChannelAngle: 0,
    luffyGear5Active: false,
    luffyGear5Elapsed: 0,
    luffyGear5StartX: 0,
    luffyGear5StartY: 0,
    luffyGear5TargetX: 0,
    luffyGear5TargetY: 0,
    luffyGear5Power: 0,
    luffyGear5Impacted: false,
```
2. Đảm bảo có hàm reset chiêu E khi dùng R:
```ts
export function applyLuffyRCooldownReset(actor: Pick<Player, 'heroId' | 'eCd'>): boolean {
  if (actor.heroId !== 'luffy') return false;
  actor.eCd = 0;
  return true;
}
```
3. Trong AI Bot PvP (`bot.heroId === 'luffy'`):
```ts
    } else if (bot.heroId === 'luffy') {
      if (canR && canMove && !bot.luffyGear5Active && dist <= 420) {
        wantsR = true;
      } else if (canQ && dist <= 350 && hasLineOfSight) {
        wantsQ = true;
      } else if (canE && dist <= 350) {
        wantsE = true;
      }
    }
```

---

## 4. Tích hợp Engine: `src/game/engine.ts`

### 4.1 Import & Snapshot Types
Import từ `'./luffyGear5'`:
```ts
import {
  LUFFY_GEAR5_CAST_RANGE,
  LUFFY_GEAR5_CRATER_DURATION,
  LUFFY_GEAR5_DAMAGE_MULT,
  LUFFY_GEAR5_DIVE_END,
  LUFFY_GEAR5_IMPACT_RADIUS,
  LUFFY_GEAR5_KNOCKBACK_IMPULSE,
  LUFFY_GEAR5_SHIELD_SEC,
  LUFFY_GEAR5_STUN_SEC,
  LUFFY_GEAR5_TOTAL_DURATION,
  computeLuffyGear5Kinematics,
  computeLuffyGear5OutwardVector,
  type LuffyGear5CraterState,
  type LuffyGear5Phase,
} from './luffyGear5';
```

Trong `ActorSnapshot`:
```ts
  luffyGear5Active: boolean;
  luffyGear5Phase: LuffyGear5Phase;
  luffyGear5Elapsed: number;
  luffyGear5LiftMeters: number;
  luffyGear5FistScale: number;
  luffyGear5ArmPullback: number;
  luffyGear5WhiteBlend: number;
  luffyGear5ChakraIntensity: number;
  luffyGear5CartoonTiltRad: number;
  luffyGear5VortexIntensity: number;
  luffyGear5FistVisible: boolean;
  luffyGear5AimAngle: number;
  luffyGear5TargetX: number;
  luffyGear5TargetY: number;
```

Trong `SpriteEffectSnapshot`:
```ts
  elevationMeters?: number;
```

Thêm interface `LuffyGear5CraterSnapshot` và trường vào `GameWorldSnapshot`:
```ts
export interface LuffyGear5CraterSnapshot {
  id: number;
  x: number;
  y: number;
  radius: number;
  elapsed: number;
  duration: number;
}
```
```ts
  luffyGear5Craters: readonly LuffyGear5CraterSnapshot[];
```

Thêm state & reset mảng trong `GameEngine`:
- Field: `private luffyGear5Craters: LuffyGear5CraterState[] = [];`
- Field pool snapshot: `snapshotGear5CraterPool` & `snapshotGear5CratersOut` (truyền vào `GameWorldSnapshot.luffyGear5Craters`).
- Trong các chỗ khởi tạo `snapshotPlayerObj` / `snapshotBotObj`: thêm default cho 14 field `luffyGear5*` (`false`, `'inactive'`, `0`, ...).
- Trong các hàm reset trận/mode: `this.luffyGear5Craters = [];`.
- Chặn input/movement thường khi đang bay/tụ chiêu: `(p.luffyGear5Active && p.luffyGear5Elapsed < LUFFY_GEAR5_DIVE_END)`.

### 4.2 Tham số `elevationMeters` cho `spawnSpriteEffect`
Thêm tham số thứ 18 `elevationMeters?: number` vào `spawnSpriteEffect(...)`:
```ts
  private spawnSpriteEffect(
    anim: string,
    x: number,
    y: number,
    angle = 0,
    scale = 1,
    attachToPlayer = false,
    loop = false,
    tankId?: Player['tankId'],
    attachTag?: string,
    attachOwner: 'player' | 'bot' = 'player',
    playbackRate = 1,
    attachProjectileId?: number,
    isSpherical = false,
    attachZoneId?: number,
    maxDuration?: number,
    flipY?: boolean,
    tiltRad?: number,
    elevationMeters?: number
  ): void {
    this.spriteEffects.push({
      id: this.nextId++,
      anim,
      tankId,
      x,
      y,
      angle,
      scale,
      elapsed: 0,
      playbackRate,
      loop,
      attachToPlayer,
      attachOwner,
      attachTag,
      attachProjectileId,
      attachZoneId,
      maxDuration,
      isSpherical,
      flipY,
      tiltRad,
      elevationMeters,
    });
  }
```
Và khi copy sang `SpriteEffectSnapshot` (trong `getSnapshot`):
```ts
      dst.elevationMeters = fx.elevationMeters;
```

### 4.3 Hàm `stepActorLuffyGear5` & `triggerLuffyGear5Impact`
```ts
  private stepActorLuffyGear5(p: Player, dt: number): boolean {
    if (!p.luffyGear5Active) return false;
    if (p.hp <= 0) {
      p.luffyGear5Active = false;
      p.luffyGear5Elapsed = 0;
      return false;
    }

    const owner = this.getActorOwnerKey(p);
    p.luffyGear5Elapsed += dt;

    if (!p.luffyGear5Impacted && p.luffyGear5Elapsed >= LUFFY_GEAR5_DIVE_END) {
      p.luffyGear5Impacted = true;
      p.x = p.luffyGear5TargetX;
      p.y = p.luffyGear5TargetY;
      this.resolveEntityWorld(p, p.radius);
      this.triggerLuffyGear5Impact(p, owner);
    }

    if (p.luffyGear5Elapsed >= LUFFY_GEAR5_TOTAL_DURATION) {
      p.luffyGear5Active = false;
      p.luffyGear5Elapsed = 0;
      p.squashX = 1;
      p.squashY = 1;
      return false;
    }

    const kin = computeLuffyGear5Kinematics(
      true,
      p.luffyGear5Elapsed,
      p.luffyGear5StartX,
      p.luffyGear5StartY,
      p.luffyGear5TargetX,
      p.luffyGear5TargetY,
      p.facingAngle
    );

    if (kin.phase !== 'recover') {
      p.x = kin.x;
      p.y = kin.y;
      p.vx = 0;
      p.vy = 0;
      p.isMoving = false;
      p.facingAngle = kin.aimAngle;
      p.squashX = kin.cartoonSquashX;
      p.squashY = kin.cartoonSquashY;
      p.attackBuffered = false;

      if (Math.random() < (kin.phase === 'dive' ? 0.85 : 0.45)) {
        const sparkCol =
          kin.phase === 'charge' && Math.random() < 0.45
            ? '#dc2626'
            : Math.random() < 0.25
              ? '#111827'
              : '#ffffff';
        this.spawnParticle(
          p.x + (Math.random() - 0.5) * 44,
          p.y + (Math.random() - 0.5) * 44,
          (Math.random() - 0.5) * 90,
          (Math.random() - 0.5) * 90,
          3.4,
          sparkCol,
          0.32,
          true,
          0.14
        );
      }
      if (kin.phase === 'dive' && Math.random() < 0.78) {
        this.afterImages.push({
          x: p.x,
          y: p.y,
          facingAngle: p.facingAngle,
          alpha: 0.72,
          tint: '#ffffff',
        });
      }
      return true;
    }

    // During 'recover' phase after ground impact, Luffy can immediately move or chain skills while white aura fades
    return false;
  }

  private triggerLuffyGear5Impact(p: Player, owner: 'player' | 'bot'): void {
    this.spriteEffects = this.spriteEffects.filter(
      (fx) => !(fx.attachTag === 'luffyGear5Vortex' && fx.attachOwner === owner)
    );

    const slamDmg = Math.max(1, Math.round(p.luffyGear5Power * LUFFY_GEAR5_DAMAGE_MULT));
    const slamRadius = LUFFY_GEAR5_IMPACT_RADIUS;
    const shieldAmt = Math.max(8, Math.round(p.maxHp * 0.15));

    p.shield = Math.max(p.shield, shieldAmt);
    p.shieldTimer = LUFFY_GEAR5_SHIELD_SEC;
    p.shieldSource = 'luffyR';
    this.spriteEffects = this.spriteEffects.filter(
      (fx) => !(fx.attachTag === 'luffyShield' && fx.attachOwner === owner)
    );
    this.spawnSpriteEffect(
      'protect_time',
      p.x,
      p.y,
      0,
      1.15,
      true,
      true,
      '10000046',
      'luffyShield',
      owner,
      1,
      undefined,
      false,
      undefined,
      LUFFY_GEAR5_SHIELD_SEC
    );

    // Layer kanaworks-sakuga-vfx impact flipbooks + Luffy existing radial impact atlas
    this.spawnSpriteEffect('sakuga_dark_impact_03', p.x, p.y, p.facingAngle, 1.56, false, false, undefined, undefined, owner, 0.96);
    this.spawnSpriteEffect('sakuga_thunder_impact_02', p.x, p.y, p.facingAngle, 1.48, false, false, undefined, undefined, owner, 1.0);
    this.spawnSpriteEffect('sakuga_rock_impact_03', p.x, p.y, p.facingAngle, 1.52, false, false, undefined, undefined, owner, 0.94);
    this.spawnSpriteEffect('sakuga_wind_impact_02', p.x, p.y, p.facingAngle, 1.54, false, false, undefined, undefined, owner, 0.95);
    this.spawnSpriteEffect('sakuga_light_impact_02', p.x, p.y, p.facingAngle, 1.42, false, false, undefined, undefined, owner, 0.98);
    this.spawnSpriteEffect('normal_bullet_blow', p.x, p.y, 0, 1.42, false, false, '10000046', undefined, owner, 1, undefined, true);

    // Persistent 3D/2D crater with ground cracks, dust cloud, rock chunks, and residual Conqueror's Haki lightning
    this.luffyGear5Craters.push({
      id: this.nextId++,
      x: p.x,
      y: p.y,
      radius: slamRadius,
      elapsed: 0,
      duration: LUFFY_GEAR5_CRATER_DURATION,
    });

    this.spawnBurst(p.x, p.y, 28, '#ffffff', 95, 360, 4.8, true);
    this.spawnBurst(p.x, p.y, 24, '#dc2626', 85, 320, 4.2, true);
    this.spawnBurst(p.x, p.y, 18, '#18181b', 70, 260, 3.8, false);
    this.spawnBurst(p.x, p.y, 16, '#d6d3d1', 75, 290, 4.0, false);

    this.spawnFloatingText(p.x, p.y - 46, 'BAJRANG GUN!', '#f8fafc', 1.24);
    this.spawnFloatingText(p.x, p.y - 16, `HỒI E · +${shieldAmt} KHIÊN`, '#fca5a5', 0.96);
    this.sfx.playLuffyGiant((p.isBot ? 0.62 : 0.95) * this.getActorSkillAudioScale(p));

    if (this.mode === 'pvp') {
      const opp = this.getOpponentFighter(p);
      if (opp && opp.hp > 0 && Math.hypot(opp.x - p.x, opp.y - p.y) <= slamRadius + opp.radius) {
        const out = computeLuffyGear5OutwardVector(p.x, p.y, opp.x, opp.y, p.facingAngle, slamRadius);
        const dest = this.computeWorldSafeMoveDest(
          opp.x,
          opp.y,
          out.ux,
          out.uy,
          out.slideDist * 0.72,
          opp.radius
        );
        opp.x = dest.x;
        opp.y = dest.y;
        this.damageFighter(opp, p, slamDmg, p.x, p.y, {
          knockback: LUFFY_GEAR5_KNOCKBACK_IMPULSE,
          isCrit: true,
          isSkill: true,
          stunDuration: LUFFY_GEAR5_STUN_SEC,
        });
      }
    } else if (!p.isBot) {
      for (const en of this.enemies) {
        if (en.aiState === 'ko') continue;
        if (Math.hypot(en.x - p.x, en.y - p.y) <= slamRadius + en.radius) {
          const out = computeLuffyGear5OutwardVector(p.x, p.y, en.x, en.y, p.facingAngle, slamRadius);
          const dest = this.computeWorldSafeMoveDest(en.x, en.y, out.ux, out.uy, out.slideDist, en.radius);
          en.x = dest.x;
          en.y = dest.y;
          en.stunTimer = Math.max(en.stunTimer, LUFFY_GEAR5_STUN_SEC);
          this.damageEnemy(en, slamDmg, out.angle, LUFFY_GEAR5_KNOCKBACK_IMPULSE, true, true);
        }
      }
    }

    this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.88);
    this.emitHud(true);
  }
```

### 4.4 Handler cast chiêu R (`case 'luffy':`)
```ts
      case 'luffy': {
        const clamped = clampAimPointToRange(
          p.x,
          p.y,
          aimX,
          aimY,
          LUFFY_GEAR5_CAST_RANGE,
          p.facingAngle
        );
        const safeTarget = this.computeWorldBlinkDest(
          p.x,
          p.y,
          clamped.targetX,
          clamped.targetY,
          LUFFY_GEAR5_CAST_RANGE,
          p.radius
        );
        const dxTarget = safeTarget.x - p.x;
        const dyTarget = safeTarget.y - p.y;
        const resolvedAngle = Math.hypot(dxTarget, dyTarget) > 1 ? Math.atan2(dyTarget, dxTarget) : clamped.aimAngle;

        p.mana -= cost;
        p.rCd = p.rMaxCd;
        applyLuffyRCooldownReset(p);
        p.luffyChannelTimer = 0;
        this.delayedEvents = this.delayedEvents.filter(
          (ev) => !(ev.kind === 'luffyGatlingWave' && (ev.owner ?? 'player') === owner)
        );
        p.forcedMotion = null;

        p.luffyGear5Active = true;
        p.luffyGear5Elapsed = 0;
        p.luffyGear5StartX = p.x;
        p.luffyGear5StartY = p.y;
        p.luffyGear5TargetX = safeTarget.x;
        p.luffyGear5TargetY = safeTarget.y;
        p.luffyGear5Power = power;
        p.luffyGear5Impacted = false;

        p.facingAngle = resolvedAngle;
        p.attackTimer = 0.28;
        p.iframeTimer = Math.max(p.iframeTimer, LUFFY_GEAR5_DIVE_END + 0.12);

        this.spriteEffects = this.spriteEffects.filter(
          (fx) => !(fx.attachTag === 'luffyGear5Vortex' && fx.attachOwner === owner)
        );
        this.spawnSpriteEffect('slow01', p.x, p.y, 0, 1.15, false, false, '10000046');
        this.spawnSpriteEffect(
          'sakuga_wind_vortex_01',
          p.x,
          p.y,
          resolvedAngle,
          0.95,
          true,
          true,
          undefined,
          'luffyGear5Vortex',
          owner,
          1.15,
          undefined,
          false,
          undefined,
          LUFFY_GEAR5_DIVE_END + 0.05,
          false,
          undefined,
          2.2
        );
        this.spawnBurst(p.x, p.y, 24, '#ffffff', 65, 230, 4.0, true);
        this.spawnBurst(p.x, p.y, 12, '#dc2626', 50, 180, 3.2, true);
        this.spawnFloatingText(p.x, p.y - 36, 'GEAR 5 · HỒI E!', '#f8fafc', 1.18);
        this.playSpatialClip(getTankCatalog('luffy')?.sounds.r, p.isBot ? 0.52 : 0.82, p);
        this.sfx.playLuffyGiant((p.isBot ? 0.48 : 0.72) * this.getActorSkillAudioScale(p));
        this.emitHud(true);
        return true;
      }
```

### 4.5 Gọi `stepActorLuffyGear5` trong vòng update actor
```ts
    if (this.stepActorLuffyGear5(p, dt)) {
      return;
    }
```

### 4.6 Cập nhật vortex trên không & crater trong `updateEffects`
Trong vòng lặp `this.spriteEffects`:
```ts
        if (fx.attachTag === 'luffyGear5Vortex') {
          if (!ownerActor.luffyGear5Active || ownerActor.luffyGear5Elapsed >= LUFFY_GEAR5_DIVE_END) continue;
          const g5Kin = computeLuffyGear5Kinematics(
            true,
            ownerActor.luffyGear5Elapsed,
            ownerActor.luffyGear5StartX,
            ownerActor.luffyGear5StartY,
            ownerActor.luffyGear5TargetX,
            ownerActor.luffyGear5TargetY,
            ownerActor.facingAngle
          );
          const backAng = g5Kin.aimAngle + Math.PI;
          const backDist2D = (1.6 + g5Kin.armPullback * 2.2) * 14;
          fx.x = ownerActor.x + Math.cos(backAng) * backDist2D;
          fx.y = ownerActor.y + Math.sin(backAng) * backDist2D;
          fx.elevationMeters = Math.max(1.2, g5Kin.liftMeters + 1.0);
          fx.scale = 0.6 + g5Kin.fistScale * 0.25;
          continue;
        }
```
Và ngay sau vòng `this.spriteEffects`:
```ts
    if (this.luffyGear5Craters.length > 0) {
      const keepCraters: LuffyGear5CraterState[] = [];
      for (const cr of this.luffyGear5Craters) {
        cr.elapsed += dt;
        if (cr.elapsed < cr.duration) {
          keepCraters.push(cr);
        }
      }
      this.luffyGear5Craters = keepCraters;
    }
```

### 4.7 Đồng bộ HUD, `fillActorSnapshot`, `getSnapshot`
1. Trong `buildHudState`:
```ts
      luffyGear5Active: p.luffyGear5Active,
```
   (Và thêm `${hud.luffyGear5Active}` vào chuỗi `sig` cache HUD.)
2. Trong `fillActorSnapshot`:
```ts
    const g5Kin = computeLuffyGear5Kinematics(
      src.luffyGear5Active,
      src.luffyGear5Elapsed,
      src.luffyGear5StartX,
      src.luffyGear5StartY,
      src.luffyGear5TargetX,
      src.luffyGear5TargetY,
      src.facingAngle
    );
    dst.luffyGear5Active = g5Kin.active;
    dst.luffyGear5Phase = g5Kin.phase;
    dst.luffyGear5Elapsed = src.luffyGear5Active ? src.luffyGear5Elapsed : 0;
    dst.luffyGear5LiftMeters = g5Kin.liftMeters;
    dst.luffyGear5FistScale = g5Kin.fistScale;
    dst.luffyGear5ArmPullback = g5Kin.armPullback;
    dst.luffyGear5WhiteBlend = g5Kin.whiteBlend;
    dst.luffyGear5ChakraIntensity = g5Kin.chakraIntensity;
    dst.luffyGear5CartoonTiltRad = g5Kin.cartoonTiltRad;
    dst.luffyGear5VortexIntensity = g5Kin.vortexIntensity;
    dst.luffyGear5FistVisible = g5Kin.fistVisible;
    dst.luffyGear5AimAngle = g5Kin.aimAngle;
    dst.luffyGear5TargetX = src.luffyGear5TargetX;
    dst.luffyGear5TargetY = src.luffyGear5TargetY;
```
3. Trong `getSnapshot`:
```ts
    // Luffy Gear 5 Craters (reused pool)
    this.snapshotGear5CratersOut.length = 0;
    for (let i = 0; i < this.luffyGear5Craters.length; i++) {
      const cr = this.luffyGear5Craters[i];
      let dst = this.snapshotGear5CraterPool[i];
      if (!dst) {
        dst = {
          id: 0,
          x: 0,
          y: 0,
          radius: LUFFY_GEAR5_IMPACT_RADIUS,
          elapsed: 0,
          duration: LUFFY_GEAR5_CRATER_DURATION,
        };
        this.snapshotGear5CraterPool[i] = dst;
      }
      dst.id = cr.id;
      dst.x = cr.x;
      dst.y = cr.y;
      dst.radius = cr.radius;
      dst.elapsed = cr.elapsed;
      dst.duration = cr.duration;
      this.snapshotGear5CratersOut.push(dst);
    }

    if (typeof document !== 'undefined') {
      const g5Phase = this.snapshotPlayerObj.luffyGear5Active ? this.snapshotPlayerObj.luffyGear5Phase : '';
      if ((document.body.dataset.luffyGear5 ?? '') !== g5Phase) {
        document.body.dataset.luffyGear5 = g5Phase;
      }
      const crStr = String(this.snapshotGear5CratersOut.length);
      if (document.body.dataset.luffyGear5Craters !== crStr) {
        document.body.dataset.luffyGear5Craters = crStr;
      }
    }
```

---

## 5. Sprite Gear 5 Trắng Phát Sáng: `src/render3d/spriteLoader.ts`
Thêm method `getLuffyGear5Texture` vào class `SpriteBank`:

```ts
  public getLuffyGear5Texture(
    anim: SpriteAnimKey,
    frameIndex: number,
    airborne: boolean
  ): THREE.Texture {
    const phase = frameIndex % 2;
    const key = `hero:luffy_gear5:${anim}:${phase}:${airborne ? 'air' : 'ground'}`;
    const existing = this.proceduralTextures.get(key);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = 68;
    canvas.height = 68;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const bob = airborne ? (phase === 0 ? -2 : 2) : anim === 'running' ? (phase === 0 ? -2 : 1) : 0;
    ctx.translate(34, 55 + bob);

    // Radiant white Nika chakra halo behind Gear 5 Luffy
    const halo = ctx.createRadialGradient(0, -24, 4, 0, -24, 28);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    halo.addColorStop(0.55, 'rgba(241, 245, 249, 0.46)');
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -24, 28, 0, Math.PI * 2);
    ctx.fill();

    // Floating white Nika cloud hagoromo scarf looping around shoulders
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.6;
    const cloudPuffs: Array<[number, number, number]> = [
      [-14, -27, 5.5],
      [-11, -34, 5],
      [14, -27, 5.5],
      [11, -34, 5],
      [-12, -19, 4.5],
      [12, -19, 4.5],
    ];
    for (const [cx, cy, cr] of cloudPuffs) {
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Cartoon free-floating white shorts & legs
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    if (airborne) {
      // Bent bouncing left knee + kicked-out right leg
      ctx.save();
      ctx.translate(-5, -10);
      ctx.rotate(-0.45);
      ctx.fillRect(-3, 0, 5.5, 9);
      ctx.strokeRect(-3, 0, 5.5, 9);
      ctx.restore();
      ctx.save();
      ctx.translate(4, -10);
      ctx.rotate(0.58);
      ctx.fillRect(-2.5, 0, 5.5, 9);
      ctx.strokeRect(-2.5, 0, 5.5, 9);
      ctx.restore();
    } else {
      ctx.fillRect(-7 + (anim === 'running' && phase === 0 ? -2 : 0), -10, 5, 10);
      ctx.strokeRect(-7 + (anim === 'running' && phase === 0 ? -2 : 0), -10, 5, 10);
      ctx.fillRect(2 + (anim === 'running' && phase === 1 ? 2 : 0), -10, 5, 10);
      ctx.strokeRect(2 + (anim === 'running' && phase === 1 ? 2 : 0), -10, 5, 10);
    }

    // Torso: white open coat, luminous skin + crimson X scar, white-silver waist sash
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.fillRect(-10, -29, 20, 20);
    ctx.strokeRect(-10, -29, 20, 20);

    ctx.fillStyle = '#fef2f2';
    ctx.fillRect(-5, -28, 10, 15);
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3.2, -24);
    ctx.lineTo(3.2, -17);
    ctx.moveTo(3.2, -24);
    ctx.lineTo(-3.2, -17);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-10, -13, 20, 4);

    // Head + pure white glowing skin
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -37, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Billowing white wavy flame hair spikes
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-9, -40);
    ctx.lineTo(-14, -48);
    ctx.lineTo(-8, -46);
    ctx.lineTo(-5, -55);
    ctx.lineTo(0, -49);
    ctx.lineTo(5, -56);
    ctx.lineTo(9, -46);
    ctx.lineTo(14, -49);
    ctx.lineTo(9, -40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Luminous Nika pink-white eyes + wide joyful grin
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(-5, -39, 3, 2.5);
    ctx.fillRect(2, -39, 3, 2.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4.2, -38.5, 1.5, 1.5);
    ctx.fillRect(2.8, -38.5, 1.5, 1.5);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, -35, 4.2, 0.15, Math.PI - 0.15);
    ctx.stroke();

    // Free cartoon arms (white glowing sleeves / hands)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-13, airborne ? -31 : -24, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(13, airborne ? -29 : -24, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    this.proceduralTextures.set(key, tex);
    return tex;
  }
```

---

## 6. Three.js VFX 3D: `src/render3d/WorldRenderer.ts`

### 6.1 Imports & Interfaces & Pools
Import thêm:
```ts
import type { LuffyGear5CraterSnapshot } from '../game/engine';
import {
  LUFFY_GEAR5_CRATER_DURATION,
  LUFFY_GEAR5_IMPACT_RADIUS,
  computeLuffyGear5CraterProgress,
} from '../game/luffyGear5';
```

Interfaces:
```ts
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
```

Fields trong `WorldRenderer`:
```ts
  private luffyGear5Pool: LuffyGear5ActorRig[] = [];
  private luffyGear5CraterPool: LuffyGear5CraterRig[] = [];
```

### 6.2 Hook trong `updateActorRig`
```ts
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
    rig.material.rotation = isLuffyGear5Visual ? actor.luffyGear5CartoonTiltRad : 0;
```
- Trong nhánh màu sprite: `} else if (isLuffyGear5Visual) { rig.material.color.setHex(0xffffff); }`
- Độ cao:
```ts
    const gear5Lift = isLuffyGear5Visual ? actor.luffyGear5LiftMeters : 0;
    const totalLift = flightLift + gear5Lift;
```
- Bóng thu nhỏ theo độ cao:
```ts
    const shadowShrink = gear5Lift > 0.05 ? 1 / (1 + gear5Lift * 0.14) : 1;
    rig.shadow.scale.set(2.55 * shadowShrink, 1, 1.85 * shadowShrink);
```
- Vòng dưới chân khi Gear 5:
```ts
      } else if (actor.heroId === 'luffy' && actor.luffyGear5Active) {
        rig.ringMaterial.color.setHex(0xf8fafc);
        rig.ringMaterial.opacity = 0.72 + 0.2 * Math.sin(this.simTime * 14);
        rig.ring.scale.setScalar(1.98);
```

### 6.3 Hỗ trợ `elevationMeters` trong `updateSpriteEffects`
```ts
      const elevOffset = fx.elevationMeters ?? 0;
      const groundY = this.groundHeightAt(this.tmp3D.x, this.tmp3D.z) + elevOffset;
```

### 6.4 Procedural Textures + Tia sét Ribbon + Rig Builders & Updaters

```ts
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

        // Tangent -> perpendicular side vector (crossed with up/forward for clean 3D visibility)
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
          // Slight vertical twist so aerial bolts read thick from every camera pitch
          sy = Math.abs(ty) * 0.35 + slen * 0.35;
          slen = Math.hypot(sx, sy, sz);
        }
        const inv = 1 / slen;
        const w0 = baseWidth * (1 - (s - 1) / segsPerBolt * 0.68);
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

        // Triangle 1: a, b, c
        arr[ptr++] = ax; arr[ptr++] = ay; arr[ptr++] = az;
        arr[ptr++] = bx; arr[ptr++] = by; arr[ptr++] = bz;
        arr[ptr++] = cx; arr[ptr++] = cy; arr[ptr++] = cz;
        // Triangle 2: b, d, c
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

    // Tapered swirling wind arcs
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

    // Radial wind burst ticks along ring rim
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

    // Subtle dark scorched crater depression + warm dust rim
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

    // Helper: draw tapered jagged fissure polyline as a filled polygon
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
        const j = (h - Math.floor(h)) - 0.5;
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

      // Warm stone rim highlight along one bevel edge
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

      // Deep dark fractured fissure
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.moveTo(left[0][0], left[0][1]);
      for (let i = 1; i < left.length; i++) ctx.lineTo(left[i][0], left[i][1]);
      for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath();
      ctx.fill();

      // Restrained crimson Haki ember seam only in inner primary fissures
      if (depth === 0) {
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.62)';
        ctx.lineWidth = Math.max(0.8, baseW * 0.26);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        const endIdx = Math.max(2, Math.floor(pts.length * 0.48));
        for (let i = 1; i <= endIdx; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        // Spawn 2 tapered secondary hairline branches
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

    // Concentric fractured crater lip arcs near center
    ctx.strokeStyle = 'rgba(9, 9, 11, 0.85)';
    ctx.lineWidth = 3.2;
    for (let c = 0; c < 6; c++) {
      const a0 = (c / 6) * Math.PI * 2 + 0.12;
      ctx.beginPath();
      ctx.arc(cx, cy, 42 + (c % 2) * 10, a0, a0 + 0.68);
      ctx.stroke();
    }

    // Crushed stone grit speckles around crater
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

    // 1. Gear 5 White Chakra & Cloud Halo around Luffy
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

    // 2. Ground Target Telegraph Ring & Impact Shadow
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
    const targetOuterRing = new THREE.Mesh(this.thinRingGeo, targetOuterRingMat);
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

    // 3. Colossal Bajrang Gun Arm & Fist — Matte Obsidian Armament Haki + Crimson Rim Glow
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

    // Subtle dark-crimson Armament Haki wrist seam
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

    // Clenched obsidian Haki palm + 4 defined curled knuckles + thumb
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

    // Soft Conqueror's Haki crimson radial aura glow behind/around fist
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

    // Swirling wispy wind vortex planes & soft cloud sprites around fist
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

    // Thick tapered lightning ribbons (white + Haki red + dark black Conqueror's Haki)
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

      // 1. White Gear 5 Chakra Aura & Cloud Scarf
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

      // 2. Ground Target Zone Telegraph during Ascend -> Charge -> Dive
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

      // 3. Colossal Bajrang Gun Arm & Fist (offset cleanly beside/behind Luffy so both read clearly!)
      const recScale =
        actor.luffyGear5Phase === 'recover'
          ? Math.max(0, 1 - ((actor.luffyGear5Elapsed - 1.02) / 0.18))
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
          const shoulderY = luffyY + 2.8 + pullbackM * 0.38;
          fistX = THREE.MathUtils.lerp(shoulderX, this.tmp3DTarget.x, p);
          fistZ = THREE.MathUtils.lerp(shoulderZ, this.tmp3DTarget.z, p);
          fistY = THREE.MathUtils.lerp(shoulderY, tGroundY + 2.0, p);
        } else if (actor.luffyGear5Phase === 'recover') {
          fistX = this.tmp3DTarget.x;
          fistZ = this.tmp3DTarget.z;
          fistY = tGroundY + 1.4;
        } else {
          // Hold fist raised behind-above-left of Luffy so glowing white Luffy stands clear in front!
          fistX = luffyX + backX * (2.2 + pullbackM * 0.65);
          fistZ = luffyZ + backZ * (2.2 + pullbackM * 0.65) - 1.4;
          fistY = luffyY + 2.4 + pullbackM * 0.48;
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

        // Swirling wind vortex planes & soft cloud sprites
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

        // Thick crackling white + crimson + dark Conqueror's Haki lightning ribbons
        const boltTick = Math.floor(this.simTime * 22);
        rig.hakiDarkBoltMat.opacity = 0.92 * recScale;
        rig.hakiRedBoltMat.opacity = 0.94 * recScale;
        rig.whiteBoltMat.opacity = 0.98 * recScale;

        WorldRenderer.fillBoltRibbons(
          rig.hakiDarkBoltPos, 5, 4, 0.85, 2.55, 0, 0.75, 0.14, ai * 23 + 19, boltTick + 5, false
        );
        (rig.hakiDarkBoltMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

        WorldRenderer.fillBoltRibbons(
          rig.hakiRedBoltPos, 7, 4, 0.85, 2.75, 0, 0.85, 0.11, ai * 17 + 7, boltTick + 3, false
        );
        (rig.hakiRedBoltMesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

        WorldRenderer.fillBoltRibbons(
          rig.whiteBoltPos, 6, 4, 0.8, 2.35, 0, 0.7, 0.085, ai * 13 + 1, boltTick, false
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

    // 1. Tapered Jagged Crater Ground Cracks Decal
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

    // 2. Feathered Radial Expanding Shockwave Planes (White outer + Crimson Haki inner)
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

    // 3. Soft Painted Billowing Anime Dust Cloud Sprites
    const dustGroup = new THREE.Group();
    root.add(dustGroup);
    const dustSprites: THREE.Sprite[] = [];
    const dustMats: THREE.SpriteMaterial[] = [];
    const dustColors = [0xf5f5f4, 0xd6d3d1, 0xa8a29e, 0xe7e5e4];
    for (let d = 0; d < 14; d++) {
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

    // 4. Flying Rock Chunks Debris (damped single bounce then rest)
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

    // 5. Thick Residual Conqueror's Haki & White Lightning Ribbons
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

      // Ground cracks
      rig.crackMesh.visible = prog.crackOpacity > 0.01;
      rig.crackMesh.scale.setScalar(r3d * 1.18);
      rig.crackMesh.rotation.z = (cr.id % 7) * 0.45;
      rig.crackMat.opacity = prog.crackOpacity;

      // Feathered expanding circular shockwaves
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

      // Billowing painted dust clouds
      rig.dustGroup.visible = prog.dustOpacity > 0.01;
      if (rig.dustGroup.visible) {
        for (let d = 0; d < rig.dustSprites.length; d++) {
          const sp = rig.dustSprites[d];
          const mat = rig.dustMats[d];
          const ringTier = d < 6 ? 0.34 : 0.76;
          const ang = (d / rig.dustSprites.length) * Math.PI * 2 + cr.id * 0.7 + prog.progress * 0.3;
          const radial = r3d * ringTier * prog.dustScale;
          const lift = (0.85 + (d % 4) * 0.42) * (0.45 + prog.progress * 1.15);
          sp.position.set(Math.cos(ang) * radial, lift, Math.sin(ang) * radial);
          const puffScale = (3.6 + (d % 3) * 1.45) * prog.dustScale;
          sp.scale.set(puffScale * 1.25, puffScale * 0.88, 1);
          mat.opacity = prog.dustOpacity * (ringTier < 0.5 ? 0.62 : 0.52);
        }
      }

      // Realistic single-bounce rock chunks that settle gently on ground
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

      // Residual thick Conqueror's Haki & White lightning ribbons over crater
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
```

### 6.5 Camera lift/zoom, vòng gọi render & dispose
1. Trong `updateCameraRig(snap, dt)`:
```ts
    const gear5LiftRatio = snap.player.luffyGear5Active
      ? THREE.MathUtils.clamp(snap.player.luffyGear5LiftMeters / 6.4, 0, 1)
      : 0;
    const effZoom = this.zoomScale * (1 + 0.3 * gear5LiftRatio);

    const targetX = this.tmp3D.x + aimDx3D * leadScale;
    const targetY = groundY + 1.1 + snap.player.luffyGear5LiftMeters * 0.48;
    const targetZ = this.tmp3D.z + aimDz3D * leadScale;
```
*(Nhớ dùng `effZoom` thay vì `this.zoomScale` khi tính `camCurrentPos`.)*

2. Trong `renderFrameFromEngine`:
```ts
    this.updateLuffyGear5Actors(snap);
    this.updateLuffyGear5Craters(snap);
```
   Và cộng `snap.luffyGear5Craters.length` vào `this.activeVfxCount`, thêm `g5Key` vào `this.lastRenderedStateKey`.

3. Trong `dispose()`:
```ts
    this.luffyGear5Pool.length = 0;
    this.luffyGear5CraterPool.length = 0;
```

---

## 7. (Tùy chọn) Fallback 2D Canvas

Nếu repo mới vẫn còn renderer 2D (`src/game/renderer.ts` + `src/game/heroCharacters.ts`):

### 7.1 `src/game/renderer.ts`
Thêm `luffyGear5Craters?: LuffyGear5CraterState[];` vào `RenderFrameState`, gọi:
- `this.renderLuffyGear5Craters(ctx, state.luffyGear5Craters, time);` (vẽ dưới chân nhân vật)
- `this.renderLuffyGear5Fists(ctx, state.player, state.bot, time);` (vẽ sau nhân vật)

```ts
  private renderLuffyGear5Craters(
    ctx: CanvasRenderingContext2D,
    craters: LuffyGear5CraterState[] | undefined,
    time: number
  ): void {
    if (!craters || craters.length === 0) return;
    for (const cr of craters) {
      const prog = computeLuffyGear5CraterProgress(cr.elapsed, cr.duration);
      ctx.save();
      ctx.translate(cr.x, cr.y);

      // Ground cracks
      if (prog.crackOpacity > 0.01) {
        ctx.save();
        ctx.globalAlpha = prog.crackOpacity;
        ctx.fillStyle = 'rgba(8, 10, 14, 0.72)';
        ctx.beginPath();
        ctx.ellipse(0, 0, cr.radius * 0.56, cr.radius * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + (cr.id % 5) * 0.19;
          const len = cr.radius * (0.68 + ((k * 37) % 30) / 100);
          ctx.strokeStyle = '#09090b';
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a + 0.12) * len * 0.48, Math.sin(a + 0.12) * len * 0.38);
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len * 0.76);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(220, 38, 38, 0.65)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Circular shockwave
      if (prog.shockwaveOpacity > 0.01) {
        ctx.save();
        ctx.globalAlpha = prog.shockwaveOpacity;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6 * prog.shockwaveOpacity + 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, cr.radius * prog.shockwaveScale, cr.radius * prog.shockwaveScale * 0.78, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, cr.radius * prog.shockwaveScale * 0.88, cr.radius * prog.shockwaveScale * 0.68, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Billowing dust cloud
      if (prog.dustOpacity > 0.01) {
        ctx.save();
        ctx.globalAlpha = prog.dustOpacity * 0.62;
        for (let d = 0; d < 10; d++) {
          const da = (d / 10) * Math.PI * 2 + time * 0.25 + cr.id;
          const dist = cr.radius * 0.52 * prog.dustScale;
          const pr = 24 + (d % 3) * 10 * prog.dustScale;
          ctx.fillStyle = d % 2 === 0 ? '#e7e5e4' : '#a8a29e';
          ctx.beginPath();
          ctx.arc(Math.cos(da) * dist, Math.sin(da) * dist * 0.74 - 12 * prog.progress, pr, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Residual Conqueror's Haki lightning
      if (prog.lightningOpacity > 0.02) {
        ctx.save();
        ctx.globalAlpha = prog.lightningOpacity;
        for (let b = 0; b < 6; b++) {
          const ba = ((b + Math.floor(time * 16)) * 2.13 + cr.id) % (Math.PI * 2);
          const r0 = cr.radius * 0.2;
          const r1 = cr.radius * 0.88;
          ctx.strokeStyle = b % 3 === 0 ? '#ffffff' : b % 2 === 0 ? '#ef4444' : '#450a0a';
          ctx.lineWidth = b % 3 === 0 ? 2 : 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ba) * r0, Math.sin(ba) * r0 * 0.75);
          ctx.lineTo(Math.cos(ba + 0.16) * r1 * 0.55, Math.sin(ba + 0.16) * r1 * 0.4 - 10);
          ctx.lineTo(Math.cos(ba - 0.08) * r1, Math.sin(ba - 0.08) * r1 * 0.75);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
    }
  }

  private renderLuffyGear5Fists(
    ctx: CanvasRenderingContext2D,
    player: Player,
    bot: Player | null,
    time: number
  ): void {
    const actors = bot ? [player, bot] : [player];
    for (const actor of actors) {
      if (actor.hp <= 0 || actor.heroId !== 'luffy' || !actor.luffyGear5Active) continue;
      const kin = computeLuffyGear5Kinematics(
        actor.luffyGear5Active,
        actor.luffyGear5Elapsed,
        actor.luffyGear5StartX,
        actor.luffyGear5StartY,
        actor.luffyGear5TargetX,
        actor.luffyGear5TargetY,
        actor.facingAngle
      );
      if (!kin.active) continue;

      if (kin.phase === 'ascend' || kin.phase === 'charge' || kin.phase === 'dive') {
        ctx.save();
        ctx.translate(actor.luffyGear5TargetX, actor.luffyGear5TargetY);
        ctx.fillStyle = 'rgba(15, 10, 14, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 195 * 0.85, 195 * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.82)';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (!kin.fistVisible || kin.fistScale <= 0.05) continue;
      const liftPx = kin.liftMeters * 14;
      const pullPx = kin.armPullback * 48;
      const fistX = actor.x - Math.cos(kin.aimAngle) * pullPx;
      const fistY = actor.y - liftPx - Math.sin(kin.aimAngle) * pullPx * 0.5 - 24;
      const fistR = 14 * kin.fistScale;

      ctx.save();
      ctx.translate(fistX, fistY);

      // Swirling wind & white cloud vortex around fist
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
      ctx.lineWidth = 4;
      for (let v = 0; v < 2; v++) {
        ctx.beginPath();
        ctx.ellipse(0, 0, fistR * (1.28 + v * 0.2), fistR * (0.76 + v * 0.14), time * (v === 0 ? 5 : -4), 0, Math.PI * 1.45);
        ctx.stroke();
      }

      // Colossal Haki fist
      ctx.fillStyle = '#0f0c12';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, fistR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // White & black-red Conqueror's Haki lightning arcs
      for (let b = 0; b < 6; b++) {
        const a = time * 12 + b * (Math.PI / 3);
        ctx.strokeStyle = b % 2 === 0 ? '#ffffff' : '#ef4444';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * fistR * 0.8, Math.sin(a) * fistR * 0.8);
        ctx.lineTo(Math.cos(a + 0.3) * fistR * 1.45, Math.sin(a + 0.3) * fistR * 1.45);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
```

### 7.2 `src/game/heroCharacters.ts` (`drawLuffy`)
```ts
  const gear5 = player.luffyGear5Active;
  const gear5Kin = gear5
    ? computeLuffyGear5Kinematics(
        true,
        player.luffyGear5Elapsed,
        player.luffyGear5StartX,
        player.luffyGear5StartY,
        player.luffyGear5TargetX,
        player.luffyGear5TargetY,
        player.facingAngle
      )
    : null;
  const liftY = gear5Kin ? -gear5Kin.liftMeters * 14 : 0;
```
Khi `gear5` bật:
- Vẽ vòng hào quang trắng sau thân (`#ffffff`), đổi màu áo/quần/tóc sang trắng (`#ffffff` / `#f8fafc`), thêm 4 cụm mây Nika quanh vai, thay mũ rơm bằng tóc lửa trắng bồng bềnh (`!gear5` mới vẽ mũ rơm).

---

## 8. Những lỗi đồ họa đã tránh (AI mới KHÔNG ĐƯỢC phá)
1. **Không dùng `LineSegments` 1px cho tia sét Haki**: WebGL chỉ vẽ được dày 1px nên nhìn rất yếu -> phải dùng mesh dải ribbon tam giác `fillBoltRibbons`.
2. **Không dùng `SphereGeometry` cho mây/bụi**: nhìn cứng như bóng nhựa xám -> phải dùng `THREE.Sprite` + `getGear5CloudTexture()`.
3. **Không dùng `Math.abs(h)` cho mảnh đá nảy**: đá sẽ bay mãi không dừng -> giữ đúng vật lý nảy tắt dần 1 lần (`tLand1` / `tLand2`).
4. **Nắm đấm Haki màu đen obsidian (`0x0e0914`, emissive `0x5c0a14`) + vòng cổ tay đỏ thẫm (`0x1c0810`, emissive `0x7f1d1d`)**: tránh làm đỏ bóng kiểu nhựa.
5. **Không spawn `fxstart_xiangpijuquan` khi chạm đất**: sprite đó bị kéo dài ngang giống tia laser -> chỉ dùng 5 `sakuga_*_impact_*` + `normal_bullet_blow`.
6. **Tách 2 dòng floating text** (`'BAJRANG GUN!'` và `` `HỒI E · +${shieldAmt} KHIÊN` ``) để không bị cắt ngang màn hình.

---

## 9. Kiểm tra nhanh sau khi tích hợp
- Chạy unit test: `npx tsx --test src/game/luffyGear5.test.ts`
- Build & kiểm tra type: `npm run build` và `npx tsc --noEmit`
- Trong game:
  - Chọn Luffy, dùng E rồi bấm R -> **chiêu E phải về 0s ngay lập tức**.
  - R phải hiển thị **vòng tròn area targeting** (`castRange: 420`, `radius: 195`).
  - Trong lúc R bay lên & gồng đấm: thấy Luffy trắng phát sáng tách biệt rõ với nắm đấm Haki đen khổng lồ phía sau, vòng xoáy gió + mây trắng + sét đen-đỏ-trắng, camera hơi zoom/nâng nhẹ theo Luffy.
  - Khi đáp đất: sóng xung kích tròn, hố nứt sắc nét, mây bụi mềm, đá văng rơi xuống nằm yên, kẻ địch bị hất văng ra ngoài + choáng `1.1s`, Luffy nhận khiên `15% HP`.
  - Sau `1.48s`: Luffy trở về trạng thái bình thường, không kẹt animation hay kẹt input.
