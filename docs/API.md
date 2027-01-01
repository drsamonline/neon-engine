# API reference

Everything below is the public surface. If you only read one section, read the
config table — most games are a config object and a `GameBase`.

## `new GameBase(canvas, config)`

### Config

**World**

| Key | Default | Meaning |
| --- | --- | --- |
| `seed` | `20261017` | World seed. Same seed = same world. |
| `worldWeights` | mixed | `[['city', 5], ['park', 2], …]` biome weights. |
| `clearZones` | spawn + station | `[{x, z, r}]` kept free of buildings. |
| `startTime` | `0.30` | Time of day (0 = midnight, 0.5 = noon). |
| `dayLength` | `300` | Seconds per full day/night cycle. |
| `fog` | `true` | Distance fog matched to the horizon colour. |
| `renderScale` | `1` | Resolution multiplier. `0.5` is the biggest lever on a weak GPU. |
| `traffic` | `5` | Ambient cars wandering the streets. |

**Enemies**

| Key | Default | Meaning |
| --- | --- | --- |
| `pool` | `['walker','runner']` | Types the director spawns. |
| `maxAlive` | `14` | Soft cap on live enemies. |
| `spawnInterval` | `2.2` | Seconds between director spawns. |
| `autoSpawn` | `true` | Director spawns on its own. |
| `difficulty` | `(g) => 1 + g.stats.time / 110` | Returns the difficulty scalar. |

**Player and progression**

| Key | Default | Meaning |
| --- | --- | --- |
| `startingWeapons` | `['knife','pistol']` | Kit you spawn with. |
| `persist` | `false` | Save/load progression to `localStorage`. |
| `progressionKey` | `ow-progress` | Progression storage key. |
| `metaKey` | `ow-meta` | Achievements / dailies storage key. |

**Structures**

| Key | Default | Meaning |
| --- | --- | --- |
| `safeHouseX` / `safeHouseZ` | `0` | Where the safe house sits. |
| `safeHouseRadius` | `9` | Safe zone radius. |
| `safeHouseTitle` | `SAFE HOUSE` | Name shown on the map. |
| `armory` | `false` | Safe house also sells weapons (police station). |

**Optional systems** — each is off unless you ask for it.

| Key | Default | Meaning |
| --- | --- | --- |
| `mode` | `undefined` | `'arena'`, `'bossrush'`, `'defence'` or `'extraction'`. |
| `campaign` | `false` | Run the 18-mission scripted chain. |
| `campaignKey` | `'ow-campaign'` | Save slot for the chain's place, used only when `persist` is on. |
| `ally` | `false` | Spawn a companion who follows and fights. |
| `allyName` | `'Rook'` | The companion's name. |
| `vehicles` | `undefined` | Set `false` to disable drivable cars. |

**Text**

| Key | Default | Meaning |
| --- | --- | --- |
| `objectiveMain` / `objectiveSub` | — | Initial objective banner. |
| `subtitle` | — | Small line under the title. |

### Hooks

| Hook | Signature | Called |
| --- | --- | --- |
| `onGameplay` | `(dt, game)` | Every frame, while running. |
| `onGameplayKeys` | `(game)` | Every frame, before mode logic — for your own keys. |
| `onKill` | `(enemy, game)` | After a kill is scored. |
| `onLevelUp` | `(level, count, game)` | On level up. |
| `onPickup` | `(type, amount, pos, game)` | On loot pickup. |
| `extraPois` | `(out, game)` | Each frame — push `{x, z, type, label}` markers. |

### Methods

`init()` · `loop()` · `start()` · `pause()` · `respawn()` · `die()` ·
`togglePhoto()` · `toggleReplay()` · `openSettings()` · `closeSettings()` ·
`openMeta()` · `closeMeta()`

### Properties

`world` · `player` · `camera` · `scene` · `renderer` · `arsenal` · `director` ·
`loot` · `progression` · `store` · `safeHouse` · `hud` · `particles` · `audio` ·
`music` · `input` · `settings` · `meta` · `mods` · `stats` · `tables` ·
`safeZones` · `weather` · `sky` · `skyline` · `traffic` · `puddles`

