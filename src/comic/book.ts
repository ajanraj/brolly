import { canvas, disc, FONT, measure, mix, poly, type Ctx } from "../view/gfx";
import type { PageCue } from "../view/audio";
import { artUrl } from "./art";
import { painted } from "./brush";
import { inset, layOut, LINE_K, type Laid, type Layout, type Lettered, type Pt, type Quad, type Safe } from "./layout";
import { drawMove, INKS } from "./moves";
import { AT_REST_S, crept, jolt, PAGES, startsS, STEPS, type Page } from "./pages";

/**
 * The story pages on the screen: gets their paintings, puts them into frames, letters them and lets them move a little.
 * Loaded by itself after the opening picture, and told what to show by reader.ts.
 */

/** The line round a frame, and how far a panel falls when it lands, in CSS px. */
const RULE_PX = 2.6;
/** Words follow their panel after this long. */
const WORDS_S = 1 / STEPS;
/** This typeface sits small in its box, as in src/view/gfx.ts. */
const SET = 1.34;

/** A frame made ready for its painting. All in px of the painting. */
interface Mount {
  laid: Laid;
  /** The dark shape under it, and what may show of the painting. rim is the room around both. */
  frame: HTMLCanvasElement;
  mask: HTMLCanvasElement;
  rim: number;
  sheet: Ctx;
  word: HTMLCanvasElement | null;
}

export class Book {
  private root = document.createElement("div");
  private out: Ctx;
  /** Says each panel's words to screen readers. */
  private live = document.createElement("p");
  private got = new Map<number, ImageBitmap[]>();
  private asked = new Map<number, Promise<boolean>>();
  private page: { n: number; page: Page; still: boolean; touch: boolean; starts: number[] } | null = null;
  private lay: Layout | null = null;
  private mounts: Mount[] = [];
  private dpr = 1;
  /** What was drawn last, so that nothing is drawn twice. */
  private shown = "";
  /** Strength of flashes, 0 to 1. */
  flashK = 1;

  constructor(private stage: HTMLElement) {
    this.root.className = "comic";
    this.out = canvas(1, 1);
    this.out.canvas.setAttribute("aria-hidden", "true");
    this.live.className = "said";
    this.live.setAttribute("aria-live", "polite");
    this.root.append(this.out.canvas, this.live);
    stage.append(this.root);
  }

  // ---------------------------------------------------------------- Paintings

  /** Whether every painting of page n has been made. */
  has(n: number): boolean {
    return PAGES[n - 1]?.panels.every((p) => artUrl(p.pic)) ?? false;
  }
  /** Page n can be shown now. */
  ready(n: number): boolean {
    return this.got.has(n);
  }

  /** Get page n. Tells whether that worked. The browser unpacks the pictures on a thread of its own. */
  fetch(n: number): Promise<boolean> {
    if (this.got.has(n)) return Promise.resolve(true);
    const before = this.asked.get(n);
    if (before) return before;
    if (!this.has(n)) return Promise.resolve(false);
    const one = async (pic: string): Promise<ImageBitmap> => {
      const res = await fetch(artUrl(pic)!, { priority: "low" });
      if (!res.ok) throw new Error(`Picture ${pic} of the story did not come: ${res.status}.`);
      return createImageBitmap(await res.blob());
    };
    const all = Promise.all(PAGES[n - 1]!.panels.map((p) => one(p.pic))).then(
      (pics) => {
        this.got.set(n, pics);
        return true;
      },
      () => false,
    );
    this.asked.set(n, all);
    // Whatever went wrong may go right the next time.
    void all.then(() => this.asked.delete(n));
    return all;
  }

  /** Forget the paintings of page n. The browser keeps the files. */
  drop(n: number): void {
    for (const pic of this.got.get(n) ?? []) pic.close();
    this.got.delete(n);
  }

  // ---------------------------------------------------------------- Showing

  /** Lay page n on the screen. With `still` nothing on it moves and all of it is there at once. With `touch` it is read with thumbs, and gets the seal for them. Returns when each panel goes up, and when it has been read. */
  open(n: number, still: boolean, touch: boolean): number[] {
    const page = PAGES[n - 1];
    if (!page || !this.got.has(n)) throw new Error(`Page ${n} of the story has no pictures yet. Fetch it first.`);
    const starts = startsS(page, still);
    this.page = { n, page, still, touch, starts };
    this.live.replaceChildren();
    this.rise(still);
    this.resize();
    return starts;
  }

