// example/mods/hello-pack.js — the smallest pack that puts something new in the
// game. It is listed in example/mods/index.json, so `example/game.js` finds it at
// boot without anyone editing an HTML file. See docs/MODS.md.
//
// An enemy is declared but NOT added to the spawn pool: a pack only spawns what
// it lists in `pool`, so this one is in the registry and visible to the engine
// without changing what the example game throws at you. Add `pool:
// ['hello-shambler']` to see it in the world.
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
