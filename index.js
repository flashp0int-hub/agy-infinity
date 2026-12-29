/**
 * DeepSeek Harness Host plugin for agy-infinity (Codex Effort Slider v1.4.0 + ∞ Persistent Mode).
 *
 * Registers:
 *  - an authenticated loopback RPC channel (`/agy-infinity`) for the browser Client;
 *  - `session/event` (`user/message` + `turn/end`) & `agent/turn-stopping` listeners that
 *    enforce v1.4.0 Goal Re-Audit & Harsh Self-Critique loops on top-level DSH Agents;
 *  - a DSH system prompt section injecting the goal-anchored directive while armed.
 *
 * All settings and session counters live in `$DSH_HOME/agy-infinity/data` (or the
 * configured `dataDir`), never inside DSH's profile patch file or `app.asar`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MAX_TRACKED_SESSIONS,
  PLUGIN_VERSION,
  atomicWriteJson,
  cloneSafeSessions,
  createConfigStore,
  pruneSessions,
  resolveEffectiveLanguage,
  resolvePluginDataDir,
  sanitizeConversationId,
  withSessionsLock,
} from './lib/store.mjs';
import {
  applyTurnEnd,
  buildPersistentUserMessage,
  buildPreInvocationPrompt,
  evaluateTurnStopping,
  evaluateUserMessage,
  extractDshMessageText,
  recoverOpeningGoalFromEvents,
} from './lib/dsh-persistent.mjs';

export const name = 'agy-infinity-dsh';
export const inject = ['connection'];

const RPC_CHANNEL = '/agy-infinity';
const RPC_ENDPOINTS = new Set([
  'state',
  'config',
  'config.update',
  'model.effort.set',
  'persistent.session',
]);
const VALID_SESSION_ACTIONS = new Set(['pause', 'resume', 'reset', 'clear-inactive']);

function resolveDataDir() {
  return resolvePluginDataDir({ env: process.env });
}

function readJsonFile(filePath) {
  try {
    if (!existsSync(filePath)) return null;
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function sessionsPathFor(dataDir) {
  return join(dataDir, 'persistent-sessions.json');
}

function readSessions(dataDir) {
  const raw = readJsonFile(sessionsPathFor(dataDir));
  const sessions = raw && typeof raw === 'object' && raw.sessions && typeof raw.sessions === 'object' && !Array.isArray(raw.sessions)
    ? raw.sessions
    : {};
  return cloneSafeSessions(sessions);
}

function persistSessions(dataDir, sessions) {
  const pruned = pruneSessions(sessions, MAX_TRACKED_SESSIONS);
  atomicWriteJson(sessionsPathFor(dataDir), {
    v: 1,
    sessions: pruned,
    updatedAt: new Date().toISOString(),
  });
  return pruned;
}

function languageFor(config) {
  return resolveEffectiveLanguage(config.language) === 'zh-CN' ? 'zh-CN' : 'en';
}

function isTopLevelAgent(agent) {
  try {
    const header = agent && agent.session && agent.session.header;
    if (!header || typeof header !== 'object') return true;
    return header.origin !== 'subagent' && (header.delegationDepth === undefined || header.delegationDepth === 0);
  } catch {
    return true;
  }
}

function summarize(config, sessions) {
  const activationId = config.persistentActivatedAt > 0 ? config.persistentActivatedAt : 1;
  const armed = Boolean(config.persistentMode && config.enablePersistentMode);
  const items = [];
  let activeSessions = 0;
  let totalRounds = 0;
  let pausedSessions = 0;
  let haltedSessions = 0;
  let cancelledSessions = 0;
  let lastRoundAt = null;
  let lastStopReason = null;
  for (const id of Object.keys(sessions)) {
    const s = sessions[id];
    if (!s || typeof s !== 'object') continue;
    const isCurrent = armed && Number(s.activationId || 0) === activationId;
    const rounds = Number.isFinite(Number(s.rounds)) && Number(s.rounds) > 0 ? Math.floor(Number(s.rounds)) : 0;
    let status = 'idle';
    if (s.cancelled) status = 'cancelled';
    else if (s.paused) status = 'paused';
    else if (s.haltedReason) status = 'halted';
    else if (!isCurrent) status = 'previous';
    else if (rounds > 0) status = 'active';
    if (isCurrent) {
      if (status === 'active') { activeSessions += 1; totalRounds += rounds; }
      else if (status === 'paused') pausedSessions += 1;
      else if (status === 'halted') haltedSessions += 1;
      else if (status === 'cancelled') cancelledSessions += 1;
      if (typeof s.lastRoundAt === 'string' && (!lastRoundAt || s.lastRoundAt > lastRoundAt)) lastRoundAt = s.lastRoundAt;
      if (typeof s.haltedReason === 'string' && s.haltedReason) lastStopReason = s.haltedReason;
      else if (typeof s.lastStopReason === 'string' && s.lastStopReason) lastStopReason = s.lastStopReason;
    }
    items.push({
      id,
      displayId: id.length > 18 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id,
      rounds,
      injected: Boolean(s.injected),
      cancelled: Boolean(s.cancelled),
      paused: Boolean(s.paused),
      activationId: Number(s.activationId || 0),
      isCurrentActivation: isCurrent,
      status,
      lastStopReason: typeof s.lastStopReason === 'string' ? s.lastStopReason.slice(0, 64) : null,
      haltedReason: typeof s.haltedReason === 'string' ? s.haltedReason.slice(0, 64) : null,
      consecutiveFastStops: Number(s.consecutiveFastStops || 0),
      startedAt: typeof s.startedAt === 'string' ? s.startedAt : null,
      lastRoundAt: typeof s.lastRoundAt === 'string' ? s.lastRoundAt : null,
      initialGoal: typeof s.initialGoal === 'string' && s.initialGoal.trim() ? s.initialGoal.trim().slice(0, 120) : null,
      latestUserNote: typeof s.latestUserNote === 'string' && s.latestUserNote.trim() ? s.latestUserNote.trim().slice(0, 100) : null,
      updatedAtMs: Number(s.updatedAtMs || 0),
    });
  }
  items.sort((a, b) => Number(b.isCurrentActivation) - Number(a.isCurrentActivation) || b.updatedAtMs - a.updatedAtMs);
  return {
    activeSessions,
    totalRounds,
    lastRoundAt,
    cancelledSessions,
    haltedSessions,
    pausedSessions,
    lastStopReason,
    sessions: items.slice(0, 20),
  };
}

/** Create the plugin instance bound to one data directory. Exported for tests. */
export function createDshPlugin({ dataDir = resolveDataDir(), logger = console } = {}) {
  const store = createConfigStore({ dataDir });
  const followupTimers = new Set();

  function currentState() {
    const config = store.getClientConfig();
    const sessions = readSessions(dataDir);
    return {
      version: PLUGIN_VERSION,
      platform: 'dsh',
      config,
      effectiveLanguage: resolveEffectiveLanguage(config.language),
      persistentStats: summarize(config, sessions),
    };
  }

  async function mutatePersistentSessions(action, convId) {
    return withSessionsLock(sessionsPathFor(dataDir), (acquired) => {
      if (!acquired) {
        return { ok: false, error: { code: 'busy', message: 'Persistent sessions file is busy', details: {} } };
      }
      const now = Date.now();
      const cfg = store.get();
      const sessions = readSessions(dataDir);
      if (action === 'clear-inactive') {
        const armed = Boolean(cfg.persistentMode && cfg.enablePersistentMode && cfg.persistentActivatedAt > 0);
        let affected = 0;
        for (const id of Object.keys(sessions)) {
          const s = sessions[id];
          const isCurrent = armed && Number(s.activationId || 0) === Number(cfg.persistentActivatedAt);
          if (s.cancelled || s.paused || s.haltedReason || !isCurrent) {
            delete sessions[id];
            affected += 1;
          }
        }
        if (affected > 0) persistSessions(dataDir, sessions);
        return { ok: true, value: { action, changed: affected > 0, affected, state: currentState() } };
      }
      if (!Object.hasOwn(sessions, convId)) {
        return { ok: false, error: { code: 'not-found', message: 'Session not found', details: {} } };
      }
      const s = { ...sessions[convId] };
      if (action === 'pause') {
        s.paused = true;
        s.lastStopReason = 'user_paused';
      } else if (action === 'resume') {
        s.paused = false;
        s.cancelled = false;
        s.haltedReason = null;
        s.consecutiveFastStops = 0;
        s.stopTimestamps = [];
        s.lastStopReason = 'resumed';
      } else if (action === 'reset') {
        s.paused = false;
        s.cancelled = false;
        s.rounds = 0;
        s.haltedReason = null;
        s.consecutiveFastStops = 0;
        s.stopTimestamps = [];
        s.lastRoundAt = null;
        s.lastRoundMs = 0;
        s.lastStopReason = 'reset';
      }
      s.updatedAtMs = now;
      sessions[convId] = s;
      persistSessions(dataDir, sessions);
      return { ok: true, value: { action, changed: true, affected: 1, state: currentState() } };
    });
  }

  function rpcHandler(endpoint, payload) {
    try {
      if (!RPC_ENDPOINTS.has(endpoint)) {
        return Promise.resolve({ ok: false, error: { code: 'bad-request', message: 'Unknown endpoint', details: {} } });
      }
      switch (endpoint) {
        case 'state':
        case 'config':
          return Promise.resolve({ ok: true, value: currentState() });
        case 'config.update': {
          const patch = payload && typeof payload === 'object' && payload.patch && typeof payload.patch === 'object' && !Array.isArray(payload.patch)
            ? payload.patch
            : {};
          store.update(patch, { throwOnPersistError: true });
          return Promise.resolve({ ok: true, value: currentState() });
        }
        case 'model.effort.set': {
          const model = payload && typeof payload.model === 'string' ? payload.model : '';
          const effort = payload && typeof payload.effort === 'string' ? payload.effort : '';
          if (!model || !effort) {
            return Promise.resolve({ ok: false, error: { code: 'bad-request', message: 'model and effort are required', details: {} } });
          }
          store.setModelEffort(model, effort, { throwOnPersistError: true });
          return Promise.resolve({ ok: true, value: currentState() });
        }
        case 'persistent.session': {
          const action = payload && typeof payload.action === 'string' ? payload.action : '';
          const sessionId = payload && typeof payload.sessionId === 'string' ? payload.sessionId : '';
          const convId = sanitizeConversationId(sessionId);
          if (!VALID_SESSION_ACTIONS.has(action)) {
            return Promise.resolve({ ok: false, error: { code: 'bad-request', message: 'Invalid session action', details: {} } });
          }
          if (action !== 'clear-inactive' && !convId) {
            return Promise.resolve({ ok: false, error: { code: 'bad-request', message: 'Invalid sessionId', details: {} } });
          }
          return mutatePersistentSessions(action, convId);
        }
        default:
          return Promise.resolve({ ok: false, error: { code: 'bad-request', message: 'Unknown endpoint', details: {} } });
      }
    } catch (err) {
      return Promise.resolve({
        ok: false,
        error: { code: err?.code || 'internal', message: err?.message || String(err), details: {} },
      });
    }
  }

  return {
    name,
    inject,
    store,
    dataDir,
    rpcHandler,
    currentState,
    async apply(ctx) {
      const safeWarn = (msg, err) => {
        try { logger?.warn?.(`[agy-infinity] ${msg}`, err?.message || err); } catch {}
      };

      // 1. Authenticated loopback RPC channel for the browser Client.
      ctx.inject(['connection'], (scope) => {
        try {
          scope.effect(() => scope.connection.rpc.handle(RPC_CHANNEL, rpcHandler), 'agy-infinity: RPC channel');
        } catch (err) {
          safeWarn('RPC channel registration failed', err);
        }
      });

      // 2. DSH system prompt section: injects the Goal Re-Audit & Harsh Self-Critique directive while armed.
      ctx.inject(['systemPrompt'], (scope) => {
        try {
          scope.effect(() => scope.systemPrompt.section({
            name: 'agy-infinity:persistent',
            order: 5000,
            interpolate: false,
            text: (assemblyContext) => {
              const cfg = store.get();
              if (!cfg.enabled || !cfg.enablePersistentMode || !cfg.persistentMode) return '';
              const sid = assemblyContext?.agent?.id || assemblyContext?.agent?.session?.id || assemblyContext?.session?.id || assemblyContext?.sessionId || '';
              let initialGoal = '';
              if (sid) {
                const sess = readSessions(dataDir)[sid];
                if (sess && typeof sess.initialGoal === 'string') initialGoal = sess.initialGoal;
              }
              if (!initialGoal && Array.isArray(assemblyContext?.session?.events)) {
                initialGoal = recoverOpeningGoalFromEvents(assemblyContext.session.events);
              }
              return buildPreInvocationPrompt(languageFor(cfg), cfg.persistentStrategy, { initialGoal });
            },
          }), 'agy-infinity: persistent prompt section');
        } catch (err) {
          safeWarn('system prompt section registration failed', err);
        }
      });

      // 3. Session event tracking (`user/message` goal anchors/cancels + `turn/end`) & native turn-stopping loop.
      ctx.inject(['agents'], (scope) => {
        scope.effect(() => scope.on('session/event', (session, event) => {
          try {
            const cfg = store.get();
            if (!cfg.enabled || !cfg.enablePersistentMode || !cfg.persistentMode) return;
            const id = session?.id;
            if (!id) return;
            const activationId = cfg.persistentActivatedAt > 0 ? cfg.persistentActivatedAt : 1;

            if (event?.type === 'user/message') {
              if (event.surfaceOp && event.surfaceOp !== 'append') return;
              const rawText = extractDshMessageText(event.data?.content ?? event.data?.message?.content);
              const sourceKind = event.data?.source?.kind;
              void withSessionsLock(sessionsPathFor(dataDir), (acquired) => {
                if (!acquired) return;
                const fresh = readSessions(dataDir);
                const res = evaluateUserMessage({
                  config: cfg,
                  session: fresh[id],
                  rawText,
                  sourceKind,
                  now: Date.now(),
                });
                if (!res.mutated) return;
                fresh[id] = res.nextSession;
                persistSessions(dataDir, fresh);
              });
              return;
            }

            if (event?.type !== 'turn/end') return;
            void withSessionsLock(sessionsPathFor(dataDir), (acquired) => {
              if (!acquired) return;
              const fresh = readSessions(dataDir);
              const existing = fresh[id];
              if (!existing || Number(existing.activationId || 0) !== activationId) return;
              const halted = applyTurnEnd(existing, event.data?.reason, Date.now());
              if (!halted) return;
              fresh[id] = halted;
              persistSessions(dataDir, fresh);
            });
          } catch (err) {
            safeWarn('session event handling failed', err);
          }
        }), 'agy-infinity: session event tracking');

        scope.effect(() => scope.on('agent/turn-stopping', async ({ agent, signal }) => {
          try {
            if (signal?.aborted) return;
            if (!isTopLevelAgent(agent)) return;
            const cfg = store.get();
            if (!cfg.enabled || !cfg.enablePersistentMode || !cfg.persistentMode) return;
            const id = agent?.id || agent?.session?.id;
            if (!id) return;
            const events = Array.isArray(agent?.session?.events) ? agent.session.events : null;
            let evaluation = null;
            let saved = false;
            await withSessionsLock(sessionsPathFor(dataDir), (acquired) => {
              if (!acquired) return;
              const fresh = readSessions(dataDir);
              evaluation = evaluateTurnStopping({
                config: cfg,
                session: fresh[id],
                events,
                lang: languageFor(cfg),
                now: Date.now(),
              });
              if (!evaluation.mutated) return;
              fresh[id] = evaluation.nextSession;
              persistSessions(dataDir, fresh);
              saved = true;
            });
            if (!saved || !evaluation || evaluation.action !== 'continue') return;
            const timer = setImmediate(() => {
              followupTimers.delete(timer);
              try {
                if (signal?.aborted) return;
                const message = buildPersistentUserMessage({
                  text: evaluation.reason,
                  summary: `∞ Persistent · Goal Re-Audit #${evaluation.nextSession.rounds}`,
                });
                agent.followup(message);
              } catch (err) {
                safeWarn('followup failed', err);
              }
            });
            timer.unref?.();
            followupTimers.add(timer);
          } catch (err) {
            safeWarn('turn-stopping handling failed', err);
          }
        }), 'agy-infinity: persistent turn-stopping');
      });

      // Clean up pending timers on plugin disposal.
      ctx.effect(() => () => {
        for (const timer of followupTimers) clearImmediate(timer);
        followupTimers.clear();
      }, 'agy-infinity: followup timers');
    },
  };
}

export function apply(ctx, config = {}) {
  const dataDir = typeof config?.dataDir === 'string' && config.dataDir ? config.dataDir : resolveDataDir();
  const plugin = createDshPlugin({ dataDir, logger: ctx?.logger });
  return plugin.apply(ctx);
}
