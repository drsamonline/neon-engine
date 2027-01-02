// campaign.js — a short scripted mission chain. Each mission is a single tracked
// metric plus a goal, so it works with any game that feeds the metrics in.
// Fully offline; progress lives in the save.
//
// A mission is normally ONE metric and ONE goal. A **set-piece** mission (1.25.0)
// is a short ordered list of phases instead — clear the first, then the second,
// then the third — so a scripted beat can ask for more than one thing without the
// engine growing a second kind of mission. See `phasesOf()`.

/**
 * The mission table: title, brief, metric, goal, reward.
 */
export const MISSIONS = [
  { id: 'm1', title: 'FIRST CONTACT', brief: 'Put down 8 of the infected.', metric: 'kills', goal: 8, reward: 200 },
  { id: 'm2', title: 'SUPPLY RUN', brief: 'Crack open 2 hidden caches.', metric: 'stashes', goal: 2, reward: 300 },
  { id: 'm3', title: 'CLEAR THE BLOCK', brief: 'Clear 20 more of them.', metric: 'kills', goal: 20, reward: 400 },
  { id: 'm4', title: 'HEADHUNTER', brief: 'Land 10 headshots.', metric: 'headshots', goal: 10, reward: 450 },
  { id: 'm5', title: 'SPEND IT WELL', brief: 'Buy 3 upgrades at a safe house.', metric: 'upgrades', goal: 3, reward: 500 },
  { id: 'm6', title: 'THE BIG ONE', brief: 'Take down a boss.', metric: 'bosses', goal: 1, reward: 800 },
  { id: 'm7', title: 'LAST STAND', brief: 'Survive five more minutes.', metric: 'seconds', goal: 300, reward: 900 },
  { id: 'm8', title: 'THE SWARM', brief: 'Clear a wave of 12 or more.', metric: 'hordeKills', goal: 12, reward: 1200 },
  { id: 'm9', title: 'BREAKER', brief: 'Destroy a boss core.', metric: 'cores', goal: 1, reward: 900 },
  { id: 'm10', title: 'FIELD WORK', brief: 'Craft 3 things from scrap.', metric: 'crafts', goal: 3, reward: 700 },
  { id: 'm11', title: 'THE LONG HAUL', brief: 'Survive five more minutes.', metric: 'seconds', goal: 300, reward: 1000 },
  { id: 'm12', title: 'GET OUT', brief: 'Complete an extraction.', metric: 'extractions', goal: 1, reward: 1400 },
  { id: 'm13', title: 'HOLD THE LINE', brief: 'Hold two defence waves.', metric: 'defences', goal: 2, reward: 1500 },
  { id: 'm14', title: 'CLEAN SWEEP', brief: 'Land 30 headshots.', metric: 'headshots', goal: 30, reward: 1300 },
  { id: 'm15', title: 'WRECKER', brief: 'Take down three bosses.', metric: 'bosses', goal: 3, reward: 2000 },
  { id: 'm16', title: 'LEGEND', brief: 'Survive to ten minutes and clear 100.', metric: 'kills', goal: 100, reward: 3000 },

  // ---- set-pieces: one authored beat, cleared in order -------------------
  {
    id: 'm17', title: 'THE BREACH', reward: 2500,
    brief: 'A set-piece: get in, break the thing, get out.',
    phases: [
      { brief: 'Breach the perimeter — 15 down.', metric: 'kills', goal: 15 },
      { brief: 'Destroy the core it guards.', metric: 'cores', goal: 1 },
      { brief: 'Leave with it.', metric: 'extractions', goal: 1 },
    ],
  },
  {
    id: 'm18', title: 'LAST LIGHT', reward: 3500,
    brief: 'A set-piece: hold, break their champion, then wait out the dust.',
    phases: [
      { brief: 'Hold two defence waves.', metric: 'defences', goal: 2 },
      { brief: 'Put down the champion they send.', metric: 'bosses', goal: 1 },
      { brief: 'Survive a minute while it settles.', metric: 'seconds', goal: 60 },
    ],
  },
];

