import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  QUOTA_ERROR_RE,
  buildPreInvocationPrompt,
  buildStopContinuationReason,
  evaluateHookEvent,
  hasRuntimeError,
  isExecutedDirectly,
  isExplicitUserCancel,
} from '../scripts/persistent-hook.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const hookScript = join(__dirname, '..', 'scripts', 'persistent-hook.mjs');

function runHookCli(inputText, dataDir) {
  const res = spawnSync(process.execPath, [hookScript], {
    input: inputText,
    encoding: 'utf8',
    env: { ...process.env, AGY_PLUGIN_DATA_DIR: dataDir },
    timeout: 5000,
  });
  return {
    status: res.status,
    stdout: (res.stdout || '').trim(),
    stderr: (res.stderr || '').trim(),
  };
}

test('Persistent Hook returns no-op {} when persistentMode is OFF or disabled', () => {
  const r1 = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: { enabled: true, enablePersistentMode: true, persistentMode: false } }
  );
  assert.deepEqual(r1.output, {});
  assert.equal(r1.mutated, false);

  const r2 = evaluateHookEvent(
    { hookEventName: 'PreInvocation', conversationId: 'c1', rootConversationId: 'c1' },
    { config: { enabled: false, enablePersistentMode: true, persistentMode: true } }
  );
  assert.deepEqual(r2.output, {});
});

test('PreInvocation injects recursive Persistent directive ONCE per activation and never bloats subsequent invocations', () => {
  const cfg = { enabled: true, enablePersistentMode: true, persistentMode: true, persistentActivatedAt: 1000 };
  const first = evaluateHookEvent(
    { hookEventName: 'PreInvocation', conversationId: 'c1', rootConversationId: 'c1', lastUserInput: 'Build the app' },
    { config: cfg, sessions: {}, lang: 'zh-CN', now: 2000 }
  );
  assert.equal(first.mutated, true);
  assert.equal(Array.isArray(first.output.injectSteps), true);
  assert.ok(first.output.injectSteps[0].systemMessage.systemMessage.includes('持续模式 ∞'));

  // Second invocation in same conversation + same activation -> no duplicate injection!
  const second = evaluateHookEvent(
    { hookEventName: 'PreInvocation', conversationId: 'c1', rootConversationId: 'c1', lastUserInput: 'Build the app' },
    { config: cfg, sessions: first.nextSessions, lang: 'zh-CN', now: 3000 }
  );
  assert.deepEqual(second.output, {});
  assert.equal(second.mutated, false);

  // Re-arming Persistent Mode (OFF -> ON with new persistentActivatedAt) in the SAME conversation
  // must NOT re-inject a duplicate system message, while still resetting cancelled/rounds for Stop!
  const cancelledSessions = {
    c1: { ...first.nextSessions.c1, cancelled: true, rounds: 4, consecutiveFastStops: 3 },
  };
  const rearmedCfg = { ...cfg, persistentActivatedAt: 9999 };
  const rearmedPre = evaluateHookEvent(
    { hookEventName: 'PreInvocation', conversationId: 'c1', rootConversationId: 'c1', lastUserInput: 'Continue' },
    { config: rearmedCfg, sessions: cancelledSessions, lang: 'zh-CN', now: 10000 }
  );
  assert.deepEqual(rearmedPre.output, {}, 'Re-arming in same conversation must not emit duplicate PreInvocation injectSteps');
  assert.equal(rearmedPre.mutated, true, 'Re-arming must still persist updated activationId & cleared cancel/rounds');
  assert.equal(rearmedPre.nextSessions.c1.activationId, 9999);
  assert.equal(rearmedPre.nextSessions.c1.injected, true);
  assert.equal(rearmedPre.nextSessions.c1.cancelled, false);
  assert.equal(rearmedPre.nextSessions.c1.rounds, 0);

  const rearmedStop = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: rearmedCfg, sessions: rearmedPre.nextSessions, lang: 'zh-CN', now: 15000 }
  );
  assert.equal(rearmedStop.output.decision, 'continue');
  assert.ok(rearmedStop.output.reason.includes('第 1 轮'));
});