  /** Bare paper, while a page that has been asked for is on its way. */
  blank(still: boolean): void {
    this.page = null;
    this.rise(still);
    this.resize();
  }

  private rise(still: boolean): void {
    this.root.classList.toggle("calm", still);
    this.root.classList.remove("gone");
    this.root.classList.add("up");
  }

  /** Take it off the screen. */
  close(): void {
    this.page = null;
    this.lay = null;
    this.mounts = [];
    this.live.replaceChildren();
    this.root.classList.remove("up");
    this.root.classList.add("gone");
  }

  /** Panel i has landed: say its words. Returns what is to be heard. */
  land(i: number): readonly (readonly [PageCue, number])[] {
    const panel = this.page?.page.panels[i];
    if (!panel) return [];
    const words = (panel.says ?? []).map((s) => (s.who === "storm" ? `The storm: ${s.text}` : s.text));
    const span = document.createElement("span");
    span.textContent = `${words.join(" ") || panel.alt || ""} `;
    this.live.append(span);
    return [["paper", 0], ...(panel.brushed ? ([["brush", panel.brushed.afterS ?? 0]] as const) : []), ...(panel.heard ?? [])];
  }

  /** The screen has another size, or a page has been opened. */
  resize(): void {
    this.shown = "";
    const { clientWidth: w, clientHeight: h } = this.stage;
    const s = getComputedStyle(this.stage);
    const px = (v: string): number => Number.parseFloat(v) || 0;
    const safe: Safe = { top: px(s.paddingTop), left: px(s.paddingLeft), right: px(s.paddingRight), bottom: px(s.paddingBottom) };
    this.dpr = Math.min(devicePixelRatio || 1, 3);
    const el = this.out.canvas;
    [el.width, el.height] = [Math.round(w * this.dpr), Math.round(h * this.dpr)];
    [el.style.width, el.style.height] = [`${el.width / this.dpr}px`, `${el.height / this.dpr}px`];
    this.out.imageSmoothingEnabled = false;
    if (!this.page) return;
    const lay = layOut(this.page.page, w, h, safe, this.dpr, measure, this.page.touch);
    this.lay = lay;
    this.mounts = lay.panels.map((laid) => this.mount(laid));
    // The pause button moves into the corner of the page.
    this.stage.style.setProperty("--page-right", `${w - lay.corner.x - 46}px`);
    this.stage.style.setProperty("--page-bottom", `${h - lay.corner.y - lay.corner.h / 2 - 22}px`);
  }

  private mount(laid: Laid): Mount {
    const { crop, box, frame, panel } = laid;
    const k = this.dpr / crop.scale;
    const rule = Math.max(1, Math.round(RULE_PX * k));
    const rim = rule + 2;
    const [w, h] = [crop.w + rim * 2, crop.h + rim * 2];
    const place = (q: Quad): Pt[] => q.map(([x, y]): Pt => [(x - box.x) * k + rim, (y - box.y) * k + rim]);
    const cut = (q: Quad): HTMLCanvasElement => {
      const c = canvas(w, h);
      poly(c, place(q), INKS.ink);
      return c.canvas;
    };
    const { brushed: b } = panel;
    const red = b?.ink === "red";
    return {
      laid,
      rim,
      frame: cut(inset(frame, -rule / k)),
      mask: cut(frame),
      sheet: canvas(w, h),
      word: b ? painted(b.text, b.tall, b.tilt ?? 0, red ? [INKS.red, INKS.paper, INKS.ink] : [INKS.paper, INKS.ink, INKS.ink]) : null,
    };
  }

  // ---------------------------------------------------------------- Drawing

  /** Whether a place on the page, in CSS px, is on the seal or right beside it. */
  onSeal(x: number, y: number): boolean {
    const seal = this.lay?.seal;
    return seal !== undefined && Math.hypot(x - seal.x, y - seal.y) < seal.r * 1.6;
  }

  /** Draw the page as it is t seconds after it opened. ring is how far a hold to skip has got, 0 to 1. Only on a touch screen does the seal show its mood. */
  draw(t: number, ring: number, seal: SealMood): void {
    const { page, lay, out: c } = this;
    const step = Math.floor((page?.still ? 0 : t) * STEPS + 1e-6);
    const turn = Math.round(ring * RING.parts);
    const now = `${step}/${turn}/${seal}`;
    if (now === this.shown) return;
    this.shown = now;
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    if (!page || !lay) return;
    const pics = this.got.get(page.n);
    if (!pics) return;
    const ages = page.starts.slice(0, -1).map((s) => (page.still ? AT_REST_S : step / STEPS - s));
    this.mounts.forEach((m, i) => {
      if (ages[i]! >= 0) this.panel(m, pics[i]!, ages[i]!, page.still);
    });
    this.mounts.forEach((m, i) => this.word(m, ages[i]!));
    this.mounts.forEach((m, i) => {
      if (ages[i]! >= WORDS_S) for (const w of m.laid.words) this.letter(w);
    });
    const all = ages.every((a) => a >= 0);
    this.corner(lay, turn / RING.parts, page.touch ? seal : "flat", all && !page.still && Math.floor(t * 2) % 2 === 1);
  }

