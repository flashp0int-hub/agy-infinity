import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const sliderSrc = readFileSync(join(__dirname, '..', 'src', 'codex-effort-slider.js'), 'utf8');
const sandbox = { console, setTimeout, clearTimeout, queueMicrotask, KeyboardEvent: class KeyboardEvent { constructor(type, init) { Object.assign(this, init, { type }); } } };
sandbox.globalThis = sandbox;
vm.runInNewContext(sliderSrc, sandbox, { filename: 'codex-effort-slider.js' });
const slider = sandbox.__ptmodCodexEffortSliderModule;

/* ── Minimal Deterministic DOM Harness (Zero External Dependencies) ──────── */
class FakeStyle {
  constructor() { this._m = new Map(); }
  setProperty(k, v) { if (v === '' || v == null) this._m.delete(k); else this._m.set(k, String(v)); }
  removeProperty(k) { this._m.delete(k); }
  getPropertyValue(k) { return this._m.get(k) || ''; }
}
function createStyleProxy() {
  const st = new FakeStyle();
  return new Proxy(st, {
    get(target, prop) {
      if (prop in target) return typeof target[prop] === 'function' ? target[prop].bind(target) : target[prop];
      return target._m.get(String(prop)) || '';
    },
    set(target, prop, val) {
      target.setProperty(String(prop), val);
      return true;
    },
  });
}