test('Stop hook forces continuous recursive self-audit rounds until quota exhaustion, user cancel, or subagent boundary', () => {
  const cfg = { enabled: true, enablePersistentMode: true, persistentMode: true, persistentActivatedAt: 5000, persistentMaxRounds: 0 };

  // Round 1 continue
  const s1 = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true, error: '' },
    { config: cfg, sessions: {}, lang: 'en', now: 6000 }
  );
  assert.equal(s1.output.decision, 'continue');
  assert.ok(s1.output.reason.includes('Round #1'));

  // Round 2 continue (>3s later keeps rapid-spin counter clear)
  const s2 = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true, error: '' },
    { config: cfg, sessions: s1.nextSessions, lang: 'en', now: 10000 }
  );
  assert.equal(s2.output.decision, 'continue');
  assert.ok(s2.output.reason.includes('Round #2'));

  // Missing or unknown terminationReason fails closed
  for (const missingOrUnknown of ['', undefined, 'UNKNOWN_REASON']) {
    const failClosed = evaluateHookEvent(
      { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: missingOrUnknown, fullyIdle: true },
      { config: cfg, sessions: s2.nextSessions, lang: 'en', now: 14000 }
    );
    assert.deepEqual(failClosed.output, {}, `Must fail closed on terminationReason=${String(missingOrUnknown)}`);
  }

  // Prototype-polluting conversationId rejected safely
  for (const badId of ['__proto__', 'constructor', 'prototype']) {
    const protoRes = evaluateHookEvent(
      { hookEventName: 'Stop', conversationId: badId, rootConversationId: badId, terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
      { config: cfg, sessions: {}, lang: 'en', now: 14000 }
    );
    assert.deepEqual(protoRes.output, {});
    assert.equal(protoRes.mutated, false);
  }

  // Rapid-spin circuit breaker: 3 consecutive fast stops (<3s) halt gracefully
  let rapidSessions = {};
  const r0 = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'spin', rootConversationId: 'spin', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: cfg, sessions: rapidSessions, lang: 'en', now: 20000 }
  );
  assert.equal(r0.output.decision, 'continue');
  rapidSessions = r0.nextSessions;
  const r1 = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'spin', rootConversationId: 'spin', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: cfg, sessions: rapidSessions, lang: 'en', now: 21000 }
  );
  assert.equal(r1.output.decision, 'continue');
  rapidSessions = r1.nextSessions;
  const r2 = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'spin', rootConversationId: 'spin', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: cfg, sessions: rapidSessions, lang: 'en', now: 22000 }
  );
  assert.equal(r2.output.decision, 'continue');
  rapidSessions = r2.nextSessions;
  const r3 = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'spin', rootConversationId: 'spin', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: cfg, sessions: rapidSessions, lang: 'en', now: 23000 }
  );
  assert.deepEqual(r3.output, {}, '3rd consecutive <3s stop must trip rapid-spin circuit breaker');
  // A slower stop (>=3s later) resets consecutiveFastStops and resumes cleanly
  const r4 = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'spin', rootConversationId: 'spin', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: cfg, sessions: r3.nextSessions, lang: 'en', now: 28000 }
  );
  assert.equal(r4.output.decision, 'continue');

  // Subagent stop MUST NOT be trapped
  const sub = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'sub-9', rootConversationId: 'c1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: cfg, sessions: s2.nextSessions, lang: 'en', now: 7500 }
  );
  assert.deepEqual(sub.output, {});

  // Background tasks still running (fullyIdle === false) -> allow stop so Antigravity waits normally
  const bg = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: 'NO_TOOL_CALL', fullyIdle: false },
    { config: cfg, sessions: s2.nextSessions, lang: 'en', now: 7600 }
  );
  assert.deepEqual(bg.output, {});

  // Hard stops: USER_CANCELED, MAX_TOKEN_BUDGET_EXCEEDED, MAX_FORCED_INVOCATIONS, ERROR, quota error string
  for (const reason of ['USER_CANCELED', 'MAX_TOKEN_BUDGET_EXCEEDED', 'MAX_FORCED_INVOCATIONS', 'ERROR', 'TERMINAL_CUSTOM_HOOK']) {
    const hard = evaluateHookEvent(
      { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: reason, fullyIdle: true },
      { config: cfg, sessions: s2.nextSessions, lang: 'en', now: 8000 }
    );
    assert.deepEqual(hard.output, {}, `Must stop cleanly on ${reason}`);
  }

  const quotaErr = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true, error: 'HTTP 429: 5h quota exhausted' },
    { config: cfg, sessions: s2.nextSessions, lang: 'en', now: 8500 }
  );
  assert.deepEqual(quotaErr.output, {});

  // Explicit user stop phrase halts loop, while normal prompts mentioning "stop persistent" do NOT false-cancel
  assert.equal(isExplicitUserCancel('停止持续模式'), true);
  assert.equal(isExplicitUserCancel('请结束持续模式'), true);
  assert.equal(isExplicitUserCancel('/stop'), true);
  assert.equal(isExplicitUserCancel('Please stop persistent mode.'), true);
  assert.equal(isExplicitUserCancel('turn off persistent mode'), true);
  assert.equal(isExplicitUserCancel('Please quit persistent mode.'), true);
  assert.equal(isExplicitUserCancel('end persistent mode'), true);
  assert.equal(isExplicitUserCancel('Write a unit test for stop persistent mode button'), false);
  assert.equal(isExplicitUserCancel('How do I turn off persistent mode in docs?'), false);
  const userStop = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true, lastUserInput: '请停止持续模式' },
    { config: cfg, sessions: s2.nextSessions, lang: 'zh-CN', now: 9000 }
  );
  assert.deepEqual(userStop.output, {});

  // Optional persistentMaxRounds cap respected when > 0
  const capped = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'c1', rootConversationId: 'c1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: { ...cfg, persistentMaxRounds: 2 }, sessions: s2.nextSessions, lang: 'en', now: 9500 }
  );
  assert.deepEqual(capped.output, {});
});

