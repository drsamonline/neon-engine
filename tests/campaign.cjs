// tests/campaign.cjs — the campaign's gate: every mission can actually be finished.
//
// No browser, no network, no game boot — a second and a half.
//
// Why it exists. The campaign ships enabled by default (`example/game.js` →
// `campaign: true`) and it is eighteen missions long. Mission 12, "GET OUT", is
// measured by `extractions` — and nothing in the engine ever fed that metric.
// `modes.js` completed an extraction, paid the bonus and printed "EXTRACTED",
// and the campaign never heard about it, so the chain dead-ended at 12 of 16
// for anyone who played it, permanently, with no error and nothing to read.
// Sixteen missions were there; twelve were reachable.
//
// The repair is one line in `modes.js`. This file is what keeps it repaired:
//   * every metric a mission is measured by is either accrued by the campaign
//     itself (TIME_METRICS) or fed by a `campaign.bump('<metric>')` in a module
//     the engine actually loads — checked by reading the source, so adding a
//     mission with an unwired metric fails here instead of in someone's game;
//   * all eighteen missions can be walked to the end, in order, for the right
//     reward, and the campaign then reports itself complete;
//   * a SET-PIECE mission (1.25.0) is cleared phase by phase, in order: a later
//     phase's metric cannot advance an earlier one, the first phase does not
//     complete the mission, and surplus carries only within one metric;
//   * a metric that is not the current mission's does nothing;
//   * restarting inside the hand-off gap does not silently reset the new run.
//
// Run: node tests/campaign.cjs

