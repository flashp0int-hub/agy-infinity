import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import test from 'node:test';

function loadClientModule() {
  let loaded = null;
  const fakeStyle = () => ({ dataset: {}, textContent: '', isConnected: true, remove() { this.isConnected = false; } });
  const fakeDocument = {
    documentElement: { lang: 'zh-CN', classList: { contains: () => false }, getAttribute: () => null },
    body: { classList: { contains: () => false }, getAttribute: () => null },
    head: { appendChild() {} },
    hidden: false,
    createElement: () => fakeStyle(),
  };
  const fakeWindow = {
    __ModuleLoader__: {
      load(def) { loaded = def; },
    },
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  const reactStub = {
    Fragment: Symbol('Fragment'),
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useRef: (init) => ({ current: init }),
    useSyncExternalStore: (_sub, snap) => snap(),
    useCallback: (fn) => fn,
  };
  const code = readFileSync(resolve('client.js'), 'utf8');
  vm.runInNewContext(code, {
    window: fakeWindow,
    document: fakeDocument,
    MutationObserver: class { observe() {} disconnect() {} },
    setTimeout,
    clearTimeout,
    console,
    performance: { now: () => 0 },
  }, { filename: 'client.js' });
  assert.ok(loaded, 'client.js must call window.__ModuleLoader__.load');
  assert.equal(loaded.id, 'agy-powertools-mods-codex-effort-slider');
  const mod = loaded.factory((id) => {
    assert.equal(id, 'react');
    return reactStub;
  });
  return mod;
}

test('client.js registers all 4 DSH slots cleanly and disposes effects', () => {
  const mod = loadClientModule();
  assert.equal(mod.name, 'agy-infinity-client');
  assert.deepEqual(Array.from(mod.inject), ['slots', 'connection', 'locale']);

  const registered = [];
  const cleanups = [];
  const locales = [];
  const ctx = {
    logger: { warn() {} },
    connection: { rpc: { call: async () => ({ ok: true, value: { config: { enabled: true, enablePersistentMode: true, persistentMode: false, persistentStrategy: 'recursive', persistentMaxRounds: 0, motion: 'full', language: 'auto', modelEfforts: {} }, effectiveLanguage: 'zh-CN', persistentStats: { sessions: [] } } }) } },
    locale: { register: (ns, dicts) => { locales.push({ ns, dicts }); return () => {}; } },
    slots: {
      inject: (_name, fn) => fn(),
      register: (meta, comp) => { registered.push({ meta, comp }); return () => {}; },
    },
    inject: (_deps, fn) => fn(ctx),
    modelDirectories: { directoryFor: () => ({ store: { subscribe: () => () => {}, getSnapshot: () => null }, select: async () => ({ ok: true }) }) },
    effect: (fn) => { const d = fn(); if (typeof d === 'function') cleanups.push(d); },
    on: () => () => {},
  };

  mod.apply(ctx);
  const slotNames = registered.map(r => r.meta.name).sort();
  assert.deepEqual(slotNames, [
    'conversation.input.model.options',
    'conversation.input.model.pane',
    'conversation.input.right',
    'settings.section',
  ]);
  assert.equal(locales.length, 1);
  assert.equal(locales[0].ns, 'agyInfinity');
  assert.equal(locales[0].dicts.zh['settings.strategy.recursive'], '目标重审');
  assert.equal(locales[0].dicts.en['settings.strategy.recursive'], 'Goal Audit');

  for (const fn of cleanups) fn();
});

test('client.js matches v1.4.0 frameless UI, 34px symmetric ∞ orb, cosmic nebula & repulsion barrier physics', () => {
  const mod = loadClientModule();
  const {
    evaluatePersistentBarrier,
    INFINITY_SVG_VIEWBOX,
    INFINITY_SVG_PATH,
    INFINITY_BTN_SIZE,
    BARRIER_SLOT_WIDTH,
    CONFIRM_TIMEOUT_MS,
    NEBULA_CLOUDS,
    STAR_SEEDS,
    STYLES,
  } = mod.__internals;

  assert.equal(INFINITY_SVG_VIEWBOX, '0 0 28 16');
  assert.equal(INFINITY_BTN_SIZE, 34);
  assert.equal(BARRIER_SLOT_WIDTH, 12);
  assert.equal(CONFIRM_TIMEOUT_MS, 6500);
  assert.equal(NEBULA_CLOUDS.length, 5);
  assert.equal(STAR_SEEDS.length, 34);
  assert.match(INFINITY_SVG_PATH, /^M14 8C11\.4 4\.1/);

  // Repulsion-then-snap physics
  assert.equal(evaluatePersistentBarrier(2, false).state, 'normal');
  const midRepel = evaluatePersistentBarrier(18, false, { snapThresholdPx: 38 });
  assert.equal(midRepel.state, 'repel');
  assert.ok(midRepel.knobOffsetPx < 0, 'knob must push backward under initial repulsion');
  assert.ok(midRepel.infShiftPx > 0, '∞ orb must retreat outward under repulsion');
  assert.equal(evaluatePersistentBarrier(39, false, { snapThresholdPx: 38 }).snapped, true);
  // Leftward pull out of snapped state exits directly without flashing repel
  assert.equal(evaluatePersistentBarrier(8, true, { snapThresholdPx: 38, exitOvershootPx: 14 }).state, 'normal');

  // Frameless CSS rules: no boxed borders on bar, rail, or ∞ orb
  assert.match(STYLES, /\.agyinf-bar\{[^}]*border:0/);
  assert.match(STYLES, /\.agyinf-rail\{[^}]*border:0/);
  assert.match(STYLES, /\.agyinf-inf-btn\{[^}]*border:0/);
  assert.match(STYLES, /agyinf-nebula-drift-a/);
  assert.match(STYLES, /agyinf-nebula-drift-b/);
  assert.match(STYLES, /agyinf-nebula-breathe/);
});
