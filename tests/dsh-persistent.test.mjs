import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { resolvePluginDataDir } from '../lib/store.mjs';
import {
  PERSISTENT_SOURCE_KIND,
  applyTurnEnd,
  buildPersistentUserMessage,
  defaultEffortForModel,
  effortRank,
  evaluateTurnEndReason,
  evaluateTurnStopping,
  evaluateUserMessage,
  extractDshMessageText,
  highestEffortForModel,
  isRealUserSourceKind,
  recoverOpeningGoalFromEvents,
} from '../lib/dsh-persistent.mjs';
import { createDshPlugin } from '../index.js';

function makeTempDir(prefix) {
  return mkdtempSync(join(tmpdir(), prefix));
}

function armedConfig(overrides = {}) {
  return {
    enabled: true,
    enablePersistentMode: true,
    persistentMode: true,
    persistentActivatedAt: 1000,
    persistentMaxRounds: 0,
    persistentStrategy: 'recursive',
    ...overrides,
  };
}

test('resolvePluginDataDir routes to DSH home only outside Antigravity', () => {
  const storeUrl = pathToFileURL(resolve('lib/store.mjs')).href;
  const runChild = (envOverrides) => execFileSync(
    process.execPath,
    ['--input-type=module', '-e', `import { resolvePluginDataDir } from ${JSON.stringify(storeUrl)}; console.log(resolvePluginDataDir());`],
    {
      encoding: 'utf8',
      env: {
        PATH: process.env.PATH || '',
        HOME: process.env.HOME || '',
        USERPROFILE: process.env.USERPROFILE || '',
        ...envOverrides,
      },
    },
  ).trim();

  const fakeDshHome = join(tmpdir(), 'fake-dsh-home');
  const fakeCustomHome = join(tmpdir(), 'custom-home');
  assert.equal(
    runChild({ DSH_HOME: fakeDshHome }),
    resolve(fakeDshHome, 'agy-infinity', 'data'),
  );
  assert.equal(
    runChild({ DSH_HOME: fakeDshHome, ANTIGRAVITY_APP_DATA_DIR: join(tmpdir(), 'agy-app') }),
    resolve(homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-powertools-mods-codex-effort-slider'),
  );
  // Explicit home arg skips OS-default DSH routing so isolated tests stay clean.
  assert.equal(
    resolvePluginDataDir({ home: fakeCustomHome, env: { DSH_HOME: fakeDshHome } }),
    join(fakeCustomHome, '.gemini', 'antigravity', 'plugin_data', 'agy-powertools-mods-codex-effort-slider'),
  );
});

test('extractDshMessageText and isRealUserSourceKind handle DSH content safely', () => {
  assert.equal(extractDshMessageText('hello'), 'hello');
  assert.equal(extractDshMessageText([{ type: 'text', text: 'line1' }, { type: 'image' }, 'line2']), 'line1\nline2');
  assert.equal(extractDshMessageText(null), '');

  assert.equal(isRealUserSourceKind(undefined), true);
  assert.equal(isRealUserSourceKind('user'), true);
  assert.equal(isRealUserSourceKind('user-question-reply'), true);
  assert.equal(isRealUserSourceKind(PERSISTENT_SOURCE_KIND), false);
});

test('evaluateUserMessage captures secret-redacted initialGoal, tracks latestUserNote, ignores plugin notices, and handles wrapped cancel', () => {
  const cfg = armedConfig();

  // Plugin-injected followup must never touch goal anchors or cancel.
  const ignored = evaluateUserMessage({
    config: cfg,
    session: null,
    rawText: '/stop',
    sourceKind: PERSISTENT_SOURCE_KIND,
    now: 2000,
  });
  assert.equal(ignored.mutated, false);

  const first = evaluateUserMessage({
    config: cfg,
    session: null,
    rawText: 'Build a clean dashboard with password="my secret pass" and token=sk-1234567890abcdef123456',
    sourceKind: 'user',
    now: 2100,
  });
  assert.equal(first.action, 'record');
  assert.match(first.nextSession.initialGoal, /Build a clean dashboard/);
  assert.ok(!first.nextSession.initialGoal.includes('my secret pass'));
  assert.ok(!first.nextSession.initialGoal.includes('sk-1234567890abcdef123456'));

  const follow = evaluateUserMessage({
    config: cfg,
    session: first.nextSession,
    rawText: 'Make sure dark mode contrast stays crisp.',
    sourceKind: 'user',
    now: 2200,
  });
  assert.equal(follow.action, 'record');
  assert.equal(follow.nextSession.initialGoal, first.nextSession.initialGoal);
  assert.equal(follow.nextSession.latestUserNote, 'Make sure dark mode contrast stays crisp.');

  const cancel = evaluateUserMessage({
    config: cfg,
    session: follow.nextSession,
    rawText: '<USER_REQUEST>\n/stop\n</USER_REQUEST>',
    sourceKind: 'user',
    now: 2300,
  });
  assert.equal(cancel.action, 'cancel');
  assert.equal(cancel.nextSession.cancelled, true);
  assert.equal(cancel.nextSession.haltedReason, 'user_cancel');
});

test('evaluateTurnStopping backfills opening goal from events, emits Goal Re-Audit directives, and enforces caps & spin breakers', () => {
  const cfg = armedConfig({ persistentMaxRounds: 3 });
  const events = [
    { type: 'user/message', surfaceOp: 'append', data: { source: { kind: PERSISTENT_SOURCE_KIND }, content: 'Ignore plugin notice' } },
    { type: 'user/message', surfaceOp: 'append', data: { source: { kind: 'user' }, content: 'Design the true north checkout flow' } },
    { type: 'user/message', surfaceOp: 'append', data: { source: { kind: 'user' }, content: 'Also fix button alignment' } },
  ];
  assert.equal(recoverOpeningGoalFromEvents(events), 'Design the true north checkout flow');

  const r1 = evaluateTurnStopping({ config: cfg, session: null, events, lang: 'en', now: 10_000 });
  assert.equal(r1.action, 'continue');
  assert.equal(r1.nextSession.rounds, 1);
  assert.equal(r1.nextSession.initialGoal, 'Design the true north checkout flow');
  assert.match(r1.reason, /Design the true north checkout flow/);
  assert.match(r1.reason, /Round #1 \/ 3/);

  const r2 = evaluateTurnStopping({ config: cfg, session: r1.nextSession, events, lang: 'zh-CN', now: 20_000 });
  assert.equal(r2.action, 'continue');
  assert.equal(r2.nextSession.rounds, 2);
  assert.match(r2.reason, /第 2 \/ 3 轮/);

  const r3 = evaluateTurnStopping({ config: cfg, session: r2.nextSession, events, lang: 'en', now: 30_000 });
  assert.equal(r3.action, 'continue');
  assert.equal(r3.nextSession.rounds, 3);

  const r4 = evaluateTurnStopping({ config: cfg, session: r3.nextSession, events, lang: 'en', now: 40_000 });
  assert.equal(r4.action, 'halt');
  assert.equal(r4.reason, 'max_rounds');

  // Rapid-spin circuit breaker (<3s x3 consecutive)
  const spinCfg = armedConfig({ persistentMaxRounds: 0 });
  let s = null;
  s = evaluateTurnStopping({ config: spinCfg, session: s, now: 100_000 }).nextSession;
  s = evaluateTurnStopping({ config: spinCfg, session: s, now: 101_000 }).nextSession;
  s = evaluateTurnStopping({ config: spinCfg, session: s, now: 102_000 }).nextSession;
  const rapid = evaluateTurnStopping({ config: spinCfg, session: s, now: 103_000 });
  assert.equal(rapid.action, 'halt');
  assert.equal(rapid.reason, 'rapid_spin');

  // Sustained spin guard (15 stops within 60s)
  let s2 = {
    activationId: 1000,
    rounds: 15,
    lastRoundMs: 190_000,
    stopTimestamps: Array.from({ length: 15 }, (_, i) => 160_000 + i * 2000),
    consecutiveFastStops: 0,
  };
  const sustained = evaluateTurnStopping({ config: spinCfg, session: s2, now: 200_000 });
  assert.equal(sustained.action, 'halt');
  assert.equal(sustained.reason, 'sustained_spin');
});

test('evaluateTurnEndReason, applyTurnEnd, effort ranking, and message builder', () => {
  assert.equal(evaluateTurnEndReason({ kind: 'completed' }), null);
  assert.deepEqual(evaluateTurnEndReason({ kind: 'aborted', reason: { kind: 'user' } }), { cancelled: true, reason: 'user_cancel' });
  assert.deepEqual(evaluateTurnEndReason({ kind: 'aborted', reason: { kind: 'system' } }), { cancelled: false, reason: 'hard_stop:aborted' });
  assert.deepEqual(evaluateTurnEndReason({ kind: 'error', error: { code: 'RESOURCE_EXHAUSTED' } }), { cancelled: false, reason: 'quota_exhausted' });
  assert.deepEqual(evaluateTurnEndReason({ kind: 'error', error: { message: 'boom' } }), { cancelled: false, reason: 'runtime_error' });
  assert.deepEqual(evaluateTurnEndReason({ kind: 'max-tokens' }), { cancelled: false, reason: 'max_tokens' });
  assert.deepEqual(evaluateTurnEndReason({ kind: 'blocked' }), { cancelled: false, reason: 'hard_stop:blocked' });

  const halted = applyTurnEnd({ rounds: 2 }, { kind: 'aborted', reason: { kind: 'user' } }, 999);
  assert.equal(halted.cancelled, true);
  assert.equal(halted.haltedReason, 'user_cancel');

  const model = { reasoning: { defaultEffort: 'medium', efforts: [{ id: 'off' }, { id: 'low' }, { id: 'medium' }, { id: 'xhigh' }] } };
  assert.equal(effortRank('xhigh') > effortRank('high'), true);
  assert.equal(highestEffortForModel(model), 'xhigh');
  assert.equal(defaultEffortForModel(model), 'medium');

  const msg = buildPersistentUserMessage({ text: 're-audit', summary: 'round 1' });
  assert.equal(msg.role, 'user');
  assert.equal(msg.source.kind, PERSISTENT_SOURCE_KIND);
  assert.equal(msg.content[0].text, 're-audit');
});

test('createDshPlugin handles RPC, systemPrompt.section, user/message anchor, turn-stopping followup, and session mutations', async () => {
  const dir = makeTempDir('agyinf-dsh-host-');
  try {
    const plugin = createDshPlugin({ dataDir: dir, logger: { warn() {} } });
    const handlers = new Map();
    const events = new Map();
    let promptSection = null;
    const cleanups = [];
    const followups = [];

    const ctx = {
      logger: { warn() {} },
      connection: { rpc: { handle: (ch, fn) => { handlers.set(ch, fn); return () => handlers.delete(ch); } } },
      systemPrompt: { section: (spec) => { promptSection = spec; return () => { promptSection = null; }; } },
      inject: (_deps, fn) => fn(ctx),
      effect: (fn) => { const d = fn(); if (typeof d === 'function') cleanups.push(d); },
      on: (ev, fn) => { events.set(ev, fn); return () => events.delete(ev); },
    };

    await plugin.apply(ctx);
    assert.ok(handlers.has('/agy-infinity'));
    assert.ok(promptSection);

    const armRes = await plugin.rpcHandler('config.update', { patch: { persistentMode: true, persistentStrategy: 'strict-verify' } });
    assert.equal(armRes.ok, true);
    assert.equal(armRes.value.config.persistentMode, true);
    assert.equal(armRes.value.platform, 'dsh');

    const effortRes = await plugin.rpcHandler('model.effort.set', { model: 'deepseek-reasoner', effort: 'high' });
    assert.equal(effortRes.ok, true);
    assert.equal(effortRes.value.config.modelEfforts['deepseek-reasoner'], 'high');

    const session = {
      id: 'sess-demo-1234567890',
      header: { origin: 'user', delegationDepth: 0 },
      events: [{ type: 'user/message', surfaceOp: 'append', data: { source: { kind: 'user' }, content: 'Ship DSH v1.4.0' } }],
    };

    events.get('session/event')(session, session.events[0]);
    await new Promise(r => setTimeout(r, 40));

    const sysText = promptSection.text({ session });
    assert.match(sysText, /Ship DSH v1\.4\.0/);

    const agent = { id: session.id, session, followup: (m) => followups.push(m) };
    await events.get('agent/turn-stopping')({ agent, signal: { aborted: false } });
    await new Promise(r => setTimeout(r, 40));
    assert.equal(followups.length, 1);
    assert.equal(followups[0].source.kind, PERSISTENT_SOURCE_KIND);
    assert.match(followups[0].content[0].text, /Ship DSH v1\.4\.0/);

    const stateRes = await plugin.rpcHandler('state', {});
    assert.equal(stateRes.value.persistentStats.sessions[0].initialGoal, 'Ship DSH v1.4.0');

    const pauseRes = await plugin.rpcHandler('persistent.session', { action: 'pause', sessionId: session.id });
    assert.equal(pauseRes.ok, true);
    assert.equal(pauseRes.value.state.persistentStats.pausedSessions, 1);

    const resumeRes = await plugin.rpcHandler('persistent.session', { action: 'resume', sessionId: session.id });
    assert.equal(resumeRes.ok, true);
    assert.equal(resumeRes.value.state.persistentStats.pausedSessions, 0);

    const resetRes = await plugin.rpcHandler('persistent.session', { action: 'reset', sessionId: session.id });
    assert.equal(resetRes.ok, true);
    assert.equal(resetRes.value.state.persistentStats.sessions[0].rounds, 0);

    // Subagents must be ignored
    const subAgent = { id: 'sub-1', session: { id: 'sub-1', header: { origin: 'subagent', delegationDepth: 1 } }, followup: () => followups.push('BAD') };
    await events.get('agent/turn-stopping')({ agent: subAgent, signal: { aborted: false } });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(followups.length, 1);

    for (const c of cleanups) c();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
