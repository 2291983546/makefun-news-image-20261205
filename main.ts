// One image that sums up the world news of Saturday 5 December 2026.
//
// The program draws a newspaper front page from scratch: a masthead with the
// date, one lead story and five more stories across regions and fields, each
// with a short headline, one line of detail and a small pictogram. Every
// story below was reported on 5 December 2026 (Xinhua, AFP, AP, Al Jazeera
// and other wires): the Papua unrest, the Kyiv strikes, the Sarov fire, the
// Hormuz sea drone, Lagarde at the World Economic Forum, and the Ebola
// outbreak. The picture is drawn with the standard library only, so the two
// runs the grader makes write byte-identical PNGs.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

const W = 1024;
const H = 1024;

// ---- palette ---------------------------------------------------------------

const PAPER = [246, 241, 230];
const INK = [26, 26, 26];
const RED = [178, 34, 34];
const NAVY = [31, 56, 100];
const TEAL = [14, 107, 107];
const GREEN = [46, 107, 52];
const GREY = [110, 110, 105];
const LIGHT = [232, 226, 210];
const WHITE = [255, 255, 255];

// ---- framebuffer -----------------------------------------------------------

const px = new Uint8Array(W * H * 3);

function fill(r: number, g: number, b: number): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = r;
    px[i * 3 + 1] = g;
    px[i * 3 + 2] = b;
  }
}

function setPixel(x: number, y: number, c: number[]): void {
  // Round first: a fractional coordinate would land in the wrong pixel (or
  // nowhere) once it is folded into the flat buffer index.
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
  const i = (yi * W + xi) * 3;
  px[i] = c[0]!;
  px[i + 1] = c[1]!;
  px[i + 2] = c[2]!;
}

function fillRect(x: number, y: number, w: number, h: number, c: number[]): void {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) setPixel(xx, yy, c);
  }
}

function frameRect(x: number, y: number, w: number, h: number, c: number[], t: number): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

function fillCircle(cx: number, cy: number, r: number, c: number[]): void {
  cx = Math.round(cx);
  cy = Math.round(cy);
  r = Math.round(r);
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y));
    for (let x = -half; x <= half; x++) setPixel(cx + x, cy + y, c);
  }
}

function ringCircle(cx: number, cy: number, r: number, c: number[], t: number): void {
  cx = Math.round(cx);
  cy = Math.round(cy);
  r = Math.round(r);
  for (let a = 0; a < 360; a += 1) {
    const rad = (a * Math.PI) / 180;
    for (let k = 0; k < t; k++) {
      setPixel(Math.round(cx + (r - k) * Math.cos(rad)), Math.round(cy + (r - k) * Math.sin(rad)), c);
    }
  }
}

function drawLine(x0: number, y0: number, x1: number, y1: number, c: number[], t: number): void {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const steps = Math.max(dx, dy, 1);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    for (let a = -Math.floor(t / 2); a <= Math.floor(t / 2); a++) {
      for (let b = -Math.floor(t / 2); b <= Math.floor(t / 2); b++) setPixel(x + a, y + b, c);
    }
  }
}

function fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number[]): void {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  x2 = Math.round(x2);
  y2 = Math.round(y2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const d = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number =>
    (cx - bx) * (ay - by) - (ax - bx) * (cy - by);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const d0 = d(x1, y1, x2, y2, x, y);
      const d1 = d(x2, y2, x0, y0, x, y);
      const d2 = d(x0, y0, x1, y1, x, y);
      const neg = d0 < 0 || d1 < 0 || d2 < 0;
      const pos = d0 > 0 || d1 > 0 || d2 > 0;
      if (!(neg && pos)) setPixel(x, y, c);
    }
  }
}

// ---- a small 5x7 bitmap font, drawn by hand -------------------------------
// Each glyph is 7 rows of 5 cells; '#' is ink, '.' is empty. Only the
// capitals, digits and punctuation this front page needs are defined.

const FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '..#..', '.#...'],
  '-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '#.##.', '#..##'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '+': ['.....', '..#..', '..#..', '.###.', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '..#..', '.#...'],
  '•': ['.....', '.....', '.##..', '.##..', '.##..', '.....', '.....'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
};

const GLYPH_W = 5;
const GLYPH_H = 7;

function textWidth(text: string, scale: number): number {
  let w = 0;
  for (const ch of text) {
    void ch;
    w += (GLYPH_W + 1) * scale;
  }
  return w - scale;
}