Optional, present only when enabled: `vehicles` · `base` · `ally` · `campaign` ·
`throwables` · `ripples` · `snow` · `replay` · `bloom` · `postfx`

---

## Modules

### `core.js`
`clamp` · `lerp` · `damp` · `mulberry32(seed)` · `hashSeed(x, y, seed)` · `pick(rng, arr)`

### `worldkit.js`
Constants and geometry shared by the world builders: `CHUNK` · `LOAD_R` · `TILE` ·
`WIND` · `G` (shared geometries) · `bake()` · `addColor()`.

### `world.js` — `new World(scene, { seed, weights, clearZones })`
`update(playerPos, budgetMs)` · `warmup(playerPos)` · `collidersNear(x, z, r, out)` ·
`solidsNear(x, z, r, out)` · `spawnAround(pos, minR, maxR)` · `biomeFor(cx, cz)` ·
`isIndoor(pos)` · `lampsNear(pos, n, d)` · `setWet(v)` · `setEmissive(v)` ·
`flicker()` · `buildBudgetMs`

`collidersNear` and `solidsNear` take an optional `out` array — pass a persistent
one in hot paths and they will not allocate.

### `biomes.js` / `props.js`
The generators, installed onto `World.prototype` at import time. `biomes.js` has one
method per biome (`_city`, `_park`, `_desert`, …) plus `_building` and `_enterable`;
`props.js` has the street furniture and foliage (`_tree`, `_lamp`, `_crate`, …).
Add a new biome by adding a method and a weight.

### `player.js` — `new Player(camera, world)`
`update(dt, input, { jump, crouch, prone, leanL, leanR })` · `addLook(dx, dy)` ·
`damage(n)` · `heal(n)` · `breakFree()` · `addShake(a)` · `registerHit(pos)` ·
`applyToCamera(dt)` · `kick(a, b)`

State: `pos` · `vel` · `yaw` · `pitch` · `health` · `stamina` · `crouch` · `prone` ·
`lean` · `slideT` · `zoom` · `flying` · `grabLock` · `regenMul`

### `weapons.js`
`WEAPONS` · `WEAPON_ORDER` · `WEAPON_TRACKS` · `RARITY` · `THEMES` ·
`ATTACH_SLOTS` · `ATTACHMENTS` · `weaponStats(def, up, reloadBonus, att, mastery)` ·
`statDelta(a, b)` · `new Arsenal(scene, camera, player, audio)`

Arsenal: `add(id)` · `switchTo(i)` · `slotOf(id)` · `next()` · `fire(ctx)` ·
`startReload()` · `update(dt, input)` · `heat` · `overheated` · `stats`

Weapons support `pierce`, `ricochet`, `heat`, `altFire` (burst or slug), `silent`,
`explosive` and status effects (`burn`, `bleed`, `shock`).

### `ai.js`
`ENEMY_TYPES` · `new Enemy(typeId, pos, world, difficulty)` ·
`new Director(scene, world, opts)`

Enemy: `update(dt, player, ctx)` · `damage(n, point, dir)` · `applyEffect(kind, t)` ·
`hitWeak(dmg)` · `surrender()` · `reset(typeId, pos, difficulty)` · `dispose()`

Director: `spawnAt(typeId, pos, difficulty)` · `spawnHorde(centre, n, difficulty)` ·
`update(dt, player, ctx)` · `refreshLists()` · `clear()` · `alive` · `getHittables()`

Director hooks: `onDeath` · `onGib` · `onSpawn` · `onSummon` · `onWeakBreak`

`alive` and `getHittables()` return cached arrays rebuilt by `refreshLists()` — call
that once per frame, which `GameBase` already does.

### `enemybody.js`
The modular enemy bodies: heads, torsos, accessories, size and colour jitter,
wounds, limb loss, crawl, death poses and the boss weak-point core.