test('CLI subprocess executes end-to-end with isolated plugin_data and fails open on corrupt stdin', () => {
  const tmpData = mkdtempSync(join(tmpdir(), 'ptmod-hook-cli-'));
  try {
    writeFileSync(join(tmpData, 'settings.json'), JSON.stringify({
      v: 1,
      enabled: true,
      enablePersistentMode: true,
      persistentMode: true,
      persistentActivatedAt: 12345,
      persistentMaxRounds: 0,
      language: 'zh-CN',
    }), 'utf8');

    // 1. PreInvocation via CLI
    const pre = runHookCli(JSON.stringify({
      hookEventName: 'PreInvocation',
      conversationId: 'conv-abc',
      rootConversationId: 'conv-abc',
      lastUserInput: '完善并严格测试这个项目',
    }), tmpData);
    assert.equal(pre.status, 0);
    const preJson = JSON.parse(pre.stdout);
    assert.equal(preJson.injectSteps.length, 1);

    // 2. Stop via CLI returns decision: continue
    const st1 = runHookCli(JSON.stringify({
      hookEventName: 'Stop',
      conversationId: 'conv-abc',
      rootConversationId: 'conv-abc',
      terminationReason: 'NO_TOOL_CALL',
      fullyIdle: true,
      error: '',
    }), tmpData);
    assert.equal(st1.status, 0);
    const st1Json = JSON.parse(st1.stdout);
    assert.equal(st1Json.decision, 'continue');
    assert.ok(st1Json.reason.includes('第 1 轮'));

    // 3. Disarming persistentMode in settings.json immediately stops the loop
    writeFileSync(join(tmpData, 'settings.json'), JSON.stringify({
      v: 1,
      enabled: true,
      enablePersistentMode: true,
      persistentMode: false,
      persistentActivatedAt: 0,
      language: 'zh-CN',
    }), 'utf8');
    const st2 = runHookCli(JSON.stringify({
      hookEventName: 'Stop',
      conversationId: 'conv-abc',
      rootConversationId: 'conv-abc',
      terminationReason: 'NO_TOOL_CALL',
      fullyIdle: true,
      error: '',
    }), tmpData);
    assert.equal(st2.status, 0);
    assert.deepEqual(JSON.parse(st2.stdout), {});

    // 4. Malformed stdin fails open with exit 0 and {}
    const bad = runHookCli('{not valid json', tmpData);
    assert.equal(bad.status, 0);
    assert.deepEqual(JSON.parse(bad.stdout), {});

    // 5. Oversized stdin (>512 KiB) returns {} immediately without hanging
    const oversized = runHookCli('x'.repeat(600 * 1024), tmpData);
    assert.equal(oversized.status, 0);
    assert.deepEqual(JSON.parse(oversized.stdout), {});
  } finally {
    rmSync(tmpData, { recursive: true, force: true });
  }
});