class FakeNode {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase();
    this.nodeType = tag === '#TEXT' ? 3 : 1;
    this.ownerDocument = doc;
    this.parentNode = null;
    this.childNodes = [];
    this.attributes = new Map();
    this.style = createStyleProxy();
    this._listeners = new Map();
    this._text = tag === '#TEXT' ? '' : null;
    this.disabled = false;
    this.rect = { left: 200, top: 640, right: 360, bottom: 670, width: 160, height: 30 };
    this.offsetWidth = 160;
    this.offsetHeight = 30;
    this.clientWidth = 228;
    this.width = 0;
    this.height = 0;
  }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get firstChild() { return this.childNodes[0] || null; }
  get isConnected() {
    let cur = this;
    while (cur) {
      if (cur === this.ownerDocument.documentElement) return true;
      cur = cur.parentNode;
    }
    return false;
  }
  get id() { return this.attributes.get('id') || ''; }
  set id(v) { this.attributes.set('id', String(v)); }
  get className() { return this.attributes.get('class') || ''; }
  set className(v) { this.attributes.set('class', String(v)); }
  get classList() {
    const self = this;
    const list = () => (self.className.trim() ? self.className.trim().split(/\s+/) : []);
    return {
      contains: c => list().includes(c),
      add: (...cs) => { self.className = [...new Set([...list(), ...cs])].join(' '); },
      remove: (...cs) => { self.className = list().filter(x => !cs.includes(x)).join(' '); },
    };
  }
  get textContent() {
    if (this.nodeType === 3) return this._text;
    return this.childNodes.map(n => n.textContent).join('');
  }
  set textContent(v) {
    if (this.nodeType === 3) { this._text = String(v); return; }
    this.childNodes = [];
    if (v !== '' && v != null) {
      const tn = new FakeNode('#TEXT', this.ownerDocument);
      tn._text = String(v);
      tn.parentNode = this;
      this.childNodes.push(tn);
    }
  }
  setAttribute(k, v) { this.attributes.set(String(k), String(v)); }
  getAttribute(k) { return this.attributes.has(String(k)) ? this.attributes.get(String(k)) : null; }
  hasAttribute(k) { return this.attributes.has(String(k)); }
  removeAttribute(k) { this.attributes.delete(String(k)); }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  removeChild(child) {
    const idx = this.childNodes.indexOf(child);
    if (idx >= 0) { this.childNodes.splice(idx, 1); child.parentNode = null; }
    return child;
  }
  contains(node) {
    let cur = node;
    while (cur) { if (cur === this) return true; cur = cur.parentNode; }
    return false;
  }
  focus() { this.ownerDocument.activeElement = this; }
  getBoundingClientRect() { return this.rect; }
  getContext() {
    return {
      clearRect() {}, save() {}, restore() {}, beginPath() {}, moveTo() {},
      quadraticCurveTo() {}, closePath() {}, fill() {}, arc() {}, fillStyle: '',
    };
  }
  addEventListener(type, fn, capture = false) {
    const key = `${type}:${Boolean(capture)}`;
    if (!this._listeners.has(key)) this._listeners.set(key, new Set());
    this._listeners.get(key).add(fn);
  }
  removeEventListener(type, fn, capture = false) {
    const key = `${type}:${Boolean(capture)}`;
    this._listeners.get(key)?.delete(fn);
  }
  dispatchEvent(ev) {
    ev.target = ev.target || this;
    ev.preventDefault = ev.preventDefault || (() => { ev.defaultPrevented = true; });
    ev.stopPropagation = ev.stopPropagation || (() => { ev.propagationStopped = true; });
    ev.stopImmediatePropagation = ev.stopImmediatePropagation || (() => { ev.immediateStopped = true; ev.propagationStopped = true; });
    const chain = [];
    let cur = this;
    while (cur) { chain.unshift(cur); cur = cur.parentNode; }
    chain.unshift(this.ownerDocument);
    for (const node of chain) {
      const cSet = node._listeners.get(`${ev.type}:true`);
      if (cSet) {
        for (const fn of [...cSet]) {
          ev.currentTarget = node;
          fn(ev);
          if (ev.immediateStopped) return !ev.defaultPrevented;
        }
      }
      if (ev.propagationStopped) return !ev.defaultPrevented;
    }
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      const node = chain[i];
      const bSet = node._listeners.get(`${ev.type}:false`);
      if (bSet) {
        for (const fn of [...bSet]) {
          ev.currentTarget = node;
          fn(ev);
          if (ev.immediateStopped) return !ev.defaultPrevented;
        }
      }
      if (ev.propagationStopped || !ev.bubbles) break;
    }
    return !ev.defaultPrevented;
  }
  matches(sel) {
    return sel.split(',').some(part => matchSimpleSelector(this, part.trim()));
  }
  closest(sel) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (cur.matches(sel)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = node => {
      for (const ch of node.children) {
        if (ch.matches(sel)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) {
    if (sel.startsWith(':scope > ')) {
      const sub = sel.slice(9).trim();
      return this.children.find(ch => ch.matches(sub)) || null;
    }
    return this.querySelectorAll(sel)[0] || null;
  }
}

function matchSimpleSelector(node, sel) {
  if (!sel) return false;
  if (sel.startsWith(':scope > ')) return matchSimpleSelector(node, sel.slice(9).trim());
  const parts = sel.split(/\s+/);
  const leaf = parts[parts.length - 1];
  if (!matchSingle(node, leaf)) return false;
  if (parts.length === 1) return true;
  let cur = node.parentNode;
  let idx = parts.length - 2;
  while (cur && idx >= 0) {
    if (matchSingle(cur, parts[idx])) idx -= 1;
    cur = cur.parentNode;
  }
  return idx < 0;
}

function matchSingle(node, raw) {
  let s = raw.replace(/:not\([^)]*\)/g, '');
  const tagM = /^([a-zA-Z0-9_-]+)/.exec(s);
  if (tagM) {
    if (node.tagName !== tagM[1].toUpperCase()) return false;
    s = s.slice(tagM[0].length);
  }
  const classMatches = [...s.matchAll(/\.([a-zA-Z0-9_-]+)/g)];
  for (const m of classMatches) if (!node.classList.contains(m[1])) return false;
  const attrMatches = [...s.matchAll(/\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g)];
  for (const m of attrMatches) {
    if (!node.hasAttribute(m[1])) return false;
    const expected = m[2] ?? m[3] ?? m[4];
    if (expected !== undefined && node.getAttribute(m[1]) !== expected) return false;
  }
  return true;
}

function createMockEnv({ disabledXHigh = false, navLang = 'zh-CN' } = {}) {
  const doc = {
    hidden: false,
    activeElement: null,
    _listeners: new Map(),
    createElement(tag) { return new FakeNode(tag, doc); },
    createElementNS(_ns, tag) { return new FakeNode(tag, doc); },
    addEventListener(type, fn, capture = false) {
      const k = `${type}:${Boolean(capture)}`;
      if (!doc._listeners.has(k)) doc._listeners.set(k, new Set());
      doc._listeners.get(k).add(fn);
    },
    removeEventListener(type, fn, capture = false) {
      doc._listeners.get(`${type}:${Boolean(capture)}`)?.delete(fn);
    },
    getElementById(id) {
      return doc.documentElement.querySelectorAll(`[id="${id}"]`)[0] || null;
    },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
  };
  doc.documentElement = new FakeNode('html', doc);
  doc.head = new FakeNode('head', doc);
  doc.body = new FakeNode('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const storage = new Map();
  const bridgeMessages = [];
  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    navigator: { language: navLang },
    performance: { now: () => Date.now() },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    removeEventListener() {},
    __ptmodCodexSliderBridge(raw) {
      bridgeMessages.push(JSON.parse(raw));
    },
  };

  const makeOpt = (base, eff, extra = {}) => ({
    label: eff ? `${base} (${eff})` : base,
    value: `${base.toLowerCase().replace(/\s+/g, '-')}-${eff || 'fixed'}`,
    ...extra,
  });
  const neonMap = new Map([
    ['low', makeOpt('Gemini Neon', 'Low')],
    ['medium', makeOpt('Gemini Neon', 'Medium')],
    ['high', makeOpt('Gemini Neon', 'High', { isDefault: true })],
    ['xhigh', makeOpt('Gemini Neon', 'XHigh', { tagTitle: 'New', disabled: disabledXHigh })],
  ]);
  const carbonMap = new Map([
    ['low', makeOpt('Gemini Carbon', 'Low')],
    ['medium', makeOpt('Gemini Carbon', 'Medium', { isDefault: true })],
    ['high', makeOpt('Gemini Carbon', 'High')],
  ]);
  const gptOss = makeOpt('GPT-OSS 120B (Medium)', null, { tagTitle: 'Notice', tagDescription: 'Fixed reasoning effort' });

  const effortIndex = new Map([
    ['Gemini Neon', neonMap],
    ['Gemini Carbon', carbonMap],
  ]);
  const selectedCalls = [];
  const provider = {
    effortIndex,
    groups: [
      { options: [neonMap.get('high'), carbonMap.get('medium'), gptOss] },
    ],
    customModels: [],
    selectedModel: neonMap.get('high'),
    bestOfNConfig: { isBestOfNEnabled: false },
    isModelListLoading: false,
    setSelectedModel(opt) {
      selectedCalls.push(opt);
      provider.selectedModel = opt;
    },
  };
  const outerSetter = opt => {
    selectedCalls.push({ viaOuter: true, opt });
    provider.selectedModel = opt;
  };

  const trigger = doc.createElement('button');
  trigger.setAttribute('data-testid', 'model-selector-trigger');
  const outerSpan = doc.createElement('span');
  const textNode = new FakeNode('#TEXT', doc);
  textNode._text = 'Gemini Neon ';
  const effSpan = doc.createElement('span');
  effSpan.className = 'opacity-70';
  effSpan.textContent = 'High';
  outerSpan.appendChild(textNode);
  outerSpan.appendChild(effSpan);
  trigger.appendChild(outerSpan);
  trigger['__reactFiber$mock'] = {
    memoizedProps: {},
    return: {
      memoizedProps: { value: provider },
      return: {
        memoizedProps: { setSelectedModel: outerSetter, setIsOpen() {} },
        return: null,
      },
    },
  };
  doc.body.appendChild(trigger);

  return { doc, win, trigger, outerSpan, textNode, effSpan, provider, selectedCalls, bridgeMessages, neonMap, carbonMap };
}

/* ── Unit & Physics Tests ────────────────────────────────────────────────── */
test('detentTargetIndex enforces 1/3 hysteresis without boundary jitter', () => {
  assert.equal(slider.detentTargetIndex(0.30, 0, 4), 0);
  assert.equal(slider.detentTargetIndex(0.35, 0, 4), 1);
  assert.equal(slider.detentTargetIndex(0.45, 1, 4), 1);
  assert.equal(slider.detentTargetIndex(0.30, 1, 4), 0);
});

test('motionStep converges smoothly without overshoot across all presets', () => {
  const m = { x: 0, v: 0, a: 0, target: 1 };
  const p = { K: 22, A: 145, k: 42, amax: 260, vmax: 6.5, epsX: 0.0014, epsV: 0.018 };
  for (let i = 0; i < 120; i += 1) {
    slider.motionStep(m, 0.016, p);
    assert.ok(m.x >= 0 && m.x <= 1, `Overshoot detected: ${m.x}`);
  }
  assert.equal(m.x, 1);
  assert.equal(m.v, 0);
});

test('auroraEnergyFor keeps Low/Medium/High blue and blooms only into Top Tier (Extra)', () => {
  const four = [{ id: 'low' }, { id: 'medium' }, { id: 'high' }, { id: 'xhigh' }];
  assert.equal(slider.auroraEnergyFor(0, four), 0);
  assert.equal(slider.auroraEnergyFor(1 / 3, four), 0);
  assert.equal(slider.auroraEnergyFor(2 / 3, four), 0);
  assert.ok(slider.auroraEnergyFor(0.85, four) > 0 && slider.auroraEnergyFor(0.85, four) < 1);
  assert.equal(slider.auroraEnergyFor(1, four), 1);
});

test('defaultEffortIndexFor & highestEnabledIndexFor skip disabled stops safely', () => {
  const four = [{ id: 'low' }, { id: 'medium' }, { id: 'high' }, { id: 'xhigh', disabled: true }];
  assert.equal(slider.defaultEffortIndexFor(four, ''), 1);
  assert.equal(slider.defaultEffortIndexFor(four, 'high'), 2);
  assert.equal(slider.highestEnabledIndexFor(four), 2);
});

test('navigator.language auto-detection works without hardcoded en override', () => {
  const env = createMockEnv({ navLang: 'zh-CN' });
  const ctrl = slider.createController({ doc: env.doc, win: env.win });
  ctrl.start();
  env.trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
  assert.equal(env.trigger.getAttribute('data-ptmod-ces-open-label'), '选择强度');
  ctrl.dispose();
});

/* ── End-to-End Interactive Controller Tests ─────────────────────────────── */
test('full Codex flow: open slider -> switch to Select model -> pick model -> auto-morph back -> slide to top', () => {
  const { doc, win, trigger, selectedCalls } = createMockEnv();
  const ctrl = slider.createController({ doc, win });
  ctrl.start();

  trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
  assert.equal(ctrl.getState().isOpen, true);
  assert.equal(ctrl.getState().pane, 'effort');
  assert.equal(trigger.getAttribute('data-ptmod-ces-selecting'), '1');

  const headerBtn = doc.querySelector('.ptmod-ces-header-btn');
  headerBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(ctrl.getState().pane, 'models');
  assert.equal(trigger.getAttribute('data-ptmod-ces-selecting'), '0');

  const rows = doc.querySelectorAll('.ptmod-ces-model-row');
  assert.equal(rows.length, 3);
  const carbonRow = rows.find(r => r.textContent.includes('Gemini Carbon'));
  assert.ok(carbonRow);
  carbonRow.dispatchEvent({ type: 'click', bubbles: true });

  assert.equal(selectedCalls.length, 1);
  assert.equal(selectedCalls[0].viaOuter, true);
  assert.equal(selectedCalls[0].opt.label, 'Gemini Carbon (Medium)');
  assert.equal(ctrl.getState().isOpen, true);
  assert.equal(ctrl.getState().pane, 'effort');
  assert.equal(ctrl.getState().activeModel, 'Gemini Carbon');

  const rail = doc.querySelector('.ptmod-ces-rail');
  rail.dispatchEvent({ type: 'keydown', key: 'ArrowRight', bubbles: true });
  assert.equal(ctrl.getState().activeEffort, 'high');
  assert.equal(ctrl.getState().showingWarning, true);

  // Escape from models returns to effort, second Escape closes popover
  headerBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(ctrl.getState().pane, 'models');
  doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
  assert.equal(ctrl.getState().pane, 'effort');
  doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
  assert.equal(ctrl.getState().isOpen, false);

  ctrl.dispose();
  assert.equal(doc.querySelector('.ptmod-ces-portal'), null);
  assert.equal(doc.getElementById('ptmod-ces-styles'), null);
  assert.equal(trigger.hasAttribute('data-ptmod-ces-open'), false);
});

test('Persistent Mode (∞): click ∞ requires 2-step confirmation, elevates to highest native effort, merges rail, marks trigger without mutating React text, and syncs bridge', () => {
  const { doc, win, trigger, effSpan, selectedCalls, bridgeMessages } = createMockEnv();
  const ctrl = slider.createController({ doc, win });
  ctrl.start();

  trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
  const portal = doc.querySelector('.ptmod-ces-portal');
  const infBtn = doc.querySelector('[data-testid="ptmod-ces-persistent-btn"]');
  assert.ok(infBtn);
  assert.ok(doc.querySelector('.ptmod-ces-barrier-slot'), 'Clean negative-space isolation slot must exist between max effort and ∞');
  assert.equal(doc.querySelector('.ptmod-ces-barrier'), null, 'Must not draw a literal divider line between rail and ∞');
  assert.equal(portal.getAttribute('data-persistent'), '0');

  // First click on ∞ enters calm inline confirmation state without immediately activating Persistent Mode
  infBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(ctrl.getState().persistentMode, false, 'Single click on ∞ must require confirmation first');
  assert.equal(ctrl.getState().persistentConfirmPending, true);
  assert.equal(portal.getAttribute('data-persistent-confirm'), '1');
  assert.equal(infBtn.getAttribute('aria-pressed'), 'mixed');

  // Escape cancels pending confirmation without closing popover
  doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
  assert.equal(ctrl.getState().isOpen, true);
  assert.equal(ctrl.getState().persistentConfirmPending, false);
  assert.equal(portal.getAttribute('data-persistent-confirm'), '0');

  // Boundary Home / ArrowLeft at index 0 also clears pending confirmation UI immediately without leaving stale prompt
  const railEarly = doc.querySelector('.ptmod-ces-rail');
  railEarly.dispatchEvent({ type: 'keydown', key: 'Home', bubbles: true });
  assert.equal(ctrl.getState().activeEffort, 'low');
  infBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(portal.getAttribute('data-persistent-confirm'), '1');
  railEarly.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', bubbles: true });
  assert.equal(ctrl.getState().persistentConfirmPending, false);
  assert.equal(portal.getAttribute('data-persistent-confirm'), '0');
  infBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(portal.getAttribute('data-persistent-confirm'), '1');
  railEarly.dispatchEvent({ type: 'keydown', key: 'Home', bubbles: true });
  assert.equal(ctrl.getState().persistentConfirmPending, false);
  assert.equal(portal.getAttribute('data-persistent-confirm'), '0');

  // Two clicks on ∞ confirm and activate Persistent Mode + select XHigh natively
  infBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(ctrl.getState().persistentConfirmPending, true);
  infBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(ctrl.getState().persistentMode, true);
  assert.equal(ctrl.getState().persistentConfirmPending, false);
  assert.equal(ctrl.getState().activeEffort, 'xhigh');
  assert.equal(portal.getAttribute('data-persistent'), '1');
  assert.equal(ctrl.getState().showingPersistentWarning, true);

  // Native Antigravity model setter called with XHigh (highest real native tier!)
  assert.equal(selectedCalls[selectedCalls.length - 1].opt.label, 'Gemini Neon (XHigh)');

  // React text node inside effSpan MUST stay untouched; only CSS badge attributes applied
  assert.equal(effSpan.textContent, 'High');
  assert.equal(effSpan.getAttribute('data-ptmod-ces-effort-badge'), 'persistent');
  assert.equal(effSpan.getAttribute('data-ptmod-ces-persistent-label'), '∞ 持续');

  // Sidecar bridge received persistentMode: true
  const saveMsg = bridgeMessages.find(m => m.action === 'saveSettings' && m.payload.persistentMode === true);
  assert.ok(saveMsg, 'Bridge must persist persistentMode: true for hooks.json');

  // Keyboard ArrowLeft exits Persistent back to highest native stop immediately
  const rail = doc.querySelector('.ptmod-ces-rail');
  rail.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', bubbles: true });
  assert.equal(ctrl.getState().persistentMode, false);
  assert.equal(portal.getAttribute('data-persistent'), '0');
  assert.equal(ctrl.getState().activeEffort, 'xhigh');

  // Keyboard ArrowRight from highest native stop enters confirmation first; second press (or Enter) confirms Persistent Mode
  rail.dispatchEvent({ type: 'keydown', key: 'ArrowRight', bubbles: true });
  assert.equal(ctrl.getState().persistentMode, false);
  assert.equal(ctrl.getState().persistentConfirmPending, true);
  rail.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true });
  assert.equal(ctrl.getState().persistentMode, true);
  assert.equal(portal.getAttribute('data-persistent'), '1');

  // Reset button clears Persistent Mode AND resets to model default (High)
  const resetBtn = doc.querySelector('.ptmod-ces-tool-right');
  assert.equal(resetBtn.disabled, false);
  resetBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(ctrl.getState().persistentMode, false);
  assert.equal(ctrl.getState().activeEffort, 'high');

  ctrl.dispose();
  assert.equal(effSpan.hasAttribute('data-ptmod-ces-effort-badge'), false);
  assert.equal(effSpan.hasAttribute('data-ptmod-ces-persistent-label'), false);
});