// ---- authored beats -------------------------------------------------------
// A beat is a scripted moment INSIDE a mission: a line the mission says and, when
// it carries `revise`, a live rewrite of the phase the player is being measured
// against (`revisePhase`). The engine could already rewrite a live objective
// (1.25.1); until this table nothing shipped ever asked it to. A beat names the
// phase it belongs to (0-based) and fires the first time that phase's progress
// reaches `at` — once per run, so a restart replays it. `revise` may only change
// the brief, the goal or the metric, exactly as `revisePhase` accepts.
/**
 * The authored beat table, keyed by mission id: `{ phase, at, text, revise?, spawn? }`.
 *
 * `spawn` (1.26.3) names an enemy type the beat puts in the world at the player —
 * the beat changes the fight, not only the objective. The name must be a key of
 * `ENEMY_TYPES` in `ai.js`; `tests/campaign.cjs` fails on one that is not.
 *
 * Since 1.26.4 the table is not set-pieces only: five plain missions carry a beat
 * too, so a beat fires on a one-metric mission the same way. A revision must still
 * be ahead of the point that fires it (`revise.goal > at`), or the phase would close
 * the moment the beat spoke.
 *
 * Since 1.26.5 a beat may also swap the METRIC the live phase is measured by
 * (`revise.metric`). The new objective starts from zero, exactly as a phase
 * hand-off onto another metric does, and `at` is then in the OLD metric's units,
 * so `revise.goal > at` no longer means anything for that beat — the reset is what
 * keeps the phase open. LAST LIGHT (m18) is the shipped one: after 30 s of the
 * wait the dust has not settled and the last phase asks for 12 kills instead.
 *
 * Since 1.26.6 a PLAIN mission swaps the metric too — BREAKER (m9) is one metric
 * and one goal (`cores` 1), so its beat fires ON the goal it is replacing
 * (`at === goal`). That is the one shape where the beat is what keeps the phase
 * open: beats are checked before the completion loop, and the reset to zero the
 * swap does leaves the phase at 0 of 20 rather than closed at 1 of 1.
 *
 * Since 1.26.7 a beat's `at` is in a FED metric — one the campaign does not
 * accrue itself, only the engine's `campaign.bump()` feeds. SUPPLY RUN (m2) is
 * measured by `stashes` (a cracked cache, `gamebase.js`), so its beat fires on
 * the fed event and swaps to `kills`, which is fed too.
 *
 * Since 1.26.9 the other two fed metrics carry the same beat: SPEND IT WELL (m5,
 * `upgrades` — a safe-house purchase) and FIELD WORK (m10, `crafts` — a bench
 * craft). Neither is counted by the campaign; both swap to `kills`.
 *
 * Since 1.26.10 CLEAN SWEEP (m14) carries a beat at 15 of the 30 `headshots` its
 * brief asks for, raising the goal to 36 — a beat on the metric HEADHUNTER's is,
 * with room before the goal rather than a swap.
 */