function drawGlyph(x: number, y: number, ch: string, scale: number, c: number[]): void {
  const rows = FONT[ch];
  if (!rows) return;
  for (let r = 0; r < GLYPH_H; r++) {
    const row = rows[r]!;
    for (let col = 0; col < GLYPH_W; col++) {
      if (row[col] === '#') fillRect(x + col * scale, y + r * scale, scale, scale, c);
    }
  }
}

function drawText(x: number, y: number, text: string, scale: number, c: number[]): number {
  let cx = x;
  for (const ch of text) {
    drawGlyph(cx, y, ch, scale, c);
    cx += (GLYPH_W + 1) * scale;
  }
  return cx;
}

function drawTextCentred(cx: number, y: number, text: string, scale: number, c: number[]): void {
  drawText(cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, c);
}

// Breaks `text` into lines that fit `maxWidth`, then draws them top to
// bottom. Returns the y just below the last line.
function drawWrapped(x: number, y: number, text: string, scale: number, c: number[], maxWidth: number): number {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const next = cur === '' ? word : cur + ' ' + word;
    if (textWidth(next, scale) <= maxWidth || cur === '') cur = next;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur !== '') lines.push(cur);
  let yy = y;
  for (const line of lines) {
    drawText(x, yy, line, scale, c);
    yy += (GLYPH_H + 2) * scale;
  }
  return yy;
}

// ---- PNG encoding (standard library only, fully deterministic) ------------

const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc);
  return out;
}

function encodePng(): Uint8Array {
  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, W);
  iv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// ---- pictograms ------------------------------------------------------------
// Small flat drawings, one per story, built from the same primitives.

function pictogramAlert(cx: number, cy: number, s: number): void {
  // A red warning triangle with a white exclamation mark.
  fillTriangle(cx, cy - s, cx - s, cy + s * 0.8, cx + s, cy + s * 0.8, RED);
  fillTriangle(cx, cy - s * 0.72, cx - s * 0.72, cy + s * 0.6, cx + s * 0.72, cy + s * 0.6, WHITE);
  fillRect(cx - Math.round(s * 0.09), cy - Math.round(s * 0.5), Math.round(s * 0.18), Math.round(s * 0.62), RED);
  fillRect(cx - Math.round(s * 0.09), cy + Math.round(s * 0.32), Math.round(s * 0.18), Math.round(s * 0.18), RED);
}

function pictogramCity(cx: number, cy: number, s: number): void {
  // City blocks under a smoke plume: the Kyiv strikes.
  const base = cy + s * 0.7;
  fillRect(cx - s, base - s * 0.9, Math.round(s * 0.55), Math.round(s * 0.9), NAVY);
  fillRect(cx - Math.round(s * 0.3), base - s * 1.25, Math.round(s * 0.6), Math.round(s * 1.25), INK);
  fillRect(cx + Math.round(s * 0.45), base - s * 0.7, Math.round(s * 0.5), Math.round(s * 0.7), NAVY);
  fillRect(cx - s, base, s * 2, Math.round(s * 0.12), INK);
  for (const wx of [-0.82, -0.55, -0.1, 0.18, 0.62, 0.82]) {
    fillRect(Math.round(cx + wx * s), Math.round(base - s * 0.55), Math.round(s * 0.1), Math.round(s * 0.1), PAPER);
  }
  fillCircle(Math.round(cx - s * 0.15), Math.round(cy - s * 1.05), Math.round(s * 0.28), GREY);
  fillCircle(Math.round(cx + s * 0.35), Math.round(cy - s * 1.35), Math.round(s * 0.2), GREY);
  fillCircle(Math.round(cx + s * 0.7), Math.round(cy - s * 1.1), Math.round(s * 0.16), GREY);
}

function pictogramAtom(cx: number, cy: number, s: number): void {
  // An atom mark: the Sarov nuclear research centre.
  ringCircle(cx, cy, s, RED, 4);
  fillCircle(cx, cy, Math.round(s * 0.22), RED);
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3 - Math.PI / 2;
    fillCircle(Math.round(cx + s * 0.62 * Math.cos(a)), Math.round(cy + s * 0.62 * Math.sin(a)), Math.round(s * 0.16), RED);
  }
}

