/**
 * agy-powertools-mods-codex-effort-slider — Renderer UI Engine (v1.4.0)
 *
 * Non-intrusive, pure DOM API (zero innerHTML / outerHTML / eval / network)
 * 1:1 Codex-style model selector, luminous reasoning-effort slider, and
 * Persistent Mode (∞) isolation-barrier (repulsion-then-snap + confirmation)
 * cosmic-nebula control for Antigravity Desktop.
 *
 * Architecture & Safety Highlights:
 *  - Zero-specificity `:where()` button reset; calibrated Light & Dark contrast.
 *  - Exact Codex geometry (296px width, 116px slider card, 21px radius, 26px recessed rail,
 *    30px 2px-crowning knob with subtle sheen, 12px clean negative-space isolation gap, and
 *    34px sculptural ∞ orb with SVG charge arc that resists first via magnetic repulsion before
 *    snapping into a full-width deep cosmic nebula rail on confirmed entry).
 *  - Persistent Mode (∞) selects the active model's highest enabled native Antigravity
 *    reasoning effort and persists `persistentMode: true` to local plugin settings so
 *    Antigravity's official `hooks.json` (`PreInvocation` + `Stop`) enforces goal-re-auditing
 *    harsh self-critique rounds until quota exhaustion, cap, or explicit user stop.
 *  - Antigravity 2.42/2.43 safety: Orchestrator & context-window (`· 1M`) native deferral,
 *    split-pane Fiber isolation, coalesced DOM fallback with guaranteed cloak cleanup,
 *    zero React text-node mutation, throttled MutationObserver, complete clean `dispose()`.
 */
