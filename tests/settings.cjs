// tests/settings.cjs — the settings panel is a promise, and this is the gate on it.
//
// Why it exists. Three separate things were wrong with the same panel, and none of
// them could be seen from the engine's side:
//
//   * `PANEL_ROWS` drew a "Music" row whose key had no entry in `DEFAULTS`, so
//     `get('musicStyle')` answered `undefined` and the button read the literal word
//     `undefined`. The panel did not throw — it printed the word, which is worse,
//     because nothing fails.
//   * `motionBlur`, `depthOfField`, `filmGrain` and `oneHanded` had a row and no
//     default either. The panel drew them OFF while the engine read
//     `get('motionBlur') === false ? 0 : …` — `undefined` is not `false`, so motion
//     blur and depth of field were ON while the panel said OFF.
//   * `sprintToggle` and `subtitles` had a default, a row, and no consumer at all:
//     two switches that changed nothing.
//
// The guard is in two halves. The source half is cheap and needs no browser: every
// row must name a key `DEFAULTS` actually holds, and every default must be read
// somewhere the engine loads. The browser half proves the behaviour the rows claim:
// the panel draws what the engine is doing, sprint really toggles, and an enemy
// callout is a caption — including when a content pack names the enemy after markup.
//
// Run: node tests/settings.cjs        (set CHROME_PATH to override the browser)

'use strict';
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const { serve, launch, open, realErrors, testPort } = require('./harness.cjs');

const ROOT = path.resolve(__dirname, '..');
let pass = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { pass++; return; }
  failures.push(name + (detail ? ' — ' + detail : ''));
}
function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }

/* The keys of an object literal in a source file, without importing the module:
   settings.js imports weapons.js and input.js, and those want a DOM. */
