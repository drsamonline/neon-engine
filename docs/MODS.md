# Writing a content pack

A pack is a plain script that registers itself. There is **no server, no download
service and no build step** — drop the file in `mods/`, add one `<script>` tag, and
it is loaded. It works with the network unplugged.

## 1. Register

```js
// mods/my-pack.js
window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({
  id: 'my-pack',            // required, must be unique
  name: 'My Pack',
  author: 'Your Name',
  version: '1.0.0',

  weapons: [ /* ... */ ],
  enemies: [ /* ... */ ],
  biomes:  [ ['desert', 3] ],   // extra biome weighting
  pool:    ['my-zombie'],       // add to the spawn pool
  overwrite: false,             // true to replace built-in ids
});
```

## 2. Load it

```html
<script src="./mods/my-pack.js"></script>      <!-- before the game module -->
<script type="module" src="./survival.js"></script>
```

### Or list the packs in `mods/index.json`

A page that may carry several packs can list them in one file instead of editing
the HTML each time. Entries are pack files beside the index — a bare path, or
`{"src": "packs/other.js"}`:

```json
{ "mods": [ "my-pack.js", { "src": "packs/other.js", "name": "Other" } ] }
```

```js
import { discoverMods } from './mods.js';

const found = await discoverMods();        // reads ./mods/index.json
// found.loaded   — the packs that actually registered (see below)
// found.problems — every entry refused and every pack that did not arrive
const game = new GameBase(cfg);            // applyMods() reads them at boot
```

Call it **before** the game is created: a loaded pack only registers itself on
`window.NEON_MODS`, and the engine reads that list exactly once, in `applyMods()`.

### The base is relative to the page — pass your module's URL if they differ

`discoverMods()` with no argument resolves `./mods/index.json` against the
**page's** URL, which is only right when the page sits beside `mods/`. A page in
`/play/` that imports `/engine/example/game.js` would look for
`/play/mods/index.json` and find nothing. Resolve the base against the module
that owns the packs instead, and it is right from any page:

```js
const found = await discoverMods(new URL('./mods/', import.meta.url).href);
```

`example/game.js` does exactly this, and `example/mods/` ships a working index
with two packs — `hello-pack.js` (declares an enemy) and `hello-arms.js`
(declares a weapon and puts that enemy in the spawn pool) — so a pack added to
that folder appears in the example game with no edit to any page. The test
harness serves its page from `/__harness/`, so it proves the module-relative
form: a page-relative base is a 404 there.

### The index is ordered, and a pack may depend on the one above it

Packs are loaded one at a time, in index order (`async = false` on each
`<script>`, awaited before the next), and they are applied in the order they
registered. So an entry may build on an earlier one: `hello-arms.js` lists
`pool: ['hello-shambler']`, an enemy `hello-pack.js` declares, and the pool entry
is accepted because the earlier pack registered first.

Swap the two entries in `example/mods/index.json` and the second pack is refused
with

    hello-arms: pool entry "hello-shambler" is not an enemy the engine has

— the pool is validated against the enemies that exist when the pack is applied,
so the order is a contract, not a preference. `node tests/mods.cjs` asserts the
forward order and goes red on the swap.

A project with no `mods/` directory is not an error — `reason` says there is no
index and the boot continues.

`loaded` means the pack **registered itself** — its script ran *and* it pushed a
pack onto `window.NEON_MODS`. A script that runs and registers nothing (a file
with a typo, one that throws before it pushes, one that was never a pack) fires
`load` exactly like a good pack, so it is reported as a problem instead of being
counted: *"ran but registered nothing on window.NEON_MODS"*. An entry's optional
`name` is the label every message uses for it, so `{"src": "packs/other.js",
"name": "Other"}` is reported as `"Other"` rather than as a URL.

An entry is refused, by its position in the list, when it is not a path — an
inline `javascript:` or `data:` URL, or a URL on another origin. The index is a
file you drop into `mods/`, and it may name the files beside it; it cannot point
the page at code from somewhere else. A pack that fails to load is reported the
same way, never silently skipped. This needs HTTP: a page opened from `file://`
cannot fetch the index, and `discoverMods()` says so in `reason` rather than
throwing.

Nothing is required to use it — the `<script>` tag above works with no fetch at
all, and is the wiring that works offline.

## Weapons

Required: `id`, `name`, `kind`, `damage`, `rpm`, `range`. Everything else has a
default.

```js
{
  id: 'railgun', name: 'Railgun', kind: 'sniper',   // kinds: pistol smg rifle shotgun
  damage: 210, rpm: 40, mag: 4,                     // sniper lmg crossbow launcher melee
  reserveMax: 24, spread: 0.001, range: 300,
  reload: 2.6, auto: false, unlock: 12, price: 3200,
  rarity: 'legendary',                              // common rare epic legendary
  palette: { body: '#3a4a6a', accent: '#59d0ff', barrel: '#1a2434' },
}
```

Set `explosive: { radius: 9, damage: 190 }` for splash, `silent: true` so it does
not attract enemies, `pellets: 9` for a shotgun spread.

## Enemies

Required: `hp`, `speed`, `dmg`, `radius`. Also needs `id` and `name`.

```js
{
  id: 'stalker', name: 'Stalker', hp: 110, speed: 5.4, dmg: 15, radius: 0.5,
  scale: 1.0, xp: 60, coins: 22, unlock: 3,
  color: '#2a3a4a', skin: '#4a6a7a',
  behavior: 'chase',        // chase | flee | guard
  sightRange: 70,           // how far it can spot you
  ranged: true, range: 26,  // ranged attackers
  summoner: true,           // calls reinforcements
  explodes: { radius: 6.5, damage: 34 },
  boss: true, elite: true,
}
```

## Rules

- Packs are validated on load. Anything malformed is skipped and reported — a bad
  pack can never break the game.
- Adding an id that already exists is rejected unless you set `overwrite: true`.
- A `pool` entry must name an enemy the engine already has, or one **this pack**
  defines (it is checked after the pack's own enemies are registered). An id it
  does not know is reported and dropped — the spawn director would otherwise fall
  back to a walker and say nothing.
- A `biomes` entry must be `['<name>', weight]` with a weight greater than `0`, and
  the name must be one the world can build: `downtown city residential industrial
  jungle park playground school plaza desert snow swamp` (exported as `BIOMES` from
  `world.js`, one name per generator in `biomes.js`). Anything else is reported and
  dropped — the chunk builder would otherwise fall back to city blocks silently.
- A pack cannot run arbitrary code beyond what the script itself does — treat
  third-party packs the same as any other script you load.

## Reporting

Loaded packs and any problems appear in the **Progress** panel (press `P`): one row
per pack with its weapon and enemy counts, then **one row per problem**, in the words
`mods.js` reported it in — no console needed, which is the point on a phone. Every
string there comes from the pack, so it is shown as text and never as markup.

`example/game.js` also prints the same verdict at boot, before the game exists: a
`console.warn` naming the count and each problem, and a `console.info` carrying
`found.reason` when there is one (a project with no `mods/` directory is a quiet
line, not a warning). A broken entry never stops the boot.
