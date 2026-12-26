import "./style.css";
import { Reader } from "./comic/reader";
import { count, countFor, featCount, lostCount, startCounting, Visit } from "./counts";
import { Input, keyName } from "./input";
import { addRun, FEATS, featsFor, mergeRecords, PAGE_IDS, rankOf, shareText, type FeatId } from "./records";
import { load, onStored, parseChallenge, parseRecords, parseRun, parseSettings, store } from "./settings";
import { Game } from "./sim/game";
import { swoopReady } from "./sim/player";
import { dayOf } from "./sim/storm";
import { NO_INPUT, type GameEvent } from "./sim/types";
import { canFill, fillScreen, keepAwake, letSleep } from "./phone";
import type { Press } from "./touch";
import { PATTERN_KEYS } from "./tuning";
import { Menu } from "./ui";
import { Sound } from "./view/audio";
import { Effects } from "./view/effects";
import { Coach, LESSON_IDS, lessonsDone, THUMB_IDS, type LessonId, type ThumbId } from "./view/lesson";
import { Pads } from "./view/pads";
import { Renderer } from "./view/render";
import type { Cue } from "./view/story";

const find = <T extends Element>(q: string): T => {
  const node = document.querySelector<T>(q);
  if (!node) throw new Error(`The page is missing ${q}. Reload it to try again.`);
  return node;
};

const settings = parseSettings(load("settings"));
const records = parseRecords(load("records"));

const game = new Game({
  switches: settings.feel,
  assist: { extraHearts: settings.extraHearts, invincible: settings.invincible },
  save: parseRun(load("run")),
  typhoonOpen: records.feats.includes("finish"),
  day: dayOf(new Date()),
});
const challenge = parseChallenge(location.search, dayOf(new Date()));
if (challenge) game.challenge(challenge.day, challenge.target);
const effects = new Effects(game, settings);
const view = new Renderer(find("#view"), game, effects);
const sound = new Sound(game);
/** A phone or a tablet, as far as can be told before the first press. */
const handheld = matchMedia("(pointer: coarse)");
const input = new Input(() => settings.keys, handheld.matches ? "touch" : "keys");
const menu = new Menu(find("#menu"));
const touchPad = find<HTMLElement>("#touch");
const menuButton = find<HTMLButtonElement>("#menu-button");
const padAt = (a: Press): HTMLElement => find(`#touch [data-press="${a}"]`);
const padButtons = { jump: padAt("jump"), dash: padAt("dash"), guard: padAt("guard") };
const pads = new Pads(touchPad, padButtons, find("#stick"), menuButton);
const coach = new Coach(records.thumbs);
const { thumbs } = input;

const stage = find<HTMLElement>("#stage");
/** What the notch and the round corners take of the page. The stage's padding is there to be read here. */
const fit = (): void => {
  const s = getComputedStyle(stage);
  const px = (v: string): number => Number.parseFloat(v) || 0;
  view.resize({ top: px(s.paddingTop), left: px(s.paddingLeft), right: px(s.paddingRight), bottom: px(s.paddingBottom) }, handheld.matches);
};
/** Tell the picture and the thumbs where the page's buttons lie. Called after everything that can move them. */
const findButtons = (): void => {
  view.keepClear(menuButton.getBoundingClientRect(), padButtons.dash.getBoundingClientRect());
  thumbs.middle = stage.clientWidth / 2;
  thumbs.swapped = settings.swapHands;
  pads.place(thumbs);
};

const showPrompts = (): void => {
  const k = settings.keys;
  view.prompts =
    input.device === "pad"
      ? { move: "Stick", walk: "Walk", left: "Stick", right: "Stick", up: "Stick", jump: "A", dash: "X", guard: "B", begin: "Press A", touch: false }
      : input.device === "touch"
        ? { move: "", walk: "", left: "", right: "", up: "", jump: "Jump", dash: "Lunge", guard: "Open", begin: "Tap to begin", touch: true }
        : { move: `${keyName(k.left[0])} ${keyName(k.right[0])}`, walk: "Walk", left: keyName(k.left[0]), right: keyName(k.right[0]), up: keyName(k.up[0]), jump: keyName(k.jump[0]), dash: input.mouse ? "Click" : keyName(k.dash[0]), guard: input.mouse ? "Right click" : keyName(k.guard[0]), begin: "Press any key", touch: false };
  const touching = input.device === "touch";
  touchPad.hidden = !touching || view.posterUp;
  document.body.classList.toggle("touching", touching);
  findButtons();
};

