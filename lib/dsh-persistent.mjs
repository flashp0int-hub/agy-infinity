/**
 * DSH adaptation of the v1.4.0 ∞ Persistent Mode engine (Goal Re-Audit & Harsh Self-Critique).
 *
 * Pure, host-side state machine shared by the DSH Host plugin and tests.
 * Reuses the audited v1.4.0 directive builder, secret-redacting goal anchor
 * sanitizer, cancel parser, and quota detector from `scripts/persistent-hook.mjs`
 * while driving DSH's native `session/event` and `agent/turn-stopping` hooks.
 */
import { randomUUID } from 'node:crypto';
import {
  QUOTA_ERROR_RE,
  buildPreInvocationPrompt,
  buildStopContinuationReason,
  isExplicitUserCancel,
  sanitizeGoalSnippet,
} from '../scripts/persistent-hook.mjs';

export const FAST_STOP_WINDOW_MS = 3000;
export const MAX_CONSECUTIVE_FAST_STOPS = 3;
export const SUSTAINED_SPIN_WINDOW_MS = 60_000;
export const MAX_STOPS_IN_WINDOW = 15;
export const MAX_STOP_TIMESTAMPS = 16;
export const MAX_INITIAL_GOAL_CHARS = 240;
export const MAX_LATEST_NOTE_CHARS = 160;
export const PERSISTENT_SOURCE_KIND = 'agy-infinity-persistent';

/** Canonical ordering for ranking adapter-advertised reasoning efforts. */
const EFFORT_RANK = Object.freeze({
  off: 0,
  none: 0,
  minimal: 1,
  low: 2,
  medium: 3,
  high: 4,
  xhigh: 5,
  extra: 6,
  max: 7,
  ultra: 8,
});

export function normalizeStopTimestamps(raw, now) {
  if (!Array.isArray(raw)) return [];
  const cutoff = now - SUSTAINED_SPIN_WINDOW_MS;
  return raw
    .filter(t => typeof t === 'number' && Number.isFinite(t) && t >= cutoff && t <= now + 5000)
    .slice(-MAX_STOP_TIMESTAMPS);
}

/** Extract plain text from DSH message content blocks or string payloads. */
export function extractDshMessageText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts = [];
  for (const block of content) {
    if (typeof block === 'string') {
      if (block.trim()) parts.push(block);
    } else if (block && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
      if (block.text.trim()) parts.push(block.text);
    }
  }
  return parts.join('\n');
}

/** Returns true if a DSH `user/message` source kind represents a real human message. */
export function isRealUserSourceKind(sourceKind) {
  if (!sourceKind) return true;
  return sourceKind === 'user' || sourceKind === 'user-question-reply';
}

/**
 * Recover the conversation's TRUE opening user request by scanning DSH
 * `session.events` forward from index 0 (ignoring plugin notices & cancels).
 */
export function recoverOpeningGoalFromEvents(events, maxChars = MAX_INITIAL_GOAL_CHARS) {
  if (!Array.isArray(events) || events.length === 0) return '';
  for (let i = 0; i < events.length && i < 200; i += 1) {
    const ev = events[i];
    if (!ev || typeof ev !== 'object' || ev.type !== 'user/message') continue;
    if (ev.surfaceOp && ev.surfaceOp !== 'append') continue;
    const kind = ev.data?.source?.kind;
    if (!isRealUserSourceKind(kind)) continue;
    const raw = extractDshMessageText(ev.data?.content ?? ev.data?.message?.content);
    const cleaned = sanitizeGoalSnippet(raw, maxChars);
    if (cleaned && !isExplicitUserCancel(cleaned)) return cleaned;
  }
  return '';
}

/** Build a fresh per-session persistent record for one activation. */
export function createSessionState(activationId, now) {
  return {
    activationId,
    injected: true,
    cancelled: false,
    paused: false,
    rounds: 0,
    startedAt: new Date(now).toISOString(),
    lastRoundAt: null,
    lastRoundMs: 0,
    consecutiveFastStops: 0,
    stopTimestamps: [],
    lastStopReason: null,
    haltedReason: null,
    initialGoal: '',
    initialGoalFromHistory: false,
    latestUserNote: '',
    updatedAtMs: now,
  };
}

/**
 * Normalize an existing session record against the current activation.
 * Re-arming resets counters while preserving `injected` and captured goal anchors.
 */
