// tests/mods.cjs — headless test for drop-in content packs.
//
// `docs/MODS.md` promises that a pack is a plain script dropped in `mods/`, that
// a bad pack is "skipped and reported" and "can never break the game". Nothing
// tested either promise: the five suites before this one prove the engine boots,
// the world is real, the campaign cannot dead-end and the port is honest — none
// proves a pack actually LANDS IN A RUNNING GAME. A registry entry that is
// merged into a module nobody reads again would pass every one of them.
//
// So this test serves a real pack file as a `<script>` before the game module
// (the documented wiring, not a mock), boots the example game through the shared
// harness page, and then asks the RUNNING game what it got:
//
//   * the pack is in `game.mods` with its own version;
//   * its weapon is in `WEAPONS` and in `WEAPON_ORDER`, with the defaults filled;
//   * its enemy is in `ENEMY_TYPES`;
//   * its extra biome weight reached the World the game actually built;
//   * its pool id reached the spawn director, and an enemy of that type really
//     spawns, alive, in the scene — the half no registry check can prove.
//
// It also proves the other promise: a malformed pack is reported and skipped,
// not merged. Two defects fell out of writing it, both in `mods.js`:
//
//   * a `pool` id was concatenated into the spawn pool unchecked — `ai.js` falls
//     back to `ENEMY_TYPES.walker`, so a typo silently spawned walkers forever
//     while the Progress panel said the pack had loaded;
//   * a `biomes` entry was concatenated into the world's weights unchecked —
//     `_loadChunk` falls back to `_city`, so a misspelled biome silently built
//     city blocks forever.
//
// Both are now validated against `ENEMY_TYPES` and `BIOMES` (exported from
// world.js) and reported. The BIOMES list is checked here against the
// generators themselves, so it cannot drift from `biomes.js`.
//
// Run: node tests/mods.cjs        (set CHROME_PATH to override the browser)
'use strict';
const puppeteer = require('puppeteer-core');
const { serve, launch, open, realErrors, testPort } = require('./harness.cjs');

// 0 = let the OS pick a free port; the bound one is read back below.
// `PORT` is NOT used: it belongs to whatever server the host already runs.
const PORT = testPort();

let pass = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { pass++; return; }
  failures.push(name + (detail ? ' — ' + detail : ''));
}

/* A well-formed pack: one weapon, one enemy, one extra biome weight, and its
   own enemy in the spawn pool. */
const GOOD_PACK = `window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({
  id: 'test-pack', name: 'Test Pack', author: 'test', version: '2.1.0',
  weapons: [{ id: 'test-rail', name: 'Test Rail', kind: 'sniper',
              damage: 210, rpm: 40, range: 300 }],
  enemies: [{ id: 'test-stalker', name: 'Test Stalker', hp: 110, speed: 5.4,
              dmg: 15, radius: 0.5 }],
  biomes: [['desert', 3]],
  pool: ['test-stalker'],
});`;

/* Everything wrong that a pack can be, in one pack: a weapon id that already
   exists, an enemy with no hp, a biome the world cannot build, a real biome
   with a weight that is not one, and pool entries that name nothing. */
const BAD_PACK = `window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({
  id: 'bad-pack', name: 'Bad Pack',
  weapons: [{ id: 'pistol', name: 'Not The Pistol', kind: 'pistol',
              damage: 1, rpm: 1, range: 1 }],
  enemies: [{ id: 'no-hp', name: 'No HP', speed: 1, dmg: 1, radius: 1 }],
  biomes: [['no-such-biome', 2], ['desert', 0]],
  pool: ['no-such-enemy', null, 42],
});
window.NEON_MODS.push({ id: 'bad-pack', name: 'Bad Pack Again' });
window.NEON_MODS.push({ version: '1.0.0' });`;

/* `overwrite: true` is the documented way to replace a built-in id. */
const OVERRIDE_PACK = `window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({
  id: 'override-pack', name: 'Override Pack', overwrite: true,
  weapons: [{ id: 'pistol', name: 'Pistol (pack)', kind: 'pistol',
              damage: 99, rpm: 1, range: 1 }],
});`;

