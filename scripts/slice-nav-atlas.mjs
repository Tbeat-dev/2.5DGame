import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ATLAS_INPUT = path.resolve('public/assets/aistudio/image_372a3eb9.png');
const OUT_PNG_DIR = path.resolve('public/assets/ui/nav');
const OUT_MANIFEST = path.resolve('src/ui/navAtlasManifest.ts');

// Pure Node PNG reader/writer using built-in zlib so no external native binary is required.
function readPngRgba(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8);
  if (sig.toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`Invalid PNG signature in ${filePath}`);
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idats = [];

  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
    pos += 12 + len;
  }

  if (bitDepth !== 8 || colorType !== 6) {
    throw new Error(`Expected 8-bit RGBA PNG, got bitDepth=${bitDepth}, colorType=${colorType}`);
  }

  const raw = zlib.inflateSync(Buffer.concat(idats));
  const bpp = 4;
  const stride = width * bpp;
  const rgba = Buffer.alloc(width * height * 4);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const outStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowStart + 1 + x];
      const a = x >= bpp ? rgba[outStart + x - bpp] : 0;
      const b = y > 0 ? rgba[outStart - stride + x] : 0;
      const c = x >= bpp && y > 0 ? rgba[outStart - stride + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        recon = (val + pr) & 0xff;
      }
      rgba[outStart + x] = recon;
    }
  }
  return { width, height, rgba };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, 'ascii');
  data.copy(out, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}

function cropRgba(src, srcW, x, y, w, h) {
  const out = Buffer.alloc(w * h * 4);
  for (let row = 0; row < h; row++) {
    const srcOff = ((y + row) * srcW + x) * 4;
    const dstOff = row * w * 4;
    src.copy(out, dstOff, srcOff, srcOff + w * 4);
  }
  return out;
}

function writePngRgba(filePath, width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * (stride + 1);
    raw[rowOff] = 1; // Sub filter for good compression
    const srcOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? rgba[srcOff + x - 4] : 0;
      raw[rowOff + 1 + x] = (rgba[srcOff + x] - left) & 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}

const BAR_META = [
  // Column 0
  { name: 'rune_vortex', label: 'Vòng Ấn Cổ Ngữ', category: 'menu', hasCenterEmblem: true },
  { name: 'vortex', label: 'Xoáy Năng Lượng', category: 'quest', hasCenterEmblem: true },
  { name: 'compass', label: 'La Bàn Tinh Tú', category: 'chapter', hasCenterEmblem: true },
  { name: 'floral', label: 'Hoa Văn Thánh Địa', category: 'menu', hasCenterEmblem: true },
  { name: 'hex_arcane', label: 'Lục Giác Ma Pháp', category: 'hud', hasCenterEmblem: false },
  { name: 'sylvan_leaf', label: 'Lá Rừng Thánh Địa', category: 'chapter', hasCenterEmblem: true },
  // Column 1
  { name: 'flame', label: 'Hỏa Diệm', category: 'skill', hasCenterEmblem: true },
  { name: 'wave', label: 'Thủy Triều', category: 'skill', hasCenterEmblem: true },
  { name: 'lightning', label: 'Lôi Điện', category: 'skill', hasCenterEmblem: true },
  { name: 'winged', label: 'Dực Thánh Quang', category: 'cta', hasCenterEmblem: true },
  { name: 'crystal', label: 'Tinh Thể Băng', category: 'quest', hasCenterEmblem: true },
  { name: 'star', label: 'Tinh Tú Hoàng Kim', category: 'menu', hasCenterEmblem: true },
  // Column 2
  { name: 'lotus_crest', label: 'Liên Hoa Vương Miện', category: 'chapter', hasCenterEmblem: true },
  { name: 'lotus_wave', label: 'Liên Hoa Sóng Bạc', category: 'menu', hasCenterEmblem: true },
  { name: 'cloud_lotus', label: 'Vân Hoa Sen', category: 'quest', hasCenterEmblem: true },
  { name: 'crescent', label: 'Nguyệt Quang', category: 'hud', hasCenterEmblem: true },
  { name: 'sanctum_crown', label: 'Đền Cổ Vương Đỉnh', category: 'chapter', hasCenterEmblem: true },
  { name: 'scroll_diamond', label: 'Quyển Trục Bạc', category: 'hud', hasCenterEmblem: true },
];

const CAPSULE_META = [
  { name: 'capsule_sm', label: 'Nút Nhỏ', category: 'tab' },
  { name: 'capsule_wide', label: 'Nút Rộng', category: 'tab' },
  { name: 'capsule_ornate', label: 'Nút Hoa Văn', category: 'cta' },
  { name: 'capsule_glow', label: 'Nút Phát Sáng', category: 'cta' },
];

