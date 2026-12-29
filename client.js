/**
 * DeepSeek Harness Client plugin for agy-infinity (v1.4.0).
 *
 * Brings 1:1 Codex-style (Dec 2026) reasoning-effort slider parity and Goal-Re-Auditing
 * Persistent Mode (∞) to DeepSeek Harness without touching app.asar or any external API:
 *  - `conversation.input.right`: frameless luminous violet ∞ toggle with 2-step confirm;
 *  - `conversation.input.model.options`: effort slider opener + ∞ Persistent switch;
 *  - `conversation.input.model.pane`: clean negative-space isolation gap, 34px symmetric ∞ orb,
 *    two-stage repulsion-then-snap drag physics, 6.5s confirmation, DPR-aware 5-cloud cosmic
 *    nebula & 34-star bokeh canvas, dual counter-flowing aurora silk waves, Light/Dark parity,
 *    keyboard-only focus rings, and strict `prefers-reduced-motion` support;
 *  - `settings.section`: crisp narrow-width-safe strategy selector (`Goal Audit` / `Strict Verify`
 *    / `UI Polish`), round cap, motion, language, per-session `initialGoal` anchor previews,
 *    pause/resume/reset/clear-inactive controls, and 2-step reset-all.
 *
 * Pure DOM / React API (zero innerHTML / outerHTML / eval / external URLs).
 */
