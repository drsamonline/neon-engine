// example/mods/hello-arms.js — the SECOND pack, and the reason the index is a
// list with an order rather than a set.
//
// It depends on the pack listed above it: `hello-shambler` is an enemy that
// `hello-pack.js` declares, and this pack puts it in the spawn pool. The engine
// checks a pool entry against the enemies that exist WHEN THE PACK IS APPLIED
// (`registerMod()` in mods.js), so this file only works if it ran second —
// loaded first, its pool entry is refused with
//
//   hello-arms: pool entry "hello-shambler" is not an enemy the engine has
//
// and the shambler never spawns. That is the contract `discoverMods()` keeps by
// loading packs with `async = false`: entries are loaded in index order, one at
// a time, so a pack may build on the one above it.
//
// Reversing the two entries in example/mods/index.json is how you see it fail:
// `node tests/mods.cjs` goes red on "a later pack may put an earlier pack's
// enemy in the pool". See docs/MODS.md.
window.NEON_MODS = window.NEON_MODS || [];
window.NEON_MODS.push({
  id: 'hello-arms',
  name: 'Hello Arms',
  author: 'Neon Engine',
  version: '1.0.0',
  weapons: [{
    id: 'hello-splitter',
    name: 'Hello Splitter',
    kind: 'rifle',
    damage: 34,
    rpm: 520,
    range: 120,
  }],
  pool: ['hello-shambler'],
});