const ICON_NAMES = [
  'icon_rune',
  'icon_vortex',
  'icon_compass',
  'icon_lightning',
  'icon_lotus',
  'icon_crescent',
  'icon_flame',
  'icon_diamond',
  'icon_sparkle',
];

function main() {
  const { width: atlasW, height: atlasH, rgba } = readPngRgba(ATLAS_INPUT);
  fs.mkdirSync(OUT_PNG_DIR, { recursive: true });

  const alphaAt = (x, y) => rgba[(y * atlasW + x) * 4 + 3];

  const findMinX = (xFrom, xTo, yFrom, yTo) => {
    let bestX = xFrom;
    let bestVal = Infinity;
    for (let x = xFrom; x <= xTo; x++) {
      let s = 0;
      for (let y = yFrom; y <= yTo; y++) s += alphaAt(x, y);
      if (s < bestVal) {
        bestVal = s;
        bestX = x;
      }
    }
    return bestX;
  };

  const findMinY = (yFrom, yTo, xFrom, xTo) => {
    let bestY = yFrom;
    let bestVal = Infinity;
    for (let y = yFrom; y <= yTo; y++) {
      let s = 0;
      for (let x = xFrom; x <= xTo; x++) s += alphaAt(x, y);
      if (s < bestVal) {
        bestVal = s;
        bestY = y;
      }
    }
    return bestY;
  };

  const expandWithGlow = (core, limit, alphaThresh = 24) => {
    let x0 = core.x;
    let y0 = core.y;
    let x1 = core.x + core.w - 1;
    let y1 = core.y + core.h - 1;

    while (x0 > limit.x0) {
      let mx = 0;
      for (let yy = Math.max(limit.y0, y0 - 4); yy <= Math.min(limit.y1, y1 + 4); yy++) {
        mx = Math.max(mx, alphaAt(x0 - 1, yy));
      }
      if (mx <= alphaThresh) break;
      x0--;
    }
    while (x1 < limit.x1) {
      let mx = 0;
      for (let yy = Math.max(limit.y0, y0 - 4); yy <= Math.min(limit.y1, y1 + 4); yy++) {
        mx = Math.max(mx, alphaAt(x1 + 1, yy));
      }
      if (mx <= alphaThresh) break;
      x1++;
    }
    while (y0 > limit.y0) {
      let mx = 0;
      for (let xx = x0; xx <= x1; xx++) mx = Math.max(mx, alphaAt(xx, y0 - 1));
      if (mx <= alphaThresh) break;
      y0--;
    }
    while (y1 < limit.y1) {
      let mx = 0;
      for (let xx = x0; xx <= x1; xx++) mx = Math.max(mx, alphaAt(xx, y1 + 1));
      if (mx <= alphaThresh) break;
      y1++;
    }
    return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  };

  const colSplit1 = findMinX(590, 645, 20, 645);
  const colSplit2 = findMinX(1150, 1210, 20, 645);
  const colBounds = [
    [0, colSplit1],
    [colSplit1, colSplit2],
    [colSplit2, atlasW - 1],
  ];

  const bars = [];
  let barIdx = 0;

  colBounds.forEach(([cx0, cx1]) => {
    const segs = [];
    let active = false;
    let sy = 0;
    for (let y = 0; y < 650; y++) {
      let cnt = 0;
      for (let x = cx0; x <= cx1; x++) if (alphaAt(x, y) > 120) cnt++;
      if (cnt > 5 && !active) {
        active = true;
        sy = y;
      } else if (cnt <= 5 && active) {
        active = false;
        segs.push([sy, y - 1]);
      }
    }

    segs.forEach(([sy0, sy1], ri) => {
      const yMinSearch = ri === 0 ? 0 : segs[ri - 1][1];
      const yMaxSearch = ri === segs.length - 1 ? 650 : segs[ri + 1][0];
      const topY = ri === 0 ? Math.max(0, findMinY(0, sy0, cx0, cx1)) : findMinY(yMinSearch, sy0, cx0, cx1);
      const botY = findMinY(sy1, yMaxSearch, cx0, cx1);

      let minX = cx1;
      let maxX = cx0;
      for (let x = cx0; x <= cx1; x++) {
        for (let y = topY; y <= botY; y++) {
          if (alphaAt(x, y) > 24) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            break;
          }
        }
      }
      let minY = botY;
      let maxY = topY;
      for (let y = topY; y <= botY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (alphaAt(x, y) > 24) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            break;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;

      // Analyze clean horizontal rail runs automatically
      const colDiff = new Float64Array(bw);
      for (let lx = 1; lx < bw; lx++) {
        let diff = 0;
        for (let ly = 0; ly < bh; ly++) {
          const i1 = ((minY + ly) * atlasW + minX + lx) * 4;
          const i0 = ((minY + ly) * atlasW + minX + lx - 1) * 4;
          diff +=
            Math.abs(rgba[i1] - rgba[i0]) +
            Math.abs(rgba[i1 + 1] - rgba[i0 + 1]) +
            Math.abs(rgba[i1 + 2] - rgba[i0 + 2]) +
            Math.abs(rgba[i1 + 3] - rgba[i0 + 3]);
        }
        colDiff[lx] = diff / bh;
      }

      const meta = BAR_META[barIdx];
      const midBandLo = meta.hasCenterEmblem ? 0.42 : 0.44;
      const midBandHi = meta.hasCenterEmblem ? 0.58 : 0.56;
      const y0 = Math.round(minY + bh * midBandLo);
      const y1 = Math.round(minY + bh * midBandHi);
      const isRailCol = new Uint8Array(bw);
      for (let lx = 2; lx < bw - 2; lx++) {
        let bright = 0;
        for (let y = y0; y <= y1; y++) {
          const i = (y * atlasW + minX + lx) * 4;
          if (rgba[i + 3] > 180 && (rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3 > 158) {
            bright++;
          }
        }
        if (bright === 0 && colDiff[lx] < 16) isRailCol[lx] = 1;
      }

      const runs = [];
      let rs = -1;
      for (let lx = 0; lx <= bw; lx++) {
        if (lx < bw && isRailCol[lx]) {
          if (rs < 0) rs = lx;
        } else if (rs >= 0) {
          if (lx - rs >= 8) runs.push([rs, lx - 1]);
          rs = -1;
        }
      }

      let slices;
      if (!meta.hasCenterEmblem) {
        // 3-zone bar (no center emblem)
        const midRun = runs.find((r) => r[0] < bw * 0.5 && r[1] > bw * 0.5) ?? [
          Math.round(bw * 0.45),
          Math.round(bw * 0.58),
        ];
        const leftEdgeRun = runs.find((r) => r[0] > bw * 0.08 && r[1] < bw * 0.4) ?? midRun;
        const rightEdgeRun =
          [...runs].reverse().find((r) => r[0] > bw * 0.6 && r[1] < bw * 0.92) ?? midRun;
        const sliceLeft = leftEdgeRun[0] + 2;
        const sliceRight = bw - (rightEdgeRun[1] - 2);
        slices = {
          mode: '3-zone',
          leftCapW: sliceLeft,
          rightCapW: sliceRight,
          midRailX: midRun[0] + 2,
          midRailW: Math.max(8, midRun[1] - midRun[0] - 4),
          centerX: 0,
          centerW: 0,
          leftRailX: midRun[0] + 2,
          leftRailW: Math.max(8, midRun[1] - midRun[0] - 4),
          rightRailX: midRun[0] + 2,
          rightRailW: Math.max(8, midRun[1] - midRun[0] - 4),
        };
      } else {
        // 5-zone bar (leftCap + leftRail + centerEmblem + rightRail + rightCap)
        const leftRuns = runs.filter((r) => r[1] < bw * 0.47 && r[0] > bw * 0.08);
        const rightRuns = runs.filter((r) => r[0] > bw * 0.53 && r[1] < bw * 0.92);
        const firstL = leftRuns[0] ?? [Math.round(bw * 0.16), Math.round(bw * 0.24)];
        const lastL = leftRuns[leftRuns.length - 1] ?? firstL;
        const firstR = rightRuns[0] ?? [Math.round(bw * 0.72), Math.round(bw * 0.8)];
        const lastR = rightRuns[rightRuns.length - 1] ?? firstR;

        // Pick longest clean run on each side for tiling/stretching
        const bestL = leftRuns.reduce(
          (best, r) => (r[1] - r[0] > best[1] - best[0] ? r : best),
          firstL
        );
        const bestR = rightRuns.reduce(
          (best, r) => (r[1] - r[0] > best[1] - best[0] ? r : best),
          lastR
        );

        const leftCapW = Math.min(firstL[0] + 2, Math.round(bw * 0.24));
        const rightCapStart = Math.max(lastR[1] - 2, Math.round(bw * 0.76));
        const rightCapW = bw - rightCapStart;
        const centerStart = lastL[1] - 1;
        const centerEnd = firstR[0] + 1;

        slices = {
          mode: '5-zone',
          leftCapW,
          rightCapW,
          centerX: centerStart,
          centerW: Math.max(16, centerEnd - centerStart),
          leftRailX: bestL[0] + 2,
          leftRailW: Math.max(8, bestL[1] - bestL[0] - 4),
          rightRailX: bestR[0] + 2,
          rightRailW: Math.max(8, bestR[1] - bestR[0] - 4),
          midRailX: bestL[0] + 2,
          midRailW: Math.max(8, bestL[1] - bestL[0] - 4),
        };
      }

      const fileName = `nav_${String(barIdx + 1).padStart(2, '0')}_${meta.name}.png`;
      const cropped = cropRgba(rgba, atlasW, minX, minY, bw, bh);
      writePngRgba(path.join(OUT_PNG_DIR, fileName), bw, bh, cropped);

      bars.push({
        index: barIdx,
        name: meta.name,
        label: meta.label,
        category: meta.category,
        file: `/assets/ui/nav/${fileName}`,
        x: minX,
        y: minY,
        width: bw,
        height: bh,
        ...slices,
      });
      barIdx++;
    });
  });

  // Slice 4 compact button capsules (bottom right)
  const capSeeds = [
    { core: { x: 1349, y: 662, w: 124, h: 48 }, limit: { x0: 1332, x1: 1479, y0: 650, y1: 718 } },
    { core: { x: 1514, y: 662, w: 211, h: 48 }, limit: { x0: 1505, x1: 1740, y0: 650, y1: 718 } },
    { core: { x: 1346, y: 726, w: 187, h: 46 }, limit: { x0: 1332, x1: 1548, y0: 718, y1: 778 } },
    { core: { x: 1566, y: 726, w: 182, h: 46 }, limit: { x0: 1550, x1: 1765, y0: 718, y1: 778 } },
  ];

  capSeeds.forEach((seed, idx) => {
    const meta = CAPSULE_META[idx];
    const box = expandWithGlow(seed.core, seed.limit, 26);
    // Clean flat middle horizontal slice for capsule
    const midX = Math.round(box.width * 0.35);
    const midW = Math.round(box.width * 0.3);
    const leftCapW = Math.round(box.width * 0.24);
    const rightCapW = Math.round(box.width * 0.24);

    const fileName = `nav_${String(barIdx + 1).padStart(2, '0')}_${meta.name}.png`;
    const cropped = cropRgba(rgba, atlasW, box.x, box.y, box.width, box.height);
    writePngRgba(path.join(OUT_PNG_DIR, fileName), box.width, box.height, cropped);

    bars.push({
      index: barIdx,
      name: meta.name,
      label: meta.label,
      category: meta.category,
      file: `/assets/ui/nav/${fileName}`,
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      mode: '3-zone',
      leftCapW,
      rightCapW,
      centerX: 0,
      centerW: 0,
      leftRailX: midX,
      leftRailW: midW,
      rightRailX: midX,
      rightRailW: midW,
      midRailX: midX,
      midRailW: midW,
    });
    barIdx++;
  });

  // Slice 9 emblem icons
  let inIcon = false;
  let ix0 = 0;
  const iconRanges = [];
  for (let x = 0; x <= 840; x++) {
    let cnt = 0;
    for (let y = 660; y <= 738; y++) if (alphaAt(x, y) > 140) cnt++;
    if (cnt > 2 && !inIcon) {
      inIcon = true;
      ix0 = x;
    } else if (cnt <= 2 && inIcon) {
      inIcon = false;
      if (x - ix0 > 20) iconRanges.push([ix0, x - 1]);
    }
  }

  const icons = iconRanges.map(([rx0, rx1], i) => {
    const limit = {
      x0: i === 0 ? 0 : Math.floor((iconRanges[i - 1][1] + rx0) / 2),
      x1: i === iconRanges.length - 1 ? 840 : Math.floor((rx1 + iconRanges[i + 1][0]) / 2),
      y0: 648,
      y1: 752,
    };
    let minY = 752;
    let maxY = 648;
    for (let y = 655; y <= 745; y++) {
      for (let x = rx0; x <= rx1; x++) {
        if (alphaAt(x, y) > 90) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          break;
        }
      }
    }
    const box = expandWithGlow(
      { x: rx0, y: minY, w: rx1 - rx0 + 1, h: maxY - minY + 1 },
      limit,
      24
    );
    const name = ICON_NAMES[i] ?? `icon_${i + 1}`;
    const fileName = `${name}.png`;
    const cropped = cropRgba(rgba, atlasW, box.x, box.y, box.width, box.height);
    writePngRgba(path.join(OUT_PNG_DIR, fileName), box.width, box.height, cropped);
    return {
      index: i,
      name,
      file: `/assets/ui/nav/${fileName}`,
      ...box,
    };
  });

  // Slice 4 ornate horizontal dividers
  const dividerSeeds = [
    { name: 'divider_arcane', core: { x: 430, y: 772, w: 170, h: 22 }, limit: { x0: 416, x1: 615, y0: 756, y1: 806 } },
    { name: 'divider_star', core: { x: 638, y: 769, w: 262, h: 25 }, limit: { x0: 622, x1: 915, y0: 756, y1: 806 } },
    { name: 'divider_crescent', core: { x: 35, y: 829, w: 365, h: 28 }, limit: { x0: 20, x1: 404, y0: 810, y1: 874 } },
    { name: 'divider_lotus', core: { x: 462, y: 823, w: 330, h: 40 }, limit: { x0: 455, x1: 802, y0: 810, y1: 876 } },
  ];

  const dividers = dividerSeeds.map((seed, i) => {
    const box = expandWithGlow(seed.core, seed.limit, 24);
    const fileName = `${seed.name}.png`;
    const cropped = cropRgba(rgba, atlasW, box.x, box.y, box.width, box.height);
    writePngRgba(path.join(OUT_PNG_DIR, fileName), box.width, box.height, cropped);
    return {
      index: i,
      name: seed.name,
      file: `/assets/ui/nav/${fileName}`,
      ...box,
    };
  });

  const manifestTs = `// Auto-generated by scripts/slice-nav-atlas.mjs from public/assets/aistudio/image_372a3eb9.png
// Do not hand-edit coordinates; re-run the slicer script if the atlas changes.

export const NAV_ATLAS_IMAGE_URL = '/assets/aistudio/image_372a3eb9.png';
export const NAV_ATLAS_WIDTH = ${atlasW};
export const NAV_ATLAS_HEIGHT = ${atlasH};

export type NavBarCategory = 'menu' | 'quest' | 'chapter' | 'skill' | 'hud' | 'cta' | 'tab';
export type NavBarSliceMode = '3-zone' | '5-zone';

export interface NavBarSpriteSpec {
  readonly index: number;
  readonly name: string;
  readonly label: string;
  readonly category: NavBarCategory;
  readonly file: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly mode: NavBarSliceMode;
  readonly leftCapW: number;
  readonly rightCapW: number;
  readonly centerX: number;
  readonly centerW: number;
  readonly leftRailX: number;
  readonly leftRailW: number;
  readonly rightRailX: number;
  readonly rightRailW: number;
  readonly midRailX: number;
  readonly midRailW: number;
}

export interface NavEmblemSpriteSpec {
  readonly index: number;
  readonly name: string;
  readonly file: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface NavDividerSpriteSpec {
  readonly index: number;
  readonly name: string;
  readonly file: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const NAV_BAR_SPRITES: readonly NavBarSpriteSpec[] = ${JSON.stringify(bars, null, 2)} as const;

export const NAV_EMBLEM_SPRITES: readonly NavEmblemSpriteSpec[] = ${JSON.stringify(icons, null, 2)} as const;

export const NAV_DIVIDER_SPRITES: readonly NavDividerSpriteSpec[] = ${JSON.stringify(dividers, null, 2)} as const;

export type NavBarName =
  | 'rune_vortex'
  | 'vortex'
  | 'compass'
  | 'floral'
  | 'hex_arcane'
  | 'sylvan_leaf'
  | 'flame'
  | 'wave'
  | 'lightning'
  | 'winged'
  | 'crystal'
  | 'star'
  | 'lotus_crest'
  | 'lotus_wave'
  | 'cloud_lotus'
  | 'crescent'
  | 'sanctum_crown'
  | 'scroll_diamond'
  | 'capsule_sm'
  | 'capsule_wide'
  | 'capsule_ornate'
  | 'capsule_glow';

export type NavEmblemName =
  | 'icon_rune'
  | 'icon_vortex'
  | 'icon_compass'
  | 'icon_lightning'
  | 'icon_lotus'
  | 'icon_crescent'
  | 'icon_flame'
  | 'icon_diamond'
  | 'icon_sparkle';

export type NavDividerName =
  | 'divider_arcane'
  | 'divider_star'
  | 'divider_crescent'
  | 'divider_lotus';
`;

  fs.mkdirSync(path.dirname(OUT_MANIFEST), { recursive: true });
  fs.writeFileSync(OUT_MANIFEST, manifestTs);
  console.log(
    `Sliced ${bars.length} navigation bars, ${icons.length} emblems, ${dividers.length} dividers -> ${OUT_PNG_DIR}`
  );
  console.log(`Wrote manifest -> ${OUT_MANIFEST}`);
}

main();
