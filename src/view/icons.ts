import type { Choice } from "../sim/game";
import { box, disc, line, oval, poly, RED, type Ctx } from "./gfx";

/** One simple picture per charm, so they can be told apart without reading. */
export const charmIcon = (c: Ctx, id: Choice["id"], x: number, y: number, col: string, s = 1): void => {
  const l = (x0: number, y0: number, x1: number, y1: number, w = 2): void =>
    line(c, x + x0 * s, y + y0 * s, x + x1 * s, y + y1 * s, col, s < 1 ? 1 : w);
  const d = (dx: number, dy: number, r: number): void => disc(c, x + dx * s, y + dy * s, r * s, col);
  switch (id) {
    case "start":
      l(1, -7, -3, 0);
      l(-3, 0, 3, 0);
      l(3, 0, -1, 7);
      break;
    case "continue":
      l(-3, -5, 3, 0);
      l(3, 0, -3, 5);
      break;
    case "today":
      d(0, 0, 4);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        l(Math.cos(a) * 6, Math.sin(a) * 6, Math.cos(a) * 8, Math.sin(a) * 8, 1);
      }
      break;
    case "typhoon":
      for (let i = 0; i < 22; i++) {
        const a = i * 0.42;
        d(Math.cos(a) * (1 + i * 0.32), Math.sin(a) * (1 + i * 0.32), 1.1);
      }
      break;
    case "pinwheel":
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        poly(c, [[x, y], [x + Math.cos(a) * 7 * s, y + Math.sin(a) * 7 * s], [x + Math.cos(a + 0.9) * 5 * s, y + Math.sin(a + 0.9) * 5 * s]], col);
      }
      break;
    case "windBlade":
      for (const dx of [-3, 2]) {
        l(dx - 2, -6, dx + 2, 0, 1);
        l(dx + 2, 0, dx - 2, 6, 1);
      }
      break;
    case "loadedSpring":
      for (let i = 0; i < 4; i++) l(i % 2 ? 4 : -4, -6 + i * 4, i % 2 ? -4 : 4, -2 + i * 4, 1);
      break;
    case "spareLife":
      d(0, 2, 4);
      for (const dx of [-5, -2, 2, 5]) d(dx, -4 + Math.abs(dx) * 0.5, 1.6);
      break;
    case "secondWind":
      l(-6, -3, 3, -3);
      l(-4, 3, 5, 3);
      d(4, -3, 2.5);
      break;
    case "puddleJump":
      l(0, 1, 0, -6);
      l(-3, -3, 0, -6);
      l(3, -3, 0, -6);
      l(-5, 5, 5, 5);
      break;
    case "conductor":
      d(-5, 3, 2.5);
      d(5, -3, 2.5);
      l(-5, 3, 0, -2, 1);
      l(0, -2, 1, 3, 1);
      l(1, 3, 5, -3, 1);
      break;
    case "splashdown":
      l(0, -6, 0, 2);
      l(-6, 1, -3, 5);
      l(6, 1, 3, 5);
      l(-3, 5, 3, 5);
      break;
    case "returnToSender":
      oval(c, x, y, 7 * s, 5 * s, col);
      box(c, x - 7 * s, y + 1, 14 * s, 5 * s, RED);
      l(0, 0, 0, 6, 1);
      break;
    case "longPoint":
      l(-6, 5, 6, -5);
      l(6, -5, 2, -5);
      l(6, -5, 6, -1);
      break;
    case "kite":
      poly(c, [[x, y - 7 * s], [x + 5 * s, y - 1 * s], [x, y + 4 * s], [x - 5 * s, y - 1 * s]], col);
      l(0, 4, -2, 6, 1);
      l(-2, 6, 1, 8, 1);
      break;
    case "crescendo":
      for (let i = 0; i < 3; i++) l(-5 + i * 5, 5, -5 + i * 5, 1 - i * 3, 2);
      break;
    case "rainBarrel":
      oval(c, x, y + 1 * s, 5.5 * s, 6 * s, col);
      box(c, x - 5 * s, y - 2 * s, 10 * s, 1, RED);
      box(c, x - 5 * s, y + 3 * s, 10 * s, 1, RED);
      break;
    case "steadyPaws":
      d(0, 0, 6);
      disc(c, x, y, 4 * s, RED);
      d(0, 0, 2);
      break;
    case "stillAir":
      l(-3, -5, -3, 5);
      l(3, -5, 3, 5);
      break;
    case "thickFur":
      d(-2.6, -2, 3);
      d(2.6, -2, 3);
      poly(c, [[x - 5.6 * s, y - 1 * s], [x + 5.6 * s, y - 1 * s], [x, y + 6 * s]], col);
      break;
  }
};
