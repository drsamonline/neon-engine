# Getting started

The engine has **no build step and no dependencies**. Everything is vanilla ES
modules plus a vendored copy of three.js.

## 1. Running it

**The two game packages launch by double-clicking `index.html`.** They ship as a
single classic-script bundle, so no server is needed.

**The engine source needs a server**, because it is plain ES modules:

```bash
python3 serve.py            # then open http://localhost:8080
# or
python3 -m http.server 8080
```

If you build a game from the engine and want it to launch from disk too, bundle it
with `minify.py` — it emits an IIFE, which is what makes `file://` work. An ES
module is blocked by the browser on `file://`; a classic script is not.

## 2. Wire up a page

```html
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <link rel="stylesheet" href="./engine/hud.css" />
  <script type="importmap">
  { "imports": { "three": "./engine/three.module.js" } }
  </script>
</head>
<body>
  <canvas id="game"></canvas>
  <div id="overlay">
    <div class="panel">
      <h1>MY GAME</h1>
      <button id="playbtn" class="btn">CLICK TO PLAY</button>
    </div>
  </div>
  <script type="module" src="./mygame.js"></script>
</body>
</html>
```

The import map is required: the engine imports `three` as a bare specifier.

## 3. Build a game

```js
// mygame.js
import { GameBase } from './engine/gamebase.js';

const game = new GameBase(document.getElementById('game'), {
  seed: 1234,
  dayLength: 300,
  worldWeights: [['city', 5], ['park', 2], ['jungle', 2]],
  pool: ['walker', 'runner'],       // what the spawn director sends at you
  autoSpawn: true,
  persist: true,                    // save progression to localStorage
  startingWeapons: ['knife', 'pistol'],
  objectiveMain: 'SURVIVE',

  onGameplay(dt, g) {
    // your per-frame logic
  },
});

game.init();
game.loop();
```

That is a complete, playable open-world shooter: streaming city, first-person
controls, weapons, enemies, loot, levelling, a shop, a safe house, a HUD, a map,
music and touch controls.

## 4. Turn systems on

Everything below is off unless you ask for it. They are all just config keys.

```js
const game = new GameBase(canvas, {
  // …the above, plus:

  vehicles: true,          // drivable cars (F to get in). Default on.
  ally: true,              // a companion who follows you and shoots
  allyName: 'Rook',
  campaign: true,          // the 18-mission scripted chain
  mode: 'bossrush',        // 'arena' | 'bossrush' | 'defence' | 'extraction'
});
```

`mode` replaces the normal spawn loop with a game mode:

| Mode | What it does |
| --- | --- |
| `arena` | Endless waves that get bigger and harder. |
| `bossrush` | Bosses only, escalating, with a double-spawn every third. |
| `defence` | Hold a beacon — enemies chew on it and it heals between waves. |
| `extraction` | Crack open caches, then reach the LZ that appears. |

The two shipped games read these from the URL, which is a handy pattern:
`?ally=1&campaign=1&mode=defence`.

## 5. Reach into the systems

```js
// give the player a companion mid-run
import { Ally } from './engine/ally.js';
game.ally = new Ally(game.scene, game.world, game.player, game.audio, 'Vex');

// drop a ground hazard
game.throwables.spawnPool(game.player.pos.clone(), 'acid', { radius: 4, dps: 20 });

// put an installation in the base
game.base.install('turret', game.progression);

// push your own map marker
game.cfg.extraPois = (out) => out.push({ x: 40, z: -20, type: 'ping', label: 'Here' });
```

## 6. Go further

- **Own map markers** — `extraPois(out, game)` pushes `{ x, z, type, label }`.
- **Own difficulty curve** — `difficulty: (game) => 1 + game.stats.time / 120`.
- **Own keys** — `onGameplayKeys(game)` runs every frame before mode logic; pair it
  with `game.input.once('yourAction')`.
- **React to events** — `onKill`, `onLevelUp`, `onPickup`, `onSpawn`, `onDeath`,
  `onGib`, `onWeakBreak`, `onSteal`, `onGrab`.
- **New content** — add to `WEAPONS` / `ENEMY_TYPES`, or a new `World` biome method
  plus a weight. See [API.md](API.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

## 7. Check your work

The repo ships six tests. Three need nothing but Node; the other three need
`puppeteer-core` and a Chromium binary (set `CHROME_PATH` only if it is somewhere the
harness does not look — it probes the usual places first):

```bash
npm test                                           # all six, in order
NODE_PATH=$(npm root -g) node tests/port.cjs       # does the harness take a port it does not own?
NODE_PATH=$(npm root -g) node tests/pages.cjs      # are the page audit's deletions still deleted?
NODE_PATH=$(npm root -g) node tests/smoke.cjs      # does it boot clean?
NODE_PATH=$(npm root -g) node tests/world.cjs      # are the buildings real places?
NODE_PATH=$(npm root -g) node tests/mods.cjs       # does a content pack land in a running game?
```

The browser tests bind **a port the OS hands them** (`0` → `server.address().port`),
never `PORT`. Many hosts — this project's own sandbox among them — export `PORT` for
their own server, and a test that inherits it collides with the process that owns the
socket. On 2026-12-16 that is exactly what happened: `listen EADDRINUSE 127.0.0.1:8080`
killed the suite before a single assertion ran. Pin a port with `NEON_TEST_PORT=<n>` if
you need a fixed one; `tests/port.cjs` is the test that keeps this true.

Every browser test boots `tests/harness.cjs`'s own host page rather than a file in the
repository: the page audit deleted `example/index.html` (see `PAGES.json`), and a test
that depends on a page a sweep can delete stops measuring anything the moment it goes.
`pages.cjs` is what keeps that true — it asserts every deleted path stays absent, that
the harness page is synthesized rather than stored, and that no test navigates itself.

`world.cjs` boots the same page and then inspects the world the game actually built:
it finds a two-floor building, and asserts the upper floor is a slab at 3.3 m, that the
slab is cut by a stairwell, that the inside staircase rises in steps the controller can
climb (0.55 m or less each), that nothing sits over the stair, that the upper-floor loot
cannot be collected from the ground floor, and that a single-floor building stays
single-floor. It is the only test that would notice a building that generates, renders,
and cannot be entered.

`tests/audit.cjs` — referenced by earlier versions of this page and added in an earlier
release — is **not in the repository**. The wiring check it described does not ship, so
the two tests above are the whole suite.

## Deploying

The result is a static bundle. Drag the folder onto
[Netlify Drop](https://app.netlify.com/drop), or push to a repo and enable GitHub
Pages. All paths are relative, so it works from a sub-path. A service worker can
cache the whole thing for offline play — see the game packages for an example.

## Shipping smaller

`minify.py` bundles everything with esbuild into two files instead of ~30:

```bash
python3 minify.py        # -> _min/<game>.min.js and _min/three.module.min.js
```

Roughly 900 KB in 2 requests instead of 1.55 MB in ~30. `build_packages.py` runs it
automatically and falls back to readable source if esbuild is not installed.