/** Push the settings to everything that uses them. */
const apply = (): void => {
  game.on = settings.feel;
  game.assist = { extraHearts: settings.extraHearts, invincible: settings.invincible };
  sound.setVolume(settings.music, settings.sound);
  effects.setStrength(settings);
  view.flashK = settings.flash;
  view.showCaptions = settings.captions;
  view.records = records;
  input.guardToggle = settings.guardToggle;
  touchPad.style.setProperty("--pad", String(settings.padSize));
  touchPad.toggleAttribute("data-swap", settings.swapHands);
  coach.learned = records.thumbs;
  showPrompts();
};
fit();
apply();

/** Hang the title's lanterns again once a new day has begun. A run in progress keeps its own day, and so does a friend's challenge. */
const turnDay = (): void => {
  const day = dayOf(new Date());
  if (game.mode !== "title" || game.target || game.today === day) return;
  game.today = day;
  game.toTitle();
};

const home = (): void => {
  // A wave whose page is still up has not begun, so leaving loses nothing.
  if (!reader.holdsWave) {
    if (game.mode === "wave") count(...lostCount(game, input.device, "left"));
    game.walkOut();
  }
  reader.leaveRun();
  held = [];
  // Another tab may have stored its own run since. A run worth continuing replaces it, so a reload
  // offers the same lantern as this roof. A finished one, or one still on its first wave, gives way to it.
  if (game.save?.wave) store("run", game.save);
  else game.save = parseRun(load("run"));
  game.toTitle();
  view.showPoster();
  showPrompts();
};

/** The settings as they were counted last. */
let countedSettings = structuredClone(settings);
/** Which settings players reach for, each once a visit, and where a slider was going is not told. */
const countSettings = (): void => {
  const was = countedSettings;
  countedSettings = structuredClone(settings);
  for (const k of Object.keys(settings) as (keyof typeof settings)[]) {
    if (k === "feel") {
      for (const p of PATTERN_KEYS) if (was.feel[p] !== settings.feel[p] && visit.once(`trick ${p}`)) count(`trick ${p} switched`, { on: settings.feel[p] });
    } else if (JSON.stringify(was[k]) !== JSON.stringify(settings[k]) && visit.once(`setting ${k}`)) count(`setting ${k} changed`, { device: input.device });
  }
};

const restart = (): void => {
  count(...lostCount(game, input.device, "restarted"));
  game.retry();
};

const pause = (): void => {
  if (menu.isOpen) {
    menu.close();
    return;
  }
  reader.stopAgain();
  reader.forget();
  input.release();
  sound.pause(true);
  letSleep();
  const running = game.mode !== "title";
  menu.open({
    settings,
    touch: input.device === "touch",
    feats: records.feats,
    changed: () => {
      countSettings();
      apply();
      store("settings", settings);
    },
    resumed: () => {
      input.release();
      holdS = reader.holdsWave ? 0 : HOLD_S;
      sound.pause(false);
    },
    restartWave: game.mode === "wave" && !reader.holdsWave ? restart : null,
    // Up to the last page met, with any before it whose pictures never came in time.
    readStory: records.pages.length
      ? () => {
          count("story read again", { pages: records.pages.length });
          reader.again(PAGE_IDS.filter((n) => n <= Math.max(...records.pages)));
        }
      : null,
    toTitle: running ? home : null,
    fill: canFill() ? fillScreen : null,
    vibrates: input.device === "pad" || "vibrate" in navigator,
  });
};

const RUMBLE: Partial<Record<GameEvent["t"], [number, number]>> = {
  hit: [0.35, 45],
  kill: [0.6, 80],
  parry: [0.7, 60],
  block: [0.4, 40],
  clank: [0.4, 40],
  hurt: [0.9, 180],
  die: [1, 250],
  bolt: [0.5, 90],
  slam: [1, 200],
  shatter: [1, 160],
  burst: [0.8, 120],
  buffet: [0.8, 140],
  steam: [0.5, 160],
  snap: [0.4, 60],
  flood: [0.7, 200],
  roar: [0.8, 300],
  spring: [0.4, 90],
  rod: [0.7, 60],
};

