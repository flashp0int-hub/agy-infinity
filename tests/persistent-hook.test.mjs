import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { evaluateHookEvent, isExecutedDirectly, isExplicitUserCancel } from '../scripts/persistent-hook.mjs';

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
