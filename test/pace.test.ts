import { describe, expect, test } from "bun:test";
import { Pace } from "../src/view/pace";

const MOST = 3;
/** Plays for so many seconds on a phone, given how long its work takes at each step and what else holds its frames up. Returns the steps it went through, and when. */
const play = (pace: Pace, s: number, workAt: (step: number) => number, limitMs = 1000 / 60): { step: number; atS: number }[] => {
  const seen: { step: number; atS: number }[] = [];
  for (let ms = 0; ms < s * 1000; ) {
    const work = workAt(pace.step);
    const gap = Math.max(limitMs, work + 2);
    ms += gap;
    if (pace.frame(gap, work, MOST)) seen.push({ step: pace.step, atS: ms / 1000 });
  }
  return seen;
};

describe("the step down on a phone that is late", () => {
  test("comes within two seconds, goes no further than it must, and stays", () => {
    const pace = new Pace();
    const steps = play(pace, 60, (step) => [30, 22, 12, 8][step]!);
    expect(steps.map((s) => s.step)).toEqual([1, 2]);
    expect(steps[0]!.atS).toBeLessThan(2);
    // Lighter scenes later on do not bring the full picture back.
    expect(play(pace, 60, () => 5)).toEqual([]);
    expect(pace.step).toBe(2);
  });
  test("never comes on one that keeps up, for all its stalls", () => {
    const pace = new Pace();
    for (let i = 0; i < 3000; i++) expect(pace.frame(i % 10 ? 16.7 : 120, i % 10 ? 13 : 118, MOST)).toBe(false);
  });
  test("never comes on one that shows 30 frames a second to save power", () => {
    expect(play(new Pace(), 60, () => 9, 1000 / 30)).toEqual([]);
  });
  test("is taken back once and for all if frames come no sooner for it", () => {
    const pace = new Pace();
    const steps = play(pace, 60, (step) => [20, 10, 8, 6][step]!, 1000 / 30);
    expect(steps.map((s) => s.step)).toEqual([1, 0]);
  });
  test("goes on from where it was when a later roof is heavier, and is only taken back to there", () => {
    const pace = new Pace();
    play(pace, 10, (step) => [30, 12, 12, 12][step]!);
    expect(pace.step).toBe(1);
    expect(play(pace, 60, () => 40).map((s) => s.step)).toEqual([2, 3, 1]);
  });
  test("does not count the time behind a menu", () => {
    const pace = new Pace();
    for (let i = 0; i < 100; i++) expect(pace.frame(i % 20 ? 40 : 5000, 38, MOST)).toBe(false);
  });
});
