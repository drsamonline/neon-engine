// The smallest complete game on the Neon Engine — copy this file to start one.
//
// It deliberately turns on most of the optional systems so you can see them
// working. Delete the ones you do not want; each is a single config key.
import { GameBase } from '../gamebase.js';
import { discoverMods } from '../mods.js';

/* Packs first, game second.
 *
 * `docs/MODS.md` documents `discoverMods()` and the example boot did not call
 * it, so the file-index path — the one that lets a player add a pack without
 * editing a page — was exercised by its own test and by no shipped boot.
 *
 * The order is the contract: a discovered pack only pushes itself onto
 * `window.NEON_MODS`, and the engine reads that list exactly once, in
 * `applyMods()` at the top of the boot. Discover after `new GameBase()` and the
 * pack is reported as loaded but never applied.
 *
 * The base is resolved against THIS module, not the page. `'./mods/'` alone
 * would mean "beside whatever page loaded me", which is only right when the
 * page sits in `example/` — and the harness page the tests boot lives at
 * `/__harness/`, so a page-relative base is a 404 there and a silent empty
 * report everywhere else. `new URL('./mods/', import.meta.url)` is right from
 * any page.
 *
 * A project with no `mods/` directory is not an error: `discoverMods()` answers
 * a `reason` and never throws, so this line costs nothing to keep.
 */
const mods = await discoverMods(new URL('./mods/', import.meta.url).href);
window.__mods = mods;   // what was discovered, for the console and the test

/* Say it at boot.
 *
 * `discoverMods()` returns its verdict and this file used to drop it on the
 * floor: a player whose index lists a pack that 404s, throws or registers
 * nothing had to already know to press P for the Progress panel to read the
 * sentence. The panel still carries every problem (the loader adds them to the
 * same list `applyMods()` reports, so the two cannot disagree); the console is
 * the other half, where a person with devtools open is already looking.
 *
 * `reason` is separate because "there is no mods/index.json" is not a problem:
 * a project that ships no packs gets one quiet line, not a warning.
 */
if (mods.reason) console.info(`[mods] ${mods.reason}`);
if (mods.problems.length) {
  console.warn(`[mods] ${mods.problems.length} pack problem(s) from mods/index.json:` +
    mods.problems.map((p) => `\n  ${p}`).join(''));
}

const game = new GameBase(document.getElementById('game'), {
  // ---- world ----
  seed: 777,
  dayLength: 360,                 // seconds per full day/night cycle
  worldWeights: [['city', 5], ['park', 2], ['industrial', 2]],
  traffic: 5,

  // ---- enemies ----
  pool: ['walker', 'runner', 'crawler', 'spitter'],
  autoSpawn: true,

  // ---- player + progression ----
  startingWeapons: ['knife', 'pistol'],
  persist: true,
  progressionKey: 'example-progress',
  metaKey: 'example-meta',

  // ---- structures ----
  safeHouseTitle: 'Safe House',

  // ---- optional systems: delete any line you do not want ----
  vehicles: true,                 // drivable cars — F to get in
  ally: true,                     // a companion who follows and fights
  allyName: 'Rook',
  campaign: true,                 // the 16-mission chain
  mode: 'arena',                  // 'arena' | 'bossrush' | 'defence' | 'extraction'

  objectiveMain: 'SURVIVE',
});

game.init();
game.loop();
window.__game = game;   // handy for debugging and for the smoke test

// ---------------------------------------------------------------------------
// Everything below is optional. It shows the three ways you extend the engine.
// ---------------------------------------------------------------------------

// 1. A gameplay hook — reward a coin every 30 seconds survived.
let t = 0;
const base = game.cfg.onGameplay;
game.cfg.onGameplay = (dt, g) => {
  if (base) base(dt, g);
  t += dt;
  if (t > 30) { t = 0; g.progression.addCoins(25); g.hud.notify('+25\u25c8 survival bonus'); }
};

// 2. Your own keys. onGameplayKeys runs every frame before the mode logic, and
//    input.once() gives you an edge event that is not swallowed by anything else.
const baseKeys = game.cfg.onGameplayKeys;
game.cfg.onGameplayKeys = (g) => {
  if (baseKeys) baseKeys(g);
  if (g.input.once('map') && !g.mapOpen) g.hud.notify('Map opens on M — this hook fired first');
};

// 3. React to things happening. The director fires these; you can hang your own
//    logic on any of them.
game.director.onGib = (e, n) => game._gib(e, n);          // body chunks
game.director.onWeakBreak = (e) => {                       // boss core destroyed
  game.hud.notify('Core down — ' + e.t.name + ' staggered', true);
};

// 4. Your own map markers. Push {x, z, type, label}; the type must exist in the
//    HUD's POI_STYLE table, or use 'ping'.
const basePois = game.cfg.extraPois;
game.cfg.extraPois = (out, g) => {
  if (basePois) basePois(out, g);
  out.push({ x: 60, z: -60, type: 'ping', label: 'Your marker' });
};

// 5. Reach into a system directly. Anything on `game` is fair game.
//    game.base.install('turret', game.progression);       // an auto turret
//    game.throwables.spawnPool(game.player.pos.clone(), 'acid', { dps: 20 });
//    game.vehicles.spawnNear(game.player.pos, 3);