/** Only on a phone, under the thumb that holds Jump: a faint tick once a lunge would be the double one. */
const READY_TICK = [0.4, 45] as const;
let readyWas = false;

/** What is felt of the story as well: a lunge at whoever still hangs on the hook, the storm sitting down, and its drum coming home. */
const CUE_RUMBLE: Partial<Record<Cue["t"], [number, number]>> = { clank: RUMBLE.clank, sits: [0.8, 180], home: [1, 400] };

/** What has been counted since the page opened. */
const visit = new Visit();

const handle = (e: GameEvent): void => {
  const counted = countFor(e, game, input.device);
  if (counted) count(...counted);
  for (const c of visit.on(e, game, input.device)) count(...c);
  if (e.t === "win") {
    // Before the finish is counted, or no run would ever be the first.
    view.story.brief = records.feats.includes("finish");
    begin = false;
  }
  view.story.on(e);
  effects.on(e);
  sound.on(e);
  // The bolt that charges the rod already shakes. Only taking the charge adds to it.
  const r = e.t === "rod" && !e.taken ? undefined : RUMBLE[e.t];
  // The one blow to be told from all others without looking.
  if (r) input.rumble(r[0] * settings.vibration, r[1], e.t === "parry");
  if (e.t === "arena") view.startWipe();
  if (e.t === "wave" || e.t === "clear" || e.t === "charm") store("run", game.save);
  if (e.t === "wave") {
    hitsBefore = game.hits;
    view.nameWave();
  }
  if (e.t === "kill" && e.kind === "kettle") award(game.hits - hitsBefore);
  if (e.t === "win") {
    // Another tab may have stored a different run since, and that one is not over.
    const kept = parseRun(load("run"));
    if (kept && kept.storm === game.storm && kept.day === game.day && kept.seed === game.seed) store("run", null);
    view.fresh = award(null);
    if (game.finished && game.target && game.finished.storm === "today" && !game.finished.assisted) count(game.finished.timeS < game.target ? "challenge won" : "challenge lost", { device: input.device });
    if (game.finished) {
      readRecords();
      Object.assign(records, addRun(records, game.finished));
      store("records", records);
    }
    game.typhoonOpen = true;
  }
  // The final blow is counted with the win, so the ending can list what it earned.
  if (game.mode !== "title" && (e.t === "parry" || (e.t === "kill" && e.kind !== "boss"))) award(null);
};

/** Hits taken before this try at the wave began. */
let hitsBefore = 0;

/**
 * Take in what another tab has stored since. Call it just before changing the records, or one
 * tab wipes out the other's. With storage blocked nothing comes back, and those in memory stay.
 */
const readRecords = (): void => {
  Object.assign(records, mergeRecords(records, parseRecords(load("records"))));
};

/** Store any lessons learned just now, so no later run explains them again. */
const learn = (ids: readonly LessonId[]): void => {
  if (ids.every((id) => records.lessons.includes(id))) return;
  readRecords();
  records.lessons = LESSON_IDS.filter((id) => ids.includes(id) || records.lessons.includes(id));
  store("records", records);
};

/** The same for gestures shown by the drawn thumbs. */
const learnThumbs = (ids: readonly ThumbId[]): void => {
  if (!ids.length) return;
  readRecords();
  records.thumbs = THUMB_IDS.filter((id) => ids.includes(id) || records.thumbs.includes(id));
  coach.learned = records.thumbs;
  store("records", records);
};

/** A story page has been read. It is not shown again before a wave, only from the pause menu. */
const learnPage = (n: number, read: boolean): void => {
  readRecords();
  records.pages = PAGE_IDS.filter((id) => id === n || records.pages.includes(id));
  count(`page ${String(n).padStart(2, "0")} ${read ? "read" : "skipped"}`, { device: input.device });
  store("records", records);
};

