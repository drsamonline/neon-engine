// mods.js — drop-in content packs. No server, no download service: a pack is a
// plain script (or JSON) that registers itself, and the engine merges it in.
//
//   <script src="./mods/my-pack.js"></script>   (before the game module)
//
//   window.NEON_MODS = window.NEON_MODS || [];
//   window.NEON_MODS.push({
//     id: 'my-pack', name: 'My Pack', author: 'You', version: '1.0.0',
//     weapons: [ { id: 'railgun', name: 'Railgun', kind: 'sniper', ... } ],
//     enemies: [ { id: 'stalker',  name: 'Stalker', hp: 90, ... } ],
//     biomes:  [ ['desert', 3] ],
//   });

import { WEAPONS, WEAPON_ORDER } from './weapons.js';
import { ENEMY_TYPES } from './ai.js';
import { BIOMES } from './world.js';

const REQUIRED_WEAPON = ['id', 'name', 'kind', 'damage', 'rpm', 'range'];
const REQUIRED_ENEMY = ['id', 'name', 'hp', 'speed', 'dmg', 'radius'];

const applied = [];
const problems = [];

function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }

function validateWeapon(w, packId) {
  for (const k of REQUIRED_WEAPON) {
    if (w[k] === undefined) { problems.push(`${packId}: weapon "${w.id || '?'}" missing "${k}"`); return false; }
  }
  if (!isFiniteNum(w.damage) || !isFiniteNum(w.rpm)) { problems.push(`${packId}: weapon "${w.id}" has non-numeric damage/rpm`); return false; }
  return true;
}

function validateEnemy(e, packId) {
  for (const k of REQUIRED_ENEMY) {
    if (e[k] === undefined) { problems.push(`${packId}: enemy "${e.id || '?'}" missing "${k}"`); return false; }
  }
  if (!isFiniteNum(e.hp) || e.hp <= 0) { problems.push(`${packId}: enemy "${e.id}" needs hp > 0`); return false; }
  return true;
}

/* fill in the optional fields so a pack only has to describe what is new */
function normaliseWeapon(w) {
  return {
    mag: 12, reserveMax: 120, spread: 0.02, pellets: 1, reload: 1.5, auto: false,
    unlock: 1, price: 500, ch: 1.0, rarity: 'rare',
    palette: { body: '#4d5a72', accent: '#38f2c8', barrel: '#2a3140' },
    ...w,
  };
}
function normaliseEnemy(e) {
  return {
    behavior: 'chase', xp: 15, coins: 6, unlock: 0, scale: 1, radius: 0.5,
    color: '#5a7a4a', skin: '#7a9a5a',
    ...e,
  };
}

/* merge one pack in; returns a small report */
/**
 * Validate and register one mod pack. Problems are collected, not thrown.
 */
export function registerMod(pack) {
  const id = pack && (pack.id || pack.name);
  if (!id) { problems.push('a pack is missing "id"'); return null; }
  if (applied.some((m) => m.id === id)) { problems.push(`duplicate pack id "${id}"`); return null; }

  const report = { id, name: pack.name || id, author: pack.author || 'unknown',
    version: pack.version || '1.0.0', weapons: 0, enemies: 0, biomes: 0, skipped: 0 };

  for (const w of pack.weapons || []) {
    if (!validateWeapon(w, id)) { report.skipped++; continue; }
    if (WEAPONS[w.id] && !pack.overwrite) { problems.push(`${id}: weapon "${w.id}" already exists (set overwrite:true to replace)`); report.skipped++; continue; }
    WEAPONS[w.id] = normaliseWeapon(w);
    if (!WEAPON_ORDER.includes(w.id)) WEAPON_ORDER.push(w.id);
    report.weapons++;
  }

  for (const e of pack.enemies || []) {
    if (!validateEnemy(e, id)) { report.skipped++; continue; }
    if (ENEMY_TYPES[e.id] && !pack.overwrite) { problems.push(`${id}: enemy "${e.id}" already exists (set overwrite:true to replace)`); report.skipped++; continue; }
    ENEMY_TYPES[e.id] = normaliseEnemy(e);
    report.enemies++;
  }

  // A pool entry and a biome weight are merged into the RUNNING game, not into a
  // registry: the spawn director reads the pool by id and the world's weighted
  // pick reads the biome by name. Neither one validates what it is handed —
  // `ai.js` falls back to `ENEMY_TYPES.walker` for an id it does not know and
  // `_loadChunk` falls back to `_city` for a biome that has no generator — so a
  // misspelled id used to cost nothing and say nothing: the pack reported itself
  // as loaded while the game quietly spawned walkers, or city blocks, forever.
  // MODS.md promises "anything malformed is skipped and reported"; these two are
  // the only parts of a pack that were never checked against it.
  const pool = [];
  for (const entryId of pack.pool || []) {
    if (typeof entryId !== 'string' || !ENEMY_TYPES[entryId]) {
      problems.push(`${id}: pool entry ${JSON.stringify(entryId)} is not an enemy the engine has ` +
        '(define it in this pack before listing it)');
      report.skipped++;
      continue;
    }
    pool.push(entryId);
  }

  const biomes = [];
  for (const entry of pack.biomes || []) {
    const name = Array.isArray(entry) ? entry[0] : undefined;
    const weight = Array.isArray(entry) ? entry[1] : undefined;
    if (typeof name !== 'string' || !BIOMES.includes(name)) {
      problems.push(`${id}: biome ${JSON.stringify(name)} is not one the world can build ` +
        `(one of: ${BIOMES.join(', ')})`);
      report.skipped++;
      continue;
    }
    if (!isFiniteNum(weight) || weight <= 0) {
      problems.push(`${id}: biome "${name}" needs a weight greater than 0, not ${JSON.stringify(weight)}`);
      report.skipped++;
      continue;
    }
    biomes.push([name, weight]);
  }

  report.biomes = biomes.length;
  report.pool = pool.length ? pool : null;   // optional: add to the spawn pool
  report.extraBiomes = biomes;
  applied.push(report);
  return report;
}

