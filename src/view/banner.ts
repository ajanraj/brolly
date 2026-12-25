import type { Choice, Game } from "../sim/game";
import { CHARM_IDS, CHARMS } from "../sim/levels";
import { clamp } from "../sim/types";
import { SEEKER } from "./story";

/** How long the wave's name stays up, in seconds from the start of the wave: on its own, and with a line to read. */
const STAYS_S = { name: 2, hint: 4.6 };
/** Once it has been up this long it gives way to the first attack, and is gone this soon after. */
const READ_S = 2.4;
const GIVES_WAY_S = 0.5;
/** Rolls out and back in at this share of its width a second. */
const ROLLS_PER_S = 4;

/** Half the widest of the words over a cleared wave, with some air beside them. */
const WORDS_HALF_PX = 44;
/** The storm holds up what it has found within its own width. Once it has gone, the find alone is this wide to either side. */
const FIND_HALF_PX = 27;

/** The middle of those words: that of the view, or beside whatever hangs there, on the left of it if they fit. */
export const clearedX = (viewW: number, inWay: { x: number; halfPx: number } | null): number => {
  const mid = viewW / 2;
  const away = inWay ? inWay.halfPx + WORDS_HALF_PX : 0;
  if (!inWay || Math.abs(mid - inWay.x) >= away) return mid;
  return inWay.x - away >= WORDS_HALF_PX ? inWay.x - away : inWay.x + away;
};

/** Where those words stand. They take their place once: they go along with the storm, and stay where they are when it leaves. */
export class ClearedWords {
  private place: { x: number; stormX: number | null } | null = null;

  /** Their middle in this frame, with the storm and its find where they are in the view. */
  at(viewW: number, storm: { x: number } | null, find: { x: number } | null): number {
    const was = this.place;
    const inWay = storm ? { x: storm.x, halfPx: SEEKER.halfPx } : find ? { x: find.x, halfPx: FIND_HALF_PX } : null;
    let x = was?.x ?? clearedX(viewW, inWay);
    if (storm && was?.stormX != null) x += storm.x - was.stormX;
    this.place = { x, stormX: storm?.x ?? null };
    return x;
  }

  /** They have gone. The next ones look for a place of their own. */
  leave(): void {
    this.place = null;
  }
}

/**
 * Signs with only the names of charms: how far under the middle of a lantern they hang, their room beside the words, the gap to whatever is
 * next to them, half the width of the cat with its umbrella, and what the arrow takes at the edge.
 */
const NAMES = { underPx: 22, padPx: 4, gapPx: 4, catHalfPx: 16, arrow: { widePx: 17, tallPx: 22 } };

/** The names of the charms in one place, and the box of their sign in the view. If that place is out of view, `out` is the side it is on: an arrow goes between the sign and that edge. */
export interface NameSign {
  names: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  out: -1 | 0 | 1;
}

/**
 * Held upright there is room for the whole sign of one lantern, the nearest, with its upper edge at `bigTop`. The `others` only say what they are called:
 * under their lantern, or over the big sign, by an arrow, if that is out of view. A cat that lunges can be ahead of the view and reach a sign just
 * before its lantern is the nearest. The sign goes then. Heights are those of the view, whose top is at `camY`. `wide` measures a name, and a line
 * of them takes `linePx`.
 */
export const nameSigns = (g: Pick<Game, "camX" | "viewW" | "player">, others: readonly Choice[], camY: number, bigTop: number, wide: (name: string) => number, linePx: number): NameSign[] => {
  const { underPx, padPx, gapPx, catHalfPx, arrow } = NAMES;
  const side = (ch: Choice): -1 | 0 | 1 => (ch.x < g.camX ? -1 : ch.x > g.camX + g.viewW ? 1 : 0);
  const sign = (hung: Choice[]): Pick<NameSign, "names" | "w" | "h"> => {
    const names = hung.flatMap((ch) => [...CHARM_IDS.filter((id) => id === ch.id), ...(ch.also ? [ch.also] : [])]).map((id) => CHARMS[id].name);
    return { names, w: Math.ceil(Math.max(...names.map(wide))) + padPx * 2, h: names.length * linePx + padPx };
  };
  const under = others.filter((ch) => !side(ch)).flatMap((ch): NameSign[] => {
    const s = sign([ch]);
    const x = clamp(Math.round(ch.x - g.camX - s.w / 2), gapPx, g.viewW - gapPx - s.w);
    const inWay = Math.abs(x + s.w / 2 - (g.player.x - g.camX)) < s.w / 2 + catHalfPx;
    return inWay ? [] : [{ ...s, x, y: ch.y - camY + underPx, out: 0 }];
  });
  const beyond = ([-1, 1] as const).flatMap((out): NameSign[] => {
    const hung = others.filter((ch) => side(ch) === out);
    if (!hung.length) return [];
    const s = sign(hung);
    const edge = arrow.widePx + gapPx;
    return [{ ...s, x: out < 0 ? edge : g.viewW - edge - s.w, y: bigTop - gapPx - (Math.max(s.h, arrow.tallPx) + s.h) / 2, out }];
  });
  return [...under, ...beyond];
};

/** When the scroll with the wave's name is up. */
export class Banner {
  private endS = 0;

  /** A wave has begun. `hint` is whether there is a line under its name. */
  begin(hint: boolean): void {
    this.endS = hint ? STAYS_S.hint : STAYS_S.name;
  }

  /** How far it is unrolled, 0 to 1, this many seconds into the wave. */
  open(waveS: number, attack: boolean): number {
    if (waveS > READ_S && attack) this.endS = Math.min(this.endS, waveS + GIVES_WAY_S);
    return clamp(Math.min(waveS, this.endS - waveS) * ROLLS_PER_S, 0, 1);
  }
}
