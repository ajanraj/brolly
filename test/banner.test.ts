import { expect, test } from "bun:test";
import { CHARM_IDS, CHARMS, type CharmId } from "../src/sim/levels";
import { NO_INPUT } from "../src/sim/types";
import { Banner, clearedX, nameSigns } from "../src/view/banner";
import { nearestChoice } from "../src/view/lesson";
import { DT, quiet, saved } from "./helpers";

const up = (b: Banner, waveS: number, attack = false): boolean => b.open(waveS, attack) > 0;

test("the wave's name goes up however late the first frame of the wave is drawn", () => {
  const b = new Banner();
  b.begin(true);
  // The first frame comes after a long stall.
  expect([b.open(0.3, false), up(b, 4.5), up(b, 4.7)]).toEqual([1, true, false]);
});

test("a name with nothing to read under it goes sooner", () => {
  const b = new Banner();
  b.begin(false);
  expect([up(b, 1.9), up(b, 2.1)]).toEqual([true, false]);
});

test("the name makes way for the first attack, but not before it could be read, and is whole again on the next wave", () => {
  const b = new Banner();
  b.begin(true);
  expect([up(b, 2, true), up(b, 2.5, true), up(b, 2.9), up(b, 3.1)]).toEqual([true, true, true, false]);
  b.begin(true);
  expect(up(b, 3.1)).toBe(true);
});

test("the words over a cleared wave stay in the middle, or in view beside whatever hangs there", () => {
  expect(clearedX(480, null)).toBe(240);
  expect(clearedX(620, { x: 480, halfPx: 78 })).toBe(310);
  for (const viewW of [400, 480, 620])
    for (const halfPx of [27, 78])
      for (let x = 160; x < viewW - 120; x += 5) {
        const at = clearedX(viewW, { x, halfPx });
        expect(Math.abs(at - x)).toBeGreaterThanOrEqual(halfPx + 40);
        expect(at).toBeWithin(40, viewW - 39);
      }
});

/** No name is wider than this in the typeface of the game. */
const wide = (name: string): number => name.length * 10 * 0.58;

test.each([300, 340, 399])("upright every other charm is named, whole and clear of all else, in a view %i px wide, while the cat runs and lunges past them", (viewW) => {
  const CAM_Y = 80;
  let [frames, missing] = [0, 0];
  for (const [i, id] of CHARM_IDS.entries())
    for (const bargain of [false, true]) {
      const g = quiet();
      g.viewW = viewW;
      g.startRun(saved(2, { charms: [] }));
      const other = (n: number): CharmId => CHARM_IDS[(i + n) % CHARM_IDS.length]!;
      Object.assign(g.choices[0]!, { id });
      Object.assign(g.choices[1]!, { id: other(5) });
      Object.assign(g.choices[2]!, { id: other(10), ...(bargain && { also: other(3) }) });
      g.player.x = 20;
      g.camX = g.camRestX;
      for (let s = 0; s < 11; s += DT) {
        // To the far end and back, with a lunge now and then.
        g.step({ ...NO_INPUT, x: s < 5.5 ? 1 : -1, dashPressed: Math.round(s / DT) % 90 === 0 }, DT);
        const near = nearestChoice(g)!;
        // The big sign is as wide as the view at most, and ends above the lanterns.
        const bigTop = near.y - CAM_Y - 28 - 41;
        const others = g.choices.filter((ch) => ch !== near);
        const signs = nameSigns(g, others, CAM_Y, bigTop, wide, 11);
        const told = others.flatMap((ch) => [ch.id, ch.also]).flatMap((q) => (q ? [CHARMS[q as CharmId].name] : []));
        const said = signs.flatMap((q) => q.names);
        frames++;
        if (said.length < told.length) missing++;
        // Only the lantern the cat is about to reach may be without.
        else expect(said.sort()).toEqual(told.sort());
        const [catX, catTop] = [g.player.x - g.camX, g.player.y - CAM_Y - 37];
        for (const [n, a] of signs.entries()) {
          // An arrow at the edge has the room between it and the sign.
          expect([a.x >= (a.out < 0 ? 18 : 2), a.x + a.w <= viewW - (a.out > 0 ? 18 : 2)]).toEqual([true, true]);
          expect(a.out ? a.y + a.h < bigTop : a.y > near.y - CAM_Y + 21).toBe(true);
          expect(a.x < catX + 16 && a.x + a.w > catX - 16 && a.y + a.h > catTop).toBe(false);
          for (const b of signs.slice(n + 1)) expect(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y).toBe(false);
        }
      }
    }
  expect(missing / frames).toBeLessThan(0.02);
});
