import { expect, test } from "bun:test";
import { quiet, saved } from "./helpers";

// The painters behind the effects make their sheets as they load. Nothing is drawn here.
Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => ({}) }) } });
const { Effects } = await import("../src/view/effects");

const KNOCK = { t: "knock", on: "umbrella", x: 0, y: 0 } as const;

const fight = () => {
  const g = quiet();
  g.startRun(saved(9));
  return { g, fx: new Effects(g, { shake: 1, flash: 1 }) };
};
const warn = { t: "warn", kind: "kasa", x: 0, y: 0 } as const;

test("a knock of the story does not wipe out a warning before it could be read", () => {
  const { fx } = fight();
  fx.on(warn);
  const said = fx.caption?.text;
  expect(said).toStartWith("Wet paper creaks");
  fx.step(0.3);
  fx.cue(KNOCK);
  expect(fx.caption?.text).toBe(said);
  fx.step(0.8);
  fx.cue(KNOCK);
  expect(fx.caption?.text).toBe("Dull knock");
  // The other way round the warning always comes first.
  fx.on(warn);
  expect(fx.caption?.text).toBe(said);
});

test("the rope is heard to fall in the quiet before the last fight, and everything is in the ending", () => {
  const { g, fx } = fight();
  fx.on({ t: "hush" });
  fx.step(0.5);
  fx.cue({ t: "ropeFalls" });
  expect(fx.caption?.text).toBe("The rope falls");
  fx.on({ t: "slam", x: 0, y: 0 });
  g.mode = "win";
  fx.cue({ t: "drumsFall", x: 0, y: 0 });
  expect(fx.caption?.text).toBe("Seven drums fall");
});