const HEAD = [
  '<script src="/mods/test-pack.js"></script>',
  '<script src="/mods/bad-pack.js"></script>',
  '<script src="/mods/override-pack.js"></script>',
].join('\n  ');

const FILES = {
  '/mods/test-pack.js': GOOD_PACK,
  '/mods/bad-pack.js': BAD_PACK,
  '/mods/override-pack.js': OVERRIDE_PACK,
};

/* --- discovery ---------------------------------------------------------

`discoverMods()` was exported, mentioned in no document and called by nothing,
so a `mods/index.json` a player wrote was never read. It is now a real loader,
and the two things worth proving about one are that it loads what it names and
that it refuses what it should not follow: an inline `javascript:`/`data:` URL,
or a URL on another origin. A pack index is a file dropped into `mods/` — it may
name the files beside it, and it must not be able to point the page elsewhere.

So the index below lists two real packs, one that 404s, and five entries that
must be refused, and the test asks a browser what happened. */
const DISC_A = `window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({ id: 'disc-a', name: 'Discovered A', version: '1.0.0',
  weapons: [{ id: 'disc-rail', name: 'Disc Rail', kind: 'sniper',
              damage: 233, rpm: 30, range: 250 }] });`;

const DISC_B = `window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({ id: 'disc-b', name: 'Discovered B', version: '1.0.0',
  enemies: [{ id: 'disc-stalker', name: 'Disc Stalker', hp: 123, speed: 4,
              dmg: 9, radius: 0.5 }] });`;

/* A file in `mods/` that is not a pack: it runs cleanly and registers nothing.
   Before this test it was reported as `loaded`, because a classic script fires
   `load` whether or not it ever pushed a pack. */
const EMPTY_PACK = `window.__emptyRan = true;`;

/* A pack whose own body throws before it pushes. `load` still fires. */
const THROWING_PACK = `window.__throwingRan = true;
throw new Error('this pack is broken');`;

/* Served on a second origin: if the index could reach it, this would run. */
const EVIL_PACK = `window.__pwned = 'cross-origin';`;