### `throwables.js` — `new Throwables(scene, world, player, audio, particles)`
`throwFromCamera()` · `cycle()` · `add(kind, n)` · `count()` ·
`spawnPool(pos, kind, opts)` · `update(dt, enemies, ctx)`

`spawnPool` is the general ground-hazard entry point — `'fire'` or `'acid'`.

### `vehicle.js`
`new Vehicles(scene, world, player, audio)` — the fleet and the driving state.

`spawnNear(pos, n)` · `nearest(pos, maxDist)` · `enter(v)` · `exit()` ·
`update(dt, input)` · `setLights(on)` · `driving` · `promptFor(pos)`

`new Vehicle(scene, world, x, z, ry, colour)` — one car. `update(dt, input)` ·
`setLights(on)` · `seat` · `blocked(x, z)` · `dispose()`. Reach for this directly if
you want to place cars yourself rather than letting the fleet spawn them.

### `ally.js` — `new Ally(scene, world, player, audio, name)`
`update(dt, enemies, ctx)` · `damage(n)` · `revive()` · `dispose()`

### `compound.js`
`buildCompound(world, cx, cz, half, opts)` — a walled compound with a single gate.
Returns `{ group, colliders, door }` and registers itself as a **permanent world
structure**, so it does not stream out when you walk away.

`opts`: `doorSide` (`'north' | 'south' | 'east' | 'west'`) · `gateWidth` ·
`colour`. `COMPOUND` exports the wall height and thickness.

The safe house sits inside one of these. A safe zone used to be an invisible
circular barrier, so enemies walked up to an arbitrary line and stood there; now
they are stopped by a wall you can see and circle it instead.

### `base.js`
`INSTALLS` · `new Base(scene, world, audio)`

`setOrigin(v)` · `install(id, progression)` · `has(id)` · `update(dt, enemies, ctx)`

Installs: `bed` (double regen) · `stash` · `turret` · `forge` (scrap over time).

### `campaign.js`
`MISSIONS` (18) · `BEATS` · `phasesOf(mission)` · `spawnBeatEnemy(event, director, pos)` · `new Campaign(hooks)`

`start(index, phase)` · `bump(metric, n)` · `update(dt)` · `revisePhase(patch)` ·
`load()` · `restore()` · `current` · `currentPhase` · `index` · `phase` · `done`

The chain's **place** — `{ index, phase, done }` — is saved to `hooks.key` in
`hooks.storage` (default `localStorage`) when a key is given; `GameBase` passes
`cfg.campaignKey` only when `cfg.persist` is on. A phase's count is not saved: kills
and seconds are events of a run, so a resumed phase starts at zero with its authored
brief. `load()` answers the saved place or `null` (a corrupt or out-of-range save is
`null`, not an error); `restore()` puts it back, and a saved complete chain restores
as `done` so the boot does not start it again.

A mission is one metric and one goal, **or** a `phases` array — an ordered list of
`{ brief, metric, goal }` — for an authored set-piece (missions 17 and 18). A phase
must be cleared before the next one counts; surplus carries into the next phase only
when it is measured by the same metric. `hooks.missions` overrides the chain, which is
how a test exercises a shape the shipped content does not contain.

`revisePhase({ brief, metric, goal })` lets a live beat rewrite the objective the
player is **already** being measured against — "hold the line" becomes "reach the
van" without waiting for the next phase. Only the fields you pass change; the
revision is filed as an overlay, so the authored mission table is never mutated and
a restart starts from the authored text. A change of **metric** restarts progress
from zero (events already counted belong to the objective that asked for them); a
change of **goal** alone keeps it. It returns `false` and changes nothing when there
is no live phase (not started, finished, or inside the hand-off gap) or when a field
is invalid. Completion still happens in `update()`, so a revision that is already met
pays out through the one path that pays out.