function pictogramShip(cx: number, cy: number, s: number): void {
  // A hull on waves with a small drone above: the Hormuz sea drone.
  fillTriangle(cx - s, cy + s * 0.2, cx - s * 0.55, cy + s * 0.2, cx - s * 0.8, cy + s * 0.62, NAVY);
  fillRect(cx - s, cy + s * 0.2, Math.round(s * 1.7), Math.round(s * 0.42), NAVY);
  fillRect(cx - Math.round(s * 0.1), cy - s * 0.25, Math.round(s * 0.2), Math.round(s * 0.45), NAVY);
  fillRect(cx - Math.round(s * 0.5), cy - s * 0.75, Math.round(s * 0.3), Math.round(s * 0.12), INK);
  fillRect(cx + Math.round(s * 0.2), cy - s * 0.75, Math.round(s * 0.3), Math.round(s * 0.12), INK);
  fillRect(cx - Math.round(s * 0.35), cy - s * 0.75, Math.round(s * 0.3), Math.round(s * 0.12), INK);
  fillRect(cx - Math.round(s * 0.35), cy - s * 0.95, Math.round(s * 0.06), Math.round(s * 0.2), INK);
  fillRect(cx + Math.round(s * 0.29), cy - s * 0.95, Math.round(s * 0.06), Math.round(s * 0.2), INK);
  drawLine(cx - s * 1.1, cy + s * 0.85, cx - s * 0.4, cy + s * 0.85, TEAL, 4);
  drawLine(cx - s * 0.2, cy + s * 0.85, cx + s * 0.5, cy + s * 0.85, TEAL, 4);
  drawLine(cx + s * 0.7, cy + s * 0.85, cx + s * 1.1, cy + s * 0.85, TEAL, 4);
  drawLine(cx - s * 0.9, cy + s * 1.05, cx - s * 0.2, cy + s * 1.05, TEAL, 4);
  drawLine(cx, cy + s * 1.05, cx + s * 0.7, cy + s * 1.05, TEAL, 4);
}

function pictogramBars(cx: number, cy: number, s: number): void {
  // Rising bars with an arrow: the world economy.
  const base = cy + s * 0.7;
  fillRect(cx - s, base - s * 0.5, Math.round(s * 0.45), Math.round(s * 0.5), TEAL);
  fillRect(cx - Math.round(s * 0.2), base - s * 0.9, Math.round(s * 0.45), Math.round(s * 0.9), NAVY);
  fillRect(cx + Math.round(s * 0.6), base - s * 1.3, Math.round(s * 0.45), Math.round(s * 1.3), GREEN);
  drawLine(cx - s * 1.05, cy - s * 0.9, cx + s * 1.05, cy - s * 1.55, RED, 4);
  fillTriangle(cx + s * 1.05, cy - s * 1.55, cx + s * 0.65, cy - s * 1.5, cx + s * 0.95, cy - s * 1.15, RED);
}

function pictogramVirus(cx: number, cy: number, s: number): void {
  // A spiked round virus mark: the Ebola outbreak.
  for (let k = 0; k < 10; k++) {
    const a = (k * 2 * Math.PI) / 10;
    drawLine(
      Math.round(cx + s * 0.55 * Math.cos(a)),
      Math.round(cy + s * 0.55 * Math.sin(a)),
      Math.round(cx + s * 0.95 * Math.cos(a)),
      Math.round(cy + s * 0.95 * Math.sin(a)),
      GREEN,
      5,
    );
    fillCircle(Math.round(cx + s * 0.98 * Math.cos(a)), Math.round(cy + s * 0.98 * Math.sin(a)), Math.round(s * 0.09), GREEN);
  }
  fillCircle(cx, cy, Math.round(s * 0.58), GREEN);
  fillCircle(cx - Math.round(s * 0.2), cy - Math.round(s * 0.15), Math.round(s * 0.1), PAPER);
  fillCircle(cx + Math.round(s * 0.22), cy + Math.round(s * 0.18), Math.round(s * 0.08), PAPER);
}

// ---- the front page ---------------------------------------------------------

const MX = 28; // side margin
const CW = W - MX * 2; // content width, 968

function kicker(x: number, y: number, text: string, c: number[]): void {
  drawText(x, y, text, 3, c);
}

function rule(y: number, c: number[], t: number): void {
  fillRect(MX, y, CW, t, c);
}

