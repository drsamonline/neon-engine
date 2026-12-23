// example/mods/hello-pack.js — the smallest pack that puts something new in the
// game. It is listed in example/mods/index.json, so `example/game.js` finds it at
// boot without anyone editing an HTML file. See docs/MODS.md.
//
// An enemy is declared but NOT added to the spawn pool: a pack only spawns what
// it lists in `pool`. The pack listed after this one in index.json
// (`hello-arms.js`) does list it, so the shambler is in the example world —
// which only works because this file runs first. That dependency is the reason
// the index is an ordered list: see docs/MODS.md.
window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({
  id: 'hello-pack',
  name: 'Hello Pack',
  author: 'Neon Engine',
  version: '1.0.0',
  enemies: [{
    id: 'hello-shambler',
    name: 'Hello Shambler',
    hp: 60, speed: 2.6, dmg: 8, radius: 0.45,
    color: '#6a5a8a', skin: '#8a7aa0',
  }],
});