  /** The corner of a panel's box on the canvas, on a whole pixel. */
  private at(m: Mount): Pt {
    return [Math.round(m.laid.box.x * this.dpr), Math.round(m.laid.box.y * this.dpr)];
  }

  private panel(m: Mount, pic: ImageBitmap, age: number, still: boolean): void {
    const { sheet: s, rim, laid } = m;
    const { crop, panel } = laid;
    const move = panel.move;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = "source-over";
    s.clearRect(0, 0, s.canvas.width, s.canvas.height);
    // For one step it is only ink. Then the picture is in it.
    const landing = !still && age < 1 / STEPS;
    if (!landing) {
      const [dx, dy] = crept(move, still ? AT_REST_S : age);
      s.setTransform(1, 0, 0, 1, rim - crop.x - dx, rim - crop.y - dy);
      s.drawImage(pic, 0, 0);
      if (move) drawMove(s, move, still ? AT_REST_S : age - 1 / STEPS, this.flashK);
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.globalCompositeOperation = "destination-in";
      s.drawImage(m.mask, 0, 0);
      s.globalCompositeOperation = "destination-over";
    }
    s.drawImage(m.frame, 0, 0);
    const [jx, jy] = still ? [0, 0] : jolt(move, age);
    const [x, y] = this.at(m);
    const k = crop.scale;
    this.out.drawImage(s.canvas, Math.round(x + (jx - rim) * k), Math.round(y + (jy - rim + (landing ? 2 : 0)) * k), Math.round(s.canvas.width * k), Math.round(s.canvas.height * k));
  }

  private word(m: Mount, age: number): void {
    const { word, laid } = m;
    const b = laid.panel.brushed;
    const since = age - (b?.afterS ?? 0) - WORDS_S;
    if (!word || !b || !laid.sound || since < 0) return;
    const k = laid.crop.scale;
    const s = Math.floor(since * STEPS);
    // It lands with a jerk and then holds still.
    const [jx, jy] = s === 0 ? [-3, 3] : s === 1 ? [2, -2] : s === 2 ? [-1, 1] : [0, 0];
    const [x, y] = this.at(m);
    const keep = (v: number, size: number, all: number): number => Math.round(Math.min(all - size - 2, Math.max(2, v)));
    const [w, h] = [word.width * k, word.height * k];
    const c = this.out;
    c.drawImage(word, keep(x + (laid.sound[0] - laid.crop.x + jx) * k - w / 2, w, c.canvas.width), keep(y + (laid.sound[1] - laid.crop.y + jy) * k - h / 2, h, c.canvas.height), Math.round(w), Math.round(h));
  }