test('Persistent Mode (∞) isolation barrier: repels first & springs back on early release, snaps only past threshold, and wheel never crosses barrier', () => {
  // 1. Pure repulsion-then-snap physics curve verification
  const normal = slider.evaluatePersistentBarrier(2, false, { snapThresholdPx: 44 });
  assert.equal(normal.state, 'normal');
  assert.equal(normal.snapped, false);
  assert.equal(normal.knobOffsetPx, 0);

  // Early push past max stop -> true repulsion (negative backward knob pushback + positive ∞ button shift)
  const earlyRepel = slider.evaluatePersistentBarrier(14, false, { snapThresholdPx: 44 });
  assert.equal(earlyRepel.state, 'repel');
  assert.equal(earlyRepel.snapped, false);
  assert.ok(earlyRepel.knobOffsetPx < 0, `Expected backward repulsion pushback, got ${earlyRepel.knobOffsetPx}`);
  assert.ok(earlyRepel.infShiftPx > 0, `Expected ∞ button outward repulsion nudge, got ${earlyRepel.infShiftPx}`);
  assert.ok(earlyRepel.tension > 0 && earlyRepel.tension < 0.5);

  // Deep push near threshold -> heavy yield creep before snap
  const deepRepel = slider.evaluatePersistentBarrier(38, false, { snapThresholdPx: 44 });
  assert.equal(deepRepel.state, 'repel');
  assert.equal(deepRepel.snapped, false);
  assert.ok(deepRepel.knobOffsetPx > 0 && deepRepel.knobOffsetPx <= 7.5);
  assert.ok(deepRepel.tension > 0.7 && deepRepel.tension < 1);

  // Breaking threshold -> magnetic snap-in + exit hysteresis
  const snapped = slider.evaluatePersistentBarrier(46, false, { snapThresholdPx: 44 });
  assert.equal(snapped.state, 'snapped');
  assert.equal(snapped.snapped, true);
  assert.equal(slider.evaluatePersistentBarrier(26, true, { snapThresholdPx: 44 }).snapped, true, 'Exit hysteresis holds against minor tremor');
  assert.equal(slider.evaluatePersistentBarrier(8, true, { snapThresholdPx: 44 }).snapped, false, 'Pulling far left cleanly releases snap');

  // 2. Interactive DOM drag test: early release in repulsion zone springs back without entering Persistent Mode
  const { doc, win, trigger, selectedCalls } = createMockEnv();
  const ctrl = slider.createController({ doc, win });
  ctrl.start();
  try {
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    const portal = doc.querySelector('.ptmod-ces-portal');
    const railWrap = doc.querySelector('.ptmod-ces-rail-wrap');
    const rail = doc.querySelector('.ptmod-ces-rail');
    // 218px rail + 12px gap + 34px ∞ orb = 264px wrap (maxCenterX = 303, exitOvershoot = 11 -> exits at clientX < 314)
    railWrap.rect = { left: 100, right: 364, top: 600, bottom: 626, width: 264, height: 26 };
    rail.rect = { left: 100, right: 318, top: 600, bottom: 626, width: 218, height: 26 };

    rail.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, clientX: 250, bubbles: true });
    // Push into repulsion zone (clientX = 325 -> overshoot = 22px < 48px): repels, does NOT snap!
    rail.dispatchEvent({ type: 'pointermove', pointerId: 1, clientX: 325, bubbles: true });
    assert.equal(portal.getAttribute('data-barrier-state'), 'repel');
    assert.equal(portal.getAttribute('data-persistent'), '0');
    assert.equal(ctrl.getState().barrierState.state, 'repel');
    assert.ok(ctrl.getState().barrierState.knobOffsetPx < 0);

    // Release inside repulsion zone -> springs back to XHigh, does NOT arm Persistent Mode!
    rail.dispatchEvent({ type: 'pointerup', pointerId: 1, clientX: 325, bubbles: true });
    assert.equal(ctrl.getState().persistentMode, false, 'Releasing in repulsion zone must NOT activate Persistent Mode');
    assert.equal(ctrl.getState().activeEffort, 'xhigh');
    assert.equal(portal.getAttribute('data-barrier-state'), 'normal');

    // Now drag past the full barrier threshold (clientX = 358 -> overshoot = 55px >= 48px): snaps & confirms on release!
    rail.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 2, clientX: 303, bubbles: true });
    rail.dispatchEvent({ type: 'pointermove', pointerId: 2, clientX: 358, bubbles: true });
    assert.equal(portal.getAttribute('data-barrier-state'), 'snapped');
    assert.equal(portal.getAttribute('data-persistent'), '1');
    assert.equal(ctrl.getState().persistentMode, false, 'Must wait for pointer release to confirm Persistent Mode');

    rail.dispatchEvent({ type: 'pointerup', pointerId: 2, clientX: 358, bubbles: true });
    assert.equal(ctrl.getState().persistentMode, true);
    assert.equal(selectedCalls[selectedCalls.length - 1].opt.label, 'Gemini Neon (XHigh)');

    // Dragging LEFT out of Persistent Mode exits cleanly without flashing rightward repulsion,
    // and reversing direction rightward in the SAME drag (even from overshoot=10px) re-engages repel & re-snaps!
    rail.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 3, clientX: 356, bubbles: true });
    rail.dispatchEvent({ type: 'pointermove', pointerId: 3, clientX: 313, bubbles: true }); // overshoot = 10px (< exitOvershoot 11px, > deadzone 4px)
    assert.equal(portal.getAttribute('data-barrier-state'), 'normal', 'Pulling left out of Persistent must NEVER flash repel state');
    assert.equal(portal.getAttribute('data-persistent'), '0');
    // Reverse direction rightward past pivot (+6px) -> repel engages again, then snap!
    rail.dispatchEvent({ type: 'pointermove', pointerId: 3, clientX: 323, bubbles: true });
    assert.equal(portal.getAttribute('data-barrier-state'), 'repel', 'Reversing rightward after left-exit must re-engage repulsion');
    rail.dispatchEvent({ type: 'pointermove', pointerId: 3, clientX: 360, bubbles: true });
    assert.equal(portal.getAttribute('data-barrier-state'), 'snapped');
    // Drag back left and release to exit cleanly
    rail.dispatchEvent({ type: 'pointermove', pointerId: 3, clientX: 300, bubbles: true });
    rail.dispatchEvent({ type: 'pointerup', pointerId: 3, clientX: 300, bubbles: true });
    assert.equal(ctrl.getState().persistentMode, false);

    // 3. Wheel scrolling at highest stop must NEVER cross isolation barrier into Persistent Mode
    rail.dispatchEvent({ type: 'wheel', deltaX: 0, deltaY: -120, deltaMode: 0, bubbles: true });
    assert.equal(ctrl.getState().persistentMode, false, 'Wheel scroll must never cross barrier into Persistent Mode');
    assert.equal(ctrl.getState().persistentConfirmPending, false);

    // 4. applyConfig reset / disable clears pending confirmation; Escape mid-drag releases capture & blocks ghost tooltip; pointer attr cleans on blur/Tab
    const infBtn = doc.querySelector('[data-testid="ptmod-ces-persistent-btn"]');
    infBtn.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(ctrl.getState().persistentConfirmPending, true);
    ctrl.applyConfig({ reset: true }, false);
    assert.equal(ctrl.getState().persistentConfirmPending, false);
    assert.equal(portal.getAttribute('data-persistent-confirm'), '0');

    let releasedId = null;
    rail.releasePointerCapture = id => { releasedId = id; };
    ctrl.activatePersistentMode(false);
    rail.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 77, clientX: 356, bubbles: true });
    doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    assert.equal(ctrl.getState().isOpen, false);
    assert.equal(releasedId, 77, 'Escape during drag must release pointer capture');
    assert.equal(trigger.hasAttribute('data-ptmod-ces-pointer'), false, 'Escape restoreFocus must clear pointer focus suppression');
    // Post-close pointermove must NOT show a ghost tooltip
    rail.dispatchEvent({ type: 'pointermove', pointerId: 77, clientX: 356, bubbles: true });
    assert.equal(doc.querySelector('.ptmod-ces-tooltip').getAttribute('data-visible'), '0');

    // Pointer-open -> blur clears data-ptmod-ces-pointer cleanly
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    assert.equal(trigger.getAttribute('data-ptmod-ces-pointer'), '1');
    trigger.dispatchEvent({ type: 'blur', bubbles: false });
    assert.equal(trigger.hasAttribute('data-ptmod-ces-pointer'), false);
  } finally {
    ctrl.dispose();
  }

  // 5. Calling activatePersistentMode() BEFORE popover was ever opened still hydrates catalog & elevates to XHigh
  const envFresh = createMockEnv();
  const ctrlFresh = slider.createController({ doc: envFresh.doc, win: envFresh.win });
  ctrlFresh.start();
  try {
    ctrlFresh.activatePersistentMode(false);
    assert.equal(ctrlFresh.getState().persistentMode, true);
    assert.equal(envFresh.selectedCalls[envFresh.selectedCalls.length - 1].opt.label, 'Gemini Neon (XHigh)');
  } finally {
    ctrlFresh.dispose();
  }
});