/** Bots of a developer play straight through, unless the address asks for the story. */
const botAtPlay = import.meta.env.DEV && navigator.webdriver && !new URLSearchParams(location.search).has("story");
const reader = new Reader({
  load: () => import("./comic/book").then(({ Book }) => new Book(stage)),
  on: () => settings.pages && !botAtPlay,
  met: () => records.pages,
  learn: learnPage,
  touch: () => input.device === "touch",
  still: () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  flash: () => settings.flash,
  heard: (cue, afterS) => sound.page(cue, afterS),
  covers: (up) => {
    sound.read(up);
    document.body.classList.toggle("reading", up);
  },
  closed: () => pause(),
});
/** What happened as a wave began under its story page. It is seen and heard once the page has gone. */
let held: GameEvent[] = [];

/** Get the pictures for the pages that can come next, while nobody waits for them. */
const getPages = (): void => {
  if (game.mode !== "title") reader.prepare(game.waveIndex + 2);
  else for (const n of [1, (game.save?.wave ?? 0) + 1]) reader.prepare(n);
};

/** Store any feats earned just now, and return the new ones. */
const award = (kettleHits: number | null): FeatId[] => {
  const isNew = (id: FeatId): boolean => !records.feats.includes(id);
  const earned = featsFor({ finished: game.finished, bestChain: game.bestChain, parries: game.parries, kettleHits, assisted: game.assisted });
  if (!earned.some(isNew)) return [];
  readRecords();
  const got = earned.filter(isNew);
  const [first] = got;
  if (!first) return [];
  records.feats.push(...got);
  for (const id of got) count(featCount(id), { device: input.device, wave: game.waveIndex + 1 });
  store("records", records);
  if (!game.finished) toast(`Feat: ${FEATS[first].name}`);
  return got;
};

// Another tab has changed something. Take it over, or this tab would later put its own older copy back.
onStored((key) => {
  if (key === "settings") {
    Object.assign(settings, parseSettings(load("settings")));
    apply();
    return;
  }
  if (key === "run") {
    // A run being played here keeps its own place to continue from.
    if (game.mode === "title" || game.mode === "win") game.save = parseRun(load("run"));
  } else {
    readRecords();
    game.typhoonOpen ||= records.feats.includes("finish");
  }
  if (game.mode === "title") game.toTitle();
});

// ------------------------------------------------------------------ Events

window.addEventListener("keydown", (e) => {
  if (menu.isOpen || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "Escape") {
    e.preventDefault();
    // Held down, it must not open the menu it has just closed.
    if (!e.repeat) pause();
    return;
  }
  // Enter and Space belong to a focused button, not to the game.
  if ((e.code === "Enter" || e.code === "Space") && e.target instanceof HTMLButtonElement) return;
  if (reader.isOpen && turnsPage(e)) {
    e.preventDefault();
    offPage.add(e.code);
    wakeSound();
    if (!e.repeat) reader.down(e.code);
    return;
  }
  // Still the press that ended a story page.
  if (e.repeat && offPage.has(e.code)) return;
  offPage.delete(e.code);
  const plays = input.keyDown(e.code);
  // Pausing is not a press: it neither begins the game nor moves the ending on.
  if (e.code === "KeyP" && !plays) {
    if (!e.repeat) pause();
    return;
  }
  if (!e.repeat) begin = true;
  if (plays) e.preventDefault();
});
window.addEventListener("keyup", (e) => {
  input.keyUp(e.code);
  reader.lift(e.code);
});
/** Any key turns a story page but those that belong to the browser or the machine, like F5 and the volume, and P, unless that is a key of the game. */
const turnsPage = (e: KeyboardEvent): boolean =>
  Object.values(settings.keys).flat().includes(e.code) || (e.code !== "KeyP" && (e.key.length === 1 || /^(Enter|Shift|Arrow.*)$/.test(e.key)));
/** Keys that went down while a story page was up. Until they are pressed anew they are not the game's. */
const offPage = new Set<string>();