(function (root) {
  'use strict';

  var INSTANCE_KEY = '__ptmodCodexEffortSlider';
  var CONFIG_KEY = '__ptmodCodexEffortSliderBoot';
  var BRIDGE_FN = '__ptmodCodexSliderBridge';
  var STYLE_ID = 'ptmod-ces-styles';
  var STORAGE_KEY = 'ptmod.codexEffortSlider.settings.v1';
  var SETTINGS_EVENT = 'ptmod:codex-effort-slider:settings';
  var BUNDLE_VERSION = (root && root[CONFIG_KEY] && typeof root[CONFIG_KEY].bundleVersion === 'string')
    ? root[CONFIG_KEY].bundleVersion
    : '1.4.0';

  /* ── Exact Official Codex Geometry & Repulsion-Barrier Physics Constants ── */
  var POPOVER_WIDTH = 296;
  var EFFORT_PANE_HEIGHT = 116;
  var RAIL_HEIGHT = 26;
  var KNOB_SIZE = 30;
  var KNOB_RADIUS = KNOB_SIZE / 2;
  var INFINITY_BTN_SIZE = 34;
  var BARRIER_SLOT_WIDTH = 12;
  var BARRIER_DEADZONE_PX = 4;
  var BARRIER_SNAP_DEFAULT_PX = 38;
  var BARRIER_EXIT_HYSTERESIS_PX = 20;
  var CONFIRM_TIMEOUT_MS = 6500;
  var RING_CIRCUMFERENCE = 97.39;
  var GOLDEN_RATIO = 0.6180339887498949;
  var DETENT_THIRD = 1 / 3;
  var MAX_FRAME_DT = 0.05;
  var QUOTA_WARNING_MS = 1800;
  var BURST_DURATION_MS = 520;
  var SYNC_THROTTLE_MS = 100;
  var WHEEL_THRESHOLD = 36;
  var WHEEL_IDLE_RESET_MS = 180;
  var WHEEL_STEP_COOLDOWN_MS = 140;

  var EFFORT_ORDER = ['off', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'extra', 'max', 'ultra'];
  var EFFORT_LABEL_RE = /^(.*?)\s*\((off|none|minimal|low|medium|high|xhigh|extra(?:\s+high)?|max|ultra)(?:\s+thinking)?\)\s*$/i;
  /* Mathematically symmetric, C1-smooth lemniscate ribbon (viewBox 0 0 28 16) */
  var INFINITY_SVG_VIEWBOX = '0 0 28 16';
  var INFINITY_SVG_PATH = 'M14 8C11.4 4.1 8.8 2.4 6.2 2.4 3.3 2.4 1.6 4.7 1.6 8c0 3.3 1.7 5.6 4.6 5.6 2.6 0 5.2-1.7 7.8-5.6 2.6-3.9 5.2-5.6 7.8-5.6 2.9 0 4.6 2.3 4.6 5.6 0 3.3-1.7 5.6-4.6 5.6-2.6 0-5.2-1.7-7.8-5.6Z';

  var MOTION_PRESETS = {
    full: { K: 22, A: 145, k: 42, amax: 260, vmax: 6.5, epsX: 0.0014, epsV: 0.018 },
    fast: { K: 52, A: 420, k: 56, amax: 320, vmax: 11.0, epsX: 0.0018, epsV: 0.03 },
    quick: { K: 1e5, A: 1e7, k: 1e5, amax: 1e7, vmax: 1e5, epsX: 0.001, epsV: 1e4 },
  };

  /* Inline stroked SVG chevron URIs for open composer pill (exact match to native chevron) */
  var CHEVRON_SVG_LIGHT = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
  var CHEVRON_SVG_DARK = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23a1a1aa' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";

  var I18N = {
    'zh-CN': {
      selectModel: '选择模型',
      selectEffort: '选择强度',
      reasoningEffort: '思考强度',
      dialogLabel: '模型与思考强度',
      modelsListLabel: '可用模型',
      resetDefault: '重置为默认',
      quotaWarning: '更快消耗使用额度',
      quotaResetAt: '{label} 的额度将于 {time} 重置',
      quotaReached: '{label} 已达额度上限',
      customBadge: '自定义',
      filterPlaceholder: '筛选模型…',
      noMatchingModels: '无匹配模型',
      persistentTitle: '持续',
      persistentTooltip: '持续模式（点击确认进入）',
      persistentConfirmTooltip: '再次点击确认进入持续模式',
      persistentExitTooltip: '点击或向左拖回以退出持续模式',
      persistentConfirmTitle: '进入持续模式？',
      persistentConfirmClickSub: '再点 ∞ 或拉过屏障确认',
      persistentConfirmKeySub: '再按 → 或 Enter 确认进入',
      persistentRepelSub: '继续右拉以突破隔离屏障',
      persistentReleaseSub: '松手确认进入持续模式',
      persistentBadge: '∞ 持续',
      persistentAria: '持续模式（隔离屏障保护，确认后锁定最高档位并持续自审）',
      persistentConfirmAria: '再次点击确认进入持续模式',
      persistentValueText: '持续模式（锁定最高原生档位并持续重审目标）',
      persistentValueTextWithEffort: '持续模式（已锁定 {effort} 并持续重审目标）',
      persistentFixedToggle: '持续模式',
      persistentFixedConfirm: '确认开启 ∞',
      preferences: '滑块设置',
      viewUsage: '查看额度',
      nativeMenu: '原生菜单',
      back: '返回',
      fixedEffort: '此模型为固定思考强度',
      emptyModels: '未检测到可用模型',
      entryModeLabel: '默认视图',
      entrySliderFirst: '先调思考条',
      entryModelFirst: '先选模型',
      motionLabel: '滑块手感',
      motionFull: '平滑阻尼',
      motionFast: '快速吸附',
      motionQuick: '极简直跳',
      ticksLabel: '刻度圆点',
      ticksCodex: '原版',
      ticksDim: '柔和',
      ticksHidden: '隐藏已过',
      languageLabel: '界面语言',
      langAuto: '自动',
      langZh: '中文',
      langEn: 'EN',
      togglesLabel: '细节与模式',
      togglePersistent: '持续模式 ∞ 按钮',
      toggleSparkles: '最高档极光与星尘',
      toggleWarning: '高耗档额度提示',
      toggleOpenLabel: '展开显示「选择强度」',
      toggleRemember: '按模型记住思考强度',
      restoreDefaults: '恢复默认',
      effortNames: {
        off: '关闭', none: '关闭', minimal: '极轻',
        low: '低', medium: '中', high: '高',
        xhigh: '极高', extra: '极高', max: '最高', ultra: 'Ultra',
        persistent: '持续',
      },
      effortShort: {
        off: '关', none: '关', minimal: '极轻',
        low: '低', medium: '中', high: '高',
        xhigh: '极高', extra: '极高', max: '最高', ultra: 'Ultra',
        persistent: '∞ 持续',
      },
    },
    en: {
      selectModel: 'Select model',
      selectEffort: 'Select effort',
      reasoningEffort: 'Reasoning effort',
      dialogLabel: 'Model and reasoning effort',
      modelsListLabel: 'Available models',
      resetDefault: 'Reset to default',
      quotaWarning: 'Consumes usage limits faster',
      quotaResetAt: 'Quota for {label} resets at {time}',
      quotaReached: 'Quota reached for {label}',
      customBadge: 'Custom',
      filterPlaceholder: 'Filter models…',
      noMatchingModels: 'No matching models',
      persistentTitle: 'Persistent',
      persistentTooltip: 'Persistent mode (click to confirm)',
      persistentConfirmTooltip: 'Click again to enter Persistent mode',
      persistentExitTooltip: 'Click or drag left to exit Persistent',
      persistentConfirmTitle: 'Enter Persistent?',
      persistentConfirmClickSub: 'Click ∞ again to confirm',
      persistentConfirmKeySub: 'Press → or Enter to confirm',
      persistentRepelSub: 'Pull further past barrier',
      persistentReleaseSub: 'Release to confirm Persistent',
      persistentBadge: '∞ Persistent',
      persistentAria: 'Persistent mode (isolated barrier; confirm to lock max effort and continuously re-audit goal)',
      persistentConfirmAria: 'Click again to confirm Persistent mode',
      persistentValueText: 'Persistent mode (locked to highest native effort with goal re-audit)',
      persistentValueTextWithEffort: 'Persistent mode (locked to {effort} with goal re-audit)',
      persistentFixedToggle: 'Persistent',
      persistentFixedConfirm: 'Confirm ∞',
      preferences: 'Slider preferences',
      viewUsage: 'View Usage',
      nativeMenu: 'Native menu',
      back: 'Back',
      fixedEffort: 'Fixed reasoning effort',
      emptyModels: 'No models available',
      entryModeLabel: 'Default view',
      entrySliderFirst: 'Slider first',
      entryModelFirst: 'Model first',
      motionLabel: 'Slider motion',
      motionFull: 'Smooth',
      motionFast: 'Fast',
      motionQuick: 'Instant',
      ticksLabel: 'Detent dots',
      ticksCodex: 'Codex',
      ticksDim: 'Uniform',
      ticksHidden: 'Hide passed',
      languageLabel: 'Language',
      langAuto: 'Auto',
      langZh: '中文',
      langEn: 'EN',
      togglesLabel: 'Details & modes',
      togglePersistent: 'Persistent mode (∞)',
      toggleSparkles: 'Top-tier aurora & sparkles',
      toggleWarning: 'Quota speed notice',
      toggleOpenLabel: '"Select effort" when open',
      toggleRemember: 'Remember effort per model',
      restoreDefaults: 'Reset defaults',
      effortNames: {
        off: 'Off', none: 'Off', minimal: 'Minimal',
        low: 'Low', medium: 'Medium', high: 'High',
        xhigh: 'Extra', extra: 'Extra', max: 'Max', ultra: 'Ultra',
        persistent: 'Persistent',
      },
      effortShort: {
        off: 'Off', none: 'Off', minimal: 'Min',
        low: 'Low', medium: 'Medium', high: 'High',
        xhigh: 'Extra', extra: 'Extra', max: 'Max', ultra: 'Ultra',
        persistent: '∞ Persistent',
      },
    },
  };

  var DEFAULT_SETTINGS = {
    v: 1,
    enabled: true,
    entryMode: 'slider-first',
    motion: 'full',
    reachedTicks: 'codex',
    showQuotaWarning: true,
    showSelectEffortLabel: true,
    showSparkles: true,
    rememberPerModelEffort: true,
    enablePersistentMode: true,
    persistentMode: false,
    persistentActivatedAt: 0,
    persistentMaxRounds: 0,
    persistentStrategy: 'recursive',
    language: 'auto',
    effectiveLanguage: '',
    modelEfforts: {},
  };

  /* ── Pure Math, Detents, Kinematics & 18-Star Bokeh Starfield ─────────── */
  function clamp01(v) {
    var n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n >= 1 ? 1 : n;
  }

  function clampAbs(v, limit) {
    if (v > limit) return limit;
    return v < -limit ? -limit : v;
  }

  function pctFromIndex(index, count) {
    var n = Number(count) || 0;
    if (n <= 1) return 0;
    var i = Math.max(0, Math.min(n - 1, Math.round(Number(index) || 0)));
    return i / (n - 1);
  }

  function indexFromPct(pct, count) {
    var n = Number(count) || 0;
    if (n <= 1) return 0;
    return Math.max(0, Math.min(n - 1, Math.round(clamp01(pct) * (n - 1))));
  }

  function detentTargetIndex(posFloat, currentIndex, count, third) {
    var n = Number(count) || 0;
    if (n <= 1) return 0;
    var th = typeof third === 'number' && third > 0 && third < 0.5 ? third : DETENT_THIRD;
    var cur = Math.max(0, Math.min(n - 1, typeof currentIndex === 'number' ? currentIndex : 0));
    var p = Math.max(0, Math.min(n - 1, Number(posFloat) || 0));
    if (p >= cur + th) return Math.min(n - 1, Math.max(cur + 1, Math.round(p)));
    if (p <= cur - (1 - th)) return Math.max(0, Math.min(cur - 1, Math.round(p)));
    return cur;
  }

  function motionStep(m, dt, p) {
    var e = m.target - m.x;
    var vAbs = p.K * Math.abs(e);
    var brake = Math.sqrt(2 * p.A * Math.abs(e));
    if (brake < vAbs) vAbs = brake;
    if (vAbs > p.vmax) vAbs = p.vmax;
    var vDesired = e > 0 ? vAbs : (e < 0 ? -vAbs : 0);
    m.a = clampAbs(p.k * (vDesired - m.v), p.amax);
    m.v = clampAbs(m.v + m.a * dt, p.vmax);
    if (e !== 0 && Math.abs(m.v * dt) >= Math.abs(e)) {
      m.x = m.target;
      m.v = 0;
      m.a = 0;
      return m;
    }
    var raw = m.x + m.v * dt;
    var clamped = raw < 0 ? 0 : (raw > 1 ? 1 : raw);
    if (clamped !== raw && ((clamped === 0 && m.v < 0) || (clamped === 1 && m.v > 0))) {
      m.v = 0;
      m.a = 0;
    }
    m.x = clamped;
    if (Math.abs(m.target - m.x) < p.epsX && Math.abs(m.v) < p.epsV) {
      m.x = m.target;
      m.v = 0;
      m.a = 0;
    }
    return m;
  }

  function motionSettled(m, p) {
    return Math.abs(m.target - m.x) < p.epsX && Math.abs(m.v) < p.epsV;
  }

  /**
   * Two-stage Codex Persistent Mode isolation barrier physics ("先斥力、再吸附"):
   *  - overshoot <= deadzone: normal rail behavior
   *  - deadzone < overshoot < snapThreshold: repulsive zone where the thumb first
   *    pushes slightly BACKWARD against the user's pull while the ∞ button retreats
   *    and charges its violet ring, then yields slowly under rubber tension before
   *    magnetic break-through. Releasing in this zone springs back cleanly.
   *  - overshoot >= snapThreshold: repulsion flips to magnetic snap-in with hysteresis.
   */
  function evaluatePersistentBarrier(overshootPx, wasSnapped, opts) {
    var snapThreshold = (opts && typeof opts.snapThresholdPx === 'number' && opts.snapThresholdPx > 12)
      ? opts.snapThresholdPx
      : BARRIER_SNAP_DEFAULT_PX;
    var exitOvershoot = (opts && typeof opts.exitOvershootPx === 'number')
      ? opts.exitOvershootPx
      : Math.max(8, snapThreshold * 0.42);
    var ov = Number(overshootPx) || 0;

    if (wasSnapped) {
      if (ov >= exitOvershoot) {
        return { state: 'snapped', tension: 1, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: true };
      }
      // Pulling left out of snapped state exits cleanly to normal without flashing rightward repulsion
      return { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
    }

    if (ov <= BARRIER_DEADZONE_PX) {
      return { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
    }

    if (ov >= snapThreshold) {
      return { state: 'snapped', tension: 1, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: true };
    }

    var u = clamp01((ov - BARRIER_DEADZONE_PX) / Math.max(8, snapThreshold - BARRIER_DEADZONE_PX));
    var knobOffsetPx;
    if (u <= 0.55) {
      knobOffsetPx = -2.8 * Math.sin((u / 0.55) * Math.PI);
    } else {
      var w = (u - 0.55) / 0.45;
      knobOffsetPx = Math.pow(w, 1.7) * 7.5;
    }
    var infShiftPx = 3.2 * Math.sin(u * Math.PI);
    return {
      state: 'repel',
      tension: Math.round(u * 1000) / 1000,
      knobOffsetPx: Math.round(knobOffsetPx * 100) / 100,
      infShiftPx: Math.round(infShiftPx * 100) / 100,
      squish: Math.round(u * 1000) / 1000,
      snapped: false,
    };
  }

  function starHash01(index, salt) {
    var v = ((index + 1) * salt * 2654435761) % 4294967296;
    return ((v >>> 8) % 1000) / 1000;
  }

  /**
   * 34 stratified pinpoint stars (zero accidental clumping) with organic vertical spread:
   *  - indices 0..17: airy pinpoint radial-bokeh stars for Extra aurora & Persistent
   *  - indices 18..33: fine cosmic micro-dust layer revealed when Persistent Mode is active
   */
  var STAR_SEEDS = (function buildStars() {
    var count = 34;
    var out = [];
    for (var i = 0; i < count; i += 1) {
      var isDust = i >= 18;
      var groupIdx = isDust ? (i - 18) : i;
      var groupLen = isDust ? 16 : 18;
      var xFrac = ((groupIdx + 0.18 + starHash01(i, 17) * 0.64) / groupLen + (isDust ? 0.03 : 0)) % 1;
      var yBand = (groupIdx % 3) / 3;
      var yFrac = 0.16 + (yBand + starHash01(i, 29) * 0.30) * 0.66;
      var isHero = !isDust && (i % 6 === 1);
      var baseR = isDust
        ? (0.45 + starHash01(i, 37) * 0.36)
        : (isHero
            ? (1.20 + starHash01(i, 19) * 0.25)
            : (0.70 + starHash01(i, 37) * 0.44));
      out.push({
        xFrac: xFrac,
        yFrac: Math.min(0.86, Math.max(0.14, yFrac)),
        phase: starHash01(i, 53) * Math.PI * 2,
        twinkleFreq: 0.95 + starHash01(i, 71) * 1.25,
        driftSpeed: isDust ? (4.5 + starHash01(i, 97) * 5.5) : (6.5 + starHash01(i, 97) * 7.5),
        baseR: baseR,
        isHero: isHero,
        isDust: isDust,
      });
    }
    return out;
  })();

  /* Soft organic nebula clouds drifting slowly inside activated Persistent rail */
  var NEBULA_CLOUDS = [
    { x0: 0.14, y0: 0.44, rx: 0.28, ry: 1.15, speed: 0.044, sway: 0.36, phase: 0.4, color: [152, 88, 255], alpha: 0.42 },
    { x0: 0.48, y0: 0.62, rx: 0.32, ry: 1.20, speed: -0.036, sway: 0.44, phase: 2.1, color: [212, 132, 255], alpha: 0.36 },
    { x0: 0.78, y0: 0.34, rx: 0.26, ry: 1.08, speed: 0.030, sway: 0.50, phase: 4.0, color: [120, 152, 255], alpha: 0.34 },
    { x0: 0.32, y0: 0.26, rx: 0.24, ry: 1.00, speed: -0.024, sway: 0.32, phase: 5.3, color: [236, 178, 255], alpha: 0.28 },
    { x0: 0.64, y0: 0.50, rx: 0.22, ry: 0.96, speed: 0.052, sway: 0.42, phase: 1.3, color: [176, 108, 255], alpha: 0.34 },
  ];

  function normalizeEffortId(raw) {
    if (typeof raw !== 'string') return '';
    var s = raw.trim().toLowerCase().replace(/\s+/g, '');
    if (s === 'extrahigh' || s === 'extra') return 'xhigh';
    return s;
  }

  function isExplicitTopEffortId(id) {
    var norm = normalizeEffortId(id);
    return norm === 'xhigh' || norm === 'max' || norm === 'ultra';
  }

  function isTopTierEffort(level, index, totalCount) {
    if (!level) return false;
    var id = normalizeEffortId(level.id || level.name || '');
    if (isExplicitTopEffortId(id)) return true;
    if (totalCount >= 3 && index === totalCount - 1 && id === 'high') return true;
    return false;
  }

  function auroraEnergyFor(pct, levels) {
    if (!Array.isArray(levels) || levels.length < 2) return 0;
    var lastIdx = levels.length - 1;
    if (!isTopTierEffort(levels[lastIdx], lastIdx, levels.length)) return 0;
    var prevStopPct = (lastIdx - 1) / lastIdx;
    var p = clamp01(pct);
    var start = prevStopPct + (1 - prevStopPct) * 0.25;
    if (p <= start) return 0;
    return clamp01((p - start) / Math.max(0.05, 1 - start));
  }

  function highestEnabledIndexFor(levels) {
    if (!Array.isArray(levels) || levels.length === 0) return -1;
    for (var i = levels.length - 1; i >= 0; i -= 1) {
      if (levels[i] && !levels[i].disabled) return i;
    }
    return -1;
  }

  function defaultEffortIndexFor(levels, modelDefaultEffort) {
    if (!Array.isArray(levels) || levels.length === 0) return 0;
    if (modelDefaultEffort) {
      var target = normalizeEffortId(modelDefaultEffort);
      for (var i = 0; i < levels.length; i += 1) {
        if (normalizeEffortId(levels[i].id) === target && !levels[i].disabled) return i;
      }
    }
    var prefs = ['medium', 'high', 'low'];
    for (var p = 0; p < prefs.length; p += 1) {
      for (var j = 0; j < levels.length; j += 1) {
        if (normalizeEffortId(levels[j].id) === prefs[p] && !levels[j].disabled) return j;
      }
    }
    return Math.floor(levels.length / 2);
  }

  function parseModelLabel(label) {
    if (typeof label !== 'string') return null;
    var m = EFFORT_LABEL_RE.exec(label.trim());
    if (!m) return null;
    return { base: m[1].trim(), effort: normalizeEffortId(m[2]) };
  }

  function orderedEffortsFromMap(byEffort) {
    var list = [];
    if (!byEffort || typeof byEffort.forEach !== 'function') return list;
    for (var i = 0; i < EFFORT_ORDER.length; i += 1) {
      var id = EFFORT_ORDER[i];
      if (typeof byEffort.has === 'function' && byEffort.has(id)) list.push(id);
    }
    byEffort.forEach(function (_v, key) {
      if (list.indexOf(key) < 0) list.push(key);
    });
    return list;
  }

  function sanitizeModelEfforts(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    var out = {};
    var keys = Object.keys(raw);
    for (var i = 0; i < keys.length && i < 120; i += 1) {
      var k = String(keys[i]).trim().slice(0, 120);
      if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      var v = normalizeEffortId(String(raw[keys[i]] || ''));
      if (/^[a-z][a-z0-9_-]{0,23}$/.test(v)) out[k] = v;
    }
    return out;
  }

  function normalizeSettings(raw, fallback, opts) {
    var replaceModelEfforts = Boolean(opts && opts.replaceModelEfforts);
    var base = Object.assign({}, DEFAULT_SETTINGS, fallback || {});
    var src = raw && typeof raw === 'object' ? raw : {};
    var out = Object.assign({}, base);
    if (typeof src.enabled === 'boolean') out.enabled = src.enabled;
    if (src.entryMode === 'slider-first' || src.entryMode === 'model-first') out.entryMode = src.entryMode;
    if (src.motion === 'full' || src.motion === 'fast' || src.motion === 'quick') out.motion = src.motion;
    if (src.reachedTicks === 'codex' || src.reachedTicks === 'dim' || src.reachedTicks === 'hidden') out.reachedTicks = src.reachedTicks;
    if (typeof src.showQuotaWarning === 'boolean') out.showQuotaWarning = src.showQuotaWarning;
    if (typeof src.showSelectEffortLabel === 'boolean') out.showSelectEffortLabel = src.showSelectEffortLabel;
    if (typeof src.showSparkles === 'boolean') out.showSparkles = src.showSparkles;
    if (typeof src.rememberPerModelEffort === 'boolean') out.rememberPerModelEffort = src.rememberPerModelEffort;
    if (typeof src.enablePersistentMode === 'boolean') out.enablePersistentMode = src.enablePersistentMode;
    if (typeof src.persistentMode === 'boolean') out.persistentMode = src.persistentMode;
    if (!out.enablePersistentMode) out.persistentMode = false;
    if (typeof src.persistentActivatedAt === 'number' && Number.isInteger(src.persistentActivatedAt) && src.persistentActivatedAt >= 0) {
      out.persistentActivatedAt = src.persistentActivatedAt;
    }
    if (!out.persistentMode) {
      out.persistentActivatedAt = 0;
    } else if (out.persistentActivatedAt <= 0) {
      out.persistentActivatedAt = Date.now();
    }
    if (typeof src.persistentMaxRounds === 'number' && Number.isInteger(src.persistentMaxRounds) && src.persistentMaxRounds >= 0 && src.persistentMaxRounds <= 500) {
      out.persistentMaxRounds = src.persistentMaxRounds;
    }
    if (src.persistentStrategy === 'recursive' || src.persistentStrategy === 'strict-verify' || src.persistentStrategy === 'ui-polish') {
      out.persistentStrategy = src.persistentStrategy;
    }
    if (src.language === 'auto' || src.language === 'zh-CN' || src.language === 'en') out.language = src.language;
    if (src.effectiveLanguage === '' || src.effectiveLanguage === 'zh-CN' || src.effectiveLanguage === 'en') {
      out.effectiveLanguage = src.effectiveLanguage;
    }
    if (src.modelEfforts && typeof src.modelEfforts === 'object' && !Array.isArray(src.modelEfforts)) {
      var cleanSrc = sanitizeModelEfforts(src.modelEfforts);
      out.modelEfforts = replaceModelEfforts
        ? cleanSrc
        : Object.assign({}, sanitizeModelEfforts(base.modelEfforts), cleanSrc);
    } else {
      out.modelEfforts = sanitizeModelEfforts(base.modelEfforts);
    }
    return out;
  }

  /* ── Stylesheet (Exact 1:1 Dec 2026 Codex + Persistent Mode ∞ Craft) ──── */
  var CSS = [
    /* Non-destructive trigger enhancement (zero React text-node mutation) */
    '[data-testid="model-selector-trigger"][data-ptmod-ces-open="1"]{position:relative!important;background:var(--secondary,rgba(15,23,42,.06))!important;border-radius:9999px!important}',
    '[data-testid="model-selector-trigger"][data-ptmod-ces-pointer="1"]:focus,[data-testid="model-selector-trigger"][data-ptmod-ces-pointer="1"]:focus-visible{outline:none!important;box-shadow:none!important}',
    '.dark [data-testid="model-selector-trigger"][data-ptmod-ces-open="1"],[data-theme="dark"] [data-testid="model-selector-trigger"][data-ptmod-ces-open="1"],body[data-agy-theme="dark"] [data-testid="model-selector-trigger"][data-ptmod-ces-open="1"]{background:var(--secondary,rgba(255,255,255,.10))!important}',
    '[data-testid="model-selector-trigger"][data-ptmod-ces-selecting="1"]>*{opacity:0!important;transition:opacity .12s ease}',
    '[data-testid="model-selector-trigger"][data-ptmod-ces-selecting="1"]::after{content:attr(data-ptmod-ces-open-label) ' + CHEVRON_SVG_LIGHT + ';position:absolute;inset:0;max-width:100%;padding:0 8px;display:flex;align-items:center;justify-content:center;gap:4px;font-size:12.5px;font-weight:500;color:var(--muted-foreground,#5b6270);pointer-events:none;white-space:nowrap;overflow:hidden}',
    '.dark [data-testid="model-selector-trigger"][data-ptmod-ces-selecting="1"]::after,[data-theme="dark"] [data-testid="model-selector-trigger"][data-ptmod-ces-selecting="1"]::after,body[data-agy-theme="dark"] [data-testid="model-selector-trigger"][data-ptmod-ces-selecting="1"]::after{content:attr(data-ptmod-ces-open-label) ' + CHEVRON_SVG_DARK + ';color:var(--muted-foreground,#a1a1aa)}',
    '[data-ptmod-ces-effort-badge="top"]{color:#6f4ce6!important;opacity:1!important;font-weight:500}',
    '.dark [data-ptmod-ces-effort-badge="top"],[data-theme="dark"] [data-ptmod-ces-effort-badge="top"],body[data-agy-theme="dark"] [data-ptmod-ces-effort-badge="top"]{color:#ae7eff!important;opacity:1!important}',
    /* Non-destructive Persistent badge on closed composer pill — pure frameless luminous Codex violet typography */
    '[data-ptmod-ces-effort-badge="persistent"]{font-size:0!important;line-height:inherit!important;opacity:1!important;display:inline!important;vertical-align:baseline!important}',
    '[data-ptmod-ces-effort-badge="persistent"]::after{content:attr(data-ptmod-ces-persistent-label);font-size:var(--ptmod-ces-trigger-fs,13px);line-height:inherit;font-weight:500;vertical-align:baseline;color:#7240e4;text-shadow:0 0 12px rgba(124,77,255,.26);letter-spacing:-0.01em;white-space:nowrap}',
    '.dark [data-ptmod-ces-effort-badge="persistent"]::after,[data-theme="dark"] [data-ptmod-ces-effort-badge="persistent"]::after,body[data-agy-theme="dark"] [data-ptmod-ces-effort-badge="persistent"]::after{color:#c6a2ff;text-shadow:0 0 14px rgba(176,130,255,.38)}',
    'html[data-ptmod-ces-cloaked="1"] [data-testid="model-selector-panel"],html[data-ptmod-ces-cloaked="1"] [role="menu"]:has([data-testid="model-selector-panel"]),html[data-ptmod-ces-cloaked="1"] [role="menu"][data-ptmod-ces-native-cloak="1"]{opacity:0!important;pointer-events:none!important;visibility:hidden!important}',

    /* Outer fixed portal shell — overflow:visible so card box-shadow is never clipped */
    '.ptmod-ces-portal{position:fixed;z-index:2147483000;width:' + POPOVER_WIDTH + 'px;max-width:calc(100vw - 24px);overflow:visible;font-family:var(--font-sans,system-ui,-apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif);font-size:13.5px;line-height:1.4;-webkit-font-smoothing:antialiased;color-scheme:light;transform-origin:bottom center;opacity:1;transform:translateY(0) scale(1);transition:opacity .16s cubic-bezier(.2,.8,.2,1),transform .18s cubic-bezier(.2,.8,.2,1),visibility 0s}',
    '.ptmod-ces-portal[data-placement="bottom"]{transform-origin:top center}',
    '.ptmod-ces-portal[data-open="0"]{opacity:0;pointer-events:none;visibility:hidden;transform:translateY(6px) scale(.975);transition-delay:0s,0s,.16s}',
    '.ptmod-ces-portal[data-placement="bottom"][data-open="0"]{transform:translateY(-6px) scale(.975)}',
    '.ptmod-ces-portal *,.ptmod-ces-portal *::before,.ptmod-ces-portal *::after{box-sizing:border-box}',
    ':where(.ptmod-ces-portal button){font:inherit;border:0;margin:0;padding:0;background:transparent;color:inherit;cursor:pointer;outline:none}',
    ':where(.ptmod-ces-portal button:disabled){cursor:default;opacity:.38}',
    '.ptmod-ces-portal[data-input-mod="keyboard"] button:focus-visible,.ptmod-ces-portal[data-input-mod="keyboard"] .ptmod-ces-filter-input:focus-visible,.ptmod-ces-portal[data-input-mod="keyboard"] .ptmod-ces-warn-dot:focus-visible,.ptmod-ces-portal[data-input-mod="keyboard"] .ptmod-ces-badge:focus-visible{outline:2px solid rgba(15,23,42,.26);outline-offset:2px}',
    '.ptmod-ces-portal[data-theme="dark"][data-input-mod="keyboard"] button:focus-visible,.ptmod-ces-portal[data-theme="dark"][data-input-mod="keyboard"] .ptmod-ces-filter-input:focus-visible,.ptmod-ces-portal[data-theme="dark"][data-input-mod="keyboard"] .ptmod-ces-warn-dot:focus-visible,.ptmod-ces-portal[data-theme="dark"][data-input-mod="keyboard"] .ptmod-ces-badge:focus-visible{outline-color:rgba(255,255,255,.32)}',
    '.ptmod-ces-portal .ptmod-ces-model-row:focus-visible,.ptmod-ces-portal .ptmod-ces-toggle-row:focus-visible,.ptmod-ces-portal .ptmod-ces-seg-btn:focus-visible,.ptmod-ces-portal .ptmod-ces-filter-input:focus-visible{outline-offset:-2px}',
    '.ptmod-ces-rail:focus,.ptmod-ces-rail:focus-visible,.ptmod-ces-inf-btn:focus,.ptmod-ces-inf-btn:focus-visible{outline:none}',
    '.ptmod-ces-portal[data-input-mod="keyboard"] .ptmod-ces-rail:focus-visible{box-shadow:0 0 0 2px rgba(29,105,221,.28)}',
    '.ptmod-ces-portal[data-input-mod="keyboard"][data-top-tier="1"] .ptmod-ces-rail:focus-visible,.ptmod-ces-portal[data-input-mod="keyboard"][data-persistent="1"] .ptmod-ces-rail:focus-visible{box-shadow:0 0 0 2px rgba(147,102,255,.34),0 0 18px rgba(139,92,246,.30)}',
    '.ptmod-ces-portal[data-input-mod="keyboard"] .ptmod-ces-inf-btn:focus-visible{box-shadow:0 0 0 2px rgba(124,77,255,.36)}',

    /* Card surface (21px concentric corners, warm charcoal Dark & crisp neutral Light) */
    '.ptmod-ces-card{position:relative;width:100%;height:var(--ptmod-ces-h,' + EFFORT_PANE_HEIGHT + 'px);max-height:min(472px,calc(100vh - 32px));border-radius:21px;background:rgba(255,255,255,.97);color:#111827;border:1px solid rgba(15,23,42,.085);box-shadow:0 10px 30px -4px rgba(0,0,0,.10),0 2px 8px -2px rgba(0,0,0,.05),inset 0 1px 0 rgba(255,255,255,.75);backdrop-filter:blur(24px) saturate(140%);-webkit-backdrop-filter:blur(24px) saturate(140%);overflow:hidden;transition:height .20s cubic-bezier(.2,.8,.2,1),box-shadow .22s ease}',
    '.ptmod-ces-portal[data-theme="dark"]{color-scheme:dark}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-card{background:rgba(38,38,41,.97);color:#f4f4f5;border:1px solid rgba(255,255,255,.11);box-shadow:0 16px 40px -4px rgba(0,0,0,.58),0 4px 14px -2px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.07)}',

    /* Panes inside morphing card */
    '.ptmod-ces-pane{position:absolute;inset:0;opacity:1;transform:translateY(0);transition:opacity .15s ease,transform .18s cubic-bezier(.2,.8,.2,1),visibility 0s}',
    '.ptmod-ces-pane[data-hidden="1"]{opacity:0;pointer-events:none;visibility:hidden;transform:translateY(5px);transition-delay:0s,0s,.15s}',

    /* ── Effort Pane (116px height, symmetric 16px side/bottom/gap rhythm) ── */
    '.ptmod-ces-effort-pane{height:' + EFFORT_PANE_HEIGHT + 'px}',
    '.ptmod-ces-tool-btn{position:absolute;top:12px;width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;color:#5b6270;transition:background-color .12s ease,color .12s ease,opacity .18s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-tool-btn{color:#a1a1aa}',
    '.ptmod-ces-tool-btn:hover:not(:disabled){background:rgba(15,23,42,.06);color:#111827}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-tool-btn:hover:not(:disabled){background:rgba(255,255,255,.09);color:#f4f4f5}',
    '.ptmod-ces-tool-left{left:12px}',
    '.ptmod-ces-tool-right{right:12px}',
    '.ptmod-ces-tool-btn svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round;display:block}',

    /* Center clickable 2-line header button — snugly hugs text like official Codex */
    '.ptmod-ces-header-btn{position:absolute;left:50%;transform:translateX(-50%);top:10px;height:48px;width:max-content;min-width:96px;max-width:calc(100% - 96px);padding:4px 14px;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;transition:background-color .12s ease,opacity .18s ease}',
    '.ptmod-ces-header-btn:hover{background:rgba(15,23,42,.055)}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-header-btn:hover{background:rgba(255,255,255,.085)}',
    '.ptmod-ces-effort-title{display:inline-flex;align-items:center;justify-content:center;gap:4px;max-width:100%;overflow:hidden;font-size:16px;font-weight:500;line-height:21px;letter-spacing:-0.01em;color:#1d69dd;transition:color .16s ease}',
    '.ptmod-ces-effort-title>span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-effort-title{color:#3b95ff}',
    '.ptmod-ces-portal[data-top-tier="1"] .ptmod-ces-effort-title{color:#6f4ce6}',
    '.ptmod-ces-portal[data-theme="dark"][data-top-tier="1"] .ptmod-ces-effort-title{color:#a37dff}',
    '.ptmod-ces-portal[data-persistent="1"] .ptmod-ces-effort-title,.ptmod-ces-portal[data-persistent-confirm="1"] .ptmod-ces-effort-title{color:#6d3fd8}',
    '.ptmod-ces-portal[data-theme="dark"][data-persistent="1"] .ptmod-ces-effort-title,.ptmod-ces-portal[data-theme="dark"][data-persistent-confirm="1"] .ptmod-ces-effort-title{color:#c09dff}',
    '.ptmod-ces-portal[data-locked="1"]:not([data-persistent="1"]):not([data-persistent-confirm="1"]) .ptmod-ces-effort-title{color:#374151}',
    '.ptmod-ces-portal[data-theme="dark"][data-locked="1"]:not([data-persistent="1"]):not([data-persistent-confirm="1"]) .ptmod-ces-effort-title{color:#d4d4d8}',
    '.ptmod-ces-effort-chevron{width:11.5px;height:11.5px;fill:none;stroke:#71717a;stroke-width:1.85;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0;margin-top:0.5px;transition:transform .14s ease}',
    '.ptmod-ces-header-btn:hover .ptmod-ces-effort-chevron{transform:translateX(1.5px)}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-effort-chevron{stroke:#8f8f99}',
    '.ptmod-ces-model-sub-wrap{display:inline-flex;align-items:center;justify-content:center;gap:2px;max-width:100%}',
    '.ptmod-ces-model-sub{display:block;min-width:0;font-size:12.5px;font-weight:400;line-height:17px;color:#5b6270;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:opacity .18s ease,color .18s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-model-sub{color:#a1a1aa}',
    /* Persistent subline guide / warning / repulsion / confirm style (crisp text, chevron hidden, clears 30px tool buttons) */
    '.ptmod-ces-portal[data-persistent-warning="1"] .ptmod-ces-header-btn,.ptmod-ces-portal[data-persistent-guide="1"] .ptmod-ces-header-btn{max-width:calc(100% - 88px);padding:4px 6px}',
    '.ptmod-ces-portal[data-persistent-warning="1"] .ptmod-ces-effort-chevron,.ptmod-ces-portal[data-persistent-guide="1"] .ptmod-ces-effort-chevron{display:none}',
    '.ptmod-ces-portal[data-persistent-warning="1"] .ptmod-ces-model-sub,.ptmod-ces-portal[data-persistent-guide="1"] .ptmod-ces-model-sub{font-size:11.5px;font-weight:500;color:#52525b}',
    '.ptmod-ces-portal[data-theme="dark"][data-persistent-warning="1"] .ptmod-ces-model-sub,.ptmod-ces-portal[data-theme="dark"][data-persistent-guide="1"] .ptmod-ces-model-sub{color:#c4c4cc}',
    '.ptmod-ces-portal[data-barrier-state="repel"] .ptmod-ces-model-sub,.ptmod-ces-portal[data-persistent-confirm="1"] .ptmod-ces-model-sub{color:#6d3fd8}',
    '.ptmod-ces-portal[data-theme="dark"][data-barrier-state="repel"] .ptmod-ces-model-sub,.ptmod-ces-portal[data-theme="dark"][data-persistent-confirm="1"] .ptmod-ces-model-sub{color:#cbb2ff}',

    /* Full header quota warning cross-fade (flex-centered in header band) */
    '.ptmod-ces-warning{position:absolute;left:18px;right:18px;top:10px;height:48px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:13.5px;font-weight:500;line-height:19px;opacity:0;pointer-events:none;transition:opacity .20s ease}',
    '.ptmod-ces-warning-text{display:inline-block;background:linear-gradient(90deg,#57497e 0%,#6d4de0 36%,#a382f8 50%,#6344d4 64%,#57497e 100%);background-size:280% 100%;background-position:100% 0;background-clip:text;-webkit-background-clip:text;color:transparent;-webkit-text-fill-color:transparent}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-warning-text{background:linear-gradient(90deg,#9f94c9 0%,#b9a4fa 36%,#efe7ff 50%,#a78bfa 64%,#9f94c9 100%);background-size:280% 100%;background-position:100% 0;background-clip:text;-webkit-background-clip:text;color:transparent;-webkit-text-fill-color:transparent}',
    '.ptmod-ces-portal[data-warning="1"] .ptmod-ces-header-btn,.ptmod-ces-portal[data-warning="1"] .ptmod-ces-tool-btn{opacity:0;pointer-events:none}',
    '.ptmod-ces-portal[data-warning="1"] .ptmod-ces-warning{opacity:1}',
    '.ptmod-ces-portal[data-warning="1"] .ptmod-ces-warning-text{animation:ptmod-ces-warn-sweep 1.15s ease-out .12s 1 both}',
    '@keyframes ptmod-ces-warn-sweep{from{background-position:100% 0}to{background-position:0% 0}}',

    /* ── Signature Rail Row (Effort Rail + Pure Negative-Space Isolation + Generous 34px ∞ Orb) ── */
    '.ptmod-ces-rail-wrap{position:absolute;left:16px;right:16px;top:74px;height:' + RAIL_HEIGHT + 'px;display:flex;align-items:center;gap:0}',
    '.ptmod-ces-rail{position:relative;flex:1;min-width:0;height:' + RAIL_HEIGHT + 'px;border-radius:9999px;background:#eceef1;box-shadow:inset 0 1px 2px rgba(15,23,42,.08);cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;transition:box-shadow .32s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-rail{background:#3a3a3f;box-shadow:inset 0 1px 2.5px rgba(0,0,0,.38),inset 0 0 0 1px rgba(255,255,255,.06)}',
    '.ptmod-ces-rail[data-dragging="1"]{cursor:grabbing}',
    '.ptmod-ces-portal[data-top-tier="1"] .ptmod-ces-rail{box-shadow:inset 0 1px 2px rgba(15,23,42,.05),0 2px 12px rgba(124,92,246,.20)}',
    '.ptmod-ces-portal[data-theme="dark"][data-top-tier="1"] .ptmod-ces-rail{box-shadow:inset 0 0 0 1px rgba(255,255,255,.06),0 0 16px rgba(147,102,255,.28)}',
    '.ptmod-ces-portal[data-persistent="1"] .ptmod-ces-rail{box-shadow:0 3px 18px rgba(108,58,224,.34),0 0 28px rgba(152,98,255,.20);animation:ptmod-ces-nebula-breathe 5.2s ease-in-out infinite}',
    '.ptmod-ces-portal[data-theme="dark"][data-persistent="1"] .ptmod-ces-rail{box-shadow:inset 0 0 0 1px rgba(210,180,255,.14),0 4px 22px rgba(132,76,255,.46),0 0 34px rgba(168,116,255,.26);animation:ptmod-ces-nebula-breathe-dark 5.2s ease-in-out infinite}',
    '@keyframes ptmod-ces-nebula-breathe{0%,100%{box-shadow:0 3px 16px rgba(108,58,224,.28),0 0 24px rgba(152,98,255,.16)}50%{box-shadow:0 4px 22px rgba(126,68,248,.42),0 0 34px rgba(178,124,255,.28)}}',
    '@keyframes ptmod-ces-nebula-breathe-dark{0%,100%{box-shadow:inset 0 0 0 1px rgba(210,180,255,.12),0 3px 20px rgba(132,76,255,.38),0 0 28px rgba(168,116,255,.22)}50%{box-shadow:inset 0 0 0 1px rgba(226,204,255,.22),0 5px 26px rgba(156,96,255,.54),0 0 40px rgba(192,140,255,.34)}}',

    /* Pure negative-space isolation gap (no drawn divider lines — clean Codex breathing space) */
    '.ptmod-ces-barrier-slot{flex:0 0 ' + BARRIER_SLOT_WIDTH + 'px;width:' + BARRIER_SLOT_WIDTH + 'px;height:' + RAIL_HEIGHT + 'px;pointer-events:none;transition:width .24s cubic-bezier(.2,.8,.2,1),flex-basis .24s cubic-bezier(.2,.8,.2,1),opacity .16s ease}',
    '.ptmod-ces-portal[data-persistent="1"] .ptmod-ces-barrier-slot,.ptmod-ces-portal[data-persistent-enabled="0"] .ptmod-ces-barrier-slot{width:0;min-width:0;flex-basis:0;opacity:0;overflow:hidden}',

    /* Generous 34px sculptural ∞ orb with ambient nebula mist & delicate charge arc */
    '.ptmod-ces-inf-btn{position:relative;flex:0 0 ' + INFINITY_BTN_SIZE + 'px;width:' + INFINITY_BTN_SIZE + 'px;height:' + INFINITY_BTN_SIZE + 'px;padding:0;border-radius:9999px;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#f2f3f7 0%,#e7eaf0 100%);color:#232329;box-shadow:0 1px 2.5px rgba(15,23,42,.08),inset 0 1px 0 rgba(255,255,255,.78);transform:translateX(var(--ptmod-ces-inf-shift,0px)) scale(1);transition:width .24s cubic-bezier(.2,.8,.2,1),flex-basis .24s cubic-bezier(.2,.8,.2,1),opacity .16s ease,background .18s ease,color .16s ease,transform .16s cubic-bezier(.2,.8,.2,1),box-shadow .20s ease}',
    '.ptmod-ces-inf-btn::before{content:"";position:absolute;inset:0;border-radius:9999px;background:radial-gradient(circle at 38% 32%,rgba(196,154,255,.34),rgba(116,64,230,.18) 58%,transparent 85%);opacity:var(--ptmod-ces-charge,0);pointer-events:none;transition:opacity .16s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-inf-btn{background:linear-gradient(180deg,#44444b 0%,#38383f 100%);color:#f4f4f6;box-shadow:0 1px 3px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.10)}',
    '.ptmod-ces-inf-btn:hover:not(:disabled){background:linear-gradient(180deg,#f0ecff 0%,#e6ddff 100%);color:#6735d8;box-shadow:0 2px 10px rgba(116,64,230,.18),inset 0 1px 0 rgba(255,255,255,.85);transform:translateX(var(--ptmod-ces-inf-shift,0px)) scale(1.045)}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-inf-btn:hover:not(:disabled){background:linear-gradient(180deg,#504568 0%,#403658 100%);color:#d6baff;box-shadow:0 2px 14px rgba(154,104,255,.28),inset 0 1px 0 rgba(255,255,255,.14)}',
    '.ptmod-ces-portal[data-barrier-state="repel"] .ptmod-ces-inf-btn{background:linear-gradient(180deg,#efe9ff 0%,#e2d6ff 100%);color:#6735d8;box-shadow:0 2px 14px rgba(124,77,255,.26);transition:background .14s ease,color .14s ease,box-shadow .14s ease}',
    '.ptmod-ces-portal[data-theme="dark"][data-barrier-state="repel"] .ptmod-ces-inf-btn{background:linear-gradient(180deg,#4c3c72 0%,#3c2e5e 100%);color:#e1ccff;box-shadow:0 2px 16px rgba(167,139,250,.34)}',
    '.ptmod-ces-portal[data-persistent-confirm="1"] .ptmod-ces-inf-btn{background:linear-gradient(180deg,#ede5ff 0%,#dfd1ff 100%);color:#632ed8;box-shadow:0 2px 16px rgba(120,66,242,.34);animation:ptmod-ces-confirm-pulse 1.7s ease-in-out infinite}',
    '.ptmod-ces-portal[data-theme="dark"][data-persistent-confirm="1"] .ptmod-ces-inf-btn{background:linear-gradient(180deg,#523e80 0%,#3f2e68 100%);color:#e9daff;box-shadow:0 2px 18px rgba(168,120,255,.42)}',
    '@keyframes ptmod-ces-confirm-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}',
    '.ptmod-ces-inf-ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg);pointer-events:none;opacity:0;transition:opacity .14s ease}',
    '.ptmod-ces-inf-ring circle{fill:none;stroke:#7c4dff;stroke-width:1.85;stroke-linecap:round;stroke-dasharray:' + RING_CIRCUMFERENCE + ';stroke-dashoffset:calc(' + RING_CIRCUMFERENCE + ' * (1 - var(--ptmod-ces-charge,0)))}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-inf-ring circle{stroke:#c09dff}',
    '.ptmod-ces-portal[data-barrier-state="repel"] .ptmod-ces-inf-ring,.ptmod-ces-portal[data-persistent-confirm="1"] .ptmod-ces-inf-ring{opacity:1}',
    '.ptmod-ces-inf-glyph{position:relative;z-index:1;width:20px;height:11.5px;fill:none;stroke:currentColor;stroke-width:2.05;stroke-linecap:round;stroke-linejoin:round;display:block;flex-shrink:0}',
    '.ptmod-ces-portal[data-persistent="1"] .ptmod-ces-inf-btn,.ptmod-ces-portal[data-persistent-enabled="0"] .ptmod-ces-inf-btn{width:0;min-width:0;flex-basis:0;padding:0;opacity:0;pointer-events:none;overflow:hidden;transform:scale(.68)}',

    /* Filled Capsule — Sky Blue -> Indigo/Violet Aurora -> Deep Mystical Flowing Cosmic Nebula */
    '.ptmod-ces-fill-clip{position:absolute;top:0;bottom:0;left:0;width:min(100%,calc((100% - ' + KNOB_SIZE + 'px) * var(--ptmod-ces-pos,0) + ' + KNOB_RADIUS + 'px + var(--ptmod-ces-knob-ox,0px)));border-radius:9999px 0 0 9999px;overflow:hidden;pointer-events:none}',
    '.ptmod-ces-portal[data-open="1"] .ptmod-ces-fill-clip{will-change:width}',
    '.ptmod-ces-fill-blue{position:absolute;inset:0;background:linear-gradient(90deg,#2484ff 0%,#3e9bff 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.24);opacity:var(--ptmod-ces-blue-alpha,1);transition:opacity .14s ease}',
    '.ptmod-ces-fill-aurora{position:absolute;inset:0;background:linear-gradient(92deg,#3374ff 0%,#5b6cf6 28%,#835cf6 58%,#a35ef8 84%,#ba76fc 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.24);opacity:var(--ptmod-ces-aurora,0);transition:opacity .26s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-fill-aurora{background:linear-gradient(92deg,#3b86ff 0%,#6470f8 30%,#8962fa 60%,#a36bf8 86%,#b480fc 100%)}',
    '.ptmod-ces-fill-aurora::after{content:"";position:absolute;inset:-6px -44px;background:linear-gradient(102deg,transparent 24%,rgba(255,255,255,.04) 38%,rgba(255,255,255,.15) 50%,rgba(255,255,255,.04) 62%,transparent 76%);animation:ptmod-ces-shimmer 4.2s ease-in-out infinite alternate;opacity:var(--ptmod-ces-aurora,0)}',
    /* Mystical Deep Cosmic Nebula Purple Gradient with dual counter-flowing aurora silk waves */
    '.ptmod-ces-fill-persistent{position:absolute;inset:0;background:radial-gradient(ellipse 48% 135% at 70% 36%,rgba(196,138,255,.34),transparent 70%),radial-gradient(ellipse 42% 125% at 24% 66%,rgba(108,64,232,.36),transparent 72%),linear-gradient(92deg,#160d30 0%,#261556 26%,#3e2088 56%,#5c31c4 82%,#7c4de8 100%);box-shadow:inset 0 1px 0 rgba(226,204,255,.20);opacity:0;transition:opacity .24s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-fill-persistent{background:radial-gradient(ellipse 50% 135% at 70% 36%,rgba(212,160,255,.36),transparent 70%),radial-gradient(ellipse 44% 125% at 24% 66%,rgba(124,76,246,.38),transparent 72%),linear-gradient(92deg,#1b103a 0%,#2f1a69 26%,#4c27a3 56%,#6d3cd8 82%,#9162fa 100%)}',
    '.ptmod-ces-portal[data-persistent="1"] .ptmod-ces-fill-persistent{opacity:1}',
    '.ptmod-ces-fill-persistent::before{content:"";position:absolute;inset:-8px -64px;background:radial-gradient(ellipse 38% 92% at 28% 48%,rgba(208,136,255,.42),transparent 64%),radial-gradient(ellipse 34% 88% at 74% 52%,rgba(126,162,255,.30),transparent 64%);animation:ptmod-ces-nebula-drift-a 7.2s ease-in-out infinite alternate}',
    '.ptmod-ces-fill-persistent::after{content:"";position:absolute;inset:-6px -54px;background:linear-gradient(106deg,transparent 16%,rgba(212,162,255,.08) 34%,rgba(246,232,255,.28) 50%,rgba(182,120,255,.10) 66%,transparent 84%);animation:ptmod-ces-nebula-drift-b 5.4s ease-in-out infinite alternate}',
    '.ptmod-ces-portal[data-dragging="1"] .ptmod-ces-fill-aurora,.ptmod-ces-portal[data-dragging="1"] .ptmod-ces-fill-blue{transition:none}',
    '@keyframes ptmod-ces-shimmer{from{transform:translateX(-42%)}to{transform:translateX(42%)}}',
    '@keyframes ptmod-ces-nebula-drift-a{from{transform:translateX(-18%) scale(1.02)}to{transform:translateX(20%) scale(1.08)}}',
    '@keyframes ptmod-ces-nebula-drift-b{from{transform:translateX(38%)}to{transform:translateX(-38%)}}',

    /* DPR-aware Bokeh Starfield Canvas */
    '.ptmod-ces-star-canvas{position:absolute;top:0;left:0;width:var(--ptmod-ces-rail-w,264px);height:' + RAIL_HEIGHT + 'px;display:block;pointer-events:none;opacity:var(--ptmod-ces-stars,0);transition:opacity .24s ease}',

    /* Crisp 4.5px Discrete Detent Dots */
    '.ptmod-ces-dot{position:absolute;top:50%;width:4.5px;height:4.5px;margin:-2.25px 0 0 -2.25px;border-radius:50%;background:rgba(15,23,42,.24);pointer-events:none;transition:opacity .18s ease,transform .14s ease,background-color .16s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-dot{background:rgba(255,255,255,.32)}',
    '.ptmod-ces-dot[data-passed="1"]{background:rgba(255,255,255,.55)}',
    '.ptmod-ces-portal[data-ticks="dim"] .ptmod-ces-dot[data-passed="1"]{background:rgba(15,23,42,.24)}',
    '.ptmod-ces-portal[data-theme="dark"][data-ticks="dim"] .ptmod-ces-dot[data-passed="1"]{background:rgba(255,255,255,.32)}',
    '.ptmod-ces-portal[data-ticks="hidden"] .ptmod-ces-dot[data-passed="1"]{opacity:0}',
    '.ptmod-ces-dot[data-hovered="1"]{transform:scale(1.55)}',
    '.ptmod-ces-portal[data-top-tier="1"] .ptmod-ces-dot,.ptmod-ces-portal[data-persistent="1"] .ptmod-ces-dot{opacity:0}',

    /* Pure White 30px Crowning Knob with subtle sheen, repulsion squish & embedded ∞ glyph */
    '.ptmod-ces-knob{position:absolute;z-index:3;top:-2px;left:calc((100% - ' + KNOB_SIZE + 'px) * var(--ptmod-ces-pos,0));width:' + KNOB_SIZE + 'px;height:' + KNOB_SIZE + 'px;border-radius:50%;background:linear-gradient(180deg,#ffffff 0%,#f5f6f8 100%);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,.18),0 0 0 1px rgba(15,23,42,.08),inset 0 1px 0 rgba(255,255,255,.95);pointer-events:none;transform:translateX(var(--ptmod-ces-knob-ox,0px)) scale(var(--ptmod-ces-knob-sx,1),var(--ptmod-ces-knob-sy,1));transition:transform .16s cubic-bezier(.2,.8,.2,1),box-shadow .16s ease}',
    '.ptmod-ces-portal[data-open="1"] .ptmod-ces-knob{will-change:left,transform}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-knob{box-shadow:0 2px 8px rgba(0,0,0,.44),0 0 0 .5px rgba(255,255,255,.18),inset 0 1px 0 rgba(255,255,255,.92)}',
    '.ptmod-ces-portal[data-barrier-state="repel"] .ptmod-ces-knob{transition:box-shadow .12s ease;box-shadow:0 2px 12px rgba(109,63,216,.34),0 0 16px rgba(144,96,255,.24),inset 0 1px 0 rgba(255,255,255,.95)}',
    '.ptmod-ces-portal[data-persistent="1"] .ptmod-ces-knob{box-shadow:0 2px 12px rgba(74,40,148,.42),0 0 16px rgba(168,116,255,.32),inset 0 1px 0 rgba(255,255,255,.96)}',
    '.ptmod-ces-rail:hover .ptmod-ces-knob{transform:translateX(var(--ptmod-ces-knob-ox,0px)) scale(1.05)}',
    '.ptmod-ces-rail[data-dragging="1"] .ptmod-ces-knob{transform:translateX(var(--ptmod-ces-knob-ox,0px)) scale(calc(var(--ptmod-ces-knob-sx,1) * 1.05),calc(var(--ptmod-ces-knob-sy,1) * 1.05))}',
    '.ptmod-ces-knob-inf{width:18.5px;height:10.6px;fill:none;stroke:#381e78;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 3px rgba(139,92,246,.32));opacity:0;transform:scale(.62);transition:opacity .18s ease,transform .22s cubic-bezier(.2,.8,.2,1)}',
    '.ptmod-ces-portal[data-persistent="1"] .ptmod-ces-knob-inf{opacity:1;transform:scale(1)}',

    /* Unclipped 72px Micro-Burst Canvas */
    '.ptmod-ces-burst-canvas{position:absolute;z-index:4;right:-21px;top:-23px;width:72px;height:72px;pointer-events:none}',

    /* Fixed-effort note + optional compact ∞ toggle pill */
    '.ptmod-ces-fixed-note{position:absolute;left:16px;right:16px;top:73px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:12.5px;color:#5b6270;user-select:none}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-fixed-note{color:#a1a1aa}',
    '.ptmod-ces-fixed-inf{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:9999px;font-size:11.5px;font-weight:500;background:#eceef1;color:#374151;transition:background-color .14s ease,color .14s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-fixed-inf{background:#3b3b3f;color:#e4e4e7}',
    '.ptmod-ces-fixed-inf[data-confirm="1"]{background:rgba(109,63,216,.14);color:#6d3fd8;box-shadow:0 0 0 1.5px rgba(109,63,216,.34)}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-fixed-inf[data-confirm="1"]{background:rgba(154,108,255,.22);color:#e4d4ff;box-shadow:0 0 0 1.5px rgba(184,145,255,.42)}',
    '.ptmod-ces-fixed-inf[aria-pressed="true"]{background:linear-gradient(92deg,#5e3e94,#905ce4);color:#ffffff}',
    '.ptmod-ces-fixed-inf svg{width:15.5px;height:9px;fill:none;stroke:currentColor;stroke-width:2.05;stroke-linecap:round;stroke-linejoin:round}',

    /* ── Select Model Pane (Airy 1:1 Codex list, quiet filter only for >=10 models) ── */
    '.ptmod-ces-models-pane{display:flex;flex-direction:column;height:100%}',
    '.ptmod-ces-models-head{display:flex;align-items:center;justify-content:space-between;height:40px;padding:10px 10px 6px 14px;flex-shrink:0}',
    '.ptmod-ces-models-title{font-size:12px;font-weight:500;color:#5b6270;user-select:none}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-models-title{color:#a1a1aa}',
    '.ptmod-ces-back-btn{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#5b6270;transition:background-color .12s ease,color .12s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-back-btn{color:#a1a1aa}',
    '.ptmod-ces-back-btn:hover{background:rgba(15,23,42,.06);color:#111827}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-back-btn:hover{background:rgba(255,255,255,.09);color:#f4f4f5}',
    '.ptmod-ces-back-btn svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}',
    '.ptmod-ces-filter-wrap{padding:0 10px 7px;margin-bottom:2px;border-bottom:1px solid rgba(15,23,42,.08);flex-shrink:0}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-filter-wrap{border-bottom-color:rgba(255,255,255,.09)}',
    '.ptmod-ces-filter-input{width:100%;height:28px;padding:0 10px;border:1px solid rgba(15,23,42,.08);border-radius:8px;background:rgba(15,23,42,.04);color:inherit;font:inherit;font-size:12px;outline:none}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-filter-input{border-color:rgba(255,255,255,.09);background:rgba(255,255,255,.06)}',
    '.ptmod-ces-filter-input::placeholder{color:#71717a}',
    '.ptmod-ces-models-scroll,.ptmod-ces-prefs-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain}',
    '.ptmod-ces-models-scroll{padding:2px 6px 8px}',
    '.ptmod-ces-models-scroll::-webkit-scrollbar,.ptmod-ces-prefs-body::-webkit-scrollbar{width:5px}',
    '.ptmod-ces-models-scroll::-webkit-scrollbar-track,.ptmod-ces-prefs-body::-webkit-scrollbar-track{background:transparent}',
    '.ptmod-ces-models-scroll::-webkit-scrollbar-thumb,.ptmod-ces-prefs-body::-webkit-scrollbar-thumb{background:rgba(128,128,128,.28);border-radius:9999px}',
    '.ptmod-ces-model-row{width:100%;min-height:37px;padding:7px 10px;border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:6px;text-align:left;color:inherit;transition:background-color .11s ease}',
    '.ptmod-ces-model-row:hover:not(:disabled){background:rgba(15,23,42,.045)}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-model-row:hover:not(:disabled){background:rgba(255,255,255,.065)}',
    '.ptmod-ces-model-row[data-active="1"]{background:rgba(15,23,42,.07);font-weight:500}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-model-row[data-active="1"]{background:rgba(255,255,255,.11)}',
    '.ptmod-ces-model-row-left{display:flex;align-items:center;gap:5px;min-width:0;flex:1}',
    '.ptmod-ces-model-row-name{font-size:13.5px;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ptmod-ces-model-row-right{display:inline-flex;align-items:center;gap:5px;flex-shrink:0}',
    '.ptmod-ces-row-effort{font-size:12px;color:#5b6270;font-weight:400}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-row-effort{color:#a1a1aa}',
    '.ptmod-ces-row-effort[data-top-tier="1"]{color:#6f4ce6;font-weight:500}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-row-effort[data-top-tier="1"]{color:#ae7eff}',
    '.ptmod-ces-row-effort[data-persistent="1"]{color:#6d3fd8;font-weight:500}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-row-effort[data-persistent="1"]{color:#b891ff}',
    '.ptmod-ces-badge{display:inline-flex;align-items:center;padding:1px 5px;border-radius:9999px;font-size:10px;line-height:14px;font-weight:500;background:rgba(15,23,42,.05);color:#5b6270;flex-shrink:0}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-badge{background:rgba(255,255,255,.08);color:#c4c4cc}',
    '.ptmod-ces-warn-dot{display:inline-flex;align-items:center;justify-content:center;color:#b45309;flex-shrink:0;border-radius:4px}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-warn-dot{color:#f59e0b}',
    '.ptmod-ces-warn-dot svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.ptmod-ces-check{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2.0;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0;opacity:.9}',
    '.ptmod-ces-models-footer{display:flex;align-items:center;justify-content:space-between;gap:6px;height:40px;padding:6px 10px;border-top:1px solid rgba(15,23,42,.08);flex-shrink:0}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-models-footer{border-top:1px solid rgba(255,255,255,.09)}',
    '.ptmod-ces-footer-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 8px;border-radius:8px;font-size:12px;font-weight:400;line-height:16px;color:#5b6270;transition:background-color .12s ease,color .12s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-footer-btn{color:#a1a1aa}',
    '.ptmod-ces-footer-btn:hover{background:rgba(15,23,42,.06);color:#111827}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-footer-btn:hover{background:rgba(255,255,255,.09);color:#f4f4f5}',
    '.ptmod-ces-footer-btn svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}',
    '.ptmod-ces-version-cap{font-size:11px;font-weight:400;color:#71717a;padding-right:6px;user-select:none}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-version-cap{color:#8f8f99}',
    '.ptmod-ces-empty{padding:18px 14px;text-align:center;font-size:12.5px;color:#5b6270}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-empty{color:#a1a1aa}',

    /* ── Preferences Pane (Compact 448px fit with inline Language selector, zero overflow) ── */
    '.ptmod-ces-prefs-pane{display:flex;flex-direction:column;height:100%}',
    '.ptmod-ces-prefs-pane .ptmod-ces-models-head{height:36px;padding:8px 10px 4px 14px}',
    '.ptmod-ces-prefs-pane .ptmod-ces-models-footer{height:36px;padding:4px 6px}',
    '.ptmod-ces-prefs-body{padding:2px 12px 4px;display:flex;flex-direction:column;gap:5px}',
    '.ptmod-ces-pref-group{display:flex;flex-direction:column;gap:3px}',
    '.ptmod-ces-toggles-group{gap:2px}',
    '.ptmod-ces-pref-label{font-size:11px;font-weight:500;color:#5b6270}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-pref-label{color:#a1a1aa}',
    '.ptmod-ces-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;padding:3px;border-radius:10px;background:rgba(15,23,42,.05)}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-seg{background:rgba(255,255,255,.07)}',
    '.ptmod-ces-seg-btn{padding:4px 6px;border-radius:7px;font-size:11.5px;font-weight:500;line-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#5b6270;text-align:center;transition:background-color .12s ease,color .12s ease,box-shadow .12s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-seg-btn{color:#a1a1aa}',
    '.ptmod-ces-seg-btn[aria-pressed="true"]{background:#ffffff;color:#111827;box-shadow:0 1px 3px rgba(0,0,0,.10)}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-seg-btn[aria-pressed="true"]{background:rgba(255,255,255,.15);color:#ffffff;box-shadow:0 1px 3px rgba(0,0,0,.35)}',
    '.ptmod-ces-toggle-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 4px;border-radius:7px;font-size:12px;line-height:18px;color:inherit;cursor:pointer;user-select:none;text-align:left;transition:background-color .11s ease}',
    '.ptmod-ces-toggle-row:hover{background:rgba(15,23,42,.04)}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-toggle-row:hover{background:rgba(255,255,255,.06)}',
    '.ptmod-ces-switch{position:relative;width:30px;height:17px;border-radius:9999px;background:rgba(15,23,42,.18);flex-shrink:0;transition:background-color .15s ease}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-switch{background:rgba(255,255,255,.20)}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-switch[data-on="1"]{background:#3b82f6}',
    '.ptmod-ces-portal .ptmod-ces-switch[data-on="1"]{background:#2563eb}',
    '.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-switch[data-violet="1"][data-on="1"]{background:#8b5cf6}',
    '.ptmod-ces-portal .ptmod-ces-switch[data-violet="1"][data-on="1"]{background:#6d3fd8}',
    '.ptmod-ces-switch::after{content:"";position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;background:#ffffff;box-shadow:0 1px 2px rgba(0,0,0,.22);transition:transform .15s ease}',
    '.ptmod-ces-switch[data-on="1"]::after{transform:translateX(13px)}',

    /* Floating Tooltip */
    '.ptmod-ces-tooltip{position:fixed;z-index:2147483640;max-width:236px;padding:5px 10px;border-radius:9px;background:#18181b;color:#f4f4f5;border:1px solid rgba(255,255,255,.10);box-shadow:0 8px 22px rgba(0,0,0,.30);font-family:var(--font-sans,system-ui,-apple-system,sans-serif);font-size:11.5px;font-weight:500;line-height:1.4;pointer-events:none;white-space:normal;word-break:break-word;opacity:0;transition:opacity .12s ease}',
    '.ptmod-ces-tooltip[data-visible="1"]{opacity:1}',

    '@media (prefers-reduced-motion: reduce){.ptmod-ces-fill-aurora::after,.ptmod-ces-fill-persistent::before,.ptmod-ces-fill-persistent::after,.ptmod-ces-portal[data-persistent="1"] .ptmod-ces-rail,.ptmod-ces-portal[data-persistent-confirm="1"] .ptmod-ces-inf-btn{animation:none!important}.ptmod-ces-warning-text,.ptmod-ces-portal[data-persistent-warning="1"] .ptmod-ces-model-sub{animation:none!important}.ptmod-ces-card,.ptmod-ces-portal,.ptmod-ces-pane,.ptmod-ces-barrier-slot,.ptmod-ces-inf-btn,.ptmod-ces-inf-btn::before,.ptmod-ces-inf-ring,.ptmod-ces-effort-chevron,.ptmod-ces-knob,.ptmod-ces-knob-inf,.ptmod-ces-dot,.ptmod-ces-switch,.ptmod-ces-switch::after,.ptmod-ces-fill-blue,.ptmod-ces-fill-aurora,.ptmod-ces-fill-persistent,.ptmod-ces-model-row,.ptmod-ces-seg-btn,.ptmod-ces-toggle-row,.ptmod-ces-tooltip{transition:none!important}}',
  ].join('\n');

  var SVG_NS = 'http://www.w3.org/2000/svg';
  function makeSvg(doc, viewBox, paths, className) {
    var svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    if (className) svg.setAttribute('class', className);
    for (var i = 0; i < paths.length; i += 1) {
      var p = doc.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', paths[i]);
      svg.appendChild(p);
    }
    return svg;
  }

  /* ── Antigravity React Fiber Discovery (Strictly Scoped to Active Trigger) ─ */
  function getFiberFromElement(el) {
    if (!el || typeof el !== 'object') return null;
    var keys;
    try { keys = Object.keys(el); } catch (_e) { return null; }
    for (var i = 0; i < keys.length; i += 1) {
      var k = keys[i];
      if (k.indexOf('__reactFiber$') === 0 || k.indexOf('__reactInternalInstance$') === 0) return el[k];
    }
    return null;
  }

  function isProviderValue(val) {
    return !!(
      val &&
      typeof val === 'object' &&
      val.effortIndex &&
      typeof val.effortIndex.get === 'function' &&
      typeof val.setSelectedModel === 'function' &&
      Array.isArray(val.groups)
    );
  }

  function findModelSelectorContext(doc, triggerEl) {
    if (!doc) return null;
    var anchors = [];
    if (triggerEl) {
      anchors.push(triggerEl);
      var controlsId = typeof triggerEl.getAttribute === 'function' ? triggerEl.getAttribute('aria-controls') : null;
      if (controlsId && typeof doc.getElementById === 'function') {
        var controlledPanel = doc.getElementById(controlsId);
        if (controlledPanel) anchors.push(controlledPanel);
      }
    } else if (typeof doc.querySelector === 'function') {
      var p = doc.querySelector('[data-testid="model-selector-panel"]');
      if (p) anchors.push(p);
    }

    for (var a = 0; a < anchors.length; a += 1) {
      var fiber = getFiberFromElement(anchors[a]);
      var hops = 0;
      var providerVal = null;
      var rawSetSelectedModel = null;
      var rawSetIsOpen = null;
      while (fiber && hops < 85) {
        var props = fiber.memoizedProps;
        if (!providerVal && props && isProviderValue(props.value)) {
          providerVal = props.value;
        }
        if (providerVal && !rawSetIsOpen && props && typeof props.setIsOpen === 'function') {
          rawSetIsOpen = props.setIsOpen;
        }
        if (
          providerVal &&
          !rawSetSelectedModel &&
          props &&
          typeof props.setSelectedModel === 'function' &&
          typeof props.setIsOpen === 'function' &&
          props.setSelectedModel !== providerVal.setSelectedModel
        ) {
          rawSetSelectedModel = props.setSelectedModel;
          rawSetIsOpen = props.setIsOpen;
          break;
        }
        fiber = fiber.return;
        hops += 1;
      }
      if (providerVal) {
        return {
          provider: providerVal,
          setSelectedModel: rawSetSelectedModel || providerVal.setSelectedModel,
          setIsOpen: (typeof providerVal.setIsOpen === 'function' ? providerVal.setIsOpen : rawSetIsOpen) || null,
          hasNonClosingSetter: Boolean(rawSetSelectedModel),
          bestOfNEnabled: Boolean(providerVal.bestOfNConfig && providerVal.bestOfNConfig.isBestOfNEnabled),
          isLoading: providerVal.isModelListLoading === true,
        };
      }
    }
    return null;
  }

  function findEffortEntryForOption(option, effortIndex) {
    if (!option || !effortIndex || typeof effortIndex.get !== 'function') return null;
    var parsed = option.isCustom ? null : parseModelLabel(option.label);
    if (parsed) {
      var map = effortIndex.get(parsed.base);
      if (map && map.size >= 2) {
        return { base: parsed.base, effort: parsed.effort, byEffort: map, efforts: orderedEffortsFromMap(map) };
      }
    }
    var found = null;
    if (typeof effortIndex.forEach === 'function') {
      effortIndex.forEach(function (byEffort, base) {
        if (found || !byEffort || byEffort.size < 2 || typeof byEffort.forEach !== 'function') return;
        byEffort.forEach(function (opt, eff) {
          if (found || !opt) return;
          if (opt === option || (opt.value !== undefined && opt.value === option.value && opt.label === option.label)) {
            found = { base: base, effort: normalizeEffortId(eff), byEffort: byEffort, efforts: orderedEffortsFromMap(byEffort) };
          }
        });
      });
    }
    return found;
  }

  function sameModelOption(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    if (a.label && b.label && a.label === b.label) {
      if (a.value !== undefined && b.value !== undefined) return a.value === b.value;
      return true;
    }
    return false;
  }

  function computeQuotaWarning(opt, displayLabel, lang) {
    var qi = opt && opt.quotaInfo;
    if (!qi || qi.remainingFraction === undefined || qi.remainingFraction > 0) return null;
    var dict = I18N[lang === 'zh-CN' ? 'zh-CN' : 'en'] || I18N.en;
    var label = displayLabel || opt.label || (lang === 'zh-CN' ? '此模型' : 'this model');
    var resetMs = qi.resetTime ? Date.parse(qi.resetTime) : NaN;
    if (!isNaN(resetMs) && resetMs > Date.now()) {
      var timeStr = new Date(resetMs).toLocaleString(lang === 'zh-CN' ? 'zh-CN' : undefined);
      return dict.quotaResetAt.replace('{label}', label).replace('{time}', timeStr);
    }
    return dict.quotaReached.replace('{label}', label);
  }

  function extractTagMeta(opt, targetOpt, levels, displayLabel, lang) {
    var sources = [targetOpt, opt];
    if (Array.isArray(levels)) {
      for (var i = 0; i < levels.length; i += 1) {
        if (levels[i] && levels[i].option) sources.push(levels[i].option);
      }
    }
    var tagTitle = null;
    var tagDescription = null;
    for (var s = 0; s < sources.length; s += 1) {
      var src = sources[s];
      if (!src) continue;
      if (!tagTitle && typeof src.tagTitle === 'string' && src.tagTitle) tagTitle = src.tagTitle;
      if (!tagDescription && typeof src.tagDescription === 'string' && src.tagDescription) tagDescription = src.tagDescription;
    }
    var warningText = computeQuotaWarning(targetOpt, displayLabel, lang) || computeQuotaWarning(opt, displayLabel, lang);
    return { tagTitle: tagTitle, tagDescription: tagDescription, warningText: warningText };
  }

  function extractDisplayBaseLabel(opt, targetOpt, entry) {
    var candidates = [targetOpt, opt];
    if (entry && entry.byEffort && typeof entry.byEffort.forEach === 'function') {
      entry.byEffort.forEach(function (v) { if (v) candidates.push(v); });
    }
    for (var i = 0; i < candidates.length; i += 1) {
      var c = candidates[i];
      if (!c || typeof c.label !== 'string') continue;
      var parsed = parseModelLabel(c.label);
      if (parsed && parsed.base) return parsed.base;
    }
    if (opt && typeof opt.label === 'string' && opt.label.trim()) return opt.label.trim();
    return entry && entry.base ? entry.base : '';
  }

  function buildCatalogFromFiber(provider, overrideSelected, rememberedMap, lang) {
    if (!provider || !Array.isArray(provider.groups)) return null;
    var effLang = lang === 'zh-CN' ? 'zh-CN' : 'en';
    var customBadgeLabel = (I18N[effLang] && I18N[effLang].customBadge) || 'Custom';
    var effortIndex = provider.effortIndex;
    var selected = overrideSelected || provider.selectedModel || null;
    var selectedEntry = selected ? findEffortEntryForOption(selected, effortIndex) : null;
    var selectedParsed = selected && !selected.isCustom ? parseModelLabel(selected.label) : null;
    var selectedBase = selectedEntry ? selectedEntry.base : (selectedParsed ? selectedParsed.base : (selected ? selected.label : ''));
    var selectedEffort = selectedEntry ? selectedEntry.effort : (selectedParsed ? selectedParsed.effort : null);

    var items = [];
    var seen = {};
    var activeItem = null;

    function addOption(opt) {
      if (!opt || typeof opt.label !== 'string') return;
      var entry = findEffortEntryForOption(opt, effortIndex);
      if (entry) {
        if (seen['base:' + entry.base]) return;
        seen['base:' + entry.base] = true;
        var isActive = selectedBase === entry.base;
        var levels = [];
        for (var e = 0; e < entry.efforts.length; e += 1) {
          var eid = normalizeEffortId(entry.efforts[e]);
          var eOpt = entry.byEffort.get(entry.efforts[e]);
          levels.push({
            id: eid,
            rawKey: entry.efforts[e],
            option: eOpt,
            disabled: Boolean(eOpt && eOpt.disabled),
            defaultMarker: Boolean(eOpt && eOpt.isDefault),
          });
        }
        var defEffortId = '';
        for (var d = 0; d < levels.length; d += 1) {
          if (levels[d].defaultMarker) { defEffortId = levels[d].id; break; }
        }
        var defIdx = defaultEffortIndexFor(levels, defEffortId);
        var displayLabel = extractDisplayBaseLabel(opt, null, entry);
        var remembered = rememberedMap && (rememberedMap[entry.base] || rememberedMap[displayLabel]);
        var currentEff = isActive && selectedEffort
          ? selectedEffort
          : (remembered && levels.some(function (l) { return l.id === remembered && !l.disabled; })
              ? remembered
              : (levels[defIdx] ? levels[defIdx].id : levels[0].id));
        var activeIdx = 0;
        for (var li = 0; li < levels.length; li += 1) {
          if (levels[li].id === currentEff) { activeIdx = li; break; }
        }
        var targetOpt = levels[activeIdx] ? levels[activeIdx].option : opt;
        displayLabel = extractDisplayBaseLabel(opt, targetOpt, entry);
        var meta = extractTagMeta(opt, targetOpt, levels, displayLabel, effLang);
        var item = {
          key: 'base:' + entry.base,
          base: entry.base,
          label: displayLabel,
          isMultiEffort: levels.length >= 2,
          isActive: isActive,
          disabled: Boolean(targetOpt && targetOpt.disabled),
          badge: meta.tagTitle,
          tagDescription: meta.tagDescription,
          warningText: meta.warningText,
          currentEffort: currentEff,
          defaultEffort: levels[defIdx] ? levels[defIdx].id : currentEff,
          activeIndex: activeIdx,
          levels: levels,
          targetOption: targetOpt,
        };
        items.push(item);
        if (isActive) activeItem = item;
      } else {
        var skey = 'single:' + opt.label;
        if (seen[skey]) return;
        seen[skey] = true;
        var activeSingle = Boolean(selected && sameModelOption(selected, opt));
        var metaSingle = extractTagMeta(opt, opt, null, opt.label, effLang);
        var singleItem = {
          key: skey,
          base: opt.label,
          label: opt.label,
          isMultiEffort: false,
          isActive: activeSingle,
          disabled: Boolean(opt.disabled),
          badge: metaSingle.tagTitle || (opt.isCustom ? customBadgeLabel : null),
          tagDescription: metaSingle.tagDescription,
          warningText: metaSingle.warningText,
          currentEffort: null,
          defaultEffort: null,
          activeIndex: 0,
          levels: [],
          targetOption: opt,
        };
        items.push(singleItem);
        if (activeSingle) activeItem = singleItem;
      }
    }

    for (var g = 0; g < provider.groups.length; g += 1) {
      var group = provider.groups[g];
      var opts = group && Array.isArray(group.options) ? group.options : [];
      for (var o = 0; o < opts.length; o += 1) addOption(opts[o]);
    }
    var customs = Array.isArray(provider.customModels) ? provider.customModels : [];
    for (var c = 0; c < customs.length; c += 1) addOption(customs[c]);

    if (items.length === 0) return null;
    if (!activeItem) {
      if (selected && typeof selected.label === 'string' && selected.label.trim()) return null;
      activeItem = items[0];
      activeItem.isActive = true;
    }

    return {
      source: 'fiber',
      items: items,
      activeItem: activeItem,
      selectedModel: selected,
    };
  }

  var LOCALIZED_EFFORT_MAP = {
    '关闭': 'off',
    '关': 'off',
    '极轻': 'minimal',
    '低': 'low',
    '中': 'medium',
    '高': 'high',
    '极高': 'xhigh',
    '最高': 'max',
  };

  function parseTriggerEffortToken(token) {
    var t = String(token || '').trim();
    if (!t) return '';
    if (Object.prototype.hasOwnProperty.call(LOCALIZED_EFFORT_MAP, t)) {
      return LOCALIZED_EFFORT_MAP[t];
    }
    if (/^(off|none|minimal|low|medium|high|extra(?:\s+high)?|xhigh|max|ultra)$/i.test(t)) {
      return normalizeEffortId(t);
    }
    return '';
  }

  /**
   * Antigravity 2.42/2.43-safe trigger parser:
   *  - Prefers `[data-testid="model-selector-trigger-label"]` when present
   *  - Excludes icon & companion-plugin spans (`data-icon`, `data-agpa-model-ui`, `data-agy-ext-root`)
   *  - Recognizes both English and localized Chinese effort suffixes (`极高`, `最高`, etc.)
   *  - Detects Orchestrator (including `Orchestrator (Neon)`) and Context-Window suffixes (`· 1M`)
   */
  function readTriggerSelection(trigger) {
    if (!trigger || typeof trigger.querySelectorAll !== 'function') return null;
    var outerSpan = typeof trigger.querySelector === 'function'
      ? trigger.querySelector('[data-testid="model-selector-trigger-label"]')
      : null;
    if (!outerSpan) {
      var directSpans = trigger.children || [];
      for (var c = 0; c < directSpans.length; c += 1) {
        var ch = directSpans[c];
        if (!ch || ch.tagName !== 'SPAN') continue;
        if (ch.hasAttribute('data-icon') || ch.hasAttribute('data-agpa-model-ui') ||
            ch.hasAttribute('data-agy-ext-root') || ch.hasAttribute('data-ptmod-ces')) continue;
        if ((ch.textContent || '').trim()) { outerSpan = ch; break; }
      }
    }
    if (!outerSpan) return null;

    var effortSpan = null;
    var innerChildren = outerSpan.children || [];
    for (var k = 0; k < innerChildren.length; k += 1) {
      var sub = innerChildren[k];
      if (!sub || sub.tagName !== 'SPAN') continue;
      if (sub.hasAttribute('data-agpa-effort-ui') || sub.hasAttribute('data-icon')) continue;
      if (sub.classList && sub.classList.contains('opacity-70')) { effortSpan = sub; break; }
      if (!effortSpan) effortSpan = sub;
    }

    var baseParts = [];
    for (var i = 0; i < outerSpan.childNodes.length; i += 1) {
      if (outerSpan.childNodes[i].nodeType === 3) baseParts.push(outerSpan.childNodes[i].textContent || '');
    }
    var base = baseParts.join('').trim();
    var suffixText = effortSpan ? (effortSpan.textContent || '').trim() : '';
    if (!base) {
      var full = (outerSpan.textContent || '').trim();
      if (suffixText && full.endsWith(suffixText)) base = full.slice(0, full.length - suffixText.length).trim();
      else base = full;
    }
    if (!base) return null;

    var isOrchestrator = base === 'Orchestrator' || /^Orchestrator(?:\s|\(|$)/i.test(base);
    var hasContextSuffix = /\s+\u00b7\s+/.test(suffixText);
    var effortToken = suffixText.split(/\s+\u00b7\s+/)[0].trim();
    var effortId = '';
    if (isOrchestrator && suffixText) {
      var mOrch = /(?:^|\s)(Extra High|Extra|Medium|Minimal|High|Low|Max|Ultra|关闭|极轻|极高|最高|低|中|高)$/i.exec(effortToken);
      if (mOrch) effortId = parseTriggerEffortToken(mOrch[1]);
    } else {
      effortId = parseTriggerEffortToken(effortToken);
    }

    return {
      base: base,
      isOrchestrator: isOrchestrator,
      hasContextSuffix: hasContextSuffix,
      effortId: effortId,
      effortLabel: effortToken,
      effortSpan: effortSpan || null,
      fullLabel: (outerSpan.textContent || '').trim(),
    };
  }

  function detectDarkTheme(doc, win) {
    try {
      var html = doc.documentElement;
      var body = doc.body;
      if (html && html.classList && (html.classList.contains('dark') || html.classList.contains('theme-dark'))) return true;
      if (html && html.getAttribute && html.getAttribute('data-theme') === 'dark') return true;
      if (body && body.getAttribute && (body.getAttribute('data-agy-theme') === 'dark' || body.getAttribute('data-theme') === 'dark')) return true;
      if (body && body.classList && (body.classList.contains('dark') || body.classList.contains('theme-dark'))) return true;
      if (win && typeof win.getComputedStyle === 'function' && body) {
        var bg = win.getComputedStyle(body).backgroundColor || '';
        var m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(bg);
        if (m) {
          var lum = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
          if (lum < 0.45) return true;
          if (lum > 0.55) return false;
        }
      }
      if (win && typeof win.matchMedia === 'function') return Boolean(win.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch (_e) { /* default light */ }
    return false;
  }

  function prefersReducedMotion(win) {
    try {
      return Boolean(win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_e) { return false; }
  }

  /* ── Main Controller ───────────────────────────────────────────────────── */
  function createController(options) {
    var opts = options || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : null);
    if (!doc) return null;

    var started = false;
    var disposed = false;
    var settings = loadInitialSettings(win, opts.initialConfig);
    var catalog = null;
    var activeCtx = null;
    var activeTrigger = null;

    var isOpen = false;
    var currentPane = 'effort';
    var dragging = false;
    var dragPointerId = null;
    var dragStartX = 0;
    var dragStartedOnPersistentKnob = false;
    var dragExitingPersistent = false;
    var dragExitPivotX = 0;
    var dragMovedPx = 0;
    var dragAnchor = null;
    var barrierState = { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
    var persistentConfirmPending = false;
    var persistentConfirmSource = '';
    var persistentConfirmTimer = null;
    var hoveredDot = -1;
    var previewIndex = null;
    var previewPersistent = null; // null = follow settings.persistentMode, boolean = live drag preview
    var committedOptimistic = null;
    var showingWarning = false;
    var showingPersistentWarning = false;
    var warningTimer = null;
    var burstStartMs = 0;

    var motion = { x: 0, v: 0, a: 0, target: 0 };
    var rafHandle = null;
    var lastFrameTs = 0;
    var wheelAccum = 0;
    var wheelLastEventMs = 0;
    var wheelLastStepMs = 0;
    var lastObservedByTrigger = typeof WeakMap === 'function' ? new WeakMap() : null;
    var lastTriggerDomSnap = typeof WeakMap === 'function' ? new WeakMap() : null;
    var inSyncTriggers = false;
    var railWidthPx = POPOVER_WIDTH - 32;
    var lastStarEnergy = 0;

    var bodyObserver = null;
    var htmlThemeObserver = null;
    var bodyThemeObserver = null;
    var railResizeObserver = null;
    var syncTimer = null;
    var usagePollTimer = null;
    var railResizeTimer = null;
    var typeAheadTimer = null;
    var typeAheadBuf = '';
    var modelsFilterQuery = '';
    var triggerBadgeMarks = new Set();
    var boundTriggers = new Set();
    var bypassNativeClick = false;
    var domFallbackBusy = false;
    var pendingDomCommit = null;
    var windowDragCleanup = null;

    /* DOM refs */
    var styleEl = null;
    var portalEl = null;
    var cardEl = null;
    var effortPaneEl = null;
    var modelsPaneEl = null;
    var prefsPaneEl = null;
    var tooltipEl = null;
    var tooltipAnchor = null;

    var toolLeftBtn = null;
    var toolRightBtn = null;
    var headerBtn = null;
    var effortTitleSpan = null;
    var effortTitleText = null;
    var modelSubSpan = null;
    var warningWrapEl = null;
    var warningTextSpan = null;
    var railWrapEl = null;
    var railEl = null;
    var barrierSlotEl = null;
    var infBtnEl = null;
    var infRingEl = null;
    var fillClipEl = null;
    var fillBlueEl = null;
    var fillAuroraEl = null;
    var fillPersistentEl = null;
    var starCanvas = null;
    var starCtx = null;
    var burstCanvas = null;
    var burstCtx = null;
    var dotsWrapEl = null;
    var dotEls = [];
    var knobEl = null;
    var fixedNoteEl = null;
    var fixedNoteTextEl = null;
    var fixedInfBtnEl = null;

    var modelsTitleEl = null;
    var modelsBackBtn = null;
    var modelsFilterWrap = null;
    var modelsFilterInput = null;
    var modelsScrollEl = null;
    var footerUsageBtn = null;
    var footerNativeBtn = null;

    var prefsTitleEl = null;
    var prefsBackBtnEl = null;
    var prefsBodyEl = null;
    var prefsResetBtn = null;
    var prefsVersionCap = null;
    var prefsControls = null;

    function resolveLang() {
      if (settings.language === 'zh-CN' || settings.language === 'en') return settings.language;
      if (settings.effectiveLanguage === 'zh-CN' || settings.effectiveLanguage === 'en') return settings.effectiveLanguage;
      var navLang = (win && win.navigator && win.navigator.language) ? String(win.navigator.language).toLowerCase() : '';
      return navLang.indexOf('zh') === 0 ? 'zh-CN' : 'en';
    }

    function tr(key) {
      var dict = I18N[resolveLang()] || I18N.en;
      return dict[key] !== undefined ? dict[key] : (I18N.en[key] || key);
    }

    function effortName(id, shortForm) {
      var norm = normalizeEffortId(id);
      var dict = I18N[resolveLang()] || I18N.en;
      var table = shortForm ? dict.effortShort : dict.effortNames;
      if (table && table[norm]) return table[norm];
      return norm ? (norm.charAt(0).toUpperCase() + norm.slice(1)) : '';
    }

    function isPersistentArmed() {
      return Boolean(settings.enablePersistentMode && settings.persistentMode);
    }

    function isPersistentDisplayed() {
      if (!settings.enablePersistentMode) return false;
      if (previewPersistent !== null) return previewPersistent;
      return isPersistentArmed();
    }

    function loadInitialSettings(w, initialCfg) {
      var stored = null;
      try {
        if (w && w.localStorage) {
          var raw = w.localStorage.getItem(STORAGE_KEY);
          if (raw) stored = JSON.parse(raw);
        }
      } catch (_e) { /* ignore */ }
      var merged = stored ? normalizeSettings(stored, DEFAULT_SETTINGS, { replaceModelEfforts: true }) : normalizeSettings({}, DEFAULT_SETTINGS);
      if (initialCfg && typeof initialCfg === 'object') {
        merged = normalizeSettings(initialCfg, merged, { replaceModelEfforts: initialCfg.modelEfforts !== undefined });
      }
      return merged;
    }

    function writeLocalStorage() {
      try {
        if (win && win.localStorage) win.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      } catch (_e) { /* ignore */ }
    }

    function sendBridgeMessage(action, payload) {
      try {
        if (win && typeof win[BRIDGE_FN] === 'function') {
          win[BRIDGE_FN](JSON.stringify({ action: action, payload: payload }));
        }
      } catch (_e) { /* ignore */ }
    }

    function nowMs() {
      if (win && win.performance && typeof win.performance.now === 'function') return win.performance.now();
      return Date.now();
    }

    function scheduleRaf(cb) {
      if (win && typeof win.requestAnimationFrame === 'function') return { raf: true, id: win.requestAnimationFrame(cb) };
      return { raf: false, id: setTimeout(function () { cb(nowMs()); }, 16) };
    }

    function cancelRaf(h) {
      if (!h) return;
      if (h.raf && win && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(h.id);
      else clearTimeout(h.id);
    }

    function showTooltip(anchor, text) {
      if (disposed || !tooltipEl || !anchor || !text) return;
      tooltipAnchor = anchor;
      tooltipEl.textContent = text;
      tooltipEl.setAttribute('data-visible', '1');
      var rect = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0, bottom: 0 };
      var vw = (win && win.innerWidth) || 1024;
      var tw = tooltipEl.offsetWidth || 100;
      var th = tooltipEl.offsetHeight || 28;
      var left = Math.max(8, Math.min(vw - tw - 8, Math.round(rect.left + rect.width / 2 - tw / 2)));
      var top = Math.round(rect.top - th - 6);
      if (top < 8) top = Math.round(rect.bottom + 6);
      tooltipEl.style.left = left + 'px';
      tooltipEl.style.top = top + 'px';
    }

    function hideTooltip(onlyAnchor) {
      if (onlyAnchor && tooltipAnchor !== onlyAnchor) return;
      tooltipAnchor = null;
      if (tooltipEl) tooltipEl.setAttribute('data-visible', '0');
    }

    function clearTriggerAttrs(trg) {
      if (!trg) return;
      try {
        trg.removeAttribute('data-ptmod-ces-open');
        trg.removeAttribute('data-ptmod-ces-selecting');
        trg.removeAttribute('data-ptmod-ces-open-label');
        trg.removeAttribute('data-ptmod-ces-pointer');
      } catch (_e) { /* ignore */ }
    }

    /* ── Style & Portal DOM Construction (Pure Safe DOM API) ── */
    function installStyles() {
      if (!doc.head) return;
      var existing = doc.getElementById(STYLE_ID);
      if (existing) {
        styleEl = existing;
        styleEl.textContent = CSS;
        return;
      }
      styleEl = doc.createElement('style');
      styleEl.id = STYLE_ID;
      styleEl.setAttribute('data-agy-ext-root', 'codex-effort-slider');
      styleEl.textContent = CSS;
      doc.head.appendChild(styleEl);
    }

    function getCanvasDpr() {
      var raw = win && Number(win.devicePixelRatio);
      if (!Number.isFinite(raw) || raw <= 0) return 2;
      return Math.max(1, Math.min(3, raw));
    }

    function syncStarCanvasSize() {
      if (!railEl || !starCanvas) return;
      var dpr = getCanvasDpr();
      var fallbackW = isPersistentDisplayed() || !settings.enablePersistentMode
        ? (POPOVER_WIDTH - 32)
        : (POPOVER_WIDTH - 32 - INFINITY_BTN_SIZE - BARRIER_SLOT_WIDTH);
      var cw = railEl.clientWidth > 40 ? railEl.clientWidth : fallbackW;
      var targetW = Math.round(cw * dpr);
      var targetH = Math.round(RAIL_HEIGHT * dpr);
      var burstTarget = Math.round(72 * dpr);
      var changed = false;
      if (Math.round(cw) !== railWidthPx || starCanvas.width !== targetW || starCanvas.height !== targetH) {
        railWidthPx = Math.round(cw);
        railEl.style.setProperty('--ptmod-ces-rail-w', railWidthPx + 'px');
        starCanvas.width = targetW;
        starCanvas.height = targetH;
        changed = true;
      }
      if (burstCanvas && (burstCanvas.width !== burstTarget || burstCanvas.height !== burstTarget)) {
        burstCanvas.width = burstTarget;
        burstCanvas.height = burstTarget;
        changed = true;
      }
      if (changed) drawStarfieldAndBurst(nowMs());
    }

    function scheduleRailResizeSync() {
      if (railResizeTimer) clearTimeout(railResizeTimer);
      syncStarCanvasSize();
      railResizeTimer = setTimeout(function () {
        railResizeTimer = null;
        if (!disposed && isOpen) syncStarCanvasSize();
      }, 240);
    }

    function buildPortal() {
      if (portalEl && portalEl.parentNode) return;
      if (!doc.body) return;

      var initDpr = getCanvasDpr();
      portalEl = doc.createElement('div');
      portalEl.className = 'ptmod-ces-portal';
      portalEl.setAttribute('data-agy-ext-root', 'codex-effort-slider');
      portalEl.setAttribute('data-open', '0');
      portalEl.setAttribute('data-placement', 'top');
      portalEl.setAttribute('data-input-mod', 'pointer');
      portalEl.setAttribute('data-theme', detectDarkTheme(doc, win) ? 'dark' : 'light');
      portalEl.setAttribute('data-ticks', settings.reachedTicks);
      portalEl.setAttribute('data-persistent-enabled', settings.enablePersistentMode ? '1' : '0');
      portalEl.setAttribute('data-persistent', isPersistentArmed() ? '1' : '0');
      portalEl.setAttribute('role', 'dialog');
      portalEl.setAttribute('aria-modal', 'false');
      portalEl.setAttribute('aria-label', tr('dialogLabel'));
      portalEl.setAttribute('aria-hidden', 'true');

      cardEl = doc.createElement('div');
      cardEl.className = 'ptmod-ces-card';
      portalEl.appendChild(cardEl);

      /* View A: Effort Slider Pane */
      effortPaneEl = doc.createElement('div');
      effortPaneEl.className = 'ptmod-ces-pane ptmod-ces-effort-pane';
      effortPaneEl.setAttribute('data-pane', 'effort');
      effortPaneEl.setAttribute('data-hidden', '0');

      toolLeftBtn = doc.createElement('button');
      toolLeftBtn.type = 'button';
      toolLeftBtn.className = 'ptmod-ces-tool-btn ptmod-ces-tool-left';
      toolLeftBtn.appendChild(makeSvg(doc, '0 0 24 24', [
        'M4 7h16', 'M4 17h16', 'M9 4v6', 'M15 14v6',
      ]));
      toolLeftBtn.addEventListener('mouseenter', function () { showTooltip(toolLeftBtn, tr('preferences')); });
      toolLeftBtn.addEventListener('mouseleave', function () { hideTooltip(toolLeftBtn); });
      toolLeftBtn.addEventListener('focus', function () { showTooltip(toolLeftBtn, tr('preferences')); });
      toolLeftBtn.addEventListener('blur', function () { hideTooltip(toolLeftBtn); });
      toolLeftBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        hideTooltip();
        setPane('prefs', { focus: true });
      });

      toolRightBtn = doc.createElement('button');
      toolRightBtn.type = 'button';
      toolRightBtn.className = 'ptmod-ces-tool-btn ptmod-ces-tool-right';
      toolRightBtn.appendChild(makeSvg(doc, '0 0 24 24', [
        'M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5',
      ]));
      toolRightBtn.addEventListener('mouseenter', function () { showTooltip(toolRightBtn, tr('resetDefault')); });
      toolRightBtn.addEventListener('mouseleave', function () { hideTooltip(toolRightBtn); });
      toolRightBtn.addEventListener('focus', function () { showTooltip(toolRightBtn, tr('resetDefault')); });
      toolRightBtn.addEventListener('blur', function () { hideTooltip(toolRightBtn); });
      toolRightBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        hideTooltip();
        resetToDefaultEffort();
      });

      headerBtn = doc.createElement('button');
      headerBtn.type = 'button';
      headerBtn.className = 'ptmod-ces-header-btn';
      effortTitleSpan = doc.createElement('span');
      effortTitleSpan.className = 'ptmod-ces-effort-title';
      effortTitleText = doc.createElement('span');
      effortTitleSpan.appendChild(effortTitleText);

      var modelSubWrap = doc.createElement('span');
      modelSubWrap.className = 'ptmod-ces-model-sub-wrap';
      modelSubSpan = doc.createElement('span');
      modelSubSpan.className = 'ptmod-ces-model-sub';
      modelSubWrap.appendChild(modelSubSpan);
      modelSubWrap.appendChild(makeSvg(doc, '0 0 24 24', ['m9 18 6-6-6-6'], 'ptmod-ces-effort-chevron'));
      headerBtn.appendChild(effortTitleSpan);
      headerBtn.appendChild(modelSubWrap);
      headerBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        hideTooltip();
        setPane('models', { focus: true });
      });

      warningWrapEl = doc.createElement('div');
      warningWrapEl.className = 'ptmod-ces-warning';
      warningWrapEl.setAttribute('aria-live', 'polite');
      warningWrapEl.setAttribute('aria-hidden', 'true');
      warningTextSpan = doc.createElement('span');
      warningTextSpan.className = 'ptmod-ces-warning-text';
      warningWrapEl.appendChild(warningTextSpan);

      railWrapEl = doc.createElement('div');
      railWrapEl.className = 'ptmod-ces-rail-wrap';

      railEl = doc.createElement('div');
      railEl.className = 'ptmod-ces-rail';
      railEl.setAttribute('role', 'slider');
      railEl.setAttribute('tabindex', '0');

      fillClipEl = doc.createElement('div');
      fillClipEl.className = 'ptmod-ces-fill-clip';
      fillBlueEl = doc.createElement('div');
      fillBlueEl.className = 'ptmod-ces-fill-blue';
      fillAuroraEl = doc.createElement('div');
      fillAuroraEl.className = 'ptmod-ces-fill-aurora';
      fillPersistentEl = doc.createElement('div');
      fillPersistentEl.className = 'ptmod-ces-fill-persistent';
      starCanvas = doc.createElement('canvas');
      starCanvas.className = 'ptmod-ces-star-canvas';
      starCanvas.width = Math.round((POPOVER_WIDTH - 32) * initDpr);
      starCanvas.height = Math.round(RAIL_HEIGHT * initDpr);
      try { starCtx = starCanvas.getContext('2d'); } catch (_e) { starCtx = null; }
      fillClipEl.appendChild(fillBlueEl);
      fillClipEl.appendChild(fillAuroraEl);
      fillClipEl.appendChild(fillPersistentEl);
      fillClipEl.appendChild(starCanvas);

      dotsWrapEl = doc.createElement('div');
      dotsWrapEl.setAttribute('aria-hidden', 'true');

      knobEl = doc.createElement('div');
      knobEl.className = 'ptmod-ces-knob';
      knobEl.setAttribute('aria-hidden', 'true');
      knobEl.appendChild(makeSvg(doc, INFINITY_SVG_VIEWBOX, [INFINITY_SVG_PATH], 'ptmod-ces-knob-inf'));

      burstCanvas = doc.createElement('canvas');
      burstCanvas.className = 'ptmod-ces-burst-canvas';
      burstCanvas.width = Math.round(72 * initDpr);
      burstCanvas.height = Math.round(72 * initDpr);
      try { burstCtx = burstCanvas.getContext('2d'); } catch (_e) { burstCtx = null; }

      railEl.appendChild(fillClipEl);
      railEl.appendChild(dotsWrapEl);
      railEl.appendChild(knobEl);
      railEl.appendChild(burstCanvas);

      if (typeof ResizeObserver === 'function') {
        try {
          railResizeObserver = new ResizeObserver(function () {
            if (!disposed && isOpen && currentPane === 'effort') syncStarCanvasSize();
          });
          railResizeObserver.observe(railEl);
        } catch (_e) { railResizeObserver = null; }
      }

      /* Clean negative-space isolation gap between Max Effort and ∞ orb (zero drawn divider line) */
      barrierSlotEl = doc.createElement('div');
      barrierSlotEl.className = 'ptmod-ces-barrier-slot';
      barrierSlotEl.setAttribute('aria-hidden', 'true');

      /* Generous 34px sculptural ∞ Persistent orb with SVG charge arc */
      infBtnEl = doc.createElement('button');
      infBtnEl.type = 'button';
      infBtnEl.className = 'ptmod-ces-inf-btn';
      infBtnEl.setAttribute('data-testid', 'ptmod-ces-persistent-btn');

      infRingEl = doc.createElementNS(SVG_NS, 'svg');
      infRingEl.setAttribute('viewBox', '0 0 34 34');
      infRingEl.setAttribute('aria-hidden', 'true');
      infRingEl.setAttribute('class', 'ptmod-ces-inf-ring');
      var ringCircle = doc.createElementNS(SVG_NS, 'circle');
      ringCircle.setAttribute('cx', '17');
      ringCircle.setAttribute('cy', '17');
      ringCircle.setAttribute('r', '15.5');
      infRingEl.appendChild(ringCircle);
      infBtnEl.appendChild(infRingEl);
      infBtnEl.appendChild(makeSvg(doc, INFINITY_SVG_VIEWBOX, [INFINITY_SVG_PATH], 'ptmod-ces-inf-glyph'));

      infBtnEl.addEventListener('mouseenter', function () {
        showTooltip(infBtnEl, persistentConfirmPending ? tr('persistentConfirmTooltip') : tr('persistentTooltip'));
      });
      infBtnEl.addEventListener('mouseleave', function () { hideTooltip(infBtnEl); });
      infBtnEl.addEventListener('focus', function () {
        showTooltip(infBtnEl, persistentConfirmPending ? tr('persistentConfirmTooltip') : tr('persistentTooltip'));
      });
      infBtnEl.addEventListener('blur', function () { hideTooltip(infBtnEl); });
      infBtnEl.addEventListener('click', function (ev) {
        ev.stopPropagation();
        hideTooltip();
        if (isPersistentArmed()) return;
        if (persistentConfirmPending) {
          clearPersistentConfirm(false);
          activatePersistentMode(true);
        } else {
          armPersistentConfirm('click');
        }
      });

      railWrapEl.appendChild(railEl);
      railWrapEl.appendChild(barrierSlotEl);
      railWrapEl.appendChild(infBtnEl);

      fixedNoteEl = doc.createElement('div');
      fixedNoteEl.className = 'ptmod-ces-fixed-note';
      fixedNoteEl.style.display = 'none';
      fixedNoteTextEl = doc.createElement('span');
      fixedInfBtnEl = doc.createElement('button');
      fixedInfBtnEl.type = 'button';
      fixedInfBtnEl.className = 'ptmod-ces-fixed-inf';
      fixedInfBtnEl.appendChild(makeSvg(doc, INFINITY_SVG_VIEWBOX, [INFINITY_SVG_PATH]));
      var fixedInfLbl = doc.createElement('span');
      fixedInfBtnEl.appendChild(fixedInfLbl);
      fixedInfBtnEl._labelEl = fixedInfLbl;
      fixedInfBtnEl.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (isPersistentArmed()) {
          deactivatePersistentMode(true);
        } else if (persistentConfirmPending) {
          clearPersistentConfirm(false);
          activatePersistentMode(true);
        } else {
          armPersistentConfirm('click');
        }
      });
      fixedNoteEl.appendChild(fixedNoteTextEl);
      fixedNoteEl.appendChild(fixedInfBtnEl);

      bindRailEvents();

      effortPaneEl.appendChild(toolLeftBtn);
      effortPaneEl.appendChild(headerBtn);
      effortPaneEl.appendChild(warningWrapEl);
      effortPaneEl.appendChild(toolRightBtn);
      effortPaneEl.appendChild(railWrapEl);
      effortPaneEl.appendChild(fixedNoteEl);

      /* View B: Select Model Pane */
      modelsPaneEl = doc.createElement('div');
      modelsPaneEl.className = 'ptmod-ces-pane ptmod-ces-models-pane';
      modelsPaneEl.setAttribute('data-pane', 'models');
      modelsPaneEl.setAttribute('data-hidden', '1');

      var modelsHead = doc.createElement('div');
      modelsHead.className = 'ptmod-ces-models-head';
      modelsTitleEl = doc.createElement('span');
      modelsTitleEl.className = 'ptmod-ces-models-title';
      modelsBackBtn = doc.createElement('button');
      modelsBackBtn.type = 'button';
      modelsBackBtn.className = 'ptmod-ces-back-btn';
      modelsBackBtn.appendChild(makeSvg(doc, '0 0 24 24', ['m15 18-6-6 6-6']));
      modelsBackBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        setPane('effort', { focus: true });
      });
      modelsHead.appendChild(modelsTitleEl);
      modelsHead.appendChild(modelsBackBtn);

      modelsFilterWrap = doc.createElement('div');
      modelsFilterWrap.className = 'ptmod-ces-filter-wrap';
      modelsFilterWrap.style.display = 'none';
      modelsFilterInput = doc.createElement('input');
      modelsFilterInput.type = 'text';
      modelsFilterInput.className = 'ptmod-ces-filter-input';
      modelsFilterInput.setAttribute('autocomplete', 'off');
      modelsFilterInput.setAttribute('spellcheck', 'false');
      modelsFilterInput.addEventListener('input', function () {
        modelsFilterQuery = String(modelsFilterInput.value || '');
        renderModelsList();
      });
      modelsFilterInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          ev.stopPropagation();
          var firstRow = modelsScrollEl.querySelectorAll('.ptmod-ces-model-row');
          for (var i = 0; i < firstRow.length; i += 1) {
            if (!firstRow[i].disabled) { firstRow[i].focus({ preventScroll: true }); break; }
          }
        }
      });
      modelsFilterWrap.appendChild(modelsFilterInput);

      modelsScrollEl = doc.createElement('div');
      modelsScrollEl.className = 'ptmod-ces-models-scroll';
      modelsScrollEl.setAttribute('role', 'listbox');
      modelsScrollEl.setAttribute('aria-label', tr('modelsListLabel'));
      modelsScrollEl.addEventListener('scroll', function () { hideTooltip(); });
      modelsScrollEl.addEventListener('keydown', function (ev) {
        var rows = modelsScrollEl.querySelectorAll('.ptmod-ces-model-row');
        var enabled = [];
        for (var i = 0; i < rows.length; i += 1) {
          if (!rows[i].disabled) enabled.push(rows[i]);
        }
        if (enabled.length === 0) return;
        var activeEl = doc.activeElement;
        var curIdx = -1;
        for (var j = 0; j < enabled.length; j += 1) {
          if (enabled[j] === activeEl || (enabled[j].contains && enabled[j].contains(activeEl))) {
            curIdx = j;
            break;
          }
        }
        var nextIdx = -1;
        if (ev.key === 'ArrowDown') nextIdx = curIdx < 0 ? 0 : Math.min(enabled.length - 1, curIdx + 1);
        else if (ev.key === 'ArrowUp') nextIdx = curIdx < 0 ? enabled.length - 1 : Math.max(0, curIdx - 1);
        else if (ev.key === 'Home') nextIdx = 0;
        else if (ev.key === 'End') nextIdx = enabled.length - 1;
        if (nextIdx >= 0) {
          ev.preventDefault();
          ev.stopPropagation();
          var targetRow = enabled[nextIdx];
          if (targetRow && typeof targetRow.focus === 'function') targetRow.focus({ preventScroll: true });
          if (targetRow && typeof targetRow.scrollIntoView === 'function') {
            try { targetRow.scrollIntoView({ block: 'nearest' }); } catch (_e) {}
          }
          return;
        }
        if (ev.key && ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
          if (ev.key === ' ') return;
          if (typeAheadTimer !== null) clearTimeout(typeAheadTimer);
          typeAheadBuf = (typeAheadBuf + ev.key.toLowerCase()).slice(0, 24);
          typeAheadTimer = setTimeout(function () {
            typeAheadTimer = null;
            typeAheadBuf = '';
          }, 600);
          for (var m = 0; m < enabled.length; m += 1) {
            var lbl = String(enabled[m].textContent || '').trim().toLowerCase();
            if (lbl.indexOf(typeAheadBuf) >= 0) {
              if (typeof enabled[m].focus === 'function') enabled[m].focus({ preventScroll: true });
              if (typeof enabled[m].scrollIntoView === 'function') {
                try { enabled[m].scrollIntoView({ block: 'nearest' }); } catch (_e) {}
              }
              break;
            }
          }
        }
      });

      var modelsFooter = doc.createElement('div');
      modelsFooter.className = 'ptmod-ces-models-footer';

      footerUsageBtn = doc.createElement('button');
      footerUsageBtn.type = 'button';
      footerUsageBtn.className = 'ptmod-ces-footer-btn';
      footerUsageBtn.appendChild(makeSvg(doc, '0 0 24 24', [
        'M12 14l4-4', 'M3.34 19a10 10 0 1 1 17.32 0',
      ]));
      var usageLbl = doc.createElement('span');
      footerUsageBtn.appendChild(usageLbl);
      footerUsageBtn._labelEl = usageLbl;
      footerUsageBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        openNativeMenu(true);
      });

      footerNativeBtn = doc.createElement('button');
      footerNativeBtn.type = 'button';
      footerNativeBtn.className = 'ptmod-ces-footer-btn';
      var nativeLbl = doc.createElement('span');
      footerNativeBtn.appendChild(nativeLbl);
      footerNativeBtn._labelEl = nativeLbl;
      footerNativeBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        openNativeMenu(false);
      });

      modelsFooter.appendChild(footerUsageBtn);
      modelsFooter.appendChild(footerNativeBtn);

      modelsPaneEl.appendChild(modelsHead);
      modelsPaneEl.appendChild(modelsFilterWrap);
      modelsPaneEl.appendChild(modelsScrollEl);
      modelsPaneEl.appendChild(modelsFooter);

      /* View C: Inline Preferences Pane */
      prefsPaneEl = doc.createElement('div');
      prefsPaneEl.className = 'ptmod-ces-pane ptmod-ces-prefs-pane';
      prefsPaneEl.setAttribute('data-pane', 'prefs');
      prefsPaneEl.setAttribute('data-hidden', '1');

      var prefsHead = doc.createElement('div');
      prefsHead.className = 'ptmod-ces-models-head';
      prefsTitleEl = doc.createElement('span');
      prefsTitleEl.className = 'ptmod-ces-models-title';
      prefsBackBtnEl = doc.createElement('button');
      prefsBackBtnEl.type = 'button';
      prefsBackBtnEl.className = 'ptmod-ces-back-btn';
      prefsBackBtnEl.setAttribute('aria-label', tr('back'));
      prefsBackBtnEl.title = tr('back');
      prefsBackBtnEl.appendChild(makeSvg(doc, '0 0 24 24', ['m15 18-6-6 6-6']));
      prefsBackBtnEl.addEventListener('click', function (ev) {
        ev.stopPropagation();
        setPane('effort', { focus: true });
      });
      prefsHead.appendChild(prefsTitleEl);
      prefsHead.appendChild(prefsBackBtnEl);

      prefsBodyEl = doc.createElement('div');
      prefsBodyEl.className = 'ptmod-ces-prefs-body';
      buildPrefsDom();

      var prefsFooter = doc.createElement('div');
      prefsFooter.className = 'ptmod-ces-models-footer';
      prefsResetBtn = doc.createElement('button');
      prefsResetBtn.type = 'button';
      prefsResetBtn.className = 'ptmod-ces-footer-btn';
      prefsResetBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        applyConfig({ reset: true }, true);
        renderPrefsPane();
      });
      prefsVersionCap = doc.createElement('span');
      prefsVersionCap.className = 'ptmod-ces-version-cap';
      prefsVersionCap.textContent = 'v' + BUNDLE_VERSION;
      prefsFooter.appendChild(prefsResetBtn);
      prefsFooter.appendChild(prefsVersionCap);

      prefsPaneEl.appendChild(prefsHead);
      prefsPaneEl.appendChild(prefsBodyEl);
      prefsPaneEl.appendChild(prefsFooter);

      cardEl.appendChild(effortPaneEl);
      cardEl.appendChild(modelsPaneEl);
      cardEl.appendChild(prefsPaneEl);
      doc.body.appendChild(portalEl);

      tooltipEl = doc.createElement('div');
      tooltipEl.className = 'ptmod-ces-tooltip';
      tooltipEl.setAttribute('data-agy-ext-root', 'codex-effort-slider');
      tooltipEl.setAttribute('role', 'tooltip');
      tooltipEl.setAttribute('data-visible', '0');
      doc.body.appendChild(tooltipEl);
    }

    /* ── Persistent Mode Confirmation, Barrier Reset & Activation ── */
    function resetBarrierVisuals() {
      barrierState = { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
    }

    function clearPersistentConfirm(shouldRender) {
      if (persistentConfirmTimer) {
        clearTimeout(persistentConfirmTimer);
        persistentConfirmTimer = null;
      }
      var wasPending = persistentConfirmPending;
      persistentConfirmPending = false;
      persistentConfirmSource = '';
      if (wasPending && shouldRender && isOpen && currentPane === 'effort') {
        renderEffortState(isPersistentDisplayed() ? 1 : motion.x);
      }
    }

    function armPersistentConfirm(source) {
      if (!settings.enablePersistentMode || isPersistentArmed()) return;
      cancelQuotaWarning();
      if (persistentConfirmTimer) clearTimeout(persistentConfirmTimer);
      persistentConfirmPending = true;
      persistentConfirmSource = source || 'click';
      persistentConfirmTimer = setTimeout(function () {
        persistentConfirmTimer = null;
        if (!disposed) clearPersistentConfirm(true);
      }, CONFIRM_TIMEOUT_MS);
      if (isOpen && currentPane === 'effort') {
        renderEffortState(motion.x);
      }
    }

    function persistSettingsPatch(patch) {
      settings = normalizeSettings(patch, settings, { replaceModelEfforts: false });
      writeLocalStorage();
      sendBridgeMessage('saveSettings', patch);
    }

    function activatePersistentMode(withNotice) {
      if (!settings.enablePersistentMode) return;
      clearPersistentConfirm(false);
      resetBarrierVisuals();

      // Ensure catalog is hydrated even if invoked before the popover was ever opened
      if (!catalog || !catalog.activeItem) {
        var targetTrg = (activeTrigger && activeTrigger.isConnected)
          ? activeTrigger
          : (doc && typeof doc.querySelector === 'function' ? doc.querySelector('[data-testid="model-selector-trigger"]') : null);
        if (targetTrg) {
          var prevTrg = activeTrigger;
          activeTrigger = targetTrg;
          var hostSt = refreshCatalogFromHost();
          if (hostSt.deferNative && !isOpen) activeTrigger = prevTrg;
        }
      }

      var lvls = activeLevels();
      var highestIdx = highestEnabledIndexFor(lvls);
      var wasArmed = isPersistentArmed();
      previewPersistent = null;
      previewIndex = null;

      persistSettingsPatch({
        persistentMode: true,
        persistentActivatedAt: wasArmed && settings.persistentActivatedAt > 0 ? settings.persistentActivatedAt : Date.now(),
      });

      if (lvls.length >= 2 && highestIdx >= 0) {
        motion.target = 1;
        motion.x = 1;
        motion.v = 0;
        commitEffortIndex(highestIdx, { keepPersistent: true });
      }

      if (withNotice && !wasArmed) {
        triggerPersistentWarningAndBurst();
      } else {
        if (settings.showSparkles && !prefersReducedMotion(win) && (!burstStartMs || (nowMs() - burstStartMs) > 320)) {
          burstStartMs = nowMs();
        }
      }
      renderEffortState(1);
      scheduleRailResizeSync();
      ensureAnimationLoop();
      syncAllTriggers();
    }

    function deactivatePersistentMode(shouldCommitRender) {
      clearPersistentConfirm(false);
      resetBarrierVisuals();
      previewPersistent = null;
      if (!settings.persistentMode) return;
      cancelQuotaWarning();
      persistSettingsPatch({ persistentMode: false, persistentActivatedAt: 0 });
      if (shouldCommitRender) {
        var lvls = activeLevels();
        var idx = committedIndex();
        if (lvls.length >= 2) {
          motion.target = pctFromIndex(idx, lvls.length);
          renderEffortState(motion.x);
          scheduleRailResizeSync();
          ensureAnimationLoop();
        } else {
          renderEffortState(0);
        }
      }
      syncAllTriggers();
    }

    /* ── Rail Pointer & Keyboard Interactions (Isolation Barrier + Repel-Then-Snap) ─ */
    function railPctFromClientX(clientX, anchorOverride) {
      if (anchorOverride) {
        var usableA = Math.max(1, anchorOverride.normalRailWidth - KNOB_SIZE);
        return clamp01((clientX - anchorOverride.railLeft - KNOB_RADIUS) / usableA);
      }
      var rect = railEl && railEl.getBoundingClientRect ? railEl.getBoundingClientRect() : { left: 0, width: POPOVER_WIDTH - 32 };
      var usable = Math.max(1, (rect.width || (POPOVER_WIDTH - 32)) - KNOB_SIZE);
      return clamp01((clientX - rect.left - KNOB_RADIUS) / usable);
    }

    function activeLevels() {
      return (catalog && catalog.activeItem && Array.isArray(catalog.activeItem.levels))
        ? catalog.activeItem.levels
        : [];
    }

    function committedIndex() {
      var lvls = activeLevels();
      if (lvls.length === 0) return 0;
      if (committedOptimistic && catalog && catalog.activeItem && committedOptimistic.base === catalog.activeItem.base) {
        for (var i = 0; i < lvls.length; i += 1) {
          if (lvls[i].id === committedOptimistic.effortId) return i;
        }
      }
      return Math.max(0, Math.min(lvls.length - 1, catalog && catalog.activeItem ? catalog.activeItem.activeIndex : 0));
    }

    function currentDisplayedIndex() {
      var lvls = activeLevels();
      if (lvls.length === 0) return 0;
      if (previewIndex !== null && previewIndex >= 0 && previewIndex < lvls.length) return previewIndex;
      return committedIndex();
    }

    function nearestEnabledIndex(lvls, targetIdx) {
      if (!lvls || !lvls.length) return 0;
      if (lvls[targetIdx] && !lvls[targetIdx].disabled) return targetIdx;
      for (var d = 1; d < lvls.length; d += 1) {
        if (targetIdx - d >= 0 && !lvls[targetIdx - d].disabled) return targetIdx - d;
        if (targetIdx + d < lvls.length && !lvls[targetIdx + d].disabled) return targetIdx + d;
      }
      return committedIndex();
    }

    function triggerQuotaWarningAndBurst() {
      if (settings.showSparkles && !prefersReducedMotion(win)) {
        burstStartMs = nowMs();
        ensureAnimationLoop();
      }
      if (!settings.showQuotaWarning) return;
      if (warningTimer) clearTimeout(warningTimer);
      showingPersistentWarning = false;
      showingWarning = true;
      if (warningTextSpan) warningTextSpan.textContent = tr('quotaWarning');
      if (warningWrapEl) warningWrapEl.setAttribute('aria-hidden', 'false');
      if (portalEl) {
        portalEl.setAttribute('data-persistent-warning', '0');
        portalEl.setAttribute('data-warning', '1');
      }
      warningTimer = setTimeout(function () {
        warningTimer = null;
        showingWarning = false;
        if (warningTextSpan) warningTextSpan.textContent = '';
        if (warningWrapEl) warningWrapEl.setAttribute('aria-hidden', 'true');
        if (portalEl) portalEl.setAttribute('data-warning', '0');
      }, QUOTA_WARNING_MS);
    }

    function triggerPersistentWarningAndBurst() {
      if (settings.showSparkles && !prefersReducedMotion(win)) {
        if (!burstStartMs || (nowMs() - burstStartMs) > 320) burstStartMs = nowMs();
        ensureAnimationLoop();
      }
      if (!settings.showQuotaWarning) return;
      if (warningTimer) clearTimeout(warningTimer);
      showingWarning = false;
      showingPersistentWarning = true;
      if (warningTextSpan) warningTextSpan.textContent = '';
      if (warningWrapEl) warningWrapEl.setAttribute('aria-hidden', 'true');
      if (portalEl) {
        portalEl.setAttribute('data-warning', '0');
        portalEl.setAttribute('data-persistent-warning', '1');
      }
      if (modelSubSpan) {
        modelSubSpan.textContent = tr('quotaWarning');
        modelSubSpan.title = tr('quotaWarning');
      }
      warningTimer = setTimeout(function () {
        warningTimer = null;
        showingPersistentWarning = false;
        if (portalEl) portalEl.setAttribute('data-persistent-warning', '0');
        if (modelSubSpan && catalog && catalog.activeItem) {
          modelSubSpan.textContent = catalog.activeItem.label;
          modelSubSpan.title = catalog.activeItem.label;
        }
      }, QUOTA_WARNING_MS);
    }

    function cancelQuotaWarning() {
      if (warningTimer) { clearTimeout(warningTimer); warningTimer = null; }
      showingWarning = false;
      showingPersistentWarning = false;
      if (warningTextSpan) warningTextSpan.textContent = '';
      if (warningWrapEl) warningWrapEl.setAttribute('aria-hidden', 'true');
      if (portalEl) {
        portalEl.setAttribute('data-warning', '0');
        portalEl.setAttribute('data-persistent-warning', '0');
      }
    }

    function onLevelPreviewChanged(prevIdx, nextIdx) {
      var lvls = activeLevels();
      if (prevIdx === nextIdx || nextIdx < 0 || nextIdx >= lvls.length) return;
      if (lvls[nextIdx] && lvls[nextIdx].disabled) return;
      var wasTop = prevIdx >= 0 && prevIdx < lvls.length && isTopTierEffort(lvls[prevIdx], prevIdx, lvls.length);
      var nowTop = isTopTierEffort(lvls[nextIdx], nextIdx, lvls.length);
      if (nowTop && !wasTop) triggerQuotaWarningAndBurst();
      else if (!nowTop && wasTop) cancelQuotaWarning();
    }

    function detachWindowDragFallback() {
      if (windowDragCleanup) {
        windowDragCleanup();
        windowDragCleanup = null;
      }
    }

    function bindRailEvents() {
      function finishDrag(ev) {
        if (!dragging) return;
        if (dragPointerId !== null && ev && ev.pointerId !== undefined && ev.pointerId !== dragPointerId) return;
        dragging = false;
        dragPointerId = null;
        dragAnchor = null;
        dragExitingPersistent = false;
        detachWindowDragFallback();
        railEl.setAttribute('data-dragging', '0');
        portalEl.setAttribute('data-dragging', '0');

        // Clean single-click directly on the ∞ knob toggles Persistent Mode OFF
        if (dragStartedOnPersistentKnob && dragMovedPx < 6) {
          dragStartedOnPersistentKnob = false;
          previewIndex = null;
          previewPersistent = null;
          resetBarrierVisuals();
          deactivatePersistentMode(true);
          return;
        }
        dragStartedOnPersistentKnob = false;

        var wasRepelling = barrierState.state === 'repel';
        var wantPersistent = Boolean(settings.enablePersistentMode && previewPersistent === true && barrierState.snapped);
        var candidate = previewIndex !== null ? previewIndex : committedIndex();
        previewIndex = null;
        previewPersistent = null;
        resetBarrierVisuals();

        if (wantPersistent) {
          activatePersistentMode(true);
          return;
        }

        if (isPersistentArmed()) {
          deactivatePersistentMode(false);
        }

        var lvls = activeLevels();
        var targetIdx = (lvls[candidate] && !lvls[candidate].disabled) ? candidate : committedIndex();
        if (lvls[candidate] && lvls[candidate].disabled) cancelQuotaWarning();

        motion.target = pctFromIndex(targetIdx, lvls.length);
        if (wasRepelling && settings.motion !== 'quick' && !prefersReducedMotion(win)) {
          // Smooth spring-back recoil after releasing inside the repulsion zone
          motion.v = -1.6;
        }
        scheduleRailResizeSync();
        ensureAnimationLoop();
        if (lvls[targetIdx] && !lvls[targetIdx].disabled) {
          commitEffortIndex(targetIdx, { keepPersistent: false });
        } else {
          renderEffortState(motion.x);
        }
      }

      railEl.addEventListener('pointerdown', function (ev) {
        if (disposed || !isOpen) return;
        var lvls = activeLevels();
        if (lvls.length < 2) return;
        if (ev.button !== undefined && ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        hideTooltip();
        if (typeof railEl.focus === 'function') railEl.focus({ preventScroll: true });
        if (typeof railEl.setPointerCapture === 'function' && ev.pointerId !== undefined) {
          try { railEl.setPointerCapture(ev.pointerId); } catch (_e) { /* fallback listeners handle release */ }
        }

        var wrapRect = railWrapEl && railWrapEl.getBoundingClientRect
          ? railWrapEl.getBoundingClientRect()
          : { left: 0, right: POPOVER_WIDTH - 32, width: POPOVER_WIDTH - 32 };
        var rect = railEl.getBoundingClientRect ? railEl.getBoundingClientRect() : { left: 0, right: POPOVER_WIDTH - 32, width: POPOVER_WIDTH - 32 };
        var startedPersistent = isPersistentArmed();
        var normalRailWidth = startedPersistent && settings.enablePersistentMode
          ? Math.max(80, (wrapRect.width || (POPOVER_WIDTH - 32)) - INFINITY_BTN_SIZE - BARRIER_SLOT_WIDTH)
          : (rect.width || (POPOVER_WIDTH - 32 - INFINITY_BTN_SIZE - BARRIER_SLOT_WIDTH));
        var maxCenterX = rect.left + normalRailWidth - KNOB_RADIUS;
        var infCenterX = (wrapRect.right || (rect.left + POPOVER_WIDTH - 32)) - (INFINITY_BTN_SIZE / 2);
        var snapThresholdPx = Math.max(BARRIER_SNAP_DEFAULT_PX, (infCenterX - maxCenterX) + 4);
        var exitOvershootPx = Math.max(10, (wrapRect.right - KNOB_SIZE - BARRIER_EXIT_HYSTERESIS_PX) - maxCenterX);

        dragAnchor = {
          railLeft: rect.left,
          wrapRight: wrapRect.right || (rect.left + POPOVER_WIDTH - 32),
          normalRailWidth: normalRailWidth,
          maxCenterX: maxCenterX,
          snapThresholdPx: snapThresholdPx,
          exitOvershootPx: exitOvershootPx,
        };

        dragging = true;
        dragPointerId = ev.pointerId !== undefined ? ev.pointerId : null;
        dragStartX = ev.clientX;
        dragMovedPx = 0;
        dragExitingPersistent = false;
        dragExitPivotX = ev.clientX;
        dragStartedOnPersistentKnob = startedPersistent && (ev.clientX >= rect.right - KNOB_SIZE - 4);
        hoveredDot = -1;
        railEl.setAttribute('data-dragging', '1');
        portalEl.setAttribute('data-dragging', '1');

        if (win && typeof win.addEventListener === 'function') {
          detachWindowDragFallback();
          var onWinUp = function (e2) { finishDrag(e2); };
          win.addEventListener('pointerup', onWinUp, true);
          win.addEventListener('pointercancel', onWinUp, true);
          windowDragCleanup = function () {
            win.removeEventListener('pointerup', onWinUp, true);
            win.removeEventListener('pointercancel', onWinUp, true);
          };
        }

        if (dragStartedOnPersistentKnob) {
          clearPersistentConfirm(false);
          previewPersistent = true;
          previewIndex = highestEnabledIndexFor(lvls);
          barrierState = { state: 'snapped', tension: 1, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: true };
          motion.x = 1;
          motion.target = 1;
          motion.v = 0;
          renderEffortState(1);
          ensureAnimationLoop();
          return;
        }

        clearPersistentConfirm(false);
        resetBarrierVisuals();
        var pct = railPctFromClientX(ev.clientX, dragAnchor);
        var prevIdx = currentDisplayedIndex();
        var rawIdx = indexFromPct(pct, lvls.length);
        var nextIdx = (lvls[rawIdx] && !lvls[rawIdx].disabled) ? rawIdx : nearestEnabledIndex(lvls, rawIdx);
        previewPersistent = false;
        previewIndex = nextIdx;
        motion.x = pct;
        motion.target = pct;
        motion.v = 0;
        onLevelPreviewChanged(prevIdx, nextIdx);
        renderEffortState(pct);
        scheduleRailResizeSync();
        ensureAnimationLoop();
      });

      railEl.addEventListener('pointermove', function (ev) {
        if (disposed || !isOpen) return;
        var lvls = activeLevels();
        if (lvls.length < 2) return;
        if (dragging && (dragPointerId === null || ev.pointerId === dragPointerId)) {
          dragMovedPx = Math.max(dragMovedPx, Math.abs(ev.clientX - dragStartX));

          // Evaluate two-stage isolation barrier ("先斥力、再吸附") using frozen drag anchor coordinates
          if (settings.enablePersistentMode && dragAnchor && dragAnchor.normalRailWidth > 40) {
            var overshoot = ev.clientX - dragAnchor.maxCenterX;
            var wasSnapped = previewPersistent === true;
            if (dragExitingPersistent) {
              if (ev.clientX < dragExitPivotX) dragExitPivotX = ev.clientX;
              if (overshoot <= BARRIER_DEADZONE_PX || (ev.clientX - dragExitPivotX) >= 6) {
                dragExitingPersistent = false;
              }
            }
            var nextBarrier = dragExitingPersistent
              ? { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false }
              : evaluatePersistentBarrier(overshoot, wasSnapped, {
                  snapThresholdPx: dragAnchor.snapThresholdPx,
                  exitOvershootPx: dragAnchor.exitOvershootPx,
                });
            if (wasSnapped && !nextBarrier.snapped) {
              dragExitingPersistent = true;
              dragExitPivotX = ev.clientX;
              nextBarrier = { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
            }
            barrierState = nextBarrier;

            if (nextBarrier.snapped) {
              previewPersistent = true;
              previewIndex = highestEnabledIndexFor(lvls);
              motion.x = 1;
              motion.target = 1;
              motion.v = 0;
              if (!wasSnapped) {
                cancelQuotaWarning();
                if (settings.showSparkles && !prefersReducedMotion(win)) {
                  burstStartMs = nowMs();
                }
              }
              renderEffortState(1);
              scheduleRailResizeSync();
              ensureAnimationLoop();
              return;
            }

            if (nextBarrier.state === 'repel') {
              var wasPrevP = previewPersistent === true;
              previewPersistent = false;
              var hiIdx = highestEnabledIndexFor(lvls);
              previewIndex = hiIdx >= 0 ? hiIdx : (lvls.length - 1);
              motion.x = 1;
              motion.target = 1;
              motion.v = 0;
              cancelQuotaWarning();
              renderEffortState(1);
              if (wasPrevP) scheduleRailResizeSync();
              ensureAnimationLoop();
              return;
            }
          } else {
            resetBarrierVisuals();
          }

          var wasPrevPersistent = previewPersistent === true;
          previewPersistent = false;
          if (wasPrevPersistent) cancelQuotaWarning();

          var pct = railPctFromClientX(ev.clientX, dragAnchor);
          var prevIdx = currentDisplayedIndex();
          var posFloat = pct * (lvls.length - 1);
          var rawIdx = detentTargetIndex(posFloat, prevIdx, lvls.length);
          var nextIdx = (lvls[rawIdx] && !lvls[rawIdx].disabled) ? rawIdx : prevIdx;
          previewIndex = nextIdx;
          motion.x = pct;
          motion.target = pct;
          motion.v = 0;
          onLevelPreviewChanged(prevIdx, nextIdx);
          renderEffortState(pct);
          if (wasPrevPersistent) scheduleRailResizeSync();
          return;
        }

        if (isPersistentDisplayed()) {
          var pRect = railEl.getBoundingClientRect ? railEl.getBoundingClientRect() : { right: POPOVER_WIDTH - 16 };
          if (ev.clientX >= pRect.right - KNOB_SIZE - 6 && knobEl) {
            showTooltip(knobEl, tr('persistentExitTooltip'));
          } else {
            hideTooltip(knobEl);
          }
          return;
        }
        var pctHover = railPctFromClientX(ev.clientX);
        var rect = railEl.getBoundingClientRect ? railEl.getBoundingClientRect() : { left: 0, width: POPOVER_WIDTH - 32 };
        var usable = Math.max(1, (rect.width || (POPOVER_WIDTH - 32)) - KNOB_SIZE);
        var nearest = indexFromPct(pctHover, lvls.length);
        var tickX = rect.left + KNOB_RADIUS + pctFromIndex(nearest, lvls.length) * usable;
        var curIdx = currentDisplayedIndex();
        var nextHover = (Math.abs(ev.clientX - tickX) <= 11 && nearest !== curIdx && !(lvls[nearest] && lvls[nearest].disabled)) ? nearest : -1;
        if (nextHover !== hoveredDot) {
          hoveredDot = nextHover;
          updateDotStates(curIdx);
        }
      });

      railEl.addEventListener('pointerup', finishDrag);
      railEl.addEventListener('pointercancel', finishDrag);
      railEl.addEventListener('lostpointercapture', finishDrag);
      railEl.addEventListener('pointerleave', function () {
        hideTooltip(knobEl);
        if (hoveredDot !== -1) {
          hoveredDot = -1;
          updateDotStates(currentDisplayedIndex());
        }
      });

      function stepEffort(delta, source) {
        var lvls = activeLevels();
        if (lvls.length < 2) return;
        if (isPersistentArmed()) {
          if (delta < 0) {
            var hi = highestEnabledIndexFor(lvls);
            deactivatePersistentMode(false);
            if (hi >= 0) {
              motion.target = pctFromIndex(hi, lvls.length);
              scheduleRailResizeSync();
              ensureAnimationLoop();
              commitEffortIndex(hi, { keepPersistent: false });
            }
          }
          return;
        }
        var cur = currentDisplayedIndex();
        var next = cur + delta;
        while (next >= 0 && next < lvls.length && lvls[next] && lvls[next].disabled) {
          next += delta > 0 ? 1 : -1;
        }
        if (delta > 0 && next >= lvls.length) {
          // Wheel scrolling never crosses the isolation barrier into Persistent Mode
          if (source === 'wheel') return;
          if (settings.enablePersistentMode) {
            if (persistentConfirmPending) {
              clearPersistentConfirm(false);
              activatePersistentMode(true);
            } else {
              armPersistentConfirm('keyboard');
            }
          }
          return;
        }
        if (next < 0 || next >= lvls.length || next === cur) {
          clearPersistentConfirm(true);
          return;
        }
        clearPersistentConfirm(false);
        onLevelPreviewChanged(cur, next);
        motion.target = pctFromIndex(next, lvls.length);
        ensureAnimationLoop();
        commitEffortIndex(next, { keepPersistent: false });
      }

      railEl.addEventListener('keydown', function (ev) {
        var lvls = activeLevels();
        if (lvls.length < 2) return;
        if (ev.key === 'Enter' && persistentConfirmPending && settings.enablePersistentMode && !isPersistentArmed()) {
          ev.preventDefault();
          ev.stopPropagation();
          clearPersistentConfirm(false);
          activatePersistentMode(true);
          return;
        }
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') { ev.preventDefault(); ev.stopPropagation(); stepEffort(1, 'keyboard'); }
        else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') { ev.preventDefault(); ev.stopPropagation(); stepEffort(-1, 'keyboard'); }
        else if (ev.key === 'Home') {
          ev.preventDefault();
          ev.stopPropagation();
          var wasPersistent = isPersistentArmed();
          if (wasPersistent) deactivatePersistentMode(false);
          var first = nearestEnabledIndex(lvls, 0);
          if (first !== currentDisplayedIndex() || wasPersistent) {
            clearPersistentConfirm(false);
            onLevelPreviewChanged(currentDisplayedIndex(), first);
            motion.target = pctFromIndex(first, lvls.length);
            scheduleRailResizeSync();
            ensureAnimationLoop();
            commitEffortIndex(first, { keepPersistent: false });
          } else {
            clearPersistentConfirm(true);
          }
        } else if (ev.key === 'End') {
          ev.preventDefault(); ev.stopPropagation();
          var last = nearestEnabledIndex(lvls, lvls.length - 1);
          if (last !== currentDisplayedIndex() && !isPersistentArmed()) {
            clearPersistentConfirm(false);
            onLevelPreviewChanged(currentDisplayedIndex(), last);
            motion.target = pctFromIndex(last, lvls.length);
            ensureAnimationLoop();
            commitEffortIndex(last, { keepPersistent: false });
            return;
          }
          if (settings.enablePersistentMode && !isPersistentArmed()) {
            if (persistentConfirmPending) {
              clearPersistentConfirm(false);
              activatePersistentMode(true);
            } else {
              armPersistentConfirm('keyboard');
            }
          }
        }
      });

      railEl.addEventListener('wheel', function (ev) {
        var lvls = activeLevels();
        if (lvls.length < 2 || dragging) return;
        ev.preventDefault();
        ev.stopPropagation();
        var now = nowMs();
        if (now - wheelLastEventMs > WHEEL_IDLE_RESET_MS) wheelAccum = 0;
        wheelLastEventMs = now;
        var scale = ev.deltaMode === 1 ? 32 : (ev.deltaMode === 2 ? 120 : 1);
        var dx = (Number(ev.deltaX) || 0) * scale;
        var dy = (Number(ev.deltaY) || 0) * scale;
        var delta = Math.abs(dx) > Math.abs(dy) ? dx : -dy;
        if (delta === 0) return;
        if ((wheelAccum > 0 && delta < 0) || (wheelAccum < 0 && delta > 0)) {
          wheelAccum = 0;
        }
        wheelAccum += delta;
        if (Math.abs(wheelAccum) < WHEEL_THRESHOLD) return;
        if (now - wheelLastStepMs < WHEEL_STEP_COOLDOWN_MS) {
          wheelAccum = wheelAccum > 0 ? WHEEL_THRESHOLD : -WHEEL_THRESHOLD;
          return;
        }
        var dir = wheelAccum > 0 ? 1 : -1;
        wheelAccum = 0;
        wheelLastStepMs = now;
        stepEffort(dir, 'wheel');
      }, { passive: false });
    }

    /* ── Native Antigravity Delegation (Fiber Primary + Coalesced DOM Fallback) ─ */
    function commitEffortIndex(index, opts) {
      if (!catalog || !catalog.activeItem) return;
      var keepPersistent = Boolean(opts && opts.keepPersistent);
      var item = catalog.activeItem;
      var lvl = item.levels[index];
      if (!lvl || lvl.disabled) return;

      if (!keepPersistent && settings.persistentMode) {
        persistSettingsPatch({ persistentMode: false, persistentActivatedAt: 0 });
      }

      item.activeIndex = index;
      item.currentEffort = lvl.id;
      if (settings.rememberPerModelEffort && !keepPersistent) {
        settings.modelEfforts[item.base] = lvl.id;
        writeLocalStorage();
        sendBridgeMessage('setModelEffort', { base: item.base, effortId: lvl.id });
      }
      setOptimistic(item.base, lvl.id);
      renderEffortState(keepPersistent ? 1 : motion.x);
      syncAllTriggers();

      if (catalog.source === 'fiber' && activeCtx && typeof activeCtx.setSelectedModel === 'function' && lvl.option) {
        try {
          activeCtx.setSelectedModel(lvl.option);
        } catch (_e) {
          void queueDomFallbackCommit(item.base, lvl.id, item.label);
        }
      } else {
        void queueDomFallbackCommit(item.base, lvl.id, item.label);
      }
    }

    function commitModelSelection(item) {
      if (!item || item.disabled) return;
      var targetOption = item.targetOption;
      var chosenEffortIdx = item.activeIndex;
      if (item.isMultiEffort && item.levels.length > 0) {
        var idx = -1;
        if (isPersistentArmed()) {
          // Preserve Persistent Mode by automatically mapping new model to its highest native stop
          idx = highestEnabledIndexFor(item.levels);
        }
        if (idx < 0) {
          var remembered = settings.rememberPerModelEffort ? (settings.modelEfforts[item.base] || settings.modelEfforts[item.label]) : '';
          if (remembered) {
            for (var i = 0; i < item.levels.length; i += 1) {
              if (item.levels[i].id === remembered && !item.levels[i].disabled) { idx = i; break; }
            }
          }
        }
        if (idx < 0) idx = defaultEffortIndexFor(item.levels, item.defaultEffort);
        chosenEffortIdx = idx;
        item.activeIndex = idx;
        item.currentEffort = item.levels[idx].id;
        targetOption = item.levels[idx].option || targetOption;
      }

      if (catalog && catalog.items) {
        for (var j = 0; j < catalog.items.length; j += 1) {
          catalog.items[j].isActive = (catalog.items[j].key === item.key);
        }
        catalog.activeItem = item;
      }

      if (item.isMultiEffort) setOptimistic(item.base, item.currentEffort);
      else clearOptimistic();

      if (catalog && catalog.source === 'fiber' && activeCtx && typeof activeCtx.setSelectedModel === 'function' && targetOption) {
        try {
          activeCtx.setSelectedModel(targetOption);
        } catch (_e) {
          void queueDomFallbackCommit(item.base, item.currentEffort, item.label);
        }
      } else {
        void queueDomFallbackCommit(item.base, item.currentEffort, item.label);
      }

      if (item.isMultiEffort && item.levels.length >= 2) {
        cancelQuotaWarning();
        var nextPct = isPersistentArmed() ? 1 : pctFromIndex(chosenEffortIdx, item.levels.length);
        motion.x = nextPct;
        motion.target = nextPct;
        motion.v = 0;
        setPane('effort', { focus: true });
      } else {
        closePopover(true);
      }
      syncAllTriggers();
    }

    function resetToDefaultEffort() {
      if (!catalog || !catalog.activeItem) return;
      var item = catalog.activeItem;
      var wasPersistent = isPersistentArmed();
      clearPersistentConfirm(false);
      resetBarrierVisuals();
      cancelQuotaWarning();
      if (wasPersistent) {
        persistSettingsPatch({ persistentMode: false, persistentActivatedAt: 0 });
      }
      if (!item.isMultiEffort) {
        renderEffortState(0);
        syncAllTriggers();
        return;
      }
      var defIdx = defaultEffortIndexFor(item.levels, item.defaultEffort);
      var curIdx = currentDisplayedIndex();
      motion.target = pctFromIndex(defIdx, item.levels.length);
      scheduleRailResizeSync();
      ensureAnimationLoop();
      if (defIdx !== curIdx || wasPersistent) {
        commitEffortIndex(defIdx, { keepPersistent: false });
      } else {
        renderEffortState(motion.x);
      }
    }

    function setOptimistic(base, effortId) {
      clearOptimistic();
      committedOptimistic = {
        base: base,
        effortId: effortId,
        timer: setTimeout(function () {
          committedOptimistic = null;
          if (disposed) return;
          refreshCatalogFromHost();
          if (isOpen && !dragging && catalog && catalog.activeItem) {
            var lvls = activeLevels();
            if (currentPane === 'effort' && lvls.length >= 2) {
              motion.target = isPersistentArmed() ? 1 : pctFromIndex(committedIndex(), lvls.length);
              renderEffortState(motion.x);
              ensureAnimationLoop();
            } else if (currentPane === 'models') {
              renderModelsList();
            }
          }
          syncAllTriggers();
        }, 2500),
      };
    }

    function clearOptimistic() {
      if (committedOptimistic && committedOptimistic.timer) clearTimeout(committedOptimistic.timer);
      committedOptimistic = null;
    }

    function sleepMs(ms) {
      return new Promise(function (resolve) { setTimeout(resolve, ms); });
    }

    function queueDomFallbackCommit(targetBase, targetEffortId, targetLabel) {
      if (domFallbackBusy) {
        pendingDomCommit = { targetBase: targetBase, targetEffortId: targetEffortId, targetLabel: targetLabel || '' };
        return Promise.resolve(true);
      }
      return commitViaDomFallback(targetBase, targetEffortId, targetLabel || '');
    }

    function getCtxSetIsOpen(ctx) {
      if (!ctx) return null;
      if (typeof ctx.setIsOpen === 'function') return ctx.setIsOpen;
      if (ctx.provider && typeof ctx.provider.setIsOpen === 'function') return ctx.provider.setIsOpen;
      return null;
    }

    function openNativeTriggerRaw(trg, ctx) {
      var setter = getCtxSetIsOpen(ctx);
      if (setter) {
        try {
          setter(true);
          return true;
        } catch (_e) {}
      }
      if (!trg || !trg.isConnected) return false;
      bypassNativeClick = true;
      try {
        if (typeof PointerEvent === 'function') {
          trg.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
        }
        if (typeof MouseEvent === 'function') {
          trg.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
        }
        if (trg.getAttribute('aria-expanded') !== 'true' && !doc.querySelector('[data-testid="model-selector-panel"]')) {
          trg.click();
        }
        return true;
      } finally {
        bypassNativeClick = false;
      }
    }

    function closeNativeTriggerRaw(trg, ctx) {
      var setter = getCtxSetIsOpen(ctx);
      if (setter) {
        try {
          setter(false);
          return true;
        } catch (_e) {}
      }
      if (!trg || !trg.isConnected) return false;
      if (trg.getAttribute('aria-expanded') === 'true' || doc.querySelector('[data-testid="model-selector-panel"]')) {
        bypassNativeClick = true;
        try {
          if (typeof MouseEvent === 'function') {
            trg.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
          }
          if (trg.getAttribute('aria-expanded') === 'true' || doc.querySelector('[data-testid="model-selector-panel"]')) {
            if (typeof KeyboardEvent === 'function') {
              doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
            }
          }
          if (trg.getAttribute('aria-expanded') === 'true') {
            trg.click();
          }
        } catch (_e2) {} finally { bypassNativeClick = false; }
      }
      return true;
    }

    async function commitViaDomFallback(targetBase, targetEffortId, targetLabel) {
      if (disposed || !activeTrigger || !activeTrigger.isConnected) return false;
      domFallbackBusy = true;
      var openedNativeByUs = false;
      var committed = false;
      doc.documentElement.setAttribute('data-ptmod-ces-cloaked', '1');
      try {
        if (activeTrigger.getAttribute('aria-expanded') !== 'true' && !(activeCtx && activeCtx.provider && activeCtx.provider.open === true)) {
          openedNativeByUs = openNativeTriggerRaw(activeTrigger, activeCtx);
        }
        var panel = null;
        for (var i = 0; i < 30; i += 1) {
          if (disposed) return false;
          panel = doc.querySelector('[data-testid="model-selector-panel"]');
          if (panel) break;
          await sleepMs(20);
        }
        if (disposed || !panel) return false;

        var groups = panel.querySelectorAll('[data-testid="model-selector-effort-group"]');
        for (var g = 0; g < groups.length; g += 1) {
          var base = groups[g].getAttribute('data-model-base') || (groups[g].textContent || '').trim();
          if (base !== targetBase && (!targetLabel || base !== targetLabel)) continue;
          var row = groups[g].closest('[role="menuitem"]') || groups[g];
          if (row.getAttribute('aria-disabled') === 'true' || row.hasAttribute('data-disabled')) return false;
          if (!targetEffortId) {
            row.click();
            committed = true;
            return true;
          }
          if (!row.id) return false;
          row.focus({ preventScroll: true });
          row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, bubbles: true }));
          row.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, bubbles: true }));
          var submenu = null;
          for (var s = 0; s < 30; s += 1) {
            if (disposed) return false;
            var menus = doc.querySelectorAll('[role="menu"]');
            for (var m = 0; m < menus.length; m += 1) {
              if (menus[m].getAttribute('aria-labelledby') === row.id && !menus[m].hasAttribute('data-closed')) {
                submenu = menus[m];
                submenu.setAttribute('data-ptmod-ces-native-cloak', '1');
                break;
              }
            }
            if (submenu) break;
            await sleepMs(20);
          }
          if (disposed || !submenu) return false;
          var opts = submenu.querySelectorAll('[data-testid="model-selector-effort-option"]');
          for (var o = 0; o < opts.length; o += 1) {
            var optRow = opts[o].closest('[role="menuitemradio"],[role="menuitem"]');
            if (optRow && optRow.closest('[role="menu"]') !== submenu) continue;
            if (optRow && (optRow.hasAttribute('aria-haspopup') || optRow.getAttribute('aria-disabled') === 'true' || optRow.hasAttribute('data-disabled'))) continue;
            if (normalizeEffortId(opts[o].getAttribute('data-effort')) === normalizeEffortId(targetEffortId)) {
              (optRow || opts[o]).click();
              committed = true;
              return true;
            }
          }
          return false;
        }

        var singles = panel.querySelectorAll('[data-testid="model-selector-item"],[data-testid="model-selector-custom-item"]');
        for (var k = 0; k < singles.length; k += 1) {
          var lbl = singles[k].getAttribute('data-model-label') || (singles[k].textContent || '').trim();
          if ((lbl === targetBase || (targetLabel && lbl === targetLabel)) && singles[k].getAttribute('aria-disabled') !== 'true') {
            singles[k].click();
            committed = true;
            return true;
          }
        }
        return false;
      } catch (_e) {
        return false;
      } finally {
        if (openedNativeByUs && !committed) {
          closeNativeTriggerRaw(activeTrigger, activeCtx);
        }
        var cloaked = doc.querySelectorAll('[data-ptmod-ces-native-cloak="1"]');
        for (var c = 0; c < cloaked.length; c += 1) cloaked[c].removeAttribute('data-ptmod-ces-native-cloak');
        doc.documentElement.removeAttribute('data-ptmod-ces-cloaked');
        domFallbackBusy = false;
        if (pendingDomCommit && !disposed) {
          var next = pendingDomCommit;
          pendingDomCommit = null;
          void commitViaDomFallback(next.targetBase, next.targetEffortId, next.targetLabel);
        }
      }
    }

    function openNativeMenu(focusUsage) {
      var trg = activeTrigger || doc.querySelector('[data-testid="model-selector-trigger"]');
      var ctx = (trg ? findModelSelectorContext(doc, trg) : null) || activeCtx;
      clearOptimistic();
      closePopover(false);
      openNativeTriggerRaw(trg, ctx);
      if (focusUsage) {
        if (usagePollTimer) { clearTimeout(usagePollTimer); usagePollTimer = null; }
        var attempts = 0;
        var tryFocusUsage = function () {
          usagePollTimer = null;
          if (disposed) return;
          var panel = doc.querySelector('[data-testid="model-selector-panel"]');
          if (panel) {
            var direct = typeof panel.querySelector === 'function'
              ? panel.querySelector('[data-testid="model-selector-view-usage"]')
              : null;
            if (direct) {
              if (typeof direct.focus === 'function') direct.focus({ preventScroll: true });
              direct.click();
              return;
            }
            var candidates = panel.querySelectorAll('button,[role="menuitem"]');
            for (var i = 0; i < candidates.length; i += 1) {
              var txt = (candidates[i].textContent || '').trim();
              if (/^(?:view\s+usage|usage|查看额度|查看用量|用量)$/i.test(txt)) {
                candidates[i].focus({ preventScroll: true });
                candidates[i].click();
                return;
              }
            }
          }
          if (attempts < 10) {
            attempts += 1;
            usagePollTimer = setTimeout(tryFocusUsage, 25);
          }
        };
        usagePollTimer = setTimeout(tryFocusUsage, 25);
      }
    }

    /* ── Catalog Refresh (Zero Hallucinated Efforts; Strict Native Deferral) ─ */
    function refreshCatalogFromHost() {
      var trigInfo = readTriggerSelection(activeTrigger);
      if (trigInfo && (trigInfo.isOrchestrator || trigInfo.hasContextSuffix)) {
        return { deferNative: true, reason: trigInfo.isOrchestrator ? 'orchestrator' : 'context-window' };
      }

      var ctx = findModelSelectorContext(doc, activeTrigger);
      activeCtx = ctx;
      if (ctx && (ctx.bestOfNEnabled || ctx.isLoading)) {
        return { deferNative: true, reason: ctx.bestOfNEnabled ? 'best-of-n' : 'loading' };
      }
      if (ctx && ctx.provider) {
        var nextCat = buildCatalogFromFiber(ctx.provider, null, settings.rememberPerModelEffort ? settings.modelEfforts : null, resolveLang());
        if (nextCat) {
          catalog = nextCat;
          if (committedOptimistic && catalog.activeItem &&
              committedOptimistic.base === catalog.activeItem.base &&
              committedOptimistic.effortId === catalog.activeItem.currentEffort) {
            clearOptimistic();
          }
          return { deferNative: false };
        }
        return { deferNative: true, reason: 'unmatched-active-model' };
      }
      return { deferNative: true, reason: 'no-fiber' };
    }

    /* ── Visual Rendering ── */
    function rebuildDots(count) {
      if (!dotsWrapEl) return;
      if (dotEls.length === count) return;
      while (dotsWrapEl.firstChild) dotsWrapEl.removeChild(dotsWrapEl.firstChild);
      dotEls = [];
      for (var i = 0; i < count; i += 1) {
        var dot = doc.createElement('span');
        dot.className = 'ptmod-ces-dot';
        var tick = count > 1 ? i / (count - 1) : 0;
        dot.style.left = 'calc(' + KNOB_RADIUS + 'px + ' + tick + ' * (100% - ' + KNOB_SIZE + 'px))';
        dotsWrapEl.appendChild(dot);
        dotEls.push(dot);
      }
    }

    function updateDotStates(activeIdx) {
      for (var i = 0; i < dotEls.length; i += 1) {
        dotEls[i].setAttribute('data-passed', i <= activeIdx ? '1' : '0');
        dotEls[i].setAttribute('data-hovered', i === hoveredDot ? '1' : '0');
      }
    }

    function renderEffortState(posPct) {
      if (!portalEl || !catalog || !catalog.activeItem) return;
      var item = catalog.activeItem;
      var lvls = item.levels || [];
      var isMulti = item.isMultiEffort && lvls.length >= 2;
      var idx = currentDisplayedIndex();
      var lvl = lvls[idx] || null;
      var persistentNow = isPersistentDisplayed();
      var isRepelling = Boolean(dragging && !persistentNow && barrierState.state === 'repel');
      var isSnapPreview = Boolean(dragging && previewPersistent === true && !isPersistentArmed());
      var isConfirming = Boolean(!dragging && !persistentNow && persistentConfirmPending && settings.enablePersistentMode);
      var showGuideSub = Boolean(isRepelling || isSnapPreview || isConfirming);
      var pct = persistentNow
        ? 1
        : (typeof posPct === 'number' ? clamp01(posPct) : pctFromIndex(idx, lvls.length));
      var topTier = !persistentNow && isMulti && isTopTierEffort(lvl, idx, lvls.length);
      var aurora = !persistentNow && isMulti ? auroraEnergyFor(pct, lvls) : 0;
      var starEnergy = persistentNow ? 1 : aurora;
      lastStarEnergy = starEnergy;

      portalEl.setAttribute('data-theme', detectDarkTheme(doc, win) ? 'dark' : 'light');
      portalEl.setAttribute('data-top-tier', topTier ? '1' : '0');
      portalEl.setAttribute('data-persistent-enabled', settings.enablePersistentMode ? '1' : '0');
      portalEl.setAttribute('data-persistent', persistentNow ? '1' : '0');
      portalEl.setAttribute('data-persistent-confirm', isConfirming ? '1' : '0');
      portalEl.setAttribute('data-persistent-guide', showGuideSub ? '1' : '0');
      portalEl.setAttribute('data-barrier-state', isRepelling ? 'repel' : (persistentNow ? 'snapped' : 'normal'));
      portalEl.setAttribute('data-persistent-warning', (showingPersistentWarning && persistentNow && !showGuideSub) ? '1' : '0');
      portalEl.setAttribute('data-locked', isMulti ? '0' : '1');
      portalEl.setAttribute('data-ticks', settings.reachedTicks);

      portalEl.setAttribute('aria-label', tr('dialogLabel'));
      if (isConfirming) {
        effortTitleText.textContent = tr('persistentConfirmTitle');
      } else if (persistentNow) {
        effortTitleText.textContent = tr('persistentTitle');
      } else {
        effortTitleText.textContent = isMulti && lvl ? effortName(lvl.id, false) : item.label;
      }

      if (isSnapPreview) {
        modelSubSpan.textContent = tr('persistentReleaseSub');
        modelSubSpan.title = tr('persistentReleaseSub');
      } else if (isRepelling) {
        modelSubSpan.textContent = tr('persistentRepelSub');
        modelSubSpan.title = tr('persistentRepelSub');
      } else if (isConfirming) {
        var confSub = persistentConfirmSource === 'keyboard' ? tr('persistentConfirmKeySub') : tr('persistentConfirmClickSub');
        modelSubSpan.textContent = confSub;
        modelSubSpan.title = confSub;
      } else if (showingPersistentWarning && persistentNow) {
        modelSubSpan.textContent = tr('quotaWarning');
        modelSubSpan.title = tr('quotaWarning');
      } else {
        modelSubSpan.textContent = (isMulti || persistentNow) ? item.label : tr('selectModel');
        modelSubSpan.title = item.label;
      }
      if (warningWrapEl) warningWrapEl.setAttribute('aria-hidden', showingWarning ? 'false' : 'true');
      warningTextSpan.textContent = showingWarning ? tr('quotaWarning') : '';

      toolLeftBtn.setAttribute('aria-label', tr('preferences'));
      toolRightBtn.setAttribute('aria-label', tr('resetDefault'));
      headerBtn.setAttribute('aria-label', tr('selectModel'));
      if (infBtnEl) {
        var chargeVal = isConfirming ? 1 : (isRepelling ? barrierState.tension : 0);
        infBtnEl.setAttribute('aria-label', isConfirming ? tr('persistentConfirmAria') : tr('persistentAria'));
        infBtnEl.setAttribute('aria-pressed', persistentNow ? 'true' : (isConfirming ? 'mixed' : 'false'));
        infBtnEl.setAttribute('data-confirm', isConfirming ? '1' : '0');
        infBtnEl.style.setProperty('--ptmod-ces-charge', String(Math.round(chargeVal * 1000) / 1000));
        infBtnEl.style.setProperty('--ptmod-ces-inf-shift', (isRepelling ? barrierState.infShiftPx : 0) + 'px');
      }

      var isAtDefault = !persistentNow && !isConfirming && (!isMulti || (lvl && item.defaultEffort && normalizeEffortId(lvl.id) === normalizeEffortId(item.defaultEffort)));
      toolRightBtn.disabled = Boolean(isAtDefault);

      if (!isMulti) {
        railWrapEl.style.display = 'none';
        fixedNoteEl.style.display = 'flex';
        fixedNoteTextEl.textContent = tr('fixedEffort');
        if (fixedInfBtnEl) {
          fixedInfBtnEl.style.display = settings.enablePersistentMode ? 'inline-flex' : 'none';
          fixedInfBtnEl.setAttribute('aria-pressed', persistentNow ? 'true' : (isConfirming ? 'mixed' : 'false'));
          fixedInfBtnEl.setAttribute('data-confirm', isConfirming ? '1' : '0');
          fixedInfBtnEl._labelEl.textContent = isConfirming ? tr('persistentFixedConfirm') : tr('persistentFixedToggle');
        }
        return;
      }

      railWrapEl.style.display = 'flex';
      fixedNoteEl.style.display = 'none';

      rebuildDots(lvls.length);
      updateDotStates(idx);

      railEl.style.setProperty('--ptmod-ces-pos', String(Math.round(pct * 10000) / 10000));
      var knobOx = isRepelling ? barrierState.knobOffsetPx : 0;
      var knobSx = isRepelling ? Math.round((1 - barrierState.squish * 0.05) * 1000) / 1000 : 1;
      var knobSy = isRepelling ? Math.round((1 + barrierState.squish * 0.045) * 1000) / 1000 : 1;
      railEl.style.setProperty('--ptmod-ces-knob-ox', knobOx + 'px');
      railEl.style.setProperty('--ptmod-ces-knob-sx', String(knobSx));
      railEl.style.setProperty('--ptmod-ces-knob-sy', String(knobSy));
      var blueAlpha = persistentNow ? 0 : (pct <= 0.015 ? 0 : Math.min(1, pct / 0.08));
      railEl.style.setProperty('--ptmod-ces-blue-alpha', String(Math.round(blueAlpha * 1000) / 1000));
      railEl.style.setProperty('--ptmod-ces-aurora', String(Math.round(aurora * 1000) / 1000));
      railEl.style.setProperty('--ptmod-ces-stars', String(Math.round(starEnergy * 1000) / 1000));

      var maxStop = settings.enablePersistentMode ? lvls.length : (lvls.length - 1);
      var persistentValText = lvl
        ? tr('persistentValueTextWithEffort').replace('{effort}', effortName(lvl.id, false))
        : tr('persistentValueText');
      railEl.setAttribute('aria-label', tr('reasoningEffort'));
      railEl.setAttribute('aria-valuemin', '0');
      railEl.setAttribute('aria-valuemax', String(maxStop));
      railEl.setAttribute('aria-valuenow', String(persistentNow ? lvls.length : idx));
      railEl.setAttribute('aria-valuetext', persistentNow ? persistentValText : (lvl ? effortName(lvl.id, false) : ''));

      if (isOpen && starEnergy > 0.02) ensureAnimationLoop();
    }

    function renderModelsList() {
      if (!modelsScrollEl) return;
      modelsTitleEl.textContent = tr('selectModel');
      modelsBackBtn.setAttribute('aria-label', tr('back'));
      modelsBackBtn.title = tr('back');
      modelsScrollEl.setAttribute('aria-label', tr('modelsListLabel'));
      if (portalEl) portalEl.setAttribute('aria-label', tr('dialogLabel'));
      footerUsageBtn._labelEl.textContent = tr('viewUsage');
      footerNativeBtn._labelEl.textContent = tr('nativeMenu');

      while (modelsScrollEl.firstChild) modelsScrollEl.removeChild(modelsScrollEl.firstChild);

      var allItems = (catalog && Array.isArray(catalog.items)) ? catalog.items : [];
      var showFilter = allItems.length >= 10;
      if (modelsFilterWrap && modelsFilterInput) {
        modelsFilterWrap.style.display = showFilter ? 'block' : 'none';
        modelsFilterInput.setAttribute('placeholder', tr('filterPlaceholder'));
        modelsFilterInput.setAttribute('aria-label', tr('filterPlaceholder'));
        if (!showFilter && modelsFilterQuery) {
          modelsFilterQuery = '';
          modelsFilterInput.value = '';
        }
      }

      if (allItems.length === 0) {
        var emptyEl = doc.createElement('div');
        emptyEl.className = 'ptmod-ces-empty';
        emptyEl.textContent = tr('emptyModels');
        modelsScrollEl.appendChild(emptyEl);
        return;
      }

      var q = showFilter ? modelsFilterQuery.trim().toLowerCase() : '';
      var items = q
        ? allItems.filter(function (it) {
            return String(it.label || '').toLowerCase().indexOf(q) >= 0 ||
              String(it.base || '').toLowerCase().indexOf(q) >= 0;
          })
        : allItems;

      if (items.length === 0) {
        var noMatchEl = doc.createElement('div');
        noMatchEl.className = 'ptmod-ces-empty';
        noMatchEl.textContent = tr('noMatchingModels');
        modelsScrollEl.appendChild(noMatchEl);
        return;
      }

      var persistentArmed = isPersistentArmed();

      for (var i = 0; i < items.length; i += 1) {
        (function (item) {
          var row = doc.createElement('button');
          row.type = 'button';
          row.className = 'ptmod-ces-model-row';
          row.setAttribute('role', 'option');
          row.setAttribute('data-active', item.isActive ? '1' : '0');
          row.setAttribute('aria-selected', item.isActive ? 'true' : 'false');
          row.disabled = Boolean(item.disabled);

          var left = doc.createElement('span');
          left.className = 'ptmod-ces-model-row-left';

          var nameEl = doc.createElement('span');
          nameEl.className = 'ptmod-ces-model-row-name';
          nameEl.textContent = item.label;
          left.appendChild(nameEl);

          if (item.warningText) {
            var warnEl = doc.createElement('span');
            warnEl.className = 'ptmod-ces-warn-dot';
            warnEl.setAttribute('tabindex', '0');
            warnEl.setAttribute('role', 'img');
            warnEl.setAttribute('aria-label', item.warningText);
            warnEl.appendChild(makeSvg(doc, '0 0 24 24', [
              'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
              'M12 9v4', 'M12 17h.01',
            ]));
            warnEl.addEventListener('mouseenter', function () { showTooltip(warnEl, item.warningText); });
            warnEl.addEventListener('mouseleave', function () { hideTooltip(warnEl); });
            warnEl.addEventListener('focus', function () { showTooltip(warnEl, item.warningText); });
            warnEl.addEventListener('blur', function () { hideTooltip(warnEl); });
            left.appendChild(warnEl);
          }

          if (item.badge) {
            var badgeEl = doc.createElement('span');
            badgeEl.className = 'ptmod-ces-badge';
            badgeEl.textContent = item.badge;
            if (item.tagDescription) {
              badgeEl.setAttribute('tabindex', '0');
              badgeEl.setAttribute('role', 'note');
              badgeEl.setAttribute('aria-label', item.badge + ': ' + item.tagDescription);
              badgeEl.addEventListener('mouseenter', function () { showTooltip(badgeEl, item.tagDescription); });
              badgeEl.addEventListener('mouseleave', function () { hideTooltip(badgeEl); });
              badgeEl.addEventListener('focus', function () { showTooltip(badgeEl, item.tagDescription); });
              badgeEl.addEventListener('blur', function () { hideTooltip(badgeEl); });
            }
            left.appendChild(badgeEl);
          }

          var right = doc.createElement('span');
          right.className = 'ptmod-ces-model-row-right';

          if (item.isActive && persistentArmed) {
            var pEffEl = doc.createElement('span');
            pEffEl.className = 'ptmod-ces-row-effort';
            pEffEl.textContent = tr('persistentBadge');
            pEffEl.setAttribute('data-persistent', '1');
            right.appendChild(pEffEl);
          } else if (item.isMultiEffort && item.currentEffort) {
            var effEl = doc.createElement('span');
            effEl.className = 'ptmod-ces-row-effort';
            effEl.textContent = effortName(item.currentEffort, true);
            var isTop = isTopTierEffort(item.levels[item.activeIndex], item.activeIndex, item.levels.length);
            effEl.setAttribute('data-top-tier', isTop ? '1' : '0');
            right.appendChild(effEl);
          }

          if (item.isActive) {
            right.appendChild(makeSvg(doc, '0 0 24 24', ['m20 6-11 11-5-5'], 'ptmod-ces-check'));
          }

          row.appendChild(left);
          row.appendChild(right);
          row.addEventListener('click', function (ev) {
            ev.stopPropagation();
            hideTooltip();
            commitModelSelection(item);
          });
          modelsScrollEl.appendChild(row);
        })(items[i]);
      }
    }

    function buildPrefsDom() {
      if (!prefsBodyEl || prefsControls) return;
      while (prefsBodyEl.firstChild) prefsBodyEl.removeChild(prefsBodyEl.firstChild);

      var segDefs = [
        { key: 'entryMode', labelKey: 'entryModeLabel', opts: [
          { value: 'slider-first', labelKey: 'entrySliderFirst' },
          { value: 'model-first', labelKey: 'entryModelFirst' },
        ] },
        { key: 'motion', labelKey: 'motionLabel', opts: [
          { value: 'full', labelKey: 'motionFull' },
          { value: 'fast', labelKey: 'motionFast' },
          { value: 'quick', labelKey: 'motionQuick' },
        ] },
        { key: 'reachedTicks', labelKey: 'ticksLabel', opts: [
          { value: 'codex', labelKey: 'ticksCodex' },
          { value: 'dim', labelKey: 'ticksDim' },
          { value: 'hidden', labelKey: 'ticksHidden' },
        ] },
        { key: 'language', labelKey: 'languageLabel', opts: [
          { value: 'auto', labelKey: 'langAuto' },
          { value: 'zh-CN', labelKey: 'langZh' },
          { value: 'en', labelKey: 'langEn' },
        ] },
      ];

      var segGroups = [];
      for (var s = 0; s < segDefs.length; s += 1) {
        (function (def) {
          var grp = doc.createElement('div');
          grp.className = 'ptmod-ces-pref-group';
          var lbl = doc.createElement('div');
          lbl.className = 'ptmod-ces-pref-label';
          var seg = doc.createElement('div');
          seg.className = 'ptmod-ces-seg';
          seg.setAttribute('role', 'group');
          var btns = [];
          for (var i = 0; i < def.opts.length; i += 1) {
            (function (opt) {
              var btn = doc.createElement('button');
              btn.type = 'button';
              btn.className = 'ptmod-ces-seg-btn';
              btn.addEventListener('click', function (ev) {
                ev.stopPropagation();
                var patch = {};
                patch[def.key] = opt.value;
                applyConfig(patch, true);
                renderPrefsPane();
              });
              seg.appendChild(btn);
              btns.push({ value: opt.value, labelKey: opt.labelKey, btn: btn });
            })(def.opts[i]);
          }
          grp.appendChild(lbl);
          grp.appendChild(seg);
          prefsBodyEl.appendChild(grp);
          segGroups.push({ key: def.key, labelKey: def.labelKey, labelEl: lbl, segEl: seg, btns: btns });
        })(segDefs[s]);
      }

      var togglesGrp = doc.createElement('div');
      togglesGrp.className = 'ptmod-ces-pref-group ptmod-ces-toggles-group';
      var tLbl = doc.createElement('div');
      tLbl.className = 'ptmod-ces-pref-label';
      togglesGrp.appendChild(tLbl);

      var toggleDefs = [
        { key: 'enablePersistentMode', labelKey: 'togglePersistent', violet: true },
        { key: 'showSparkles', labelKey: 'toggleSparkles' },
        { key: 'showQuotaWarning', labelKey: 'toggleWarning' },
        { key: 'showSelectEffortLabel', labelKey: 'toggleOpenLabel' },
        { key: 'rememberPerModelEffort', labelKey: 'toggleRemember' },
      ];
      var switches = [];
      for (var t = 0; t < toggleDefs.length; t += 1) {
        (function (item) {
          var row = doc.createElement('button');
          row.type = 'button';
          row.className = 'ptmod-ces-toggle-row';
          row.setAttribute('role', 'switch');
          var txt = doc.createElement('span');
          var sw = doc.createElement('span');
          sw.className = 'ptmod-ces-switch';
          sw.setAttribute('aria-hidden', 'true');
          if (item.violet) sw.setAttribute('data-violet', '1');
          row.appendChild(txt);
          row.appendChild(sw);
          row.addEventListener('click', function (ev) {
            ev.stopPropagation();
            var patch = {};
            patch[item.key] = !settings[item.key];
            applyConfig(patch, true);
            renderPrefsPane();
          });
          togglesGrp.appendChild(row);
          switches.push({ key: item.key, labelKey: item.labelKey, row: row, labelEl: txt, sw: sw });
        })(toggleDefs[t]);
      }
      prefsBodyEl.appendChild(togglesGrp);
      prefsControls = { segGroups: segGroups, togglesLabelEl: tLbl, switches: switches };
    }

    function renderPrefsPane() {
      if (!prefsBodyEl) return;
      if (!prefsControls) buildPrefsDom();
      prefsTitleEl.textContent = tr('preferences');
      if (prefsBackBtnEl) {
        prefsBackBtnEl.setAttribute('aria-label', tr('back'));
        prefsBackBtnEl.title = tr('back');
      }
      if (prefsResetBtn) prefsResetBtn.textContent = tr('restoreDefaults');
      if (prefsVersionCap) prefsVersionCap.textContent = 'v' + BUNDLE_VERSION;
      if (portalEl) portalEl.setAttribute('aria-label', tr('dialogLabel'));

      for (var s = 0; s < prefsControls.segGroups.length; s += 1) {
        var grp = prefsControls.segGroups[s];
        var grpLabel = tr(grp.labelKey);
        grp.labelEl.textContent = grpLabel;
        grp.segEl.setAttribute('aria-label', grpLabel);
        for (var i = 0; i < grp.btns.length; i += 1) {
          var b = grp.btns[i];
          b.btn.textContent = tr(b.labelKey);
          b.btn.setAttribute('aria-pressed', settings[grp.key] === b.value ? 'true' : 'false');
        }
      }

      prefsControls.togglesLabelEl.textContent = tr('togglesLabel');
      for (var t = 0; t < prefsControls.switches.length; t += 1) {
        var swItem = prefsControls.switches[t];
        var isOn = Boolean(settings[swItem.key]);
        swItem.labelEl.textContent = tr(swItem.labelKey);
        swItem.row.setAttribute('aria-checked', isOn ? 'true' : 'false');
        swItem.sw.setAttribute('data-on', isOn ? '1' : '0');
      }
    }

    function computeCardHeight(pane) {
      if (pane === 'effort') return EFFORT_PANE_HEIGHT;
      if (pane === 'prefs') return 448;
      var count = (catalog && Array.isArray(catalog.items)) ? catalog.items.length : 1;
      var filterH = count >= 10 ? 34 : 0;
      var listH = Math.max(54, Math.min(284, count * 37 + 12));
      return 40 + filterH + listH + 40;
    }

    function updateTriggerOpenAppearance() {
      if (!activeTrigger || !activeTrigger.isConnected) return;
      activeTrigger.setAttribute('data-ptmod-ces-open', isOpen ? '1' : '0');
      var minW = resolveLang() === 'zh-CN' ? 88 : 108;
      var wideEnough = !activeTrigger.offsetWidth || activeTrigger.offsetWidth >= minW;
      var showSelecting = isOpen && currentPane === 'effort' && settings.showSelectEffortLabel && wideEnough;
      activeTrigger.setAttribute('data-ptmod-ces-selecting', showSelecting ? '1' : '0');
      if (showSelecting) {
        activeTrigger.setAttribute('data-ptmod-ces-open-label', tr('selectEffort'));
      } else {
        activeTrigger.removeAttribute('data-ptmod-ces-open-label');
      }
    }

    function focusActivePane(pane) {
      var target = null;
      if (pane === 'effort') {
        target = (catalog && catalog.activeItem && catalog.activeItem.isMultiEffort)
          ? railEl
          : ((fixedInfBtnEl && settings.enablePersistentMode) ? fixedInfBtnEl : headerBtn);
      } else if (pane === 'models') {
        if (modelsScrollEl) {
          var activeRow = modelsScrollEl.querySelector('.ptmod-ces-model-row[data-active="1"]');
          if (activeRow && !activeRow.disabled) target = activeRow;
          else {
            var allRows = modelsScrollEl.querySelectorAll('.ptmod-ces-model-row');
            for (var i = 0; i < allRows.length; i += 1) {
              if (!allRows[i].disabled) { target = allRows[i]; break; }
            }
          }
        }
        if (!target) target = modelsBackBtn;
        if (target && typeof target.scrollIntoView === 'function') {
          try { target.scrollIntoView({ block: 'nearest' }); } catch (_e) {}
        }
      } else if (pane === 'prefs') {
        target = prefsBackBtnEl;
      }
      if (target && typeof target.focus === 'function') {
        try { target.focus({ preventScroll: true }); } catch (_e) {}
      }
    }

    function setPane(nextPane, opts) {
      hideTooltip();
      if (nextPane !== 'effort') clearPersistentConfirm(false);
      currentPane = nextPane;
      effortPaneEl.setAttribute('data-hidden', nextPane !== 'effort' ? '1' : '0');
      modelsPaneEl.setAttribute('data-hidden', nextPane !== 'models' ? '1' : '0');
      prefsPaneEl.setAttribute('data-hidden', nextPane !== 'prefs' ? '1' : '0');

      if (nextPane === 'effort') renderEffortState(isPersistentDisplayed() ? 1 : motion.x);
      else if (nextPane === 'models') renderModelsList();
      else if (nextPane === 'prefs') {
        renderPrefsPane();
        if (prefsBodyEl) prefsBodyEl.scrollTop = 0;
      }

      var h = computeCardHeight(nextPane);
      cardEl.style.setProperty('--ptmod-ces-h', h + 'px');
      updateTriggerOpenAppearance();
      alignPopover();
      if (nextPane === 'effort') scheduleRailResizeSync();
      if (opts && opts.focus) focusActivePane(nextPane);
      ensureAnimationLoop();
    }

    function alignPopover() {
      if (!portalEl || !isOpen || !activeTrigger || !activeTrigger.isConnected) return;
      var rect = activeTrigger.getBoundingClientRect ? activeTrigger.getBoundingClientRect() : null;
      if (!rect || (rect.width === 0 && rect.height === 0)) return;

      var vw = (win && win.innerWidth) || 1024;
      var vh = (win && win.innerHeight) || 768;
      var w = Math.min(POPOVER_WIDTH, vw - 24);
      var h = computeCardHeight(currentPane);

      var left = Math.round((rect.left + rect.right - w) / 2);
      left = Math.max(12, Math.min(vw - w - 12, left));
      portalEl.style.left = left + 'px';

      var spaceAbove = Math.max(0, rect.top - 16);
      var spaceBelow = Math.max(0, vh - rect.bottom - 16);
      var placeTop = spaceAbove >= h || spaceAbove >= spaceBelow;
      var availSpace = placeTop ? spaceAbove : spaceBelow;

      cardEl.style.maxHeight = Math.max(EFFORT_PANE_HEIGHT, Math.min(472, Math.round(availSpace))) + 'px';

      if (placeTop) {
        portalEl.setAttribute('data-placement', 'top');
        portalEl.style.top = 'auto';
        portalEl.style.bottom = Math.max(12, Math.round(vh - rect.top + 8)) + 'px';
      } else {
        portalEl.setAttribute('data-placement', 'bottom');
        portalEl.style.bottom = 'auto';
        portalEl.style.top = Math.max(12, Math.round(rect.bottom + 8)) + 'px';
      }

      syncStarCanvasSize();
    }

    /* ── Luminous Radial-Bokeh Starfield + Unclipped Micro-Burst + Physics Loop ─ */
    function drawStarfieldAndBurst(ts) {
      var reduced = prefersReducedMotion(win);
      var dpr = getCanvasDpr();
      if (starCtx && starCanvas) {
        starCtx.clearRect(0, 0, starCanvas.width, starCanvas.height);
        if (settings.showSparkles && lastStarEnergy > 0.02 && !reduced) {
          var t = ts / 1000;
          var w = railWidthPx;
          var h = RAIL_HEIGHT;
          var isP = isPersistentDisplayed();

          /* Mystical flowing cosmic nebula light clouds layered softly behind the starfield when Persistent is active */
          if (isP && typeof starCtx.createRadialGradient === 'function') {
            for (var n = 0; n < NEBULA_CLOUDS.length; n += 1) {
              var cl = NEBULA_CLOUDS[n];
              var nxFrac = ((cl.x0 + t * cl.speed) % 1.24 + 1.24) % 1.24 - 0.12;
              var nyFrac = cl.y0 + Math.sin(t * cl.sway + cl.phase) * 0.18;
              var ncx = nxFrac * w * dpr;
              var ncy = nyFrac * h * dpr;
              var nr = Math.max(w * cl.rx, h * cl.ry) * dpr;
              var pulse = 0.76 + 0.24 * Math.sin(t * 0.65 + cl.phase);
              var na = cl.alpha * pulse * lastStarEnergy;
              var nGrad = starCtx.createRadialGradient(ncx, ncy, 0, ncx, ncy, nr);
              nGrad.addColorStop(0, 'rgba(' + cl.color[0] + ',' + cl.color[1] + ',' + cl.color[2] + ',' + na.toFixed(3) + ')');
              nGrad.addColorStop(0.45, 'rgba(' + cl.color[0] + ',' + cl.color[1] + ',' + cl.color[2] + ',' + (na * 0.42).toFixed(3) + ')');
              nGrad.addColorStop(1, 'rgba(' + cl.color[0] + ',' + cl.color[1] + ',' + cl.color[2] + ',0)');
              starCtx.fillStyle = nGrad;
              starCtx.beginPath();
              starCtx.arc(ncx, ncy, nr, 0, Math.PI * 2);
              starCtx.fill();
            }
          }

          for (var i = 0; i < STAR_SEEDS.length; i += 1) {
            var s = STAR_SEEDS[i];
            if (s.isDust && !isP) continue;
            var speedMul = isP ? 0.68 : (0.45 + 0.55 * lastStarEnergy);
            var x = ((s.xFrac * w - t * s.driftSpeed * speedMul) % w + w) % w;
            var y = s.yFrac * h + Math.sin(t * 1.15 + s.phase) * (s.isDust ? 0.35 : 0.60);
            var twinkle = 0.40 + 0.60 * (0.5 + 0.5 * Math.sin(t * s.twinkleFreq + s.phase));
            var alpha = twinkle * lastStarEnergy * (s.isDust ? 0.78 : 0.94);
            var cx = x * dpr;
            var cy = y * dpr;
            var r = s.baseR * dpr;

            if (typeof starCtx.createRadialGradient === 'function') {
              var haloR = r * (s.isHero ? 3.1 : (s.isDust ? 2.0 : 2.3));
              var grad = starCtx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
              if (s.isHero) {
                grad.addColorStop(0, 'rgba(255,255,255,' + (alpha * 0.66).toFixed(3) + ')');
                grad.addColorStop(0.32, 'rgba(232,214,255,' + (alpha * 0.30).toFixed(3) + ')');
                grad.addColorStop(0.68, 'rgba(198,162,255,' + (alpha * 0.09).toFixed(3) + ')');
                grad.addColorStop(1, 'rgba(198,162,255,0)');
              } else if (s.isDust) {
                grad.addColorStop(0, 'rgba(244,238,255,' + (alpha * 0.38).toFixed(3) + ')');
                grad.addColorStop(1, 'rgba(220,200,255,0)');
              } else {
                grad.addColorStop(0, 'rgba(255,255,255,' + (alpha * 0.50).toFixed(3) + ')');
                grad.addColorStop(0.42, 'rgba(232,218,255,' + (alpha * 0.18).toFixed(3) + ')');
                grad.addColorStop(1, 'rgba(232,218,255,0)');
              }
              starCtx.fillStyle = grad;
              starCtx.beginPath();
              starCtx.arc(cx, cy, haloR, 0, Math.PI * 2);
              starCtx.fill();
            }

            starCtx.beginPath();
            starCtx.arc(cx, cy, r * (s.isHero ? 0.74 : 0.70), 0, Math.PI * 2);
            starCtx.fillStyle = s.isDust
              ? ('rgba(244,238,255,' + (alpha * 0.82).toFixed(3) + ')')
              : ('rgba(255,255,255,' + (alpha * (s.isHero ? 0.96 : 0.90)).toFixed(3) + ')');
            starCtx.fill();
          }
        }
      }

      if (burstCtx && burstCanvas) {
        burstCtx.clearRect(0, 0, burstCanvas.width, burstCanvas.height);
        if (burstStartMs > 0 && !reduced) {
          var elapsed = ts - burstStartMs;
          if (elapsed < BURST_DURATION_MS) {
            var u = elapsed / BURST_DURATION_MS;
            var ease = 1 - Math.pow(1 - u, 3);
            var fade = 1 - u;
            var half = burstCanvas.width / 2;
            var unit = dpr / 2;
            for (var b = 0; b < 18; b += 1) {
              var angle = b * 2.39996 + 0.25;
              var dist = (24 + (10 + (b % 5) * 3.5) * ease) * unit;
              var bx = half + Math.cos(angle) * dist;
              var by = half + Math.sin(angle) * dist;
              var br = (b % 3 === 0 ? 3.0 : 1.9) * unit * (0.45 + 0.55 * fade);
              burstCtx.beginPath();
              burstCtx.arc(bx, by, br, 0, Math.PI * 2);
              burstCtx.fillStyle = b % 2 === 0
                ? 'rgba(186,130,252,' + (0.75 * fade).toFixed(3) + ')'
                : 'rgba(255,255,255,' + (0.85 * fade).toFixed(3) + ')';
              burstCtx.fill();
            }
          } else {
            burstStartMs = 0;
          }
        }
      }
    }

    function needsAnimationFrame() {
      if (disposed || !isOpen || currentPane !== 'effort') return false;
      if (doc.hidden) return false;
      var preset = MOTION_PRESETS[prefersReducedMotion(win) ? 'quick' : settings.motion] || MOTION_PRESETS.full;
      var moving = !dragging && !motionSettled(motion, preset);
      var hasStars = settings.showSparkles && lastStarEnergy > 0.02 && !prefersReducedMotion(win);
      var hasBurst = burstStartMs > 0 && !prefersReducedMotion(win);
      return moving || hasStars || hasBurst;
    }

    function tickAnimation(ts) {
      rafHandle = null;
      if (disposed || !isOpen) return;
      var dt = lastFrameTs ? Math.min(MAX_FRAME_DT, Math.max(0.001, (ts - lastFrameTs) / 1000)) : 0.016;
      lastFrameTs = ts;

      var preset = MOTION_PRESETS[prefersReducedMotion(win) ? 'quick' : settings.motion] || MOTION_PRESETS.full;
      if (!dragging && !motionSettled(motion, preset)) {
        motionStep(motion, dt, preset);
        renderEffortState(motion.x);
      }

      drawStarfieldAndBurst(ts);

      if (needsAnimationFrame()) rafHandle = scheduleRaf(tickAnimation);
      else lastFrameTs = 0;
    }

    function ensureAnimationLoop() {
      if (rafHandle !== null) return;
      if (!needsAnimationFrame()) {
        drawStarfieldAndBurst(nowMs());
        return;
      }
      lastFrameTs = 0;
      rafHandle = scheduleRaf(tickAnimation);
    }

    function stopAnimationLoop() {
      if (rafHandle !== null) { cancelRaf(rafHandle); rafHandle = null; }
      lastFrameTs = 0;
    }

    /* ── Open / Close Popover Lifecycle ── */
    function openPopover(triggerEl, openOpts) {
      if (disposed || !settings.enabled) return false;
      var inputMod = (openOpts && openOpts.inputMod === 'keyboard') ? 'keyboard' : 'pointer';
      var prevTrigger = activeTrigger;
      activeTrigger = triggerEl;
      var status = refreshCatalogFromHost();
      if (status.deferNative || !catalog) {
        activeTrigger = prevTrigger;
        return false;
      }
      if (prevTrigger && prevTrigger !== triggerEl) clearTriggerAttrs(prevTrigger);

      // Defense-in-depth: dismiss any already-open Antigravity native Base UI menu
      var dismissNative = getCtxSetIsOpen(activeCtx);
      if (dismissNative &&
          ((activeCtx && activeCtx.provider && activeCtx.provider.open === true) ||
           (triggerEl && typeof triggerEl.getAttribute === 'function' && triggerEl.getAttribute('aria-expanded') === 'true'))) {
        try { dismissNative(false); } catch (_e) {}
      }

      // Truthful sync: if user externally downgraded effort via native menu while ∞ Persistent was ON, disarm cleanly
      var item = catalog.activeItem;
      var lvls = item ? item.levels : [];
      if (isPersistentArmed() && !committedOptimistic && item && item.isMultiEffort) {
        var hiIdx = highestEnabledIndexFor(lvls);
        if (hiIdx >= 0 && item.activeIndex !== hiIdx) {
          deactivatePersistentMode(false);
        }
      }

      buildPortal();
      if (!portalEl) return false;

      var initPct = isPersistentArmed()
        ? 1
        : (item && item.isMultiEffort ? pctFromIndex(item.activeIndex, lvls.length) : 0);
      motion.x = initPct;
      motion.target = initPct;
      motion.v = 0;
      previewIndex = null;
      previewPersistent = null;
      dragAnchor = null;
      resetBarrierVisuals();
      clearPersistentConfirm(false);
      wheelAccum = 0;
      wheelLastEventMs = 0;
      wheelLastStepMs = 0;
      modelsFilterQuery = '';
      if (modelsFilterInput) modelsFilterInput.value = '';
      typeAheadBuf = '';
      if (typeAheadTimer !== null) { clearTimeout(typeAheadTimer); typeAheadTimer = null; }
      cancelQuotaWarning();

      isOpen = true;
      portalEl.setAttribute('data-input-mod', inputMod);
      if (activeTrigger) {
        if (inputMod === 'pointer') activeTrigger.setAttribute('data-ptmod-ces-pointer', '1');
        else activeTrigger.removeAttribute('data-ptmod-ces-pointer');
      }
      portalEl.setAttribute('data-open', '1');
      portalEl.setAttribute('aria-hidden', 'false');

      var startPane = (settings.entryMode === 'model-first' || (!item || (!item.isMultiEffort && !settings.enablePersistentMode))) ? 'models' : 'effort';
      setPane(startPane, { focus: true });
      return true;
    }

    function closePopover(restoreFocus) {
      suppressedTriggerKeyUp = '';
      wheelAccum = 0;
      wheelLastEventMs = 0;
      wheelLastStepMs = 0;
      if (typeAheadTimer !== null) { clearTimeout(typeAheadTimer); typeAheadTimer = null; }
      typeAheadBuf = '';
      modelsFilterQuery = '';
      if (modelsFilterInput) modelsFilterInput.value = '';
      if (!isOpen) return;
      if (dragPointerId !== null && railEl && typeof railEl.releasePointerCapture === 'function') {
        try { railEl.releasePointerCapture(dragPointerId); } catch (_e) {}
      }
      isOpen = false;
      dragging = false;
      dragPointerId = null;
      dragStartedOnPersistentKnob = false;
      dragExitingPersistent = false;
      dragExitPivotX = 0;
      dragAnchor = null;
      detachWindowDragFallback();
      previewIndex = null;
      previewPersistent = null;
      resetBarrierVisuals();
      clearPersistentConfirm(false);
      hoveredDot = -1;
      burstStartMs = 0;
      cancelQuotaWarning();
      stopAnimationLoop();
      hideTooltip();

      if (portalEl) {
        portalEl.setAttribute('data-open', '0');
        portalEl.setAttribute('aria-hidden', 'true');
        portalEl.setAttribute('data-dragging', '0');
        portalEl.setAttribute('data-persistent-confirm', '0');
        portalEl.setAttribute('data-persistent-guide', '0');
        portalEl.setAttribute('data-barrier-state', 'normal');
      }
      if (railEl) railEl.setAttribute('data-dragging', '0');
      updateTriggerOpenAppearance();

      if (restoreFocus && activeTrigger && activeTrigger.isConnected && typeof activeTrigger.focus === 'function') {
        try {
          activeTrigger.removeAttribute('data-ptmod-ces-pointer');
          activeTrigger.focus({ preventScroll: true });
        } catch (_e) { /* ignore */ }
      }
    }

    /* ── Composer Trigger Enhancement & Global Listeners ── */
    var suppressedTriggerKeyUp = '';

    function shouldInterceptTrigger(trg, ev) {
      if (disposed || !settings.enabled || bypassNativeClick) return false;
      if (ev && ev.shiftKey) return false;
      if (ev && (ev.type === 'pointerdown' || ev.type === 'mousedown') && ev.button !== undefined && ev.button !== 0) return false;
      if (isOpen && activeTrigger === trg) return true;
      var trigInfo = readTriggerSelection(trg);
      if (trigInfo && (trigInfo.isOrchestrator || trigInfo.hasContextSuffix)) return false;
      var ctx = findModelSelectorContext(doc, trg);
      if (!ctx || ctx.bestOfNEnabled || ctx.isLoading || !ctx.provider) return false;
      var probeCat = buildCatalogFromFiber(ctx.provider, null, settings.rememberPerModelEffort ? settings.modelEfforts : null);
      return Boolean(probeCat);
    }

    function bindTrigger(trg) {
      if (boundTriggers.has(trg)) return;
      boundTriggers.add(trg);
      trg.addEventListener('pointerdown', handleTriggerPointerDown, true);
      trg.addEventListener('mousedown', handleTriggerMouseDown, true);
      trg.addEventListener('click', handleTriggerClick, true);
      trg.addEventListener('keydown', handleTriggerKeyDown, true);
      trg.addEventListener('keyup', handleTriggerKeyUp, true);
      trg.addEventListener('blur', handleTriggerBlur, true);
    }

    function unbindTrigger(trg) {
      try {
        trg.removeEventListener('pointerdown', handleTriggerPointerDown, true);
        trg.removeEventListener('mousedown', handleTriggerMouseDown, true);
        trg.removeEventListener('click', handleTriggerClick, true);
        trg.removeEventListener('keydown', handleTriggerKeyDown, true);
        trg.removeEventListener('keyup', handleTriggerKeyUp, true);
        trg.removeEventListener('blur', handleTriggerBlur, true);
      } catch (_e) {}
    }

    function handleTriggerBlur(ev) {
      suppressedTriggerKeyUp = '';
      if (ev && ev.currentTarget && typeof ev.currentTarget.removeAttribute === 'function') {
        ev.currentTarget.removeAttribute('data-ptmod-ces-pointer');
      }
    }

    function syncAllTriggers(opts) {
      if (disposed || inSyncTriggers || !doc || typeof doc.querySelectorAll !== 'function') return;
      var fromObserver = Boolean(opts && opts.fromObserver);
      var pendingDeactivate = false;
      inSyncTriggers = true;
      try {
        boundTriggers.forEach(function (t) {
          if (!t.isConnected) {
            unbindTrigger(t);
            boundTriggers.delete(t);
          }
        });

        var triggers = doc.querySelectorAll('[data-testid="model-selector-trigger"]');
        var liveSpans = new Set();
        var persistentArmed = isPersistentArmed();
        var persistentLbl = tr('persistentBadge');

        for (var i = 0; i < triggers.length; i += 1) {
          var trg = triggers[i];
          var wasBound = boundTriggers.has(trg);
          bindTrigger(trg);
          var info = readTriggerSelection(trg);
          var domText = info ? info.fullLabel : String(trg.textContent || '');
          var prevDomSnap = lastTriggerDomSnap ? lastTriggerDomSnap.get(trg) : null;

          // Skip expensive 85-hop React Fiber walk during streaming observer ticks when closed & text unchanged
          var shouldInspectFiber = !fromObserver || isOpen || persistentArmed || !wasBound || !prevDomSnap || prevDomSnap.text !== domText;
          if (lastTriggerDomSnap) lastTriggerDomSnap.set(trg, { text: domText });

          var downgradedExternally = false;
          if (shouldInspectFiber) {
            var trgCtx = (!info || (!info.isOrchestrator && !info.hasContextSuffix))
              ? findModelSelectorContext(doc, trg)
              : null;
            var trgCat = (trgCtx && trgCtx.provider)
              ? buildCatalogFromFiber(trgCtx.provider, null, settings.rememberPerModelEffort ? settings.modelEfforts : null, resolveLang())
              : null;
            var trgItem = trgCat && trgCat.activeItem ? trgCat.activeItem : null;
            if (trgItem && lastObservedByTrigger) {
              var prevObs = lastObservedByTrigger.get(trg);
              var curObs = { base: trgItem.base, effortId: trgItem.currentEffort || '' };
              if (persistentArmed && !committedOptimistic && trgItem.isMultiEffort) {
                var hi = highestEnabledIndexFor(trgItem.levels);
                if (hi >= 0 && trgItem.activeIndex !== hi) {
                  downgradedExternally = true;
                  lastObservedByTrigger.set(trg, curObs);
                  if (prevObs && (prevObs.base !== curObs.base || prevObs.effortId !== curObs.effortId)) {
                    pendingDeactivate = true;
                  }
                }
              }
              if (!downgradedExternally) lastObservedByTrigger.set(trg, curObs);
            }
          }

          if (info && info.effortSpan) {
            if (settings.enabled && !info.isOrchestrator && !info.hasContextSuffix && persistentArmed && !downgradedExternally && !pendingDeactivate) {
              info.effortSpan.setAttribute('data-ptmod-ces-effort-badge', 'persistent');
              info.effortSpan.setAttribute('data-ptmod-ces-persistent-label', persistentLbl);
              if (info.effortSpan.style && typeof info.effortSpan.style.setProperty === 'function' && win && typeof win.getComputedStyle === 'function') {
                try {
                  var trgFs = win.getComputedStyle(trg).fontSize;
                  if (trgFs && /^\d+(?:\.\d+)?px$/.test(trgFs)) {
                    info.effortSpan.style.setProperty('--ptmod-ces-trigger-fs', trgFs);
                  }
                } catch (_e) {}
              }
              triggerBadgeMarks.add(info.effortSpan);
              liveSpans.add(info.effortSpan);
            } else if (settings.enabled && !info.isOrchestrator && !info.hasContextSuffix && isExplicitTopEffortId(info.effortId)) {
              info.effortSpan.setAttribute('data-ptmod-ces-effort-badge', 'top');
              info.effortSpan.removeAttribute('data-ptmod-ces-persistent-label');
              if (info.effortSpan.style && typeof info.effortSpan.style.removeProperty === 'function') {
                info.effortSpan.style.removeProperty('--ptmod-ces-trigger-fs');
              }
              triggerBadgeMarks.add(info.effortSpan);
              liveSpans.add(info.effortSpan);
            } else {
              info.effortSpan.removeAttribute('data-ptmod-ces-effort-badge');
              info.effortSpan.removeAttribute('data-ptmod-ces-persistent-label');
              if (info.effortSpan.style && typeof info.effortSpan.style.removeProperty === 'function') {
                info.effortSpan.style.removeProperty('--ptmod-ces-trigger-fs');
              }
            }
          }
        }

        triggerBadgeMarks.forEach(function (span) {
          if (!liveSpans.has(span)) {
            try {
              span.removeAttribute('data-ptmod-ces-effort-badge');
              span.removeAttribute('data-ptmod-ces-persistent-label');
              if (span.style && typeof span.style.removeProperty === 'function') {
                span.style.removeProperty('--ptmod-ces-trigger-fs');
              }
            } catch (_e) {}
            triggerBadgeMarks.delete(span);
          }
        });
      } finally {
        inSyncTriggers = false;
      }
      if (pendingDeactivate && !disposed) {
        deactivatePersistentMode(isOpen);
      }
    }

    function handleTriggerPointerDown(ev) {
      if (disposed || !settings.enabled || bypassNativeClick) return;
      if (ev.shiftKey) {
        clearOptimistic();
        closePopover(false);
        return;
      }
      if (shouldInterceptTrigger(ev.currentTarget, ev)) {
        ev.stopPropagation();
        ev.stopImmediatePropagation();
      }
    }

    function handleTriggerMouseDown(ev) {
      if (disposed || !settings.enabled || bypassNativeClick) return;
      if (ev.shiftKey) {
        clearOptimistic();
        closePopover(false);
        return;
      }
      if (shouldInterceptTrigger(ev.currentTarget, ev)) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
      }
    }

    function handleTriggerKeyDown(ev) {
      if (ev && ev.currentTarget && typeof ev.currentTarget.removeAttribute === 'function') {
        ev.currentTarget.removeAttribute('data-ptmod-ces-pointer');
      }
      if (disposed || !settings.enabled || bypassNativeClick) return;
      if (ev.key !== 'Enter' && ev.key !== ' ' && ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
      if (ev.shiftKey) {
        suppressedTriggerKeyUp = '';
        clearOptimistic();
        closePopover(false);
        return;
      }
      var trg = ev.currentTarget;
      if (!shouldInterceptTrigger(trg, ev)) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      if (isOpen && activeTrigger === trg) {
        closePopover(true);
        suppressedTriggerKeyUp = ev.key;
        return;
      }
      openPopover(trg, { inputMod: 'keyboard' });
      suppressedTriggerKeyUp = (doc.activeElement === trg) ? ev.key : '';
    }

    function handleTriggerKeyUp(ev) {
      if (disposed || !settings.enabled || bypassNativeClick || ev.shiftKey) {
        suppressedTriggerKeyUp = '';
        return;
      }
      if (suppressedTriggerKeyUp && ev.key === suppressedTriggerKeyUp) {
        suppressedTriggerKeyUp = '';
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
      }
    }

    function handleTriggerClick(ev) {
      if (disposed || !settings.enabled || bypassNativeClick) return;
      if (ev.shiftKey) {
        clearOptimistic();
        closePopover(false);
        return;
      }
      var trg = ev.currentTarget;
      if (isOpen && activeTrigger === trg) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        closePopover(false);
        return;
      }
      var opened = openPopover(trg, { inputMod: 'pointer' });
      if (opened) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
      }
    }

    function handleDocumentPointerDown(ev) {
      if (!isOpen) return;
      if (portalEl) portalEl.setAttribute('data-input-mod', 'pointer');
      var target = ev.target;
      if (portalEl && portalEl.contains(target)) return;
      if (activeTrigger && activeTrigger.contains(target)) return;
      closePopover(false);
    }

    function handleDocumentKeyDown(ev) {
      if (ev && ev.key === 'Tab') {
        boundTriggers.forEach(function (t) {
          try { t.removeAttribute('data-ptmod-ces-pointer'); } catch (_e) {}
        });
      }
      if (!isOpen) return;
      if (portalEl && (ev.key === 'Tab' || ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown' || ev.key === 'Home' || ev.key === 'End')) {
        portalEl.setAttribute('data-input-mod', 'keyboard');
      }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        if (currentPane === 'effort' && persistentConfirmPending) {
          clearPersistentConfirm(true);
          return;
        }
        if (currentPane === 'models' && modelsFilterQuery) {
          modelsFilterQuery = '';
          if (modelsFilterInput) modelsFilterInput.value = '';
          renderModelsList();
          if (modelsFilterInput && typeof modelsFilterInput.focus === 'function') {
            try { modelsFilterInput.focus({ preventScroll: true }); } catch (_e) {}
          }
          return;
        }
        if (currentPane !== 'effort' && catalog && catalog.activeItem && (catalog.activeItem.isMultiEffort || settings.enablePersistentMode)) {
          setPane('effort', { focus: true });
        } else {
          closePopover(true);
        }
      }
    }

    function handleViewportChange() {
      if (isOpen) alignPopover();
    }

    function handleVisibilityChange() {
      if (doc.hidden) stopAnimationLoop();
      else if (isOpen) ensureAnimationLoop();
    }

    function handleSettingsEvent(ev) {
      if (ev && ev.detail) applyConfig(ev.detail, false);
    }

    function syncThemeImmediate() {
      if (!portalEl || disposed) return;
      var nextTheme = detectDarkTheme(doc, win) ? 'dark' : 'light';
      if (portalEl.getAttribute('data-theme') !== nextTheme) {
        portalEl.setAttribute('data-theme', nextTheme);
      }
    }

    function scheduleSync() {
      if (syncTimer !== null || disposed) return;
      syncTimer = setTimeout(function () {
        syncTimer = null;
        if (disposed) return;
        syncAllTriggers({ fromObserver: true });
        syncThemeImmediate();
      }, SYNC_THROTTLE_MS);
    }

    function installObservers() {
      if (typeof MutationObserver !== 'function') return;
      if (!bodyObserver && doc.body) {
        bodyObserver = new MutationObserver(function (mutations) {
          for (var i = 0; i < mutations.length; i += 1) {
            var target = mutations[i].target;
            if (portalEl && (target === portalEl || portalEl.contains(target))) continue;
            if (tooltipEl && (target === tooltipEl || tooltipEl.contains(target))) continue;
            scheduleSync();
            return;
          }
        });
        bodyObserver.observe(doc.body, { childList: true, subtree: true });
      }
      if (!htmlThemeObserver && doc.documentElement) {
        htmlThemeObserver = new MutationObserver(syncThemeImmediate);
        htmlThemeObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
      }
      if (!bodyThemeObserver && doc.body) {
        bodyThemeObserver = new MutationObserver(syncThemeImmediate);
        bodyThemeObserver.observe(doc.body, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-agy-theme'] });
      }
    }

    /* ── Public Lifecycle API ── */
    function applyConfig(patch, shouldNotifyBridge) {
      var prevEnabled = settings.enabled;
      var prevPersistent = isPersistentArmed();
      if (patch && patch.reset === true) {
        settings = normalizeSettings(DEFAULT_SETTINGS, DEFAULT_SETTINGS, { replaceModelEfforts: true });
      } else {
        var replaceEfforts = Boolean(patch && patch.modelEfforts !== undefined && !shouldNotifyBridge);
        settings = normalizeSettings(patch, settings, { replaceModelEfforts: replaceEfforts });
      }
      writeLocalStorage();
      if (shouldNotifyBridge) {
        sendBridgeMessage('saveSettings', patch && patch.reset === true ? { reset: true } : patch);
      }
      if (!settings.enabled && prevEnabled) {
        closePopover(false);
        boundTriggers.forEach(function (t) {
          try { t.removeAttribute('data-ptmod-ces-pointer'); } catch (_e) {}
        });
      }
      if ((patch && (patch.reset === true || patch.enablePersistentMode !== undefined || patch.persistentMode !== undefined)) || !settings.enabled || !settings.enablePersistentMode) {
        clearPersistentConfirm(false);
        resetBarrierVisuals();
      }

      // If Persistent Mode was toggled ON remotely (e.g. from Aux Pane), refresh catalog from active/connected trigger and elevate to highest native effort
      if (!prevPersistent && isPersistentArmed()) {
        var targetTrigger = (activeTrigger && activeTrigger.isConnected)
          ? activeTrigger
          : (doc && typeof doc.querySelector === 'function' ? doc.querySelector('[data-testid="model-selector-trigger"]') : null);
        if (targetTrigger) {
          var prevActiveTrigger = activeTrigger;
          activeTrigger = targetTrigger;
          var hostStatus = refreshCatalogFromHost();
          if (!hostStatus.deferNative && catalog && catalog.activeItem && catalog.activeItem.isMultiEffort) {
            var hi = highestEnabledIndexFor(catalog.activeItem.levels);
            if (hi >= 0) {
              motion.x = 1;
              motion.target = 1;
              motion.v = 0;
              commitEffortIndex(hi, { keepPersistent: true });
            }
          } else if (!isOpen) {
            activeTrigger = prevActiveTrigger;
          }
        }
      } else if (prevPersistent && !isPersistentArmed() && catalog && catalog.activeItem && catalog.activeItem.isMultiEffort) {
        var curI = committedIndex();
        motion.target = pctFromIndex(curI, catalog.activeItem.levels.length);
      }

      if (portalEl) {
        portalEl.setAttribute('data-ticks', settings.reachedTicks);
        portalEl.setAttribute('data-persistent-enabled', settings.enablePersistentMode ? '1' : '0');
        portalEl.setAttribute('data-persistent', isPersistentArmed() ? '1' : '0');
        syncThemeImmediate();
        if (isOpen) {
          if (currentPane === 'effort') {
            renderEffortState(isPersistentDisplayed() ? 1 : motion.x);
            scheduleRailResizeSync();
          } else if (currentPane === 'models') {
            renderModelsList();
          } else if (currentPane === 'prefs') {
            renderPrefsPane();
          }
          updateTriggerOpenAppearance();
          ensureAnimationLoop();
        }
      }
      syncAllTriggers();
      return Object.assign({}, settings);
    }

    function start() {
      if (disposed || started) return;
      started = true;
      installStyles();
      buildPortal();
      syncAllTriggers();

      doc.addEventListener('pointerdown', handleDocumentPointerDown, true);
      doc.addEventListener('keydown', handleDocumentKeyDown, true);
      doc.addEventListener('scroll', handleViewportChange, true);
      doc.addEventListener('visibilitychange', handleVisibilityChange);
      if (win && typeof win.addEventListener === 'function') {
        win.addEventListener('resize', handleViewportChange);
        win.addEventListener(SETTINGS_EVENT, handleSettingsEvent);
      }
      installObservers();
    }

    function ensureAlive() {
      if (disposed || !doc.body) return false;
      if (!doc.getElementById(STYLE_ID)) installStyles();
      if (!portalEl || !portalEl.parentNode) buildPortal();
      if (!bodyObserver) installObservers();
      syncAllTriggers();
      return true;
    }

    function dispose() {
      if (disposed) return;
      closePopover(false);
      disposed = true;
      started = false;
      suppressedTriggerKeyUp = '';
      wheelAccum = 0;
      wheelLastEventMs = 0;
      wheelLastStepMs = 0;
      clearOptimistic();
      clearPersistentConfirm(false);
      resetBarrierVisuals();
      dragAnchor = null;
      stopAnimationLoop();
      detachWindowDragFallback();
      pendingDomCommit = null;

      if (syncTimer !== null) { clearTimeout(syncTimer); syncTimer = null; }
      if (usagePollTimer !== null) { clearTimeout(usagePollTimer); usagePollTimer = null; }
      if (railResizeTimer !== null) { clearTimeout(railResizeTimer); railResizeTimer = null; }
      if (typeAheadTimer !== null) { clearTimeout(typeAheadTimer); typeAheadTimer = null; }
      typeAheadBuf = '';
      modelsFilterQuery = '';
      if (railResizeObserver) { try { railResizeObserver.disconnect(); } catch (_e) {} railResizeObserver = null; }
      if (bodyObserver) { try { bodyObserver.disconnect(); } catch (_e) {} bodyObserver = null; }
      if (htmlThemeObserver) { try { htmlThemeObserver.disconnect(); } catch (_e) {} htmlThemeObserver = null; }
      if (bodyThemeObserver) { try { bodyThemeObserver.disconnect(); } catch (_e) {} bodyThemeObserver = null; }

      doc.removeEventListener('pointerdown', handleDocumentPointerDown, true);
      doc.removeEventListener('keydown', handleDocumentKeyDown, true);
      doc.removeEventListener('scroll', handleViewportChange, true);
      doc.removeEventListener('visibilitychange', handleVisibilityChange);
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('resize', handleViewportChange);
        win.removeEventListener(SETTINGS_EVENT, handleSettingsEvent);
      }

      boundTriggers.forEach(function (t) {
        try {
          unbindTrigger(t);
          clearTriggerAttrs(t);
        } catch (_e) {}
      });
      boundTriggers.clear();
      if (activeTrigger) clearTriggerAttrs(activeTrigger);

      triggerBadgeMarks.forEach(function (span) {
        try {
          span.removeAttribute('data-ptmod-ces-effort-badge');
          span.removeAttribute('data-ptmod-ces-persistent-label');
          if (span.style && typeof span.style.removeProperty === 'function') {
            span.style.removeProperty('--ptmod-ces-trigger-fs');
          }
        } catch (_e) {}
      });
      triggerBadgeMarks.clear();

      if (portalEl && portalEl.parentNode) portalEl.parentNode.removeChild(portalEl);
      if (tooltipEl && tooltipEl.parentNode) tooltipEl.parentNode.removeChild(tooltipEl);
      if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      doc.documentElement.removeAttribute('data-ptmod-ces-cloaked');
      activeTrigger = null;
      activeCtx = null;
      catalog = null;
      tooltipAnchor = null;
      portalEl = null;
      cardEl = null;
      effortPaneEl = null;
      modelsPaneEl = null;
      prefsPaneEl = null;
      railEl = null;
      barrierSlotEl = null;
      infBtnEl = null;
      infRingEl = null;
      starCanvas = null;
      starCtx = null;
      burstCanvas = null;
      burstCtx = null;
      warningWrapEl = null;
      modelsFilterWrap = null;
      modelsFilterInput = null;
      prefsBackBtnEl = null;
      prefsVersionCap = null;
      prefsControls = null;
      tooltipEl = null;
      styleEl = null;
    }

    function getState() {
      return {
        disposed: disposed,
        isOpen: isOpen,
        pane: currentPane,
        dragging: dragging,
        showingWarning: showingWarning,
        showingPersistentWarning: showingPersistentWarning,
        persistentMode: isPersistentArmed(),
        persistentConfirmPending: persistentConfirmPending,
        barrierState: Object.assign({}, barrierState),
        settings: Object.assign({}, settings, { modelEfforts: Object.assign({}, settings.modelEfforts) }),
        activeModel: catalog && catalog.activeItem ? catalog.activeItem.base : null,
        activeModelLabel: catalog && catalog.activeItem ? catalog.activeItem.label : null,
        activeEffort: catalog && catalog.activeItem ? catalog.activeItem.currentEffort : null,
        bundleVersion: BUNDLE_VERSION,
      };
    }

    return {
      start: start,
      dispose: dispose,
      ensureAlive: ensureAlive,
      applyConfig: applyConfig,
      openPopover: openPopover,
      closePopover: closePopover,
      setPane: setPane,
      activatePersistentMode: activatePersistentMode,
      deactivatePersistentMode: deactivatePersistentMode,
      getState: getState,
      bundleVersion: BUNDLE_VERSION,
      internals: {
        clamp01: clamp01,
        pctFromIndex: pctFromIndex,
        indexFromPct: indexFromPct,
        detentTargetIndex: detentTargetIndex,
        motionStep: motionStep,
        motionSettled: motionSettled,
        evaluatePersistentBarrier: evaluatePersistentBarrier,
        auroraEnergyFor: auroraEnergyFor,
        isTopTierEffort: isTopTierEffort,
        highestEnabledIndexFor: highestEnabledIndexFor,
        defaultEffortIndexFor: defaultEffortIndexFor,
        parseModelLabel: parseModelLabel,
        readTriggerSelection: readTriggerSelection,
        buildCatalogFromFiber: buildCatalogFromFiber,
        STAR_SEEDS: STAR_SEEDS,
      },
    };
  }

  /* ── Idempotent Auto-Mount & Module Export ── */
  var exportedApi = {
    createController: createController,
    clamp01: clamp01,
    pctFromIndex: pctFromIndex,
    indexFromPct: indexFromPct,
    detentTargetIndex: detentTargetIndex,
    motionStep: motionStep,
    motionSettled: motionSettled,
    evaluatePersistentBarrier: evaluatePersistentBarrier,
    auroraEnergyFor: auroraEnergyFor,
    isTopTierEffort: isTopTierEffort,
    highestEnabledIndexFor: highestEnabledIndexFor,
    defaultEffortIndexFor: defaultEffortIndexFor,
    parseModelLabel: parseModelLabel,
    readTriggerSelection: readTriggerSelection,
    buildCatalogFromFiber: buildCatalogFromFiber,
    normalizeEffortId: normalizeEffortId,
    normalizeSettings: normalizeSettings,
    STAR_SEEDS: STAR_SEEDS,
  };

  if (typeof module === 'object' && module && typeof module.exports === 'object') {
    module.exports = exportedApi;
  }

  if (root && typeof root === 'object') {
    root.__ptmodCodexEffortSliderModule = exportedApi;
  }

  if (root && typeof root === 'object' && typeof document !== 'undefined') {
    try {
      if (root[INSTANCE_KEY] && typeof root[INSTANCE_KEY].dispose === 'function') {
        root[INSTANCE_KEY].dispose();
      }
    } catch (_e) { /* ignore cleanup errors */ }

    var bootCfg = (root[CONFIG_KEY] && root[CONFIG_KEY].initialConfig) || null;
    if (!(root[CONFIG_KEY] && root[CONFIG_KEY].skipAutoStart === true)) {
      var ctrl = createController({ doc: document, win: root, initialConfig: bootCfg });
      if (ctrl) {
        root[INSTANCE_KEY] = ctrl;
        ctrl.start();
      }
    } else {
      root[INSTANCE_KEY] = { createController: createController, bundleVersion: BUNDLE_VERSION };
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