test('disabled effort stop cannot be committed via pointer drag or keyboard', () => {
  const { doc, win, trigger, selectedCalls } = createMockEnv({ disabledXHigh: true });
  const ctrl = slider.createController({ doc, win });
  ctrl.start();

  trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
  const rail = doc.querySelector('.ptmod-ces-rail');
  rail.rect = { left: 100, right: 328, top: 600, bottom: 626, width: 228, height: 26 };

  // Attempt drag directly onto disabled XHigh stop -> reverts safely to High (highest enabled)
  rail.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 2, clientX: 324, bubbles: true });
  rail.dispatchEvent({ type: 'pointerup', pointerId: 2, clientX: 324, bubbles: true });
  assert.equal(ctrl.getState().activeEffort, 'high');
  assert.ok(!selectedCalls.some(c => c.opt?.label?.includes('XHigh')));

  // Activating Persistent Mode when XHigh is disabled picks High (highest enabled native stop) after 2-step confirmation
  const infBtn = doc.querySelector('[data-testid="ptmod-ces-persistent-btn"]');
  infBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(ctrl.getState().persistentMode, false);
  infBtn.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(ctrl.getState().persistentMode, true);
  assert.equal(ctrl.getState().activeEffort, 'high');

  ctrl.dispose();
});

test('Orchestrator, Context-Window (· 1M), Best-of-N, and Shift+Click defer cleanly to native Antigravity UI', () => {
  const { doc, win, trigger, textNode, effSpan, provider } = createMockEnv();
  const ctrl = slider.createController({ doc, win });
  ctrl.start();

  // Shift+Click passthrough
  const shiftEv = { type: 'click', bubbles: true, shiftKey: true, defaultPrevented: false };
  trigger.dispatchEvent(shiftEv);
  assert.equal(ctrl.getState().isOpen, false);
  assert.equal(shiftEv.defaultPrevented, false);

  // Orchestrator trigger (both plain and single-span "Orchestrator (Neon)") defers cleanly
  textNode._text = 'Orchestrator ';
  effSpan.textContent = 'Gemini Ultra';
  const orchEv = { type: 'click', bubbles: true, shiftKey: false, defaultPrevented: false };
  trigger.dispatchEvent(orchEv);
  assert.equal(ctrl.getState().isOpen, false);
  assert.equal(orchEv.defaultPrevented, false);

  textNode._text = 'Orchestrator (Neon)';
  effSpan.textContent = '';
  const singleOrchInfo = slider.readTriggerSelection(trigger);
  assert.equal(singleOrchInfo.isOrchestrator, true);
  const orchEv2 = { type: 'click', bubbles: true, shiftKey: false, defaultPrevented: false };
  trigger.dispatchEvent(orchEv2);
  assert.equal(ctrl.getState().isOpen, false);
  assert.equal(orchEv2.defaultPrevented, false);

  // Context-Window suffix (`· 1M`) defers cleanly AND never gets persistent/top effort badge overlay
  textNode._text = 'Gemini Neon ';
  effSpan.textContent = 'XHigh \u00b7 1M';
  ctrl.applyConfig({ persistentMode: true }, false);
  assert.equal(effSpan.hasAttribute('data-ptmod-ces-effort-badge'), false, '· 1M suffix must never be hidden by persistent badge');
  ctrl.applyConfig({ persistentMode: false }, false);
  assert.equal(effSpan.hasAttribute('data-ptmod-ces-effort-badge'), false, '· 1M suffix must never be altered by top badge');
  const ctxEv = { type: 'click', bubbles: true, shiftKey: false, defaultPrevented: false };
  trigger.dispatchEvent(ctxEv);
  assert.equal(ctrl.getState().isOpen, false);
  assert.equal(ctxEv.defaultPrevented, false);

  // Best-of-N defers cleanly
  effSpan.textContent = 'High';
  provider.bestOfNConfig.isBestOfNEnabled = true;
  const bonEv = { type: 'click', bubbles: true, shiftKey: false, defaultPrevented: false };
  trigger.dispatchEvent(bonEv);
  assert.equal(ctrl.getState().isOpen, false);
  assert.equal(bonEv.defaultPrevented, false);

  ctrl.dispose();
});

