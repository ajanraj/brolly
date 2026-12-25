import { keyName } from "./input";
import { FEAT_IDS, FEATS, type FeatId } from "./records";
import { ACTION_KEYS, ACTIONS, arrowsOn, DEFAULT_KEYS, withArrows, type Settings } from "./settings";
import { PATTERN_KEYS, PATTERNS } from "./tuning";

export interface MenuHooks {
  settings: Settings;
  /** Played by touch: fewer and bigger things, and no keys. */
  touch: boolean;
  feats: readonly FeatId[];
  /** Called after any change, to apply and save it. */
  changed: () => void;
  resumed: () => void;
  restartWave: (() => void) | null;
  /** Read the story pages met so far. Null before the first. */
  readStory: (() => void) | null;
  toTitle: (() => void) | null;
  /** Null where the page cannot take the whole screen, or already has it. */
  fill: (() => void) | null;
  /** This phone, or the gamepad in use, can shake. The full menu always asks, as a gamepad may come later. */
  vibrates: boolean;
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

const PATTERN_SITE = "https://secondnature.sunilpai.dev/";

/** The pause menu: settings, the Feel lab and key bindings. */
export class Menu {
  private stopListening: (() => void) | null = null;

  constructor(private dialog: HTMLDialogElement) {
    dialog.tabIndex = -1;
    // A game key still held from before the pause must not press the focused button.
    dialog.addEventListener("keydown", (e) => {
      // Nor may a held Escape close the menu it has just opened.
      if (e.repeat && (e.code === "Space" || e.code === "Enter" || e.code === "Escape")) e.preventDefault();
    });
    dialog.addEventListener("cancel", (e) => {
      // Escape while choosing a key cancels the choice, not the menu.
      if (this.stopListening) {
        e.preventDefault();
        this.stopListening();
      }
    });
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  open(h: MenuHooks): void {
    if (this.isOpen) return;
    const s = h.settings;
    const close = (then?: () => void): void => {
      this.dialog.addEventListener("close", () => then?.(), { once: true });
      this.dialog.close();
    };
    const button = (text: string, run: () => void, main = false): HTMLButtonElement => {
      const b = el("button", { type: "button", className: main ? "act main" : "act" }, text);
      b.addEventListener("click", run);
      return b;
    };

    const range = (
      label: string,
      key: "music" | "sound" | "shake" | "flash" | "vibration" | "speed" | "extraHearts" | "padSize",
      o: { min?: number; max?: number; step?: number; show?: (v: number) => string; help?: string } = {},
    ): HTMLElement => {
      const show = o.show ?? ((v: number) => `${Math.round(v * 100)}%`);
      const out = el("output", {}, show(s[key]));
      const input = el("input", { type: "range", id: `set-${key}` });
      input.min = String(o.min ?? 0);
      input.max = String(o.max ?? 1);
      input.step = String(o.step ?? 0.1);
      input.value = String(s[key]);
      input.addEventListener("input", () => {
        s[key] = Number(input.value);
        out.textContent = show(s[key]);
        h.changed();
      });
      const name = el("label", { htmlFor: input.id }, label);
      if (o.help) name.append(el("small", {}, o.help));
      // Under a thumb the slider says enough, unless it counts something.
      return el("div", { className: "field" }, name, input, ...(h.touch && !o.show ? [] : [out]));
    };

    const check = (label: string, get: () => boolean, set: (v: boolean) => void, help?: string, link?: string): HTMLElement => {
      const id = `check-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
      const input = el("input", { type: "checkbox", id, checked: get() });
      input.addEventListener("change", () => {
        set(input.checked);
        h.changed();
      });
      const name = el("label", { htmlFor: id }, label);
      if (help) name.append(el("small", {}, help));
      const row = el("div", { className: "check" }, input, name);
      if (link) {
        const a = el("a", { href: link, target: "_blank", rel: "noopener" }, "See it");
        a.setAttribute("aria-label", `See ${label} explained on Second Nature`);
        row.append(a);
      }
      return row;
    };

    const top = el("div", { className: "row" }, button("Keep playing", () => close(), true));
    if (h.restartWave) top.append(button("Restart wave", () => close(h.restartWave!)));
    if (h.toTitle) top.append(button(h.restartWave && !h.touch ? "Give up the wave, back to title" : "Back to title", () => close(h.toTitle!)));

    if (h.fill) top.append(button("Full screen", () => close(h.fill!)));

    const lab = el("div", { className: "lab" });
    const fillLab = (): void =>
      lab.replaceChildren(
        ...PATTERN_KEYS.map((k) =>
          check(
            PATTERNS[k].label,
            () => s.feel[k],
            (v) => {
              s.feel[k] = v;
            },
            undefined,
            PATTERN_SITE + "#" + PATTERNS[k].id,
          ),
        ),
      );
    fillLab();
    const all = (on: boolean) => (): void => {
      for (const k of PATTERN_KEYS) s.feel[k] = on;
      fillLab();
      h.changed();
    };

    const note = el("p", { className: "note" });
    note.setAttribute("role", "status");
    const keys = el("div", { className: "keys" });
    const slots = ACTION_KEYS.flatMap((a) => [0, 1].map((slot) => ({ a, slot, b: el("button", { type: "button" }) })));
    keys.append(...slots.flatMap(({ a, slot, b }) => (slot ? [b] : [el("span", {}, ACTIONS[a]), b])));
    const arrows = check("Arrow keys also move and aim", () => arrowsOn(s.keys), (on) => {
      this.stopListening?.();
      s.keys = withArrows(s.keys, on);
      note.textContent = "";
      showKeys();
    });
    /** Labels change in place, so the button in use keeps the focus. `waiting` is the one that wants a key. */
    const showKeys = (waiting?: HTMLButtonElement): void => {
      for (const { a, slot, b } of slots) {
        const text = b === waiting ? "Press a key" : keyName(s.keys[a][slot]);
        b.textContent = text;
        b.setAttribute("aria-label", `${ACTIONS[a]}, key ${slot + 1}: ${text}`);
        b.classList.toggle("waiting", b === waiting);
      }
      // Choosing keys one by one can add or remove an arrow as well.
      arrows.querySelector("input")!.checked = arrowsOn(s.keys);
    };
    showKeys();
    for (const { a, slot, b } of slots)
      b.addEventListener("click", () => {
        this.stopListening?.();
        showKeys(b);
        const listen = (e: KeyboardEvent): void => {
          e.preventDefault();
          e.stopImmediatePropagation();
          // Still the press that chose this button.
          if (e.repeat) return;
          if (/^(Control|Alt|Meta)/.test(e.code)) note.textContent = "Ctrl, Alt and Meta run browser shortcuts. Pick another key.";
          else if (e.code !== "Escape") {
            const clash = ACTION_KEYS.find((o) => o !== a && s.keys[o].includes(e.code));
            s.keys[a][slot] = e.code;
            s.keys[a] = [...new Set(s.keys[a].filter(Boolean))];
            note.textContent = clash ? `${keyName(e.code)} is also set to "${ACTIONS[clash]}". Change one of them.` : "";
            h.changed();
          }
          stop();
        };
        const stop = (): void => {
          removeEventListener("keydown", listen, true);
          this.stopListening = null;
          showKeys();
        };
        this.stopListening = stop;
        addEventListener("keydown", listen, true);
      });

    const credit = el("a", { href: PATTERN_SITE, target: "_blank", rel: "noopener" }, "Second Nature");
    const title = el("h2", { id: "menu-title" }, "Paused");
    const motion = [range("Screen shake", "shake"), range("Lightning flashes", "flash")];
    const captions = check("Captions for sounds", () => s.captions, (v) => (s.captions = v));
    const story = [
      ...(h.readStory ? [el("div", { className: "row" }, button("Read the story", () => close(h.readStory!)))] : []),
      check("Story pages", () => s.pages, (v) => (s.pages = v)),
    ];
    const assists = [
      range("Game speed", "speed", { min: 0.5 }),
      range("Extra hearts", "extraHearts", { max: 4, step: 1, show: (v) => `+${v}`, help: "From the next wave or retry" }),
      check("No damage", () => s.invincible, (v) => (s.invincible = v)),
      check("Umbrella stays open until pressed again", () => s.guardToggle, (v) => (s.guardToggle = v)),
    ];
    const feats = el(
      "ul",
      { className: "feats" },
      ...FEAT_IDS.map((id) => {
        const done = h.feats.includes(id);
        return el("li", { className: done ? "done" : "" }, el("b", {}, `${FEATS[id].name}${done ? ", done" : ""}`), el("small", {}, FEATS[id].text));
      }),
    );
    const feel = [
      el(
        "p",
        {},
        "Each switch is one trick that makes the game feel good. They all start on. Turn some off to feel what each one does. The ideas come from ",
        credit,
        " by Sunil Pai.",
      ),
      el("div", { className: "row" }, button("All on", all(true)), button("All off", all(false))),
      lab,
    ];
    const fold = (name: string, ...kids: Node[]): HTMLElement => {
      const d = el("details", {}, el("summary", {}, name), ...kids);
      // One at a time, so the way back up stays short.
      d.setAttribute("name", "more");
      return d;
    };
    const sheet = h.touch
      ? el(
          "div",
          { className: "sheet thumbs" },
          top,
          el(
            "div",
            {},
            range("Music", "music"),
            range("Sound", "sound"),
            ...(h.vibrates ? [range("Vibration", "vibration")] : []),
            range("Button size", "padSize", { min: 0.8, max: 1.3 }),
            check("Swap hands", () => s.swapHands, (v) => (s.swapHands = v)),
          ),
          fold("Story", ...story),
          fold("Make it easier", ...assists),
          fold("Picture and captions", ...motion, captions),
          fold(`Feats ${h.feats.length}/${FEAT_IDS.length}`, feats),
          fold("Feel lab", ...feel),
        )
      : el(
          "div",
          { className: "sheet" },
          title,
          top,
          el("h3", {}, "Sound and motion"),
          range("Music", "music"),
          range("Sound effects", "sound"),
          ...motion,
          range("Vibration", "vibration"),
          captions,
          el("h3", {}, "Story"),
          ...story,
          el("h3", {}, "Assists"),
          ...assists,
          el("h3", {}, "Feats"),
          feats,
          el("h3", {}, "Feel lab"),
          ...feel,
          el("h3", {}, "Keys"),
          el("p", {}, "With a mouse, left click lunges and right click opens the umbrella."),
          arrows,
          keys,
          note,
          el(
            "div",
            { className: "row" },
            button("Reset keys", () => {
              this.stopListening?.();
              s.keys = structuredClone(DEFAULT_KEYS);
              note.textContent = "";
              h.changed();
              showKeys();
            }),
          ),
        );
    // The short menu has no heading on it.
    this.dialog.ariaLabel = "Paused";
    this.dialog.classList.toggle("thumbed", h.touch);
    this.dialog.replaceChildren(sheet);
    this.dialog.showModal();
    this.dialog.scrollTop = 0;
    // Keys and a gamepad start from the first button. A finger needs no ring around it.
    if (h.touch) this.dialog.focus();
    else top.querySelector("button")?.focus();
    this.dialog.addEventListener(
      "close",
      () => {
        this.stopListening?.();
        h.resumed();
      },
      { once: true },
    );
  }

  close(): void {
    this.dialog.close();
  }

  /** Lets a gamepad walk through the menu. */
  move(m: "up" | "down" | "left" | "right" | "ok" | "back"): void {
    if (m === "back") {
      this.close();
      return;
    }
    const at = document.activeElement;
    if (m === "ok") {
      if (at instanceof HTMLElement) at.click();
      return;
    }
    if (at instanceof HTMLInputElement && at.type === "range" && (m === "left" || m === "right")) {
      if (m === "left") at.stepDown();
      else at.stepUp();
      at.dispatchEvent(new Event("input"));
      return;
    }
    // Nothing inside a closed fold can take the focus.
    const list = [...this.dialog.querySelectorAll<HTMLElement>("button, input, summary")].filter((n) => n.tagName === "SUMMARY" || !n.closest("details:not([open])"));
    const i = list.findIndex((n) => n === at);
    const next = list[(i + (m === "up" || m === "left" ? -1 : 1) + list.length) % list.length];
    next?.focus();
    next?.scrollIntoView({ block: "nearest" });
  }
}