test('CLI handles concurrent conversations without clobbering sessions and normalizes win32 isExecutedDirectly', async () => {
  // Windows case-insensitive main detection
  assert.equal(
    isExecutedDirectly(hookScript.toLowerCase(), pathToFileURL(hookScript).href, 'win32'),
    true
  );

  const tmpData = mkdtempSync(join(tmpdir(), 'ptmod-hook-conc-'));
  try {
    writeFileSync(join(tmpData, 'settings.json'), JSON.stringify({
      v: 1,
      enabled: true,
      enablePersistentMode: true,
      persistentMode: true,
      persistentActivatedAt: 55555,
      persistentMaxRounds: 0,
      language: 'en',
    }), 'utf8');

    const runAsync = payload => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [hookScript], {
        env: { ...process.env, AGY_PLUGIN_DATA_DIR: tmpData },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let out = '';
      child.stdout.on('data', d => { out += d.toString('utf8'); });
      child.on('error', reject);
      child.on('close', code => resolve({ code, stdout: out.trim() }));
      child.stdin.end(JSON.stringify(payload));
    });

    const [resA, resB] = await Promise.all([
      runAsync({ hookEventName: 'Stop', conversationId: 'conv-a', rootConversationId: 'conv-a', terminationReason: 'NO_TOOL_CALL', fullyIdle: true }),
      runAsync({ hookEventName: 'Stop', conversationId: 'conv-b', rootConversationId: 'conv-b', terminationReason: 'NO_TOOL_CALL', fullyIdle: true }),
    ]);
    assert.equal(resA.code, 0);
    assert.equal(resB.code, 0);
    assert.equal(JSON.parse(resA.stdout).decision, 'continue');
    assert.equal(JSON.parse(resB.stdout).decision, 'continue');

    const saved = JSON.parse(readFileSync(join(tmpData, 'persistent-sessions.json'), 'utf8'));
    assert.equal(saved.sessions['conv-a']?.rounds, 1, 'conv-a must not be clobbered by conv-b');
    assert.equal(saved.sessions['conv-b']?.rounds, 1, 'conv-b must not be clobbered by conv-a');

    // Stale lockfile (>15s old) is atomically reaped via rename+unlink without leaving stale artifacts
    const lockPath = join(tmpData, 'persistent-sessions.json.lock');
    writeFileSync(lockPath, 'stale-pid:123:deadbeef\n', 'utf8');
    const staleDate = new Date(Date.now() - 30_000);
    utimesSync(lockPath, staleDate, staleDate);
    const reaped = runHookCli(JSON.stringify({
      hookEventName: 'Stop',
      conversationId: 'conv-c',
      rootConversationId: 'conv-c',
      terminationReason: 'NO_TOOL_CALL',
      fullyIdle: true,
    }), tmpData);
    assert.equal(reaped.status, 0);
    assert.equal(JSON.parse(reaped.stdout).decision, 'continue');
    assert.equal(existsSync(lockPath), false, 'Lockfile must be cleaned up after reap & execution');
    assert.ok(!readdirSync(tmpData).some(f => f.includes('.stale.')), 'No leftover .stale.* files');
  } finally {
    rmSync(tmpData, { recursive: true, force: true });
  }
});

