import { armoured, enemyMiddle } from "../src/sim/enemies";
import type { Game } from "../src/sim/game";
import { NO_INPUT, type Controls } from "../src/sim/types";

/**
 * A simple player: walks to the nearest enemy, lunges at it, jumps for flyers and
 * opens the umbrella at close hail. Good enough to prove every wave can be won.
 */
export const bot = (): ((g: Game) => Controls) => {
  let wait = 0;
  let held = 0;
  let settling = false;
  return (g) => {
    const p = g.player;
    const c: Controls = { ...NO_INPUT };
    wait--;
    held--;
    c.jump = held > 0;
    // Set down by the wind: land before running on.
    settling = p.liftS > 0 || (settling && !p.grounded);
    if (settling) return c;
    const jump = (n: number): void => {
      if (held > 0) return;
      c.jumpPressed = true;
      c.jump = true;
      held = n;
    };
    const ground = (x: number): boolean => g.arena.roofs.some((b) => x > b.x + 4 && x < b.x + b.w - 4);

    const choice = g.choices[0];
    if (choice) {
      const dx = choice.x - p.x;
      if (Math.abs(dx) > 26) {
        c.x = Math.sign(dx);
        if (p.grounded && !ground(p.x + c.x * 14)) jump(44);
      }
      else if (p.grounded && choice.y < p.y - 40) jump(30);
      else if (wait <= 0) {
        c.x = Math.sign(dx);
        c.y = Math.sign(choice.y - (p.y - 9)) * (Math.abs(choice.y - p.y + 9) > 12 ? 1 : 0);
        c.dashPressed = true;
        wait = 40;
      }
      return c;
    }

    const threat = g.shots.find((s) => !s.mine && Math.hypot(s.x - p.x, s.y - p.y + 9) < 32);
    if (threat) {
      c.x = Math.sign(threat.x - p.x);
      c.y = threat.y < p.y - 24 ? -1 : 0;
      c.guard = true;
      return c;
    }
    // A live roof: get to the air just before it lights, and stay there.
    const f = g.flood;
    if (f) {
      const left = f.warnS - f.ageS;
      if (p.grounded && p.y > 250 && left < 0.12) {
        c.jumpPressed = true;
        c.jump = true;
        held = 400;
      }
      if (!p.grounded && left < 0.3) {
        c.jump = true;
        const big = g.big;
        // Bounce off the enemy to stay up longer.
        if (big && !big.shell && Math.abs(big.x - p.x) < 60 && wait <= 0 && p.dashes > 0) {
          c.x = Math.sign(big.x - p.x);
          c.dashPressed = true;
          wait = 26;
        }
        return c;
      }
    } else if (held > 100) held = 0;
    const dive = g.enemies.find((o) => o.kind === "swift" && o.state === "strike" && Math.hypot(o.x - p.x, o.y - p.y + 9) < 60);
    if (dive) {
      c.x = Math.sign(dive.x - p.x);
      c.y = dive.y < p.y - 34 ? -1 : 0;
      c.guard = true;
      return c;
    }
    const kettle = g.enemies.find((o) => o.move === "steam" && (o.state === "windup" || o.state === "strike"));
    if (kettle && Math.abs(kettle.x - p.x) < 48) {
      c.x = Math.sign(p.x - kettle.x) || 1;
      if (wait <= 0) {
        c.dashPressed = true;
        wait = 26;
      }
      return c;
    }
    const wave = g.ripples.find((o) => Math.abs(o.x - p.x) < 46 && Math.sign(p.x - o.x) === o.dir);
    if (wave && p.grounded) {
      jump(20);
      return c;
    }
    const falling = g.big;
    if (falling?.move === "slam" && falling.state === "windup" && Math.abs(falling.x - p.x) < 70 && falling.age > falling.span * 0.6) {
      c.x = Math.sign(p.x - falling.x) || 1;
      if (!ground(p.x + c.x * 60)) c.x *= -1;
      return c;
    }
    const bolt = g.bolts.find((b) => Math.abs(b.x - p.x) < 26);
    if (bolt) {
      c.x = p.x >= bolt.x ? 1 : -1;
      if (!ground(p.x + c.x * 30)) c.x *= -1;
      return c;
    }
    if (g.ripples.some((r) => Math.abs(r.x - p.x) < 34) && p.grounded) jump(14);

    const e = [...g.enemies]
      .filter((o) => o.state !== "arriving")
      .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
    if (!e) return c;
    // The Kettle: jump the charge, then lunge at its back or while it is winded.
    if (e.kind === "kettle" && e.state !== "stunned" && p.charge === 0) {
      const gap = e.x - p.x;
      const behind = Math.sign(gap) === e.face;
      const marked = e.move === "leap" && (e.state === "windup" || e.state === "strike");
      if (marked && Math.abs(e.aimX - p.x) < 62) {
        c.x = Math.sign(p.x - e.aimX) || 1;
        if (!ground(p.x + c.x * 30)) c.x *= -1;
        return c;
      }
      if (e.state === "strike" && e.move === "charge" && Math.abs(gap) < 95 && !behind && p.grounded) jump(40);
      if (behind && Math.abs(gap) < 74 && Math.abs(p.y - e.y) < 30 && wait <= 0) {
        c.x = Math.sign(gap);
        c.dashPressed = true;
        wait = 26;
        return c;
      }
      // Wait at a distance on its roof.
      c.x = Math.abs(gap) < 80 ? -Math.sign(gap) : Math.abs(gap) > 150 ? Math.sign(gap) : 0;
      if (p.grounded && !ground(p.x + c.x * 14)) {
        if (Math.abs(gap) > 150) jump(60);
        else c.x = 0;
      }
      return c;
    }
    // Nothing gets through a wind shell: hold back and wait for the hail.
    if (e.shell && p.charge === 0) {
      const gap = e.x - p.x;
      c.x = Math.abs(gap) < 90 ? -Math.sign(gap) : Math.abs(gap) > 170 ? Math.sign(gap) : 0;
      if (!ground(p.x + c.x * 20)) c.x = 0;
      return c;
    }
    const dx = e.x - p.x;
    const dy = enemyMiddle(e) - (p.y - 9);
    c.x = Math.abs(dx) > 10 ? Math.sign(dx) : 0;
    // Come down from a ledge when the enemy is on the roof below.
    if (p.grounded && dy > 26 && p.y < 262) {
      c.y = 1;
      jump(2);
      return c;
    }
    // Go over the top of a crab that faces us.
    const tin = p.charge === 0 && armoured(e, Math.sign(dx), 0);
    if (tin && p.grounded && Math.abs(dx) < (e.kind === "kettle" ? 85 : 60)) jump(e.kind === "kettle" ? 44 : 24);
    if (tin && !p.grounded && Math.abs(dx) < (e.kind === "kettle" ? 40 : 30) && dy > 12 && wait <= 0) {
      c.y = 1;
      c.x = 0;
      c.dashPressed = true;
      wait = 20;
      return c;
    }
    if (p.grounded && c.x && !ground(p.x + c.x * 14)) jump(60);
    if (!tin && dy < -34 && Math.abs(dx) < 80 && p.grounded) jump(34);
    if (!tin && Math.hypot(dx, dy) < 74 && wait <= 0 && (p.dashes > 0 || p.grounded)) {
      const steep = Math.abs(dy) > Math.abs(dx) * 0.5;
      c.y = steep ? Math.sign(dy) : 0;
      if (Math.abs(dx) < Math.abs(dy) * 0.4) c.x = 0;
      if (!(p.grounded && dy < -34)) {
        c.dashPressed = true;
        wait = 26;
      }
    }
    return c;
  };
};
