# Changelog

All notable changes to the Neon Engine and its games.
Format: [Keep a Changelog](https://keepachangelog.com/). Versioning: [SemVer](https://semver.org/).

## [1.26.10] — 2027-01-02

> **Numbered 1.26.10.** A patch on 1.26.9: CLEAN SWEEP (m14) carries a beat — at 15
> of its 30 headshots the goal becomes 36. `campaign.js`, `tests/campaign.cjs`.

### Added — a beat on CLEAN SWEEP

1.26.4 gave five plain missions a beat, 1.26.5–1.26.9 gave the rest a swap. m14
CLEAN SWEEP asks for 30 `headshots` — the metric HEADHUNTER's beat already fires on,
and one the campaign feeds itself — but it had no beat of its own:

- **m14 CLEAN SWEEP** (`headshots`, goal 30): at 15 headshots the phase becomes
  `{ brief: 'They are not stopping — land 36 headshots.', goal: 36 }`. The metric is
  unchanged and the 15 already landed are kept; the goal simply moves out to 36.

### Tested

`tests/campaign.cjs` 227 → **237** assertions: the plain-mission beat table is pinned
to the ten beats this release ships (m14's `at` 15, goal 36, no spawn, no metric
swap), and m14 is walked on the shipped chain — 14 headshots leave the authored goal
30 and no beat, the 15th fires the beat once and the HUD says its line, the goal is
36 with the 15 kept and the phase open, 30 headshots no longer close it (progress 35,
still on m14), and the 36th closes it. Mutation: deleting the `m14` entry turns six
assertions red by name; restored, green. Suite 384 → **394** passed, 0 failed;
`check-docs` 90/90, `check-meta` and `check-links` clean.

## [1.26.9] — 2027-01-02

> **Numbered 1.26.9.** A patch on 1.26.8: the other two FED metrics — SPEND IT WELL
> (`upgrades`) and FIELD WORK (`crafts`) — carry the same beat SUPPLY RUN has.
> `campaign.js`, `tests/campaign.cjs`.

### Added — the other two fed metrics carry a beat

1.26.7 put a beat on a metric the campaign never counts (`stashes`). Two more
missions are measured that way and had no beat:

- **m5 SPEND IT WELL** (`upgrades`, goal 3): at the first safe-house purchase the
  phase becomes `{ brief: 'They found the safe house — clear 12 on the way out.',
  metric: 'kills', goal: 12 }`, progress from zero.
- **m10 FIELD WORK** (`crafts`, goal 3): at the second craft the phase becomes
  `{ brief: 'The workbench is loud — clear 14 at the door.', metric: 'kills', goal: 14 }`,
  progress from zero.

Both `upgrades` and `crafts` are only ever `campaign.bump()` from the engine
(`gamebase.js`), and both swap to `kills`, which the same engine feeds. No engine
code changed.

### Tested

`tests/campaign.cjs` 206 → **227** assertions: the fed-beat table is pinned to the
three swaps and their goals; each is walked on the shipped chain — 30 s of time and
50 kills do not fire it, a bump of another metric does not fire it, the fed bump
does and starts the swap from zero, the replaced metric no longer advances the
phase, and the swapped metric closes it. Five mutations each red on their own case
(m5 beat removed 6, m10 `at` 2 → 3 5, m10 goal 14 → 6 4, m5 swap metric dropped 5,
the reset on a metric change removed 19). Suite 363 → **384** passed, 0 failed;
`check-docs` 90/90, `check-links` and `check-meta` clean.

## [1.26.8] — 2026-12-31

> **Numbered 1.26.8.** A patch on 1.26.7: the eighteen-mission chain had no save at
> all — a reload started the campaign again at mission 1, however far the player had
> got. `campaign.js`, `gamebase.js`, `tests/campaign.cjs`.

### Added — the chain's place is in the save

`campaign.js` has always said "progress lives in the save" and the campaign never
wrote one. `Campaign` now takes a `key` (the storage slot; no key, no save) and an
optional `storage` (defaults to `localStorage` where there is one), and:

- **`_save()`** writes the chain's **place** — `{ index, phase, done }` — on `start()`,
  on a phase advance, on a mission complete and in `_finish()`. A phase's **count** is
  not saved: kills and seconds are events of a run, and resuming with half of them
  counted would credit them to an objective the player was not on. A resumed phase
  starts at zero with its authored brief; the revision overlay and the fired beats
  are per-run and stay that way.
- **`load()`** answers the saved place or `null`. A missing slot, a slot that is not
  JSON, an index outside the chain and a phase outside its mission all answer `null`,
  so a save that cannot be read starts the chain at mission 1 instead of throwing in
  the boot.
- **`restore()`** puts `index`/`phase` back; a saved complete chain restores as
  complete (`done`), so the boot does not start it again. `start(index, phase)` takes
  the phase now — `_enter(phase)` clamps it — so one path still enters a mission.
- **`gamebase.js`** passes the slot only when `cfg.persist` is on (`cfg.campaignKey`,
  default `'ow-campaign'`), restores it at construction, and hands `start()` the
  restored index and phase. No `persist`, no slot: nothing is written.

### Tested

`tests/campaign.cjs` 190 → **206** assertions: a campaign with no key writes nothing;
`start()` saves; a mission in progress does not save its count; clearing mission 1
saves mission 2; a new Campaign on the same storage restores mission 2 and resumes it
with its count at zero; a set-piece phase advance is saved and resumes at that phase;
a finished chain saves as complete and restores as complete without restarting; a
corrupt save, an index past the chain and a phase past the mission are all ignored.
Seven mutations each red on their own case: the mission-complete save removed (3),
the phase-advance save removed (3), `restore()` forced false (TypeError), `start()`
ignoring the phase (1), `start()` not saving (TypeError), the boot's `restore()`
disabled (1), `done` written false (2). Suite 347 → **363** passed, 0 failed;
`check-docs` 90/90, `check-links` and `check-meta` clean.

## [1.26.7] — 2026-12-31

> **Numbered 1.26.7.** A patch on 1.26.6: the first beat whose `at` is in a metric the
> campaign does not accrue itself — SUPPLY RUN's cracked cache. `campaign.js` and
> `tests/campaign.cjs`.

### Changed — a beat that fires on a fed metric

Every beat so far fired on progress the campaign counts or accrues itself (kills
through `bump`, seconds through `update`). SUPPLY RUN (m2) is measured by `stashes`,
which the campaign never counts: only the engine's `campaign.bump('stashes')` on a
cracked cache feeds it.

- **m2 SUPPLY RUN** — at 1 of 2 caches: "The cache was bait — they are on the van."
  The phase is revised to `{ brief: 'The cache was bait — clear 12 on the way out.',
  metric: 'kills', goal: 12 }`, progress resets to zero, and `kills` is fed by the same
  engine. Time alone never fires it; a bump of any other metric never fires it.

### Tested

`tests/campaign.cjs` 178 → **190** assertions: the shipped swaps are pinned to three
(LAST LIGHT 30 s → 12 kills, BREAKER a core → 20 kills, SUPPLY RUN one cache → 12
kills), the plain-mission beat table is pinned to seven, and SUPPLY RUN is walked on
the shipped chain — 30 s of time and 50 kills do not fire it, one fed `stashes` bump
does and starts the swap from zero, the replaced metric no longer advances the phase,
and 12 kills close it. Five mutations each red on their own case: the m2 beat removed
(6), its `at` 1 → 2 (5), the metric-change reset removed (13), the swap goal 12 → 6
(5), the swap metric unwired (8). Suite 335 → 347 passed, 0 failed; `check-docs`
90/90, `check-links` and `check-meta` clean.

## [1.26.6] — 2026-12-29

> **Numbered 1.26.6.** A patch on 1.26.5: every metric swap so far was on a set-piece
> phase. BREAKER (m9) is a plain one-metric mission and its beat fires ON the goal it
> replaces. `campaign.js` and `tests/campaign.cjs`.

### Changed — a beat that swaps the metric on a plain mission

1.26.5 put `revise.metric` on LAST LIGHT's last phase — a set-piece phase, with
progress to spare before its goal. A plain mission has one metric and one goal, and
BREAKER's goal is a single core, so its beat has no "before the goal" to fire at:

- **m9 BREAKER** — at 1 of 1 core: "The core is down — and they are coming for the
  yard." The phase is revised to `{ brief: 'The core is down — hold the yard, 20
  down.', metric: 'kills', goal: 20 }`, progress resets to zero, and a `brute` is put
  in at the player — the beat names the enemy that makes the new objective reachable.

This is the one shape where the beat itself is what keeps the phase open: beats are
checked before the completion loop, so the beat fires on the core and the reset to
zero leaves the phase at 0 of 20 rather than closed at 1 of 1. The `at` invariant now
reads `at <= goal` for a beat that swaps the metric (`at < goal` otherwise — a beat
past the goal is still unreachable, since the phase closes before it can speak).

### Tested

`tests/campaign.cjs` 168 → **178** assertions: the shipped swaps are pinned to two
(LAST LIGHT 30 s → 12 kills, BREAKER a core → 20 kills), BREAKER is pinned as the one
beat that fires on the goal it replaces, and a synthetic one-core twin is walked with
and without the beat — the swap leaves the phase open, the replaced metric no longer
advances it, the swapped metric completes it, and without the beat the same mission
closes on its core. Six mutations each red on their own case: m9's `at` 1 → 2 (9),
`revise.metric` dropped (3), goal 20 → 12 (2), the spawn removed (1), the metric-change
reset removed (10), the beat check moved after the completion loop (8). Suite 325 →
335 passed, 0 failed; `check-docs`, `check-links` and `check-meta` clean.

## [1.26.5] — 2026-12-28

> **Numbered 1.26.5.** A patch on 1.26.4: `revisePhase` has accepted `metric` since
> 1.26.0 and no shipped beat ever passed it — the only exercise was a synthetic
> `hooks.beats` test. LAST LIGHT's last phase now swaps the metric at 30 s.
> `campaign.js` and `tests/campaign.cjs`.

### Changed — a beat that swaps the metric the phase is measured by

`revise.metric` was the one revision field the shipped content never used: every
beat revised a goal or a brief. LAST LIGHT (m18) phase 3 asked for 60 s and then
shortened that wait to 45 s. It now stops asking for seconds:

- **m18 LAST LIGHT, phase 3** — at 30 s the line is "The dust is settling — and
  they are coming for the last of it." and the phase is revised to
  `{ brief: 'The dust has not settled — put down 12.', metric: 'kills', goal: 12 }`.
  Progress resets to zero, because the seconds already counted belong to the
  objective that asked for them (`revisePhase` has done that since 1.26.0).

A revision that changes the metric is measured in different units from `at`, so the
`revise.goal > at` guard now applies only to a revision that keeps the metric; a
metric swap is kept open by the reset. Two more guards: a beat that revises to the
phase's own metric does nothing, and a revision's metric must be one the engine
feeds (`MISSION_METRICS`).

### Tested

`tests/campaign.cjs` 163 → **168** assertions: a shipped beat swaps the metric, the
swap is to a different wired metric, the swap is LAST LIGHT's last phase pinned at
30 s → 12 kills, the walkthrough walks the swapped phase, and the per-beat walk
asserts the swapped metric starts from zero. The per-beat walk now guards a beat
that closes its own phase instead of throwing a `TypeError`. Five mutations each red
on their own case: `revise.metric` dropped from m18 (7), goal 12 → 20 (3), `at` 30 →
20 (1), the metric renamed to an unwired `nonsense` (5), the metric-change reset
removed (7). Suite green; `check-docs` 90/90, `check-links` and `check-meta` clean.

## [1.26.4] — 2026-12-27

> **Numbered 1.26.4.** A patch on 1.26.3: the roadmap's Planned line — more beats on
> the shipped missions. `campaign.js` and `tests/campaign.cjs`.

### Added — beats on the plain missions, not only the set-pieces

`BEATS` held the two set-pieces only, so a plain one-metric mission never had a beat
fire on it. Five plain missions now carry one, in the same `{ phase, at, text,
revise?, spawn? }` shape:

- **m3 CLEAR THE BLOCK** — at 12 of 20 kills: the block is dug in, the goal rises to
  26, and a `runner` is put in at the player.
- **m4 HEADHUNTER** — at 6 of 10 headshots: they start keeping their heads down,
  the goal rises to 14.
- **m7 LAST STAND** — at 150 s of 300: halfway, the wait rises to 360 s.
- **m13 HOLD THE LINE** — at the first of 2 defence waves: a second is forming, the
  goal rises to 3.
- **m16 LEGEND** — at 60 of 100 kills: they send everything, the goal rises to 120,
  and a `brute` is put in at the player.

A beat's revision must leave its goal ahead of the point that fires it
(`revise.goal > at`) or the phase would close the moment the beat spoke; and a
revision that only restates the authored goal is not a revision. Both are guarded in
`tests/campaign.cjs` now.

### Tested

`tests/campaign.cjs` 130 → **163** assertions: a plain mission carries a beat, at
least five do, the five are the ones this release ships with the goals they revise to
(pinned), every beat's revised goal is ahead of its `at`, no beat files a no-op
revision, and every shipped beat — the five new ones and both set-pieces — is walked
on the REAL chain: quiet below `at`, fires once at `at` with its line through the HUD
and its `spawn` on the event, files its revision on the live phase, leaves the phase
open when it fires, and closes the phase on the revised goal. Seven mutations each red
on their own case: the m13 beat dropped (2) · m13's `at` at its goal (2) · m13's
revised goal behind its `at` (4) · m4's revision restating the authored goal (2) ·
m16's revision removed (1) · m7's line altered (1) · m16's spawn removed (1). Suite
287 → **319 passed, 0 failed**; `check-docs`, `check-links`, `check-meta` clean.

## [1.26.3] — 2026-12-26

> **Numbered 1.26.3.** A patch on 1.26.2: the beat hook was passed by nothing.
> `campaign.js` and `gamebase.js`.

### Added — a beat that changes the world, not only the objective

`Campaign` already called `hooks.onBeat`, and `GameBase` built the Campaign with no
`onBeat` at all — so every authored beat could only speak. The roadmap's last Planned
line was a beat that changes the world (a spawn table) rather than only the objective.

- A beat may name an enemy type: `{ phase, at, text, revise?, spawn? }`, `spawn` being
  a key of `ENEMY_TYPES` in `ai.js`. THE BREACH (m17) phase 1 now sends a **brute** in
  at 10 of 15 kills, alongside the goal it raises to 20.
- The `onBeat` event carries the name: `{ mission, missionIndex, phase, index, text,
  revise, spawn }`, `spawn` being `null` when the beat names none.
- `spawnBeatEnemy(e, director, pos)` (exported) is the listener `GameBase` hands the
  Campaign: a beat with a `spawn` calls `director.spawnAt(spawn, pos)` — the director
  is still the only thing that spawns enemies — and a beat with none is a line and
  nothing more. An absent event, a missing name or a director without `spawnAt`
  returns `null` rather than throwing.
- `gamebase.js` passes `onBeat: (e) => spawnBeatEnemy(e, this.director,
  this.player.pos.clone())` to the Campaign it builds, so the beat fires at the player.

### Tested

`tests/campaign.cjs` 120 → **130** assertions: every beat's `spawn` is an enemy type
`ai.js` defines, a shipped beat names one, a beat does not spawn before it fires, a
fired beat reaches the director with its named type at the player, it spawns once and
not on every later frame, a restart replays the beat and spawns exactly one more (not
two), a beat with no `spawn` sends `null` and spawns nothing, and `spawnBeatEnemy`
refuses a malformed event or director. `gamebase.js` is asserted by source, the same
way the metric guard reads it: the import and the `onBeat` listener. Six mutations
each red on their own case: the `spawn` field dropped from the event (1) · `spawn:
'brute'` removed from BEATS (1) · `spawnBeatEnemy` spawning on any beat (1) · the
`onBeat` line removed from `gamebase.js` (1) · the once-per-run guard removed (2) ·
`start()` no longer clearing the fired set (1). Suite 277 → **287 passed, 0 failed**.

## [1.26.2] — 2026-12-25

> **Numbered 1.26.2.** A patch on 1.26.1: the roadmap's last Planned line — the
> authored beat table and the set-piece that uses it. `campaign.js` only.

### Added — a beat table, and the first set-piece that uses it

The roadmap's Planned line was that the engine could rewrite a live objective
(`revisePhase`, 1.25.1) and nothing shipped ever asked it to: every mission's
phases were a number and nothing interrupted one. `BEATS` is that content.

- `BEATS` (exported) is keyed by mission id; each beat is `{ phase, at, text, revise? }`
  — the phase it belongs to, the progress that fires it, the line it says, and the
  revision it files through `revisePhase`.
- `Campaign` fires a beat the first time the live phase's progress reaches `at`,
  **once per run** (`start()` clears the fired set, so a restart replays it). It is
  checked in `update()` **before** the completion loop, so a beat that raises the
  goal stops the phase closing on the goal it just replaced, and nothing fires in
  the hand-off gap, when no phase has been handed out yet.
- A beat calls `hooks.onBeat({ mission, missionIndex, phase, index, text, revise })`
  and, when it has a line, `hud.notify(text)`. `hooks.beats` overrides the table the
  way `hooks.missions` overrides the chain.
- **Shipped content:** THE BREACH (m17) phase 1 — at 10 of 15 kills, "They are
  pulling back to the core." and the phase becomes *20 down*; LAST LIGHT (m18) last
  phase — at 30 s of the 60 s wait, "The dust is settling — hold on." and the wait
  is cut to 45 s.

### Tested

`tests/campaign.cjs` 98 → **120** assertions. The walkthrough and the set-piece
sections now drive the **live** phase (`currentPhase`) rather than the authored one,
because a beat can rewrite the goal mid-phase. Nine mutations each red on their own
case: no `_fireBeats()` call (11 red) · no once-per-run guard (2) · no `start()`
clear (1) · no gap guard (1) · no `revisePhase` call (6) · no phase filter (2) · no
`hud.notify` (1) · an empty table (1) · beats fired after the completion loop (1).
Suite 255 → **277 passed, 0 failed**.

## [1.26.1] — 2026-12-25

> **Numbered 1.26.1.** A patch on 1.26.0: the example boot now says what
> `discoverMods()` found. No engine module changed.

### Fixed — a broken pack was reported to a panel nobody had opened

`example/game.js` called `discoverMods()` and kept the answer in `window.__mods`
only. A player whose `mods/index.json` named a pack that 404s, throws or
registers nothing got the Progress panel row (the loader pushes every problem
into the same list `applyMods()` reports, so the panel and the report cannot
disagree) but nothing at boot, and no console line at all. Measured before the
change: a boot against an index listing one 404 pack left the console with only
the browser's own `Failed to load resource`.

The boot now prints the verdict:

- `console.warn` with the count and one line per problem — `[mods] 1 pack
  problem(s) from mods/index.json:` then `pack "Gone Pack" did not load`;
- `console.info` with `found.reason` when there is one, so a project with no
  `mods/` directory gets one quiet line and no warning.

The game still starts with a broken entry, and the entry is still named.

### Tested

`tests/mods.cjs` 65 → 72 assertions. Two more boots of the harness page, each
against a virtual `example/mods/index.json` on its own server:

| index | asserted |
|---|---|
| `hello-pack.js` + `{ "src": "gone.js", "name": "Gone Pack" }` | the game starts; the good pack still loaded; the boot names `Gone Pack`; the console carries `1 pack problem(s)` and the name; the Progress panel carries the same sentence; no page error |
| `{ this is not json` | one `console.info` with the reason and one `console.warn` with the problem |

Mutations measured: `if (false)` around the `console.warn` → 2 red; around the
`console.info` → 1 red. Suite 248 → 255 passed, 0 failed. `node tools/check-docs.mjs`
88/88, `check-links` clean, `check-meta` clean.

## [1.26.0] — 2026-12-23

> **Numbered 1.26.0.** A minor on `main`'s 1.25.9: `example/mods/` gains a second
> pack and a dependency between the two, so the ordering contract `discoverMods()`
> keeps is proved by a page and not only by the loader's own test. No engine module
> changed — `mods.js` already loaded packs in order with `async = false`; what was
> missing was a page that would notice if it stopped.

### Added — an example where the order of the index matters

`example/mods/index.json` now lists two packs, and the second one depends on the
first:

| # | pack | what it declares |
|---|---|---|
| 1 | `hello-pack.js` | an enemy, `hello-shambler`, in no pool |
| 2 | `hello-arms.js` | a weapon, `hello-splitter`, and `pool: ['hello-shambler']` |

A pool entry is checked against the enemies that exist **when the pack is applied**
(`registerMod()`), so `hello-arms.js` only works if `hello-pack.js` registered before
it. Reverse the two entries in `example/mods/index.json` and the second pack is
refused by name:

    hello-arms: pool entry "hello-shambler" is not an enemy the engine has

The shambler then never spawns. That is the contract `async = false` on each
`<script>` exists for — entries load one at a time, in index order — and until this
release no shipped page would have failed if the loading had become concurrent.

### Tested

`tests/mods.cjs` 61 → 65 assertions: the order the packs registered in
(`window.NEON_MODS`), the later pack's pool entry accepted and not reported as a
problem, its weapon in `WEAPONS` of the RUNNING game, and neither example pack
skipping an entry. Reversing the index makes four of them red by name — verified by
actually reversing it and reading the output, then restoring it. `tests/mods.cjs`'s
weapon-order assertion now names `hello-splitter` as the last pack weapon, because
pack weapons are appended in registration order. Suite 244 → 248 passed, 0 failed.

### Docs

`docs/MODS.md` gains "The index is ordered, and a pack may depend on the one above
it", with the failure a swap produces. `example/mods/hello-pack.js` no longer says
its enemy is in no pool — the pack above it in the index pools it.

## [1.25.9] — 2026-12-22

> **Numbered 1.25.9.** A patch on `main`'s 1.25.8, cut from `main` and stacked on
> nothing: the four open PRs (#4–#7) touch `campaign.js`, and this touches
> `example/game.js`, `example/mods/`, `docs/MODS.md` and two test files.

### Fixed — the documented way to add a pack without editing a page was called by nothing

`docs/MODS.md` has documented `discoverMods()` since 1.25.7, with a `mods/index.json`
a player can list packs in and a call to make before the game is built. The example
boot — the file the docs tell you to copy — never made that call. So the file-index
path was exercised by its own test and by no shipped boot: a player who followed
MODS.md and wrote an index got nothing, and nothing said so.

`example/game.js` now discovers before it builds:

```js
const mods = await discoverMods(new URL('./mods/', import.meta.url).href);
const game = new GameBase(document.getElementById('game'), { … });
```

The order is the contract — `applyMods()` reads `window.NEON_MODS` exactly once, at
boot, so a pack discovered after the game is built is reported as loaded and never
applied. The base is resolved against the **module**, not the page: `'./mods/'`
alone means "beside whatever page loaded me", which is only right when the page sits
in `example/`. The test harness serves its page from `/__harness/`, so it is the
proof — a page-relative base is a 404 there and this suite says so.

`example/mods/` ships the working pair the docs describe: `index.json` listing
`hello-pack.js`, a real pack that declares one enemy and lists it in no pool (a pack
only spawns what it pools, so the example game's spawns are unchanged). MODS.md now
documents the module-relative base, with the failure it prevents.

`tests/mods.cjs` 56 → 61 assertions: the example boot's own report (`reason` null,
the pack in `loaded`, every URL under `/example/mods/`), the pack in the RUNNING
game's `ENEMY_TYPES`, and that declaring an enemy without pooling it does not change
what spawns. Replacing the discovery call with an empty report turns four of the new
assertions red by name, so the section is not vacuous. `tests/panel.cjs`'s pack count
is now `>= 3` rather than `=== 3`, because the game carries the example's pack too.
Suite 239 → 244 passed, 0 failed (`node test-node.js`).

## [1.25.8] — 2026-12-20

> **Numbered 1.25.8.** A patch on `main`'s 1.25.7, cut from `main` and stacked on
> nothing: the four open PRs (#4–#7) touch `campaign.js`, and this touches `mods.js`
> and its test.

### Fixed — a script that ran is not a pack that loaded

`discoverMods()` counted a pack as `loaded` when its `<script>` fired `load`. A
classic script fires `load` whether or not its body ever pushed anything, so a file
dropped into `mods/` with a typo in it, or one that threw before it registered, was
reported as loaded — and the Progress panel (`P`) said a pack had arrived when the
game had never seen it. Measured on the test's own index: two such files were
counted in `loaded`, and the panel showed nothing wrong.

`loaded` now means the pack registered: `window.NEON_MODS` is counted before and
after each script runs, and a script that leaves the count where it found it is
reported *"ran but registered nothing on window.NEON_MODS"* and kept out of
`loaded`. The index's optional `name` — documented since 1.25.7 and read by
nothing — is now the label every problem message uses, so `{"src": "...",
"name": "Other"}` is reported as `"Other"` rather than as a full URL.

`tests/mods.cjs` 50 → 56 assertions, with a real non-pack file and a pack that
throws served beside the real ones; four mutations red on their own assertions.

## [1.25.7] — 2026-12-19

> **Numbered 1.25.7.** A patch on `main`'s 1.25.6, cut from `main` and stacked on
> nothing: `1.25.2` is claimed by PR #7 and `1.26.0`/`1.27.0` by #5/#6, and all four
> open PRs touch `campaign.js` — this touches `mods.js`, which none of them do.

### Added — `mods/index.json` is now a file the engine actually reads

`discoverMods()` was exported, described in no document and called by nothing, so the
one thing it existed for — listing packs in a file instead of editing the HTML — did
not work: it fetched the index, handed back the raw array, loaded none of it, and no
code path ever asked. It is now a loader with a contract, and `docs/MODS.md` documents
it beside the `<script>` tag (which is unchanged and still the wiring that works with
the network unplugged).

```js
const found = await discoverMods();   // ./mods/index.json
const game = new GameBase(cfg);       // applyMods() reads the packs at boot
```

It answers `{ packs, loaded, problems, reason }` and never throws. An entry is a pack
path beside the index, or `{"src": ...}`; it is refused **by its position in the list**
when it is not a path — an inline `javascript:` or `data:` URL, a URL on another
origin, an entry that is neither shape, or the same pack listed twice. A pack whose
script fails to load is reported as `did not load` rather than vanishing, and a page
with no index answers `reason: "no mods/index.json (HTTP 404)"` instead of an empty
array that means nothing. Everything refused goes into the module's problem list, so
it reaches the Progress panel (`P`) like every other mod problem.

The origin rule is the one worth stating: a pack index is a file a player drops into
`mods/`, and it must not be able to point the page at code from somewhere else.

`tests/mods.cjs` 31 → 50 assertions. It serves a real index beside a second server on
another origin and asks a browser what happened: two packs load and register in index
order, their weapon and enemy reach `WEAPONS` and `ENEMY_TYPES`, the cross-origin pack
does not run (`window.__pwned` stays undefined), the inline entries are refused, the
duplicate is refused the second time, the 404 is reported, and a page with no index
says so. Four mutations each went red on its own assertions: no origin check (4 red),
no scheme refusal (3), no duplicate check (3), `loaded` filled without loading (6).

## [1.25.6] — 2026-12-18

> **Numbered 1.25.6.** A patch on `main`'s 1.25.5, cut from `main` and stacked on
> nothing: `1.25.2` is claimed by PR #7 and `1.26.0`/`1.27.0` by #5/#6, and all four
> open PRs touch `campaign.js` — so this touches none of it.

### Fixed — the settings panel shows what the engine is doing, and its switches do something

Three defects, one panel, and none of them raised an error:

- **The "Music" row read the literal word `undefined`.** `musicStyle` had a row and no
  entry in `DEFAULTS`, so `get('musicStyle')` answered `undefined` and the cycle
  button printed it. It now defaults to `auto`, and `show()` is total — a value with
  no name renders as `—`, never as a string nothing chose.
- **Four rows drew OFF while the engine had them ON.** `motionBlur`,
  `depthOfField`, `filmGrain` and `oneHanded` had a row and no default either. The
  panel drew OFF; the engine read `get('motionBlur') === false ? 0 : …`, and
  `undefined` is not `false`, so motion blur and depth of field were live the moment
  bloom was switched on. All four are now in `DEFAULTS`, matching the `performance`
  preset the first launch uses.
- **Two switches changed nothing.** `sprintToggle` and `subtitles` had a default, a
  row and no consumer at all. `player.js` now asks `input.sprinting(toggleMode)` — the
  function that has watched the key's rising edge since it was written and was never
  called — so sprint is hold **or** toggle; and an enemy bark now writes the caption
  the "Enemy callouts" row promised, through a new `hud.callout(text)` line that is
  `aria-live` and takes text, never markup (a content pack supplies the enemy's name).

`PANEL_ROWS` is now exported, because the panel's rows are a promise to the player and
not a private layout detail. `tests/settings.cjs` (20 assertions) checks it both ways —
every row names a key `DEFAULTS` holds, every default is read by a module the engine
loads — and then in a booted game: the panel opens with no `undefined` cell, the Music
row agrees with the engine, bloom-on leaves the blur and grain rows reading OFF *and*
their pass values at 0, hold-sprint stops on release while toggle-sprint keeps running
until the next tap, and a pack that names an enemy `<img src=x onerror=…>` puts that
text in the caption without creating an element or running a handler. Five mutations
are each red on their own assertion: the player reading `input.sprint` again (2), the
`musicStyle` default removed (3), the subtitle wiring deleted (3), the caption written
through `innerHTML` (1), and a default left with no reader. The rest of the suite is unchanged — port 8, pages 16,
campaign 98, world 18, mods 31, panel 23 — so the suite is 194 → 214 assertions across
eight files plus the smoke boot, and `npm test` is green end to end.

## [1.25.5] — 2026-12-17

> **Numbered 1.25.5.** A patch on `main`'s 1.25.4, cut from `main` and stacked on
> nothing: `1.25.2` is claimed by PR #7 and `1.26.0`/`1.27.0` by #5/#6.

### Fixed — the Progress panel says which pack is wrong, and a pack cannot write markup into it

`docs/MODS.md` §Reporting promised "loaded packs and any problems appear in the
Progress panel (press `P`)". `tests/mods.cjs` proved a pack lands in a running game;
nothing had ever opened the panel a player is sent to. Reading it found two defects.

- **The panel printed `${n} pack issue(s) — see console`.** That is a count and a
  pointer at a console a phone does not have; it never said which pack or what was
  wrong. Each problem sentence `mods.js` already builds is now its own row, verbatim.
- **Every string in that section came from the pack and went into `innerHTML` raw.**
  The pack's `name`, its enemy ids and the problem sentences built out of them — so a
  pack called `<img src=x onerror=…>` ran its handler inside the panel. `esc()` in
  `menus.js` is now the one door those strings pass through.

`tests/panel.cjs` (23 assertions) serves three real packs as `<script>` tags before the
game module — one good, one wrong in three ways, one named after markup — boots the
example game through the shared harness, opens the panel the way the game does
(`openMeta()`), and reads the DOM a player sees: the pack by name with its counts,
**every** problem sentence present verbatim, one row per problem and no more, no
`see console`, no `<img>` and no `<b onmouseover>` created, no handler run, and the
documented way in — `KeyP` arms `progress` and the run's own update loop opens the
panel. `npm test` is green end to end — pages 16, campaign 98, world 18, mods 31,
panel 23, plus the port and smoke suites — and five mutations are each red on their
own assertion: the old count line (4 red), the pack name unescaped (2), the problem
text unescaped (2), all problems in one row (1), the section dropped.

## [1.25.4] — 2026-12-16

> **Numbered 1.25.4.** `1.25.2` is claimed by open PR #7, `1.26.0`/`1.27.0` by
> #5/#6; this is a patch on `main`'s 1.25.3, cut from `main` and stacked on nothing.

### Added — the content packs are tested in a running game, and two unchecked fields

`docs/MODS.md` promises a pack is a script dropped in `mods/`, that a malformed one is
**skipped and reported**, and that a bad pack "can never break the game". Nothing
tested either promise. The five suites proved the engine boots, the world is real, the
campaign cannot dead-end and the port is honest — a pack merged into a registry nobody
reads again would have passed all five.

`tests/mods.cjs` (31 assertions) serves real pack files as `<script>` tags **before**
the game module, boots the example game through the shared harness, and asks the
running game what it got: the pack in `game.mods` with its own version, its weapon in
`WEAPONS` and `WEAPON_ORDER` with the omitted defaults filled, its enemy in
`ENEMY_TYPES`, its biome weight in the `World` the game actually built, its pool id in
the director's own pool — and then that an enemy of that type **spawns, alive, in the
scene, with the pack's hp** rather than the walker fallback.

Writing it found two fields that were merged unchecked:

- **A `pool` entry was concatenated into the spawn pool as-is.** `ai.js` falls back to
  `ENEMY_TYPES.walker` for an id it does not know, so a typo — or a `null` — spawned
  walkers forever while the Progress panel said the pack had loaded. Pool ids are now
  checked against `ENEMY_TYPES` *after* the pack's own enemies are registered, and an
  unknown one is reported and dropped.
- **A `biomes` entry was concatenated into the world's weights as-is.** `_loadChunk`
  falls back to `_city` for a biome with no generator, so a misspelled biome silently
  built city blocks forever. Names are now checked against `BIOMES` (new, exported from
  `world.js`: one name per generator in `biomes.js`) and the weight must be greater
  than `0`.

`tests/harness.cjs`'s `serve()` takes an `opts` argument (`head` to inject into the
page, `files` for virtual files) so a test can load a pack without writing a file into
the repository — the same rule that keeps the harness page synthesized rather than
stored. `tests/mods.cjs` is in `npm test` and in the CI job.

The BIOMES list is checked against the generators themselves, so it cannot drift: drop
`swamp` from it and the test is red.

## [1.25.3] — 2026-12-16

> **Numbered 1.25.3, not 1.25.2.** `1.25.2` is claimed by open PR #7 (a phase that
> schedules its own revision), and `1.26.0`/`1.27.0` by #5/#6, all still open. This is a
> patch on `main`'s 1.25.1 test harness, so it takes the next patch number that no open
> PR has claimed.

### Fixed — the tests took a port they did not own, so they could not run

`npm test` on 2026-12-16 died before a single assertion:

```
listen EADDRINUSE: address already in use 127.0.0.1:8080
```

Nothing was wrong with the engine. The harness read `PORT` — `Number(process.env.PORT ||
8123)` — and the host exports `PORT` for its **own** server. So `smoke.cjs` and
`world.cjs` inherited a socket already owned by another process and could never bind.
The failure looked like a broken engine and was a broken assumption: a test may only take
a port the OS gave it.

- `harness.testPort()` is the only place a test asks for a port, and it **ignores
  `PORT`**. With nothing set it returns `0`, so the OS assigns a free one and the test
  reads it back from `server.address().port`.
- `NEON_TEST_PORT` still pins a port when a fixed one is wanted; a value that is not a
  port is a named error (`NEON_TEST_PORT is not a port: "eight-thousand"`), not a mystery
  bind failure four lines later.
- `tests/port.cjs` is new and runs without a browser: it holds a socket, asserts a second
  bind of it really fails, then asserts the harness ignores that `PORT` and binds a
  different, working port. Reverting `testPort()` to read `PORT` turns it red with the
  original `EADDRINUSE` — the test reproduces the defect it was written for.
- `tests/pages.cjs` now asserts each browser test reads the port it **bound**
  (`open(page, port …)` + `testPort()`), so the old shape cannot come back quietly.

`npm test`: port 8, pages 16, campaign 98, smoke passed, world 18 — 140 assertions, all
green on a host that still exports `PORT=8080`. Two of the five suites had never run on
this machine.

## [1.25.1] — 2026-11-26

> **Numbered 1.25.1, not 1.26.0, on purpose.** `1.26.0` and `1.27.0` are already
> claimed by the open PRs #5 (authored beats) and #6 (a beat that changes the world),
> which are stacked on each other and not yet on `main`. This change is a patch on
> `main`'s 1.25.0 engine, so it takes the next patch number; when #5 and #6 land, this
> is the base they rebase onto.

### Added — a beat can rewrite the objective a phase already handed out

The roadmap's open item was *"authored beats inside a mission (a scripted event between
phases, not only a counter)"*. Set-pieces (1.25.0) gave a beat several objectives in
order; nothing could change the one the player was already being measured against, so
a beat that fires mid-phase had to wait for a phase boundary it may never reach.

- `Campaign.revisePhase({ brief, metric, goal })` rewrites the **live** phase. Only the
  fields passed change, and the HUD is repainted immediately, so the player never
  reads an objective the beat has already abandoned.
- The revision is an **overlay** keyed `index:phase`, not an edit to the mission table:
  authored content is never mutated, and `start()` clears the overlay, so a restart
  begins from the authored brief. A beat that fires in one run cannot rewrite the next.
- Progress follows the hand-off rule: a change of **metric** restarts from zero (those
  events were counted for the objective that asked for them); a change of **goal**
  alone keeps progress, so tightening a goal is not dodged by progress already made.
- It refuses, changing nothing, when there is no live phase — not started, finished, or
  inside the 2.2 s hand-off gap — and when a field is invalid (`goal` must be a finite
  number > 0, `brief`/`metric` non-empty strings). Completion is left to `update()`, so
  a revision that is already satisfied still pays out through the one path that pays.
- `_progressText(p)` is now the single formatter behind both `update()` and a revision,
  so the two cannot print different readings of the same progress.

### Fixed — surplus carried against the authored metric, not the one the phase measured

The hand-off compared the next phase's metric with the *authored* metric of the phase
just closed. Once a revision can change a phase's metric those two differ, and surplus
earned under the revised metric would have been carried into a phase that does not
count it — exactly the double-count the 1.25.0 rule exists to prevent. It now compares
against the metric the closed phase actually measured.

`tests/campaign.cjs` grew from 81 to **98** assertions. Five mutations each turn it red:
dropping the metric-reset, ignoring the overlay, mutating the authored table instead of
overlaying it, restoring the old surplus comparison, and accepting a revision inside the
hand-off gap.

## [1.25.0] — 2026-11-18

### Added — set-piece missions: a mission can be a sequence, not only a counter

The roadmap's one open item was *"a longer campaign with authored set-pieces"*, and the
blocker was the shape of a mission: one metric and one goal, so every scripted beat had
to be flattened into a single number. Missions 17 and 18 are the first two that are not.

- `phasesOf(mission)` reads **any** mission as an ordered list of phases; a plain
  mission is one implicit phase, so there is one code path, not two.
- `Campaign` gains `phase` and `currentPhase`. `bump()` and `update(dt)` measure the
  **current** phase, so a later phase's metric cannot advance an earlier one — a
  "breach, then destroy the core, then leave" set-piece cannot be satisfied by kills.
- A phase must be cleared before the next counts. **Surplus carries into the next phase
  only when that phase is measured by the same metric**; otherwise those events belong
  to the phase just closed, and counting them twice would let "kill 10, then land 5
  headshots" be met by ten headshot kills.
- The HUD label carries `· PHASE n/m` and a banner marks each phase, so a set-piece
  never looks stuck on an objective the player already met.
- `new Campaign({ missions })` overrides the chain — the hook that lets a test exercise
  a shape the shipped content does not contain.
- **THE BREACH** (17): 15 kills → destroy the core → extract. **LAST LIGHT** (18):
  hold two defence waves → put down the champion → survive a minute. Every phase is
  measured by a metric the engine already feeds, so nothing new had to be wired.
- `tests/campaign.cjs` grew from 43 to **81** assertions: the walk is phase-aware, and
  the new guard covers phase isolation, no early completion, no early reward, the
  carried-vs-reset surplus rule, and the phase in the objective line. Five mutations
  each turn it red.

## [1.24.3] — 2026-11-16

### Fixed — the campaign dead-ended at mission 12 of 16, silently

The campaign ships **on by default** (`example/game.js` → `campaign: true`) and it is
sixteen missions long. Mission 12, **"GET OUT"**, is measured by the `extractions`
metric — and nothing in the engine ever fed that metric. `modes.js` completed an
extraction, paid the bonus and printed `EXTRACTED`, and the campaign never heard about
it. The chain stopped at 12 for every player who got that far, with no error, no
banner, and nothing in the objective line that said why. Sixteen missions were
written; twelve were reachable.

The repair is one line: `_modeExtraction` now calls `campaign.bump('extractions')` on
the same frame it pays the extraction bonus.

### Fixed — a restart inside the hand-off gap wiped the new run's progress

Clearing a mission schedules the next one's banner 2.2 s later. Calling `start()` in
that window left the old timer armed: it fired into the **new** run and reset its
progress to zero, so the first kills of a restarted campaign were silently discarded.
The pending hand-off now belongs to the run that scheduled it and is cleared by
`start()` and `_finish()`.

### Added — `tests/campaign.cjs`, the gate that keeps both fixed

43 assertions, no browser, about a second and a half. Two kinds of check:

- **The wiring.** For every metric a mission is measured by, either the campaign
  accrues it itself (`TIME_METRICS` — `seconds`) or the engine source contains a
  `campaign.bump('<metric>')`, and the module carrying it must be one `gamebase.js`
  actually imports and installs. A new mission with an unwired metric fails here
  instead of in someone's game. `campaign.js` now exports `MISSION_METRICS` and
  `TIME_METRICS` for it.
- **The run.** All sixteen missions are walked in order — correct mission, correct
  reward, `done` at the end, no progress after completion, no progress from a metric
  the current mission does not use, no leak across a mission boundary, and the restart
  case above.

`stepDelay` is a new constructor hook so the test does not spend 35 seconds waiting.

Proof, not a claim: `tests/campaign.cjs` **43/43**, `tests/pages.cjs` **16/16**,
`tests/smoke.cjs` **passed**, `tests/world.cjs` **18/18**. Mutation-checked three
ways, all red: the `extractions` bump removed (2 fail), the stale-timer fix reverted
(2 fail), a mission added with an unwired metric (1 fail).

## [1.24.2] — 2026-11-13

### Fixed — both headless tests had been red since 2026-11-05, and could not say why

`tests/smoke.cjs` and `tests/world.cjs` both booted `example/index.html`. The page audit
deleted that page on 2026-11-05 and listed it under `deleted` in `PAGES.json`, so the
server answered **404**, `window.__game` never appeared, and both tests failed on
`Waiting failed: 60000ms exceeded` — **0 passing, 1 failing each**. The engine's only
runtime gate had been measuring nothing for eight days, and the report named neither the
page nor the 404.

`example/index.html` is **not** restored: the audit's decision stands and a page a sweep
deleted is not coming back for a test. Instead `tests/harness.cjs` serves its own host
page — synthesized in memory, from the wiring `docs/GETTING-STARTED.md` §2 already
specifies (the `three` import map, a `#game` canvas, hud.css) — and both tests boot that.
Nothing is written to the repository, so no sweep can delete the suite's entry point.

Two further defects found on the way, both fixed:

- **The browser path was hard-coded** to `/usr/bin/chromium`, which is not where this
  machine keeps it. The harness now probes `CHROME_PATH`, `CHROME_BIN`, `/usr/local/bin`,
  `/usr/bin`, the macOS bundle — and if none exists it says so by name instead of
  launching a path that cannot exist. `test.yml` no longer pins `CHROME_PATH`, so CI
  finds its own Chromium too.
- **A boot failure reported only a timeout.** `open()` now collects page errors and every
  4xx/5xx response and prints them with the failure, so the next breakage reads
  `404 …/example/index.html`, not `waiting failed`.

### Added — `tests/pages.cjs`, the guard that keeps it fixed

16 assertions, no browser, about a second: every path `PAGES.json` lists as deleted is
still absent; the harness page is not a file in the repository and is not on the delete
list; the harness page carries the import map, the canvas and hud.css; both browser tests
require the harness and neither calls `page.goto()` (navigation lives in one place); and
the browser path is probed rather than assumed. CI runs it first.

Proof, not a claim: `tests/pages.cjs` **16/16**, `tests/smoke.cjs` **passed** (boot,
2 frames rendered, blur-pause and resume), `tests/world.cjs` **18/18 assertions** — the
first green run of either since 2026-11-05. Mutation-checked five ways, all red:
`example/index.html` restored (1 fails), the harness page backed by a real file (1), the
`three` import map removed (1), the browser path hard-coded to one directory (1), a test
navigating itself (1).

## [1.24.1] — 2026-11-02

### Added — a test that would notice a building you cannot enter

`tests/world.cjs` boots the bundled example in headless Chromium and then inspects the
world the game actually built. It finds a two-floor building in the city and asserts,
in 18 checks: the upper floor is a slab at 3.3 m; the slab spans the building; the slab
is cut by a stairwell wider than 1.5 m; an inside staircase exists **under the upper
floor** (the outside stair to the roof cannot stand in for it); every rise is within the
controller's own 0.55 m step limit; the stair reaches the slab; no slab piece sits over
the stair; the upper floor carries loot; no upper-floor loot floats over the stairwell;
that loot cannot be collected from the ground floor; the interior rect covers the second
floor (`isIndoor` true on it, false above the roof); and a single-floor building stays
single-floor. CI runs it after the smoke test.

Checked to bite, four ways: no two-floor buildings at all (1 fails), the stairwell
filled in (2 fail), the inside staircase removed (3 fail), upper-floor loot dropped to
the floor (1 fails).

### Fixed — the documentation named a test that is not in the repository

`docs/GETTING-STARTED.md` told contributors to run `tests/audit.cjs` and described its
wiring check in detail. The file is not in the repository (it was added in an earlier
release and is no longer present), so the page now says so plainly and lists the two
tests that do ship.

### Changed — the roadmap caught up with the engine

"Multi-floor building interiors" and "Drivable vehicles" were listed as *Planned* while
both ship today: `_enterable(..., floors)` builds the second floor for 40% of the city's
enterable buildings, and `vehicle.js` is drivable with throttle, steering and a
handbrake. Both moved to *Shipped*, with the honest limit stated — two floors, city only.

## [1.24.0] — 2026-10-23

### Added — the game pauses when you look away
Alt-tabbing away (or hiding the tab) used to leave the world running: enemies kept
attacking, the director kept spawning, and — because the browser drops pointer lock
on blur — you could come back to a death screen you never saw. The engine now
**auto-pauses on `visibilitychange` (tab hidden) and on window `blur`**, and never
un-pauses by itself: resuming is always explicit. The death cam and replay are left
alone, so a kill cam is not interrupted mid-shot.

### Fixed — package.json version had drifted
`package.json` still read `1.15.0` while the changelog was at `1.23.0`. It now
tracks the changelog.

### Audit
The headless smoke test now dispatches a real `blur` and asserts the game pauses
(`running === false`) and then resumes cleanly — so this can never silently regress.

## [1.23.0] — 2026-10-20

The safe house is now a real fortification, and four bugs you reported are fixed.

### Changed — the safe house is a walled compound with a gate
A safe zone used to be an **invisible circular barrier**. Enemies could not cross
it, so they walked up to an arbitrary line in open ground and stood there — which
read as "the zombies are broken". It is now a **walled compound with a single
gate**: you can see what is stopping them, they circle the wall, and you leave
through a door.

The walls are registered as **permanent world structures**, so they do not stream
out when you walk away. Enemies press against the wall and walk around it
(verified: six of them hold a steady radius of 14.1 and all move continuously —
before, several were completely stationary).

### Fixed — zombies freezing at the safe zone
Steering could not solve this: with a barrier in the way every nearby heading is
blocked, so the enemy stalled. Wall-following is now a **direct tangential step**
that cannot fail, rather than something the steering has to discover.

### Fixed — arrested suspects stood in the world for ever
The arrest path set `arrested = true` but never cleared the body, so a cuffed
suspect stayed where they were, permanently, and could never be arrested again.
Arrested enemies now fade out over 1.5s. Corpses were also lingering **5 seconds**,
which in a horde game leaves a field of bodies — now 2.6s.

### Fixed — prompts showed "E" when the key is "F"
Four prompts were hardcoded to `E` while the actual binding was `F`:
"PRESS E TO SHOP", "PRESS E — SAFE HOUSE", "PRESS E TO ARREST", and the safe-house
prompt. Every prompt now reads the **live binding**, so it can never drift again —
rebind the key and the prompt follows.

### Fixed — you could not click anything in the shop
Pointer lock was taken at start and **never released**, so the cursor was captured
and the buy buttons were unclickable. Any open panel now frees the pointer and
closing it takes the pointer back. Pause had the same bug — **RESUME was
unclickable** until the pointer was released.

### Audit
Five new guards: the compound has a gate and no holes, enemies hug the wall and
never freeze or get inside, corpses clear within 4s, arrested suspects leave, and
panels register as open UI (which is what frees the pointer).

## [1.22.0] — 2026-10-19

### Fixed — the zombie game was showing police text
You were right, and it was in two places:
- The **zombie title screen** listed the interact key as *"F interact · drive ·
  arrest"*. There is nothing to arrest in Dead Zone. It now reads "enter a vehicle".
- The **shared Controls menu** labelled that action *"Interact / drive / arrest"*,
  so it said "arrest" in both games. The shared label is now neutral
  ("Interact / use") and a game may relabel it for its own world — only Neon Police
  uses the arrest wording.

**The mirror image was broken too.** The police game was showing zombie text: the
run summary read *"Killed by: the horde"*, and the campaign's mission 8 was called
"THE HORDE" in both games. The death text is now per-game (`the horde` / `a suspect`)
and the mission is neutral ("THE SWARM").

Also fixed while in there: the police game's own hint still said *"press E to
arrest"* after interact moved to F.

### Fixed — the build could silently ship stale bundles
While fixing the above I found the packages were being built from **hour-old
bundles**: esbuild disappears when the sandbox recycles, `minify.py` failed
quietly, and `build_packages.py` happily packaged whatever was in `_min/`. My own
verification was then testing the old code and reporting it as fixed.
`build_packages.py` now **refuses to build** if a bundle is older than its sources.

### Audit
New guard: **neither game may contain the other's vocabulary** — police words in
the zombie game, zombie words in the police game, and either in the shared controls
table. It catches the exact bug you reported.

## [1.21.0] — 2026-10-19

### Fixed — map labels piled on top of each other
On the full map (M), every labelled marker drew its name and distance at a fixed
offset, so a cluster of POIs produced a pile of unreadable text. Measured on the
default spawn: **"SAFE HOUSE 17m" overlapped both "Merchant 23m" and
"Upgrade Station 76m"**.

Labels now:
- are **skipped** if they would land on one already drawn, so what you see is always
  readable rather than smeared;
- **flip to the left** of the marker if the right-hand side would run off the canvas;
- are claimed in **priority order** — a boss or the safe house wins its space over a
  stash.

### Changed — the waypoint readout says what it is
It was a bare `◆ 60m ↑` with nothing anchoring it, and it moved into the centre
column in the previous pass. It now names the target: `SAFE HOUSE ◆ 60m ↑`.

### Audit
New guard: map labels must not overlap each other and must not run off the canvas.
It reproduces the old failure exactly if the collision check is removed.

## [1.20.0] — 2026-10-19

Gameplay pass: measured the live tables first, then fixed what was actually wrong.

### Fixed — weapons that were worse than the free starting pistol
Two weapons you paid for were **below the M9 you start with**:
- **Compound Bow** — 140 dps for 650 coins, against the pistol's 149. Now 197.
- **Longshot .50** — 154 dps for 1600 coins. Now 208.
- **Railgun** (in the shipped example mod pack) — 140 dps for **3200** coins, the
  worst value in the game. Now 420 damage at 42 rpm with pierce.

### Fixed — the launcher did zero on a direct hit
`damage: 0` with splash only, so a rocket that hit an enemy squarely did nothing
unless the explosion caught it. It now does 55 direct plus its 190 splash.

### Fixed — prices were far above what you could earn
The rifle unlocked at Lv6, when a typical run had earned about 400 coins, but cost
1400. Coin rewards are now **doubled** (average 35 per kill, up from 18) and the
top-end prices came down. A weapon is now reachable within a few kills of
unlocking rather than a fifty-kill grind.

### Changed — the horde now actually escalates
The alive cap and the spawn interval were **fixed for the entire run**, so the only
thing that ever changed was enemy health. It never felt like a horde. Now the cap
grows (14 → 24), the spawn interval shortens (2.2s → 1.27s), and past difficulty 3
enemies arrive **in pairs**.

The difficulty curve was also replaced: `1 + t/110` reached **17.4** at 30 minutes,
which is a wall, not a curve. It is now
`1 + 2.6*(1 - e^(-t/180)) + t/900`, reaching **5.6** at 30 minutes — still rising,
but never absurd.

### Fixed — a tanky enemy was worth less than a weak one
The Brute (320 hp) gave 75 XP; the Homicide (160 hp) gave 85. The Brute is now 110.

### Audit
Two new guards: **no paid weapon may be worse than the free pistol** (this is what
caught the railgun), and the horde must escalate — cap up, interval down,
difficulty rising but under 8 at 30 minutes. `docs/BALANCE.md` regenerated from the
live tables, with the escalation and reward maths written out.

## [1.19.0] — 2026-10-19

Six bugs you reported, all reproduced first and then fixed.

### Fixed — you could not get out of a vehicle
The "press F to get in" check ran **while you were already driving**, so it
consumed the key before the exit check ever saw it. The two paths are now mutually
exclusive: driving handles exit, on foot handles entry.

### Fixed — the zombies stood still
Two causes. The player spawned **dead centre of the 13-unit safe zone**, and safe
zones are solid to enemies, so they piled up at exactly r=13 and froze — which
looks completely broken. And they had no behaviour for that case at all.
- The player now spawns **just outside** the safe zone, facing the city, so the
  game starts alive.
- Enemies now **pace around the perimeter** when you are inside a safe zone,
  instead of pressing into the wall.
- A **SAFE ZONE** notice explains why nothing is attacking you.

### Fixed — the map arrow pointed the wrong way
It was 180 degrees out, and there were **two** arrow draws (minimap and full map)
with the same mistake. The arrow now points up at yaw 0 and left at yaw 90 —
verified by reading the pixels back off the canvas, not by eye.

### Fixed — the HUD collided with itself
The objective, boss bar, safe-zone notice, waypoint, evidence and notifications were
each absolutely positioned at fixed offsets, so they landed on top of each other;
the prompt and the use hint overlapped directly. They now live in two **flowing
columns** that cannot overlap, and the notification list drops its oldest entry if
the column would reach the prompt. Verified at five viewport sizes with every
element forced on at once.

### Changed — graphics off by default
A new **Graphics preset** (Performance / Balanced / Quality) defaults to
**Performance** on first launch: shadows, bloom, motion blur, depth of field and
grain all off. One click turns them back on. Existing saves are migrated once.

### Changed — models are no longer boxes
Bodies are now built from **rounded, tapered geometry** instead of scaled cubes:
rounded boxes generated at their real size (scaling one unit box squashed the
rounding back into a slab), tapered limbs, plus a jaw, brow and neck so the head
reads as a head. Same silhouette variety, ~1800 triangles per body.

### Audit
Six new guards, one per fix: the vehicle round trip, the spawn being outside the
safe zone, enemies pacing rather than freezing, no HUD overlap, the arrow pointing
the right way, and the built page being a classic script.

## [1.18.0] — 2026-10-19

Launch, controls and performance.

### Added — the games now launch by double-clicking
The game packages ship as a **single classic-script bundle (IIFE)**, not an ES
module. Browsers block modules on `file://`, which is why opening the page used to
hang on the loading screen; a classic script loads fine from disk. **No server
needed** — double-click `index.html` and play. `serve.py` is still there if you
prefer it, and the engine source still needs a server for development.

The build now **asserts** this: it fails rather than shipping a page that uses an
import map or `type="module"`.

### Added — controls you can actually change
- **There was no rebinding UI at all.** There is now a **Controls** section in
  settings listing all **37** actions in groups, with the current key on each and
  anything unbound flagged.
- `Tab`, `Escape` and the weapon number keys were **hardcoded outside the binding
  table**, so they could never be changed. They are now real actions.
- Weapon slots went from `1`–`6` to **`1`–`9`**, matching the 13 weapons.
- Rebinding a key that is already in use **hands it over** and names the action that
  lost it. Duplicate bindings are impossible.
- `ACTIONS` is now the single source of truth: the settings panel is generated from
  it, so an action cannot exist without being rebindable.

### Fixed — the graphics settings did nothing
- **Turning Shadows off had no effect.** `renderer.shadowMap.enabled` was read once
  at boot and never again, so the shadow pass kept running. All graphics toggles now
  apply immediately.
- **Bloom could not be turned off without a reload** — it now disposes and rebuilds
  live.
- **Added a Render scale setting** (0.5–1.0). This is the single most effective fix
  for lag: 0.5 is roughly four times the frame rate on a weak GPU.
- Auto-quality reacts in 1.5s instead of 3, scales down to 0.5, and sheds shadows
  and then bloom before giving up — telling you what it turned off.

### Audit
New guards: no unbound action, no duplicate key, rebinding works, a clash does not
duplicate, every action appears in the menu, and every graphics toggle changes the
renderer. The launch guard checks the built page really is a classic script.

## [1.17.0] — 2026-10-19

### Fixed — the game could hang forever on the loading screen

Opening `index.html` straight from the filesystem (double-clicking it) made the
game sit on "GENERATING CITY…" with no explanation, because **browsers block ES
modules on `file://` URLs** — the module never loads, so `init()` never runs.
Reproduced exactly: the script request fails with a CORS error and the loading bar
stays up permanently.

Three things now stop any boot failure from being silent:

- **A preflight in every page**, before the module loads. It detects `file://` and
  a missing WebGL context and replaces the loading bar with a plain explanation and
  the exact command to run.
- **`init()` is wrapped in a try/catch.** Any exception during setup now prints on
  screen with the technical detail, instead of leaving a frozen progress bar.
- **`START-HERE.txt` and `serve.py`** ship inside both game packages, so the correct
  way to run it is in the folder rather than buried in the README.

### Changed
- **First load is cheaper.** `warmup()` now builds only the 3x3 core synchronously
  and the rest streams in within a second, and bloom is created on the first frame
  rather than during boot. Measured: the game is ready at **1.8s**, and the loading
  bar is faded out at the same moment.
- **The title screen no longer renders at full rate.** Before you press play the
  loop renders at ~12fps, so a weak GPU does not pin the main thread while you read
  the menu.

### Audit
Added a boot guard: every page must carry the preflight, `init` must be wrapped, and
`warmup` must accept a radius. A silent boot failure can no longer ship.

## [1.16.0] — 2026-10-18

Compression and polish.

### Changed
- **three is now bundled into the game file and tree-shaken.** esbuild aliases the
  bare `three` specifier to the vendored build and inlines only what the engine
  actually imports. That is **730 KB in one request** instead of 914 KB in two — a
  20% cut and one fewer round trip. Verified safe by running the full audit against
  the built package: 12 biome generators, 14 weapons, bloom, four game modes and
  every panel, all clean.
- The import map is dropped from the game packages, since three is inlined and there
  is no bare specifier left to resolve.

### Polish
- Moved the stray test screenshots out of the repository root.
- `package.json` version now tracks the changelog (was stuck at 1.0.0).
- Documented the `Vehicle` class, which was exported but only implied by `Vehicles`.
- The generated `.gitignore` now covers `_min/`, `_build/` and `shot-*.png`, so a
  fresh clone stays clean.

### Audit
`docs: []` — every engine module is named in at least one doc, enforced by the
docs-coverage check added last round.

## [1.15.0] — 2026-10-18

Docs pass — the repository now describes itself.

### Changed
- **`docs/API.md` rewritten** to cover the whole surface: every config key (including
  the optional systems), every hook, every module and its public methods. It had
  drifted to describing roughly a third of the engine.
- **`docs/GETTING-STARTED.md` extended** with sections on turning systems on, the
  four game modes, reaching into systems directly, and running the tests.
- **`docs/ARCHITECTURE.md` updated** — the frame description, entity behaviour
  (steering, pooling, perception, weak points), progression, and a corrected
  "deliberate limits" section, which had claimed there was no post-processing stack.
- **Both READMEs updated** — complete module tables, and a controls table that had
  the wrong keys (use moved to F, melee to V, bullet time to X; prone, lean, vehicle,
  waypoint, replay, photo and disguise were all missing).
- **`example/game.js` rewritten** to turn on most optional systems and show the four
  ways to extend the engine.

### Fixed
- **`safehouse.js` used `INSTALLS` without importing it**, so opening the safe house
  threw. This was live in the shipped build: the installations shipped last round
  were unreachable through the UI. My earlier test called `base.install()` directly
  and never exercised the panel.

### Audit
Added a **docs-coverage check**: every engine module must be named in at least one
doc, so the repository cannot silently stop describing itself again. It found five
undocumented modules on its first run.

## [1.14.0] — 2026-10-18

Shadows, wet ground, and a much longer campaign.

### Added
- **Focused shadow frustum** — the sun's shadow camera is now tighter (52 units
  instead of 90), runs at 2048² instead of 1024², and is aimed *ahead* of the
  player in the direction they face rather than centred on them. That is roughly
  2.5x the texel density where shadow detail actually matters.