function objectKeys(src, name) {
  const i = src.indexOf('export const ' + name + ' = {');
  if (i < 0) return null;
  const body = src.slice(i).split('\n};')[0];
  return [...new Set([...body.matchAll(/([A-Za-z][A-Za-z0-9]*):\s/g)].map((m) => m[1]))];
}
function rowKeys(src) {
  const i = src.indexOf('export const PANEL_ROWS = [');
  if (i < 0) return null;
  const body = src.slice(i).split('\n];')[0];
  // key, label, kind — the kind is what stops a cycle's OPTION list ('auto',
  // 'calm', 'performance') from being read as a row key.
  return [...new Set([...body.matchAll(/\[\s*'([A-Za-z][A-Za-z0-9]*)',\s*'[^']*',\s*'(?:bool|range|cycle)'/g)]
    .map((m) => m[1]))];
}

async function main() {
  // ---- 1. the source half: no row without a default, no default without a reader
  const settingsSrc = read('settings.js');
  const defaults = objectKeys(settingsSrc, 'DEFAULTS');
  const rows = rowKeys(settingsSrc);
  ok('settings.js declares DEFAULTS and PANEL_ROWS',
    Array.isArray(defaults) && defaults.length > 10 && Array.isArray(rows) && rows.length > 10,
    `DEFAULTS ${defaults && defaults.length} keys, PANEL_ROWS ${rows && rows.length} rows`);

  const noDefault = rows.filter((k) => !defaults.includes(k));
  ok('every row the panel draws has a default (a row without one printed "undefined")',
    noDefault.length === 0, 'no default for: ' + noDefault.join(', '));

  // Consumers: any other module the engine loads. settings.js itself is excluded —
  // it is the panel, and a row is not a consumer.
  const modules = fs.readdirSync(ROOT).filter((f) => f.endsWith('.js') && f !== 'settings.js'
    && f !== 'three.module.js' && f !== 'BufferGeometryUtils.js');
  const exampleDir = path.join(ROOT, 'example');
  if (fs.existsSync(exampleDir)) {
    for (const f of fs.readdirSync(exampleDir)) if (f.endsWith('.js')) modules.push(path.join('example', f));
  }
  const sources = modules.map((f) => [f, read(f)]);
  const unread = defaults.filter((k) => k !== 'binds').filter((k) => !sources.some(([, t]) =>
    new RegExp(`['"]${k}['"]|\\.${k}\\b`).test(t)));
  ok('every default is read by a module the engine loads (a toggle nothing reads is a lie)',
    unread.length === 0, 'nothing reads: ' + unread.join(', '));

  // ---- 2. the browser half: the panel draws what the engine is doing
  const server = await serve(testPort());
  const port = server.address().port;
  let browser;
  try {
    browser = await launch(puppeteer);
    const page = await browser.newPage();
    await page.setViewport({ width: 800, height: 600 });
    const seen = [];
    page.on('pageerror', (e) => seen.push(String((e && e.message) || e)));
    const { errors } = await open(page, port, 'window.__game && window.__game.scene');
    ok('the game boots with no page error before the panel is opened', errors.length === 0,
      errors.join(' | '));

    const panel = await page.evaluate(() => {
      const g = window.__game;
      g.openSettings();
      const modal = document.getElementById('settingsmodal');
      const cells = [...modal.querySelectorAll('.set-row')];
      const valueOf = (label) => {
        const r = cells.find((x) => x.querySelector('label') && x.querySelector('label').textContent === label);
        if (!r) return null;
        const t = r.querySelector('.set-toggle');
        const v = r.querySelector('.set-val');
        return t ? t.textContent.trim() : (v ? v.textContent.trim() : null);
      };
      return {
        opened: !!modal && !modal.classList.contains('hidden'),
        rows: cells.length,
        music: valueOf('Music'),
        blur: valueOf('Motion blur'),
        grain: valueOf('Film grain'),
        dof: valueOf('Depth of field'),
        oneHanded: valueOf('One-handed layout'),
        undefinedCells: cells.filter((c) => /undefined/.test(c.textContent)).map((c) => c.textContent.trim().slice(0, 40)),
        // what the engine actually holds for the same keys
        engine: {
          musicStyle: g.settings.get('musicStyle'),
          motionBlur: g.settings.get('motionBlur'),
          filmGrain: g.settings.get('filmGrain'),
        },
      };
    });
    ok('the settings panel opens', panel.opened && panel.rows > 40, `${panel.rows} rows`);
    ok('no cell in the panel says the word "undefined"', panel.undefinedCells.length === 0,
      JSON.stringify(panel.undefinedCells));
    ok('the Music row names a real choice, not a placeholder',
      /^auto$/i.test(String(panel.music)), `the Music button reads "${panel.music}"`);
    ok('the Music row agrees with the engine', panel.engine.musicStyle === 'auto',
      `settings.get('musicStyle') is ${JSON.stringify(panel.engine.musicStyle)}`);
    ok('the effect rows have real defaults, so they read OFF and are OFF',
      panel.blur === 'OFF' && panel.grain === 'OFF' && panel.dof === 'OFF' && panel.oneHanded === 'OFF',
      `blur ${panel.blur}, grain ${panel.grain}, dof ${panel.dof}, one-handed ${panel.oneHanded}`);

    // Turn bloom on through the panel the way a player does, and read the values the
    // renderer is handed. Before the fix these were ON while their rows said OFF.
    const bloom = await page.evaluate(async () => {
      const g = window.__game;
      const rows = [...document.querySelectorAll('#settingsmodal .set-row')];
      const row = rows.find((x) => x.querySelector('label') && x.querySelector('label').textContent === 'Bloom');
      row.querySelector('.set-toggle').click();
      await new Promise((r) => setTimeout(r, 400));   // the post pass builds on a frame
      const labelOf = (l) => {
        const r = rows.find((x) => x.querySelector('label') && x.querySelector('label').textContent === l);
        return r && r.querySelector('.set-toggle') ? r.querySelector('.set-toggle').textContent.trim() : null;
      };
      return {
        bloomOn: g.settings.get('bloom'),
        panelBlur: labelOf('Motion blur'),
        panelGrain: labelOf('Film grain'),
        engineMotion: g.bloom ? g.bloom.motion : null,
        engineGrain: g.bloom ? g.bloom.grain : null,
      };
    });
    ok('the panel turns bloom on', bloom.bloomOn === true, `settings.get('bloom') is ${bloom.bloomOn}`);
    ok('with bloom on, the motion-blur row still says OFF and the pass is still 0',
      bloom.panelBlur === 'OFF' && (bloom.engineMotion === 0 || bloom.engineMotion === null),
      `row says ${bloom.panelBlur}, bloom.motion is ${bloom.engineMotion}`);
    ok('with bloom on, the film-grain row still says OFF and the pass is still 0',
      bloom.panelGrain === 'OFF' && (bloom.engineGrain === 0 || bloom.engineGrain === null),
      `row says ${bloom.panelGrain}, bloom.grain is ${bloom.engineGrain}`);

    // ---- 3. sprint really toggles, and the hold behaviour is unchanged
    const sprint = await page.evaluate(() => {
      const g = window.__game;
      const p = g.player, inp = g.input;
      const speed = () => Math.hypot(p.vel.x, p.vel.z);
      const frames = (n, toggle) => { for (let i = 0; i < n; i++) p.update(1 / 60, inp, { sprintToggle: toggle }); return speed(); };
      const reset = () => {
        p.stamina = p.maxStamina; p.vel.set(0, 0, 0); p.slideT = 0;
        inp.forward = true; inp.left = false; inp.right = false; inp.back = false;
        inp.sprint = false; inp.sprintToggled = false;
      };
      // hold mode: run while the key is down, walk when it is let go
      reset(); inp.sprint = true; const holdHeld = frames(30, false);
      inp.sprint = false; const holdAfter = frames(30, false);
      // toggle mode: one press, then the key is released
      reset(); inp.sprint = true; const toggleHeld = frames(30, true);
      inp.sprint = false; const toggleAfter = frames(30, true);
      // a second press of the same key turns it off again
      inp.sprint = true; frames(3, true);
      inp.sprint = false; const stopped = frames(30, true);
      inp.forward = false;
      return { holdHeld, holdAfter, toggleHeld, toggleAfter, stopped };
    });
    ok('hold-to-sprint stops running when the key is released (unchanged)',
      sprint.holdAfter < sprint.holdHeld * 0.85,
      `held ${sprint.holdHeld.toFixed(2)}, after release ${sprint.holdAfter.toFixed(2)}`);
    ok('toggle-to-sprint keeps running after the key is released',
      sprint.toggleAfter > sprint.toggleHeld * 0.85,
      `held ${sprint.toggleHeld.toFixed(2)}, after release ${sprint.toggleAfter.toFixed(2)}`);
    ok('a second tap of the sprint key stops the toggle',
      sprint.stopped < sprint.toggleAfter * 0.85,
      `ran at ${sprint.stopped.toFixed(2)} after the second tap, ${sprint.toggleAfter.toFixed(2)} while toggled on`);

    // ---- 4. the callout: on, off, and a pack that names the enemy after markup
    const callouts = await page.evaluate(async () => {
      const g = window.__game;
      const el = () => document.getElementById('callout');
      const enemy = (name) => ({ t: { name }, group: { position: { x: g.player.pos.x, z: g.player.pos.z } } });
      g.settings.set('subtitles', true);
      g._enemySound(enemy('GRUNT'), 'spot');
      const on = el() ? { text: el().textContent, hidden: el().classList.contains('hidden') } : null;
      g.settings.set('subtitles', false);
      if (el()) el().textContent = '';
      g._enemySound(enemy('GRUNT'), 'spot');
      const off = el() ? el().textContent : null;
      g.settings.set('subtitles', true);
      const hostile = '<img src=x onerror="window.__pwned=1">';
      g._enemySound(enemy(hostile), 'death');
      return {
        on, off,
        hostileText: el() ? el().textContent : null,
        imgs: document.querySelectorAll('#callout img').length,
        pwned: !!window.__pwned,
        live: el() ? el().getAttribute('aria-live') : null,
      };
    });
    ok('with callouts on, a bark writes a caption naming the enemy',
      callouts.on && /GRUNT/.test(callouts.on.text) && !callouts.on.hidden,
      JSON.stringify(callouts.on));
    ok('with callouts off, the same bark writes nothing',
      callouts.off === '', `the line reads ${JSON.stringify(callouts.off)}`);
    ok('a pack cannot put markup in the caption',
      callouts.imgs === 0 && !callouts.pwned && callouts.hostileText.startsWith('<img'),
      `imgs ${callouts.imgs}, handler ran ${callouts.pwned}, text ${JSON.stringify(callouts.hostileText)}`);
    ok('the caption is an aria-live region, so a screen reader announces it',
      callouts.live === 'polite', `aria-live is ${JSON.stringify(callouts.live)}`);

    const after = realErrors(seen);
    ok('no page error was raised by any of it', after.length === 0, after.join(' | '));
  } finally {
    if (browser) await browser.close();
    server.close();
  }

  if (failures.length) {
    console.error('settings test FAILED — ' + failures.length + ' failing, ' + pass + ' passing');
    for (const f of failures) console.error('  FAIL: ' + f);
    process.exit(1);
  }
  console.log('settings test passed — ' + pass + ' assertions');
}

main().catch((e) => {
  console.error('settings test FAILED — ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