export function normalizeSessionState(raw, activationId, now) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Number(raw.activationId || 0) !== activationId) {
    const fresh = createSessionState(activationId, now);
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      fresh.initialGoal = typeof raw.initialGoal === 'string' ? raw.initialGoal : '';
      fresh.initialGoalFromHistory = Boolean(raw.initialGoalFromHistory);
      fresh.latestUserNote = typeof raw.latestUserNote === 'string' ? raw.latestUserNote : '';
    }
    return fresh;
  }
  const rounds = Number.isFinite(Number(raw.rounds)) && Number(raw.rounds) > 0 ? Math.floor(Number(raw.rounds)) : 0;
  return {
    activationId,
    injected: true,
    cancelled: Boolean(raw.cancelled),
    paused: Boolean(raw.paused),
    rounds,
    startedAt: typeof raw.startedAt === 'string' ? raw.startedAt : new Date(now).toISOString(),
    lastRoundAt: typeof raw.lastRoundAt === 'string' ? raw.lastRoundAt : null,
    lastRoundMs: Number.isFinite(Number(raw.lastRoundMs)) ? Number(raw.lastRoundMs) : 0,
    consecutiveFastStops: Number.isFinite(Number(raw.consecutiveFastStops)) ? Math.max(0, Math.floor(Number(raw.consecutiveFastStops))) : 0,
    stopTimestamps: normalizeStopTimestamps(raw.stopTimestamps, now),
    lastStopReason: typeof raw.lastStopReason === 'string' ? raw.lastStopReason : null,
    haltedReason: typeof raw.haltedReason === 'string' ? raw.haltedReason : null,
    initialGoal: typeof raw.initialGoal === 'string' ? raw.initialGoal : '',
    initialGoalFromHistory: Boolean(raw.initialGoalFromHistory),
    latestUserNote: typeof raw.latestUserNote === 'string' ? raw.latestUserNote : '',
    updatedAtMs: Number.isFinite(Number(raw.updatedAtMs)) ? Number(raw.updatedAtMs) : now,
  };
}

/**
 * Update goal anchors / handle explicit user cancel on real DSH `user/message` events.
 * Always ignores plugin-generated followup messages (`agy-infinity-persistent`).
 */
export function evaluateUserMessage({ config, session, rawText, sourceKind, now = Date.now() }) {
  const empty = { action: 'noop', nextSession: session || null, mutated: false };
  if (!config || !config.enabled || !config.enablePersistentMode || !config.persistentMode) return empty;
  if (!isRealUserSourceKind(sourceKind)) return empty;
  if (typeof rawText !== 'string' || !rawText.trim()) return empty;

  const activationId = Number(config.persistentActivatedAt) > 0 ? Number(config.persistentActivatedAt) : 1;
  const state = normalizeSessionState(session, activationId, now);

  if (isExplicitUserCancel(rawText)) {
    state.cancelled = true;
    state.lastStopReason = 'user_cancel';
    state.haltedReason = 'user_cancel';
    state.updatedAtMs = now;
    return { action: 'cancel', nextSession: state, mutated: true };
  }

  if (state.cancelled || state.paused) return empty;

  const cleanGoal = sanitizeGoalSnippet(rawText, MAX_INITIAL_GOAL_CHARS);
  if (!cleanGoal) return empty;

  let mutated = false;
  if (!state.initialGoal) {
    state.initialGoal = cleanGoal;
    mutated = true;
  } else if (cleanGoal !== state.initialGoal) {
    const cleanNote = sanitizeGoalSnippet(rawText, MAX_LATEST_NOTE_CHARS);
    if (cleanNote && cleanNote !== state.latestUserNote) {
      state.latestUserNote = cleanNote;
      mutated = true;
    }
  }
  if (!mutated) return empty;
  state.updatedAtMs = now;
  return { action: 'record', nextSession: state, mutated: true };
}

/**
 * Decide what the Host should do at DSH's `agent/turn-stopping` boundary.
 * Never throws. Returns `{ action, reason, nextSession, mutated }`.
 */
export function evaluateTurnStopping({ config, session, events = null, lang = 'en', now = Date.now() }) {
  const empty = { action: 'noop', reason: null, nextSession: session || null, mutated: false };
  if (!config || !config.enabled || !config.enablePersistentMode || !config.persistentMode) return empty;

  const activationId = Number(config.persistentActivatedAt) > 0 ? Number(config.persistentActivatedAt) : 1;
  const state = normalizeSessionState(session, activationId, now);
  if (state.cancelled || state.paused) return empty;

  // Backfill the true Turn-1 opening goal from session events if available and not yet confirmed.
  if (Array.isArray(events) && events.length > 0 && !state.initialGoalFromHistory) {
    const openingGoal = recoverOpeningGoalFromEvents(events, MAX_INITIAL_GOAL_CHARS);
    if (openingGoal) {
      if (state.initialGoal && state.initialGoal !== openingGoal && !state.latestUserNote) {
        state.latestUserNote = sanitizeGoalSnippet(state.initialGoal, MAX_LATEST_NOTE_CHARS);
      }
      state.initialGoal = openingGoal;
      state.initialGoalFromHistory = true;
    }
  }

  const maxRounds = Number.isInteger(config.persistentMaxRounds) && config.persistentMaxRounds > 0
    ? config.persistentMaxRounds
    : 0;
  if (maxRounds > 0 && state.rounds >= maxRounds) {
    state.haltedReason = 'max_rounds';
    state.lastStopReason = 'max_rounds';
    state.updatedAtMs = now;
    return { action: 'halt', reason: 'max_rounds', nextSession: state, mutated: true };
  }

  const prevLastRoundMs = Number(state.lastRoundMs || 0);
  const isFastStop = prevLastRoundMs > 0 && (now - prevLastRoundMs) < FAST_STOP_WINDOW_MS;
  const nextFastStops = isFastStop ? state.consecutiveFastStops + 1 : 0;
  if (nextFastStops >= MAX_CONSECUTIVE_FAST_STOPS) {
    state.consecutiveFastStops = nextFastStops;
    state.lastRoundMs = now;
    state.haltedReason = 'rapid_spin';
    state.lastStopReason = 'rapid_spin';
    state.updatedAtMs = now;
    return { action: 'halt', reason: 'rapid_spin', nextSession: state, mutated: true };
  }

  const recentStops = normalizeStopTimestamps(state.stopTimestamps, now);
  if (recentStops.length >= MAX_STOPS_IN_WINDOW) {
    state.stopTimestamps = recentStops;
    state.lastRoundMs = now;
    state.haltedReason = 'sustained_spin';
    state.lastStopReason = 'sustained_spin';
    state.updatedAtMs = now;
    return { action: 'halt', reason: 'sustained_spin', nextSession: state, mutated: true };
  }

  recentStops.push(now);
  state.rounds += 1;
  state.lastRoundAt = new Date(now).toISOString();
  state.lastRoundMs = now;
  state.consecutiveFastStops = nextFastStops;
  state.stopTimestamps = recentStops.slice(-MAX_STOP_TIMESTAMPS);
  state.lastStopReason = 'continuing';
  state.haltedReason = null;
  state.updatedAtMs = now;

  return {
    action: 'continue',
    reason: buildStopContinuationReason(state.rounds, lang, {
      maxRounds,
      strategy: config.persistentStrategy || 'recursive',
      initialGoal: state.initialGoal,
      latestUserNote: state.latestUserNote,
    }),
    nextSession: state,
    mutated: true,
  };
}