'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
let pass = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { pass++; return; }
  failures.push(name + (detail ? ' — ' + detail : ''));
}
function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
const flush = (ms = 5) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const mod = await import(path.join(ROOT, 'campaign.js'));
  const { MISSIONS, TIME_METRICS, MISSION_METRICS, phasesOf, Campaign } = mod;

  // ---- 1. the wiring guard: a mission's metric must be reachable ----------
  ok('campaign.js exports its missions', Array.isArray(MISSIONS) && MISSIONS.length > 0);
  ok('the campaign is longer than the eight missions the README used to claim',
    MISSIONS.length >= 12, `MISSIONS.length is ${MISSIONS.length}`);
  ok('phasesOf() reads a plain mission as exactly one phase',
    phasesOf(MISSIONS[0]).length === 1 && phasesOf(MISSIONS[0])[0].metric === MISSIONS[0].metric,
    'a plain mission must not need a `phases` array to be readable');
  const setPieces = MISSIONS.filter((m) => Array.isArray(m.phases) && m.phases.length > 1);
  ok('the chain ships authored set-pieces (the roadmap\'s open item)', setPieces.length >= 2,
    `${setPieces.length} set-piece mission(s) — the roadmap named "a longer campaign with authored set-pieces"`);
  ok('every set-piece phase declares a metric, a goal and a brief',
    setPieces.every((m) => m.phases.every((p) => p.metric && p.goal > 0 && p.brief)),
    'a phase with no metric can never complete, and one with no goal would complete instantly');

  // Only modules the engine loads can feed a metric. gamebase.js is the entry
  // module and imports both of these (asserted below), so a bump in either is
  // live code, not a function nobody calls.
  const FEED_SOURCES = ['gamebase.js', 'modes.js'];
  const feedText = FEED_SOURCES.map(read).join('\n');
  const baseText = read('gamebase.js');

  ok('modes.js is installed by the engine, so a bump there runs',
    /import\s*\{[^}]*installModes[^}]*\}\s*from\s*'\.\/modes\.js'/.test(baseText)
    && /installModes\(\s*GameBase\s*\)/.test(baseText),
    'gamebase.js no longer imports and calls installModes — a bump in modes.js would be dead code');

  const timeMetrics = new Set(TIME_METRICS || []);
  for (const metric of MISSION_METRICS) {
    if (timeMetrics.has(metric)) {
      ok(`metric "${metric}" is accrued by the campaign itself`, true);
      continue;
    }
    ok(`metric "${metric}" is fed by the engine (campaign.bump('${metric}'))`,
      feedText.includes(`campaign.bump('${metric}')`),
      `no campaign.bump('${metric}') in ${FEED_SOURCES.join(' or ')} — a mission measured by ` +
      `"${metric}" can never complete, so the chain dead-ends there. This is exactly how ` +
      `mission 12 "GET OUT" was unreachable.`);
  }

  // Named, so the regression this file was written for reads as itself.
  ok('an extraction feeds the campaign (mission 12 "GET OUT")',
    read('modes.js').includes("campaign.bump('extractions')"),
    'modes.js completes an extraction without telling the campaign');

  // ---- 2. all eighteen missions walk to the end, phase by phase ----------
  const rewards = [];
  const campaign = new Campaign({ stepDelay: 0, onReward: (r) => rewards.push(r) });
  ok('the campaign is not running before start()', campaign.active === false);

  campaign.start();
  ok('start() activates the campaign at mission 1', campaign.active === true && campaign.index === 0);

  // A metric that is not this mission's does nothing — no accidental progress.
  const other = MISSION_METRICS.find((m) => m !== MISSIONS[0].metric);
  campaign.bump(other, 99);
  ok(`bumping "${other}" does not advance "${MISSIONS[0].metric}"`, campaign.progress === 0,
    `progress became ${campaign.progress} on a metric the current mission does not use`);

  const expectedRewards = [];
  for (let i = 0; i < MISSIONS.length; i++) {
    const m = MISSIONS[i];
    ok(`mission ${i + 1} "${m.title}" is the one the campaign is on`, campaign.current && campaign.current.id === m.id,
      `the campaign is on ${campaign.current && campaign.current.id}`);
    // A set-piece is cleared one phase at a time; a plain mission is one phase.
    const phases = phasesOf(m);
    for (let pi = 0; pi < phases.length; pi++) {
      ok(`mission ${i + 1} "${m.title}" is on phase ${pi + 1}/${phases.length}`,
        campaign.phase === pi, `phase is ${campaign.phase}`);
      // The engine checks the goal in update(), not in bump(), so a frame is what
      // turns a reached goal into a completed mission — exactly as in play. A beat
      // (BEATS) may rewrite the live goal partway through the phase, so the walk
      // reads the phase the campaign is measuring and keeps feeding it until it
      // closes; the bound makes a phase that never closes fail here, not loop.
      for (let guard = 0; guard < 5 && campaign.phase === pi && campaign.current
        && campaign.current.id === m.id; guard++) {
        const live = campaign.currentPhase;
        const need = Math.max(0, live.goal - campaign.progress);
        if (timeMetrics.has(live.metric)) campaign.update(need);
        else { campaign.bump(live.metric, need); campaign.update(0); }
      }
    }
    expectedRewards.push(m.reward);
    // The mission cleared and the hand-off is scheduled; let it run.
    if (i < MISSIONS.length - 1) await flush();
  }

  ok('every mission paid its reward, in order',
    JSON.stringify(rewards) === JSON.stringify(expectedRewards),
    `got ${JSON.stringify(rewards)}`);
  ok('the campaign reports itself complete after the last mission',
    campaign.done === true && campaign.active === false);
  ok('a completed campaign takes no more progress',
    (() => { const before = campaign.progress; campaign.bump('kills', 50); campaign.update(60); return campaign.progress === before; })(),
    'the campaign kept counting after it was finished');

  // ---- 3. progress cannot leak across a mission boundary ----------------
  const c2 = new Campaign({ stepDelay: 0 });
  c2.start();
  c2.bump(MISSIONS[0].metric, MISSIONS[0].goal - 1);
  c2.update(0);
  await flush();
  ok('a mission one short of its goal does not hand off', c2.index === 0,
    `advanced to index ${c2.index} before reaching the goal`);
  c2.bump(MISSIONS[0].metric, 1);
  c2.update(0);
  await flush();
  ok('the mission that reaches its goal hands off exactly once', c2.index === 1,
    `index is ${c2.index}`);
  ok('the next mission starts from zero progress', c2.progress === 0,
    `progress carried over as ${c2.progress}`);

  // ---- 4. a restart inside the hand-off gap does not wipe the new run ----
  const c3 = new Campaign({ stepDelay: 40 });
  c3.start();
  c3.bump(MISSIONS[0].metric, MISSIONS[0].goal);
  c3.update(0);                                    // clears mission 1, timer pending
  ok('the hand-off is pending', c3._pending !== null);
  c3.start();                                       // the player restarts
  c3.bump(MISSIONS[0].metric, 3);                   // and earns 3 of the new run
  await flush(120);                                 // the stale timer's moment passes
  ok('a restart clears the pending hand-off', c3._pending === null);
  ok('a stale hand-off does not reset the new run\'s progress', c3.progress === 3,
    `progress is ${c3.progress} — the old timer fired into the new run`);

  // ---- 5. a set-piece is cleared phase by phase, in order ----------------
  // Missions 17 and 18 are the shipped set-pieces. They are found by shape, not
  // by index, so re-ordering the chain cannot make this section test nothing.
  const spIndex = MISSIONS.findIndex((m) => Array.isArray(m.phases) && m.phases.length > 1);
  ok('the chain has a set-piece to test', spIndex >= 0);
  const sp = MISSIONS[spIndex];
  const spPhases = phasesOf(sp);

  const lines = [];
  const hud = {
    banner(t, s) { lines.push('BANNER ' + t + ' — ' + s); },
    setObjective(t, s) { lines.push('OBJ ' + t + ' — ' + s); },
  };
  const c4 = new Campaign({ stepDelay: 0, hud });
  const c4rewards = [];
  c4.onReward = (r) => c4rewards.push(r);
  c4.start(spIndex);
  ok('starting a set-piece puts the player on its first phase',
    c4.current.id === sp.id && c4.phase === 0);
  ok('the objective line names the phase',
    lines.some((l) => l.startsWith('OBJ ') && l.includes(`PHASE 1/${spPhases.length}`)),
    'no objective carried "PHASE 1/' + spPhases.length + '"');

  // A metric belonging to a LATER phase must not move the current one.
  const later = spPhases.slice(1).map((p) => p.metric).filter((m) => m !== spPhases[0].metric);
  if (later.length) {
    c4.bump(later[0], 99);
    ok(`bumping "${later[0]}" (a later phase) does not advance phase 1 of "${sp.title}"`,
      c4.progress === 0, `progress became ${c4.progress}`);
  }

  // Clearing phase 1 must not complete the mission, and must not pay its reward.
  const p1 = spPhases[0];
  // The first phase may carry a beat that rewrites its goal (m17's does), so drive
  // the LIVE phase until it closes rather than the authored one.
  for (let guard = 0; guard < 5 && c4.phase === 0 && c4.current && c4.current.id === sp.id; guard++) {
    const live = c4.currentPhase;
    const need = Math.max(0, live.goal - c4.progress);
    if (timeMetrics.has(live.metric)) c4.update(need); else { c4.bump(live.metric, need); c4.update(0); }
  }
  ok('clearing the first phase does not complete a set-piece',
    c4.current && c4.current.id === sp.id && c4.index === spIndex,
    `the campaign moved to index ${c4.index}`);
  ok('clearing the first phase pays nothing yet', c4rewards.length === 0,
    `reward(s) paid: ${JSON.stringify(c4rewards)}`);
  ok('clearing the first phase advances to phase 2', c4.phase === 1, `phase is ${c4.phase}`);
  ok('phase 2 starts from zero when it is measured by a different metric',
    spPhases[1].metric === p1.metric ? true : c4.progress === 0,
    `progress carried over as ${c4.progress} into a phase that does not count it`);

  // Walk the rest of the set-piece to the end; the reward is paid exactly once.
  for (let pi = 1; pi < spPhases.length; pi++) {
    for (let guard = 0; guard < 5 && c4.phase === pi && c4.current && c4.current.id === sp.id; guard++) {
      const live = c4.currentPhase;
      const need = Math.max(0, live.goal - c4.progress);
      if (timeMetrics.has(live.metric)) c4.update(need); else { c4.bump(live.metric, need); c4.update(0); }
    }
    await flush();
  }
  ok('the set-piece pays its reward exactly once when its last phase clears',
    JSON.stringify(c4rewards) === JSON.stringify([sp.reward]), `got ${JSON.stringify(c4rewards)}`);

  // Surplus carries only within one metric. Two synthetic chains, so the rule is
  // tested rather than assumed from whatever the shipped content happens to be.
  const sameMetric = new Campaign({
    stepDelay: 0,
    missions: [{ id: 'x', title: 'X', brief: 'x', reward: 1, phases: [
      { brief: 'a', metric: 'kills', goal: 10 },
      { brief: 'b', metric: 'kills', goal: 10 },
    ] }],
  });
  sameMetric.start();
  sameMetric.bump('kills', 12);
  sameMetric.update(0);
  ok('surplus carries into a next phase measured by the same metric',
    sameMetric.phase === 1 && sameMetric.progress === 2,
    `phase ${sameMetric.phase}, progress ${sameMetric.progress} (expected 1 and 2)`);

  const crossMetric = new Campaign({
    stepDelay: 0,
    missions: [{ id: 'y', title: 'Y', brief: 'y', reward: 1, phases: [
      { brief: 'a', metric: 'kills', goal: 10 },
      { brief: 'b', metric: 'headshots', goal: 5 },
    ] }],
  });
  crossMetric.start();
  crossMetric.bump('kills', 12);
  crossMetric.update(0);
  ok('surplus does NOT carry into a phase measured by another metric',
    crossMetric.phase === 1 && crossMetric.progress === 0,
    `phase ${crossMetric.phase}, progress ${crossMetric.progress} (expected 1 and 0)`);

  // ---- 6. a live beat rewrites the objective already handed out (1.26.0) ----
  // The seam the roadmap named: an authored beat inside a mission. The property
  // under test is that a revision changes what the player is measured against
  // NOW, and does it without editing the authored mission table.
  const seen = [];
  const hudStub = {
    banner: () => {},
    setObjective: (label, line) => seen.push({ label, line }),
  };
  const beat = new Campaign({
    stepDelay: 0, hud: hudStub,
    missions: [{ id: 'b', title: 'BEAT', brief: 'b', reward: 10, phases: [
      { brief: 'hold the line', metric: 'kills', goal: 10 },
      { brief: 'get out', metric: 'extractions', goal: 1 },
    ] }],
  });
  const authoredBefore = JSON.stringify(beat.missions);

  ok('revisePhase() refuses before the campaign has started', beat.revisePhase({ goal: 3 }) === false,
    'a revision with no live phase must not be filed');
  beat.start();
  beat.bump('kills', 4);
  beat.update(0);

  const revised = beat.revisePhase({ brief: 'reach the van', goal: 6 });
  ok('revisePhase() applies a brief + goal change to the live phase', revised === true,
    'revisePhase returned false on a live phase');
  ok('the player now reads the revised brief', beat.currentPhase.brief === 'reach the van',
    `currentPhase.brief is ${beat.currentPhase.brief}`);
  ok('a goal-only revision keeps the progress already made', beat.progress === 4,
    `progress reset to ${beat.progress} by a revision that did not change the metric`);
  ok('the HUD is repainted with the revised brief immediately',
    seen.length > 0 && seen[seen.length - 1].line.startsWith('reach the van'),
    `last objective line: ${seen.length ? seen[seen.length - 1].line : '(none)'}`);
  ok('a revision does NOT edit the authored mission table',
    JSON.stringify(beat.missions) === authoredBefore,
    'the shipped/content table was mutated, so the next run would start from the revised text');

  beat.bump('kills', 2); beat.update(0);
  ok('the revised goal is what completes the phase, and it completes on update()',
    beat.phase === 1 && beat.progress === 0,
    `phase ${beat.phase}, progress ${beat.progress} (expected 1 and 0)`);

  // A change of metric starts the new objective from zero: those kills belong to
  // the objective that asked for them.
  const swap = new Campaign({ stepDelay: 0, missions: [{ id: 's', title: 'S', brief: 's', reward: 5,
    phases: [{ brief: 'a', metric: 'kills', goal: 10 }, { brief: 'b', metric: 'extractions', goal: 1 }] }] });
  swap.start();
  swap.bump('kills', 7);
  swap.revisePhase({ metric: 'headshots', goal: 3 });
  ok('a change of metric resets progress to zero', swap.progress === 0,
    `progress is ${swap.progress} after the metric changed`);
  swap.bump('kills', 5);
  ok('the old metric no longer advances the revised phase', swap.progress === 0,
    `a kill added ${swap.progress} to a headshot objective`);
  swap.bump('headshots', 3); swap.update(0);
  ok('the new metric is what advances it', swap.phase === 1,
    `phase is ${swap.phase} after 3 headshots on a goal of 3`);

  // Surplus carries only within one metric — against the metric the CLOSED phase
  // actually measured, which is the revised one when a beat rewrote it.
  const carry = new Campaign({ stepDelay: 0, missions: [{ id: 'c', title: 'C', brief: 'c', reward: 5,
    phases: [{ brief: 'a', metric: 'kills', goal: 10 }, { brief: 'b', metric: 'kills', goal: 10 }] }] });
  carry.start();
  carry.revisePhase({ metric: 'headshots' });
  carry.bump('headshots', 12); carry.update(0);
  ok('surplus does not carry into a phase measured by the metric the revision replaced',
    carry.phase === 1 && carry.progress === 0,
    `phase ${carry.phase}, progress ${carry.progress} (expected 1 and 0 — those were headshots, not kills)`);

  // Invalid input is refused and changes nothing.
  const bad = new Campaign({ stepDelay: 0, missions: [{ id: 'z', title: 'Z', brief: 'z', reward: 1,
    metric: 'kills', goal: 10 }] });
  bad.start();
  bad.bump('kills', 2);
  const badResults = [
    bad.revisePhase({ goal: 0 }), bad.revisePhase({ goal: -4 }), bad.revisePhase({ goal: NaN }),
    bad.revisePhase({ goal: '5' }), bad.revisePhase({ brief: '   ' }), bad.revisePhase({ metric: '' }),
    bad.revisePhase({}), bad.revisePhase(),
  ];
  ok('every invalid revision is refused', badResults.every((r) => r === false),
    `results ${JSON.stringify(badResults)}`);
  ok('a refused revision leaves the phase and the progress untouched',
    bad.currentPhase.goal === 10 && bad.currentPhase.metric === 'kills' && bad.progress === 2,
    `goal ${bad.currentPhase.goal}, metric ${bad.currentPhase.metric}, progress ${bad.progress}`);

  // A revision is per run: restarting drops it, and a finished campaign refuses one.
  bad.revisePhase({ brief: 'still here' });
  bad.start();
  ok('a restart drops the revision, so the next run starts from the authored brief',
    bad.currentPhase.brief === 'z', `brief after restart is ${bad.currentPhase.brief}`);

  // No revision is accepted during the hand-off gap, when the next mission has not
  // been handed out yet.
  const gap = new Campaign({ stepDelay: 40, missions: [
    { id: 'g1', title: 'G1', brief: 'g1', reward: 1, metric: 'kills', goal: 1 },
    { id: 'g2', title: 'G2', brief: 'g2', reward: 1, metric: 'kills', goal: 1 },
  ] });
  gap.start();
  gap.bump('kills', 1); gap.update(0);
  ok('a revision is refused inside the hand-off gap',
    gap.index === 1 && gap.revisePhase({ brief: 'too early' }) === false,
    `index ${gap.index}, revisePhase returned ${gap.revisePhase({ brief: 'x' })}`);
  await flush(60);
  ok('the next mission starts from its authored brief', gap.currentPhase.brief === 'g2',
    `brief is ${gap.currentPhase.brief}`);

  const finished = new Campaign({ stepDelay: 0, missions: [
    { id: 'f', title: 'F', brief: 'f', reward: 1, metric: 'kills', goal: 1 }] });
  finished.start(); finished.bump('kills', 1); finished.update(0); await flush();
  ok('a finished campaign refuses a revision', finished.done && finished.revisePhase({ goal: 5 }) === false,
    `done ${finished.done}`);

  // ---- 7. authored beats: the content the roadmap asked for (1.26.2) -------
  // The engine could already rewrite a live objective (revisePhase, 1.25.1) and
  // nothing shipped ever asked it to. BEATS is that content: a beat names its
  // mission, the phase it belongs to, the progress that fires it, the line it
  // says and the revision it files.
  const { BEATS } = mod;
  ok('campaign.js exports an authored beat table',
    !!BEATS && typeof BEATS === 'object' && Object.keys(BEATS).length > 0,
    'BEATS is missing or empty — the roadmap\'s Planned line is still open');

  const beatRows = Object.keys(BEATS).flatMap((id) => (BEATS[id] || []).map((b) => ({ id, b })));
  // A revision that changes the METRIC is measured in different units from `at`
  // (which counted the OLD metric), so the ahead-of-`at` rule does not apply to it:
  // the reset of progress to zero is what keeps that phase open.
  const revisesMetric = (id, b) => {
    const ph = phasesOf(MISSIONS.find((m) => m.id === id))[b.phase];
    return !!(b.revise && b.revise.metric !== undefined && b.revise.metric !== ph.metric);
  };
  ok('every beat names a mission in the shipped chain',
    Object.keys(BEATS).every((id) => MISSIONS.some((m) => m.id === id)),
    `unknown mission id in BEATS: ${Object.keys(BEATS).filter((id) => !MISSIONS.some((m) => m.id === id)).join(', ')}`);
  ok('every beat names a phase that exists and fires inside that phase\'s goal',
    beatRows.every(({ id, b }) => {
      const m = MISSIONS.find((x) => x.id === id);
      const ph = phasesOf(m)[b.phase];
      if (!ph) return false;
      // A beat that swaps the metric is measured in the OLD metric's units, and
      // the swap resets progress, so it may fire ON the goal it replaces (at ===
      // goal) — BREAKER's one core is the whole phase. Past the goal is still
      // unreachable: the phase closes before the beat can speak.
      const inside = revisesMetric(id, b) ? b.at <= ph.goal : b.at < ph.goal;
      return Number.isFinite(b.at) && b.at > 0 && inside
        && typeof b.text === 'string' && b.text.trim().length > 0;
    }),
    'a beat with no live phase, an unreachable `at`, or no line to say can never fire');
  ok('every beat revision is one revisePhase accepts, on a wired metric',
    beatRows.every(({ b }) => !b.revise || (
      Object.keys(b.revise).length > 0
      && (b.revise.metric === undefined || MISSION_METRICS.includes(b.revise.metric))
      && (b.revise.goal === undefined || (Number.isFinite(b.revise.goal) && b.revise.goal > 0))
      && (b.revise.brief === undefined || (typeof b.revise.brief === 'string' && b.revise.brief.trim())))),
    'a beat revision that revisePhase would refuse, or a metric nothing feeds, is content that does nothing');
  ok('a shipped set-piece carries a beat',
    setPieces.some((m) => Array.isArray(BEATS[m.id]) && BEATS[m.id].length > 0),
    'the table names no set-piece mission — the content is not wired to the shipped chain');

  // Firing: once, at the moment progress reaches it, with the revision applied.
  const fired = [];
  const notes = [];
  const beatHud = { banner: () => {}, setObjective: () => {}, notify: (t) => notes.push(t) };
  const beatCampaign = new Campaign({
    stepDelay: 0, hud: beatHud, onBeat: (e) => fired.push(e),
    beats: { bm: [{ phase: 0, at: 4, text: 'they are falling back', revise: { brief: 'hold the yard', goal: 8 } }] },
    missions: [{ id: 'bm', title: 'BM', brief: 'bm', reward: 5, metric: 'kills', goal: 6 }],
  });
  beatCampaign.start();
  beatCampaign.bump('kills', 3); beatCampaign.update(0);
  ok('a beat does not fire before its progress is reached',
    fired.length === 0 && beatCampaign.currentPhase.goal === 6,
    `fired ${fired.length}, goal ${beatCampaign.currentPhase.goal}`);

  beatCampaign.bump('kills', 1); beatCampaign.update(0);
  ok('the beat fires the moment the phase reaches it',
    fired.length === 1 && fired[0].text === 'they are falling back'
      && fired[0].mission.id === 'bm' && fired[0].phase === 0,
    `fired ${fired.length}: ${JSON.stringify(fired.map((f) => f.text))}`);
  ok('the beat says its line through the HUD',
    notes.length === 1 && notes[0] === 'they are falling back',
    `hud notifications: ${JSON.stringify(notes)}`);
  ok('the beat files its revision on the live phase',
    beatCampaign.currentPhase.brief === 'hold the yard' && beatCampaign.currentPhase.goal === 8,
    `brief "${beatCampaign.currentPhase.brief}", goal ${beatCampaign.currentPhase.goal}`);

  beatCampaign.bump('kills', 2); beatCampaign.update(0);
  ok('a beat that raises the goal stops the phase closing on the old goal',
    beatCampaign.phase === 0 && beatCampaign.progress === 6 && !beatCampaign.done,
    `phase ${beatCampaign.phase}, progress ${beatCampaign.progress}, done ${beatCampaign.done}`);
  ok('a beat fires exactly once, however far past it the phase goes', fired.length === 1,
    `fired ${fired.length} times`);

  beatCampaign.bump('kills', 2); beatCampaign.update(0);
  ok('the revised goal is what completes the phase', beatCampaign.done === true,
    `done ${beatCampaign.done} at ${beatCampaign.progress} kills`);

  beatCampaign.start();
  beatCampaign.bump('kills', 4); beatCampaign.update(0);
  ok('a restart replays the beat and starts from the authored goal',
    fired.length === 2 && beatCampaign.currentPhase.goal === 8,
    `fired ${fired.length}, goal ${beatCampaign.currentPhase.goal}`);

  // One bump can cross both `at` and the OLD goal in a single call. The beat must
  // still fire and its raised goal must hold the phase open — which is only true
  // because beats are checked BEFORE the completion loop.
  const jump = new Campaign({
    stepDelay: 0,
    beats: { jm: [{ phase: 0, at: 4, text: 'hold', revise: { goal: 20 } }] },
    missions: [{ id: 'jm', title: 'JM', brief: 'jm', reward: 1, metric: 'kills', goal: 6 }],
  });
  jump.start();
  jump.bump('kills', 7); jump.update(0);
  const jp = jump.currentPhase;
  ok('a beat fires when one bump jumps past the old goal, and its goal holds the phase open',
    jump.phase === 0 && !jump.done && !!jp && jp.goal === 20 && jump.progress === 7,
    `phase ${jump.phase}, done ${jump.done}, goal ${jp && jp.goal}, progress ${jump.progress}`);

  // A beat belongs to ONE phase: a beat for phase 1 is silent during phase 0.
  const lateFired = [];
  const twoPhase = new Campaign({
    stepDelay: 0, onBeat: (e) => lateFired.push(e),
    beats: { tp: [{ phase: 1, at: 1, text: 'phase two beat' }] },
    missions: [{ id: 'tp', title: 'TP', brief: 'tp', reward: 1, phases: [
      { brief: 'a', metric: 'kills', goal: 2 }, { brief: 'b', metric: 'cores', goal: 2 }] }],
  });
  twoPhase.start(); twoPhase.bump('kills', 2); twoPhase.update(0);
  ok('a beat for a later phase does not fire during the phase before it',
    lateFired.length === 0 && twoPhase.phase === 1,
    `fired ${lateFired.length} in phase ${twoPhase.phase}`);
  twoPhase.bump('cores', 1); twoPhase.update(0);
  ok('the beat fires when its own phase reaches it',
    lateFired.length === 1 && lateFired[0].phase === 1,
    `fired ${lateFired.length}`);

  // No beat fires inside the hand-off gap, when no phase has been handed out yet.
  const gapFired = [];
  const gapBeat = new Campaign({
    stepDelay: 40, onBeat: (e) => gapFired.push(e),
    beats: { g2: [{ phase: 0, at: 1, text: 'too early' }] },
    missions: [
      { id: 'g1', title: 'G1', brief: 'g1', reward: 1, metric: 'kills', goal: 1 },
      { id: 'g2', title: 'G2', brief: 'g2', reward: 1, metric: 'kills', goal: 5 },
    ],
  });
  gapBeat.start(); gapBeat.bump('kills', 1); gapBeat.update(0);
  gapBeat.update(0);
  ok('a beat does not fire inside the hand-off gap',
    gapFired.length === 0 && gapBeat.index === 1,
    `fired ${gapFired.length}, index ${gapBeat.index}`);
  await flush(60);
  gapBeat.bump('kills', 1); gapBeat.update(0);
  ok('the beat fires once its mission has actually started', gapFired.length === 1,
    `fired ${gapFired.length}`);

  // The shipped content, walked on the real chain: THE BREACH's first phase beat
  // raises its goal from 15 to 20 at 10 kills, and LAST LIGHT's last-minute beat
  // shortens the wait from 60 s to 45 s at 30 s.
  const ship = new Campaign({ stepDelay: 0 });
  ship.start(MISSIONS.findIndex((m) => m.id === 'm17'));
  ship.bump('kills', 10); ship.update(0);
  ok('THE BREACH\'s beat fires at 10 kills and raises the phase goal to 20',
    ship.phase === 0 && ship.currentPhase.goal === 20 && ship.progress === 10,
    `phase ${ship.phase}, goal ${ship.currentPhase.goal}, progress ${ship.progress}`);

  const ship2 = new Campaign({ stepDelay: 0 });
  ship2.start(MISSIONS.findIndex((m) => m.id === 'm18'));
  ship2.bump('defences', 2); ship2.update(0);
  ship2.bump('bosses', 1); ship2.update(0);
  ok('LAST LIGHT walks to its last phase', ship2.phase === 2 && ship2.currentPhase.metric === 'seconds',
    `phase ${ship2.phase}, metric ${ship2.currentPhase.metric}`);
  ship2.update(30);
  const lastLight = ship2.currentPhase;
  ok('LAST LIGHT\'s beat fires at 30 s and swaps the wait for 12 kills',
    ship2.phase === 2 && !!lastLight && lastLight.metric === 'kills'
      && lastLight.goal === 12 && ship2.progress === 0,
    lastLight ? `phase ${ship2.phase}, metric ${lastLight.metric}, goal ${lastLight.goal}, progress ${ship2.progress}`
      : `no live phase after 30 s — done ${ship2.done}, phase ${ship2.phase}`);
  ship2.update(15);
  ok('the wait it replaced no longer advances the swapped phase', ship2.progress === 0 && !ship2.done,
    `progress ${ship2.progress} s after 15 more seconds, done ${ship2.done}`);
  ship2.bump('kills', 12); ship2.update(0);
  ok('the kills are what finish the campaign now', ship2.done === true,
    `done ${ship2.done} at ${ship2.progress} kills`);

  // ---- a beat that swaps the metric (1.26.5) ------------------------------
  // revisePhase() has accepted `metric` since 1.26.0 and no shipped beat ever
  // passed it — the only exercise was a synthetic `hooks.beats` test. LAST LIGHT's
  // last phase now stops asking for seconds at 30 s and asks for 12 kills.
  const metricSwaps = beatRows.filter(({ id, b }) => revisesMetric(id, b));
  ok('a shipped beat swaps the metric the live phase is measured by',
    metricSwaps.length > 0,
    'no beat in BEATS changes the metric — revise.metric is exercised by no shipped content');
  ok('every beat that swaps the metric swaps it to a different metric the engine feeds',
    beatRows.every(({ id, b }) => b.revise === undefined || b.revise.metric === undefined
      || (revisesMetric(id, b) && MISSION_METRICS.includes(b.revise.metric))),
    `a beat revising to the phase's own metric does nothing; one revising to an unwired metric dead-ends: ${beatRows.filter(({ id, b }) => b.revise && b.revise.metric !== undefined && !(revisesMetric(id, b) && MISSION_METRICS.includes(b.revise.metric))).map(({ id }) => id).join(', ')}`);
  ok('the shipped metric swaps are LAST LIGHT\'s last phase, 30 s -> 12 kills, BREAKER\'s one phase, a core -> 20 kills, and the three fed-metric swaps SUPPLY RUN (one cache -> 12 kills), SPEND IT WELL (one upgrade -> 12 kills) and FIELD WORK (two crafts -> 14 kills)',
    metricSwaps.length === 5
      && metricSwaps.some(({ id, b }) => id === 'm18' && b.phase === 2 && b.at === 30
        && b.revise.metric === 'kills' && b.revise.goal === 12)
      && metricSwaps.some(({ id, b }) => id === 'm9' && b.phase === 0 && b.at === 1
        && b.revise.metric === 'kills' && b.revise.goal === 20)
      && metricSwaps.some(({ id, b }) => id === 'm2' && b.phase === 0 && b.at === 1
        && b.revise.metric === 'kills' && b.revise.goal === 12)
      && metricSwaps.some(({ id, b }) => id === 'm5' && b.phase === 0 && b.at === 1
        && b.revise.metric === 'kills' && b.revise.goal === 12)
      && metricSwaps.some(({ id, b }) => id === 'm10' && b.phase === 0 && b.at === 2
        && b.revise.metric === 'kills' && b.revise.goal === 14),
    JSON.stringify(metricSwaps.map(({ id, b }) => ({ id, at: b.at, revise: b.revise }))));

  // ---- a beat that changes the world (1.26.3) -----------------------------
  // The beat hook was passed by NOTHING: `GameBase` built the Campaign with no
  // `onBeat`, so a beat could only speak. A beat may now name an enemy type
  // (`spawn`), and `spawnBeatEnemy()` is the listener the engine hands the
  // Campaign: the director spawns that type at the player.
  const { spawnBeatEnemy } = mod;
  ok('campaign.js exports the beat-to-world listener',
    typeof spawnBeatEnemy === 'function',
    'spawnBeatEnemy is missing — nothing turns a beat into a spawn');

  const aiText = read('ai.js');
  const enemyIds = new Set([...aiText.matchAll(/^  ([a-z][A-Za-z0-9]*): \{ name: /gm)].map((m) => m[1]));
  ok('every beat spawn names an enemy type ai.js defines',
    enemyIds.size > 0 && beatRows.every(({ b }) => b.spawn === undefined || enemyIds.has(b.spawn)),
    `unknown enemy type in BEATS: ${beatRows.filter(({ b }) => b.spawn !== undefined && !enemyIds.has(b.spawn)).map(({ b }) => b.spawn).join(', ')}`);
  ok('a shipped beat names an enemy type to spawn',
    beatRows.some(({ b }) => typeof b.spawn === 'string' && b.spawn.length > 0),
    'no shipped beat spawns anything — the roadmap\'s Planned line is still open');

  const spawned = [];
  const beatPos = { x: 1, y: 0, z: 2 };
  const fakeDirector = { spawnAt: (type, pos) => { spawned.push({ type, pos }); return { type }; } };
  const worldBeat = new Campaign({
    stepDelay: 0,
    beats: { wb: [{ phase: 0, at: 2, text: 'they are here', spawn: 'brute' }] },
    missions: [{ id: 'wb', title: 'WB', brief: 'wb', reward: 1, metric: 'kills', goal: 5 }],
    onBeat: (e) => spawnBeatEnemy(e, fakeDirector, beatPos),
  });
  worldBeat.start();
  worldBeat.bump('kills', 1); worldBeat.update(0);
  ok('a beat that names a spawn does not spawn before it fires', spawned.length === 0,
    `spawned ${spawned.length} before the beat fired`);
  worldBeat.bump('kills', 1); worldBeat.update(0);
  ok('a fired beat reaches the director with its named type at the player',
    spawned.length === 1 && spawned[0].type === 'brute' && spawned[0].pos === beatPos,
    `spawned ${JSON.stringify(spawned)}`);
  worldBeat.bump('kills', 1); worldBeat.update(0);
  ok('the beat spawns once, not on every later frame', spawned.length === 1,
    `spawned ${spawned.length} times`);
  worldBeat.start();
  worldBeat.bump('kills', 2); worldBeat.update(0);
  ok('a restart replays the beat and spawns exactly one more, not two',
    spawned.length === 2, `spawned ${spawned.length} times after the restart`);

  // The event carries the name so a listener can act on it, and a beat with no
  // `spawn` says so (`null`) and spawns nothing.
  const payloads = [];
  const plain = new Campaign({
    stepDelay: 0,
    beats: { pb: [{ phase: 0, at: 1, text: 'just a line' }] },
    missions: [{ id: 'pb', title: 'PB', brief: 'pb', reward: 1, metric: 'kills', goal: 5 }],
    onBeat: (e) => { payloads.push(e); return spawnBeatEnemy(e, fakeDirector, beatPos); },
  });
  plain.start(); plain.bump('kills', 1); plain.update(0);
  ok('a beat with no spawn names none and spawns nothing',
    payloads.length === 1 && payloads[0].spawn === null && spawned.length === 2,
    `spawn field ${JSON.stringify(payloads.map((p) => p.spawn))}, spawned ${spawned.length}`);
  ok('spawnBeatEnemy refuses an absent event, a director without spawnAt, or a missing name',
    spawnBeatEnemy(null, fakeDirector, beatPos) === null
      && spawnBeatEnemy({ spawn: 'brute' }, {}, beatPos) === null
      && spawnBeatEnemy({ spawn: null }, fakeDirector, beatPos) === null,
    'a malformed beat or director threw or spawned');

  // The engine hands the Campaign that listener. Reading the source is the only
  // way to assert wiring the browser boots — the same guard the metric check uses.
  ok('gamebase.js hands the Campaign a beat listener that spawns at the player',
    /import\s*\{[^}]*\bspawnBeatEnemy\b[^}]*\}\s*from\s*'\.\/campaign\.js'/.test(baseText)
    && /onBeat:\s*\(e\)\s*=>\s*spawnBeatEnemy\(e,\s*this\.director,\s*this\.player\.pos\.clone\(\)\)/.test(baseText),
    'gamebase.js builds the Campaign with no onBeat, or a listener that does not reach director.spawnAt');

  // ---- more beats on the shipped missions (1.26.4) -----------------------
  // The roadmap's Planned line was "more beats on the shipped missions". Until
  // 1.26.4 the table held the two set-pieces only, so a plain one-metric mission
  // never had a beat fire on it. Five plain missions now carry one, and this
  // section walks EVERY shipped beat on the real chain — not a synthetic one.
  const plainBeatIds = Object.keys(BEATS).filter((id) => phasesOf(MISSIONS.find((m) => m.id === id)).length === 1);
  ok('a plain mission, not only a set-piece, carries a beat',
    plainBeatIds.length > 0,
    'every beat is on a set-piece — the roadmap\'s "more beats on the shipped missions" is still open');
  ok('at least five plain missions carry a beat',
    plainBeatIds.length >= 5,
    `${plainBeatIds.length} plain mission(s) carry a beat: ${plainBeatIds.join(', ')}`);
  ok('every beat revision that moves the goal without changing the metric still leaves it ahead of the point that fires it',
    beatRows.every(({ id, b }) => !b.revise || b.revise.goal === undefined
      || revisesMetric(id, b) || b.revise.goal > b.at),
    `a revision that sets goal <= at closes the phase the moment the beat speaks: ${beatRows.filter(({ id, b }) => b.revise && b.revise.goal !== undefined && !revisesMetric(id, b) && !(b.revise.goal > b.at)).map(({ id }) => id).join(', ')}`);
  ok('no beat files a revision that changes nothing',
    beatRows.every(({ id, b }) => {
      if (!b.revise) return true;
      const ph = phasesOf(MISSIONS.find((m) => m.id === id))[b.phase];
      const sameGoal = b.revise.goal === undefined || b.revise.goal !== ph.goal;
      const sameBrief = b.revise.brief === undefined || b.revise.brief !== ph.brief;
      const sameMetric = b.revise.metric === undefined || b.revise.metric !== ph.metric;
      return sameGoal && sameBrief && sameMetric;
    }),
    'a beat whose revision is the authored value is a beat that does nothing');

  // The table's content, pinned: these are the five plain-mission beats this
  // release ships and the goals they revise to — a beat that is dropped, has its
  // revision removed or is rewritten is caught here, not only by the walk below.
  const expectedPlain = {
    m3: { at: 12, goal: 26, spawn: 'runner', text: 'They are digging in around the corner.' },
    m4: { at: 6, goal: 14, spawn: null, text: 'They have started keeping their heads down.' },
    m7: { at: 150, goal: 360, spawn: null, text: 'Halfway — the street is not empty yet.' },
    m13: { at: 1, goal: 3, spawn: null, text: 'The first wave is broken — a second is already forming.' },
    m16: { at: 60, goal: 120, spawn: 'brute', text: 'They are sending everything they have.' },
    m9: { at: 1, goal: 20, spawn: 'brute', text: 'The core is down — and they are coming for the yard.' },
    m2: { at: 1, goal: 12, spawn: null, text: 'The cache was bait — they are on the van.' },
    m5: { at: 1, goal: 12, spawn: null, text: 'The first upgrade is in — and they have found the safe house.' },
    m10: { at: 2, goal: 14, spawn: null, text: 'The workbench is loud — they are at the door.' },
    m14: { at: 15, goal: 36, spawn: null, text: 'Half of them are down — the rest are not stopping.' },
  };
  ok('the plain-mission beats are the ten this release ships, with the goals they revise to',
    plainBeatIds.slice().sort().join(',') === Object.keys(expectedPlain).sort().join(',')
      && plainBeatIds.every((id) => {
        const b = BEATS[id][0];
        const e = expectedPlain[id];
        return b && b.phase === 0 && b.at === e.at && b.text === e.text
          && !!b.revise && b.revise.goal === e.goal
          && (b.spawn || null) === e.spawn;
      }),
    JSON.stringify(Object.fromEntries(plainBeatIds.map((id) => [id, BEATS[id][0]]))));

  const feed = (c, metric, n) => {
    if (metric === 'seconds') c.update(n); else c.bump(metric, n);
    c.update(0);
  };
  for (const id of Object.keys(BEATS)) {
    const m = MISSIONS.find((x) => x.id === id);
    const mi = MISSIONS.indexOf(m);
    const phs = phasesOf(m);
    for (let bi = 0; bi < BEATS[id].length; bi++) {
      const b = BEATS[id][bi];
      const ph = phs[b.phase];
      const heard = [];
      const events = [];
      const c = new Campaign({
        stepDelay: 0,
        hud: { banner() {}, setObjective() {}, notify: (t) => heard.push(t) },
        onBeat: (e) => events.push(e),
      });
      c.start(mi);
      for (let k = 0; k < b.phase; k++) feed(c, c.currentPhase.metric, c.currentPhase.goal);
      if (b.at > 1) feed(c, ph.metric, b.at - 1);
      const quiet = events.length;
      feed(c, ph.metric, 1);
      ok(`shipped beat ${id}[${bi}] fires at ${b.at} ${ph.metric}, once, and says its line`,
        quiet === 0 && events.length === 1 && events[0].text === b.text
          && events[0].spawn === (b.spawn || null)
          && heard.length === 1 && heard[0] === b.text,
        `before ${quiet}, after ${events.length}, heard ${JSON.stringify(heard)}, spawn ${events[0] && events[0].spawn}`);
      const goalAfter = b.revise && b.revise.goal !== undefined ? b.revise.goal : ph.goal;
      // A beat that leaves NO live phase has closed it on the old goal — read
      // once and guarded, so that is a named failure and not a TypeError.
      const cur = c.currentPhase;
      ok(`shipped beat ${id}[${bi}] files its revision on the live phase`,
        !!cur && cur.goal === goalAfter
          && cur.brief === (b.revise && b.revise.brief !== undefined ? b.revise.brief : ph.brief)
          && cur.metric === (b.revise && b.revise.metric !== undefined ? b.revise.metric : ph.metric),
        cur ? `goal ${cur.goal}, brief "${cur.brief}", metric ${cur.metric}`
          : 'no live phase after the beat fired — the phase closed on the goal it replaced');
      if (revisesMetric(id, b)) {
        ok(`shipped beat ${id}[${bi}] starts the swapped metric from zero`,
          c.progress === 0, `progress ${c.progress} carried into the metric the beat swapped to`);
      }
      ok(`shipped beat ${id}[${bi}] leaves the phase open when it fires`,
        !!cur && !(c.index > mi || c.phase > b.phase || c.done),
        `index ${c.index}, phase ${c.phase}, done ${c.done} at ${c.progress}`);
      const need = cur ? goalAfter - c.progress : 0;
      if (need > 0) feed(c, cur.metric, need);
      ok(`shipped beat ${id}[${bi}] closes the phase on the revised goal`,
        (c.index > mi || c.phase > b.phase || c.done) && events.length === 1,
        `index ${c.index}, phase ${c.phase}, done ${c.done}, events ${events.length}`);
    }
  }

  // ---- a beat that swaps the metric ON the goal it replaces (1.26.6) ------
  // Every metric swap so far was on a set-piece phase, with progress to spare
  // before its goal. BREAKER (m9) is one metric and one goal — `cores` 1 — so
  // there is no "before the goal" to fire at: its beat fires AT the goal it
  // replaces. That is the one shape where the beat is what keeps the phase open
  // (beats run before the completion loop, and the swap resets progress to zero).
  ok('a shipped beat fires ON the goal it replaces, and it is BREAKER\'s',
    beatRows.filter(({ id, b }) => {
      const ph = phasesOf(MISSIONS.find((x) => x.id === id))[b.phase];
      return revisesMetric(id, b) && b.at === ph.goal;
    }).map(({ id }) => id).join(',') === 'm9',
    `beats at their own goal: ${beatRows.filter(({ id, b }) => {
      const ph = phasesOf(MISSIONS.find((x) => x.id === id))[b.phase];
      return revisesMetric(id, b) && b.at === ph.goal;
    }).map(({ id }) => id).join(', ')}`);

  // Walked on a synthetic twin of that mission, with and without the beat.
  const onGoal = new Campaign({
    stepDelay: 0,
    beats: { og: [{ phase: 0, at: 1, text: 'the core is down',
      revise: { brief: 'hold the yard', metric: 'kills', goal: 20 } }] },
    missions: [{ id: 'og', title: 'OG', brief: 'og', reward: 1, metric: 'cores', goal: 1 }],
  });
  onGoal.start();
  onGoal.bump('cores', 1); onGoal.update(0);
  ok('a beat that swaps the metric ON the goal it replaces leaves the phase open',
    onGoal.phase === 0 && onGoal.index === 0 && !onGoal.done && onGoal.progress === 0
      && onGoal.currentPhase.metric === 'kills' && onGoal.currentPhase.goal === 20,
    `phase ${onGoal.phase}, index ${onGoal.index}, done ${onGoal.done}, progress ${onGoal.progress}, ` +
      `metric ${onGoal.currentPhase && onGoal.currentPhase.metric}, goal ${onGoal.currentPhase && onGoal.currentPhase.goal}`);
  onGoal.bump('cores', 5); onGoal.update(0);
  ok('the metric the beat replaced no longer advances the swapped phase',
    onGoal.progress === 0 && !onGoal.done,
    `progress ${onGoal.progress} on cores, done ${onGoal.done}`);
  onGoal.bump('kills', 20); onGoal.update(0);
  ok('the metric the beat swapped to is what completes the phase', onGoal.done === true,
    `done ${onGoal.done} at ${onGoal.progress} kills`);

  const noBeat = new Campaign({
    stepDelay: 0,
    missions: [{ id: 'nb', title: 'NB', brief: 'nb', reward: 1, metric: 'cores', goal: 1 }],
  });
  noBeat.start(); noBeat.bump('cores', 1); noBeat.update(0);
  ok('without the beat the same one-core mission closes on the core — the beat is what holds it open',
    noBeat.done === true && noBeat.progress === 1,
    `done ${noBeat.done} at ${noBeat.progress} cores`);

  // ---- a beat whose `at` is in a FED metric (1.26.7, three of them since 1.26.9) ----
  // Every beat before this one fired on progress the campaign accrues or counts
  // itself (kills through bump, seconds through update). SUPPLY RUN (m2) is
  // measured by `stashes` — a cracked cache, which the campaign never counts:
  // only the engine's `campaign.bump('stashes')` feeds it. SPEND IT WELL (m5,
  // `upgrades` — a safe-house purchase) and FIELD WORK (m10, `crafts` — a bench
  // craft) are the same shape, and all three swap to `kills`, which the engine
  // feeds too.
  const fedBeats = [
    { id: 'm2', at: 1, goal: 12, text: 'The cache was bait — they are on the van.',
      brief: 'The cache was bait — clear 12 on the way out.' },
    { id: 'm5', at: 1, goal: 12, text: 'The first upgrade is in — and they have found the safe house.',
      brief: 'They found the safe house — clear 12 on the way out.' },
    { id: 'm10', at: 2, goal: 14, text: 'The workbench is loud — they are at the door.',
      brief: 'The workbench is loud — clear 14 at the door.' },
  ];
  ok('the shipped beats on a fed metric are SUPPLY RUN\'s one cache, SPEND IT WELL\'s one upgrade and FIELD WORK\'s two crafts, each then kills',
    fedBeats.every(({ id, at, goal, text, brief }) => {
      const b = BEATS[id] && BEATS[id][0];
      const m = MISSIONS.find((x) => x.id === id);
      return !!b && !!m && m.metric !== 'kills' && b.phase === 0 && b.at === at
        && b.text === text && !!b.revise && b.revise.metric === 'kills'
        && b.revise.goal === goal && b.revise.brief === brief;
    }),
    JSON.stringify(fedBeats.map(({ id }) => BEATS[id] && BEATS[id][0])));
  ok('the metric each fed beat fires on, and the metric it swaps to, are both fed by the engine',
    ['stashes', 'upgrades', 'crafts', 'kills'].every((mt) => feedText.includes(`campaign.bump('${mt}')`))
      && ['stashes', 'upgrades', 'crafts', 'kills'].every((mt) => !timeMetrics.has(mt)),
    'a beat whose `at` or swap target is not fed by the engine can never fire or never close');

  for (const fb of fedBeats) {
    const mi = MISSIONS.indexOf(MISSIONS.find((m) => m.id === fb.id));
    const hud = { banner() {}, setObjective() {}, notify() {} };
    const events = [];
    const fed = new Campaign({ stepDelay: 0, hud, onBeat: (e) => events.push(e) });
    fed.start(mi);
    fed.update(30);
    ok(`${fb.id}: time alone never fires the beat on a fed metric`, events.length === 0 && fed.progress === 0,
      `fired ${events.length}, progress ${fed.progress} after 30 s`);
    fed.bump('kills', 50); fed.update(0);
    ok(`${fb.id}: a bump of another metric never fires the fed beat`,
      events.length === 0 && fed.progress === 0 && !fed.done,
      `fired ${events.length}, progress ${fed.progress} on kills`);
    if (fb.at > 1) {
      fed.bump(fb.id === 'm10' ? 'crafts' : fb.id === 'm5' ? 'upgrades' : 'stashes', fb.at - 1); fed.update(0);
      ok(`${fb.id}: the fed metric one short of the beat fires nothing`,
        events.length === 0 && fed.progress === fb.at - 1 && fed.index === mi && !fed.done,
        `fired ${events.length}, progress ${fed.progress} at ${fb.at - 1}`);
    }
    fed.bump(fb.id === 'm10' ? 'crafts' : fb.id === 'm5' ? 'upgrades' : 'stashes', 1); fed.update(0);
    ok(`${fb.id}: the engine's fed bump fires the beat, and the swap starts from zero`,
      events.length === 1 && events[0].mission.id === fb.id
        && fed.phase === 0 && fed.index === mi && !fed.done && fed.progress === 0
        && fed.currentPhase.metric === 'kills' && fed.currentPhase.goal === fb.goal
        && fed.currentPhase.brief === fb.brief,
      `fired ${events.length}, phase ${fed.phase}, index ${fed.index}, done ${fed.done}, ` +
        `progress ${fed.progress}, metric ${fed.currentPhase && fed.currentPhase.metric}`);
    fed.bump(fb.id === 'm10' ? 'crafts' : fb.id === 'm5' ? 'upgrades' : 'stashes', 5); fed.update(0);
    ok(`${fb.id}: the metric the fed beat replaced no longer advances the swapped phase`,
      fed.progress === 0 && !fed.done && events.length === 1,
      `progress ${fed.progress} on the replaced metric, done ${fed.done}, events ${events.length}`);
    fed.bump('kills', fb.goal); fed.update(0);
    ok(`${fb.id}: the fed metric the beat swapped to is what closes the phase`,
      fed.index > mi && events.length === 1,
      `index ${fed.index} (started at ${mi}), events ${events.length}`);
  }

  // ---- a beat on CLEAN SWEEP (1.26.10) ----------------------------------
  // m14 is measured by the same metric as HEADHUNTER (m4) — `headshots`, which
  // the campaign feeds itself — but with room before its goal (30), so its beat
  // fires at 15 and RAISES the goal to 36 instead of swapping the metric. The
  // walk below drives the SHIPPED mission, not a synthetic one.
  const m14i = MISSIONS.findIndex((m) => m.id === 'm14');
  const m14b = BEATS.m14 && BEATS.m14[0];
  ok('CLEAN SWEEP carries a beat at 15 of its 30 headshots, raising the goal to 36',
    !!m14b && m14b.phase === 0 && m14b.at === 15
      && !!m14b.revise && m14b.revise.goal === 36 && m14b.revise.metric === undefined,
    `BEATS.m14 is ${JSON.stringify(m14b)}`);
  const walkEvents = [];
  const walkHeard = [];
  const walk = new Campaign({
    stepDelay: 0,
    hud: { banner() {}, setObjective() {}, notify: (t) => walkHeard.push(t) },
    onBeat: (e) => walkEvents.push(e),
  });
  walk.start(m14i);
  walk.bump('headshots', 14); walk.update(0);
  ok('CLEAN SWEEP is still the authored 30 headshots at 14 — the beat has not spoken',
    walkEvents.length === 0 && walk.currentPhase.goal === 30
      && walk.currentPhase.metric === 'headshots' && walk.progress === 14 && !walk.done,
    `events ${walkEvents.length}, goal ${walk.currentPhase.goal}, progress ${walk.progress}, done ${walk.done}`);
  walk.bump('headshots', 1); walk.update(0);
  ok('the 15th headshot fires CLEAN SWEEP\'s beat, once, and the HUD says its line',
    walkEvents.length === 1 && walkEvents[0].text === m14b.text
      && walkHeard.length === 1 && walkHeard[0] === m14b.text,
    `events ${walkEvents.length}, heard ${JSON.stringify(walkHeard)}`);
  ok('the beat raises the goal to 36 and keeps the 15 headshots already landed',
    walk.currentPhase.goal === 36 && walk.currentPhase.brief === m14b.revise.brief
      && walk.currentPhase.metric === 'headshots' && walk.progress === 15 && !walk.done,
    `goal ${walk.currentPhase.goal}, brief "${walk.currentPhase.brief}", progress ${walk.progress}, done ${walk.done}`);
  walk.bump('headshots', 20); walk.update(0);
  ok('30 headshots no longer closes CLEAN SWEEP — the revised goal holds the phase open',
    walk.progress === 35 && !walk.done && walk.index === m14i,
    `progress ${walk.progress}, done ${walk.done}, index ${walk.index}`);
  walk.bump('headshots', 1); walk.update(0);
  ok('the 36th headshot closes CLEAN SWEEP, as the beat rewrote it',
    walk.index > m14i && walkEvents.length === 1,
    `index ${walk.index} (started at ${m14i}), events ${walkEvents.length}`);

  // ---- the save: the chain's place survives a reload (1.26.8) -----------
  // The chain is eighteen missions long and the campaign had no save at all:
  // every reload started at mission 1. What is saved is the PLACE (index,
  // phase, done) and not a phase's count, because a count is events of a run.
  const mkStorage = () => {
    const m = new Map();
    return {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => { m.set(k, String(v)); },
      removeItem: (k) => { m.delete(k); },
    };
  };
  // One phase cleared the way play clears it: feed the live metric, then a frame.
  const clearPhase = async (c, guard = 12) => {
    for (let i = 0; i < guard; i++) {
      const live = c.currentPhase;
      if (!live || c.done) return;
      const need = Math.max(0, live.goal - c.progress);
      if (timeMetrics.has(live.metric)) c.update(need);
      else { c.bump(live.metric, need); c.update(0); }
      await flush();
    }
  };

  const slot = (st, k) => { try { return JSON.parse(st.getItem(k)) || {}; } catch (_) { return {}; } };

  const noKey = new Campaign({ stepDelay: 0 });
  noKey.start();
  ok('a campaign with no key offers no saved place', noKey.load() === null && noKey._save() === false,
    'a Campaign with no key must not read or write a save');

  const store = mkStorage();
  const hudLines = [];
  const saveHud = { banner() {}, setObjective(a, b) { hudLines.push([a, b]); }, notify() {} };
  const first = new Campaign({ stepDelay: 0, key: 'ow-campaign', storage: store, hud: saveHud });
  first.start();
  ok('start() writes the place to the save', slot(store, 'ow-campaign').index === 0);
  first.bump(MISSIONS[0].metric, 3);
  first.update(0);
  ok('a mission in progress does not save its count',
    slot(store, 'ow-campaign').index === 0
      && slot(store, 'ow-campaign').progress === undefined,
    `save is ${store.getItem('ow-campaign')}`);
  first.bump(MISSIONS[0].metric, MISSIONS[0].goal);
  first.update(0);
  await flush();
  ok('clearing mission 1 saves mission 2 as the place',
    first.index === 1 && slot(store, 'ow-campaign').index === 1,
    `index ${first.index}, save ${store.getItem('ow-campaign')}`);

  const second = new Campaign({ stepDelay: 0, key: 'ow-campaign', storage: store, hud: saveHud });
  ok('a new campaign restores the saved place', second.restore() === true && second.index === 1,
    `restore ${second.restore()}, index ${second.index}`);
  second.start(second.index, second.phase);
  ok('the resumed run starts on mission 2, not mission 1',
    second.active && second.index === 1 && second.current.id === MISSIONS[1].id && second.progress === 0,
    `index ${second.index}, progress ${second.progress}`);
  ok('the resumed run says which mission it is on',
    hudLines.some(([a]) => a.startsWith('MISSION 2/')), JSON.stringify(hudLines.slice(-2)));

  // a phase inside a set-piece is saved too, and resumes at that phase
  const spIdx2 = MISSIONS.findIndex((m) => Array.isArray(m.phases) && m.phases.length > 1);
  const spM2 = MISSIONS[spIdx2];
  const spStore = mkStorage();
  const spA = new Campaign({ stepDelay: 0, key: 'k', storage: spStore });
  spA.start(spIdx2);
  for (let guard = 0; guard < 6 && spA.phase === 0; guard++) await clearPhase(spA, 1);
  ok('a set-piece phase advance is saved',
    spA.phase === 1 && slot(spStore, 'k').phase === 1,
    `phase ${spA.phase}, save ${spStore.getItem('k')}`);
  const spB = new Campaign({ stepDelay: 0, key: 'k', storage: spStore });
  ok('the set-piece resumes on the phase it left',
    spB.restore() === true && spB.index === spIdx2 && spB.phase === 1);
  spB.start(spB.index, spB.phase);
  ok('the resumed set-piece is on phase 2 with its count at zero',
    spB.phase === 1 && spB.progress === 0
      && spB.currentPhase.metric === phasesOf(spM2)[1].metric,
    `phase ${spB.phase}, progress ${spB.progress}`);

  // a complete chain stays complete across a reload
  const doneStore = mkStorage();
  const dA = new Campaign({ stepDelay: 0, key: 'done', storage: doneStore });
  dA.start(MISSIONS.length - 1);
  for (let guard = 0; guard < 12 && !dA.done; guard++) await clearPhase(dA, 1);
  ok('finishing the chain saves it as complete',
    dA.done === true && slot(doneStore, 'done').done === true,
    `done ${dA.done}, save ${doneStore.getItem('done')}`);
  const dB = new Campaign({ stepDelay: 0, key: 'done', storage: doneStore });
  ok('a completed chain restores as complete and is not restarted',
    dB.restore() === true && dB.done === true && dB.active === false,
    `done ${dB.done}, active ${dB.active}`);

  // a save that cannot be read is not a place to start from
  const badStore = mkStorage();
  const badC = new Campaign({ stepDelay: 0, key: 'bad', storage: badStore });
  badStore.setItem('bad', '{ not json');
  ok('a corrupt save is ignored, not thrown', badC.restore() === false && badC.index === 0);
  badStore.setItem('bad', JSON.stringify({ index: 99, phase: 0, done: false }));
  ok('an index past the chain is ignored', badC.restore() === false && badC.index === 0);
  badStore.setItem('bad', JSON.stringify({ index: 0, phase: 5, done: false }));
  ok('a phase past the mission is ignored', badC.restore() === false && badC.index === 0);

  // the boot is what wires it: the slot only when persist is on, and start()
  // is handed the restored place
  ok('the boot gives the campaign a save slot only when persist is on, and restores it',
    /key:\s*this\.cfg\.persist\s*\?/.test(baseText)
      && /if \(this\.cfg\.persist\) this\.campaign\.restore\(\)/.test(baseText)
      && /this\.campaign\.start\(this\.campaign\.index, this\.campaign\.phase\)/.test(baseText),
    'gamebase.js no longer passes the slot, restores it, or hands the place to start()');

  // ---- report -----------------------------------------------------------
  if (failures.length) {
    console.error('campaign test FAILED — ' + failures.length + ' failing, ' + pass + ' passing');
    for (const f of failures) console.error('  FAIL: ' + f);
    process.exit(1);
  }
  console.log('campaign test passed — ' + pass + ' assertions');
}

main().catch((e) => {
  console.error('campaign test FAILED — ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