async function main() {
  // A second server on its own port is a second origin, which is the point.
  const foreign = await serve(0, { files: { '/mods/evil.js': EVIL_PACK } });
  const foreignOrigin = 'http://127.0.0.1:' + foreign.address().port;

  const INDEX = JSON.stringify({ mods: [
    '/mods/disc-a.js',
    { src: '/mods/disc-b.js', name: 'B' },
    'javascript:window.__pwned="inline"',
    'data:text/javascript,window.__pwned="data"',
    foreignOrigin + '/mods/evil.js',
    42,
    { name: 'no src' },
    '/mods/disc-a.js',
    '/mods/disc-missing.js',
    // appended, so the positions named by the refusal assertions stay put
    { src: '/mods/empty.js', name: 'Empty Pack' },
    { src: '/mods/throws.js', name: 'Throwing Pack' },
    { src: '/mods/disc-gone.js', name: 'Gone Pack' },
  ] });

  const server = await serve(PORT, { head: HEAD, files: Object.assign({}, FILES, {
    '/mods/index.json': INDEX,
    '/mods/disc-a.js': DISC_A,
    '/mods/disc-b.js': DISC_B,
    '/mods/empty.js': EMPTY_PACK,
    '/mods/throws.js': THROWING_PACK,
  }) });
  const port = server.address().port;
  let browser;
  try {
    browser = await launch(puppeteer);
    const page = await browser.newPage();
    await page.setViewport({ width: 800, height: 600 });

    // Booted far enough that the director exists: applyMods() runs at the top
    // of _boot(), so a game that reached the director has read every pack.
    const { errors } = await open(page, port, 'window.__game && window.__game.director');

    const r = await page.evaluate(async () => {
      const g = window.__game;
      const W = await import('/weapons.js');
      const A = await import('/ai.js');
      const WorldMod = await import('/world.js');
      const out = {};

      out.mods = g.mods.map((m) => ({
        id: m.id, version: m.version, weapons: m.weapons, enemies: m.enemies,
        biomes: m.biomes, pool: m.pool, skipped: m.skipped,
      }));
      out.problems = g.modProblems.slice();

      /* What the example boot's OWN discovery found. `example/game.js` calls
         discoverMods() before `new GameBase()`, with the base resolved against
         its own module URL — and this page is served from /__harness/, so a
         page-relative base would 404 here. */
      const boot = window.__mods;
      out.boot = boot ? {
        reason: boot.reason,
        packs: boot.packs.slice(),
        loaded: boot.loaded.slice(),
        problems: boot.problems.slice(),
      } : null;
      out.hello = A.ENEMY_TYPES['hello-shambler']
        ? { hp: A.ENEMY_TYPES['hello-shambler'].hp, xp: A.ENEMY_TYPES['hello-shambler'].xp }
        : null;
      out.helloPooled = g.director.pool.includes('hello-shambler');

      /* The order the packs registered themselves in, which is the order they
         were applied in. `hello-arms` depends on `hello-pack` being in this
         list before it: its `pool` entry names an enemy the first pack
         declares. */
      out.neonOrder = (typeof window.NEON_MODS !== 'undefined' && window.NEON_MODS
        ? window.NEON_MODS : []).map((m) => (m && m.id) || null);
      const arms = W.WEAPONS['hello-splitter'];
      out.arms = arms ? { damage: arms.damage, rpm: arms.rpm, kind: arms.kind } : null;

      // what the game was configured with
      out.pool = (g.cfg.pool || []).slice();
      out.cfgWeights = (g.cfg.worldWeights || []).map((w) => [w[0], w[1]]);
      // …and what the world it actually built is using
      out.worldWeights = g.world.weights.map((w) => [w[0], w[1]]);

      const rail = W.WEAPONS['test-rail'];
      out.rail = rail ? { damage: rail.damage, mag: rail.mag, rarity: rail.rarity,
        reserveMax: rail.reserveMax, pellets: rail.pellets } : null;
      out.railInOrder = W.WEAPON_ORDER.indexOf('test-rail');
      /* Pack weapons are appended in the order the packs registered, so the
         example boot's weapon (`hello-splitter`) comes after this page's. */
      out.railIsLast = W.WEAPON_ORDER[W.WEAPON_ORDER.length - 1] === 'hello-splitter';

      const st = A.ENEMY_TYPES['test-stalker'];
      out.stalker = st ? { hp: st.hp, behavior: st.behavior, xp: st.xp, coins: st.coins } : null;

      out.pistol = { damage: W.WEAPONS.pistol.damage, name: W.WEAPONS.pistol.name };
      out.badEnemy = !!A.ENEMY_TYPES['no-hp'];

      // the pack's enemy really spawns, through the director this game is using
      const before = g.director.enemies.length;
      const e = g.director.spawnAt('test-stalker', g.player.pos.clone(), 1);
      out.spawn = {
        type: e && e.type,
        maxHealth: e && e.maxHealth,
        inScene: !!(e && e.group && e.group.parent),
        alive: !!(e && e.alive),
        grew: g.director.enemies.length === before + 1,
        pooled: g.director.pool.includes('test-stalker'),
      };

      // the exported biome list must match the generators the world installs
      out.biomes = WorldMod.BIOMES.slice();
      out.noGenerator = WorldMod.BIOMES.filter(
        (n) => typeof WorldMod.World.prototype['_' + n] !== 'function');
      return out;
    });

    /* The three packs the page served with <script> tags, and the two malformed
       pushes inside BAD_PACK refused. Counted by id, not by total: the example
       boot discovers `example/mods/index.json` too, so the game's list carries
       the two packs this test did not serve. */
    const ids = r.mods.map((m) => m.id);
    ok('the three served packs applied, the two malformed ones refused',
      ['test-pack', 'bad-pack', 'override-pack'].every((id) => ids.includes(id)) &&
      ids.length === 5,
      'applied: ' + ids.join(', '));

    /* The wiring, not the loader: `example/game.js` is the shipped boot and it
       had never called discoverMods() — the documented file-index path was
       exercised by this suite and by no page. */
    ok('the example boot discovered its own mods/index.json',
      r.boot && r.boot.reason === null,
      r.boot ? JSON.stringify(r.boot.reason) : 'window.__mods was never set');
    ok('and loaded the packs that index lists',
      r.boot && r.boot.loaded.some((u) => /\/example\/mods\/hello-pack\.js$/.test(u)) &&
      r.boot.loaded.some((u) => /\/example\/mods\/hello-arms\.js$/.test(u)),
      r.boot && r.boot.loaded.join(', '));
    ok('with the base resolved against the module, not the page',
      r.boot && r.boot.packs.every((u) => /\/example\/mods\//.test(u)),
      r.boot && r.boot.packs.join(', '));
    ok('so the discovered pack is in the RUNNING game', !!r.hello, JSON.stringify(r.hello));

    /* THE ORDERING CONTRACT, proved by a page rather than by the loader's own
       unit test: `hello-arms.js` is listed second and puts `hello-shambler` —
       an enemy `hello-pack.js` declares — in the spawn pool. It can only do
       that if the first pack registered first. Swap the two entries in
       `example/mods/index.json` and this block goes red. */
    ok('the index\'s order is the order the packs registered in',
      r.neonOrder.indexOf('hello-pack') > -1 &&
      r.neonOrder.indexOf('hello-pack') < r.neonOrder.indexOf('hello-arms'),
      JSON.stringify(r.neonOrder));
    ok('a later pack may put an earlier pack\'s enemy in the pool',
      r.helloPooled === true && r.pool.includes('hello-shambler'),
      'pooled: ' + r.helloPooled + ' / pool ' + JSON.stringify(r.pool));
    ok('and the dependency was accepted, not reported as a problem',
      !r.problems.some((p) => /hello-shambler/.test(p)),
      JSON.stringify(r.problems.filter((p) => /hello-shambler/.test(p))));
    ok('the second pack\'s weapon is in the RUNNING game',
      !!r.arms && r.arms.damage === 34 && r.arms.rpm === 520,
      JSON.stringify(r.arms));
    ok('both example packs applied, neither skipped an entry',
      ids.includes('hello-pack') && ids.includes('hello-arms') &&
      r.mods.filter((m) => m.id === 'hello-pack' || m.id === 'hello-arms')
        .every((m) => m.skipped === 0),
      JSON.stringify(r.mods.filter((m) => /^hello-/.test(m.id))));

    const good = r.mods.find((m) => m.id === 'test-pack');
    ok('the pack reports its own version', good && good.version === '2.1.0');
    ok('one weapon, one enemy, one biome accepted',
      good && good.weapons === 1 && good.enemies === 1 && good.biomes === 1,
      good && JSON.stringify(good));
    ok('nothing in the good pack was skipped', good && good.skipped === 0);

    ok('the pack weapon is in WEAPONS', !!r.rail);
    ok('its declared damage survives', r.rail && r.rail.damage === 210);
    ok('the defaults a pack may omit are filled in',
      r.rail && r.rail.mag === 12 && r.rail.reserveMax === 120 &&
      r.rail.rarity === 'rare' && r.rail.pellets === 1,
      r.rail && JSON.stringify(r.rail));
    ok('it is in WEAPON_ORDER, before the pack that registered after it',
      r.railInOrder > -1 && r.railIsLast, 'index ' + r.railInOrder);

    ok('the pack enemy is in ENEMY_TYPES', !!r.stalker);
    ok('its hp survives', r.stalker && r.stalker.hp === 110);
    ok('the defaults an enemy may omit are filled in',
      r.stalker && r.stalker.behavior === 'chase' && r.stalker.xp === 15 &&
      r.stalker.coins === 6, r.stalker && JSON.stringify(r.stalker));

    ok('the extra biome reached the config the game passes to the world',
      r.cfgWeights.some((w) => w[0] === 'desert' && w[1] === 3),
      JSON.stringify(r.cfgWeights));
    ok('and the world the game actually built is weighted with it',
      r.worldWeights.some((w) => w[0] === 'desert' && w[1] === 3),
      JSON.stringify(r.worldWeights));
    ok('the unbuildable biome and the zero weight were both dropped',
      !r.cfgWeights.some((w) => w[0] === 'no-such-biome') &&
      r.cfgWeights.filter((w) => w[0] === 'desert').length === 1,
      JSON.stringify(r.cfgWeights));

    ok('the pool id reached the spawn pool', r.pool.includes('test-stalker'),
      JSON.stringify(r.pool));
    ok('an id the engine does not have is not in the pool',
      !r.pool.includes('no-such-enemy') && !r.pool.includes(null) && !r.pool.includes(42),
      JSON.stringify(r.pool));
    ok('the director the game uses holds that pool too',
      r.spawn.pooled === true);

    ok('an enemy of the pack type really spawns', r.spawn.type === 'test-stalker',
      'got ' + r.spawn.type);
    ok('it spawns with the pack hp, not a walker fallback',
      r.spawn.maxHealth === 110, 'got ' + r.spawn.maxHealth);
    ok('it is alive in the scene', r.spawn.alive && r.spawn.inScene && r.spawn.grew,
      JSON.stringify(r.spawn));

    ok('a built-in id is refused without overwrite',
      r.problems.some((p) => p.includes('weapon "pistol" already exists')));
    ok('an invalid enemy is refused', !r.badEnemy);
    ok('overwrite:true replaces a built-in', r.pistol.damage === 99 &&
      r.pistol.name === 'Pistol (pack)', JSON.stringify(r.pistol));
    ok('a duplicate pack id is refused',
      r.problems.some((p) => p.includes('duplicate pack id "bad-pack"')));
    ok('a pack with no id is refused',
      r.problems.some((p) => p.includes('a pack is missing "id"')));
    ok('a bad pool entry is named, not silently swallowed',
      r.problems.some((p) => p.includes('pool entry "no-such-enemy"')));
    ok('a bad biome name is named',
      r.problems.some((p) => p.includes('"no-such-biome"')));
    ok('a zero biome weight is named',
      r.problems.some((p) => p.includes('needs a weight greater than 0')));

    ok('BIOMES matches the generators the world installs',
      r.biomes.length > 0 && r.noGenerator.length === 0,
      'no generator for: ' + r.noGenerator.join(', '));
    ok('BIOMES covers the three generators that carry no default weight',
      ['desert', 'snow', 'swamp'].every((n) => r.biomes.includes(n)),
      r.biomes.join(', '));

    const noise = realErrors(errors);
    ok('the bad packs never reached the page as an error', noise.length === 0,
      noise.join(' | '));

    // --- discovery ----------------------------------------------------
    // After the assertions above, because discovery loads two more packs into
    // `window.NEON_MODS` and registers them: the packs booted from `<script>`
    // tags have already been read, and this page is done with them.
    const d = await page.evaluate(async (foreign) => {
      const M = await import('/mods.js');
      const W = await import('/weapons.js');
      const A = await import('/ai.js');
      const before = (window.NEON_MODS || []).length;
      const found = await M.discoverMods('/mods/');
      const after = (window.NEON_MODS || []).map((p) => p.id);

      // register them exactly as boot's applyMods() would have
      const registered = (window.NEON_MODS || []).slice(before)
        .map((p) => M.registerMod(p));

      const none = await M.discoverMods('/nowhere/');
      return {
        found,
        before, after, registered,
        none,
        pwned: window.__pwned,
        rail: W.WEAPONS['disc-rail'] ? { damage: W.WEAPONS['disc-rail'].damage } : null,
        stalker: A.ENEMY_TYPES['disc-stalker'] ? { hp: A.ENEMY_TYPES['disc-stalker'].hp } : null,
        panelProblems: M.modProblems(),
        foreign,
        emptyRan: window.__emptyRan === true,
        throwingRan: window.__throwingRan === true,
      };
    }, foreignOrigin);

    const probs = d.found.problems.join(' | ');
    ok('discovery loads the packs the index names, and only those',
      d.found.packs.length === 6 && d.found.loaded.length === 2,
      'packs ' + d.found.packs.length + ', loaded ' + d.found.loaded.length);
    ok('the index was read, so there is no reason to report', d.found.reason === null,
      String(d.found.reason));
    ok('a pack listed as a bare path is loaded first',
      d.found.loaded[0].endsWith('/mods/disc-a.js'), d.found.loaded.join(', '));
    ok('a pack listed as {"src": ...} is loaded too',
      d.found.loaded[1].endsWith('/mods/disc-b.js'), d.found.loaded.join(', '));
    ok('both packs really ran, in index order',
      d.after.length === d.before + 2 &&
      d.after[d.after.length - 2] === 'disc-a' && d.after[d.after.length - 1] === 'disc-b',
      d.after.join(', '));
    ok('a discovered pack registers like any other',
      d.registered[0] && d.registered[0].id === 'disc-a' && d.registered[0].weapons === 1,
      JSON.stringify(d.registered));
    ok('its weapon reached WEAPONS', d.rail && d.rail.damage === 233,
      JSON.stringify(d.rail));
    ok('its enemy reached ENEMY_TYPES', d.stalker && d.stalker.hp === 123,
      JSON.stringify(d.stalker));

    ok('an inline javascript: entry is refused, not followed',
      probs.includes('is a javascript: URL, not a pack file'));
    ok('an inline data: entry is refused',
      probs.includes('is a data: URL, not a pack file'));
    ok('a pack on another origin is refused by name',
      probs.includes('is on ' + d.foreign + ', not this page'), probs);
    ok('nothing from another origin ran', d.pwned === undefined, String(d.pwned));
    ok('an entry that is not a path or {"src": ...} is named by its position',
      probs.includes('entry 5 is not a pack path'), probs);
    ok('an object with no src is named too', probs.includes('entry 6 is not a pack path'), probs);
    ok('the same pack listed twice is refused the second time',
      probs.includes('lists "/mods/disc-a.js" twice'), probs);
    ok('a pack that 404s is reported, not silently missing',
      probs.includes('disc-missing.js" did not load'), probs);

    /* A script that ran is not a pack that loaded. Both files below fire `load`
       exactly like a good pack and register nothing; both used to be counted in
       `loaded`, so the Progress panel said a pack had arrived when it had not. */
    ok('a file that runs but registers no pack is not counted as loaded',
      !d.found.loaded.some((u) => u.endsWith('/mods/empty.js')),
      d.found.loaded.join(', '));
    ok('and it is named by the index, not by its URL',
      probs.includes('pack "Empty Pack" ran but registered nothing'),
      probs);
    ok('a pack whose own body throws is not counted as loaded either',
      !d.found.loaded.some((u) => u.endsWith('/mods/throws.js')) &&
      probs.includes('pack "Throwing Pack" ran but registered nothing'), probs);
    ok('the two files did run — it is the registration that is missing',
      d.emptyRan === true && d.throwingRan === true,
      'empty ' + d.emptyRan + ', throwing ' + d.throwingRan);
    ok("the index's own name labels a pack that never arrived",
      probs.includes('pack "Gone Pack" did not load'), probs);
    ok('the packs that did register are still the two real ones',
      d.after.filter((id) => id === 'disc-a').length === 1 &&
      d.after.filter((id) => id === 'disc-b').length === 1,
      d.after.join(', '));
    ok('a refused entry costs no request',
      d.found.packs.every((u) => !u.includes('evil') && !u.startsWith('javascript')),
      d.found.packs.join(', '));
    ok('a page with no index says so instead of failing',
      d.none.reason === 'no mods/index.json (HTTP 404)' && d.none.problems.length === 0,
      JSON.stringify(d.none));
    ok('what discovery refused reaches the Progress panel list',
      d.panelProblems.some((p) => p.includes('is a javascript: URL')),
      d.panelProblems.slice(-3).join(' | '));

    /* --- the boot reports what discovery found -------------------------
       A player's index that lists one pack which 404s is the ordinary case:
       they edited a file, got one path wrong, and booted. The game must still
       start — and the player must be TOLD, without having to know that P opens
       a panel. The boot now prints the verdict in the console, and the panel
       keeps the row it already had; this boots a real page against a broken
       index and reads both.

       A second server, so the virtual `example/mods/index.json` is this page's
       own index and the rest of the suite keeps the real one. */
    const BROKEN_INDEX = JSON.stringify({ mods: [
      'hello-pack.js',
      { src: 'gone.js', name: 'Gone Pack' },
    ] });
    const broken = await serve(0, {
      files: { '/example/mods/index.json': BROKEN_INDEX },
    });
    try {
      const bpage = await browser.newPage();
      const said = [];
      bpage.on('console', (m) => said.push({ type: m.type(), text: m.text() }));
      await bpage.setViewport({ width: 800, height: 600 });
      const { errors: bootErrors } = await open(bpage, broken.address().port,
        'window.__game && window.__game.director');
      const b = await bpage.evaluate(() => {
        const g = window.__game;
        g.openMeta();
        const el = document.getElementById('metamodal');
        return {
          boot: window.__mods,
          problems: g.modProblems.slice(),
          panel: el ? el.textContent : '',
          started: !!(g.director && g.player),
          hello: !!(window.NEON_MODS || []).some((m) => m && m.id === 'hello-pack'),
        };
      });
      const warn = said.find((m) => m.type === 'warn' && /\[mods\]/.test(m.text));
      ok('one broken entry does not stop the boot',
        b.started === true, 'started ' + b.started);
      ok('the good pack beside it still loaded',
        b.hello === true && b.boot.loaded.some((u) => /hello-pack\.js$/.test(u)),
        JSON.stringify(b.boot.loaded));
      ok('the boot names the entry that failed',
        b.boot.problems.some((p) => p.includes('pack "Gone Pack" did not load')),
        JSON.stringify(b.boot.problems));
      ok('and says so in the console, with the count',
        !!warn && warn.text.includes('1 pack problem(s)') && warn.text.includes('Gone Pack'),
        JSON.stringify(said.filter((m) => /\[mods\]/.test(m.text))));
      ok('the Progress panel carries the same sentence',
        /Gone Pack/.test(b.panel) && b.problems.some((p) => p.includes('Gone Pack')),
        b.problems.join(' | '));
      ok('and the page reported no error of its own',
        realErrors(bootErrors).length === 0, bootErrors.join(' | '));
      await bpage.close();
    } finally {
      broken.close();
    }

    /* An index that is not JSON is the other half of the same report: the
       loader sets a `reason` AND records a problem, so the boot must say both
       — the quiet line for a page with no packs at all, the warning for this. */
    const garbled = await serve(0, {
      files: { '/example/mods/index.json': '{ this is not json' },
    });
    try {
      const gpage = await browser.newPage();
      const gsaid = [];
      gpage.on('console', (m) => gsaid.push({ type: m.type(), text: m.text() }));
      await gpage.setViewport({ width: 800, height: 600 });
      await open(gpage, garbled.address().port,
        'window.__game && window.__game.director');
      const gi = gsaid.find((m) => m.type === 'info' && /\[mods\]/.test(m.text));
      const gw = gsaid.find((m) => m.type === 'warn' && /\[mods\]/.test(m.text));
      ok('an unreadable index is said once as a reason and once as a warning',
        !!gi && gi.text.includes('mods/index.json could not be read') &&
        !!gw && gw.text.includes('1 pack problem(s)'),
        JSON.stringify(gsaid.filter((m) => /\[mods\]/.test(m.text))));
      await gpage.close();
    } finally {
      garbled.close();
    }

  } finally {
    if (browser) await browser.close();
    server.close();
    foreign.close();
  }

  if (failures.length) {
    console.error('\nmods test FAILED — ' + failures.length + ' of ' +
      (pass + failures.length) + ' assertions');
    for (const f of failures) console.error('  FAIL ' + f);
    process.exitCode = 1;
    return;
  }
  console.log('mods test passed — ' + pass + ' assertions');
}

main().catch((e) => {
  console.error('mods test errored:', e && e.message ? e.message : e);
  process.exitCode = 1;
});