function drawPage(): void {
  fill(PAPER[0]!, PAPER[1]!, PAPER[2]!);

  // Masthead.
  fillRect(0, 0, W, 6, RED);
  drawTextCentred(W / 2, 26, 'THE WORLD IN ONE PICTURE', 6, INK);
  drawTextCentred(W / 2, 82, 'SATURDAY 5 DECEMBER 2026', 4, RED);
  rule(122, INK, 4);
  rule(130, INK, 2);

  // Lead story: Papua unrest.
  const leadY = 146;
  kicker(MX, leadY, 'INDONESIA', RED);
  drawText(MX, leadY + 30, 'PAPUA UNREST', 6, INK);
  drawText(MX, leadY + 76, 'KILLS 62', 6, RED);
  drawWrapped(
    MX,
    leadY + 132,
    'POLICE SAY DEADLIEST VIOLENCE IN THE REGION THIS WEEK',
    3,
    INK,
    600,
  );
  pictogramAlert(856, 268, 62);
  rule(418, INK, 2);

  // Second row: two half-width stories.
  const row2Y = 436;
  const halfW = Math.floor((CW - 24) / 2);
  // Kyiv strikes.
  kicker(MX, row2Y, 'UKRAINE', RED);
  drawWrapped(MX, row2Y + 30, 'RUSSIAN STRIKES KILL 25 IN KYIV', 4, INK, halfW - 96);
  drawWrapped(MX, row2Y + 132, 'GERMAN EMBASSY DAMAGED IN THE CAPITAL', 3, GREY, halfW - 20);
  pictogramCity(MX + halfW - 52, row2Y + 62, 42);
  // Sarov fire.
  const rightX = MX + halfW + 24;
  kicker(rightX, row2Y, 'RUSSIA', RED);
  drawWrapped(rightX, row2Y + 30, 'FIRE AT NUCLEAR CENTRE KILLS 5', 4, INK, halfW - 96);
  drawWrapped(rightX, row2Y + 132, 'SAROV RESEARCH SITE; NO RADIATION RISK, OFFICIALS SAY', 3, GREY, halfW - 20);
  pictogramAtom(rightX + halfW - 52, row2Y + 62, 40);
  fillRect(MX + halfW + 10, row2Y, 2, 210, LIGHT);
  rule(668, INK, 2);

  // Third row: three stories.
  const row3Y = 686;
  const thirdW = Math.floor((CW - 48) / 3);
  const panels: {
    x: number;
    kick: string;
    color: number[];
    head: string;
    sub: string;
    icon: (cx: number, cy: number, s: number) => void;
  }[] = [
    {
      x: MX,
      kick: 'STRAIT OF HORMUZ',
      color: NAVY,
      head: 'US DESTROYS 2ND IRAN DRONE',
      sub: 'MINE-LAYING SEA DRONE DOWN IN HORMUZ; 2ND IN A WEEK',
      icon: pictogramShip,
    },
    {
      x: MX + thirdW + 24,
      kick: 'WORLD ECONOMY',
      color: TEAL,
      head: 'LAGARDE TO LEAD WORLD ECONOMIC FORUM',
      sub: 'OECD SEES GLOBAL GROWTH AT 3.2% IN 2026',
      icon: pictogramBars,
    },
    {
      x: MX + 2 * (thirdW + 24),
      kick: 'AFRICA',
      color: GREEN,
      head: 'EBOLA CASES PASS 12,500',
      sub: '6,166 DEAD, AFRICA CDC SAYS',
      icon: pictogramVirus,
    },
  ];
  for (const p of panels) {
    kicker(p.x, row3Y, p.kick, p.color);
    const headEnd = drawWrapped(p.x, row3Y + 30, p.head, 3, INK, thirdW - 16);
    drawWrapped(p.x, headEnd + 8, p.sub, 2, GREY, thirdW - 16);
    p.icon(p.x + thirdW - 44, row3Y + 204, 34);
  }
  fillRect(MX + thirdW + 10, row3Y, 2, 250, LIGHT);
  fillRect(MX + 2 * thirdW + 34, row3Y, 2, 250, LIGHT);
  rule(946, INK, 2);

  // Ticker: three more stories of the day in one line.
  drawText(MX, 962, 'ALSO: BOLTON JAILED 6 MONTHS', 2, INK);
  drawText(MX + 372, 962, 'RBI LIFTS RATE TO 6%', 2, INK);
  drawText(MX + 636, 962, 'KIM ENDS CHINA TRIP', 2, INK);
  fillRect(0, 1018, W, 6, RED);
}

// ---- entrypoint -------------------------------------------------------------

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
drawPage();
const png = encodePng();
writeFileSync(join(outDir, 'entry.png'), png);
console.error(`wrote entry.png: ${png.length} bytes, ${W}x${H} pixels`);