/* apply every registered pack */
/**
 * Apply every pack in `window.NEON_MODS` and report what was accepted and rejected.
 */
export function applyMods() {
  const list = (typeof window !== 'undefined' && Array.isArray(window.NEON_MODS)) ? window.NEON_MODS : [];
  for (const pack of list) registerMod(pack);
  return { mods: applied.slice(), problems: problems.slice(),
    extraBiomes: applied.flatMap((m) => m.extraBiomes || []),
    pool: applied.flatMap((m) => m.pool || []) };
}

/**
 * The packs that were applied.
 */
export function listMods() { return applied.slice(); }
/**
 * Everything wrong with the packs that were offered.
 */
export function modProblems() { return problems.slice(); }

/* optional: discover packs listed in mods/index.json when served over HTTP.
   Purely a convenience — script-tag registration works with no fetch at all. */

// A URL scheme is a colon after the scheme name. A pack path has none.
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Load one pack as a classic script and answer whether it ran.
 *
 * `async = false` keeps insertion order even where the browser would otherwise
 * start the second fetch before the first has executed, so a pack that a later
 * entry depends on is already registered when that entry runs.
 */
function loadPackScript(href) {
  return new Promise((resolve) => {
    const el = document.createElement('script');
    el.src = href;
    el.async = false;
    el.onload = () => resolve(true);
    el.onerror = () => { el.remove(); resolve(false); };
    document.head.appendChild(el);
  });
}

/* How many packs have registered themselves so far. A pack registers by pushing
   onto `window.NEON_MODS`, so the length of that list before and after a script
   ran is the only evidence the browser gives us that it became a pack. */
function registeredCount() {
  return (typeof window !== 'undefined' && Array.isArray(window.NEON_MODS))
    ? window.NEON_MODS.length : 0;
}

/**
 * Read `mods/index.json`, check what it lists, and load the packs it names.
 *
 * The index is a plain list of pack files, beside it:
 *
 *   { "mods": [ "my-pack.js", { "src": "packs/other.js", "name": "Other" } ] }
 *
 * **Call it before the game is created.** A loaded pack only pushes itself onto
 * `window.NEON_MODS`, and the engine reads that list exactly once, in
 * `applyMods()` at boot — so packs discovered after `new Game()` are loaded and
 * reported but not applied:
 *
 *   import { discoverMods } from './mods.js';
 *   const found = await discoverMods();      // './mods/index.json'
 *   const game = new GameBase(cfg);          // applyMods() reads NEON_MODS here
 *
 * It answers `{ packs, loaded, problems, reason }` and never throws:
 *
 *   * `packs` — the same-origin URLs it accepted, in index order;
 *   * `loaded` — the ones that actually became packs: their script ran **and**
 *     they pushed a pack onto `window.NEON_MODS`. A script that runs and
 *     registers nothing is a problem, not a load;
 *   * `problems` — every entry it refused and every pack that failed, in words
 *     naming the entry by its position in the list. These are also added to the
 *     module's problem list, so they appear in the Progress panel after boot;
 *   * `reason` — why there was nothing to do at all (no fetch, no page, no
 *     index, an index that is not JSON), or `null` when the index was read.
 *
 * An entry's optional `name` is the label every message uses for it, so an
 * index that says `{ "src": "packs/other.js", "name": "Other" }` is told about
 * `"Other"` rather than a URL.
 *
 * An entry is refused rather than followed when it is not a path — an inline
 * `javascript:` or `data:` URL, or a URL on another origin. The index is a file
 * a player drops into `mods/`; it may name files beside it, and it must not be
 * able to point the page at code from somewhere else.
 *
 * Needs HTTP, not `file://`: a page opened from disk cannot fetch the index, and
 * `reason` says so.
 */