`BEATS` is the authored beat table, keyed by mission id: `{ phase, at, text, revise?, spawn? }`.
`spawn` names an enemy type from `ENEMY_TYPES` (`ai.js`), and `spawnBeatEnemy(event, director, pos)`
is the listener `GameBase` hands the Campaign: a beat with a `spawn` calls
`director.spawnAt(spawn, pos)` — the director is still the only thing that spawns — and a beat
without one is a line and nothing more.
A beat fires the first time the live phase's progress reaches `at` — once per run, so a
restart replays it — checked in `update()` **before** the completion loop, so a beat that
raises the goal stops the phase closing on the old one. It calls
`hooks.onBeat({ mission, missionIndex, phase, index, text, revise, spawn })` (`spawn` is `null`
when the beat names none), says its `text`
through `hud.notify` when there is one, and files `revise` through `revisePhase`.
`hooks.beats` overrides the table the way `hooks.missions` overrides the chain. Shipped:
m17 raises its first phase to 20 kills at 10 and spawns a brute; m18 swaps its last phase from
seconds to 12 kills at 30 s (`revise.metric` — progress starts from zero); and nine plain
missions carry a beat — m3 (12 kills → 26, a runner), m4 (6 headshots → 14), m7 (150 s → 360 s),
m13 (first of 2 waves → 3), m16 (60 kills → 120, a brute), m2 (1 of 2 caches → 12 kills),
m5 (1 of 3 upgrades → 12 kills), m10 (2 of 3 crafts → 14 kills).
BREAKER (m9) is a plain
mission whose beat fires ON the goal it replaces: at its one core the phase becomes 20 kills
(`revise.metric`, progress from zero) and a brute is put in. Three beats have their `at` in a
FED metric — one the campaign never counts, only the engine's `campaign.bump()` feeds:
SUPPLY RUN (m2, `stashes` — a cracked cache), SPEND IT WELL (m5, `upgrades` — a safe-house
purchase) and FIELD WORK (m10, `crafts` — a bench craft). Each swaps to `kills`, which is fed
too. A beat's `revise.goal` must be
greater than its `at` when the revision keeps the metric, or the phase closes as it fires; a
revision that changes the metric is kept open by the reset to zero instead, and may fire at
`at <= goal` — `at === goal` is the one shape where the beat is what stops the close.

Metrics: `kills` · `stashes` · `headshots` · `upgrades` · `bosses` · `seconds` ·
`hordeKills` · `cores` · `crafts` · `extractions` · `defences` · `arrests`

### `modes.js`
Installed onto `GameBase.prototype`. `_updateMode(dt, dtW)` dispatches on
`cfg.mode`; `_modeBossRush` · `_modeDefence` · `_modeExtraction` · `_updateArena`.

### `leveling.js`
`RECIPES` · `SETS` · `ARMOUR` · `ARMOUR_TRACK` · `PERKS` ·
`new Progression(key, audio)`

`addXp` · `addCoins` · `spend` · `addScrap` · `craft(id)` · `applyUpgrade(stat)` ·
`buyPerk(id)` · `perk(id)` · `prestige()` · `ascend()` · `canAscend()` ·
`buySet(id)` · `setMods()` · `buyAttach(w, slot, id)` · `equipAttach(w, slot, id)` ·
`addMastery(id)` · `masteryTier(id)` · `saveSlot(n)` · `loadSlot(n)` · `slotInfo(n)` ·
`save()` · `load()` · `reset()`

Getters: `maxHealth` · `runSpeed` · `maxStamina` · `maxArmor` · `xpMul` · `coinMul` ·
`ngMul` · `ngReward` · `statsFor(id)`

### `loot.js` — `new LootSystem(scene, audio)`
`spawn(type, pos)` · `update(dt, player)` · `clear()`

### `store.js` / `safehouse.js`
`new Store(scene, player, audio, { arsenal, hud, onBuy })` ·
`new SafeHouse(scene, player, audio, { arsenal, hud, onBuy })`

Both: `show(progression)` · `close()` · `update(dt, player, input)`.
`Store` also has `priceMod` and `_dailyDeals(items)`.