test('Reset Defaults truly clears modelEfforts and disables Persistent Mode without resurrecting old entries', () => {
  const { doc, win, trigger } = createMockEnv();
  const ctrl = slider.createController({ doc, win });
  ctrl.start();
  try {
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    const rail = doc.querySelector('.ptmod-ces-rail');
    rail.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', bubbles: true });
    assert.equal(ctrl.getState().settings.modelEfforts['Gemini Neon'], 'medium');

    ctrl.activatePersistentMode(false);
    assert.equal(ctrl.getState().persistentMode, true);
    assert.equal(ctrl.getState().activeEffort, 'xhigh');
    assert.equal(ctrl.getState().settings.modelEfforts['Gemini Neon'], 'medium', 'Persistent Mode must preserve remembered normal effort');

    ctrl.applyConfig({ persistentStrategy: 'strict-verify' }, false);
    assert.equal(ctrl.getState().settings.persistentStrategy, 'strict-verify');
    ctrl.applyConfig({ persistentStrategy: 'invalid-mode' }, false);
    assert.equal(ctrl.getState().settings.persistentStrategy, 'strict-verify');

    ctrl.applyConfig({ reset: true }, true);
    assert.equal(ctrl.getState().persistentMode, false);
    assert.equal(ctrl.getState().settings.persistentStrategy, 'recursive');
    assert.deepEqual({ ...ctrl.getState().settings.modelEfforts }, {});
  } finally {
    ctrl.dispose();
  }
});

test('zero-rect trigger during streaming holds position and scroll never closes popover', () => {
  const { doc, win, trigger } = createMockEnv();
  const ctrl = slider.createController({ doc, win });
  ctrl.start();

  trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
  const portal = doc.querySelector('.ptmod-ces-portal');
  const initialLeft = portal.style.left;

  trigger.rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  doc.body.dispatchEvent({ type: 'scroll', bubbles: true });
  assert.equal(ctrl.getState().isOpen, true);
  assert.equal(portal.style.left, initialLeft);

  ctrl.dispose();
});

test('remote Aux Pane Persistent toggle elevates active model even before popover was opened or after native switch', () => {
  const { doc, win, provider, selectedCalls, carbonMap } = createMockEnv();
  const ctrl = slider.createController({ doc, win });
  ctrl.start();
  try {
    // 1. Popover never opened yet (catalog === null) -> remote Persistent ON still elevates Gemini Neon to XHigh
    ctrl.applyConfig({ persistentMode: true }, false);
    assert.equal(ctrl.getState().persistentMode, true);
    assert.equal(selectedCalls.length, 1);
    assert.equal(selectedCalls[0].opt.label, 'Gemini Neon (XHigh)');

    // 2. Turn OFF, natively switch provider to Gemini Carbon (Low), then remote Persistent ON elevates Gemini Carbon to High
    ctrl.applyConfig({ persistentMode: false }, false);
    provider.selectedModel = carbonMap.get('low');
    ctrl.applyConfig({ persistentMode: true }, false);
    assert.equal(selectedCalls[selectedCalls.length - 1].opt.label, 'Gemini Carbon (High)');
  } finally {
    ctrl.dispose();
  }
});

test('Home key exits Persistent Mode cleanly even when first stop equals current index, and Line-2 chevron / 34-star bokeh geometry hold', () => {
  assert.equal(slider.STAR_SEEDS.length, 34);
  assert.ok(slider.STAR_SEEDS.slice(0, 18).every(s => !s.isDust && s.baseR <= 1.8));
  assert.ok(slider.STAR_SEEDS.slice(18).every(s => s.isDust && s.baseR >= 0.45 && s.baseR <= 0.85));

  const { doc, win, trigger, neonMap, provider } = createMockEnv();
  // Disable higher stops so first enabled index (0 = Low) is also highestEnabledIndex
  neonMap.get('medium').disabled = true;
  neonMap.get('high').disabled = true;
  neonMap.get('xhigh').disabled = true;
  provider.selectedModel = neonMap.get('low');

  const ctrl = slider.createController({ doc, win });
  ctrl.start();
  try {
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    // Verify Dec 2026 header chevron is on Line 2 (inside .ptmod-ces-model-sub-wrap), NOT Line 1 (.ptmod-ces-effort-title)
    const line1 = doc.querySelector('.ptmod-ces-effort-title');
    const line2 = doc.querySelector('.ptmod-ces-model-sub-wrap');
    assert.equal(line1.querySelector('.ptmod-ces-effort-chevron'), null);
    assert.ok(line2 && line2.querySelector('.ptmod-ces-effort-chevron'));

    ctrl.activatePersistentMode(false);
    assert.equal(ctrl.getState().persistentMode, true);
    assert.equal(doc.querySelector('.ptmod-ces-portal').getAttribute('data-persistent'), '1');

    // Home key when first === currentDisplayedIndex() (0 === 0) must still exit Persistent Mode & re-render
    const rail = doc.querySelector('.ptmod-ces-rail');
    rail.dispatchEvent({ type: 'keydown', key: 'Home', bubbles: true });
    assert.equal(ctrl.getState().persistentMode, false);
    assert.equal(doc.querySelector('.ptmod-ces-portal').getAttribute('data-persistent'), '0');
  } finally {
    ctrl.dispose();
  }
});

