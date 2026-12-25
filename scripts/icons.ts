// Draws the home screen icons from public/icon.svg, which has one square for every pixel of the art. Run: bun run icons
import { deflateSync } from "node:zlib";

const SIDE = 16;
const SIZES = [180, 192, 512];

/** The corners of each shape in a path that only uses M, h, H, v, V and z. */
const shapes = (d: string): [number, number][][] => {
  const all: [number, number][][] = [];
  let x = 0;
  let y = 0;
  for (const [, cmd, args] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const [a = 0, b = 0] = (args!.match(/-?\d+/g) ?? []).map(Number);
    if (cmd === "M") all.push([]), (x = a), (y = b);
    else if (cmd === "h") x += a;
    else if (cmd === "H") x = a;
    else if (cmd === "v") y += a;
    else if (cmd === "V") y = a;
    else if (cmd === "z") continue;
    else throw new Error(`public/icon.svg uses "${cmd}" in a path. Only M, h, H, v, V and z are drawn here.`);
    all.at(-1)!.push([x, y]);
  }
  return all;
};

/** Whether the middle of a pixel is inside: an odd number of upright edges lie to its left. */
const inside = (s: [number, number][], px: number, py: number): boolean =>
  s.filter(([x, y], i) => {
    const [, y2] = s[(i + 1) % s.length]!;
    return x < px + 0.5 && y !== y2 && Math.min(y, y2) <= py && py < Math.max(y, y2);
  }).length % 2 === 1;

const svg = await Bun.file(new URL("../public/icon.svg", import.meta.url)).text();
const art = Array.from({ length: SIDE * SIDE }, () => [0, 0, 0]);
for (const [, fill, d] of svg.matchAll(/<path fill="#([0-9a-f]{6})" d="([^"]+)"/g)) {
  const rgb = [0, 2, 4].map((i) => parseInt(fill!.slice(i, i + 2), 16));
  for (const s of shapes(d!)) art.forEach((_, i) => inside(s, i % SIDE, Math.floor(i / SIDE)) && (art[i] = rgb));
}

const chunk = (type: string, data: Uint8Array): Buffer => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length);
  body.copy(out, 4);
  out.writeUInt32BE(Bun.hash.crc32(body), body.length + 4);
  return out;
};

for (const size of SIZES) {
  // Whole squares only. What is left over at the edge takes the colour of the outermost square.
  const px = Math.floor(size / SIDE);
  const edge = Math.floor((size - px * SIDE) / 2);
  const cell = (v: number): number => Math.min(SIDE - 1, Math.max(0, Math.floor((v - edge) / px)));
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) rows.set(art[cell(y) * SIDE + cell(x)]!, y * (size * 3 + 1) + 1 + x * 3);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", new Uint8Array())]);
  await Bun.write(new URL(`../public/icon-${size}.png`, import.meta.url), png);
}
