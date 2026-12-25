/** What a phone's browser offers beyond touch. Everything here is asked for from a finger, and playing goes on without it. */

/** Pressing nothing for this long lets the screen go dark again, or a phone left on a table would run itself empty. */
const AWAKE_MS = 120_000;

let lock: WakeLockSentinel | null = null;
let asking = false;
let sleepAt = 0;

/** Lets the screen dim as usual, as behind the pause menu. */
export const letSleep = (): void => {
  clearTimeout(sleepAt);
  sleepAt = 0;
  void lock?.release();
  lock = null;
};

/** Keeps the screen lit for a while. Called from every lifted finger, as Safari only grants it then. */
export const keepAwake = (): void => {
  clearTimeout(sleepAt);
  sleepAt = window.setTimeout(letSleep, AWAKE_MS);
  // The browser takes the lock away by itself when the page is hidden.
  if (asking || !("wakeLock" in navigator) || (lock && !lock.released)) return;
  asking = true;
  navigator.wakeLock
    .request("screen")
    .then((got) => {
      // The game may have been paused in the meantime.
      if (sleepAt) lock = got;
      else void got.release();
    })
    .catch(() => {
      // Refused, for example with the battery low.
    })
    .finally(() => (asking = false));
};

/**
 * Whether the game can take the whole screen. In practice that is Android. An iPhone has no full screen for pages,
 * and an iPad drops it at any swipe down. Neither lets a page turn the screen, which tells them apart. The game never
 * turns it: it plays either way up.
 */
export const canFill = (): boolean =>
  document.fullscreenEnabled &&
  !document.fullscreenElement &&
  typeof (screen.orientation as (ScreenOrientation & { lock?: unknown }) | undefined)?.lock === "function" &&
  matchMedia("(pointer: coarse)").matches &&
  !matchMedia("(display-mode: fullscreen)").matches;

export const fillScreen = (): void => {
  if (!canFill()) return;
  document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {
    // The browser or the player said no. The game fits any window.
  });
};