export async function discoverMods(base = './mods/') {
  const out = { packs: [], loaded: [], problems: [], reason: null };
  const fail = (msg) => { out.problems.push(msg); problems.push(msg); };

  if (typeof fetch !== 'function' || typeof document === 'undefined') {
    out.reason = 'discovery needs a page served over http(s)';
    return out;
  }

  const here = (typeof location !== 'undefined' && location.href) || '';
  let origin = null;
  let indexUrl = null;
  try {
    origin = new URL(here).origin;
    indexUrl = new URL('index.json', new URL(base, here)).href;
  } catch (_) {
    out.reason = `"${base}" is not a path this page can resolve`;
    return out;
  }

  let idx = null;
  try {
    const res = await fetch(indexUrl, { cache: 'no-cache' });
    if (!res.ok) {
      out.reason = `no mods/index.json (HTTP ${res.status})`;
      return out;
    }
    idx = await res.json();
  } catch (e) {
    out.reason = 'mods/index.json could not be read';
    fail(`${out.reason}: ${(e && e.message) || e}`);
    return out;
  }

  const list = idx && idx.mods;
  if (!Array.isArray(list)) {
    out.reason = 'mods/index.json has no "mods" list';
    fail('mods/index.json has no "mods" list of pack files');
    return out;
  }

  // Check every entry before loading any of them, so a refused entry costs no
  // request and the report is complete even if a later pack never loads.
  const seen = new Set();
  const queue = [];
  list.forEach((entry, i) => {
    const src = typeof entry === 'string' ? entry
      : (entry && typeof entry.src === 'string' ? entry.src : null);
    if (src === null) {
      fail(`mods/index.json entry ${i} is not a pack path or {"src": ...}`);
      return;
    }
    const text = src.trim();
    if (!text) { fail(`mods/index.json entry ${i} is an empty path`); return; }
    /* The index may label an entry with its own `name`; every message below
       names the pack the way the person who wrote the index named it. */
    const label = (entry && typeof entry === 'object' && typeof entry.name === 'string'
      && entry.name.trim()) ? entry.name.trim() : text;
    if (HAS_SCHEME.test(text)) {
      const scheme = text.split(':')[0].toLowerCase();
      // http(s) is a real location and is judged by its origin below; every
      // other scheme (javascript:, data:, blob:, file:) is code or a local
      // path wearing the shape of a URL, and is refused by name.
      if (scheme !== 'http' && scheme !== 'https') {
        fail(`mods/index.json entry ${i} "${text}" is a ${scheme}: URL, not a pack file`);
        return;
      }
    }
    let url = null;
    try { url = new URL(text, indexUrl); }
    catch (_) { fail(`mods/index.json entry ${i} "${text}" is not a path`); return; }
    if (url.origin !== origin) {
      fail(`mods/index.json entry ${i} "${text}" is on ${url.origin}, not this page's origin`);
      return;
    }
    if (seen.has(url.href)) {
      fail(`mods/index.json lists "${text}" twice`);
      return;
    }
    seen.add(url.href);
    queue.push({ href: url.href, label });
  });

  for (const { href, label } of queue) {
    out.packs.push(href);
    const before = registeredCount();
    // eslint-disable-next-line no-await-in-loop -- order is the contract
    const ran = await loadPackScript(href);
    if (!ran) { fail(`pack "${label}" did not load`); continue; }
    /* A script that ran is not a pack that loaded. A file with a typo, one that
       throws before it pushes, or one that was never a pack at all fires `load`
       exactly like a good one — and used to be reported as loaded, with nothing
       in the Progress panel to say the pack never arrived. */
    if (registeredCount() === before) {
      fail(`pack "${label}" ran but registered nothing on window.NEON_MODS`);
      continue;
    }
    out.loaded.push(href);
  }
  return out;
}