/** A tap on a touch screen also sends mouse events. Those are not the mouse. */
let byMouse = false;
window.addEventListener("pointerdown", (e) => (byMouse = e.pointerType === "mouse"));
// Not pointer events: those say nothing of a second button pressed while the first is held.
window.addEventListener("mousedown", (e) => {
  if (!byMouse || menu.isOpen || (e.target instanceof Element && e.target.closest("button"))) return;
  if (reader.isOpen) reader.down(`Mouse${e.button}`);
  else input.keyDown(`Mouse${e.button}`);
});
window.addEventListener("mouseup", (e) => {
  input.keyUp(`Mouse${e.button}`);
  reader.lift(`Mouse${e.button}`);
});
// The right button opens the umbrella, not the browser's menu.
find("#stage").addEventListener("contextmenu", (e) => e.preventDefault());

const toast = (text: string): void => {
  effects.labels.push({ text, x: game.player.x, y: game.player.y - 34, age: 0 });
};

const leave = (): void => {
  input.release();
  // Old pages can be read on. Only what is pressed is lost.
  if (reader.rereads) {
    reader.forget();
    return;
  }
  // Between waves and after a loss the next fight starts by itself, so those pause as well.
  if ((game.mode === "wave" || game.mode === "cleared" || game.mode === "dead") && !menu.isOpen) pause();
};
window.addEventListener("blur", leave);
sound.onCut = leave;
// Nobody fights while turning the phone, or after a back swipe has only left the full screen.
matchMedia("(orientation: portrait)").addEventListener("change", () => {
  // A story page only lies down anew.
  if (input.device === "touch" && !reader.isOpen) leave();
});
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) leave();
});

/**
 * The page may never come back once it is out of sight, so store the run as if the player had walked
 * out of the wave. Coming back plays on, and the next wave stores the true figures again.
 */
const keepIfClosed = (): void => {
  if (visit.once("left")) count("page left", { device: input.device, minutes: Math.round(performance.now() / 6000) / 10, where: game.mode === "title" ? (view.posterUp ? "picture" : "title") : game.mode, wave: game.mode === "title" ? 0 : game.waveIndex + 1 });
  // Not begun yet. The run is stored as it should be.
  if (reader.holdsWave) return;
  if (game.mode !== "wave" && game.mode !== "dead") return;
  game.walkOut();
  if (game.save?.wave) store("run", game.save);
};
window.addEventListener("pagehide", keepIfClosed);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    leave();
    keepIfClosed();
    sound.pause(true);
    return;
  }
  if (!menu.isOpen) sound.pause(false);
});
// The stage and not the window, as it has its new size already when an iPhone is turned.
const sized = new ResizeObserver(() => {
  fit();
  findButtons();
  // A new size clears the canvas. Nothing else draws behind the menu, or before the next frame.
  view.draw(0);
  reader.resize();
});
menuButton.addEventListener("click", () => {
  menuButton.blur();
  pause();
});
/** A finger lifted further than this from the button has thought better of it. */
const SLIP_PX = 20;
// Browsers send no click for a second finger, and the first is often on the stick. This stops the click a lone finger would also send.
menuButton.addEventListener("touchend", (e) => {
  e.preventDefault();
  const { left, right, top, bottom } = menuButton.getBoundingClientRect();
  const on = [...e.changedTouches].some(({ clientX: x, clientY: y }) => x > left - SLIP_PX && x < right + SLIP_PX && y > top - SLIP_PX && y < bottom + SLIP_PX);
  // The menu may have opened by itself while the finger was down.
  if (on && !menu.isOpen) pause();
});

/** Starts sound on the first press, but never wakes it behind the pause menu. */
const wakeSound = (): void => {
  if (!menu.isOpen) sound.start();
};
input.onAny = wakeSound;
input.onDevice = showPrompts;
input.onPause = pause;
input.onMenu = (m) => {
  if (menu.isOpen) menu.move(m);
};

// ------------------------------------------------------------------ Touch

window.addEventListener("pointerdown", (e) => {
  if (!menu.isOpen && !(e.target instanceof Element && e.target.closest("#menu-button"))) begin = true;
  if (e.pointerType === "touch" && !menu.isOpen) input.touched();
  else wakeSound();
});
// Browsers count a finger's press as one when it is lifted, and only then allow sound, a lit screen and a full one.
let filled = false;
window.addEventListener("pointerup", (e) => {
  if (e.pointerType !== "touch" || menu.isOpen) return;
  wakeSound();
  keepAwake();
  // Once a visit, with the tap that begins. Whoever leaves the full screen finds it again in the pause menu.
  if (!filled) fillScreen();
  filled = true;
});
const onButton = (e: Event): boolean => e.target instanceof Element && e.target.closest("button") !== null;

