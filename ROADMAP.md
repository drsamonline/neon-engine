# Roadmap

What is done, what is planned, and what is deliberately out of scope.

## Shipped

- Infinite streaming world, 12 biomes, merged chunk geometry
- Day/night cycle, weather, traffic, street lamps, skyline
- First-person controller: crouch, vault, coyote time, jump buffer, fall damage, sway
- 13 weapons + 4 upgrade tracks each, 6 colour themes, rarity tiers
- Grenades and molotovs with real arcs, bounces, fuses and fire pools
- Status effects (burn, bleed, shock), penetration, spin-up, recoil patterns
- Modular enemy bodies — shuffled parts, wounds, limb loss, crawl, death poses
- Enemy perception: line of sight, hearing, alert states, flanking, fear, leaps, charges
- Boss phases and ground slams
- Destructible crates and explosive barrels
- Loot, magnets, coins, merchants, safe zones, safe houses
- 19 achievements, daily quests, contracts, personal bests, bestiary
- Per-weapon upgrades, armour plating, perks, prestige
- Wave/arena mode
- Drop-in content packs
- Generative adaptive music and a full procedural SFX library (zero audio files)
- Bloom post-processing, HUD, minimap, sector map, weapon wheel, photo-ready debug view
- Full touch controls, rebinding, accessibility options
- Gamepad support with haptics
- Weapon attachments (optic / muzzle / magazine / grip)
- Positional convolution reverb (indoor vs street)
- An eighteen-mission scripted campaign (`?campaign=1`) — every mission's metric is
  wired and asserted, so none of them can dead-end (`tests/campaign.cjs`)
- **Multi-phase set-piece missions** — missions 17 and 18 ("THE BREACH", "LAST LIGHT")
  are cleared in ordered phases, and a later phase's metric cannot advance an earlier
  one (`campaign.js` → `phasesOf`, `tests/campaign.cjs`)
- **Live objective revision** — a beat can rewrite the objective a phase already handed
  out, without editing the authored mission table (`campaign.js` → `revisePhase`)
- Two-floor building interiors in the city: a slab at 3.3 m cut by a stairwell, an
  inside staircase within the controller's step limit, and loot that can only be
  reached from upstairs (`tests/world.cjs` asserts every one of those)
- Drivable vehicles with arcade handling (`vehicle.js`)
- **Authored beats inside a mission** — `BEATS` (a table keyed by mission id) fires a
  line and a live `revisePhase` the first time a phase's progress reaches it, once per
  run: THE BREACH raises its first phase to 20 down at 10 kills, LAST LIGHT cuts its
  last wait from 60 s to 45 s at 30 s (`campaign.js` → `BEATS`, `tests/campaign.cjs`)
- **A beat that changes the world** — a beat may name an enemy type (`spawn`), and the
  listener `GameBase` hands the Campaign spawns it at the player through the director:
  THE BREACH sends a brute in at 10 kills (`campaign.js` → `spawnBeatEnemy`,
  `tests/campaign.cjs`)
- **Beats on the plain missions** — five one-metric missions carry a beat of their own
  (m3, m4, m7, m13, m16): a line, a live revision of the goal, and on m3 and m16 a
  spawn (`campaign.js` → `BEATS`, `tests/campaign.cjs`)
- **A beat that swaps the metric** — LAST LIGHT's last phase stops asking for seconds
  at 30 s and asks for 12 kills instead, the new objective starting from zero
  (`campaign.js` → `BEATS`, `revisePhase`, `tests/campaign.cjs`)
- **A metric swap on a plain mission** — BREAKER (m9) is one core and one goal, so its
  beat fires ON the goal it replaces: the core is down, hold the yard for 20 kills and
  a brute is put in at the player (`campaign.js` → `BEATS`, `tests/campaign.cjs`)
- **A beat that fires on a fed metric** — SUPPLY RUN (m2) counts a cracked cache, which
  only the engine's `campaign.bump('stashes')` feeds: at 1 of 2 the cache was bait and
  the phase becomes 12 kills, also fed (`campaign.js` → `BEATS`, `tests/campaign.cjs`)
- **The other two fed metrics carry a beat** — SPEND IT WELL (m5) fires on the first
  safe-house `upgrades` bump and FIELD WORK (m10) on the second `crafts` bump; both
  swap to `kills`, which the engine feeds (`campaign.js` → `BEATS`, `tests/campaign.cjs`)
- **A beat on CLEAN SWEEP** — m14's 30 headshots are 15 headshots at the beat, which
  raises the goal to 36 and keeps what was landed: the same metric as HEADHUNTER's
  beat, with room before the goal (`campaign.js` → `BEATS`, `tests/campaign.cjs`)
- **The chain's place is in the save** — `Campaign` writes `{ index, phase, done }` to
  `cfg.campaignKey` when `persist` is on, so a reload resumes the mission it left
  instead of mission 1; the phase's count is not saved (`campaign.js` → `load`,
  `restore`, `tests/campaign.cjs`)

## Planned

- Nothing is open at the moment — the last planned line (more beats on the shipped
  missions) shipped in 1.26.4, 1.26.5 used the one revision field no beat had passed
  (`revise.metric`, on LAST LIGHT's last phase), 1.26.6 put that swap on a plain
  mission, BREAKER, where the beat fires on the goal it replaces, 1.26.7 put a beat
  on a fed metric, SUPPLY RUN's cracked cache, 1.26.8 put the chain's place in
  the save, 1.26.9 gave the other two fed metrics, `upgrades` and `crafts`,
  the same beat, and 1.26.10 gave CLEAN SWEEP a beat of its own.

## Considered and rejected

- **Web worker for chunk generation.** The generator builds three.js geometry
  directly; a worker would need a full data-serialisation rewrite. Frame-budgeted
  streaming (6 ms/frame, nearest first) removes the hitch for far less complexity.
- **InstancedMesh for props.** Static props are already merged to one draw call per
  material per chunk, which instancing cannot beat for static geometry.

## Out of scope

- **Multiplayer of any kind.** Browsers cannot listen for incoming connections, so a
  player-hosted server is impossible without a native wrapper; WebRTC would need a
  signalling service and a host-authoritative rewrite. Not planned.
- **Any backend.** No accounts, no cloud saves, no leaderboards, no telemetry. The
  whole project runs offline from static files.
