import { box, disc, noise, poly, type Ctx } from "../view/gfx";
import { ART } from "./layout";
import type { Move } from "./pages";

/** The inks of the paintings. */
export const INKS = { ink: "#0d192e", mist: "#aec3c7", paper: "#f6ead2", sheet: "#e5d6ba", red: "#c43c29" } as const;

const FALL_S = 0.5;
const BURST_S = 0.5;
/** Two flashes, as lightning does, and never more than that. */
const FLASHES = [[0, 0.09], [0.22, 0.3]] as const;

const rain = (c: Ctx, t: number, slant: number): void => {
  // The far rain is thin, short and slow, and the near rain is the other way round.
  for (const [n, ink, len, speed, w, seed] of [[46, INKS.mist, 13, 230, 1, 3], [20, INKS.paper, 27, 460, 2, 71]] as const)
    for (let i = 0; i < n; i++) {
      const tall = ART.h + len * 2;
      const fall = (noise(seed + i * 3) * tall + t * speed * (0.85 + noise(seed + i * 5) * 0.3)) % tall;
      const x = noise(seed + i * 7) * (ART.w + 160) - 80 + (fall - ART.h / 2) * slant;
      c.fillStyle = ink;
      for (let j = 0; j < len; j++) c.fillRect(Math.round(x + j * slant), Math.round(fall - len + j), w, 1);
    }
};

const drip = (c: Ctx, x: number, y: number, k: number): void => {
  for (const [grow, ink] of [[1.6, INKS.ink], [0, INKS.mist]] as const) {
    disc(c, x, y, 6 * k + grow, ink);
    poly(c, [[x - 5 * k - grow, y - 2 * k], [x, y - 15 * k - grow * 2], [x + 5 * k + grow, y - 2 * k]], ink);
  }
  box(c, x - 3 * k, y - 1 * k, 2 * k, 3 * k, INKS.paper);
};

const steam = (c: Ctx, t: number, from: readonly (readonly [number, number])[], size: number): void => {
  const puffs = from.flatMap(([x, y], n) =>
    Array.from({ length: 4 }, (_, i) => {
      const k = (t * 0.55 + i / 4 + n * 0.13) % 1;
      return { x: x + (n % 2 ? -1 : 1) * k * size * 2 + Math.sin(i * 2 + k * 4) * 4, y: y - k * size * 3.4, r: size * (0.35 + k * 0.6) * (k > 0.8 ? (1 - k) * 5 : 1) };
    }),
  );
  for (const p of puffs) disc(c, p.x, p.y, p.r + 2, INKS.ink);
  for (const p of puffs) disc(c, p.x, p.y, p.r, INKS.paper);
  for (const p of puffs) disc(c, p.x + p.r * 0.25, p.y + p.r * 0.35, p.r * 0.5, INKS.mist);
};

/** What a move adds over the painting, t seconds after its panel has landed. The canvas is the painting: 480 by 320. */
export const drawMove = (c: Ctx, m: Move, t: number, flashK: number): void => {
  switch (m.t) {
    case "rain":
      rain(c, t, m.slant);
      break;
    case "drop": {
      const [x, y] = m.at;
      if (t < FALL_S) drip(c, x, y - (1 - (t / FALL_S) ** 2) * (y - (m.from ?? -20)), 1);
      else if (t < FALL_S + BURST_S) {
        const k = (t - FALL_S) / BURST_S;
        for (const [a, far] of [[-2.7, 34], [-2.15, 42], [-1.57, 36], [-0.99, 42], [-0.44, 34]] as const) {
          const d = far * (0.45 + k * 0.6);
          drip(c, x + Math.cos(a) * d, y + Math.sin(a) * d + k * k * 34, 0.55);
        }
      }
      break;
    }
    case "steam":
      steam(c, t, m.from, m.size);
      break;
    case "flash":
      if (flashK > 0 && FLASHES.some(([from, to]) => t >= from && t < to)) {
        c.globalAlpha = 0.35 + 0.5 * flashK;
        box(c, 0, 0, ART.w, ART.h, INKS.paper);
        c.globalAlpha = 1;
      }
      break;
    case "lids": {
      // Shut, a slit, and then open.
      const open = t < 0.55 ? 0 : t < 0.8 ? 0.25 : t < 0.95 ? 0.6 : 1;
      if (open === 1) break;
      const [x, y] = m.at;
      const [hw, hh] = m.half;
      const lean = m.tilt ?? 0;
      const gap = hh * open;
      c.save();
      if (m.within) {
        c.beginPath();
        for (const [px, py] of m.within) c.lineTo(px, py);
        c.clip();
      }
      for (const d of [-1, 1]) poly(c, [[x - hw, y - hw * lean + d * hh], [x + hw, y + hw * lean + d * hh], [x + hw, y + hw * lean + d * gap * 0.4], [x, y + d * gap], [x - hw, y - hw * lean + d * gap * 0.4]], m.ink ?? INKS.ink);
      c.restore();
      break;
    }
    default:
      break;
  }
};