- **Wet-ground reflection** — a planar reflection mirrored about the horizon,
  blended in below the skyline and scaled by the rain. This is the cheap cousin
  of screen-space reflections: one blurred fetch, no raymarching.
- **Campaign extended to 16 missions**, drawing on the newer systems: destroying a
  boss core, crafting from scrap, completing an extraction, holding defence waves,
  landing 30 headshots, three bosses, and a closing 'LEGEND' mission.

### Note on cascades and SSR
I did not implement true cascaded shadow maps or raymarched SSR. Real CSM needs a
multi-frustum shadow helper (a substantial vendored dependency), and true SSR needs
a depth buffer plus a per-pixel raymarch — both are heavy for a project that runs
in software rendering here. What shipped instead is the focused single frustum and
the planar reflection, which capture most of the visible benefit at a fraction of
the cost. Both are recorded as open items in ROADMAP.md.

### Audit
Wiring check now guards 53 integrations. The campaign is driven end to end and
asserted to reach its final mission.

## [1.13.0] — 2026-10-18

Audio character, weather on the ground, and replay.

### Added
- **Per-type enemy voices** — every enemy has its own throat: a base pitch,
  waveform, duration and slide, with growls getting a detuned second layer.
  A brute and a crawler no longer sound alike, and an unknown type falls back
  cleanly.
