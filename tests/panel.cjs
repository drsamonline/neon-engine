// tests/panel.cjs — headless test for the Progress panel's CONTENT PACKS section.
//
// `docs/MODS.md` §Reporting says: "Loaded packs and any problems appear in the
// **Progress** panel (press `P`)." Two halves of that sentence were never read
// by anything: `tests/mods.cjs` proves a pack lands in the running game, but no
// test ever opened the panel a player is sent to. Reading it found two defects:
//
//   * the panel printed `${n} pack issue(s) — see console`. The sentence sends a
//     player on a phone to a console a phone does not have, and it never says
//     WHICH pack or WHAT is wrong — so "problems appear in the panel" was true
//     only as a count. Each problem sentence mods.js already builds is now a row.
//   * every string in that section came from the pack (its name, its ids, and
//     the problem sentences built out of them) and went into `innerHTML` raw, so
//     a pack called `<img src=x onerror=…>` ran its handler inside the panel.
//     `esc()` in menus.js is now the one door those strings pass through.
//
// This test serves real pack files as `<script>` before the game module, boots
// the example game through the shared harness, opens the panel the way the game
// does (`openMeta()`, and the `P` binding), and reads the DOM a player sees.
//
// Run: node tests/panel.cjs        (set CHROME_PATH to override the browser)
'use strict';
const puppeteer = require('puppeteer-core');
const { serve, launch, open, testPort } = require('./harness.cjs');

const PORT = testPort();

let pass = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { pass++; return; }
  failures.push(name + (detail ? ' — ' + detail : ''));
}

/* One good pack, and one pack that is wrong in several ways at once: an enemy
   with no hp, a biome the world cannot build, and a pool entry that names
   nothing. Each of those becomes its own problem sentence. */
const GOOD_PACK = `window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({
  id: 'panel-good', name: 'Panel Good Pack', author: 'test', version: '3.0.1',
  weapons: [{ id: 'panel-rail', name: 'Panel Rail', kind: 'sniper',
              damage: 200, rpm: 40, range: 300 }],
  enemies: [{ id: 'panel-stalker', name: 'Panel Stalker', hp: 90, speed: 5,
              dmg: 12, radius: 0.5 }],
  biomes: [['desert', 2]],
  pool: ['panel-stalker'],
});`;

const BROKEN_PACK = `window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({
  id: 'panel-broken', name: 'Panel Broken Pack',
  enemies: [{ id: 'panel-no-hp', name: 'No HP', speed: 1, dmg: 1, radius: 1 }],
  biomes: [['no-such-biome', 2]],
  pool: ['panel-nothing'],
});`;

/* A pack is somebody else's script, so its strings are untrusted. This one is
   named after markup and defines an enemy whose id is markup too, so both the
   pack row and the problem sentence built from the id carry it. */
const HOSTILE_PACK = `window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({
  id: 'panel-hostile',
  name: '<img src=x onerror="window.__pwned=1">',
  enemies: [{ id: '<b onmouseover="window.__pwned=2">x</b>', name: 'Markup',
              speed: 1, dmg: 1, radius: 1 }],
});`;

const HEAD = [
  '<script src="/mods/panel-good.js"></script>',
  '<script src="/mods/panel-broken.js"></script>',
  '<script src="/mods/panel-hostile.js"></script>',
].join('\n  ');

const FILES = {
  '/mods/panel-good.js': GOOD_PACK,
  '/mods/panel-broken.js': BROKEN_PACK,
  '/mods/panel-hostile.js': HOSTILE_PACK,
};

