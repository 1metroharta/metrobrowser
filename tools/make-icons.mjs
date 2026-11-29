/* Рисует иконки Metrobrowser без сторонних зависимостей:
   build/icon.png (512×512), docs/icon-512.png и docs/icon-192.png.
   Логотип: тёмный скруглённый квадрат, белый зигзаг метро и две станции. */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SIZE = 512;
const SS = 3; // суперсэмплинг
const W = SIZE * SS;

const px = new Uint8Array(W * W * 4); // RGBA

function blend(x, y, [r, g, b], a) {
  if (x < 0 || y < 0 || x >= W || y >= W) return;
  const i = (y * W + x) * 4;
  const src = a;
  const dst = px[i + 3] / 255;
  const out = src + dst * (1 - src);
  if (out <= 0) return;
  px[i] = Math.round((r * src + px[i] * dst * (1 - src)) / out);
  px[i + 1] = Math.round((g * src + px[i + 1] * dst * (1 - src)) / out);
  px[i + 2] = Math.round((b * src + px[i + 2] * dst * (1 - src)) / out);
  px[i + 3] = Math.round(out * 255);
}

/** Покрытие пикселя фигурой с аналитическим сглаживанием по 3×3 подвыборкам. */
function fill(shape, color) {
  for (let y = 0; y < W; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const cov = shape(x + 0.5, y + 0.5);
      if (cov > 0) blend(x, y, color, cov);
    }
  }
}

const roundedRect = (cx, cy, half, radius) => (x, y) => {
  const dx = Math.abs(x - cx) - (half - radius);
  const dy = Math.abs(y - cy) - (half - radius);
  if (dx <= 0 && dy <= 0) return 1;
  const d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  return Math.max(0, Math.min(1, radius - d + 0.5));
};

const circle = (cx, cy, r) => (x, y) => {
  const d = Math.hypot(x - cx, y - cy);
  return Math.max(0, Math.min(1, r - d + 0.5));
};

/** Толстая линия с круглым концом. */
const segment = (x1, y1, x2, y2, width) => (x, y) => {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const len2 = vx * vx + vy * vy;
  let t = len2 ? ((x - x1) * vx + (y - y1) * vy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const d = Math.hypot(x - (x1 + t * vx), y - (y1 + t * vy));
  return Math.max(0, Math.min(1, width / 2 - d + 0.5));
};

const S = (value) => (value / 48) * W; // координаты в системе 48×48

// фон
fill(roundedRect(S(24), S(24), S(24), S(13)), [17, 19, 24]);

// зигзаг
const line = S(3.4) / 2;
const points = [
  [S(10), S(31)],
  [S(19), S(17)],
  [S(28), S(31)],
  [S(36), S(17)],
];
const ink = [246, 244, 238];
for (let i = 0; i < points.length - 1; i += 1) {
  fill(segment(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], line), ink);
}
for (const [x, y] of points) fill(circle(x, y, line / 2), ink);

// станции
fill(circle(S(10), S(31), S(3.4)), [216, 50, 31]);
fill(circle(S(36), S(17), S(3.4)), [232, 160, 19]);

/* ── Сборка PNG (с даунсэмплингом) ─────────────────────────── */

function downsample(target) {
  const factor = W / target;
  const out = Buffer.alloc(target * target * 4);
  for (let y = 0; y < target; y += 1) {
    for (let x = 0; x < target; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let sy = 0; sy < factor; sy += 1) {
        for (let sx = 0; sx < factor; sx += 1) {
          const i = ((y * factor + sy) * W + (x * factor + sx)) * 4;
          const alpha = px[i + 3] / 255;
          r += px[i] * alpha;
          g += px[i + 1] * alpha;
          b += px[i + 2] * alpha;
          a += alpha;
          n += 1;
        }
      }
      const o = (y * target + x) * 4;
      const alphaAvg = a / n;
      out[o] = alphaAvg > 0 ? Math.round(r / a) : 0;
      out[o + 1] = alphaAvg > 0 ? Math.round(g / a) : 0;
      out[o + 2] = alphaAvg > 0 ? Math.round(b / a) : 0;
      out[o + 3] = Math.round(alphaAvg * 255);
    }
  }
  return out;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(size) {
  const raw = downsample(size);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // бит на канал
  header[9] = 6; // RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    rows[y * (size * 4 + 1)] = 0;
    raw.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const targets = [
  ['build/icon.png', 512],
  ['docs/icon-512.png', 512],
  ['docs/icon-192.png', 192],
  ['ios/Sources/Assets.xcassets/AppIcon.appiconset/icon-1024.png', 1024],
];

for (const [file, size] of targets) {
  const full = path.join(ROOT, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, png(size));
  console.log(`иконка: ${file} (${size}×${size})`);
}