export const BEATS = {
  // ---- plain missions: one beat each, the same shape as a set-piece's ----
  m4: [
    { phase: 0, at: 6, text: 'They have started keeping their heads down.',
      revise: { brief: 'They are ducking — land 14 headshots.', goal: 14 } },
  ],
  m3: [
    { phase: 0, at: 12, text: 'They are digging in around the corner.',
      revise: { brief: 'They are dug in — clear 26.', goal: 26 },
      spawn: 'runner' },
  ],
  m7: [
    { phase: 0, at: 150, text: 'Halfway — the street is not empty yet.',
      revise: { goal: 360 } },
  ],
  m13: [
    { phase: 0, at: 1, text: 'The first wave is broken — a second is already forming.',
      revise: { brief: 'Hold three defence waves.', goal: 3 } },
  ],
  m16: [
    { phase: 0, at: 60, text: 'They are sending everything they have.',
      revise: { brief: 'Survive to ten minutes and clear 120.', goal: 120 },
      spawn: 'brute' },
  ],
  // The one beat that fires ON the goal it replaces: the core is the whole
  // objective (1 of 1), so there is no "before the goal" to fire at — the beat
  // speaks as the core goes down and the phase turns into holding the yard.
  m9: [
    { phase: 0, at: 1, text: 'The core is down — and they are coming for the yard.',
      revise: { brief: 'The core is down — hold the yard, 20 down.', metric: 'kills', goal: 20 },
      spawn: 'brute' },
  ],
  // The first beat whose `at` is in a FED metric: the campaign never counts a
  // stash itself, only the engine's `campaign.bump('stashes')` on a cracked
  // cache feeds it. The cache was bait — the way out is a fight, and `kills` is
  // fed by the same engine.
  m2: [
    { phase: 0, at: 1, text: 'The cache was bait — they are on the van.',
      revise: { brief: 'The cache was bait — clear 12 on the way out.', metric: 'kills', goal: 12 } },
  ],
  // The other two FED metrics (1.26.9): `upgrades` is a safe-house purchase and
  // `crafts` is a bench craft — the campaign counts neither, only the engine's
  // `campaign.bump()` feeds them. Same shape as SUPPLY RUN: the beat fires on the
  // fed event and swaps to `kills`, which that same engine feeds.
  m5: [
    { phase: 0, at: 1, text: 'The first upgrade is in — and they have found the safe house.',
      revise: { brief: 'They found the safe house — clear 12 on the way out.', metric: 'kills', goal: 12 } },
  ],
  m10: [
    { phase: 0, at: 2, text: 'The workbench is loud — they are at the door.',
      revise: { brief: 'The workbench is loud — clear 14 at the door.', metric: 'kills', goal: 14 } },
  ],
  // CLEAN SWEEP (1.26.10) is the second beat on a metric the campaign feeds
  // itself — HEADHUNTER's `headshots` — and the first with room before its goal:
  // 15 of the 30 the brief asks for raises the goal to 36 rather than swapping
  // the metric. Same shape as HEADHUNTER's own beat, a longer walk.
  m14: [
    { phase: 0, at: 15, text: 'Half of them are down — the rest are not stopping.',
      revise: { brief: 'They are not stopping — land 36 headshots.', goal: 36 } },
  ],
  // ---- the set-pieces ----
  m17: [
    { phase: 0, at: 10, text: 'They are pulling back to the core.',
      revise: { brief: 'They are digging in around the core — 20 down.', goal: 20 },
      spawn: 'brute' },
  ],
  m18: [
    { phase: 2, at: 30, text: 'The dust is settling — and they are coming for the last of it.',
      revise: { brief: 'The dust has not settled — put down 12.', metric: 'kills', goal: 12 } },
  ],
};

/**
 * The listener `GameBase` hands the Campaign (1.26.3): a beat that names an enemy
 * type spawns it at the player, through the director — the one thing that spawns
 * enemies. A beat with no `spawn` is a line and nothing more, and an absent
 * director or a malformed event is refused rather than thrown.
 */
export function spawnBeatEnemy(e, director, pos) {
  if (!e || !e.spawn || !director || typeof director.spawnAt !== 'function') return null;
  return director.spawnAt(e.spawn, pos);
}

// A mission's ordered phases. A plain mission is one implicit phase, so every
// caller reads the same shape and there is no second code path to forget.
/**
 * The phases of a mission, or a single phase built from its own fields.
 */
export function phasesOf(m) {
  if (m && Array.isArray(m.phases) && m.phases.length) return m.phases;
  return [{ brief: m.brief, metric: m.metric, goal: m.goal }];
}

// The metrics a mission can be measured by that the campaign advances ITSELF:
// `update(dt)` accrues them, so nothing outside has to feed them. Every other
// metric in MISSIONS must be fed by a `campaign.bump('<metric>')` in the engine,
// and `tests/campaign.cjs` fails if one is not — see CHANGELOG 1.24.3.
// A set-piece's phase metrics are in here too, so an unwired phase fails the
// same guard a plain mission does.
/**
 * Metrics measured in seconds rather than counted.
 */
export const TIME_METRICS = ['seconds'];
/**
 * Every metric any mission phase asks for.
 */
export const MISSION_METRICS = [...new Set(MISSIONS.flatMap((m) => phasesOf(m).map((p) => p.metric)))];

/**
 * Mission progress: what is done, what is active, what pays out.
 */