- **Rain ripples** — expanding rings where rain hits standing water, pooling
  around the player and fading out.
- **Snow cover** — snow settles on the ground while you are out in it and melts
  away when you leave the biome.
- **Replay capture** — the last ~20 seconds of your movement is recorded
  continuously; press K to fly the camera back along it, K again to stop.

### Audit
Wiring check now guards 46 integrations. Voices, ripples, snow and replay are each
verified by execution, including that snow melts back down and that the replay
camera actually follows the recorded path.

## [1.12.0] — 2026-10-18

Progression variety and accessibility.

### Added
- **Gear sets** — four loadouts you buy once and wear one at a time: Assault Kit
  (reload and damage), Juggernaut Rig (armour for speed), Scout Harness (speed for
  health) and Ghost Suit (quieter, faster heat decay). Wearing one is a toggle.
- **Rotating shop stock** — three items are 25% off each day, chosen from a
  date-seeded draw so the same deals hold for everyone all day.
- **Headlights** — cars switch their beams on after dark.
- **Film grain** — an optional animated grain pass in the composite.
- **Accessibility** — ARIA roles and labels on every panel, live regions for the
  objective and notification feed, and a one-handed layout that gathers the touch
  controls onto one side.

### Audit
Wiring check now guards 41 integrations. Gear-set stat effects are verified by
measuring the stats before and after equipping and unequipping, including that
unequipping leaves nothing behind.