test('Hook enforces deterministic activationId when missing on disk, recovers from corrupt/oversized files, and handles non-string errors & underscore quota enums', () => {
  // Underscore-delimited quota/rate-limit enums match cleanly
  for (const token of ['QUOTA_EXCEEDED', 'RESOURCE_EXHAUSTED', 'RATE_LIMIT_EXCEEDED', 'HTTP_429', '额度耗尽']) {
    assert.equal(QUOTA_ERROR_RE.test(token), true, `QUOTA_ERROR_RE must match ${token}`);
  }

  // Non-string error values fail closed and classify quota vs runtime error
  assert.equal(hasRuntimeError({ code: 429, message: 'quota exhausted' }), true);
  assert.equal(hasRuntimeError(500), true);
  assert.equal(hasRuntimeError(true), true);
  assert.equal(hasRuntimeError({}), false);
  assert.equal(hasRuntimeError(null), false);

  const cfg = { enabled: true, enablePersistentMode: true, persistentMode: true, persistentActivatedAt: 7000, persistentMaxRounds: 5, persistentStrategy: 'strict-verify' };
  const quotaObjRes = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'q1', rootConversationId: 'q1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true, error: { code: 429, message: 'rate limit exceeded' } },
    { config: cfg, sessions: {}, lang: 'en', now: 8000 }
  );
  assert.deepEqual(quotaObjRes.output, {});
  assert.equal(quotaObjRes.nextSessions.q1.haltedReason, 'quota_exhausted');

  const rtObjRes = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'e1', rootConversationId: 'e1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true, error: { message: 'socket closed' } },
    { config: cfg, sessions: {}, lang: 'en', now: 8000 }
  );
  assert.deepEqual(rtObjRes.output, {});
  assert.equal(rtObjRes.nextSessions.e1.haltedReason, 'runtime_error');

  // TERMINAL_STEP_TYPE hard stops; MAX_INVOCATIONS continues with Round N / M and strategy focus
  const termStep = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 't1', rootConversationId: 't1', terminationReason: 'TERMINAL_STEP_TYPE', fullyIdle: true },
    { config: cfg, sessions: {}, lang: 'en', now: 8000 }
  );
  assert.deepEqual(termStep.output, {});
  assert.equal(termStep.nextSessions.t1.haltedReason, 'hard_stop:TERMINAL_STEP_TYPE');

  const maxInv = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'm1', rootConversationId: 'm1', terminationReason: 'MAX_INVOCATIONS', fullyIdle: true },
    { config: cfg, sessions: {}, lang: 'en', now: 8000 }
  );
  assert.equal(maxInv.output.decision, 'continue');
  assert.ok(maxInv.output.reason.includes('Round #1 / 5'));
  assert.ok(maxInv.output.reason.includes('Strict Verify'));

  // Strategy prompts in zh-CN and en
  assert.ok(buildPreInvocationPrompt('zh-CN', 'ui-polish').includes('界面打磨'));
  assert.ok(buildStopContinuationReason(3, 'zh-CN', { maxRounds: 10, strategy: 'recursive' }).includes('第 3 / 10 轮'));

  // CLI with missing persistentActivatedAt keeps deterministic activationId=1 across invocations
  const tmpData = mkdtempSync(join(tmpdir(), 'ptmod-hook-det-'));
  try {
    writeFileSync(join(tmpData, 'settings.json'), JSON.stringify({
      v: 1,
      enabled: true,
      enablePersistentMode: true,
      persistentMode: true,
      persistentMaxRounds: 2,
      language: 'en',
    }), 'utf8');

    const r1 = runHookCli(JSON.stringify({ hookEventName: 'Stop', conversationId: 'det', rootConversationId: 'det', terminationReason: 'NO_TOOL_CALL', fullyIdle: true }), tmpData);
    assert.equal(JSON.parse(r1.stdout).decision, 'continue');
    assert.ok(JSON.parse(r1.stdout).reason.includes('Round #1 / 2'));

    const r2 = runHookCli(JSON.stringify({ hookEventName: 'Stop', conversationId: 'det', rootConversationId: 'det', terminationReason: 'NO_TOOL_CALL', fullyIdle: true }), tmpData);
    assert.equal(JSON.parse(r2.stdout).decision, 'continue');
    assert.ok(JSON.parse(r2.stdout).reason.includes('Round #2 / 2'));

    const r3 = runHookCli(JSON.stringify({ hookEventName: 'Stop', conversationId: 'det', rootConversationId: 'det', terminationReason: 'NO_TOOL_CALL', fullyIdle: true }), tmpData);
    assert.deepEqual(JSON.parse(r3.stdout), {}, '3rd call must stop at persistentMaxRounds=2 even without persistentActivatedAt in settings.json');

    const saved = JSON.parse(readFileSync(join(tmpData, 'persistent-sessions.json'), 'utf8'));
    assert.equal(saved.sessions.det.activationId, 1);
    assert.equal(saved.sessions.det.haltedReason, 'max_rounds');

    // Corrupt sessions file recovers cleanly; corrupt/oversized settings file fails open
    writeFileSync(join(tmpData, 'persistent-sessions.json'), '{not-json', 'utf8');
    const rec = runHookCli(JSON.stringify({ hookEventName: 'Stop', conversationId: 'det2', rootConversationId: 'det2', terminationReason: 'NO_TOOL_CALL', fullyIdle: true }), tmpData);
    assert.equal(JSON.parse(rec.stdout).decision, 'continue');

    writeFileSync(join(tmpData, 'settings.json'), 'x'.repeat(600 * 1024), 'utf8');
    const bigCfg = runHookCli(JSON.stringify({ hookEventName: 'Stop', conversationId: 'det3', rootConversationId: 'det3', terminationReason: 'NO_TOOL_CALL', fullyIdle: true }), tmpData);
    assert.equal(bigCfg.status, 0);
    assert.deepEqual(JSON.parse(bigCfg.stdout), {});
  } finally {
    rmSync(tmpData, { recursive: true, force: true });
  }
});