export class Campaign {
  constructor(hooks = {}) {
    this.hud = hooks.hud; this.audio = hooks.audio; this.music = hooks.music;
    this.onReward = hooks.onReward || null;
    // The mission list is overridable so a test can exercise a shape the shipped
    // chain does not happen to contain (e.g. two consecutive phases on one metric).
    this.missions = Array.isArray(hooks.missions) && hooks.missions.length ? hooks.missions : MISSIONS;
    // The pause between one mission clearing and the next one's banner. 2.2 s
    // in play; tests set it to 0 so eighteen missions do not cost 40 seconds.
    this.stepDelay = hooks.stepDelay === undefined ? 2200 : hooks.stepDelay;
    this.index = 0;
    this.phase = 0;
    this.progress = 0;
    this.active = false;
    this.done = false;
    this.timer = 0;
    this._pending = null;
    // Live revisions of the current phase, keyed `index:phase` (1.26.0). They are
    // an OVERLAY, not an edit: the authored mission table is never mutated, so a
    // beat that fires in one run cannot rewrite the objective the next run starts
    // from. `start()` clears it, which is what makes a restart clean.
    this._revised = new Map();
    // Authored beats (1.26.2). `hooks.beats` overrides the table for a test the way
    // `hooks.missions` overrides the chain; `hooks.onBeat` hears every beat that fires.
    this.beats = hooks.beats && typeof hooks.beats === 'object' ? hooks.beats : BEATS;
    this.onBeat = hooks.onBeat || null;
    // Beats already fired this run, keyed `index:phase:beat`. `start()` clears it,
    // so a restart replays the beat instead of inheriting a spent one.
    this._fired = new Set();
    // The save (1.26.8). `key` is the storage slot; no key, no save. `storage`
    // is injectable so a test does not need a browser, and defaults to
    // localStorage where there is one.
    this.key = hooks.key || null;
    this.storage = hooks.storage !== undefined ? hooks.storage
      : (typeof localStorage !== 'undefined' ? localStorage : null);
  }

  get current() { return this.missions[this.index] || null; }

  /* The phase the player is being measured against right now — the authored one,
     with any live revision applied on top. */
  get currentPhase() {
    const m = this.current;
    if (!m) return null;
    const p = phasesOf(m)[this.phase] || null;
    if (!p) return null;
    const r = this._revised.get(this._phaseKey());
    return r ? { ...p, ...r } : p;
  }

  /* One live phase, one overlay entry. */
  _phaseKey() { return `${this.index}:${this.phase}`; }

  start(index = 0, phase = 0) {
    this._clearPending();
    this._revised.clear();
    this._fired.clear();
    this.index = Math.max(0, Math.min(this.missions.length - 1, index));
    this.active = true; this.done = false;
    this._enter(phase);
    this._save();
  }

  /* A pending hand-off belongs to the run that scheduled it. Restarting the
     campaign inside the 2.2 s gap used to let the stale timer fire and reset the
     NEW mission's progress to zero, silently. */
  _clearPending() {
    if (this._pending !== null) { clearTimeout(this._pending); this._pending = null; }
  }

  /* "MISSION 17/18 — THE BREACH" plus the phase, only when there is more than one. */
  _label(m) {
    const phases = phasesOf(m);
    const head = `MISSION ${this.index + 1}/${this.missions.length} — ${m.title}`;
    return phases.length > 1 ? `${head} · PHASE ${this.phase + 1}/${phases.length}` : head;
  }

  _enter(phase = 0) {
    const m = this.current;
    if (!m) { this._finish(); return; }
    const phases = phasesOf(m);
    this.phase = Math.max(0, Math.min(phases.length - 1, phase));
    this.progress = 0; this.timer = 0;
    if (this.hud) {
      this.hud.banner(m.title, m.brief);
      this.hud.setObjective(this._label(m), this.currentPhase.brief);
    }
    if (this.audio) this.audio.warn();
  }

  /* the game feeds these in */
  bump(metric, n = 1) {
    if (!this.active || this.done) return;
    const p = this.currentPhase;
    if (p && p.metric === metric) this.progress += n;
  }