test('Antigravity 2.43 slug-keyed effortIndex displays human model names (never raw slugs), suppresses Base UI pointerdown/mousedown/keydown dual popups, and parses Chinese trigger labels', () => {
  const { doc, win, trigger, outerSpan, textNode, effSpan, provider, neonMap, carbonMap } = createMockEnv();
  // Mirror real Antigravity 2.43: slug-keyed effortIndex + provider.open / setIsOpen + data-testid="model-selector-trigger-label"
  provider.effortIndex = new Map([
    ['gemini-4-neon', neonMap],
    ['gemini-4-carbon', carbonMap],
  ]);
  provider.open = false;
  let nativeOpenCalls = 0;
  let nativeCloseCalls = 0;
  provider.setIsOpen = val => {
    provider.open = Boolean(val);
    if (val) nativeOpenCalls += 1;
    else nativeCloseCalls += 1;
  };
  outerSpan.setAttribute('data-testid', 'model-selector-trigger-label');
  textNode._text = 'Gemini Neon';
  effSpan.textContent = '极高';

  // Simulate React bubble listeners on body (#root) for Base UI Menu.Trigger (pointerdown/mousedown/keydown/keyup)
  let rootSawPointerDown = 0;
  let rootSawMouseDown = 0;
  let rootSawKeyDown = 0;
  let rootSawKeyUp = 0;
  doc.body.addEventListener('pointerdown', () => { rootSawPointerDown += 1; provider.setIsOpen(true); }, false);
  doc.body.addEventListener('mousedown', () => { rootSawMouseDown += 1; provider.setIsOpen(true); }, false);
  doc.body.addEventListener('keydown', () => { rootSawKeyDown += 1; provider.setIsOpen(true); }, false);
  doc.body.addEventListener('keyup', () => { rootSawKeyUp += 1; provider.setIsOpen(true); }, false);

  const ctrl = slider.createController({ doc, win });
  ctrl.start();
  try {
    // 1. Chinese trigger effort label "极高" resolves to 'xhigh' and gets top-tier violet badge
    const selInfo = slider.readTriggerSelection(trigger);
    assert.equal(selInfo.base, 'Gemini Neon');
    assert.equal(selInfo.effortId, 'xhigh');
    assert.equal(effSpan.getAttribute('data-ptmod-ces-effort-badge'), 'top');

    // 2. Clicking trigger sends pointerdown -> mousedown -> click; Base UI on body MUST NOT open native menu!
    trigger.dispatchEvent({ type: 'pointerdown', button: 0, bubbles: true, shiftKey: false });
    trigger.dispatchEvent({ type: 'mousedown', button: 0, bubbles: true, shiftKey: false });
    trigger.dispatchEvent({ type: 'click', button: 0, bubbles: true, shiftKey: false });
    assert.equal(rootSawPointerDown, 0, 'pointerdown must be intercepted before Base UI');
    assert.equal(rootSawMouseDown, 0, 'mousedown must be intercepted before Base UI');
    assert.equal(provider.open, false, 'Native Antigravity menu must NEVER open behind Codex slider');
    assert.equal(ctrl.getState().isOpen, true);

    // 3. Slug-keyed effortIndex displays clean human label "Gemini Neon", NEVER raw slug "gemini-4-neon"
    assert.equal(ctrl.getState().activeModel, 'gemini-4-neon');
    assert.equal(ctrl.getState().activeModelLabel, 'Gemini Neon');
    const subText = doc.querySelector('.ptmod-ces-model-sub').textContent;
    assert.equal(subText, 'Gemini Neon');
    assert.equal(subText.includes('gemini-4-neon'), false);

    // Model list rows also display human labels
    ctrl.setPane('models');
    const rowNames = doc.querySelectorAll('.ptmod-ces-model-row-name').map(n => n.textContent);
    assert.ok(rowNames.includes('Gemini Neon'));
    assert.ok(rowNames.includes('Gemini Carbon'));
    assert.ok(!rowNames.some(n => n.includes('gemini-4-')));

    // 4. Keyboard Space on trigger toggles closed without leaking keydown/keyup to Base UI
    trigger.dispatchEvent({ type: 'keydown', key: ' ', bubbles: true, shiftKey: false });
    trigger.dispatchEvent({ type: 'keyup', key: ' ', bubbles: true, shiftKey: false });
    assert.equal(ctrl.getState().isOpen, false);
    assert.equal(rootSawKeyDown, 0);
    assert.equal(rootSawKeyUp, 0);

    // 5. Defense-in-depth: if native menu was already open (e.g., via hotkey), opening our slider dismisses it via provider.setIsOpen(false)
    provider.open = true;
    trigger.dispatchEvent({ type: 'click', button: 0, bubbles: true, shiftKey: false });
    assert.equal(ctrl.getState().isOpen, true);
    assert.equal(provider.open, false);
    assert.ok(nativeCloseCalls >= 1);

    // 6. Shift+Click passes pointerdown/mousedown/click cleanly to Base UI native menu and closes our popover
    const prevOpenCalls = nativeOpenCalls;
    trigger.dispatchEvent({ type: 'pointerdown', button: 0, bubbles: true, shiftKey: true });
    trigger.dispatchEvent({ type: 'mousedown', button: 0, bubbles: true, shiftKey: true });
    assert.equal(ctrl.getState().isOpen, false);
    assert.ok(nativeOpenCalls > prevOpenCalls, 'Shift+Click must pass through to native menu');

    // 7. Dark-mode switch CSS rule specificity ensures blue ON switches beat dark-theme off track
    const styleText = doc.getElementById('ptmod-ces-styles').textContent;
    assert.ok(styleText.includes('.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-switch[data-on="1"]{background:#3b82f6}'));
    assert.ok(styleText.includes('.ptmod-ces-portal[data-theme="dark"] .ptmod-ces-switch[data-violet="1"][data-on="1"]{background:#8b5cf6}'));
  } finally {
    ctrl.dispose();
  }
});