### `hud.js` — `new HUD(audio)`
`setHealth` · `setAmmo` · `setObjective` · `banner` · `notify` · `killFeed` ·
`damageAt` · `updateBoss` · `setCompass` · `setWanted` · `setEvidence` ·
`setWaypoint` · `setWaypointHud` · `setPrompt` · `setAlly` · `setThrowable` ·
`eliteBars(list)` · `drawMinimap` · `drawFullMap` · `fullMapToWorld(cx, cy, player)` ·
`toggleCategory(cat)` · `applyVisibility(opts)` · `setImmersive(on)` ·
`pushFrame(ms)` · `drawFrameGraph(show)` · `bloodHit` · `flashDamage` ·
`callout(text)`

`callout(text)` is the one-line caption under the crosshair: it takes TEXT, not
markup (the enemy's name is content, and a content pack supplies it), it replaces
whatever is already there rather than queueing — a firefight produces several barks
in a second — and it is `aria-live="polite"`, so a screen reader announces it. The
settings panel's "Enemy callouts" switch is what decides whether `_enemySound()`
calls it.

Callbacks: `onWaypoint(wp)`

### `postfx.js` — `new Bloom(renderer)`
`setSize(w, h)` · `render(scene, camera)`

Tunables: `threshold` · `strength` · `motion` · `dof` · `grain` · `raysStrength` ·
`sunUv`

### `settings.js` — `new Settings(key)`
`get(k)` · `set(k, v)` · `all()` · `reset()` · `applyQuality(name)` ·
`buildPanel(onChange, input, onPreset)` · `DEFAULTS` · `QUALITY_PRESETS` ·
`PANEL_ROWS`

Every key is in `DEFAULTS`, and `PANEL_ROWS` is the list of rows the panel draws —
`[key, label, kind, …]`, where `kind` is `bool`, `range` or `cycle`. The two must
agree in both directions, and `tests/settings.cjs` fails if they do not: a row
without a default draws a value nothing ever set, and a default nothing reads is a
toggle that does nothing. `hooks`-style options for the panel are `onChange`
(repaint after a change), `input` (draws the key-binding section) and `onPreset`
(the quality preset rewrote the individual toggles).

### `input.js`
`new Input(canvas)` · `ACTIONS` · `keyLabel(code)`

`once(name)` · `clearOnce()` · `pollGamepad()` · `rumble(strength, ms)` ·
`whoHas(code, except)` · `unbound()` · `startRebind(action)` · `cancelRebind()` ·
`binds` · `axis` · `onBind(action, code, clash)`

`ACTIONS` is the single source of truth for what can be rebound — the settings
panel is generated from it, so an action cannot exist without appearing there.

### `audio.js` — `new AudioManager()`
`shot(kind)` · `impact(kind)` · `hurt()` · `buy()` · `error()` · `warn()` ·
`bark(kind, typeName)` · `at(fn, dx, dz, maxDist, pitch)` · `setListener(x, z)` ·
`setAmbience(kind)` · `setWind(v)` · `setRain(v)` · `setReverb(v)` ·
`setMusicMood(mood)`

### `music.js` — `new Music(audio)`
`start(mood)` · `setMood(mood)` · `sting(kind)` · `stop()`. Procedural — 0 KB.

### `sky.js` / `ambience.js` / `particles.js`
`Sky`: `update(cameraPos, sunDir, colours)` · `setMoonPhase(phase, sunDir, pos, night)`
`Ambience`: `Skyline` · `Traffic` · `Puddles` · `Ripples` · `SnowCover`
`Particles`: `impact(pos, n, colour)` · `update(dt)` · `bloodBurst(pos, n)`

### `meta.js` — `new Meta(key)`
`add(stat, n)` · `seen(name)` · `claimDaily(id)` · `recordRun(run)` · `bests` ·
`ACHIEVEMENTS`. All local — achievements, date-seeded dailies, bests.

### `mods.js`
`NEON_MODS` content packs, discovered offline. See [MODS.md](MODS.md).

### `menus.js`
Installed onto `GameBase.prototype`: the pause menu, settings modal, progress panel
and run summary.