  update(dt) {
    if (!this.active || this.done) return;
    const m = this.current; if (!m) return;
    const phases = phasesOf(m);
    let p = this.currentPhase;
    if (p.metric === 'seconds') this.progress += dt;

    // A beat fires the moment the phase's progress reaches it — before the
    // completion loop, so a beat that raises the goal stops the phase closing on
    // the goal it just replaced. `p` is re-read: a revision may have changed it.
    this._fireBeats();
    p = this.currentPhase;

    if (this.hud) this.hud.setObjective(this._label(m), `${p.brief}   (${this._progressText(p)})`);

    // A phase may be over-satisfied by one big frame (or by a bump of 99), and a
    // set-piece has several phases, so this is a loop and not an `if`.
    while (this.active && !this.done && p && this.progress >= p.goal) {
      const isLastPhase = this.phase >= phases.length - 1;

      if (!isLastPhase) {
        // Carry the surplus into the next phase ONLY when it is measured by the
        // same metric; otherwise those events belong to the phase just closed and
        // counting them again would let a "kill 10, then land 5 headshots"
        // set-piece be satisfied by ten headshot kills.
        const overflow = this.progress - p.goal;
        const closedMetric = p.metric;
        this.phase++;
        this._save();
        p = this.currentPhase;
        this.progress = p.metric === closedMetric ? Math.max(0, overflow) : 0;
        if (this.hud) {
          this.hud.banner(`PHASE ${this.phase + 1}/${phases.length}`, p.brief);
          this.hud.setObjective(this._label(m), p.brief);
        }
        if (this.audio) this.audio.warn();
        continue;
      }

      // mission complete
      if (this.onReward) this.onReward(m.reward);
      if (this.hud) this.hud.banner('MISSION COMPLETE', `+${m.reward} coins`);
      if (this.music) this.music.sting('win');
      this.index++;
      this._save();
      if (this.index >= this.missions.length) { this._finish(); return; }
      this._clearPending();
      this._pending = setTimeout(() => {
        this._pending = null;
        if (this.active && !this.done) this._enter();
      }, this.stepDelay);
      return;
    }
  }

  /* The count the HUD shows for a phase. One formatter, so `update()` and a live
     revision can never print two different readings of the same progress. */
  _progressText(p) {
    return p.metric === 'seconds'
      ? `${Math.floor(this.progress)}s / ${p.goal}s`
      : `${Math.min(Math.floor(this.progress), p.goal)} / ${p.goal}`;
  }