test('external native downgrade disarms ∞ Persistent truthfully, Space->Escape->Shift+Space preserves keyup, trackpad wheel hysteresis holds, and fixed-effort/view-usage work cleanly', async () => {
  const { doc, win, trigger, effSpan, provider, neonMap } = createMockEnv();
  provider.effortIndex = new Map([['gemini-4-neon', neonMap]]);
  const gptOss = provider.groups[0].options.find(o => o.label.includes('GPT-OSS'));

  let fakeNow = 10_000;
  win.performance = { now: () => fakeNow };

  let rootShiftSpaceKeyUp = 0;
  doc.body.addEventListener('keyup', ev => { if (ev.shiftKey && ev.key === ' ') rootShiftSpaceKeyUp += 1; }, false);

  const ctrl = slider.createController({ doc, win });
  ctrl.start();
  try {
    // 1. Arm ∞ Persistent at XHigh, then Shift+Click and externally downgrade provider to Low
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    ctrl.activatePersistentMode(false);
    assert.equal(ctrl.getState().persistentMode, true);
    assert.equal(provider.selectedModel.label, 'Gemini Neon (XHigh)');
    ctrl.closePopover(false);

    // Shift+Click clears optimistic window and opens native menu
    trigger.dispatchEvent({ type: 'pointerdown', button: 0, bubbles: true, shiftKey: true });
    provider.selectedModel = neonMap.get('low');
    effSpan.textContent = 'Low';
    // syncAllTriggers detects external transition XHigh -> Low and disarms Persistent Mode
    ctrl.ensureAlive();
    assert.equal(ctrl.getState().persistentMode, false, 'External downgrade to Low must disarm ∞ Persistent');
    assert.equal(effSpan.hasAttribute('data-ptmod-ces-effort-badge'), false, 'Must NEVER paint ∞ badge over Low');

    // Also verify openPopover() disarms if Persistent was re-armed while model is at Low
    ctrl.applyConfig({ persistentMode: true }, false);
    provider.selectedModel = neonMap.get('low');
    trigger.dispatchEvent({ type: 'pointerdown', button: 0, bubbles: true, shiftKey: true });
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    assert.equal(ctrl.getState().persistentMode, false, 'openPopover must disarm ∞ Persistent if host is at Low');
    assert.equal(ctrl.getState().activeEffort, 'low');
    ctrl.closePopover(true);

    // 2. Keyboard Space -> Escape -> Shift+Space must NOT swallow Shift+Space keyup
    trigger.focus();
    trigger.dispatchEvent({ type: 'keydown', key: ' ', bubbles: true, shiftKey: false });
    assert.equal(ctrl.getState().isOpen, true);
    doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    assert.equal(ctrl.getState().isOpen, false);
    trigger.dispatchEvent({ type: 'keydown', key: ' ', bubbles: true, shiftKey: true });
    trigger.dispatchEvent({ type: 'keyup', key: ' ', bubbles: true, shiftKey: true });
    assert.equal(rootShiftSpaceKeyUp, 1, 'Shift+Space keyup must never be swallowed by stale suppressedTriggerKeyUp');

    // 3. macOS trackpad smooth wheel hysteresis: 20 rapid deltaY=-4 events advance at most 1 stop (Low -> Medium, NOT ∞!)
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    const rail = doc.querySelector('.ptmod-ces-rail');
    const microEv = { type: 'wheel', deltaX: 0, deltaY: -2, deltaMode: 0, bubbles: true, defaultPrevented: false };
    rail.dispatchEvent(microEv);
    assert.equal(microEv.defaultPrevented, true, 'Micro wheel deltas must preventDefault to stop background scroll');
    for (let i = 0; i < 20; i += 1) {
      fakeNow += 4; // 80ms total burst
      rail.dispatchEvent({ type: 'wheel', deltaX: 0, deltaY: -4, deltaMode: 0, bubbles: true });
    }
    assert.equal(ctrl.getState().activeEffort, 'medium', 'Rapid trackpad burst must step at most 1 stop');
    assert.equal(ctrl.getState().persistentMode, false);
    ctrl.closePopover(true);

    // 4. Fixed-effort model: Line 2 shows Select model (not duplicate fixedEffort), keyboard open focuses fixedInfBtnEl, Persistent keeps model name
    provider.selectedModel = gptOss;
    trigger.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true, shiftKey: false });
    assert.equal(ctrl.getState().isOpen, true);
    assert.equal(doc.activeElement, doc.querySelector('.ptmod-ces-fixed-inf'), 'Keyboard open on fixed-effort model must focus ∞ pill, not hidden rail');
    assert.equal(doc.querySelector('.ptmod-ces-model-sub').textContent, '选择模型');
    ctrl.activatePersistentMode(false);
    assert.equal(doc.querySelector('.ptmod-ces-model-sub').textContent, 'GPT-OSS 120B (Medium)');
    ctrl.deactivatePersistentMode(true);
    ctrl.closePopover(false);

    // 5. View Usage button prefers [data-testid="model-selector-view-usage"]
    let usageClicked = false;
    let ancestorSetIsOpenCalls = [];
    trigger['__reactFiber$mock'].return.return.memoizedProps.setIsOpen = val => {
      ancestorSetIsOpenCalls.push(val);
      if (val) {
        const panel = doc.createElement('div');
        panel.setAttribute('data-testid', 'model-selector-panel');
        const usageBtn = doc.createElement('button');
        usageBtn.setAttribute('data-testid', 'model-selector-view-usage');
        usageBtn.textContent = 'Localized Custom Quota Label';
        usageBtn.click = () => { usageClicked = true; };
        panel.appendChild(usageBtn);
        doc.body.appendChild(panel);
      }
    };
    provider.selectedModel = neonMap.get('high');
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    ctrl.setPane('models');
    doc.querySelectorAll('.ptmod-ces-footer-btn')[0].dispatchEvent({ type: 'click', bubbles: true });
    await new Promise(r => setTimeout(r, 60));
    assert.ok(ancestorSetIsOpenCalls.includes(true), 'Ancestor Fiber setIsOpen must be wired on ctx');
    assert.equal(usageClicked, true, 'openNativeMenu(true) must click [data-testid="model-selector-view-usage"]');

    // 6. DOM fallback matches human data-model-base="Gemini Neon" even when item.base is slug "gemini-4-neon"
    let domFallbackOptClicked = false;
    const panel = doc.querySelector('[data-testid="model-selector-panel"]');
    const rowMenuItem = doc.createElement('div');
    rowMenuItem.setAttribute('role', 'menuitem');
    rowMenuItem.id = 'row-neon';
    const grp = doc.createElement('span');
    grp.setAttribute('data-testid', 'model-selector-effort-group');
    grp.setAttribute('data-model-base', 'Gemini Neon');
    rowMenuItem.appendChild(grp);
    panel.appendChild(rowMenuItem);
    const submenu = doc.createElement('div');
    submenu.setAttribute('role', 'menu');
    submenu.setAttribute('aria-labelledby', 'row-neon');
    const optRadio = doc.createElement('div');
    optRadio.setAttribute('role', 'menuitemradio');
    const optEl = doc.createElement('span');
    optEl.setAttribute('data-testid', 'model-selector-effort-option');
    optEl.setAttribute('data-effort', 'medium');
    optRadio.click = () => { domFallbackOptClicked = true; };
    optRadio.appendChild(optEl);
    submenu.appendChild(optRadio);
    doc.body.appendChild(submenu);

    trigger['__reactFiber$mock'].return.return.memoizedProps.setSelectedModel = () => { throw new Error('fiber fail'); };
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    const rail2 = doc.querySelector('.ptmod-ces-rail');
    rail2.dispatchEvent({ type: 'keydown', key: 'ArrowLeft', bubbles: true });
    await new Promise(r => setTimeout(r, 80));
    assert.equal(domFallbackOptClicked, true, 'DOM fallback must match human data-model-base when item.base is slug');
  } finally {
    ctrl.dispose();
  }
});

