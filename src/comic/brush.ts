import { canvas, noise } from "../view/gfx";
import { LETTERS, type Dot } from "./letters";

/** Sound words painted with a wide brush, in the same large pixels as the paintings they lie on. */
/** Px from the paint to the end of its light rim, and the thin dark line after that. */
const RIM = { light: 3, dark: 2 };

/** Every point of a smooth line through the dots, half a pixel apart: x, y, how far along it is, and its direction. */
const along = (dots: readonly Dot[], each: (x: number, y: number, k: number, dx: number, dy: number) => void): void => {
  const n = dots.length - 1;
  const get = (i: number): Dot => dots[Math.min(n, Math.max(0, i))]!;
  for (let i = 0; i < n; i++) {
    const [p, a, b, q] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const at = (d: 0 | 1): number => 0.5 * (2 * a[d] + (b[d] - p[d]) * t + (2 * p[d] - 5 * a[d] + 4 * b[d] - q[d]) * t * t + (3 * a[d] - p[d] - 3 * b[d] + q[d]) * t ** 3);
      each(at(0), at(1), (i + t) / n, b[0] - a[0], b[1] - a[1]);
    }
  }
};

/** Paint a word with capitals `tall` px high. `inks` are the paint, the rim round it and the line round that. */
export const painted = (text: string, tall: number, tilt: number, inks: readonly [string, string, string]): HTMLCanvasElement => {
  const k = tall / 40;
  const wide = [...text].reduce((w, ch) => w + (LETTERS[ch]?.w ?? 16) + 2, 0) * k;
  const pad = Math.ceil(10 * k) + RIM.light + RIM.dark + 2;
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const [bw, bh] = [wide * cos + tall * 1.5 * Math.abs(sin), wide * Math.abs(sin) + tall * 1.4 * cos];
  const [W, H] = [Math.ceil(bw) + pad * 2, Math.ceil(bh) + pad * 2];
  const mask = new Uint8Array(W * H);
  let x = -wide / 2;
  [...text].forEach((ch, n) => {
    const letter = LETTERS[ch];
    if (!letter) throw new Error(`No brush strokes for "${ch}" yet. Add them to src/comic/letters.ts.`);
    // Letters by hand never stand on one line.
    const rise = (noise(n * 7 + text.length) - 0.5) * 5;
    letter.strokes.forEach(([dots, widths], j) => {
      const spots = dots.map(([dx, dy]): Dot => {
        const [px, py] = [x + (dx - dy * 0.1) * k, (dy + 18 + rise) * k];
        return [W / 2 + px * cos - py * sin, H / 2 + px * sin + py * cos];
      });
      along(spots, (cx, cy, s, dx, dy) => {
        const f = Math.min(0.999, s) * (widths.length - 1);
        const i = Math.floor(f);
        const r = Math.max(0.8, ((widths[i]! + (widths[i + 1]! - widths[i]!) * (f - i)) * k) / 2);
        const len = Math.hypot(dx, dy) || 1;
        for (let py = Math.floor(cy - r); py <= cy + r; py++)
          for (let px = Math.floor(cx - r); px <= cx + r; px++) {
            const [ox, oy] = [px + 0.5 - cx, py + 0.5 - cy];
            if (ox * ox + oy * oy > r * r || px < 0 || py < 0 || px >= W || py >= H) continue;
            // Some hairs run dry before the end of the stroke.
            const hair = Math.floor(((ox * -dy + oy * dx) / len / r + 1) * 4);
            if (r > 3 && s > 0.62 + noise(n * 31 + j * 11 + hair) * 0.75) continue;
            mask[py * W + px] = 1;
          }
      });
    });
    x += (letter.w + 2) * k;
  });
  const c = canvas(W, H);
  const lay = (grow: number, ink: string): void => {
    c.fillStyle = ink;
    const g = Math.ceil(grow);
    for (let py = 0; py < H; py++)
      for (let px = 0; px < W; px++) {
        if (!mask[py * W + px]) continue;
        if (!g) c.fillRect(px, py, 1, 1);
        // Only the edge of the paint makes the rim wider.
        else if (!(mask[py * W + px - 1] && mask[py * W + px + 1] && mask[(py - 1) * W + px] && mask[(py + 1) * W + px])) for (let j = -g; j <= g; j++) {
          const half = Math.floor(Math.sqrt(Math.max(0, grow * grow - j * j)));
          c.fillRect(px - half, py + j, half * 2 + 1, 1);
        }
        else c.fillRect(px, py, 1, 1);
      }
  };
  lay(RIM.light + RIM.dark, inks[2]);
  lay(RIM.light, inks[1]);
  lay(0, inks[0]);
  // Without the empty margin, so that it can lie at the very edge of the screen.
  let [l, t, r, b] = [W, H, 0, 0];
  mask.forEach((on, i) => {
    if (!on) return;
    const [px, py] = [i % W, Math.floor(i / W)];
    [l, t, r, b] = [Math.min(l, px), Math.min(t, py), Math.max(r, px), Math.max(b, py)];
  });
  const rim = RIM.light + RIM.dark;
  const out = canvas(r - l + 1 + rim * 2, b - t + 1 + rim * 2);
  out.drawImage(c.canvas, rim - l, rim - t);
  return out.canvas;
};