## [1.11.0] — 2026-10-18

Base building, insurance, and police systems.

### Added
- **Safe-house installations** — a field bed (double regen), an ammo stash, a scrap
  forge (trickles scrap while you are out) and an **auto turret** that tracks and
  shoots anything hostile near your base. Bought once, permanent.
- **Insurance** — three tiers that decide how much of your coin purse survives
  death (50% base, up to 95% fully covered).
- **Faction reputation** for Neon Police — resolving crimes and making arrests
  raises your standing, which earns a shop discount of up to 25%.
- **Disguises** (J) — while disguised your wanted heat decays much faster.
- **Arrests and evidence** — cuff anyone who has surrendered (F) for a payout and
  a piece of evidence. Five pieces turn in for a bonus and a reputation bump.

### Fixed
- Pressing the interact key **anywhere** consumed it, so nothing else could ever
  see it — the check now confirms something is in range before consuming.
- The disguise toggle was bound to `prone`, which is a held key and never produced
  an edge event, so it could never fire. Now its own key (J).

### Audit
Wiring check now guards 34 integrations. Installations, insurance, reputation,
disguises, arrests and evidence were each verified by execution.

## [1.10.0] — 2026-10-18

Visual polish.

### Added
- **First-person hands** on every weapon — a gloved trigger hand and support hand,
  with the support hand dropping away and returning during a reload.
