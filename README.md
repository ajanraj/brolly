[![Brolly: a cat with a red umbrella glares up at a storm as big as a town](.github/cover.jpg)](https://brolly.ajanraj.com)

# Brolly

A cat who hates the rain takes it up with the storm. A short action game for the browser: twelve waves over three rooftops, two bosses, and one red umbrella.

**[Play it in your browser](https://brolly.ajanraj.com)**, with a keyboard, mouse, gamepad or phone. Nothing to install.

![The cat lunges at the storm again and again without touching the roof](.github/fight.gif)

## Play

| | Keyboard | Mouse | Gamepad | Touch |
| --- | --- | --- | --- | --- |
| Move and aim | A D W S or arrows | | Stick or d-pad | Drag anywhere on the left half |
| Jump, hold to glide | Space or Z | | A | The arrow |
| Lunge, eight directions | J or X | Left click | X or RT | The closed umbrella, or slide to it from the arrow |
| Open umbrella | K or C | Right click | B, LB, RB or LT | The open umbrella, or slide to it |
| Pause and settings | Esc or P | Pause button | Start | Pause button |

The arrow keys can be turned off, and every key changed, in the pause menu.

On a phone the game fills the screen either way up. A press goes to the nearest button, so thumbs need not be looked at, and the hand that holds the phone presses nothing at the side of the glass. Sliding from the arrow to the closed umbrella lunges out of a glide with one thumb, and the button turns red when that is ready. Upright there is room for one charm's sign, the nearest, so the others only show their names. Held sideways, the view looks a little past the ends of the roofs, so that a cat there comes out from behind the thumbs. A phone that cannot keep up gets a coarser picture, until the page is left.

Drawn thumbs lead straight to the first lantern and into the storm. The other moves come in the fights, each where it first helps: the umbrella with the first hail, the rest only to a player who hesitates, until it has been done once. The held jump and the slide are offered twice and then no more. In a fight against a big enemy only the umbrella is taught.

The pause menu has **Button size** and **Swap hands**, and **Full screen** on Android, where the phone also buzzes: twice for a perfect block, and with a faint tick when the double lunge is ready. On an iPhone, add the page to the home screen to lose the address bar.

The first time through, a page of a comic tells what happened before each wave. A key, click, tap or gamepad button brings the next panel, and holding it for half a second skips the page. On a phone the red seal in the corner is pale for a moment while taps may still be meant for the fight. On the stick's half only a tap turns a page, so a thumb that comes back to steer does not. Left alone, the page goes on by itself. The clock and the storm wait. Each page is shown once. After that the pause menu has them all, with any that came too late, under **Read the story**, and the switch **Story pages** turns them off.

Yellow always means danger. Four rules carry the whole game:

- **Hitting anything gives the lunge back**, so a chain can stay in the air.
- **Opening the umbrella just before a hit is a perfect block.** It sends hail back and loads the next lunge, which then does double damage and goes through armour. Aim up as you open it for hail from overhead.
- **A lunge out of a glide goes further and hits twice as hard.** So does one with jump still held at the top of a jump. A crosswind lifts a glider, and so do steam and the draught in the alley.
- **A wind shell turns plain lunges away.** Break it with returned hail or a loaded lunge, or wait for it to drop.

A lunge beats bodies, not weather: it slips past claws and teeth, but not hail, lightning, shock waves or anything that falls on you.

A few things to look out for:

- **Cloth** throws your jumps higher, and a downward lunge into it springs you back up.
- **The iron rod** on the last roof is charged by lightning. Lunge through it while it glows: the thunder breaks wind shells and leaves smaller enemies open, and your next hit is loaded.
- **High clouds** gather over the washing line and on both sides of the alley. The cloth and the draught carry you up to them, or wait for them to come down.
- **Swollen enemies** take two light hits, and one hit will not stop an attack they have begun. One lunge out of a glide bursts them.
- **A bargain** is a lantern with two charms, paid for with bad weather on the next roof. It turns up in a new storm once you have finished a run.

There are three kinds of storm. **New storm** is the main run, dealt differently each time. **Today** is a daily storm with two extra weather conditions, dealt the same way to everyone. **Typhoon** opens once you finish, and has all five conditions and three hearts. Runs are ranked by how dry the cat stayed, with split times against your best, a medal for time, nine feats to earn, your recent daily times shown by the Today lantern, and a result you can copy. Copying a daily result includes a link that challenges a friend to beat your time in the same storm.

## How it feels, and why

The target: **light on your feet, heavy on contact.**

The game is built with the patterns from [Second Nature](https://secondnature.sunilpai.dev) by Sunil Pai. Every number is in [`src/tuning.ts`](src/tuning.ts), with units in its name, and 27 patterns have their own switch. Open the pause menu and look for "Feel lab" to turn them on and off. They all start on. Each one links to its animated explanation.

Flashes are kept under the limit for safe pictures, which is three large ones in a second. A boss turns white all over at most about once a second, and only gives way a little, with a white edge, for the hits between. Knocks in a quick chain only shake the picture so far, and the umbrella that wipes the view is plain red by the time it is large. **Flashes** and **Screen shake** in the pause menu turn both down, and both start at nothing for anyone whose device asks for less motion.

The first fall off a roof in each wave costs nothing. Two kinds of quiet help are worth knowing about. On a touch screen, hail that reaches the cat waits 60 ms before it hurts, and an umbrella opened by then still stops it. That is about what a thumb loses on its way to the button, and it changes nothing for keys, mouse, gamepad or anyone who leaves the umbrella shut. The other comes after repeated losses on the same wave: enemy wind-ups get up to 20% longer, and every third loss there adds a spare heart, up to two, until you clear it. The switch for that is "Gentler after losses".

A run is saved after every wave, and a wave whose story page is still up has not begun. Leaving in the middle of one counts as losing it, with its time and hits, so a record or a challenge time is always the whole story.

## Code

You need [Bun](https://bun.sh).

```sh
bun install
bun run dev
bun test
```

| Path | What it holds |
| --- | --- |
| `src/tuning.ts` | Every feel value and the pattern switches |
| `src/sim/` | The rules: player, enemies, waves. No drawing or sound, fixed 120 steps a second |
| `src/view/` | Pixel drawing, scenery, effects and synthesised sound. Reacts to events from the rules |
| `src/view/story.ts` | When and where the story happens. It only reads the game, and draws nothing |
| `src/view/stage.ts`, `src/view/storm.ts` | Draw the story on the roofs, and the storm's belongings |
| `src/comic/pages.ts` | The story pages as data: words, grid, sounds and the one movement of every panel |
| `src/comic/*.webp` | The paintings, 480 by 320 with 14 inks, named after page and panel |
| `src/comic/reader.ts` | When a page is due, getting it ahead of time, and the presses that turn it |
| `src/comic/book.ts`, `src/comic/moves.ts`, `src/comic/brush.ts`, `src/comic/letters.ts` | Draw a page: frames, balloons, rain and brushed sounds |
| `src/comic/layout.ts` | Where everything on a page goes, on any screen. Only numbers, no drawing |
| `src/view/morning.ts`, `src/view/icons.ts` | The last picture, and the small pictures of the charms |
| `src/input.ts`, `src/ui.ts` | Keys, mouse, gamepad and the pause menu, which is shorter on a touch screen |
| `src/touch.ts` | What two thumbs on glass ask for: stick, nearest button, slides. Knows nothing of the page |
| `src/view/pace.ts` | When a phone is too slow for the full picture. It then gets a coarser canvas, and after that less rain, until the page is left |
| `src/view/pads.ts` | Draws the touch buttons, the stick and the thumbs that teach them |
| `src/view/lesson.ts` | Which lesson is due, for keys and for the drawn thumbs |
| `src/phone.ts` | Full screen, and keeping the screen lit |
| `src/counts.ts` | What is counted of the players, and where that is sent |
| `src/records.ts`, `src/settings.ts` | Best runs, feats, lessons learned, pages met, settings, and checks on everything read from storage |
| `test/` | Timing windows just inside and outside each limit, stored records, and a bot that plays full runs |

There are no sound files. The image files are the 27 paintings of the story pages, the link preview and the icons. Everything else is drawn and played by code.

The paintings and the code that shows them are no part of the first load. They come after the opening picture, each page while the wave before it is played, and a page that is late goes up ahead of the next one, or is left to the menu. To add or change a page, put `<page>-<panel>.webp` into `src/comic` and describe it in `pages.ts`. The story has to be in the middle 300 by 230 pixels, because frames are cut differently on every shape of screen. Close-ups (`CLOSE`) fill 400 by 290, and hang only in frames between 1.05 and 1.7 times as wide as tall. In development `brolly.comic(8, 3)` in the console holds page 8 three seconds in, `brolly.comic(8)` plays it, and `brolly.comic()` takes it away. An automated browser sees no pages unless the address ends in `?story`. `bun run icons` makes the home screen icons from `public/icon.svg`.

## Deploy to Cloudflare

The build is static files, served by Workers static assets with no Worker code. Every push to `main` goes live by itself: Cloudflare builds this repository with `bun run build` and publishes it. Other branches are not built. Run the check before you push, because the build does not run the tests. To publish from your own computer instead:

```sh
bun run check    # tests, build and a dry-run deploy
bun run deploy   # needs a Cloudflare login
```

Settings are in `wrangler.jsonc`, and response headers in `public/_headers`. The game lives at `brolly.ajanraj.com` and nowhere else. Players' best times are kept by their browser for that address, so moving the game loses them. The address is also in `index.html`, for link previews, and in `src/counts.ts`.

To host a copy of your own, change the route in `wrangler.jsonc` and the address in `index.html`. A copy counts nobody, because counting only starts at the address in `src/counts.ts`.

## What is counted

On its public address the game tells the [Umami](https://umami.is) at `umami.ajanraj.com` about each visit, each wave begun, resumed, lost and cleared, each run finished, and errors. It also tells which charms, feats and ranks players get, what they find for the first time (a perfect block, a caught lightning, a chain of ten), which story pages they read or skip, which settings and feel tricks they change, shared results and challenges, and where they were when they left. The wave is part of the name, as in `storm 03 lost`, with the device, the cause and the attempt beside it. It sets no cookies and sends no names, and a browser that asks not to be tracked is left alone. Anywhere else, such as in development, nothing is loaded or sent. Without a connection to Umami the game plays on as usual.

## The story (spoilers)

The storm has eight drums and has lost one. The cat has been sleeping on it, under a blanket, and on the title one corner of that is turned up. Nobody says so: there is an empty hoop on the storm's ring, and between waves it leans out of the clouds with a line in its teeth, fishes the town, and tries what it finds in the hoop: a hat, a washtub, a bucket, a cartwheel, even the moon. For the moon it comes back a second time, forces the hoop right round it and hauls. Nothing fits. It leaves the thing hanging until the next enemies come. In two of them, the kettle and the umbrella, somebody wakes up on the hook, and those it throws down on the roofs. After the last blow it sits down, and its other seven drums hop back up. The bed tries to follow them, out from under its blanket, and turns over. On the first finish the player's own lunge tosses the drum home.

The comic tells the same from the storm's side: why it does all this, and how it turns from a monster into somebody who is looking for something. It shows the studs under the blanket and lets the reader guess, but no page says what the bed is. The last page plays the storm's tune without its last note.

The seven notes heard on the way stop just short of the last one, which is only played when the drum is home. The last picture changes with the run: this run's charms are pasted on the umbrella, the cat's coat shows how wet it got, a typhoon leaves bare ribs, and one umbrella dries on the roofs for every feat. A storm fishing for its dropped drum is an old joke in Japanese folk pictures from Otsu.

## Licence

[MIT](LICENSE). The typeface, Jersey 10, has its own: the [SIL Open Font License](public/jersey-10-OFL.txt). A few small drawing helpers follow those of Second Nature, which is also MIT, copyright 2026 Sunil Pai.