/**
 * Map a DSH `turn/end` reason to a persistent halt record.
 * Returns null when the session should stay active (normal completion).
 */
export function evaluateTurnEndReason(reason) {
  if (!reason || typeof reason !== 'object') return null;
  switch (reason.kind) {
    case 'completed':
      return null;
    case 'aborted': {
      const inner = reason.reason && typeof reason.reason === 'object' ? reason.reason.kind : '';
      return inner === 'user' ? { cancelled: true, reason: 'user_cancel' } : { cancelled: false, reason: 'hard_stop:aborted' };
    }
    case 'error': {
      const error = reason.error;
      let text = '';
      try { text = JSON.stringify(error); } catch { text = String(error); }
      if (QUOTA_ERROR_RE.test(text)) return { cancelled: false, reason: 'quota_exhausted' };
      return { cancelled: false, reason: 'runtime_error' };
    }
    case 'max-tokens':
      return { cancelled: false, reason: 'max_tokens' };
    case 'blocked':
      return { cancelled: false, reason: 'hard_stop:blocked' };
    case 'interrupted':
      return { cancelled: false, reason: 'hard_stop:interrupted' };
    default:
      return { cancelled: false, reason: `hard_stop:${String(reason.kind || 'unknown').slice(0, 32)}` };
  }
}

/** Apply a turn-end halt record to a persistent session record. */
export function applyTurnEnd(state, reason, now = Date.now()) {
  const halt = evaluateTurnEndReason(reason);
  if (!halt || !state || typeof state !== 'object') return null;
  const next = { ...state };
  if (halt.cancelled) next.cancelled = true;
  next.lastStopReason = halt.reason;
  next.haltedReason = halt.reason;
  next.updatedAtMs = now;
  return next;
}

/** Rank an adapter-advertised effort id; unknown ids rank below known levels. */
export function effortRank(id) {
  const key = String(id || '').trim().toLowerCase();
  return Object.hasOwn(EFFORT_RANK, key) ? EFFORT_RANK[key] : -1;
}

/** Return the highest real native reasoning effort advertised for a model. */
export function highestEffortForModel(modelInfo) {
  const efforts = modelInfo && modelInfo.reasoning && Array.isArray(modelInfo.reasoning.efforts)
    ? modelInfo.reasoning.efforts
    : [];
  const usable = efforts.filter(e => e && typeof e.id === 'string' && effortRank(e.id) > 0);
  if (usable.length === 0) return undefined;
  let best = usable[0];
  for (const effort of usable) {
    if (effortRank(effort.id) >= effortRank(best.id)) best = effort;
  }
  return best.id;
}

/** Return the model's default effort when advertised, else undefined. */
export function defaultEffortForModel(modelInfo) {
  return modelInfo && modelInfo.reasoning && typeof modelInfo.reasoning.defaultEffort === 'string'
    ? modelInfo.reasoning.defaultEffort
    : undefined;
}

/**
 * Build a plain DSH UserMessage (no runtime package import needed).
 * Custom source kind ensures our injected rounds never overwrite `initialGoal`.
 */
export function buildPersistentUserMessage({ kind = PERSISTENT_SOURCE_KIND, text, summary }) {
  return {
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source: {
      kind,
      form: 'notice',
      summary: String(summary || '∞ Persistent · Goal Re-Audit').slice(0, 120),
    },
  };
}

export { buildPreInvocationPrompt, buildStopContinuationReason, isExplicitUserCancel, sanitizeGoalSnippet };