- **Motion blur** that scales with how fast you are turning and moving, and eases off
  while aiming.
- **Depth of field** — the blurred half-res copy is blended in away from the screen
  centre, and tightens when you aim down sights.
- **Moon phases** — a moon rises opposite the sun and runs its own ~29-day cycle,
  its shadow disc sliding across to carve the phase.

### Changed
- The post-processing chain now folds motion blur and depth of field into the final
  composite and keeps the previous frame for the smear, rather than adding passes.

### Audit
Wiring check now guards 28 integrations. Motion blur, DOF, the moon and the hands
were each verified by executing them — including that the support hand actually
moves during a reload and returns afterwards.

## [1.9.0] — 2026-10-18

HUD, navigation and enemy-AI depth.

### Added
- **A filterable map** — the legend categories (safe houses, loot, threats, terrain)
  are clickable toggles, and the map only draws what is switched on.
- **Custom waypoints** — click the sector map to drop a marker. It shows on both
  maps, the HUD gives a distance and a bearing arrow, and pressing M while the map
  is open clears it.
- **Contextual prompts** — a single hint line telling you what F will do, nearest
  thing first (drive, safe house, trade, safe zone).
- **A kill-cam** — on death the camera sweeps around where you fell, framed on
  whoever killed you, then hands over to the run summary.