// The stage takes every touch, not the drawn buttons: a thumb that is not looked at lands several millimetres off.
stage.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch" || onButton(e)) return;
  input.touched();
  if (reader.isOpen) {
    const { clientX: x, clientY: y } = e;
    if (!thumbs.steers(x)) reader.down(`Finger${e.pointerId}`);
    else {
      reader.down(`Finger${e.pointerId}`, { x, y });
      // If it is back at the stick, it steers as soon as the page has gone.
      thumbs.down(e.pointerId, x, y);
    }
    return;
  }
  if (e.isPrimary) thumbs.alone(performance.now());
  // The last picture has buttons of its own, and a tap anywhere else only moves it on.
  if (!touchPad.hidden && !view.story.pictureUp) thumbs.down(e.pointerId, e.clientX, e.clientY);
});
stage.addEventListener("pointermove", (e) => {
  thumbs.move(e.pointerId, e.clientX, e.clientY);
  reader.move(`Finger${e.pointerId}`, e.clientX, e.clientY);
});
const lift = (e: PointerEvent): void => {
  thumbs.up(e.pointerId, performance.now());
  reader.lift(`Finger${e.pointerId}`);
};
stage.addEventListener("pointerup", lift);
stage.addEventListener("pointercancel", lift);
// A finger on the game is the game's alone. Safari takes the back swipe from the edge, the double-tap zoom, the magnifier and
// selection from this event, whatever the styles say, and Chrome holds back the first few pixels of a drag. The page's own buttons still need their click.
stage.addEventListener(
  "touchstart",
  (e) => {
    if (!onButton(e) && e.cancelable) e.preventDefault();
  },
  { passive: false },
);

// ------------------------------------------------------------------ Loop

/** A press of any kind, for the opening picture and the ending. */
let begin = false;
const after = find<HTMLElement>("#after");
const share = find<HTMLButtonElement>("#share");
/** Those two buttons come up where the thumbs have been, so on a touch screen they wait until it has been left alone this long. */
const QUIET_MS = 600;
let touchedAt = 0;
for (const t of ["pointerdown", "pointerup", "pointercancel"] as const)
  window.addEventListener(t, (e) => {
    if (e.pointerType === "touch") touchedAt = performance.now();
  });
/** Phones have a sheet for sending things on. Elsewhere the result is copied. */
const sheetWaits = (): boolean => input.device === "touch" && typeof navigator.share === "function";
const nameShare = (): void => void (share.textContent = sheetWaits() ? "Share" : "Copy result");
const copy = (text: string): Promise<void> =>
  navigator.clipboard.writeText(text).then(
    () => void (share.textContent = "Copied"),
    () => void (share.textContent = "Copy blocked"),
  );
share.addEventListener("click", () => {
  const done = game.finished;
  if (!done) return;
  nameShare();
  const text = shareText(done, location.origin);
  count("result shared", { device: input.device, storm: done.storm, rank: rankOf(done), sheet: sheetWaits() });
  if (sheetWaits())
    navigator.share({ text }).catch((e: unknown) => {
      // Closing the sheet is a choice, and a second tap finds it already on its way. Anything else falls back to copying.
      if (!(e instanceof DOMException && (e.name === "AbortError" || e.name === "InvalidStateError"))) void copy(text);
    });
  else void copy(text);
  share.blur();
});
const again = find<HTMLButtonElement>("#again");
again.addEventListener("click", () => {
  again.blur();
  view.story.leave();
});

/** After the pause menu a fight waits this long for the thumbs to find their places, or until the first of them does. */
const HOLD_S = 0.9;
let holdS = 0;
/** A gamepad button held since the menu was open. */
let padSpent = false;