window.__ModuleLoader__.load({
  id: 'agy-powertools-mods-codex-effort-slider',
  factory(require) {
    'use strict';

    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useMemo, useRef, useSyncExternalStore, useCallback } = React;

    const NS = 'agyInfinity';
    const SLIDER_KEY = 'agy-infinity-effort';
    const RPC_CHANNEL = '/agy-infinity';

    /* ── Exact v1.4.0 Codex Geometry & Repulsion-Barrier Physics Constants ── */
    const RAIL_HEIGHT = 26;
    const KNOB_SIZE = 30;
    const KNOB_RADIUS = KNOB_SIZE / 2;
    const INFINITY_BTN_SIZE = 34;
    const BARRIER_SLOT_WIDTH = 12;
    const BARRIER_DEADZONE_PX = 4;
    const BARRIER_SNAP_DEFAULT_PX = 38;
    const BARRIER_EXIT_HYSTERESIS_PX = 20;
    const CONFIRM_TIMEOUT_MS = 6500;
    const RING_CIRCUMFERENCE = 97.39;
    const DETENT_THIRD = 1 / 3;
    const BURST_DURATION_MS = 520;
    const QUOTA_WARNING_MS = 1800;
    const WHEEL_THRESHOLD = 36;
    const WHEEL_IDLE_RESET_MS = 180;
    const WHEEL_STEP_COOLDOWN_MS = 140;

    /* Mathematically symmetric, C1-smooth lemniscate ribbon (viewBox 0 0 28 16) */
    const INFINITY_SVG_VIEWBOX = '0 0 28 16';
    const INFINITY_SVG_PATH = 'M14 8C11.4 4.1 8.8 2.4 6.2 2.4 3.3 2.4 1.6 4.7 1.6 8c0 3.3 1.7 5.6 4.6 5.6 2.6 0 5.2-1.7 7.8-5.6 2.6-3.9 5.2-5.6 7.8-5.6 2.9 0 4.6 2.3 4.6 5.6 0 3.3-1.7 5.6-4.6 5.6-2.6 0-5.2-1.7-7.8-5.6Z';

    const MOTION_PRESETS = {
      full: { K: 22, A: 145, k: 42, amax: 260, vmax: 6.5, epsX: 0.0014, epsV: 0.018 },
      fast: { K: 52, A: 420, k: 56, amax: 320, vmax: 11.0, epsX: 0.0018, epsV: 0.03 },
      quick: { K: 1e5, A: 1e7, k: 1e5, amax: 1e7, vmax: 1e5, epsX: 0.001, epsV: 1e4 },
    };

    const EFFORT_RANK = {
      off: 0, none: 0, minimal: 1, low: 2, medium: 3, high: 4, xhigh: 5, extra: 6, max: 7, ultra: 8,
    };

    const en = {
      'name': 'Codex Effort Slider ∞',
      'persistent.label': 'Persistent',
      'persistent.short': '∞',
      'persistent.on': 'On',
      'persistent.off': 'Off',
      'persistent.confirmShort': 'Confirm?',
      'persistent.toggle': 'Toggle ∞ Persistent Mode',
      'persistent.activeTitle': '∞ Persistent Mode active — click to exit',
      'persistent.idleTitle': 'Persistent Mode — click twice to confirm entry',
      'persistent.confirmTitle': 'Click again to enter ∞ Persistent Mode',
      'menu.effort': 'Reasoning effort',
      'menu.effortHint': 'Slider',
      'menu.persistent': '∞ Persistent',
      'menu.persistentConfirm': 'Click again to confirm',
      'pane.title': 'Reasoning effort',
      'pane.empty': 'Fixed reasoning effort',
      'pane.auto': 'Provider default',
      'pane.persistent': 'Persistent',
      'pane.confirmTitle': 'Enter Persistent?',
      'pane.confirmClickSub': 'Click ∞ again to confirm',
      'pane.confirmKeySub': 'Press → or Enter to confirm',
      'pane.repelSub': 'Pull further past barrier',
      'pane.releaseSub': 'Release to confirm Persistent',
      'pane.exitTooltip': 'Click or drag left to exit',
      'pane.quotaWarning': 'Consumes usage limits faster',
      'pane.fixedToggle': 'Persistent',
      'pane.fixedConfirm': 'Confirm ∞',
      'pane.saving': 'Saving…',
      'pane.failed': 'Could not change reasoning effort: {message}',
      'pane.noModel': 'Select a model first.',
      'pane.persistentAria': 'Persistent mode (isolated barrier; confirm to lock highest effort and re-audit goal)',
      'pane.persistentConfirmAria': 'Click again to confirm Persistent mode',
      'pane.persistentValueText': 'Persistent mode (locked to highest native effort with goal re-audit)',
      'pane.persistentValueTextWithEffort': 'Persistent mode (locked to {effort} with goal re-audit)',
      'settings.title': 'Codex Slider ∞',
      'settings.nav': 'Codex Slider ∞',
      'settings.intro': 'Codex-style reasoning slider with repulsion-barrier entry and goal-re-auditing ∞ Persistent Mode for DeepSeek Harness.',
      'settings.enabled': 'Enable plugin',
      'settings.enabledHint': 'Master switch for slider controls and the persistent loop.',
      'settings.persistentEnabled': 'Allow ∞ Persistent Mode',
      'settings.persistentEnabledHint': 'When off, ∞ controls are hidden and any running loop is ignored.',
      'settings.persistentMode': '∞ Persistent Mode',
      'settings.persistentModeHint': 'After each completed turn, re-audit the initial goal and latent needs with harsh self-critique instead of blind continuation.',
      'settings.strategy': 'Audit strategy',
      'settings.strategy.recursive': 'Goal Audit',
      'settings.strategy.strictVerify': 'Strict Verify',
      'settings.strategy.uiPolish': 'UI Polish',
      'settings.strategyHint.recursive': 'Zoom back out to initial & latent intent, critique completed work, and set the next finish line.',
      'settings.strategyHint.strictVerify': 'Falsify current work aggressively with tests, edge cases, and failure paths until clean.',
      'settings.strategyHint.uiPolish': 'Critique layout, interaction feel, contrast, and keyboard accessibility like a demanding user.',
      'settings.maxRounds': 'Round cap',
      'settings.rounds.unlimited': 'Unlimited',
      'settings.motion': 'Slider motion',
      'settings.motion.full': 'Smooth',
      'settings.motion.fast': 'Fast',
      'settings.motion.quick': 'Instant',
      'settings.language': 'Language',
      'settings.language.auto': 'Auto',
      'settings.language.zh': '中文',
      'settings.language.en': 'EN',
      'settings.sessions': 'Persistent sessions',
      'settings.sessionsEmpty': 'No persistent sessions tracked yet.',
      'settings.active': 'active',
      'settings.paused': 'paused',
      'settings.halted': 'halted',
      'settings.cancelled': 'cancelled',
      'settings.idle': 'idle',
      'settings.previous': 'previous',
      'settings.goalPrefix': 'Goal: ',
      'settings.rounds': '{rounds} rounds',
      'settings.pause': 'Pause',
      'settings.resume': 'Resume',
      'settings.reset': 'Reset',
      'settings.clearInactive': 'Clear inactive',
      'settings.saved': 'Saved',
      'settings.failed': 'Save failed: {message}',
      'settings.resetAll': 'Reset defaults',
      'settings.resetConfirm': 'Click again to reset',
      'settings.security': 'Privacy & boundaries',
      'settings.securityText': 'State is stored locally under $DSH_HOME/agy-infinity/data (goal previews are secret-redacted and truncated). No Antigravity or DSH app.asar files are modified, no network requests are made, and no credentials are accessed.',
    };

    const zh = {
      'name': 'Codex 档位滑条 ∞',
      'persistent.label': '持续',
      'persistent.short': '∞',
      'persistent.on': '已开启',
      'persistent.off': '未开启',
      'persistent.confirmShort': '再点确认',
      'persistent.toggle': '切换 ∞ 持续模式',
      'persistent.activeTitle': '∞ 持续模式已开启 — 点击退出',
      'persistent.idleTitle': '持续模式（点击两次确认进入）',
      'persistent.confirmTitle': '再次点击确认进入 ∞ 持续模式',
      'menu.effort': '思考强度',
      'menu.effortHint': '滑条',
      'menu.persistent': '∞ 持续',
      'menu.persistentConfirm': '再点确认开启',
      'pane.title': '思考强度',
      'pane.empty': '此模型为固定思考强度',
      'pane.auto': '提供方默认',
      'pane.persistent': '持续',
      'pane.confirmTitle': '进入持续模式？',
      'pane.confirmClickSub': '再点 ∞ 或拉过屏障确认',
      'pane.confirmKeySub': '再按 → 或 Enter 确认进入',
      'pane.repelSub': '继续右拉以突破隔离屏障',
      'pane.releaseSub': '松手确认进入持续模式',
      'pane.exitTooltip': '点击或向左拖回以退出',
      'pane.quotaWarning': '更快消耗使用额度',
      'pane.fixedToggle': '持续模式',
      'pane.fixedConfirm': '确认开启 ∞',
      'pane.saving': '保存中…',
      'pane.failed': '无法切换思考强度：{message}',
      'pane.noModel': '请先选择一个模型。',
      'pane.persistentAria': '持续模式（隔离屏障保护，确认后锁定最高档位并持续重审目标）',
      'pane.persistentConfirmAria': '再次点击确认进入持续模式',
      'pane.persistentValueText': '持续模式（锁定最高原生档位并持续重审目标）',
      'pane.persistentValueTextWithEffort': '持续模式（已锁定 {effort} 并持续重审目标）',
      'settings.title': 'Codex 滑条 ∞',
      'settings.nav': 'Codex 滑条 ∞',
      'settings.intro': '为 DeepSeek Harness 提供 Codex 风格的思考强度滑条、先斥力再吸附的隔离屏障与目标重审 ∞ 持续模式。',
      'settings.enabled': '启用插件',
      'settings.enabledHint': '滑条控件与持续模式的总开关。',
      'settings.persistentEnabled': '允许 ∞ 持续模式',
      'settings.persistentEnabledHint': '关闭后隐藏 ∞ 控件，正在运行的持续循环也会停止。',
      'settings.persistentMode': '∞ 持续模式',
      'settings.persistentModeHint': '每轮完成后不再盲目延续上下文，而是重审初始目标与潜在需求、严厉批评已完成部分并推进下一终点。',
      'settings.strategy': '审查策略',
      'settings.strategy.recursive': '目标重审',
      'settings.strategy.strictVerify': '严格证伪',
      'settings.strategy.uiPolish': '体验打磨',
      'settings.strategyHint.recursive': '拉远视角重审最初与潜在需求，严厉审视已有产物并锁定下一个核心终点。',
      'settings.strategyHint.strictVerify': '用测试、边界与失败路径苛刻证伪当前结果，直到问题清零。',
      'settings.strategyHint.uiPolish': '以挑剔用户视角审视排版质感、交互手感、对比度与键盘无障碍。',
      'settings.maxRounds': '轮次上限',
      'settings.rounds.unlimited': '不限制',
      'settings.motion': '滑条手感',
      'settings.motion.full': '平滑阻尼',
      'settings.motion.fast': '快速吸附',
      'settings.motion.quick': '极简直跳',
      'settings.language': '界面语言',
      'settings.language.auto': '自动',
      'settings.language.zh': '中文',
      'settings.language.en': 'EN',
      'settings.sessions': '持续模式会话',
      'settings.sessionsEmpty': '尚未记录持续模式会话。',
      'settings.active': '进行中',
      'settings.paused': '已暂停',
      'settings.halted': '已停止',
      'settings.cancelled': '已取消',
      'settings.idle': '空闲',
      'settings.previous': '上一轮激活',
      'settings.goalPrefix': '锚定目标：',
      'settings.rounds': '{rounds} 轮',
      'settings.pause': '暂停',
      'settings.resume': '恢复',
      'settings.reset': '重置',
      'settings.clearInactive': '清除非活跃',
      'settings.saved': '已保存',
      'settings.failed': '保存失败：{message}',
      'settings.resetAll': '恢复默认',
      'settings.resetConfirm': '再点确认重置',
      'settings.security': '隐私与边界',
      'settings.securityText': '状态仅保存在本机 $DSH_HOME/agy-infinity/data（目标摘要会先脱敏并截断）。不读取或修改 Antigravity 或 DSH 的 app.asar，不发起网络请求，不访问任何凭据。',
    };

    function makeDict(lang) { return lang === 'zh' ? zh : en; }
    function translate(dict, key, vars) {
      let s = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : key;
      if (vars) {
        for (const k of Object.keys(vars)) s = s.split('{' + k + '}').join(String(vars[k]));
      }
      return s;
    }

    function useResolvedLang(store) {
      const snap = useStoreSnapshot(store);
      const [docLang, setDocLang] = useState(() => (typeof document !== 'undefined' && (document.documentElement.lang || '').toLowerCase().startsWith('zh')) ? 'zh' : 'en');
      useEffect(() => {
        if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {};
        const observer = new MutationObserver(() => {
          const next = (document.documentElement.lang || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
          setDocLang(prev => (prev === next ? prev : next));
        });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
        return () => observer.disconnect();
      }, []);
      const cfgLang = snap.config && snap.config.language;
      if (cfgLang === 'zh-CN') return 'zh';
      if (cfgLang === 'en') return 'en';
      if (snap.effectiveLanguage) return String(snap.effectiveLanguage).toLowerCase().startsWith('zh') ? 'zh' : 'en';
      return docLang;
    }

    function useThemeDark() {
      const readDark = () => {
        if (typeof document === 'undefined') return false;
        const html = document.documentElement;
        const body = document.body;
        if (html && html.classList && (html.classList.contains('dark') || html.classList.contains('theme-dark'))) return true;
        if (html && html.getAttribute && (html.getAttribute('data-theme') === 'dark' || html.getAttribute('data-dsh-theme') === 'dark')) return true;
        if (body && body.classList && (body.classList.contains('dark') || body.classList.contains('theme-dark'))) return true;
        if (body && body.getAttribute && (body.getAttribute('data-theme') === 'dark' || body.getAttribute('data-dsh-theme') === 'dark')) return true;
        if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && body) {
          const bg = window.getComputedStyle(body).backgroundColor || '';
          const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/.exec(bg);
          if (m && (m[4] === undefined || Number(m[4]) > 0.1)) {
            const lum = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
            if (lum < 0.45) return true;
            if (lum > 0.55) return false;
          }
        }
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
          try { return Boolean(window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (_e) {}
        }
        return false;
      };
      const [dark, setDark] = useState(readDark);
      useEffect(() => {
        if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {};
        const update = () => setDark(readDark());
        const obs = new MutationObserver(update);
        obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-dsh-theme', 'style'] });
        if (document.body) obs.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-dsh-theme', 'style'] });
        let mq = null;
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
          try {
            mq = window.matchMedia('(prefers-color-scheme: dark)');
            if (mq.addEventListener) mq.addEventListener('change', update);
          } catch (_e) { mq = null; }
        }
        return () => {
          obs.disconnect();
          if (mq && mq.removeEventListener) mq.removeEventListener('change', update);
        };
      }, []);
      return dark;
    }

    function useReducedMotion() {
      const read = () => {
        try { return Boolean(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
        catch (_e) { return false; }
      };
      const [reduced, setReduced] = useState(read);
      useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return () => {};
        let mq = null;
        try { mq = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (_e) { return () => {}; }
        const onChange = () => setReduced(Boolean(mq.matches));
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        return () => { if (mq.removeEventListener) mq.removeEventListener('change', onChange); };
      }, []);
      return reduced;
    }

    /* ── Pure Math, Detents, Repulsion Barrier & 34-Star Bokeh Nebula Field ── */
    function clamp01(v) {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0) return 0;
      return n >= 1 ? 1 : n;
    }

    function clampAbs(v, limit) {
      if (v > limit) return limit;
      return v < -limit ? -limit : v;
    }

    function pctFromIndex(index, count) {
      const n = Number(count) || 0;
      if (n <= 1) return 0;
      const i = Math.max(0, Math.min(n - 1, Math.round(Number(index) || 0)));
      return i / (n - 1);
    }

    function indexFromPct(pct, count) {
      const n = Number(count) || 0;
      if (n <= 1) return 0;
      return Math.max(0, Math.min(n - 1, Math.round(clamp01(pct) * (n - 1))));
    }

    function detentTargetIndex(posFloat, currentIndex, count, third) {
      const n = Number(count) || 0;
      if (n <= 1) return 0;
      const th = typeof third === 'number' && third > 0 && third < 0.5 ? third : DETENT_THIRD;
      const cur = Math.max(0, Math.min(n - 1, typeof currentIndex === 'number' ? currentIndex : 0));
      const p = Math.max(0, Math.min(n - 1, Number(posFloat) || 0));
      if (p >= cur + th) return Math.min(n - 1, Math.max(cur + 1, Math.round(p)));
      if (p <= cur - (1 - th)) return Math.max(0, Math.min(cur - 1, Math.round(p)));
      return cur;
    }

    function motionStep(m, dt, p) {
      const e = m.target - m.x;
      let vAbs = p.K * Math.abs(e);
      const brake = Math.sqrt(2 * p.A * Math.abs(e));
      if (brake < vAbs) vAbs = brake;
      if (vAbs > p.vmax) vAbs = p.vmax;
      const vDesired = e > 0 ? vAbs : (e < 0 ? -vAbs : 0);
      m.a = clampAbs(p.k * (vDesired - m.v), p.amax);
      m.v = clampAbs(m.v + m.a * dt, p.vmax);
      if (e !== 0 && Math.abs(m.v * dt) >= Math.abs(e)) {
        m.x = m.target; m.v = 0; m.a = 0; return m;
      }
      const raw = m.x + m.v * dt;
      const clamped = raw < 0 ? 0 : (raw > 1 ? 1 : raw);
      if (clamped !== raw && ((clamped === 0 && m.v < 0) || (clamped === 1 && m.v > 0))) {
        m.v = 0; m.a = 0;
      }
      m.x = clamped;
      if (Math.abs(m.target - m.x) < p.epsX && Math.abs(m.v) < p.epsV) {
        m.x = m.target; m.v = 0; m.a = 0;
      }
      return m;
    }

    function motionSettled(m, p) {
      return Math.abs(m.target - m.x) < p.epsX && Math.abs(m.v) < p.epsV;
    }

    /** Two-stage Codex Persistent Mode isolation barrier physics ("先斥力、再吸附"). */
    function evaluatePersistentBarrier(overshootPx, wasSnapped, opts) {
      const snapThreshold = (opts && typeof opts.snapThresholdPx === 'number' && opts.snapThresholdPx > 12)
        ? opts.snapThresholdPx
        : BARRIER_SNAP_DEFAULT_PX;
      const exitOvershoot = (opts && typeof opts.exitOvershootPx === 'number')
        ? opts.exitOvershootPx
        : Math.max(8, snapThreshold * 0.42);
      const ov = Number(overshootPx) || 0;

      if (wasSnapped) {
        if (ov >= exitOvershoot) {
          return { state: 'snapped', tension: 1, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: true };
        }
        return { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
      }

      if (ov <= BARRIER_DEADZONE_PX) {
        return { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
      }
      if (ov >= snapThreshold) {
        return { state: 'snapped', tension: 1, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: true };
      }

      const u = clamp01((ov - BARRIER_DEADZONE_PX) / Math.max(8, snapThreshold - BARRIER_DEADZONE_PX));
      let knobOffsetPx;
      if (u <= 0.55) {
        knobOffsetPx = -2.8 * Math.sin((u / 0.55) * Math.PI);
      } else {
        const w = (u - 0.55) / 0.45;
        knobOffsetPx = Math.pow(w, 1.7) * 7.5;
      }
      const infShiftPx = 3.2 * Math.sin(u * Math.PI);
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
      const v = ((index + 1) * salt * 2654435761) % 4294967296;
      return ((v >>> 8) % 1000) / 1000;
    }

    const STAR_SEEDS = (function buildStars() {
      const count = 34;
      const out = [];
      for (let i = 0; i < count; i += 1) {
        const isDust = i >= 18;
        const groupIdx = isDust ? (i - 18) : i;
        const groupLen = isDust ? 16 : 18;
        const xFrac = ((groupIdx + 0.18 + starHash01(i, 17) * 0.64) / groupLen + (isDust ? 0.03 : 0)) % 1;
        const yBand = (groupIdx % 3) / 3;
        const yFrac = 0.16 + (yBand + starHash01(i, 29) * 0.30) * 0.66;
        const isHero = !isDust && (i % 6 === 1);
        const baseR = isDust
          ? (0.45 + starHash01(i, 37) * 0.36)
          : (isHero ? (1.20 + starHash01(i, 19) * 0.25) : (0.70 + starHash01(i, 37) * 0.44));
        out.push({
          xFrac,
          yFrac: Math.min(0.86, Math.max(0.14, yFrac)),
          phase: starHash01(i, 53) * Math.PI * 2,
          twinkleFreq: 0.95 + starHash01(i, 71) * 1.25,
          driftSpeed: isDust ? (4.5 + starHash01(i, 97) * 5.5) : (6.5 + starHash01(i, 97) * 7.5),
          baseR,
          isHero,
          isDust,
        });
      }
      return out;
    })();

    const NEBULA_CLOUDS = [
      { x0: 0.14, y0: 0.44, rx: 0.28, ry: 1.15, speed: 0.044, sway: 0.36, phase: 0.4, color: [152, 88, 255], alpha: 0.42 },
      { x0: 0.48, y0: 0.62, rx: 0.32, ry: 1.20, speed: -0.036, sway: 0.44, phase: 2.1, color: [212, 132, 255], alpha: 0.36 },
      { x0: 0.78, y0: 0.34, rx: 0.26, ry: 1.08, speed: 0.030, sway: 0.50, phase: 4.0, color: [120, 152, 255], alpha: 0.34 },
      { x0: 0.32, y0: 0.26, rx: 0.24, ry: 1.00, speed: -0.024, sway: 0.32, phase: 5.3, color: [236, 178, 255], alpha: 0.28 },
      { x0: 0.64, y0: 0.50, rx: 0.22, ry: 0.96, speed: 0.052, sway: 0.42, phase: 1.3, color: [176, 108, 255], alpha: 0.34 },
    ];

    function effortRank(id) {
      const k = String(id || '').trim().toLowerCase();
      return Object.prototype.hasOwnProperty.call(EFFORT_RANK, k) ? EFFORT_RANK[k] : -1;
    }

    function normalizeEffort(id) {
      const s = String(id || '').trim().toLowerCase().replace(/\s+/g, '');
      if (s === 'extra' || s === 'extra-high' || s === 'extrahigh') return 'xhigh';
      return s;
    }

    function isTopTierEffort(effort, index, totalCount) {
      if (!effort) return false;
      const id = normalizeEffort(effort.id || effort.name || '');
      if (id === 'xhigh' || id === 'max' || id === 'ultra') return true;
      if (totalCount >= 3 && index === totalCount - 1 && id === 'high') return true;
      return false;
    }

    function auroraEnergyFor(pct, efforts) {
      if (!Array.isArray(efforts) || efforts.length < 2) return 0;
      const lastIdx = efforts.length - 1;
      if (!isTopTierEffort(efforts[lastIdx], lastIdx, efforts.length)) return 0;
      const prevStopPct = (lastIdx - 1) / lastIdx;
      const p = clamp01(pct);
      const start = prevStopPct + (1 - prevStopPct) * 0.25;
      if (p <= start) return 0;
      return clamp01((p - start) / Math.max(0.05, 1 - start));
    }

    function highestEffort(model) {
      const efforts = (model && model.reasoning && Array.isArray(model.reasoning.efforts)) ? model.reasoning.efforts : [];
      const usable = efforts.filter(e => e && typeof e.id === 'string' && !e.disabled && effortRank(e.id) > 0);
      if (!usable.length) return undefined;
      let best = usable[0];
      for (const e of usable) if (effortRank(e.id) >= effortRank(best.id)) best = e;
      return best.id;
    }

    function InfinityGlyph({ className }) {
      return h('svg', {
        className,
        viewBox: INFINITY_SVG_VIEWBOX,
        'aria-hidden': 'true',
      }, h('path', { d: INFINITY_SVG_PATH }));
    }

    function createStore(ctx) {
      let state = { status: 'idle', config: null, effectiveLanguage: 'en', persistentStats: null, error: null };
      const listeners = new Set();
      let inflight = null;
      const emit = () => { for (const l of [...listeners]) { try { l(); } catch (_e) {} } };
      const rpc = async (endpoint, payload, signal) => {
        const res = await ctx.connection.rpc.call(RPC_CHANNEL, endpoint, payload, signal);
        if (!res || res.ok !== true) {
          const err = new Error(res && res.error ? res.error.message : 'RPC failed');
          err.code = res && res.error ? res.error.code : 'rpc-failed';
          throw err;
        }
        return res.value;
      };
      const applyState = (value) => {
        if (!value || typeof value !== 'object') return;
        state = {
          status: 'ready',
          config: value.config || null,
          effectiveLanguage: value.effectiveLanguage || 'en',
          persistentStats: value.persistentStats || null,
          error: null,
        };
        emit();
      };
      const refresh = async () => {
        if (inflight) return inflight;
        state = { ...state, status: state.status === 'ready' ? 'ready' : 'loading' };
        emit();
        inflight = (async () => {
          try {
            applyState(await rpc('state', {}));
          } catch (err) {
            state = { ...state, status: 'error', error: err && err.message ? err.message : String(err) };
            emit();
          } finally {
            inflight = null;
          }
        })();
        return inflight;
      };
      const update = async (patch) => {
        try {
          applyState(await rpc('config.update', { patch }));
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err && err.message ? err.message : String(err) };
        }
      };
      const setModelEffort = async (model, effort) => {
        try {
          applyState(await rpc('model.effort.set', { model, effort }));
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err && err.message ? err.message : String(err) };
        }
      };
      const sessionAction = async (action, sessionId) => {
        try {
          const value = await rpc('persistent.session', { action, sessionId });
          if (value && value.state) applyState(value.state);
          return { ok: true, value };
        } catch (err) {
          return { ok: false, error: err && err.message ? err.message : String(err) };
        }
      };
      return {
        getSnapshot: () => state,
        subscribe: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
        refresh,
        update,
        setModelEffort,
        sessionAction,
      };
    }

    function useStoreSnapshot(store) {
      return useSyncExternalStore(store.subscribe, store.getSnapshot);
    }

    /* ── Frameless v1.4.0 Codex Styles (prefixed .agyinf-*, zero boxy borders) ── */
    const STYLES = [
      /* Composer toggle: pure frameless luminous Codex violet typography & ∞ glyph */
      '.agyinf-bar{display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 8px;border:0;border-radius:9999px;background:transparent;color:var(--dsw-alias-label-secondary,#5b6270);font:inherit;font-size:12.5px;font-weight:500;line-height:1;cursor:pointer;user-select:none;white-space:nowrap;transition:color .16s ease,background-color .16s ease,text-shadow .18s ease}',
      '.agyinf-bar:hover:not(:disabled){color:#6735d8;background:rgba(124,77,255,.07)}',
      '.agyinf-bar:focus,.agyinf-bar:focus-visible{outline:none}',
      '.agyinf-bar[data-input-mod="keyboard"]:focus-visible{box-shadow:0 0 0 2px rgba(124,77,255,.34)}',
      '.agyinf-bar[data-confirm="true"]{color:#6d3fd8;background:rgba(124,77,255,.11);text-shadow:0 0 12px rgba(124,77,255,.22)}',
      '.agyinf-bar[data-on="true"]{color:#7240e4;background:rgba(124,77,255,.09);text-shadow:0 0 12px rgba(124,77,255,.28)}',
      '.agyinf-bar[data-theme="dark"]{color:var(--dsw-alias-label-secondary,#a1a1aa)}',
      '.agyinf-bar[data-theme="dark"]:hover:not(:disabled){color:#d2b6ff;background:rgba(168,120,255,.11)}',
      '.agyinf-bar[data-theme="dark"][data-confirm="true"]{color:#dfd0ff;background:rgba(168,120,255,.18)}',
      '.agyinf-bar[data-theme="dark"][data-on="true"]{color:#c6a2ff;background:rgba(168,120,255,.14);text-shadow:0 0 14px rgba(176,130,255,.42)}',
      '.agyinf-bar:disabled{opacity:.42;cursor:default}',
      '.agyinf-bar-glyph{width:17px;height:9.7px;fill:none;stroke:currentColor;stroke-width:2.05;stroke-linecap:round;stroke-linejoin:round;display:block;flex:none}',
      '.agyinf-bar-count{font-size:11px;opacity:.82}',

      /* Model menu rows (frameless hover highlight) */
      '.agyinf-menu-row{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;box-sizing:border-box;height:34px;padding:0 10px;border:0;border-radius:10px;background:transparent;color:var(--dsw-alias-label-primary,#111827);font:inherit;font-size:13px;cursor:pointer;text-align:left;transition:background-color .12s ease,color .12s ease}',
      '.agyinf-menu-row[data-theme="dark"]{color:var(--dsw-alias-label-primary,#f4f4f5)}',
      '.agyinf-menu-row:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(15,23,42,.05))}',
      '.agyinf-menu-row[data-theme="dark"]:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.08))}',
      '.agyinf-menu-row:focus,.agyinf-menu-row:focus-visible{outline:none}',
      '.agyinf-menu-row[data-input-mod="keyboard"]:focus-visible{box-shadow:inset 0 0 0 2px rgba(124,77,255,.32)}',
      '.agyinf-menu-row:disabled{opacity:.45;cursor:default}',
      '.agyinf-menu-row-value{color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12px;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}',
      '.agyinf-menu-row[data-theme="dark"] .agyinf-menu-row-value{color:var(--dsw-alias-label-tertiary,#a1a1aa)}',
      '.agyinf-menu-row[data-on="true"] .agyinf-menu-row-value{color:#7240e4;font-weight:500}',
      '.agyinf-menu-row[data-theme="dark"][data-on="true"] .agyinf-menu-row-value{color:#c6a2ff}',
      '.agyinf-menu-row[data-confirm="true"] .agyinf-menu-row-value{color:#6d3fd8;font-weight:500}',
      '.agyinf-menu-row[data-theme="dark"][data-confirm="true"] .agyinf-menu-row-value{color:#e0d0ff}',
      '.agyinf-menu-inf{width:16px;height:9.2px;fill:none;stroke:currentColor;stroke-width:2.05;stroke-linecap:round;stroke-linejoin:round;display:block}',

      /* Switches (clean Codex pill switch) */
      '.agyinf-switch{position:relative;width:30px;height:17px;border:0;border-radius:9999px;background:rgba(15,23,42,.18);padding:0;cursor:pointer;flex:none;transition:background-color .15s ease}',
      '.agyinf-settings[data-theme="dark"] .agyinf-switch{background:rgba(255,255,255,.20)}',
      '.agyinf-switch::after{content:"";position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;background:#ffffff;box-shadow:0 1px 2px rgba(0,0,0,.22);transition:transform .15s ease}',
      '.agyinf-switch[aria-checked="true"]{background:#6d3fd8}',
      '.agyinf-settings[data-theme="dark"] .agyinf-switch[aria-checked="true"]{background:#8b5cf6}',
      '.agyinf-switch[aria-checked="true"]::after{transform:translateX(13px)}',
      '.agyinf-switch:focus,.agyinf-switch:focus-visible{outline:none}',
      '.agyinf-switch:focus-visible{box-shadow:0 0 0 2px rgba(124,77,255,.36)}',
      '.agyinf-switch:disabled{opacity:.45;cursor:default}',

      /* Effort Slider Pane — exact v1.4.0 Codex geometry, zero borders, pure negative-space isolation */
      '.agyinf-pane,.agyinf-pane *,.agyinf-pane *::before,.agyinf-pane *::after{box-sizing:border-box}',
      '.agyinf-pane{position:relative;width:100%;min-width:248px;max-width:312px;min-height:112px;padding:10px 14px 14px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;color:#111827;font-family:var(--font-sans,system-ui,-apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif);-webkit-font-smoothing:antialiased;overflow:visible}',
      '.agyinf-pane[data-theme="dark"]{color:#f4f4f5}',
      '.agyinf-pane-head{position:relative;min-height:42px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;text-align:center}',
      '.agyinf-effort-title{font-size:16px;font-weight:500;line-height:21px;letter-spacing:-0.01em;color:#1d69dd;transition:color .16s ease;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
      '.agyinf-pane[data-theme="dark"] .agyinf-effort-title{color:#3b95ff}',
      '.agyinf-pane[data-top-tier="1"] .agyinf-effort-title{color:#6f4ce6}',
      '.agyinf-pane[data-theme="dark"][data-top-tier="1"] .agyinf-effort-title{color:#a37dff}',
      '.agyinf-pane[data-persistent="1"] .agyinf-effort-title,.agyinf-pane[data-persistent-confirm="1"] .agyinf-effort-title{color:#6d3fd8}',
      '.agyinf-pane[data-theme="dark"][data-persistent="1"] .agyinf-effort-title,.agyinf-pane[data-theme="dark"][data-persistent-confirm="1"] .agyinf-effort-title{color:#c09dff}',
      '.agyinf-pane[data-locked="1"]:not([data-persistent="1"]):not([data-persistent-confirm="1"]) .agyinf-effort-title{color:#374151}',
      '.agyinf-pane[data-theme="dark"][data-locked="1"]:not([data-persistent="1"]):not([data-persistent-confirm="1"]) .agyinf-effort-title{color:#d4d4d8}',
      '.agyinf-model-sub{font-size:12px;font-weight:400;line-height:17px;color:#5b6270;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;transition:color .18s ease}',
      '.agyinf-pane[data-theme="dark"] .agyinf-model-sub{color:#a1a1aa}',
      '.agyinf-pane[data-persistent-guide="1"] .agyinf-model-sub,.agyinf-pane[data-persistent-warning="1"] .agyinf-model-sub{font-size:11.5px;font-weight:500;color:#52525b}',
      '.agyinf-pane[data-theme="dark"][data-persistent-guide="1"] .agyinf-model-sub,.agyinf-pane[data-theme="dark"][data-persistent-warning="1"] .agyinf-model-sub{color:#c4c4cc}',
      '.agyinf-pane[data-barrier-state="repel"] .agyinf-model-sub,.agyinf-pane[data-persistent-confirm="1"] .agyinf-model-sub{color:#6d3fd8}',
      '.agyinf-pane[data-theme="dark"][data-barrier-state="repel"] .agyinf-model-sub,.agyinf-pane[data-theme="dark"][data-persistent-confirm="1"] .agyinf-model-sub{color:#cbb2ff}',
      '.agyinf-warning{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;font-size:13px;font-weight:500;opacity:0;pointer-events:none;transition:opacity .20s ease}',
      '.agyinf-warning-text{display:inline-block;background:linear-gradient(90deg,#57497e 0%,#6d4de0 36%,#a382f8 50%,#6344d4 64%,#57497e 100%);background-size:280% 100%;background-position:100% 0;background-clip:text;-webkit-background-clip:text;color:transparent;-webkit-text-fill-color:transparent}',
      '.agyinf-pane[data-theme="dark"] .agyinf-warning-text{background:linear-gradient(90deg,#9f94c9 0%,#b9a4fa 36%,#efe7ff 50%,#a78bfa 64%,#9f94c9 100%);background-size:280% 100%;background-position:100% 0;background-clip:text;-webkit-background-clip:text;color:transparent;-webkit-text-fill-color:transparent}',
      '.agyinf-pane[data-warning="1"] .agyinf-pane-head-inner{opacity:0}',
      '.agyinf-pane[data-warning="1"] .agyinf-warning{opacity:1}',
      '.agyinf-pane[data-warning="1"] .agyinf-warning-text{animation:agyinf-warn-sweep 1.15s ease-out .12s 1 both}',
      '.agyinf-pane-head-inner{display:flex;flex-direction:column;align-items:center;gap:1px;max-width:100%;transition:opacity .18s ease}',
      '@keyframes agyinf-warn-sweep{from{background-position:100% 0}to{background-position:0% 0}}',

      /* Rail Row: Recessed borderless rail + pure 12px negative-space isolation + 34px ∞ orb */
      '.agyinf-rail-wrap{position:relative;height:' + RAIL_HEIGHT + 'px;display:flex;align-items:center;gap:0}',
      '.agyinf-rail{position:relative;flex:1;min-width:0;height:' + RAIL_HEIGHT + 'px;border:0;border-radius:9999px;background:#eceef1;box-shadow:inset 0 1px 2px rgba(15,23,42,.08);cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;transition:box-shadow .32s ease}',
      '.agyinf-pane[data-theme="dark"] .agyinf-rail{background:#3a3a3f;box-shadow:inset 0 1px 2.5px rgba(0,0,0,.38),inset 0 0 0 1px rgba(255,255,255,.06)}',
      '.agyinf-rail[data-dragging="1"]{cursor:grabbing}',
      '.agyinf-rail:focus,.agyinf-rail:focus-visible{outline:none}',
      '.agyinf-pane[data-input-mod="keyboard"] .agyinf-rail:focus-visible{box-shadow:0 0 0 2px rgba(29,105,221,.28)}',
      '.agyinf-pane[data-input-mod="keyboard"][data-top-tier="1"] .agyinf-rail:focus-visible,.agyinf-pane[data-input-mod="keyboard"][data-persistent="1"] .agyinf-rail:focus-visible{box-shadow:0 0 0 2px rgba(147,102,255,.34),0 0 18px rgba(139,92,246,.30)}',
      '.agyinf-pane[data-top-tier="1"] .agyinf-rail{box-shadow:inset 0 1px 2px rgba(15,23,42,.05),0 2px 12px rgba(124,92,246,.20)}',
      '.agyinf-pane[data-theme="dark"][data-top-tier="1"] .agyinf-rail{box-shadow:inset 0 0 0 1px rgba(255,255,255,.06),0 0 16px rgba(147,102,255,.28)}',
      '.agyinf-pane[data-persistent="1"] .agyinf-rail{box-shadow:0 3px 18px rgba(108,58,224,.34),0 0 28px rgba(152,98,255,.20);animation:agyinf-nebula-breathe 5.2s ease-in-out infinite}',
      '.agyinf-pane[data-theme="dark"][data-persistent="1"] .agyinf-rail{box-shadow:inset 0 0 0 1px rgba(210,180,255,.14),0 4px 22px rgba(132,76,255,.46),0 0 34px rgba(168,116,255,.26);animation:agyinf-nebula-breathe-dark 5.2s ease-in-out infinite}',
      '@keyframes agyinf-nebula-breathe{0%,100%{box-shadow:0 3px 16px rgba(108,58,224,.28),0 0 24px rgba(152,98,255,.16)}50%{box-shadow:0 4px 22px rgba(126,68,248,.42),0 0 34px rgba(178,124,255,.28)}}',
      '@keyframes agyinf-nebula-breathe-dark{0%,100%{box-shadow:inset 0 0 0 1px rgba(210,180,255,.12),0 3px 20px rgba(132,76,255,.38),0 0 28px rgba(168,116,255,.22)}50%{box-shadow:inset 0 0 0 1px rgba(226,204,255,.22),0 5px 26px rgba(156,96,255,.54),0 0 40px rgba(192,140,255,.34)}}',

      /* Pure negative-space isolation gap (no drawn divider lines) */
      '.agyinf-barrier-slot{flex:0 0 ' + BARRIER_SLOT_WIDTH + 'px;width:' + BARRIER_SLOT_WIDTH + 'px;height:' + RAIL_HEIGHT + 'px;pointer-events:none;transition:width .24s cubic-bezier(.2,.8,.2,1),flex-basis .24s cubic-bezier(.2,.8,.2,1),opacity .16s ease}',
      '.agyinf-pane[data-persistent="1"] .agyinf-barrier-slot,.agyinf-pane[data-persistent-enabled="0"] .agyinf-barrier-slot{width:0;min-width:0;flex-basis:0;opacity:0;overflow:hidden}',

      /* Generous 34px sculptural ∞ orb with violet nebula mist & SVG charge arc */
      '.agyinf-inf-btn{position:relative;flex:0 0 ' + INFINITY_BTN_SIZE + 'px;width:' + INFINITY_BTN_SIZE + 'px;height:' + INFINITY_BTN_SIZE + 'px;border:0;padding:0;border-radius:9999px;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#f2f3f7 0%,#e7eaf0 100%);color:#232329;cursor:pointer;box-shadow:0 1px 2.5px rgba(15,23,42,.08),inset 0 1px 0 rgba(255,255,255,.78);transform:translateX(var(--agyinf-inf-shift,0px)) scale(1);transition:width .24s cubic-bezier(.2,.8,.2,1),flex-basis .24s cubic-bezier(.2,.8,.2,1),opacity .16s ease,background .18s ease,color .16s ease,transform .16s cubic-bezier(.2,.8,.2,1),box-shadow .20s ease}',
      '.agyinf-inf-btn::before{content:"";position:absolute;inset:0;border-radius:9999px;background:radial-gradient(circle at 38% 32%,rgba(196,154,255,.34),rgba(116,64,230,.18) 58%,transparent 85%);opacity:var(--agyinf-charge,0);pointer-events:none;transition:opacity .16s ease}',
      '.agyinf-pane[data-theme="dark"] .agyinf-inf-btn{background:linear-gradient(180deg,#44444b 0%,#38383f 100%);color:#f4f4f6;box-shadow:0 1px 3px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.10)}',
      '.agyinf-inf-btn:hover:not(:disabled){background:linear-gradient(180deg,#f0ecff 0%,#e6ddff 100%);color:#6735d8;box-shadow:0 2px 10px rgba(116,64,230,.18),inset 0 1px 0 rgba(255,255,255,.85);transform:translateX(var(--agyinf-inf-shift,0px)) scale(1.045)}',
      '.agyinf-pane[data-theme="dark"] .agyinf-inf-btn:hover:not(:disabled){background:linear-gradient(180deg,#504568 0%,#403658 100%);color:#d6baff;box-shadow:0 2px 14px rgba(154,104,255,.28),inset 0 1px 0 rgba(255,255,255,.14)}',
      '.agyinf-inf-btn:focus,.agyinf-inf-btn:focus-visible{outline:none}',
      '.agyinf-pane[data-input-mod="keyboard"] .agyinf-inf-btn:focus-visible{box-shadow:0 0 0 2px rgba(124,77,255,.36)}',
      '.agyinf-inf-btn:disabled{opacity:.38;cursor:default}',
      '.agyinf-pane[data-barrier-state="repel"] .agyinf-inf-btn{background:linear-gradient(180deg,#efe9ff 0%,#e2d6ff 100%);color:#6735d8;box-shadow:0 2px 14px rgba(124,77,255,.26);transition:background .14s ease,color .14s ease,box-shadow .14s ease}',
      '.agyinf-pane[data-theme="dark"][data-barrier-state="repel"] .agyinf-inf-btn{background:linear-gradient(180deg,#4c3c72 0%,#3c2e5e 100%);color:#e1ccff;box-shadow:0 2px 16px rgba(167,139,250,.34)}',
      '.agyinf-pane[data-persistent-confirm="1"] .agyinf-inf-btn{background:linear-gradient(180deg,#ede5ff 0%,#dfd1ff 100%);color:#632ed8;box-shadow:0 2px 16px rgba(120,66,242,.34);animation:agyinf-confirm-pulse 1.7s ease-in-out infinite}',
      '.agyinf-pane[data-theme="dark"][data-persistent-confirm="1"] .agyinf-inf-btn{background:linear-gradient(180deg,#523e80 0%,#3f2e68 100%);color:#e9daff;box-shadow:0 2px 18px rgba(168,120,255,.42)}',
      '@keyframes agyinf-confirm-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}',
      '.agyinf-inf-ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg);pointer-events:none;opacity:0;transition:opacity .14s ease}',
      '.agyinf-inf-ring circle{fill:none;stroke:#7c4dff;stroke-width:1.85;stroke-linecap:round;stroke-dasharray:' + RING_CIRCUMFERENCE + ';stroke-dashoffset:calc(' + RING_CIRCUMFERENCE + ' * (1 - var(--agyinf-charge,0)))}',
      '.agyinf-pane[data-theme="dark"] .agyinf-inf-ring circle{stroke:#c09dff}',
      '.agyinf-pane[data-barrier-state="repel"] .agyinf-inf-ring,.agyinf-pane[data-persistent-confirm="1"] .agyinf-inf-ring{opacity:1}',
      '.agyinf-inf-glyph{position:relative;z-index:1;width:20px;height:11.5px;fill:none;stroke:currentColor;stroke-width:2.05;stroke-linecap:round;stroke-linejoin:round;display:block;flex-shrink:0}',
      '.agyinf-pane[data-persistent="1"] .agyinf-inf-btn,.agyinf-pane[data-persistent-enabled="0"] .agyinf-inf-btn{width:0;min-width:0;flex-basis:0;padding:0;opacity:0;pointer-events:none;overflow:hidden;transform:scale(.68)}',

      /* Fill Layers: Sky Blue -> Indigo Aurora -> Mystical Deep Cosmic Nebula Purple */
      '.agyinf-fill-clip{position:absolute;top:0;bottom:0;left:0;width:min(100%,calc((100% - ' + KNOB_SIZE + 'px) * var(--agyinf-pos,0) + ' + KNOB_RADIUS + 'px + var(--agyinf-knob-ox,0px)));border-radius:9999px 0 0 9999px;overflow:hidden;pointer-events:none;will-change:width}',
      '.agyinf-fill-blue{position:absolute;inset:0;background:linear-gradient(90deg,#2484ff 0%,#3e9bff 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.24);opacity:var(--agyinf-blue-alpha,1);transition:opacity .14s ease}',
      '.agyinf-fill-aurora{position:absolute;inset:0;background:linear-gradient(92deg,#3374ff 0%,#5b6cf6 28%,#835cf6 58%,#a35ef8 84%,#ba76fc 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.24);opacity:var(--agyinf-aurora,0);transition:opacity .26s ease}',
      '.agyinf-pane[data-theme="dark"] .agyinf-fill-aurora{background:linear-gradient(92deg,#3b86ff 0%,#6470f8 30%,#8962fa 60%,#a36bf8 86%,#b480fc 100%)}',
      '.agyinf-fill-aurora::after{content:"";position:absolute;inset:-6px -44px;background:linear-gradient(102deg,transparent 24%,rgba(255,255,255,.04) 38%,rgba(255,255,255,.15) 50%,rgba(255,255,255,.04) 62%,transparent 76%);animation:agyinf-shimmer 4.2s ease-in-out infinite alternate;opacity:var(--agyinf-aurora,0)}',
      '.agyinf-fill-persistent{position:absolute;inset:0;background:radial-gradient(ellipse 48% 135% at 70% 36%,rgba(196,138,255,.34),transparent 70%),radial-gradient(ellipse 42% 125% at 24% 66%,rgba(108,64,232,.36),transparent 72%),linear-gradient(92deg,#160d30 0%,#261556 26%,#3e2088 56%,#5c31c4 82%,#7c4de8 100%);box-shadow:inset 0 1px 0 rgba(226,204,255,.20);opacity:0;transition:opacity .24s ease}',
      '.agyinf-pane[data-theme="dark"] .agyinf-fill-persistent{background:radial-gradient(ellipse 50% 135% at 70% 36%,rgba(212,160,255,.36),transparent 70%),radial-gradient(ellipse 44% 125% at 24% 66%,rgba(124,76,246,.38),transparent 72%),linear-gradient(92deg,#1b103a 0%,#2f1a69 26%,#4c27a3 56%,#6d3cd8 82%,#9162fa 100%)}',
      '.agyinf-pane[data-persistent="1"] .agyinf-fill-persistent{opacity:1}',
      '.agyinf-fill-persistent::before{content:"";position:absolute;inset:-8px -64px;background:radial-gradient(ellipse 38% 92% at 28% 48%,rgba(208,136,255,.42),transparent 64%),radial-gradient(ellipse 34% 88% at 74% 52%,rgba(126,162,255,.30),transparent 64%);animation:agyinf-nebula-drift-a 7.2s ease-in-out infinite alternate}',
      '.agyinf-fill-persistent::after{content:"";position:absolute;inset:-6px -54px;background:linear-gradient(106deg,transparent 16%,rgba(212,162,255,.08) 34%,rgba(246,232,255,.28) 50%,rgba(182,120,255,.10) 66%,transparent 84%);animation:agyinf-nebula-drift-b 5.4s ease-in-out infinite alternate}',
      '.agyinf-pane[data-dragging="1"] .agyinf-fill-aurora,.agyinf-pane[data-dragging="1"] .agyinf-fill-blue{transition:none}',
      '@keyframes agyinf-shimmer{from{transform:translateX(-42%)}to{transform:translateX(42%)}}',
      '@keyframes agyinf-nebula-drift-a{from{transform:translateX(-18%) scale(1.02)}to{transform:translateX(20%) scale(1.08)}}',
      '@keyframes agyinf-nebula-drift-b{from{transform:translateX(38%)}to{transform:translateX(-38%)}}',

      '.agyinf-star-canvas{position:absolute;top:0;left:0;width:var(--agyinf-rail-w,220px);height:' + RAIL_HEIGHT + 'px;display:block;pointer-events:none;opacity:var(--agyinf-stars,0);transition:opacity .24s ease}',
      '.agyinf-burst-canvas{position:absolute;z-index:4;right:-21px;top:-23px;width:72px;height:72px;pointer-events:none}',

      /* Crisp 4.5px Discrete Detent Dots */
      '.agyinf-dot{position:absolute;top:50%;width:4.5px;height:4.5px;margin:-2.25px 0 0 -2.25px;border-radius:50%;background:rgba(15,23,42,.24);pointer-events:none;transition:opacity .18s ease,transform .14s ease,background-color .16s ease}',
      '.agyinf-pane[data-theme="dark"] .agyinf-dot{background:rgba(255,255,255,.32)}',
      '.agyinf-dot[data-passed="1"]{background:rgba(255,255,255,.58)}',
      '.agyinf-dot[data-hovered="1"]{transform:scale(1.55)}',
      '.agyinf-pane[data-top-tier="1"] .agyinf-dot,.agyinf-pane[data-persistent="1"] .agyinf-dot{opacity:0}',

      /* Crowning 30px pure white knob with repulsion squish & embedded symmetric ∞ */
      '.agyinf-knob{position:absolute;z-index:3;top:-2px;left:calc((100% - ' + KNOB_SIZE + 'px) * var(--agyinf-pos,0));width:' + KNOB_SIZE + 'px;height:' + KNOB_SIZE + 'px;border-radius:50%;background:linear-gradient(180deg,#ffffff 0%,#f5f6f8 100%);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,.18),0 0 0 1px rgba(15,23,42,.08),inset 0 1px 0 rgba(255,255,255,.95);pointer-events:none;will-change:left,transform;transform:translateX(var(--agyinf-knob-ox,0px)) scale(var(--agyinf-knob-sx,1),var(--agyinf-knob-sy,1));transition:transform .16s cubic-bezier(.2,.8,.2,1),box-shadow .16s ease}',
      '.agyinf-pane[data-theme="dark"] .agyinf-knob{box-shadow:0 2px 8px rgba(0,0,0,.44),0 0 0 .5px rgba(255,255,255,.18),inset 0 1px 0 rgba(255,255,255,.92)}',
      '.agyinf-pane[data-barrier-state="repel"] .agyinf-knob{transition:box-shadow .12s ease;box-shadow:0 2px 12px rgba(109,63,216,.34),0 0 16px rgba(144,96,255,.24),inset 0 1px 0 rgba(255,255,255,.95)}',
      '.agyinf-pane[data-persistent="1"] .agyinf-knob{box-shadow:0 2px 12px rgba(74,40,148,.42),0 0 16px rgba(168,116,255,.32),inset 0 1px 0 rgba(255,255,255,.96)}',
      '.agyinf-rail:hover .agyinf-knob{transform:translateX(var(--agyinf-knob-ox,0px)) scale(1.05)}',
      '.agyinf-rail[data-dragging="1"] .agyinf-knob{transform:translateX(var(--agyinf-knob-ox,0px)) scale(calc(var(--agyinf-knob-sx,1) * 1.05),calc(var(--agyinf-knob-sy,1) * 1.05))}',
      '.agyinf-knob-inf{width:18.5px;height:10.6px;fill:none;stroke:#381e78;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 3px rgba(139,92,246,.32));opacity:0;transform:scale(.62);transition:opacity .18s ease,transform .22s cubic-bezier(.2,.8,.2,1)}',
      '.agyinf-pane[data-persistent="1"] .agyinf-knob-inf{opacity:1;transform:scale(1)}',

      /* Fixed-effort note + compact 2-step ∞ pill */
      '.agyinf-fixed-note{display:flex;align-items:center;justify-content:center;gap:8px;min-height:30px;font-size:12.5px;color:#5b6270}',
      '.agyinf-pane[data-theme="dark"] .agyinf-fixed-note{color:#a1a1aa}',
      '.agyinf-fixed-inf{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border:0;border-radius:9999px;font:inherit;font-size:11.5px;font-weight:500;background:#eceef1;color:#374151;cursor:pointer;transition:background-color .14s ease,color .14s ease}',
      '.agyinf-pane[data-theme="dark"] .agyinf-fixed-inf{background:#3b3b3f;color:#e4e4e7}',
      '.agyinf-fixed-inf[data-confirm="1"]{background:rgba(109,63,216,.14);color:#6d3fd8;box-shadow:0 0 0 1.5px rgba(109,63,216,.34)}',
      '.agyinf-pane[data-theme="dark"] .agyinf-fixed-inf[data-confirm="1"]{background:rgba(154,108,255,.22);color:#e4d4ff;box-shadow:0 0 0 1.5px rgba(184,145,255,.42)}',
      '.agyinf-fixed-inf[aria-pressed="true"]{background:linear-gradient(92deg,#261556 0%,#5c31c4 65%,#7c4de8 100%);color:#ffffff}',
      '.agyinf-fixed-inf svg{width:15.5px;height:9px;fill:none;stroke:currentColor;stroke-width:2.05;stroke-linecap:round;stroke-linejoin:round}',
      '.agyinf-msg{font-size:12px;color:var(--dsw-alias-label-secondary,#5b6270);margin:0;text-align:center}',
      '.agyinf-msg[data-tone="error"]{color:var(--dsw-alias-state-error-primary,#dc2626)}',

      /* Settings Page — Codex monochrome restraint, crisp narrow-width-safe segmented strategy */
      '.agyinf-settings{display:flex;flex-direction:column;gap:14px;padding-bottom:24px;max-width:640px;color:var(--dsw-alias-label-primary,#141416)}',
      '.agyinf-settings[data-theme="dark"]{color:var(--dsw-alias-label-primary,#f4f4f5)}',
      '.agyinf-settings h2{margin:0;font-size:16px;font-weight:600;color:inherit}',
      '.agyinf-settings-intro{margin:4px 0 0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary,#52525b)}',
      '.agyinf-settings[data-theme="dark"] .agyinf-settings-intro{color:var(--dsw-alias-label-secondary,#a1a1aa)}',
      '.agyinf-card{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.08));border-radius:16px;background:var(--dsw-alias-bg-layer-1,#ffffff);padding:4px 16px}',
      '.agyinf-settings[data-theme="dark"] .agyinf-card{border-color:var(--dsw-alias-border-l2,rgba(255,255,255,.10));background:var(--dsw-alias-bg-layer-1,#262629)}',
      '.agyinf-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:11px 0;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.06));flex-wrap:wrap}',
      '.agyinf-settings[data-theme="dark"] .agyinf-row{border-bottom-color:var(--dsw-alias-border-l1,rgba(255,255,255,.08))}',
      '.agyinf-row:last-child{border-bottom:0}',
      '.agyinf-row-text{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 160px}',
      '.agyinf-row-label{font-size:13px;font-weight:500;color:inherit}',
      '.agyinf-row-hint{font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary,#6b7280);margin:0}',
      '.agyinf-settings[data-theme="dark"] .agyinf-row-hint{color:var(--dsw-alias-label-tertiary,#a1a1aa)}',
      '.agyinf-seg{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:#ededf0;flex:0 1 auto;min-width:0;max-width:100%}',
      '.agyinf-settings[data-theme="dark"] .agyinf-seg{background:#18181b}',
      '.agyinf-seg-btn{flex:0 0 auto;border:0;border-radius:7px;padding:5px 8px;font:inherit;font-size:11.5px;font-weight:500;line-height:16px;white-space:nowrap;background:transparent;color:#52525b;cursor:pointer;transition:background-color .14s ease,color .14s ease,box-shadow .14s ease}',
      '.agyinf-settings[data-theme="dark"] .agyinf-seg-btn{color:#a1a1aa}',
      '.agyinf-seg-btn[aria-pressed="true"]{background:#ffffff;color:#111827;box-shadow:0 1px 2px rgba(0,0,0,.08)}',
      '.agyinf-settings[data-theme="dark"] .agyinf-seg-btn[aria-pressed="true"]{background:#3a3a3f;color:#ffffff;box-shadow:0 1px 3px rgba(0,0,0,.4)}',
      '.agyinf-seg-btn:disabled{opacity:.42;cursor:default}',
      '.agyinf-seg-btn:focus,.agyinf-seg-btn:focus-visible{outline:none}',
      '.agyinf-seg-btn:focus-visible{box-shadow:0 0 0 2px rgba(124,77,255,.34)}',
      '.agyinf-btn{height:28px;padding:0 11px;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));border-radius:8px;background:#f4f4f6;color:inherit;font:inherit;font-size:12px;font-weight:500;cursor:pointer;transition:background-color .14s ease}',
      '.agyinf-settings[data-theme="dark"] .agyinf-btn{border-color:rgba(255,255,255,.12);background:#333338}',
      '.agyinf-btn:hover:not(:disabled){background:#e9e9ee}',
      '.agyinf-settings[data-theme="dark"] .agyinf-btn:hover:not(:disabled){background:#3f3f46}',
      '.agyinf-btn[data-tone="danger"]{color:#dc2626}',
      '.agyinf-settings[data-theme="dark"] .agyinf-btn[data-tone="danger"]{color:#f87171}',
      '.agyinf-btn:disabled{opacity:.45;cursor:default}',
      '.agyinf-session{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.06))}',
      '.agyinf-settings[data-theme="dark"] .agyinf-session{border-bottom-color:rgba(255,255,255,.08)}',
      '.agyinf-session:last-child{border-bottom:0}',
      '.agyinf-session-meta{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}',
      '.agyinf-session-id{font-size:12px;font-weight:500;color:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.agyinf-session-goal{font-size:11.5px;line-height:16px;color:#5b21b6;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}',
      '.agyinf-settings[data-theme="dark"] .agyinf-session-goal{color:#cbb2ff}',
      '.agyinf-session-sub{font-size:11px;color:var(--dsw-alias-label-tertiary,#6b7280)}',
      '.agyinf-settings[data-theme="dark"] .agyinf-session-sub{color:var(--dsw-alias-label-tertiary,#a1a1aa)}',
      '.agyinf-session-actions{display:flex;gap:6px;flex:none}',
      '.agyinf-section-title{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary,#52525b);margin:0 0 6px}',
      '.agyinf-settings[data-theme="dark"] .agyinf-section-title{color:var(--dsw-alias-label-secondary,#a1a1aa)}',
      '.agyinf-footer{display:flex;justify-content:space-between;align-items:center;gap:10px}',

      '@media (prefers-reduced-motion: reduce){.agyinf-fill-aurora::after,.agyinf-fill-persistent::before,.agyinf-fill-persistent::after,.agyinf-pane[data-persistent="1"] .agyinf-rail,.agyinf-pane[data-persistent-confirm="1"] .agyinf-inf-btn,.agyinf-pane[data-warning="1"] .agyinf-warning-text{animation:none!important}.agyinf-barrier-slot,.agyinf-inf-btn,.agyinf-inf-btn::before,.agyinf-inf-ring,.agyinf-knob,.agyinf-knob-inf,.agyinf-dot,.agyinf-switch,.agyinf-switch::after,.agyinf-fill-blue,.agyinf-fill-aurora,.agyinf-fill-persistent,.agyinf-bar,.agyinf-seg-btn{transition:none!important}}',
    ].join('\n');

    let styleRefs = 0;
    let styleEl = null;
    function installStyles() {
      if (typeof document === 'undefined') return () => {};
      if (!styleEl || !styleEl.isConnected) {
        styleEl = document.createElement('style');
        styleEl.dataset.agyInfinity = 'styles';
        styleEl.textContent = STYLES;
        document.head.appendChild(styleEl);
      }
      styleRefs += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        styleRefs -= 1;
        if (styleRefs <= 0 && styleEl) { styleEl.remove(); styleEl = null; styleRefs = 0; }
      };
    }

    function useTwoStepConfirm(onConfirm, timeoutMs = CONFIRM_TIMEOUT_MS) {
      const [pending, setPending] = useState(false);
      const timerRef = useRef(null);
      const cancel = useCallback(() => {
        if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
        setPending(false);
      }, []);
      const trigger = useCallback(() => {
        if (pending) {
          cancel();
          onConfirm();
        } else {
          if (timerRef.current) clearTimeout(timerRef.current);
          setPending(true);
          timerRef.current = setTimeout(() => { timerRef.current = null; setPending(false); }, timeoutMs);
        }
      }, [pending, cancel, onConfirm, timeoutMs]);
      useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
      return { pending, trigger, cancel };
    }

    /* ── 1. Composer Toggle (Frameless Luminous Violet ∞) ── */
    function InfinityToggle({ store, compact }) {
      const snap = useStoreSnapshot(store);
      const lang = useResolvedLang(store);
      const dict = makeDict(lang);
      const T = (key, vars) => translate(dict, key, vars);
      const dark = useThemeDark();
      const [inputMod, setInputMod] = useState('pointer');
      const cfg = snap.config;
      const armed = Boolean(cfg && cfg.enabled && cfg.enablePersistentMode && cfg.persistentMode);
      const disabled = !cfg || !cfg.enabled || !cfg.enablePersistentMode || snap.status !== 'ready';
      const rounds = snap.persistentStats && Number(snap.persistentStats.totalRounds || 0);
      const armNow = useCallback(() => { void store.update({ persistentMode: true }); }, [store]);
      const confirm = useTwoStepConfirm(armNow);

      useEffect(() => { if (armed || disabled) confirm.cancel(); }, [armed, disabled, confirm.cancel]);

      const onClick = useCallback(() => {
        if (disabled) return;
        if (armed) {
          confirm.cancel();
          void store.update({ persistentMode: false });
        } else {
          confirm.trigger();
        }
      }, [disabled, armed, confirm, store]);

      const onKeyDown = useCallback((ev) => {
        setInputMod('keyboard');
        if (ev.key === 'Escape' && confirm.pending) {
          ev.preventDefault();
          ev.stopPropagation();
          confirm.cancel();
        }
      }, [confirm]);

      const title = armed ? T('persistent.activeTitle') : (confirm.pending ? T('persistent.confirmTitle') : T('persistent.idleTitle'));
      return h('button', {
        type: 'button',
        className: 'agyinf-bar',
        'data-theme': dark ? 'dark' : 'light',
        'data-input-mod': inputMod,
        'data-on': String(armed),
        'data-confirm': String(confirm.pending),
        'aria-pressed': armed ? true : (confirm.pending ? 'mixed' : false),
        'aria-label': T('persistent.toggle'),
        title,
        disabled,
        onPointerDown: () => setInputMod('pointer'),
        onKeyDown,
        onBlur: () => { setInputMod('pointer'); if (confirm.pending) confirm.cancel(); },
        onClick,
      },
        h(InfinityGlyph, { className: 'agyinf-bar-glyph' }),
        compact ? null : h('span', null, confirm.pending ? T('persistent.confirmShort') : T('persistent.label')),
        armed && rounds > 0 ? h('span', { className: 'agyinf-bar-count' }, String(rounds)) : null,
      );
    }

    /* ── 2. Model Menu Rows ── */
    function ModelMenuRows({ store, openPane, locked }) {
      const snap = useStoreSnapshot(store);
      const lang = useResolvedLang(store);
      const dict = makeDict(lang);
      const T = (key, vars) => translate(dict, key, vars);
      const dark = useThemeDark();
      const [inputMod, setInputMod] = useState('pointer');
      const cfg = snap.config;
      const armed = Boolean(cfg && cfg.enabled && cfg.enablePersistentMode && cfg.persistentMode);
      const disabled = !cfg || !cfg.enabled || !cfg.enablePersistentMode || snap.status !== 'ready' || Boolean(locked);
      const armNow = useCallback(() => { void store.update({ persistentMode: true }); }, [store]);
      const confirm = useTwoStepConfirm(armNow);

      useEffect(() => { if (armed || disabled) confirm.cancel(); }, [armed, disabled, confirm.cancel]);

      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          role: 'menuitem',
          className: 'agyinf-menu-row',
          'data-theme': dark ? 'dark' : 'light',
          'data-input-mod': inputMod,
          'data-model-menu-pane': SLIDER_KEY,
          disabled: Boolean(locked),
          onPointerDown: () => setInputMod('pointer'),
          onKeyDown: () => setInputMod('keyboard'),
          onBlur: () => setInputMod('pointer'),
          onClick: () => openPane({ key: SLIDER_KEY, title: T('pane.title') }),
        },
          h('span', null, T('menu.effort')),
          h('span', { className: 'agyinf-menu-row-value' }, T('menu.effortHint'), h('span', { 'aria-hidden': 'true' }, '›')),
        ),
        h('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': armed,
          className: 'agyinf-menu-row',
          'data-theme': dark ? 'dark' : 'light',
          'data-input-mod': inputMod,
          'data-on': String(armed),
          'data-confirm': String(confirm.pending),
          disabled,
          onPointerDown: () => setInputMod('pointer'),
          onKeyDown: (ev) => {
            setInputMod('keyboard');
            if (ev.key === 'Escape' && confirm.pending) { ev.preventDefault(); ev.stopPropagation(); confirm.cancel(); }
          },
          onBlur: () => { setInputMod('pointer'); if (confirm.pending) confirm.cancel(); },
          onClick: () => {
            if (armed) { confirm.cancel(); void store.update({ persistentMode: false }); }
            else confirm.trigger();
          },
        },
          h('span', null, T('menu.persistent')),
          h('span', { className: 'agyinf-menu-row-value' },
            confirm.pending ? T('menu.persistentConfirm') : (armed ? T('persistent.on') : T('persistent.off')),
            h(InfinityGlyph, { className: 'agyinf-menu-inf' }),
          ),
        ),
      );
    }

    /* ── 3. Effort Slider Pane (1:1 v1.4.0 Barrier Physics & Flowing Cosmic Nebula) ── */
    function EffortSliderPane({ getDirectory, selectEffort, locked, reportFailure, store }) {
      const snap = useStoreSnapshot(store);
      const lang = useResolvedLang(store);
      const dict = makeDict(lang);
      const T = useCallback((key, vars) => translate(dict, key, vars), [dict]);
      const dark = useThemeDark();
      const reduced = useReducedMotion();
      const cfg = snap.config;

      const directory = useMemo(() => {
        try { return getDirectory(); } catch (_e) { return null; }
      }, [getDirectory]);
      const dirSnap = useSyncExternalStore(
        cb => (directory ? directory.subscribe(cb) : () => {}),
        () => (directory ? directory.getSnapshot() : null),
      );

      const model = useMemo(() => {
        if (!dirSnap || !dirSnap.current) return null;
        for (const group of dirSnap.groups || []) {
          if (group.id !== dirSnap.current.provider) continue;
          for (const m of group.models || []) if (m.id === dirSnap.current.model) return m;
        }
        return null;
      }, [dirSnap]);

      const current = dirSnap ? dirSnap.current : null;
      const efforts = useMemo(() => {
        if (!model || !model.reasoning || !Array.isArray(model.reasoning.efforts)) return [];
        const list = model.reasoning.efforts.slice();
        if (model.reasoning.defaultEffort !== undefined && !list.some(e => e.id === model.reasoning.defaultEffort)) {
          list.unshift({ id: model.reasoning.defaultEffort, name: model.reasoning.defaultEffort });
        }
        return list;
      }, [model]);

      const effectiveEffort = current
        ? (current.reasoningEffort !== undefined ? current.reasoningEffort : (model && model.reasoning ? model.reasoning.defaultEffort : undefined))
        : undefined;
      const selectedIndex = Math.max(0, efforts.findIndex(e => e.id === effectiveEffort));
      const persistentEnabled = Boolean(cfg && cfg.enabled && cfg.enablePersistentMode);
      const armed = Boolean(persistentEnabled && cfg.persistentMode);

      const [busy, setBusy] = useState(false);
      const [message, setMessage] = useState(null);
      const [inputMod, setInputMod] = useState('pointer');
      const [dragging, setDragging] = useState(false);
      const [previewIndex, setPreviewIndex] = useState(null);
      const [previewPersistent, setPreviewPersistent] = useState(null);
      const [barrier, setBarrier] = useState({ state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false });
      const [confirmPending, setConfirmPending] = useState(false);
      const [confirmSource, setConfirmSource] = useState('click');
      const [hoveredDot, setHoveredDot] = useState(-1);
      const [showingWarning, setShowingWarning] = useState(false);
      const [showingPersistentWarning, setShowingPersistentWarning] = useState(false);
      const [visualPos, setVisualPos] = useState(() => (armed ? 1 : pctFromIndex(selectedIndex, efforts.length)));
      const [railWidth, setRailWidth] = useState(220);

      const railWrapRef = useRef(null);
      const railRef = useRef(null);
      const starCanvasRef = useRef(null);
      const burstCanvasRef = useRef(null);
      const confirmTimerRef = useRef(null);
      const warningTimerRef = useRef(null);
      const motionRef = useRef({ x: armed ? 1 : pctFromIndex(selectedIndex, efforts.length), v: 0, a: 0, target: armed ? 1 : pctFromIndex(selectedIndex, efforts.length) });
      const burstStartRef = useRef(0);
      const rafRef = useRef(null);
      const lastFrameRef = useRef(0);
      const dragRef = useRef({ active: false, pointerId: null, startX: 0, movedPx: 0, startedOnPersistentKnob: false, exitingPersistent: false, exitPivotX: 0, anchor: null, previewIndex: null, previewPersistent: null, barrier: { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false } });
      const wheelRef = useRef({ accum: 0, lastEventMs: 0, lastStepMs: 0 });
      const finishDragRef = useRef(null);
      const stateRef = useRef({});

      const clearConfirm = useCallback(() => {
        if (confirmTimerRef.current) { clearTimeout(confirmTimerRef.current); confirmTimerRef.current = null; }
        setConfirmPending(false);
        setConfirmSource('click');
      }, []);

      const cancelWarning = useCallback(() => {
        if (warningTimerRef.current) { clearTimeout(warningTimerRef.current); warningTimerRef.current = null; }
        setShowingWarning(false);
        setShowingPersistentWarning(false);
      }, []);

      const armConfirm = useCallback((source) => {
        if (!persistentEnabled || armed) return;
        cancelWarning();
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
        setConfirmPending(true);
        setConfirmSource(source || 'click');
        confirmTimerRef.current = setTimeout(() => {
          confirmTimerRef.current = null;
          setConfirmPending(false);
        }, CONFIRM_TIMEOUT_MS);
      }, [persistentEnabled, armed, cancelWarning]);

      const triggerQuotaWarning = useCallback((isPersistentNotice) => {
        if (!reduced) burstStartRef.current = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
        setShowingWarning(!isPersistentNotice);
        setShowingPersistentWarning(Boolean(isPersistentNotice));
        warningTimerRef.current = setTimeout(() => {
          warningTimerRef.current = null;
          setShowingWarning(false);
          setShowingPersistentWarning(false);
        }, QUOTA_WARNING_MS);
      }, [reduced]);

      const commitEffort = useCallback(async (nextEffort) => {
        if (!current) return false;
        setBusy(true);
        setMessage(null);
        try {
          const selection = { provider: current.provider, model: current.model };
          if (nextEffort !== undefined && nextEffort !== null) selection.reasoningEffort = nextEffort;
          const result = await selectEffort(selection);
          if (result && result.ok === false) {
            const text = T('pane.failed', { message: (result.error && result.error.message) || 'failed' });
            setMessage({ tone: 'error', text });
            if (typeof reportFailure === 'function') reportFailure(text);
            return false;
          }
          return true;
        } catch (err) {
          const text = T('pane.failed', { message: err && err.message ? err.message : String(err) });
          setMessage({ tone: 'error', text });
          if (typeof reportFailure === 'function') reportFailure(text);
          return false;
        } finally {
          setBusy(false);
        }
      }, [current, selectEffort, T, reportFailure]);

      const activatePersistent = useCallback(async (withNotice) => {
        if (!persistentEnabled || busy) return;
        clearConfirm();
        setBarrier({ state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false });
        setPreviewPersistent(null);
        setPreviewIndex(null);
        const wasArmed = armed;
        if (!wasArmed && current && effectiveEffort !== undefined) {
          await store.setModelEffort(current.model, normalizeEffort(effectiveEffort));
        }
        const highest = highestEffort(model);
        if (current && highest !== undefined && highest !== effectiveEffort) {
          await commitEffort(highest);
        }
        const res = await store.update({ persistentMode: true });
        if (res && res.ok) {
          if (withNotice && !wasArmed) triggerQuotaWarning(true);
          motionRef.current.target = 1;
          motionRef.current.x = 1;
          motionRef.current.v = 0;
          setVisualPos(1);
        } else if (res && res.error) {
          setMessage({ tone: 'error', text: T('settings.failed', { message: res.error }) });
        }
      }, [persistentEnabled, busy, clearConfirm, armed, current, effectiveEffort, model, store, commitEffort, triggerQuotaWarning, T]);

      const deactivatePersistent = useCallback(async (restoreRemembered = true) => {
        clearConfirm();
        cancelWarning();
        setBarrier({ state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false });
        setPreviewPersistent(null);
        setPreviewIndex(null);
        if (armed) await store.update({ persistentMode: false });
        if (restoreRemembered && cfg && cfg.modelEfforts && current) {
          const remembered = cfg.modelEfforts[current.model];
          if (remembered && remembered !== effectiveEffort) {
            const match = efforts.find(e => normalizeEffort(e.id) === normalizeEffort(remembered));
            if (match) await commitEffort(match.id);
          }
        }
      }, [clearConfirm, cancelWarning, armed, store, cfg, current, effectiveEffort, efforts, commitEffort]);

      // Clear pending confirm if Persistent Mode gets disabled or armed externally.
      useEffect(() => {
        if (!persistentEnabled || armed) clearConfirm();
      }, [persistentEnabled, armed, clearConfirm]);

      // Sync target when committed model/effort/armed state changes while not dragging.
      useEffect(() => {
        if (dragging) return;
        const target = armed ? 1 : pctFromIndex(selectedIndex, efforts.length);
        motionRef.current.target = target;
        if (reduced || (cfg && cfg.motion === 'quick')) {
          motionRef.current.x = target;
          motionRef.current.v = 0;
          setVisualPos(target);
        }
      }, [armed, selectedIndex, efforts.length, dragging, reduced, cfg]);

      // Track rail width via ResizeObserver for DPR-sharp canvas starfield & nebula clouds.
      useEffect(() => {
        const el = railRef.current;
        if (!el) return () => {};
        const measure = () => {
          const w = el.clientWidth > 40 ? Math.round(el.clientWidth) : 220;
          setRailWidth(prev => (prev === w ? prev : w));
        };
        measure();
        if (typeof ResizeObserver === 'undefined') return () => {};
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
      }, [efforts.length, armed, persistentEnabled]);

      // Derived visual metrics
      const displayedPersistent = persistentEnabled && (previewPersistent !== null ? previewPersistent : armed);
      const displayedIndex = (previewIndex !== null && previewIndex >= 0 && previewIndex < efforts.length) ? previewIndex : selectedIndex;
      const pct = displayedPersistent ? 1 : clamp01(visualPos);
      const isMulti = efforts.length >= 2;
      const topTier = !displayedPersistent && isMulti && isTopTierEffort(efforts[displayedIndex], displayedIndex, efforts.length);
      const aurora = !displayedPersistent && isMulti ? auroraEnergyFor(pct, efforts) : 0;
      const starEnergy = displayedPersistent ? 1 : aurora;
      const isRepelling = Boolean(dragging && !displayedPersistent && barrier.state === 'repel');
      const isSnapPreview = Boolean(dragging && previewPersistent === true && !armed);
      const isConfirming = Boolean(!dragging && !displayedPersistent && confirmPending && persistentEnabled);
      const showGuideSub = Boolean(isRepelling || isSnapPreview || isConfirming);

      stateRef.current = {
        displayedPersistent,
        starEnergy,
        reduced,
        motionMode: (cfg && cfg.motion) || 'full',
        dragging,
        railWidth,
        efforts,
        displayedIndex,
        armed,
        persistentEnabled,
        confirmPending,
        barrier,
      };

      // Single animation loop: spring physics + 5-cloud cosmic nebula + 34-star bokeh + burst.
      const drawCanvases = useCallback((ts) => {
        const st = stateRef.current;
        const dpr = (typeof window !== 'undefined' && Number(window.devicePixelRatio) > 0)
          ? Math.max(1, Math.min(3, Number(window.devicePixelRatio)))
          : 2;

        const sc = starCanvasRef.current;
        if (sc) {
          const targetW = Math.round(st.railWidth * dpr);
          const targetH = Math.round(RAIL_HEIGHT * dpr);
          if (sc.width !== targetW || sc.height !== targetH) { sc.width = targetW; sc.height = targetH; }
          const ctx = sc.getContext && sc.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, sc.width, sc.height);
            if (st.starEnergy > 0.02 && !st.reduced) {
              const t = ts / 1000;
              const w = st.railWidth;
              const hh = RAIL_HEIGHT;
              if (st.displayedPersistent && typeof ctx.createRadialGradient === 'function') {
                for (let n = 0; n < NEBULA_CLOUDS.length; n += 1) {
                  const cl = NEBULA_CLOUDS[n];
                  const nxFrac = ((cl.x0 + t * cl.speed) % 1.24 + 1.24) % 1.24 - 0.12;
                  const nyFrac = cl.y0 + Math.sin(t * cl.sway + cl.phase) * 0.18;
                  const ncx = nxFrac * w * dpr;
                  const ncy = nyFrac * hh * dpr;
                  const nr = Math.max(w * cl.rx, hh * cl.ry) * dpr;
                  const pulse = 0.76 + 0.24 * Math.sin(t * 0.65 + cl.phase);
                  const na = cl.alpha * pulse * st.starEnergy;
                  const nGrad = ctx.createRadialGradient(ncx, ncy, 0, ncx, ncy, nr);
                  nGrad.addColorStop(0, 'rgba(' + cl.color[0] + ',' + cl.color[1] + ',' + cl.color[2] + ',' + na.toFixed(3) + ')');
                  nGrad.addColorStop(0.45, 'rgba(' + cl.color[0] + ',' + cl.color[1] + ',' + cl.color[2] + ',' + (na * 0.42).toFixed(3) + ')');
                  nGrad.addColorStop(1, 'rgba(' + cl.color[0] + ',' + cl.color[1] + ',' + cl.color[2] + ',0)');
                  ctx.fillStyle = nGrad;
                  ctx.beginPath();
                  ctx.arc(ncx, ncy, nr, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
              for (let i = 0; i < STAR_SEEDS.length; i += 1) {
                const s = STAR_SEEDS[i];
                if (s.isDust && !st.displayedPersistent) continue;
                const speedMul = st.displayedPersistent ? 0.68 : (0.45 + 0.55 * st.starEnergy);
                const x = ((s.xFrac * w - t * s.driftSpeed * speedMul) % w + w) % w;
                const y = s.yFrac * hh + Math.sin(t * 1.15 + s.phase) * (s.isDust ? 0.35 : 0.60);
                const twinkle = 0.40 + 0.60 * (0.5 + 0.5 * Math.sin(t * s.twinkleFreq + s.phase));
                const alpha = twinkle * st.starEnergy * (s.isDust ? 0.78 : 0.94);
                const cx = x * dpr;
                const cy = y * dpr;
                const r = s.baseR * dpr;
                if (typeof ctx.createRadialGradient === 'function') {
                  const haloR = r * (s.isHero ? 3.1 : (s.isDust ? 2.0 : 2.3));
                  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
                  if (s.isHero) {
                    g.addColorStop(0, 'rgba(255,255,255,' + (alpha * 0.66).toFixed(3) + ')');
                    g.addColorStop(0.32, 'rgba(232,214,255,' + (alpha * 0.30).toFixed(3) + ')');
                    g.addColorStop(0.68, 'rgba(198,162,255,' + (alpha * 0.09).toFixed(3) + ')');
                    g.addColorStop(1, 'rgba(198,162,255,0)');
                  } else if (s.isDust) {
                    g.addColorStop(0, 'rgba(244,238,255,' + (alpha * 0.38).toFixed(3) + ')');
                    g.addColorStop(1, 'rgba(220,200,255,0)');
                  } else {
                    g.addColorStop(0, 'rgba(255,255,255,' + (alpha * 0.50).toFixed(3) + ')');
                    g.addColorStop(0.42, 'rgba(232,218,255,' + (alpha * 0.18).toFixed(3) + ')');
                    g.addColorStop(1, 'rgba(232,218,255,0)');
                  }
                  ctx.fillStyle = g;
                  ctx.beginPath();
                  ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
                  ctx.fill();
                }
                ctx.beginPath();
                ctx.arc(cx, cy, r * (s.isHero ? 0.74 : 0.70), 0, Math.PI * 2);
                ctx.fillStyle = s.isDust
                  ? ('rgba(244,238,255,' + (alpha * 0.82).toFixed(3) + ')')
                  : ('rgba(255,255,255,' + (alpha * (s.isHero ? 0.96 : 0.90)).toFixed(3) + ')');
                ctx.fill();
              }
            }
          }
        }

        const bc = burstCanvasRef.current;
        if (bc) {
          const bTarget = Math.round(72 * dpr);
          if (bc.width !== bTarget || bc.height !== bTarget) { bc.width = bTarget; bc.height = bTarget; }
          const bctx = bc.getContext && bc.getContext('2d');
          if (bctx) {
            bctx.clearRect(0, 0, bc.width, bc.height);
            if (burstStartRef.current > 0 && !st.reduced) {
              const elapsed = ts - burstStartRef.current;
              if (elapsed < BURST_DURATION_MS) {
                const u = elapsed / BURST_DURATION_MS;
                const ease = 1 - Math.pow(1 - u, 3);
                const fade = 1 - u;
                const half = bc.width / 2;
                const unit = dpr / 2;
                for (let b = 0; b < 18; b += 1) {
                  const angle = b * 2.39996 + 0.25;
                  const dist = (24 + (10 + (b % 5) * 3.5) * ease) * unit;
                  const bx = half + Math.cos(angle) * dist;
                  const by = half + Math.sin(angle) * dist;
                  const br = (b % 3 === 0 ? 3.0 : 1.9) * unit * (0.45 + 0.55 * fade);
                  bctx.beginPath();
                  bctx.arc(bx, by, br, 0, Math.PI * 2);
                  bctx.fillStyle = b % 2 === 0
                    ? ('rgba(186,130,252,' + (0.75 * fade).toFixed(3) + ')')
                    : ('rgba(255,255,255,' + (0.85 * fade).toFixed(3) + ')');
                  bctx.fill();
                }
              } else {
                burstStartRef.current = 0;
              }
            }
          }
        }
      }, []);

      const startLoop = useCallback(() => {
        if (rafRef.current !== null) return;
        const step = (ts) => {
          rafRef.current = null;
          if (typeof document !== 'undefined' && document.hidden) { lastFrameRef.current = 0; return; }
          const st = stateRef.current;
          const dt = lastFrameRef.current ? Math.min(0.05, Math.max(0.001, (ts - lastFrameRef.current) / 1000)) : 0.016;
          lastFrameRef.current = ts;
          const preset = MOTION_PRESETS[st.reduced ? 'quick' : st.motionMode] || MOTION_PRESETS.full;
          if (!st.dragging && !motionSettled(motionRef.current, preset)) {
            motionStep(motionRef.current, dt, preset);
            setVisualPos(motionRef.current.x);
          }
          drawCanvases(ts);
          const stillMoving = !st.dragging && !motionSettled(motionRef.current, preset);
          const keepRunning = stillMoving || (!st.reduced && (st.starEnergy > 0.02 || burstStartRef.current > 0));
          if (keepRunning && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            rafRef.current = window.requestAnimationFrame(step);
          } else {
            lastFrameRef.current = 0;
          }
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          rafRef.current = window.requestAnimationFrame(step);
        }
      }, [drawCanvases]);

      useEffect(() => {
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        drawCanvases(now);
        const preset = MOTION_PRESETS[reduced ? 'quick' : ((cfg && cfg.motion) || 'full')] || MOTION_PRESETS.full;
        if ((!dragging && !motionSettled(motionRef.current, preset)) || (!reduced && (starEnergy > 0.02 || burstStartRef.current > 0))) {
          startLoop();
        }
      }, [starEnergy, reduced, dragging, armed, selectedIndex, railWidth, cfg, drawCanvases, startLoop]);

      useEffect(() => () => {
        if (rafRef.current !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
        if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
      }, []);

      const disabled = Boolean(locked) || busy || !current || !cfg || !cfg.enabled;

      const railPctFromClientX = useCallback((clientX, anchorOverride) => {
        if (anchorOverride) {
          const usableA = Math.max(1, anchorOverride.normalRailWidth - KNOB_SIZE);
          return clamp01((clientX - anchorOverride.railLeft - KNOB_RADIUS) / usableA);
        }
        const rect = railRef.current && railRef.current.getBoundingClientRect
          ? railRef.current.getBoundingClientRect()
          : { left: 0, width: 220 };
        const usable = Math.max(1, (rect.width || 220) - KNOB_SIZE);
        return clamp01((clientX - rect.left - KNOB_RADIUS) / usable);
      }, []);

      const finishDrag = useCallback((ev) => {
        const d = dragRef.current;
        if (!d.active) return;
        if (d.pointerId !== null && ev && ev.pointerId !== undefined && ev.pointerId !== d.pointerId) return;
        d.active = false;
        const pid = d.pointerId;
        d.pointerId = null;
        d.anchor = null;
        d.exitingPersistent = false;
        setDragging(false);
        if (railRef.current && pid !== null && typeof railRef.current.releasePointerCapture === 'function') {
          try { railRef.current.releasePointerCapture(pid); } catch (_e) {}
        }

        const wasRepelling = d.barrier && d.barrier.state === 'repel';
        const wantPersistent = Boolean(persistentEnabled && d.previewPersistent === true && d.barrier && d.barrier.snapped);
        const candidate = d.previewIndex !== null ? d.previewIndex : selectedIndex;
        const normalBarrier = { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
        d.previewIndex = null;
        d.previewPersistent = null;
        d.barrier = normalBarrier;
        setPreviewIndex(null);
        setPreviewPersistent(null);
        setBarrier(normalBarrier);

        if (d.startedOnPersistentKnob && d.movedPx < 6) {
          d.startedOnPersistentKnob = false;
          void deactivatePersistent(true);
          return;
        }
        d.startedOnPersistentKnob = false;

        if (wantPersistent) {
          void activatePersistent(true);
          return;
        }
        if (armed) {
          void store.update({ persistentMode: false });
        }

        const safeIdx = Math.max(0, Math.min(efforts.length - 1, candidate));
        const nextPct = pctFromIndex(safeIdx, efforts.length);
        motionRef.current.target = nextPct;
        if (wasRepelling && !reduced && (!cfg || cfg.motion !== 'quick')) {
          motionRef.current.v = -1.6;
        }
        startLoop();
        const effort = efforts[safeIdx];
        if (effort && (safeIdx !== selectedIndex || armed)) {
          void commitEffort(effort.id);
        }
      }, [persistentEnabled, selectedIndex, armed, efforts, reduced, cfg, activatePersistent, deactivatePersistent, store, startLoop, commitEffort]);

      finishDragRef.current = finishDrag;
      useEffect(() => {
        if (!dragging || typeof window === 'undefined' || !window.addEventListener) return () => {};
        const onWinUp = (ev) => { if (finishDragRef.current) finishDragRef.current(ev); };
        window.addEventListener('pointerup', onWinUp, true);
        window.addEventListener('pointercancel', onWinUp, true);
        return () => {
          window.removeEventListener('pointerup', onWinUp, true);
          window.removeEventListener('pointercancel', onWinUp, true);
        };
      }, [dragging]);

      const onPointerDown = (ev) => {
        if (disabled || !isMulti) return;
        if (ev.button !== undefined && ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        setInputMod('pointer');
        setHoveredDot(-1);
        if (railRef.current && typeof railRef.current.focus === 'function') {
          try { railRef.current.focus({ preventScroll: true }); } catch (_e) {}
        }
        if (ev.currentTarget && typeof ev.currentTarget.setPointerCapture === 'function' && ev.pointerId !== undefined) {
          try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch (_e) {}
        }

        const wrapRect = railWrapRef.current && railWrapRef.current.getBoundingClientRect
          ? railWrapRef.current.getBoundingClientRect()
          : { left: 0, right: 266, width: 266 };
        const rect = railRef.current && railRef.current.getBoundingClientRect
          ? railRef.current.getBoundingClientRect()
          : { left: 0, right: 220, width: 220 };
        const normalRailWidth = (armed && persistentEnabled)
          ? Math.max(80, (wrapRect.width || 266) - INFINITY_BTN_SIZE - BARRIER_SLOT_WIDTH)
          : (rect.width || 220);
        const maxCenterX = rect.left + normalRailWidth - KNOB_RADIUS;
        const infCenterX = (wrapRect.right || (rect.left + 266)) - (INFINITY_BTN_SIZE / 2);
        const snapThresholdPx = Math.max(BARRIER_SNAP_DEFAULT_PX, (infCenterX - maxCenterX) + 4);
        const exitOvershootPx = Math.max(10, (wrapRect.right - KNOB_SIZE - BARRIER_EXIT_HYSTERESIS_PX) - maxCenterX);

        dragRef.current = {
          active: true,
          pointerId: ev.pointerId !== undefined ? ev.pointerId : null,
          startX: ev.clientX,
          movedPx: 0,
          startedOnPersistentKnob: armed && (ev.clientX >= rect.right - KNOB_SIZE - 4),
          exitingPersistent: false,
          exitPivotX: ev.clientX,
          anchor: { railLeft: rect.left, wrapRight: wrapRect.right || 266, normalRailWidth, maxCenterX, snapThresholdPx, exitOvershootPx },
          previewIndex: null,
          previewPersistent: null,
          barrier: { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false },
        };
        setDragging(true);

        if (dragRef.current.startedOnPersistentKnob) {
          clearConfirm();
          const snappedBarrier = { state: 'snapped', tension: 1, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: true };
          dragRef.current.previewPersistent = true;
          dragRef.current.previewIndex = efforts.length - 1;
          dragRef.current.barrier = snappedBarrier;
          setPreviewPersistent(true);
          setPreviewIndex(efforts.length - 1);
          setBarrier(snappedBarrier);
          motionRef.current = { x: 1, target: 1, v: 0, a: 0 };
          setVisualPos(1);
          return;
        }

        clearConfirm();
        const normalBarrier = { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
        const nextPct = railPctFromClientX(ev.clientX, dragRef.current.anchor);
        const rawIdx = indexFromPct(nextPct, efforts.length);
        dragRef.current.previewPersistent = false;
        dragRef.current.previewIndex = rawIdx;
        dragRef.current.barrier = normalBarrier;
        setBarrier(normalBarrier);
        setPreviewPersistent(false);
        setPreviewIndex(rawIdx);
        motionRef.current = { x: nextPct, target: nextPct, v: 0, a: 0 };
        setVisualPos(nextPct);
        if (isTopTierEffort(efforts[rawIdx], rawIdx, efforts.length) && !isTopTierEffort(efforts[selectedIndex], selectedIndex, efforts.length)) {
          triggerQuotaWarning(false);
        }
      };

      const onPointerMove = (ev) => {
        if (!isMulti) return;
        const d = dragRef.current;
        if (d.active && (d.pointerId === null || ev.pointerId === d.pointerId)) {
          d.movedPx = Math.max(d.movedPx, Math.abs(ev.clientX - d.startX));

          if (persistentEnabled && d.anchor && d.anchor.normalRailWidth > 40) {
            const overshoot = ev.clientX - d.anchor.maxCenterX;
            const wasSnapped = d.previewPersistent === true;
            if (d.exitingPersistent) {
              if (ev.clientX < d.exitPivotX) d.exitPivotX = ev.clientX;
              if (overshoot <= BARRIER_DEADZONE_PX || (ev.clientX - d.exitPivotX) >= 6) {
                d.exitingPersistent = false;
              }
            }
            let nextBarrier = d.exitingPersistent
              ? { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false }
              : evaluatePersistentBarrier(overshoot, wasSnapped, {
                  snapThresholdPx: d.anchor.snapThresholdPx,
                  exitOvershootPx: d.anchor.exitOvershootPx,
                });
            if (wasSnapped && !nextBarrier.snapped) {
              d.exitingPersistent = true;
              d.exitPivotX = ev.clientX;
              nextBarrier = { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
            }
            d.barrier = nextBarrier;
            setBarrier(nextBarrier);

            if (nextBarrier.snapped) {
              d.previewPersistent = true;
              d.previewIndex = efforts.length - 1;
              setPreviewPersistent(true);
              setPreviewIndex(efforts.length - 1);
              motionRef.current = { x: 1, target: 1, v: 0, a: 0 };
              setVisualPos(1);
              if (!wasSnapped) {
                cancelWarning();
                if (!reduced) burstStartRef.current = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
                startLoop();
              }
              return;
            }
            if (nextBarrier.state === 'repel') {
              d.previewPersistent = false;
              d.previewIndex = efforts.length - 1;
              setPreviewPersistent(false);
              setPreviewIndex(efforts.length - 1);
              motionRef.current = { x: 1, target: 1, v: 0, a: 0 };
              setVisualPos(1);
              cancelWarning();
              return;
            }
          }

          d.previewPersistent = false;
          const nextPct = railPctFromClientX(ev.clientX, d.anchor);
          const prevIdx = d.previewIndex !== null ? d.previewIndex : displayedIndex;
          const nextIdx = detentTargetIndex(nextPct * (efforts.length - 1), prevIdx, efforts.length);
          d.previewIndex = nextIdx;
          setPreviewPersistent(false);
          setPreviewIndex(nextIdx);
          motionRef.current = { x: nextPct, target: nextPct, v: 0, a: 0 };
          setVisualPos(nextPct);
          if (nextIdx !== prevIdx) {
            const wasTop = isTopTierEffort(efforts[prevIdx], prevIdx, efforts.length);
            const nowTop = isTopTierEffort(efforts[nextIdx], nextIdx, efforts.length);
            if (nowTop && !wasTop) triggerQuotaWarning(false);
            else if (!nowTop && wasTop) cancelWarning();
          }
          return;
        }

        if (displayedPersistent) return;
        const rect = railRef.current && railRef.current.getBoundingClientRect
          ? railRef.current.getBoundingClientRect()
          : { left: 0, width: 220 };
        const usable = Math.max(1, (rect.width || 220) - KNOB_SIZE);
        const nearIdx = indexFromPct(railPctFromClientX(ev.clientX), efforts.length);
        const tickX = rect.left + KNOB_RADIUS + pctFromIndex(nearIdx, efforts.length) * usable;
        setHoveredDot(Math.abs(ev.clientX - tickX) <= 11 && nearIdx !== displayedIndex ? nearIdx : -1);
      };

      const stepEffort = useCallback((delta, source) => {
        if (!isMulti || disabled) return;
        if (armed) {
          if (delta < 0) {
            void deactivatePersistent(false).then(() => {
              const hi = efforts.length - 1;
              motionRef.current.target = 1;
              setVisualPos(1);
              if (efforts[hi]) void commitEffort(efforts[hi].id);
            });
          }
          return;
        }
        const cur = displayedIndex;
        const next = cur + delta;
        if (delta > 0 && next >= efforts.length) {
          if (source === 'wheel') return; // wheel never crosses the isolation barrier
          if (persistentEnabled) {
            if (confirmPending) { void activatePersistent(true); }
            else armConfirm('keyboard');
          }
          return;
        }
        if (next < 0 || next >= efforts.length || next === cur) {
          clearConfirm();
          return;
        }
        clearConfirm();
        if (isTopTierEffort(efforts[next], next, efforts.length) && !isTopTierEffort(efforts[cur], cur, efforts.length)) {
          triggerQuotaWarning(false);
        } else if (!isTopTierEffort(efforts[next], next, efforts.length)) {
          cancelWarning();
        }
        const nextPct = pctFromIndex(next, efforts.length);
        motionRef.current.target = nextPct;
        startLoop();
        void commitEffort(efforts[next].id);
      }, [isMulti, disabled, armed, displayedIndex, efforts, persistentEnabled, confirmPending, deactivatePersistent, activatePersistent, armConfirm, clearConfirm, triggerQuotaWarning, cancelWarning, startLoop, commitEffort]);

      const onKeyDown = (ev) => {
        if (disabled || !isMulti) return;
        setInputMod('keyboard');
        if (ev.key === 'Escape') {
          if (dragRef.current.active) {
            const pid = dragRef.current.pointerId;
            dragRef.current.active = false;
            dragRef.current.pointerId = null;
            dragRef.current.anchor = null;
            dragRef.current.exitingPersistent = false;
            dragRef.current.previewIndex = null;
            dragRef.current.previewPersistent = null;
            const normalBarrier = { state: 'normal', tension: 0, knobOffsetPx: 0, infShiftPx: 0, squish: 0, snapped: false };
            dragRef.current.barrier = normalBarrier;
            setDragging(false);
            setPreviewIndex(null);
            setPreviewPersistent(null);
            setBarrier(normalBarrier);
            if (railRef.current && pid !== null && typeof railRef.current.releasePointerCapture === 'function') {
              try { railRef.current.releasePointerCapture(pid); } catch (_e) {}
            }
            ev.preventDefault();
            ev.stopPropagation();
            return;
          }
          if (confirmPending) {
            ev.preventDefault();
            ev.stopPropagation();
            clearConfirm();
            return;
          }
          return;
        }
        if (ev.key === 'Enter' && confirmPending && persistentEnabled && !armed) {
          ev.preventDefault(); ev.stopPropagation();
          void activatePersistent(true);
          return;
        }
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') { ev.preventDefault(); ev.stopPropagation(); stepEffort(1, 'keyboard'); }
        else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') { ev.preventDefault(); ev.stopPropagation(); stepEffort(-1, 'keyboard'); }
        else if (ev.key === 'Home') {
          ev.preventDefault(); ev.stopPropagation();
          clearConfirm();
          cancelWarning();
          if (armed) void store.update({ persistentMode: false });
          motionRef.current.target = 0;
          startLoop();
          if (efforts[0]) void commitEffort(efforts[0].id);
        } else if (ev.key === 'End') {
          ev.preventDefault(); ev.stopPropagation();
          const last = efforts.length - 1;
          if (displayedIndex !== last && !armed) {
            clearConfirm();
            if (isTopTierEffort(efforts[last], last, efforts.length)) triggerQuotaWarning(false);
            motionRef.current.target = 1;
            startLoop();
            void commitEffort(efforts[last].id);
            return;
          }
          if (persistentEnabled && !armed) {
            if (confirmPending) void activatePersistent(true);
            else armConfirm('keyboard');
          }
        }
      };

      const onWheel = (ev) => {
        if (!isMulti || disabled || dragging) return;
        ev.preventDefault();
        ev.stopPropagation();
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const w = wheelRef.current;
        if (now - w.lastEventMs > WHEEL_IDLE_RESET_MS) w.accum = 0;
        w.lastEventMs = now;
        const scale = ev.deltaMode === 1 ? 32 : (ev.deltaMode === 2 ? 120 : 1);
        const dx = (Number(ev.deltaX) || 0) * scale;
        const dy = (Number(ev.deltaY) || 0) * scale;
        const delta = Math.abs(dx) > Math.abs(dy) ? dx : -dy;
        if (delta === 0) return;
        if ((w.accum > 0 && delta < 0) || (w.accum < 0 && delta > 0)) w.accum = 0;
        w.accum += delta;
        if (Math.abs(w.accum) < WHEEL_THRESHOLD) return;
        if (now - w.lastStepMs < WHEEL_STEP_COOLDOWN_MS) {
          w.accum = w.accum > 0 ? WHEEL_THRESHOLD : -WHEEL_THRESHOLD;
          return;
        }
        const dir = w.accum > 0 ? 1 : -1;
        w.accum = 0;
        w.lastStepMs = now;
        stepEffort(dir, 'wheel');
      };

      if (!current) {
        return h('div', { className: 'agyinf-pane', 'data-theme': dark ? 'dark' : 'light' },
          h('p', { className: 'agyinf-msg' }, T('pane.noModel')),
        );
      }

      const curEffortObj = efforts[Math.min(efforts.length - 1, Math.max(0, displayedIndex))];
      const effortNameText = curEffortObj ? curEffortObj.name : (effectiveEffort || T('pane.auto'));
      const modelNameText = model ? model.name : current.model;
      const titleText = isConfirming
        ? T('pane.confirmTitle')
        : (displayedPersistent ? T('pane.persistent') : (isMulti ? effortNameText : modelNameText));
      const subText = isSnapPreview
        ? T('pane.releaseSub')
        : (isRepelling
            ? T('pane.repelSub')
            : (isConfirming
                ? (confirmSource === 'keyboard' ? T('pane.confirmKeySub') : T('pane.confirmClickSub'))
                : (showingPersistentWarning && displayedPersistent ? T('pane.quotaWarning') : (isMulti || displayedPersistent ? modelNameText : T('pane.empty')))));
      const chargeVal = isConfirming ? 1 : (isRepelling ? barrier.tension : 0);
      const knobOx = isRepelling ? barrier.knobOffsetPx : 0;
      const knobSx = isRepelling ? Math.round((1 - barrier.squish * 0.05) * 1000) / 1000 : 1;
      const knobSy = isRepelling ? Math.round((1 + barrier.squish * 0.045) * 1000) / 1000 : 1;
      const blueAlpha = displayedPersistent ? 0 : (pct <= 0.015 ? 0 : Math.min(1, pct / 0.08));
      const maxStop = persistentEnabled ? efforts.length : Math.max(0, efforts.length - 1);
      const valueText = displayedPersistent
        ? (curEffortObj ? T('pane.persistentValueTextWithEffort', { effort: effortNameText }) : T('pane.persistentValueText'))
        : effortNameText;

      return h('div', {
        className: 'agyinf-pane',
        'data-agyinf-pane': SLIDER_KEY,
        'data-theme': dark ? 'dark' : 'light',
        'data-input-mod': inputMod,
        'data-top-tier': topTier ? '1' : '0',
        'data-persistent-enabled': persistentEnabled ? '1' : '0',
        'data-persistent': displayedPersistent ? '1' : '0',
        'data-persistent-confirm': isConfirming ? '1' : '0',
        'data-persistent-guide': showGuideSub ? '1' : '0',
        'data-barrier-state': isRepelling ? 'repel' : (displayedPersistent ? 'snapped' : 'normal'),
        'data-dragging': dragging ? '1' : '0',
        'data-warning': showingWarning ? '1' : '0',
        'data-persistent-warning': (showingPersistentWarning && displayedPersistent && !showGuideSub) ? '1' : '0',
        'data-locked': isMulti ? '0' : '1',
      },
        h('div', { className: 'agyinf-pane-head' },
          h('div', { className: 'agyinf-pane-head-inner' },
            h('span', { className: 'agyinf-effort-title' }, busy ? T('pane.saving') : titleText),
            h('span', { className: 'agyinf-model-sub', title: subText }, subText),
          ),
          h('div', { className: 'agyinf-warning', 'aria-live': 'polite', 'aria-hidden': showingWarning ? 'false' : 'true' },
            h('span', { className: 'agyinf-warning-text' }, showingWarning ? T('pane.quotaWarning') : ''),
          ),
        ),
        isMulti
          ? h('div', { ref: railWrapRef, className: 'agyinf-rail-wrap' },
              h('div', {
                ref: railRef,
                className: 'agyinf-rail',
                role: 'slider',
                tabIndex: disabled ? -1 : 0,
                'aria-label': T('pane.title'),
                'aria-valuemin': 0,
                'aria-valuemax': maxStop,
                'aria-valuenow': displayedPersistent ? efforts.length : displayedIndex,
                'aria-valuetext': valueText,
                'aria-disabled': disabled || undefined,
                'data-dragging': dragging ? '1' : '0',
                style: {
                  '--agyinf-pos': String(Math.round(pct * 10000) / 10000),
                  '--agyinf-knob-ox': knobOx + 'px',
                  '--agyinf-knob-sx': String(knobSx),
                  '--agyinf-knob-sy': String(knobSy),
                  '--agyinf-blue-alpha': String(Math.round(blueAlpha * 1000) / 1000),
                  '--agyinf-aurora': String(Math.round(aurora * 1000) / 1000),
                  '--agyinf-stars': String(Math.round(starEnergy * 1000) / 1000),
                  '--agyinf-rail-w': railWidth + 'px',
                },
                onPointerDown,
                onPointerMove,
                onPointerUp: finishDrag,
                onPointerCancel: finishDrag,
                onLostPointerCapture: finishDrag,
                onPointerLeave: () => setHoveredDot(-1),
                onBlur: () => { setInputMod('pointer'); if (confirmPending) clearConfirm(); },
                onKeyDown,
                onWheel,
              },
                h('div', { className: 'agyinf-fill-clip' },
                  h('div', { className: 'agyinf-fill-blue' }),
                  h('div', { className: 'agyinf-fill-aurora' }),
                  h('div', { className: 'agyinf-fill-persistent' }),
                  h('canvas', { ref: starCanvasRef, className: 'agyinf-star-canvas', 'aria-hidden': 'true' }),
                ),
                h('div', { 'aria-hidden': 'true' },
                  efforts.map((e, i) => {
                    const tick = efforts.length > 1 ? i / (efforts.length - 1) : 0;
                    return h('span', {
                      key: e.id,
                      className: 'agyinf-dot',
                      'data-passed': i <= displayedIndex ? '1' : '0',
                      'data-hovered': i === hoveredDot ? '1' : '0',
                      style: { left: 'calc(' + KNOB_RADIUS + 'px + ' + tick + ' * (100% - ' + KNOB_SIZE + 'px))' },
                    });
                  }),
                ),
                h('div', {
                  className: 'agyinf-knob',
                  title: displayedPersistent ? T('pane.exitTooltip') : undefined,
                },
                  h(InfinityGlyph, { className: 'agyinf-knob-inf' }),
                ),
                h('canvas', { ref: burstCanvasRef, className: 'agyinf-burst-canvas', 'aria-hidden': 'true' }),
              ),
              h('div', { className: 'agyinf-barrier-slot', 'aria-hidden': 'true' }),
              h('button', {
                type: 'button',
                className: 'agyinf-inf-btn',
                'aria-label': isConfirming ? T('pane.persistentConfirmAria') : T('pane.persistentAria'),
                'aria-pressed': displayedPersistent ? true : (isConfirming ? 'mixed' : false),
                'data-confirm': isConfirming ? '1' : '0',
                title: displayedPersistent ? T('pane.exitTooltip') : (isConfirming ? T('persistent.confirmTitle') : T('persistent.idleTitle')),
                disabled: disabled || !persistentEnabled,
                style: {
                  '--agyinf-charge': String(Math.round(chargeVal * 1000) / 1000),
                  '--agyinf-inf-shift': (isRepelling ? barrier.infShiftPx : 0) + 'px',
                },
                onPointerDown: () => setInputMod('pointer'),
                onKeyDown: (ev) => {
                  setInputMod('keyboard');
                  if (ev.key === 'Escape' && confirmPending) { ev.preventDefault(); ev.stopPropagation(); clearConfirm(); }
                },
                onBlur: () => { setInputMod('pointer'); },
                onClick: (ev) => {
                  ev.stopPropagation();
                  if (!persistentEnabled) return;
                  if (armed) void deactivatePersistent(true);
                  else if (confirmPending) void activatePersistent(true);
                  else armConfirm('click');
                },
              },
                h('svg', { className: 'agyinf-inf-ring', viewBox: '0 0 34 34', 'aria-hidden': 'true' },
                  h('circle', { cx: 17, cy: 17, r: 15.5 }),
                ),
                h(InfinityGlyph, { className: 'agyinf-inf-glyph' }),
              ),
            )
          : h('div', { className: 'agyinf-fixed-note' },
              h('span', null, T('pane.empty')),
              persistentEnabled
                ? h('button', {
                    type: 'button',
                    className: 'agyinf-fixed-inf',
                    'aria-pressed': displayedPersistent ? true : (isConfirming ? 'mixed' : false),
                    'data-confirm': isConfirming ? '1' : '0',
                    disabled,
                    onClick: () => {
                      if (armed) void deactivatePersistent(true);
                      else if (confirmPending) void activatePersistent(true);
                      else armConfirm('click');
                    },
                  },
                    h(InfinityGlyph, {}),
                    h('span', null, isConfirming ? T('pane.fixedConfirm') : T('pane.fixedToggle')),
                  )
                : null,
            ),
        message ? h('p', { className: 'agyinf-msg', 'data-tone': message.tone, role: 'status' }, message.text) : null,
      );
    }

    function Switch({ checked, disabled, label, onChange }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        className: 'agyinf-switch',
        'aria-checked': Boolean(checked),
        'aria-label': label,
        disabled: Boolean(disabled),
        onClick: () => { if (!disabled) onChange(!checked); },
      });
    }

    function Segmented({ value, options, label, disabled, onChange }) {
      return h('div', { className: 'agyinf-seg', role: 'group', 'aria-label': label },
        options.map(opt => h('button', {
          key: String(opt.value),
          type: 'button',
          className: 'agyinf-seg-btn',
          'aria-pressed': String(value) === String(opt.value),
          disabled: Boolean(disabled),
          onClick: () => { if (!disabled && String(value) !== String(opt.value)) onChange(opt.value); },
        }, opt.label)),
      );
    }

    function SettingsRow({ label, hint, control }) {
      return h('div', { className: 'agyinf-row' },
        h('div', { className: 'agyinf-row-text' },
          h('span', { className: 'agyinf-row-label' }, label),
          hint ? h('span', { className: 'agyinf-row-hint' }, hint) : null,
        ),
        control,
      );
    }

    /* ── 4. Settings Section (Narrow-Width-Safe Strategy + Session Goal Anchor Previews) ── */
    function InfinitySettings({ store }) {
      const snap = useStoreSnapshot(store);
      const lang = useResolvedLang(store);
      const dict = makeDict(lang);
      const T = useCallback((key, vars) => translate(dict, key, vars), [dict]);
      const dark = useThemeDark();
      const cfg = snap.config;
      const [savedAt, setSavedAt] = useState(0);
      const [error, setError] = useState(null);
      const [confirmReset, setConfirmReset] = useState(false);
      const resetTimerRef = useRef(null);
      const refresh = store.refresh;

      useEffect(() => { void refresh(); }, [refresh]);
      useEffect(() => { if (!error) return () => {}; const id = setTimeout(() => setError(null), 4000); return () => clearTimeout(id); }, [error]);
      useEffect(() => () => { if (resetTimerRef.current) clearTimeout(resetTimerRef.current); }, []);

      const patch = useCallback(async (p) => {
        const res = await store.update(p);
        if (res.ok) { setSavedAt(Date.now()); setError(null); }
        else setError(T('settings.failed', { message: res.error }));
      }, [store, T]);

      const sessionAction = useCallback(async (action, sessionId) => {
        const res = await store.sessionAction(action, sessionId);
        if (!res.ok) setError(T('settings.failed', { message: res.error }));
      }, [store, T]);

      if (!cfg) {
        return h('section', { className: 'agyinf-settings', 'data-theme': dark ? 'dark' : 'light', 'data-agyinf-settings': 'true' },
          h('h2', null, T('settings.title')),
          h('p', { className: 'agyinf-settings-intro' }, snap.status === 'error' ? String(snap.error || '') : '…'),
        );
      }

      const stats = snap.persistentStats || { sessions: [], activeSessions: 0, totalRounds: 0 };
      const sessions = Array.isArray(stats.sessions) ? stats.sessions : [];
      const strategyHintKey = cfg.persistentStrategy === 'strict-verify'
        ? 'settings.strategyHint.strictVerify'
        : (cfg.persistentStrategy === 'ui-polish' ? 'settings.strategyHint.uiPolish' : 'settings.strategyHint.recursive');

      return h('section', {
        className: 'agyinf-settings',
        'data-theme': dark ? 'dark' : 'light',
        'data-agyinf-settings': 'true',
        'aria-label': T('settings.title'),
      },
        h('div', null,
          h('h2', null, T('settings.title')),
          h('p', { className: 'agyinf-settings-intro' }, T('settings.intro')),
        ),
        error ? h('p', { className: 'agyinf-msg', 'data-tone': 'error', role: 'alert', style: { textAlign: 'left' } }, error) : null,
        h('div', { className: 'agyinf-card' },
          h(SettingsRow, {
            label: T('settings.enabled'), hint: T('settings.enabledHint'),
            control: h(Switch, { checked: Boolean(cfg.enabled), label: T('settings.enabled'), onChange: v => void patch({ enabled: v }) }),
          }),
          h(SettingsRow, {
            label: T('settings.persistentEnabled'), hint: T('settings.persistentEnabledHint'),
            control: h(Switch, { checked: Boolean(cfg.enablePersistentMode), disabled: !cfg.enabled, label: T('settings.persistentEnabled'), onChange: v => void patch({ enablePersistentMode: v }) }),
          }),
          h(SettingsRow, {
            label: T('settings.persistentMode'), hint: T('settings.persistentModeHint'),
            control: h(Switch, { checked: Boolean(cfg.persistentMode), disabled: !cfg.enabled || !cfg.enablePersistentMode, label: T('settings.persistentMode'), onChange: v => void patch({ persistentMode: v }) }),
          }),
          h(SettingsRow, {
            label: T('settings.strategy'), hint: T(strategyHintKey),
            control: h(Segmented, {
              label: T('settings.strategy'),
              value: cfg.persistentStrategy,
              disabled: !cfg.enabled,
              options: [
                { value: 'recursive', label: T('settings.strategy.recursive') },
                { value: 'strict-verify', label: T('settings.strategy.strictVerify') },
                { value: 'ui-polish', label: T('settings.strategy.uiPolish') },
              ],
              onChange: v => void patch({ persistentStrategy: v }),
            }),
          }),
          h(SettingsRow, {
            label: T('settings.maxRounds'),
            control: h(Segmented, {
              label: T('settings.maxRounds'),
              value: String(cfg.persistentMaxRounds || 0),
              disabled: !cfg.enabled,
              options: [
                { value: '0', label: T('settings.rounds.unlimited') },
                { value: '5', label: '5' },
                { value: '15', label: '15' },
                { value: '30', label: '30' },
              ],
              onChange: v => void patch({ persistentMaxRounds: Number(v) || 0 }),
            }),
          }),
          h(SettingsRow, {
            label: T('settings.motion'),
            control: h(Segmented, {
              label: T('settings.motion'),
              value: cfg.motion,
              disabled: !cfg.enabled,
              options: [
                { value: 'full', label: T('settings.motion.full') },
                { value: 'fast', label: T('settings.motion.fast') },
                { value: 'quick', label: T('settings.motion.quick') },
              ],
              onChange: v => void patch({ motion: v }),
            }),
          }),
          h(SettingsRow, {
            label: T('settings.language'),
            control: h(Segmented, {
              label: T('settings.language'),
              value: cfg.language,
              options: [
                { value: 'auto', label: T('settings.language.auto') },
                { value: 'zh-CN', label: T('settings.language.zh') },
                { value: 'en', label: T('settings.language.en') },
              ],
              onChange: v => void patch({ language: v }),
            }),
          }),
        ),
        h('div', null,
          h('p', { className: 'agyinf-section-title' }, T('settings.sessions') + (stats.activeSessions ? ' · ' + T('settings.rounds', { rounds: stats.totalRounds }) : '')),
          h('div', { className: 'agyinf-card' },
            sessions.length === 0
              ? h('p', { className: 'agyinf-msg', style: { padding: '12px 0', textAlign: 'left' } }, T('settings.sessionsEmpty'))
              : sessions.map(s => {
                const goalText = typeof s.initialGoal === 'string' && s.initialGoal.trim() ? s.initialGoal.trim() : '';
                const noteText = typeof s.latestUserNote === 'string' && s.latestUserNote.trim() ? s.latestUserNote.trim() : '';
                const canResume = Boolean(s.paused) || (Boolean(s.haltedReason) && s.haltedReason !== 'max_rounds' && !s.cancelled);
                return h('div', { key: s.id, className: 'agyinf-session' },
                  h('div', { className: 'agyinf-session-meta' },
                    h('span', { className: 'agyinf-session-id', title: s.id }, s.displayId || s.id),
                    goalText ? h('span', { className: 'agyinf-session-goal', title: noteText ? goalText + ' / ' + noteText : goalText }, T('settings.goalPrefix') + goalText) : null,
                    h('span', { className: 'agyinf-session-sub' }, T('settings.' + (s.status || 'idle')) + ' · ' + T('settings.rounds', { rounds: s.rounds || 0 }) + (s.lastStopReason ? ' · ' + s.lastStopReason : '')),
                  ),
                  h('div', { className: 'agyinf-session-actions' },
                    canResume
                      ? h('button', { type: 'button', className: 'agyinf-btn', onClick: () => void sessionAction('resume', s.id) }, T('settings.resume'))
                      : h('button', { type: 'button', className: 'agyinf-btn', disabled: s.cancelled || Boolean(s.haltedReason), onClick: () => void sessionAction('pause', s.id) }, T('settings.pause')),
                    h('button', { type: 'button', className: 'agyinf-btn', onClick: () => void sessionAction('reset', s.id) }, T('settings.reset')),
                  ),
                );
              }),
            sessions.length > 0 ? h('div', { className: 'agyinf-row', style: { justifyContent: 'flex-end' } },
              h('button', { type: 'button', className: 'agyinf-btn', onClick: () => void sessionAction('clear-inactive') }, T('settings.clearInactive')),
            ) : null,
          ),
        ),
        h('div', { className: 'agyinf-card', style: { padding: '12px 16px' } },
          h('p', { className: 'agyinf-section-title' }, T('settings.security')),
          h('p', { className: 'agyinf-row-hint' }, T('settings.securityText')),
        ),
        h('div', { className: 'agyinf-footer' },
          h('button', {
            type: 'button',
            className: 'agyinf-btn',
            'data-tone': confirmReset ? 'danger' : undefined,
            onClick: () => {
              if (!confirmReset) {
                setConfirmReset(true);
                if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
                resetTimerRef.current = setTimeout(() => { resetTimerRef.current = null; setConfirmReset(false); }, 3500);
                return;
              }
              if (resetTimerRef.current) { clearTimeout(resetTimerRef.current); resetTimerRef.current = null; }
              setConfirmReset(false);
              void patch({ reset: true });
            },
          }, confirmReset ? T('settings.resetConfirm') : T('settings.resetAll')),
          h('span', { className: 'agyinf-row-hint', role: 'status' }, error ? '' : (savedAt ? T('settings.saved') : '')),
        ),
      );
    }

    function registerSlots(ctx, store) {
      try {
        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right',
          id: 'agy-infinity',
          order: 40,
          locale: NS,
          inject: () => ({ store }),
        }, InfinityToggle));
      } catch (err) {
        try { ctx.logger?.warn?.('[agy-infinity] input.right slot registration failed', err?.message || err); } catch (_e) {}
      }

      try {
        ctx.slots.inject('conversation.input.model.options', () => ctx.slots.register({
          name: 'conversation.input.model.options',
          id: 'agy-infinity',
          order: 40,
          locale: NS,
          inject: () => ({ store }),
        }, ModelMenuRows));
      } catch (err) {
        try { ctx.logger?.warn?.('[agy-infinity] model options slot registration failed', err?.message || err); } catch (_e) {}
      }

      ctx.inject(['modelDirectories'], (scope) => {
        try {
          scope.slots.inject('conversation.input.model.pane', () => scope.slots.register({
            name: 'conversation.input.model.pane',
            key: SLIDER_KEY,
            locale: NS,
            inject: (sessionId) => ({
              store,
              getDirectory: () => scope.modelDirectories.directoryFor(sessionId).store,
              selectEffort: (selection) => scope.modelDirectories.directoryFor(sessionId).select(selection),
            }),
          }, EffortSliderPane));
        } catch (err) {
          try { ctx.logger?.warn?.('[agy-infinity] model pane slot registration failed', err?.message || err); } catch (_e) {}
        }
      });

      try {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'agy-infinity',
          order: 60,
          locale: NS,
          label: () => 'Codex Slider ∞',
          inject: () => ({ store }),
        }, InfinitySettings));
      } catch (err) {
        try { ctx.logger?.warn?.('[agy-infinity] settings.section slot registration failed', err?.message || err); } catch (_e) {}
      }
    }

    return {
      name: 'agy-infinity-client',
      inject: ['slots', 'connection', 'locale'],
      // Exposed strictly for unit verification without global mutation.
      __internals: {
        evaluatePersistentBarrier,
        INFINITY_SVG_VIEWBOX,
        INFINITY_SVG_PATH,
        INFINITY_BTN_SIZE,
        BARRIER_SLOT_WIDTH,
        CONFIRM_TIMEOUT_MS,
        NEBULA_CLOUDS,
        STAR_SEEDS,
        STYLES,
      },
      apply(ctx) {
        ctx.effect(() => installStyles(), 'agy-infinity: styles');
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'agy-infinity: locale');
        const store = createStore(ctx);
        ctx.effect(() => {
          const dispose = ctx.on('connection/reset', () => { void store.refresh(); });
          void store.refresh();
          return dispose;
        }, 'agy-infinity: state sync');
        registerSlots(ctx, store);
      },
    };
  },
});