- **Boss weak points** — bosses carry a glowing core that takes 2.6x damage.
  Destroying it staggers them, throws gibs and pays out coins. The core pulses so
  it reads as a target, and it is restored when a pooled boss is reused.
- **Obstacle steering** — enemies now try progressively wider headings when the
  direct path is blocked, so they slide along walls instead of grinding into them.

### Audit
The wiring check now guards 23 integrations, and the audit exercises steering and
the boss core directly (including that weak-point damage does not leak into the
boss's main health). All clean.

## [1.8.0] — 2026-10-18

A combined batch, then a declutter and audit pass.

### Added
- **Drivable vehicles** — cars spawn as you explore, press F to get in or out,
  arcade handling with a handbrake, and they bounce off walls rather than sticking.
- **Pickpocket** — a thief that creeps up, lifts your coins and runs. Kill it to get
  them back; let it reach 58m and the money is gone.
- **Acid pools** — spitters leave a corrosive pool where their shot lands. Ground
  hazards hurt you as well as them.
- **Gibs** — explosive, elite and boss deaths throw body chunks that bounce and fade.
- **Grab attacks** — brutes grab you; you are held and bitten until you break free
  with melee (V).
- **Scrap and crafting** — enemies drop scrap; six recipes at a safe house convert it
  into ammo, medkits, throwables, armour or coins.
- **Save slots** (three, with save/load/delete) and **New Game+** — ascend at level 20
  for tougher enemies and bigger rewards.
- **God rays** — a radial blur of the bright pass toward the sun's screen position.
- **A cloud layer** that scrolls and darkens at night.
- **Audio occlusion and doppler** — sounds behind walls are muffled and dulled, and
  pitch shifts with relative motion.
- **A jukebox** — pick the music mood (auto / calm / combat / off).

### Changed
- Reused scratch vectors in the enemy hot path instead of allocating per frame.
- Removed unreachable code and un-exported two internal-only helpers.

### Audit
`tests/audit.cjs` gained a **static wiring check** after it emerged that five
integration patches had silently failed — the methods existed and passed direct-call
tests, but were never called by the loop. Game modes, elite bars, gibs, grab
break-out and crafting results were all affected. The check now guards every
subsystem, and all pass.

## [1.7.0] — 2026-10-18

World depth, game modes and a companion.

### Added
- **Two-floor interiors.** Roughly 40% of enterable buildings now have a second
  floor: a mid slab with a stairwell opening, an inside staircase up to it, upper
  loot, a crate and a stash.
- **Three more game modes**, selectable with `?mode=`:
  `bossrush` (bosses only, escalating), `defence` (hold a beacon through waves —
  enemies chew on it and it heals between waves), and `extraction` (crack open
  caches, then reach the LZ).
- **A wanted system** for Neon Police — every kill raises the heat, it bleeds off
  when you lie low, and the wanted level scales how many criminals come for you.
  Shown as stars in the HUD.
- **A companion** (`?ally=1`) — a friendly that follows you, shoots what you shoot,
  can be downed, and picks itself back up after a while.

### Audit
`tests/audit.cjs` now also steps **all four game modes** and the companion's
down/revive cycle. All clean.

## [1.6.0] — 2026-10-18

Movement, weapon depth, HUD and an audit pass.

### Added
- **Movement:** slide (crouch at a sprint), ledge mantle (jump at a chest-high
  ledge), lean left/right (Q/E, with camera roll), and prone (Z).
- **Weapons:** alt-fire — a burst on the pistol and rifle, a heavy slug on the
  shotgun — plus overheat on the LMG and minigun (with a HUD heat bar), and
  ricochet on the sniper.
- **Weapon mastery:** every 40 kills with a weapon permanently adds 3% damage to
  it, up to five tiers.
- **HUD:** floating health bars over damaged elites and bosses, a "killed by" line
  in the run summary, and per-element visibility toggles (minimap, compass,
  kill feed, credit) plus an immersive mode that hides the HUD.
- **Accessibility:** a limit-flashes option for photosensitivity.
- **Repo:** an ESLint config, a licensing FAQ, and `tests/audit.cjs`.

### Fixed
- `store.js` referenced `def` outside the block that declared it, so opening the
  merchant threw.
- `input.js` read the key bindings before they were initialised (a TDZ error that
  broke all input).
- The alt-fire burst queue was never cleared, blocking every later alt-fire.

### Audit
`tests/audit.cjs` executes **every biome generator, every weapon (normal and alt
fire, plus reload), every panel and every effect**. All clean.

## [1.5.0] — 2026-10-18

Performance, modularity and a minified build.

### Changed
- **Split the two largest modules.** `world.js` 887 → 454 lines (generators moved
  to `biomes.js`, prop builders to `props.js`, shared constants to `worldkit.js`);
  `gamebase.js` 1300 → 1118 lines (`menus.js`, `modes.js`). No behaviour change.
- **Removed the per-frame allocations.** The live-enemy list and hittables are now
  rebuilt once per frame and reused instead of being re-filtered and re-concatenated
  several times; `collidersNear`/`solidsNear` take a reusable output buffer; the
  enemy AI reuses scratch vectors instead of allocating a target per frame.

### Added
- **A minified, bundled build.** `minify.py` uses esbuild to bundle the whole engine
  and game into one file and minify three. The games now load **2 requests instead
  of ~30**, at **~880 KB instead of ~1.55 MB** — about 45% fewer bytes. `hud.css` is
  minified too. `build_packages.py` runs it automatically and falls back to readable
  source if esbuild is unavailable.

## [1.4.0] — 2026-10-18

Roadmap items.

### Added
- **Gamepad support** (Gamepad API) — analog sticks for movement and look with a
  deadzone, full button mapping, and haptics on fire and impacts. Movement accepts
  analog input alongside the keyboard.
- **Weapon attachments** — optic, muzzle, magazine and grip slots, bought once per
  weapon and swapped freely. Compensators, suppressors, extended and drum mags,
  grips and sights each modify real stats.
- **Positional reverb** — a generated convolution impulse, mixed up indoors and
  down out on the street.
- **A scripted campaign** — eight missions tracked across kills, caches, headshots,
  upgrades, bosses, survival time and horde clears, with coin rewards. Enable with
  `?campaign=1`.

## [1.3.0] — 2026-10-18

Performance, world depth and photo mode.

### Added
- **Frame-budgeted chunk streaming.** Chunks build within a 6 ms per-frame budget,
  nearest first, instead of all at once — travel no longer hitches. `warmup()`
  still builds the whole window synchronously at startup.
- **Enemy recycling.** Dead enemies are pooled and reset rather than reallocated,
  so their bodies and materials are reused. A run of 10 kills recycles 10 objects
  and the next spawn is the same object.
- **Frame-time graph** in the debug overlay (F3), with 16.7 ms and 33 ms guides.
- **Platform standing.** The player can now stand on top of crates, barrels, roofs
  and stair treads rather than only on the ground plane.
- **Enterable buildings** — hollow interiors with a doorway, lit windows, interior
  loot and an outside stair to the roof.
- **Breakable windows** and **hidden stashes** (crack one open for 45–90 coins).
- **Photo mode** (`O`) — freezes the world, hides the HUD and lets you fly.
- **Screen blood** splatter when you take a hit.

### Notes
- Deliberately *not* done: a web worker for chunk generation. The generator builds
  three.js geometry directly, so a worker would need a full data-serialisation
  rewrite for less benefit than frame-budgeting gives. InstancedMesh was also
  skipped — static props are already merged to one draw call per material per
  chunk, which instancing would not improve on.

## [1.2.0] — 2026-10-18

The remaining offline feature pass. Still no backend and no network calls.

### Added
- **Combat:** three new weapons (arc taser, purifier flamethrower, vulcan minigun
  with spin-up), status effects (burn / bleed / shock), bullet penetration, shell
  casings, muzzle smoke, directional blood spurts, damage numbers, recoil patterns,
  scope overlay, per-weapon accuracy records.
- **Throwables:** frag grenades and molotovs with real arcs, bounces, fuses and
  burning ground pools.
- **AI:** line of sight and hearing feed an idle → suspicious → hunting machine;
  flanking, ranged spacing, leaping crawlers, charging brutes, pack fear, boss
  phases with ground slams, and a director that eases off when you are nearly dead
  and pushes harder at night.
- **World:** three new biomes (wastes, frozen ground, marsh), destructible crates
  and explosive barrels, roaming hordes, and wind-swayed foliage.
- **Visuals:** bloom post-processing (opt out with `?nobloom=1`), contact shadows.
- **Audio:** positional enemy sound, per-biome ambience beds, enemy callouts, and
  melodic stingers for bosses, wave clears and level ups.
- **UI:** radial weapon wheel (hold Tab), bestiary, weapon records, contracts.
- **Progression:** six perks, prestige (rebirth for permanent bonuses).
- **Modes:** wave/arena mode.
- **Accessibility:** reduced motion, HUD scaling, three colour-blind palettes,
  difficulty presets, callout toggle.
- **Repo:** GitHub Actions workflow, a runnable `example/` game, `ROADMAP.md`.

### Fixed
- `weaponStats` read `this.perkReload` from module scope, where `this` is undefined —
  any weapon stat lookup threw.

## [1.1.0] — 2026-10-18

Offline feature pass. No backend, no network calls anywhere.

### Fixed
- **Critical:** enemies assigned `this.damage` as a number, shadowing the
  `damage()` method — every weapon hit threw a TypeError, so enemies could not be
  killed by shooting at all. Renamed to `attackDamage`.
- The survival spawn pool rebuilt itself each frame, discarding enemies added by
  content packs.

### Added
- **Modular enemy bodies** (`enemybody.js`) — each spawn is assembled from a
  shuffled kit: 5 head shapes, 4 torsos, 6 accessories, size jitter, colour
  jitter, 3 walk cycles and 3 death poses. 40 walkers produced 40 distinct
  silhouettes. Plus progressive wounds, limb loss with stumps, a crawl state,
  elites with a self-glow, boss props with an aura, and corpses that linger.
- **Enemy perception** — sampled line-of-sight, hearing (gunshots and footsteps
  call `director.makeNoise`), and an idle → suspicious → hunting state machine
  with a floating "!" cue.
- **Local meta** (`meta.js`) — 19 achievements, three date-seeded daily quests,
  personal bests, and an end-of-run summary. All in localStorage.
- **Content packs** (`mods.js`) — drop a script in `mods/` and it registers new
  weapons, enemies, biomes and spawn-pool entries. Fully offline.
- **Vaulting** — sprint into a waist-high obstacle and you hop it.
- **Rebindable controls** — 14 actions, persisted to settings.

## [1.0.0] — 2026-10-18

First public release. The engine powers two games, *Dead Zone* and *Neon Police*.

### Engine
- Infinite streaming world across **nine biomes** (downtown, city, residential,
  industrial, jungle, park, playground, school, plaza), seeded and fully procedural.
- Static chunk geometry merged per material with `mergeGeometries` — a 96-unit chunk
  is a handful of draw calls instead of hundreds.
- Gradient sky dome with a sun disc, halo and night stars; a full day/night cycle
  drives the sun, sky, fog, ambient fills and the building window glow.
- First-person controller: walk/run, stamina, ADS zoom, crouch, coyote time, jump
  buffering, landing dip, fall damage and view-model sway.
- **Ten weapons** with per-weapon palettes, four rarity tiers and six selectable
  colour themes; hitscan, pellets, projectiles and explosive splash.
- **Per-weapon upgrade tracks** (Damage / Magazine / Reload / Accuracy, five levels
  each) plus **armour plating** — 200+ purchasable upgrades that extend the level cap.
- Enemy archetypes with behaviours, bosses, telegraphs, pack cohesion and ragdoll
  deaths; a spawn director with difficulty scaling.
- Loot, magnets, coins, a wandering merchant, safe zones and safe houses.
- Generative adaptive music (menu / calm / combat / boss) and a full procedural SFX
  library — **zero audio files**.
- Full touch controls, persisted settings, minimap, sector map, POIs and pings.

### Games
- **Dead Zone** — endless zombie survival with mutations, bosses and a full economy.
- **Neon Police** — crime-response sandbox with a dispatch system, arrests and scoring.