test('Wave 2 a11y & focus retention: in-place prefs patching keeps focus, exposes role=switch/aria-checked/group/language, and labels prefs back button', () => {
  const { doc, win, trigger } = createMockEnv({ navLang: 'en-US' });
  const ctrl = slider.createController({ doc, win });
  ctrl.start();
  try {
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    const portal = doc.querySelector('.ptmod-ces-portal');
    assert.equal(portal.getAttribute('aria-label'), 'Model and reasoning effort');
    assert.equal(doc.activeElement, doc.querySelector('.ptmod-ces-rail'), 'Click-open must move focus into dialog');

    // Warning aria-live text stays empty while hidden, populates on top-tier jump, and clears on Escape/reset
    const warnWrap = doc.querySelector('.ptmod-ces-warning');
    const warnText = doc.querySelector('.ptmod-ces-warning-text');
    assert.equal(warnWrap.getAttribute('aria-hidden'), 'true');
    assert.equal(warnText.textContent, '');
    doc.querySelector('.ptmod-ces-rail').dispatchEvent({ type: 'keydown', key: 'ArrowRight', bubbles: true });
    assert.equal(warnWrap.getAttribute('aria-hidden'), 'false');
    assert.equal(warnText.textContent, 'Consumes usage limits faster');
    doc.querySelector('.ptmod-ces-tool-right').dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(warnWrap.getAttribute('aria-hidden'), 'true');
    assert.equal(warnText.textContent, '');

    // Open Inline Preferences via toolbar button -> focuses prefsBackBtn, labeled properly
    doc.querySelector('.ptmod-ces-tool-left').dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(ctrl.getState().pane, 'prefs');
    const prefsBackBtn = doc.querySelector('.ptmod-ces-prefs-pane .ptmod-ces-back-btn');
    assert.equal(prefsBackBtn.getAttribute('aria-label'), 'Back');
    assert.equal(doc.activeElement, prefsBackBtn);

    // 4 segmented groups (entryMode, motion, reachedTicks, language) with role=group & aria-label
    const segs = doc.querySelectorAll('.ptmod-ces-seg');
    assert.equal(segs.length, 4);
    assert.ok(segs.every(s => s.getAttribute('role') === 'group' && s.getAttribute('aria-label')));
    assert.equal(doc.querySelector('.ptmod-ces-version-cap').textContent, 'v1.4.0');
    assert.ok(doc.getElementById('ptmod-ces-styles').textContent.includes('.ptmod-ces-filter-wrap{padding:0 10px 7px;margin-bottom:2px;border-bottom:1px solid'));

    // Clicking a switch retains exact DOM identity & keyboard focus and updates aria-checked
    const switches = doc.querySelectorAll('.ptmod-ces-toggle-row');
    assert.equal(switches.length, 5);
    const sparkleSwitch = switches[1];
    assert.equal(sparkleSwitch.getAttribute('role'), 'switch');
    assert.equal(sparkleSwitch.getAttribute('aria-checked'), 'true');
    sparkleSwitch.focus();
    sparkleSwitch.dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(doc.activeElement, sparkleSwitch, 'In-place prefs patching must keep focus on clicked switch');
    assert.equal(sparkleSwitch.getAttribute('aria-checked'), 'false');

    // Clicking inline Language button (中文) keeps focus & translates labels live
    const langBtns = segs[3].querySelectorAll('.ptmod-ces-seg-btn');
    langBtns[1].focus();
    langBtns[1].dispatchEvent({ type: 'click', bubbles: true });
    assert.equal(doc.activeElement, langBtns[1], 'In-place prefs patching must keep focus on clicked seg button');
    assert.equal(prefsBackBtn.getAttribute('aria-label'), '返回');
    assert.equal(ctrl.getState().settings.language, 'zh-CN');
  } finally {
    ctrl.dispose();
  }
});

test('Wave 2 listbox nav, >=10-model filter, multi-trigger disarm, zh-CN quota/Custom i18n, and enriched Persistent valuetext', () => {
  const { doc, win, trigger, effSpan, provider, neonMap } = createMockEnv({ navLang: 'zh-CN' });
  // Add a second split-pane trigger sharing the same Fiber provider
  const trigger2 = doc.createElement('button');
  trigger2.setAttribute('data-testid', 'model-selector-trigger');
  const outer2 = doc.createElement('span');
  // Mimic real React TextNode + opacity-70 effort span structure
  const rawBase2 = Object.assign(doc.createElement('#TEXT'), { nodeType: 3, _text: 'Gemini Neon ' });
  const effSpan2 = doc.createElement('span');
  effSpan2.className = 'opacity-70';
  effSpan2.textContent = '高';
  outer2.appendChild(rawBase2);
  outer2.appendChild(effSpan2);
  trigger2.appendChild(outer2);
  trigger2['__reactFiber$mock'] = trigger['__reactFiber$mock'];
  doc.body.appendChild(trigger2);
  win.getComputedStyle = () => ({ fontSize: '12px' });

  // Add 8 extra custom models (total 11 >= 10) + exhausted quota model for zh-CN i18n verification
  const exhausted = {
    label: 'Quota Test Model',
    value: 'quota-test',
    isCustom: true,
    quotaInfo: { remainingFraction: 0 },
  };
  provider.customModels = [exhausted];
  for (let i = 1; i <= 7; i += 1) {
    provider.customModels.push({ label: `Custom Model ${i}`, value: `cm-${i}`, isCustom: true });
  }

  const ctrl = slider.createController({ doc, win });
  ctrl.start();
  try {
    // 1. Trigger font-size mirrored cleanly when Persistent arms; sibling trigger cleared on external downgrade
    trigger.dispatchEvent({ type: 'click', bubbles: true, shiftKey: false });
    ctrl.activatePersistentMode(false);
    assert.equal(effSpan.style.getPropertyValue('--ptmod-ces-trigger-fs'), '12px');
    assert.equal(effSpan2.getAttribute('data-ptmod-ces-effort-badge'), 'persistent');
    assert.ok(doc.querySelector('.ptmod-ces-rail').getAttribute('aria-valuetext').includes('极高'));

    // External downgrade via native menu (Shift+Click clears optimistic window) must disarm and strip badge on sibling trigger2 too
    ctrl.closePopover(false);
    trigger.dispatchEvent({ type: 'pointerdown', button: 0, bubbles: true, shiftKey: true });
    provider.selectedModel = neonMap.get('low');
    effSpan.textContent = '低';
    ctrl.ensureAlive();
    assert.equal(ctrl.getState().persistentMode, false);
    assert.equal(effSpan.hasAttribute('data-ptmod-ces-effort-badge'), false);
    assert.equal(effSpan2.hasAttribute('data-ptmod-ces-effort-badge'), false);

    // 2. Model list >=10 shows filter input, ArrowDown/Home/End roving focus, zh-CN Custom badge & quota warning, Escape clears filter first
    ctrl.applyConfig({ entryMode: 'model-first' }, false);
    ctrl.closePopover(false);
    trigger.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true, shiftKey: false });
    assert.equal(ctrl.getState().pane, 'models');
    const filterWrap = doc.querySelector('.ptmod-ces-filter-wrap');
    const filterInput = doc.querySelector('.ptmod-ces-filter-input');
    assert.equal(filterWrap.style.display, 'block');
    assert.equal(doc.querySelector('.ptmod-ces-models-scroll').getAttribute('aria-label'), '可用模型');

    const firstRows = doc.querySelectorAll('.ptmod-ces-model-row');
    assert.equal(doc.activeElement, firstRows[0], 'model-first open must focus active row');
    const listbox = doc.querySelector('.ptmod-ces-models-scroll');
    listbox.dispatchEvent({ type: 'keydown', key: 'ArrowDown', bubbles: true });
    assert.equal(doc.activeElement, firstRows[1]);
    listbox.dispatchEvent({ type: 'keydown', key: 'End', bubbles: true });
    assert.equal(doc.activeElement, firstRows[firstRows.length - 1]);
    listbox.dispatchEvent({ type: 'keydown', key: 'Home', bubbles: true });
    assert.equal(doc.activeElement, firstRows[0]);

    // Check zh-CN Custom badge & quota warning ARIA label on exhausted model
    const qRow = firstRows.find(r => r.textContent.includes('Quota Test Model'));
    assert.ok(qRow);
    assert.equal(qRow.querySelector('.ptmod-ces-badge').textContent, '自定义');
    const warnDot = qRow.querySelector('.ptmod-ces-warn-dot');
    assert.equal(warnDot.getAttribute('tabindex'), '0');
    assert.ok(warnDot.getAttribute('aria-label').includes('已达额度上限'));

    // Filter narrows rows; Escape clears filter without closing pane
    filterInput.value = 'Quota Test';
    filterInput.dispatchEvent({ type: 'input', bubbles: true });
    assert.equal(doc.querySelectorAll('.ptmod-ces-model-row').length, 1);
    doc.body.dispatchEvent({ type: 'keydown', key: 'Escape', bubbles: true });
    assert.equal(ctrl.getState().pane, 'models');
    assert.equal(filterInput.value, '');
    assert.ok(doc.querySelectorAll('.ptmod-ces-model-row').length >= 10);

    // 3. Dispose cleans --ptmod-ces-trigger-fs as well
    ctrl.activatePersistentMode(false);
    ctrl.dispose();
    assert.equal(effSpan.style.getPropertyValue('--ptmod-ces-trigger-fs'), '');
  } finally {
    ctrl.dispose();
  }
});