  private letter({ said, lines, size, tail, ...b }: Lettered): void {
    const { out: c, dpr } = this;
    const px = (v: number): number => Math.round(v * dpr);
    const [x, y, w, h] = [px(b.x), px(b.y), px(b.w), px(b.h)];
    const line = Math.max(1, px(2));
    let from = x + w / 2;
    if (said.who === "storm") this.balloon(x, y, w, h, tail && [px(tail[0]), px(tail[1])]);
    else {
      c.fillStyle = INKS.ink;
      c.fillRect(x - line, y - line, w + line * 2, h + line * 2);
      c.fillStyle = INKS.paper;
      c.fillRect(x, y, w, h);
      // A red edge, as on the title slips of old prints.
      c.fillStyle = INKS.red;
      c.fillRect(x, y, px(4), h);
      from += px(2);
    }
    c.fillStyle = INKS.ink;
    c.font = `${size * SET * dpr}px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    lines.forEach((text, i) => c.fillText(text, from, y + h / 2 + (i - (lines.length - 1) / 2) * size * LINE_K * dpr));
  }

  /** A round balloon with stepped edges, in pixels of about one and a half CSS px. */
  private balloon(x: number, y: number, w: number, h: number, tail: Pt | null): void {
    const { out: c } = this;
    const u = Math.max(1, Math.round(this.dpr * 1.4));
    const [rx, ry, cx, cy] = [w / 2 / u, h / 2 / u, (x + w / 2) / u, (y + h / 2) / u];
    c.save();
    c.scale(u, u);
    for (const [grow, ink] of [[1.6, INKS.ink], [0, INKS.paper]] as const) {
      poly(c, Array.from({ length: 48 }, (_, i): Pt => {
        const a = (i / 48) * Math.PI * 2;
        const q = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.72;
        return [cx + q(Math.cos(a)) * (rx + grow), cy + q(Math.sin(a)) * (ry + grow)];
      }), ink);
      if (!tail) continue;
      const [tx, ty] = [tail[0] / u, tail[1] / u];
      const far = Math.hypot(tx - cx, ty - cy) || 1;
      // It stops a little short of the mouth, and never is a spear.
      const reach = Math.min(1, (Math.hypot(rx, ry) + ry * 1.5) / far, 0.9);
      const [ex, ey] = [cx + (tx - cx) * reach, cy + (ty - cy) * reach];
      const [nx, ny] = [(ty - cy) / far, (cx - tx) / far];
      const half = ry * 0.42 + grow;
      poly(c, [[cx - nx * half, cy - ny * half], [cx + nx * half, cy + ny * half], [ex + ((tx - cx) / far) * grow * 1.6, ey + ((ty - cy) / far) * grow * 1.6]], ink);
    }
    c.restore();
  }

  /** The paper corner: the pause button, which the page lays over it, and the seal that says a press goes on. */
  private corner({ corner: b, seal }: Layout, ring: number, mood: SealMood | "flat", nudge: boolean): void {
    const { out: c, dpr } = this;
    const px = (v: number): number => Math.round(v * dpr);
    const line = Math.max(1, px(RULE_PX));
    c.fillStyle = INKS.ink;
    c.fillRect(px(b.x) - line, px(b.y) - line, px(b.w) + line * 2, px(b.h) + line * 2);
    c.fillStyle = INKS.sheet;
    c.fillRect(px(b.x), px(b.y), px(b.w), px(b.h));
    // In steps like everything else.
    const u = Math.max(1, Math.round(dpr * 1.4));
    c.save();
    c.scale(u, u);
    const k = dpr / u;
    const [x, foot, r] = [seal.x * k, seal.y * k, seal.r * k];
    // It stands up from the paper, and a press pushes it down.
    const high = mood === "up" ? SEAL_PX * k : 0;
    const y = foot - high;
    const round = (from: number, ink: string, share = 1): void => {
      const n = RING.parts;
      const dots = Math.round(n * share);
      if (dots < 1) return;
      poly(c, [...(share < 1 ? [[x, y] as Pt] : []), ...Array.from({ length: dots + (share < 1 ? 1 : 0) }, (_, i): Pt => [x + Math.sin((i / n) * Math.PI * 2) * from, y - Math.cos((i / n) * Math.PI * 2) * from])], ink);
    };
    if (ring > 0) {
      round(r + RING.wide * k, "#b9a684");
      round(r + RING.wide * k, INKS.ink, ring);
      round(r + 1.5 * k, INKS.sheet);
    }
    if (high) {
      // Its side, down to the paper.
      poly(c, [[x - r, y], [x + r, y], [x + r, foot], [x - r, foot]], INKS.ink);
      disc(c, x, foot, r, INKS.ink);
    } else if (mood === "down") round(r + 2.5 * k, INKS.ink);
    round(r, mood === "pale" ? PALE : INKS.red);
    const go = nudge ? 1.5 * k : 0;
    // Cut with a knife, as on a seal.
    poly(c, [[x - r * 0.42 + go, y - r * 0.56], [x - r * 0.04 + go, y - r * 0.56], [x + r * 0.5 + go, y], [x - r * 0.04 + go, y + r * 0.56], [x - r * 0.42 + go, y + r * 0.56], [x + r * 0.08 + go, y]], INKS.paper);
    c.restore();
  }
}

/** The seal waits for presses, takes none yet, or is being pressed. */
export type SealMood = "up" | "pale" | "down";
const PALE = mix(INKS.sheet, INKS.red, 0.45);
/** It stands this far out of the paper, in CSS px. */
const SEAL_PX = 4;
/** The ring that fills round the seal while a press is held: its steps, and how far it stands out in CSS px. */
const RING = { parts: 32, wide: 6.5 };