let last = performance.now();
const frame = (now: number): void => {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  const paused = menu.isOpen;
  input.pollPad(paused || reader.isOpen, now / 1000);
  // The button that closes the menu does not turn a page as well.
  padSpent = input.padDown && (paused || padSpent);
  if (menu.isOpen) return;
  if (reader.isOpen) {
    // The run waits: its clock, its enemies and all that is drawn of it.
    input.used();
    begin = false;
    reader.step(dt, input.padDown && !padSpent);
    sound.update();
    return;
  }

  turnDay();
  thumbs.step(performance.now(), { ready: swoopReady(game.player), grounded: game.player.grounded });
  const c = input.read();
  if (c.jumpPressed) view.story.leave();
  if (view.story.left) {
    input.used();
    home();
    return;
  }
  if (view.posterUp && game.mode === "title") {
    // Nothing moves behind the picture. The press that lifts it does nothing else.
    if ((begin || input.tapped) && view.leavePoster()) {
      count("picture left", { device: input.device, seconds: Math.round(performance.now() / 1000), returning: records.pages.length > 0, installed: matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches });
      if (challenge) count("challenge opened", { device: input.device });
      sound.open();
      // The first storm can be a few seconds away.
      getPages();
    }
    begin = false;
    input.used();
    sound.update();
    view.draw(dt);
    if (!view.posterUp) showPrompts();
    after.hidden = true;
    document.body.classList.remove("picture");
    return;
  }
  if (holdS > 0 && game.mode === "wave" && input.device === "touch" && !thumbs.busy && !input.tapped) {
    holdS = Math.max(0, holdS - dt);
    view.holdK = holdS / HOLD_S;
    pads.step(game, NO_INPUT, thumbs, null, view, 0);
    view.draw(0);
    return;
  }
  holdS = view.holdK = 0;
  // Under the lanterns the umbrella has nothing to do until hail comes, so its button makes way for their signs.
  touchPad.toggleAttribute("data-calm", game.choices.length > 0 && !game.shots.length);
  const { story } = view;
  const before = game.steps;
  if (story.holdsInput) {
    // The cat is not steered any more. A press moves the ending on.
    if (begin || input.tapped) story.press();
    begin = false;
    input.used();
    game.advance(dt, NO_INPUT, settings.speed);
  } else {
    game.advance(dt, c, settings.speed);
    if (game.steps > before) input.used();
  }
  const events = [...held.splice(0), ...game.events.splice(0)];
  const wave = events.find((e) => e.t === "wave");
  if (wave && reader.wave(wave.index)) {
    // The page goes up over the last of the old picture. The new roof, its name and its music come after it.
    held = events;
    store("run", game.save);
    if (events.some((e) => e.t === "hush")) sound.on({ t: "hush" });
    input.turnPage();
    return;
  }
  // Asked again once the wave is won, as something may have gone wrong the first time.
  if (events.some((e) => e.t === "wave" || e.t === "clear")) getPages();
  learn(lessonsDone(game, events));
  if (input.device === "touch") {
    learnThumbs(coach.step(game, events, records.lessons, dt));
    pads.step(game, c, thumbs, coach.ask, view, dt);
    const ready = swoopReady(game.player);
    if (ready && !readyWas) input.rumble(READY_TICK[0] * settings.vibration, READY_TICK[1]);
    readyWas = ready;
  }
  for (const e of events) handle(e);
  effects.step(dt);
  story.step(dt);
  for (const cue of story.cues.splice(0)) {
    effects.cue(cue);
    sound.cue(cue);
    const felt = CUE_RUMBLE[cue.t];
    if (felt) input.rumble(felt[0] * settings.vibration, felt[1]);
  }
  sound.update();
  view.draw(dt);
  document.body.classList.toggle("picture", story.pictureUp);
  if (after.hidden === story.offersTitle) {
    after.hidden = !story.offersTitle;
    nameShare();
    touchedAt = performance.now();
    after.inert = input.device === "touch";
  }
  if (performance.now() - touchedAt > QUIET_MS) after.inert = false;
};
startCounting();
// Words are drawn on the canvas, so wait for the typeface before the first frame.
void document.fonts.load('20px "Jersey 10"').finally(() => {
  requestAnimationFrame(frame);
  sized.observe(stage);
});

if (import.meta.env.DEV) Object.assign(window, { brolly: { game, effects, view, input, settings, reader, comic: (page?: number, seconds?: number) => reader.show(page, seconds) } });