  /* Fire every authored beat the live phase has reached, once. Called from
     update() BEFORE the completion loop: a beat that raises the goal must be able
     to stop the phase closing on the goal it just replaced. Nothing fires in the
     hand-off gap, when no phase has been handed out yet. */
  _fireBeats() {
    if (!this.active || this.done || this._pending !== null) return;
    const m = this.current; if (!m) return;
    const list = this.beats && Array.isArray(this.beats[m.id]) ? this.beats[m.id] : [];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b || b.phase !== this.phase) continue;
      const key = `${this.index}:${this.phase}:${i}`;
      if (this._fired.has(key)) continue;
      if (!(this.progress >= b.at)) continue;
      this._fired.add(key);
      if (b.revise) this.revisePhase(b.revise);
      if (b.text && this.hud && this.hud.notify) this.hud.notify(b.text);
      if (this.onBeat) {
        this.onBeat({ mission: m, missionIndex: this.index, phase: this.phase, index: i,
          text: b.text || '', revise: b.revise || null, spawn: b.spawn || null });
      }
    }
  }

  /**
   * A live beat rewrites the objective the player is ALREADY being measured
   * against (1.26.0) — "hold the line" becomes "get to the van" without waiting
   * for the next phase.
   *
   * `revisePhase({ brief, metric, goal })` changes only the fields it is given
   * and files them as an overlay on the current phase, so the HUD, `currentPhase`
   * and the mission table keep reading one object and the authored table is never
   * mutated. Returns `true` when a revision was applied.
   *
   * Progress follows the same rule as a phase hand-off: a change of METRIC starts
   * the new objective from zero, because events already counted were counted for
   * the objective that asked for them; a change of GOAL alone keeps progress, so
   * tightening a goal cannot be dodged by having already made progress.
   *
   * It refuses, changing nothing, when there is no live phase to revise (not
   * started, finished, or inside the hand-off gap), and when a field is invalid
   * (`goal` must be a positive finite number, `brief`/`metric` non-empty strings).
   * Completion is left to `update()`, so a revision that is already met still
   * pays out through the one path that pays out.
   */
  revisePhase(patch = {}) {
    if (!this.active || this.done) return false;
    if (this._pending !== null) return false;
    const m = this.current;
    if (!m || !phasesOf(m)[this.phase]) return false;
    if (!patch || typeof patch !== 'object') return false;

    const next = {};
    if (patch.brief !== undefined) {
      if (typeof patch.brief !== 'string' || !patch.brief.trim()) return false;
      next.brief = patch.brief;
    }
    if (patch.goal !== undefined) {
      if (typeof patch.goal !== 'number' || !Number.isFinite(patch.goal) || patch.goal <= 0) return false;
      next.goal = patch.goal;
    }
    if (patch.metric !== undefined) {
      if (typeof patch.metric !== 'string' || !patch.metric.trim()) return false;
      next.metric = patch.metric;
    }
    if (!Object.keys(next).length) return false;

    const key = this._phaseKey();
    const metricChanged = next.metric !== undefined && next.metric !== this.currentPhase.metric;
    this._revised.set(key, { ...(this._revised.get(key) || {}), ...next });
    if (metricChanged) this.progress = 0;
    if (this.hud) {
      const p = this.currentPhase;
      this.hud.setObjective(this._label(m), `${p.brief}   (${this._progressText(p)})`);
    }
    return true;
  }

  /* ---- the save (1.26.8) ------------------------------------------------
     What is saved is the chain's PLACE — `index`, `phase` and whether the
     chain is complete — and not a phase's count. The counts are events of a
     run (kills, seconds); resuming with half of them counted would credit
     events to an objective the player was not on when they happened, and the
     live revision overlay and the fired beats are per-run for the same reason.
     A resumed phase starts at zero with its authored brief. */
  _save() {
    if (!this.key || !this.storage) return false;
    try {
      this.storage.setItem(this.key, JSON.stringify({
        index: this.done ? this.missions.length : this.index,
        phase: this.done ? 0 : this.phase,
        done: !!this.done,
      }));
      return true;
    } catch (_) { return false; }
  }

  /**
   * The place in the chain a previous run saved, or null.
   *
   * `{ index, phase, done }`. A missing slot, a slot that is not JSON, an
   * index outside the chain and a phase outside its mission all answer null:
   * a save that cannot be read is not a place to start from, so the chain
   * starts at mission 1 rather than throwing in the boot.
   */
  load() {
    if (!this.key || !this.storage) return null;
    try {
      const d = JSON.parse(this.storage.getItem(this.key) || 'null');
      if (!d || typeof d !== 'object') return null;
      if (d.done === true) return { index: this.missions.length, phase: 0, done: true };
      const index = Number.isInteger(d.index) ? d.index : -1;
      const phase = Number.isInteger(d.phase) ? d.phase : 0;
      if (index < 0 || index >= this.missions.length) return null;
      if (phase < 0 || phase >= phasesOf(this.missions[index]).length) return null;
      return { index, phase, done: false };
    } catch (_) { return null; }
  }

  /**
   * Pick the chain up where the save left it. Returns true when there was a
   * save to read. `start()` still does the starting — it is handed `index` and
   * `phase` — so the boot keeps one path into a mission. A saved complete
   * chain restores as complete (`done`), which is why the boot does not start
   * it again.
   */
  restore() {
    const d = this.load();
    if (!d) return false;
    this.index = d.index;
    this.phase = d.phase;
    if (d.done) {
      this.done = true; this.active = false;
      if (this.hud) this.hud.setObjective('CAMPAIGN COMPLETE', 'free roam');
      return true;
    }
    this.done = false;
    return true;
  }

  _finish() {
    this._clearPending();
    this.done = true; this.active = false;
    this._save();
    if (this.hud) { this.hud.banner('CAMPAIGN COMPLETE', 'you cleared every mission'); this.hud.setObjective('CAMPAIGN COMPLETE', 'free roam'); }
    if (this.music) this.music.sting('win');
  }
}