async function main() {
  const server = await serve(PORT, { head: HEAD, files: FILES });
  const port = server.address().port;
  let browser;
  try {
    browser = await launch(puppeteer);
    const page = await browser.newPage();
    await page.setViewport({ width: 900, height: 700 });

    const { errors } = await open(page, port, 'window.__game && window.__game.director');

    /* The panel the game opens: openMeta() builds it, _metaHtml() fills it. */
    const r = await page.evaluate(() => {
      const g = window.__game;
      const out = {};

      g.openMeta();
      const el = document.getElementById('metamodal');
      out.opened = !!el;
      out.hidden = el ? el.classList.contains('hidden') : null;
      out.role = el ? el.getAttribute('role') : null;
      out.label = el ? el.getAttribute('aria-label') : null;

      const body = el && el.querySelector('.meta-body');
      out.hasBody = !!body;
      const html = body ? body.innerHTML : '';
      out.html = html;
      out.text = body ? body.innerText : '';

      // the section itself, so a pack name elsewhere in the panel cannot satisfy
      // an assertion by accident
      const secs = body ? Array.from(body.querySelectorAll('.meta-sec')) : [];
      const sec = secs.find((s) => /CONTENT PACKS/.test(s.textContent)) || null;
      out.hasSection = !!sec;
      out.secText = sec ? sec.innerText : '';
      out.secHtml = sec ? sec.innerHTML : '';
      out.rows = sec ? Array.from(sec.querySelectorAll('.pack-issue')).map((n) => n.innerText) : [];

      out.mods = g.mods.map((m) => ({ id: m.id, name: m.name, weapons: m.weapons, enemies: m.enemies }));
      out.problems = g.modProblems.slice();

      // did any of the pack's markup become DOM?
      out.images = el ? el.querySelectorAll('img').length : -1;
      out.bold = el ? el.querySelectorAll('b[onmouseover]').length : -1;
      out.pwned = window.__pwned;
      return out;
    });

    ok('openMeta() builds the panel', r.opened === true);
    ok('and it is shown, not left hidden', r.hidden === false);
    ok('it is a labelled dialog', r.role === 'dialog' && r.label === 'Progress panel',
      r.role + ' / ' + r.label);
    ok('the panel has a body to fill', r.hasBody === true);
    ok('the boot reported no page errors', errors.length === 0, errors.join(' | '));

    ok('there is a CONTENT PACKS section', r.hasSection === true);
    ok('three packs are listed and three are on the game',
      r.mods.length === 3, 'mods: ' + r.mods.map((m) => m.id).join(', '));

    const good = r.mods.find((m) => m.id === 'panel-good');
    ok('the good pack is in the panel by name', /Panel Good Pack/.test(r.secText),
      good && r.secText);
    ok('with its weapon and enemy counts', good && new RegExp(good.weapons + 'w ' + good.enemies + 'e').test(r.secText),
      good && r.secText);

    /* The half docs/MODS.md promised and the panel did not do: the problem
       SENTENCES, not a count and a pointer at a console. */
    ok('the game recorded at least three problems', r.problems.length >= 3,
      JSON.stringify(r.problems));
    const missing = r.problems.filter((p) => r.text.indexOf(p) < 0);
    ok('every problem sentence is printed in the panel, verbatim',
      missing.length === 0, 'missing: ' + JSON.stringify(missing));
    ok('one row per problem, and no more', r.rows.length === r.problems.length,
      r.rows.length + ' rows for ' + r.problems.length + ' problems');
    ok('the count line still states the number', new RegExp(r.problems.length + ' pack issue').test(r.secText),
      r.secText.slice(0, 200));
    ok('the panel no longer sends the player to the console',
      !/see console/.test(r.text), 'found "see console"');
    ok('a problem names its own pack',
      r.problems.some((p) => /panel-broken/.test(p)) &&
      r.text.indexOf(r.problems.find((p) => /panel-broken/.test(p))) >= 0,
      JSON.stringify(r.problems.slice(0, 4)));

    /* Untrusted strings stay text. */
    ok('the hostile pack name made no element', r.images === 0, r.images + ' <img> in the panel');
    ok('the hostile enemy id made no element', r.bold === 0, r.bold + ' <b onmouseover> in the panel');
    ok('no handler from a pack ran', r.pwned === undefined, String(r.pwned));
    ok('the hostile name is shown as the text it is',
      r.secText.indexOf('<img src=x onerror=') >= 0, r.secText.slice(0, 300));

    /* And the documented way in: the P binding. */
    const keyed = await page.evaluate(async () => {
      const g = window.__game;
      g.closeMeta();
      const closed = document.getElementById('metamodal').classList.contains('hidden');
      // the panel is read from the run's update loop, so a run has to be going:
      // a game sitting on the start screen never reaches the `progress` arm.
      g.start();
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const running = g.running === true;
      // the game's own binding, not a synthetic menu call
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true }));
      const armed = g.input._once.has('progress');
      // the loop consumes it on the next frame
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const opened = !document.getElementById('metamodal').classList.contains('hidden');
      return { closed, running, armed, opened };
    });
    ok('the panel closes', keyed.closed === true);
    ok('a run is going before the key is pressed', keyed.running === true);
    ok('KeyP arms the progress action', keyed.armed === true);
    ok('and the running loop opens the panel from it', keyed.opened === true);

    server.close();
    if (failures.length) {
      console.log('FAIL — panel test: ' + failures.length + ' of ' + (pass + failures.length) + ' assertions');
      failures.forEach((f) => console.log('  ✗ ' + f));
      process.exit(1);
    }
    console.log('panel test passed — ' + pass + ' assertions');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