test('Hook respects paused/cancelled PreInvocation, tuned sustained-spin guard, anchored cancel phrases, and active-first pruning', () => {
  // Extended cancel phrases match standalone commands without false-positiving prose or unrelated /stop targets
  for (const yes of ['/stop', '/stop!', '/stop persistent', '/stop persistent mode', 'Please stop persistent mode。', 'pause persistent mode', 'deactivate persistent mode', '/pause', '/stop_persistent', '/cancel', '/cancel_persistent', '关掉持续模式', '暂停持续模式', '别再持续模式了', 'stop ∞ mode']) {
    assert.equal(isExplicitUserCancel(yes), true, `Expected cancel match for: ${yes}`);
  }
  for (const no of ['/stop the dev server', 'Write a unit test for stop persistent mode button', 'Please pause the video player', '/pause the timer', '不要改动这个文件', 'stop persistent mode and run tests']) {
    assert.equal(isExplicitUserCancel(no), false, `Expected NO cancel match for: ${no}`);
  }

  const cfg = { enabled: true, enablePersistentMode: true, persistentMode: true, persistentActivatedAt: 9001, persistentMaxRounds: 0 };

  // Paused session blocks both PreInvocation and Stop
  const pausedSessions = { p1: { activationId: 9001, injected: false, cancelled: false, paused: true, rounds: 1, updatedAtMs: 1000 } };
  assert.deepEqual(evaluateHookEvent({ hookEventName: 'PreInvocation', conversationId: 'p1', rootConversationId: 'p1' }, { config: cfg, sessions: pausedSessions, now: 2000 }).output, {});
  assert.deepEqual(evaluateHookEvent({ hookEventName: 'Stop', conversationId: 'p1', rootConversationId: 'p1', terminationReason: 'NO_TOOL_CALL', fullyIdle: true }, { config: cfg, sessions: pausedSessions, now: 2000 }).output, {});

  // Cancelled PreInvocation returns {} without mutating
  const cancelledSessions = { c1: { activationId: 9001, injected: false, cancelled: true, rounds: 1, updatedAtMs: 1000 } };
  const cPre = evaluateHookEvent({ hookEventName: 'PreInvocation', conversationId: 'c1', rootConversationId: 'c1' }, { config: cfg, sessions: cancelledSessions, now: 2000 });
  assert.deepEqual(cPre.output, {});
  assert.equal(cPre.mutated, false);

  // Sustained slow-loop breaker trips on 16th stop within 60s (15 continuations at 3.5s spacing)
  let sess = {};
  let now = 100_000;
  for (let i = 0; i < 15; i += 1) {
    const res = evaluateHookEvent(
      { hookEventName: 'Stop', conversationId: 'slowspin', rootConversationId: 'slowspin', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
      { config: cfg, sessions: sess, lang: 'en', now }
    );
    assert.equal(res.output.decision, 'continue', `Round ${i + 1} should continue before 15/60s cap`);
    sess = res.nextSessions;
    now += 3500; // >3s so rapid-spin breaker does NOT fire
  }
  const halted = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'slowspin', rootConversationId: 'slowspin', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: cfg, sessions: sess, lang: 'en', now }
  );
  assert.deepEqual(halted.output, {}, '16th stop inside 60s must trip sustained_spin guard');
  assert.equal(halted.nextSessions.slowspin.haltedReason, 'sustained_spin');

  // Pruning prefers keeping older active session ahead of newer cancelled sessions when exceeding 50 entries
  const many = {};
  many.keepActive = { activationId: 9001, injected: true, cancelled: false, paused: false, rounds: 2, updatedAtMs: 1 };
  for (let i = 0; i < 50; i += 1) {
    many[`old-cancel-${i}`] = { activationId: 9001, injected: true, cancelled: true, rounds: 0, updatedAtMs: 1000 + i };
  }
  const pruned = evaluateHookEvent(
    { hookEventName: 'Stop', conversationId: 'new-active', rootConversationId: 'new-active', terminationReason: 'NO_TOOL_CALL', fullyIdle: true },
    { config: cfg, sessions: many, lang: 'en', now: 200_000 }
  );
  assert.equal(Object.keys(pruned.nextSessions).length, 50);
  assert.ok(Object.hasOwn(pruned.nextSessions, 'keepActive'), 'Active session must outrank newer cancelled sessions during pruning');
  assert.ok(Object.hasOwn(pruned.nextSessions, 'new-active'));
});
