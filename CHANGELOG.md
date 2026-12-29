# Changelog

All notable changes to **Codex Effort Slider (`agy-infinity`)** — canonical Antigravity plugin ID `agy-powertools-mods-codex-effort-slider` — are documented in this file.

## [1.4.0] - 2026-12-28

### Codex Persistent Mode (`∞`) UI Evolution — Isolation Barrier & Repulsion-Then-Snap
- Separated the maximum regular reasoning effort stop from an enlarged, sculptural `34px` circular `∞` orb via a clean `12px` negative-space isolation gap (zero drawn lines or boxy focus outlines during pointer interactions) and a mathematically symmetric lemniscate `∞` icon.
- Implemented a pure, testable two-stage magnetic barrier physics model (`evaluatePersistentBarrier()`): dragging past the rightmost regular stop no longer snaps immediately into Persistent Mode — it first resists with genuine same-pole repulsion (backward knob pushback, synchronized fill-capsule compression, subtle tactile squish, outward `∞` orb retreat, ambient violet mist, and clockwise SVG charge arc) and elastically springs back if released early; only pulling decisively across the barrier threshold flips repulsion into magnetic snap-in with hysteresis, smooth nebula rail merge, and release-to-confirm commitment.
- Added calm two-step intentional confirmation for clicking the `∞` orb (and fixed-effort `∞` pill) and keyboard `ArrowRight` / `End` crossing from the highest effort stop (`Enter Persistent?` inline header prompt, `6.5s` auto-timeout, `Escape` / boundary keys cancel pending confirmation cleanly), while preventing mouse wheel / trackpad inertia from ever crossing the barrier accidentally and ensuring left-drag exit from Persistent Mode never flashes rightward repulsion.
- Upgraded activated Persistent Mode to a rich, mystical flowing cosmic nebula (deep indigo-to-violet gradient, dual counter-drifting silk aurora waves, canvas-rendered drifting nebula clouds, stratified non-clumping starfield, soft breathing ambient violet rail glow, and frameless luminous violet composer `∞ 持续 / ∞ Persistent` typography with zero React text-node mutation).

### Persistent Mode (`∞`) Methodology Evolution — Goal Re-Auditing & Harsh Self-Critique
- Re-engineered `PreInvocation` and `Stop` hook directives (`scripts/persistent-hook.mjs`) so Persistent Mode explicitly forbids mindless continuation or padding of previous turns; every round instead re-examines the user’s initial request and latent/implicit needs, harshly critiques completed deliverables against real evidence, and re-anchors the single highest-impact gap toward the user’s true goal as the next finish line.
- Added credential/secret-redacted Goal Anchor tracking (`sanitizeGoalSnippet()` + bounded 64 KiB read-only `extractInitialGoalFromTranscript()` supporting `transcriptPath` / `transcript_path` so even mid-conversation activation recovers the true Turn-1 opening user request while preserving distinct `latestUserNote` follow-ups and surviving OFF→ON re-arms) alongside progressive round critique lenses (Round 1 intent/blind-spot audit, Round 2 real-world adversarial verification, Round 3+ coherence & convergence).
- Updated `lib/store.mjs` (`summarizePersistentSessions`) and the Aux Pane Control Panel (`lib/web-ui.mjs`) with crisp narrow-sidebar-safe `Goal Audit` / `Strict Verify` / `UI Polish` (`目标重审` / `严格证伪` / `体验打磨`) labels and each tracked session’s sanitized goal anchor preview.

### DeepSeek Harness (DSH) Dual-Platform Support
- Added complete `v1.4.0`-parity DSH bundle in the same repository (`index.js`, `client.js`, `lib/dsh-persistent.mjs`, `cordis.patch.yml`, `locale/{en,zh}.json`, `icon.svg`, `docs/DETAIL*.md`) with zero breaking changes to Antigravity Desktop.
- Host plugin (`index.js` + `lib/dsh-persistent.mjs`) reuses `v1.4.0` Goal Re-Audit directives, secret-redacting `initialGoal` / `latestUserNote` tracking, `user/message` cancel parsing, `events` Turn-1 backfill, lockfile-safe `persistent.session` actions, and top-level-only `agent/turn-stopping` followups; state lives cleanly under `$DSH_HOME/agy-infinity/data` outside Antigravity.
- Client plugin (`client.js`) replicates the frameless `∞` composer toggle, clean `12px` negative-space isolation gap, `34px` symmetric lemniscate `∞` orb, repulsion-then-snap drag physics with synchronous ref guards & mid-drag `Escape` cancel, `6.5s` two-step confirmation, 5-cloud cosmic nebula + dual aurora silk waves + 34-star bokeh canvas, keyboard-only focus rings, Light/Dark theme tracking, and narrow-width-safe Settings page (`Goal Audit` / `Strict Verify` / `UI Polish` + per-session `initialGoal` previews).
- Extended `scripts/verify-integrity.mjs` and added `tests/dsh-persistent.test.mjs` and `tests/dsh-client.test.mjs`.

## [1.3.0] - 2026-12-27

### Persistent Mode (`∞`) & Recursive Self-Iteration
- Added `persistentStrategy` (`recursive`, `strict-verify`, `ui-polish`; default `recursive`) across `lib/store.mjs`, `scripts/persistent-hook.mjs`, `src/codex-effort-slider.js`, and the Aux Pane Control Panel for focused recursive self-improvement loops.
- Upgraded `Stop` continuation nudges to stay concise and carry live round progress (`Round #N` / `Round #N / M`, `第 N 轮` / `第 N / M 轮`).
- Added `POST /api/persistent/session` (`pause`, `resume`, `reset`, `clear-inactive`) with shared lockfile helpers, active-first session pruning, and enriched `persistentStats` telemetry (`pausedSessions`, `cancelledSessions`, `haltedSessions`, `lastStopReason`, per-session `status`/`haltedReason`/`startedAt`).
- Added sustained spin protection (**15 stops / 60s**) alongside the existing rapid-spin circuit breaker (`3` consecutive stops within `< 3s`).
- Fixed deterministic `activationId = 1` on passive disk loads (`normalizeConfig()` synthesizes `Date.now()` only on explicit `store.update()` OFF→ON transitions), strict `typeof raw === 'number'` checks in `sanitizeNonNegInt()`, `persist()` error propagation (HTTP 500 + rollback on write failure, HTTP 400 on non-object JSON), non-string `input.error` fail-closed handling, underscore-boundary `QUOTA_ERROR_RE` matching (`QUOTA_EXCEEDED`, `RESOURCE_EXHAUSTED`, `RATE_LIMIT_EXCEEDED`, `HTTP_429`), and tightly anchored `/stop` cancel phrases (avoiding false cancels on commands like `/stop the dev server`).

### Codex (Dec 2026) UI & Accessibility
- Preserved remembered `settings.modelEfforts[item.base]` when arming `∞ Persistent Mode` (elevating runtime effort without overwriting normal per-model preferences).
- Switched Inline Preferences to in-place DOM patching so keyboard focus and node identity stay intact across clicks; added `role="switch"`/`aria-checked`, `role="group"`/`aria-label`, labeled back button, inline Language switcher (`auto`/`zh-CN`/`en`), and balanced zero-overflow layout with right-aligned version caption.
- Added full `role="dialog"` / `role="listbox"` keyboard navigation (`ArrowUp`/`ArrowDown`/`Home`/`End`, `scrollIntoView`, type-ahead), subtle filter input with bottom hairline shown only when `items.length >= 10`, clean hidden `aria-live` warnings, `focus`/`blur` tooltips, and enriched Persistent `aria-valuetext`.
- Localized `computeQuotaWarning()` and `Custom` badge (`自定义`), fixed WCAG AA Light-mode contrast ratios and inset Codex focus rings, switched `450` weights to `500`, completed `prefers-reduced-motion` coverage, and mirrored host trigger font size for `∞`.
- Gated `bodyObserver` Fiber walks when closed with unchanged label text, fixed split-pane `syncAllTriggers()` sibling disarm, upgraded star/burst canvases to DPR-aware `ResizeObserver` sizing, scoped `will-change` to open state, and nulled references in `dispose()`.
- Refreshed `assets/logo.svg` with `#241B35` `∞` inside the white knob, balanced top motif, `<title>`, and `role="img"`; upgraded `preview/workbench.html` with Codex neutral single-row toolbar, theme-aware clickable `.native-menu-mock`, `· 1M` / disabled-stop / reduced-motion / split-pane toggles, localized EN/`zh-CN` chrome, and live pane + bridge status readout.

### Aux Pane Control Panel
- Redesigned `lib/web-ui.mjs` to Codex monochrome restraint with warm charcoal dark surfaces (`#1d1d20` / `#262629` / elevated `#3a3a3f` active segmented pill) and crisp light surfaces (`#f7f7f8` / `#ffffff` / `#ededf0`).
- Fixed `--ui-seg-active` elevation inversion, host dark/light class tracking, and transparent-background luminance detection (`rgba(0, 0, 0, 0)` no longer forces dark mode).
- Added stat-cached `GET /logo.svg` (`image/svg+xml; charset=utf-8`), unauthenticated `204 /favicon.ico` handler, and tightened CSP (`img-src 'self'`, removing `data:`).
- Replaced `replaceChildren()` with in-place DOM patching and state-signature diffing (including `sessions.length`), paused polling on hidden tabs with `pagehide` cleanup, eliminated initial Chinese flash (`<html lang="en">` + skeleton), and fixed transient `Offline` pill stickiness after poll recovery.
- Added Iteration Strategy selector, keyed per-session controls (`Pause`/`Resume`/`Reset`, hiding `Resume` on `max_rounds` halts, plus `Clear inactive`), 2-step inline Reset confirmation, `try/catch` optimistic rollback with inline `aria-live` feedback banner, master-off dependent control dimming, and collapsed-by-default `Diagnostics` (`Copy status`) & `Security Boundaries` panels.

### CDP Bridge, Security & Tooling
- Pinned CDP `webSocketDebuggerUrl` port to the discovered `cdpPort` and validated `/devtools/` path; added IPv6 `[::1]` fallback with explicit literal loopback URLs, empty-port scan continuation, wedged-session reconnect, non-EventTarget `ws.onerror` fix + open-phase `close` handling, negative-cache backoff for non-editor pages, `start()` idempotency, stat-cached payload reads, `Runtime.removeBinding` on `stop()`, and debounced `fs.watch` instant sync.
- Hardened shutdown and HTTP handling: `Connection: close` + drain/destroy on `413`, `closeIdleConnections`/`closeAllConnections` in `web.close()`, and `pid`/`startedAt` + cleanup of `runtime.json` with 4s forced-exit guard in `sidecars/codex-slider/main.mjs`.
- `scripts/install.mjs`: staged temp writes, manifest-last swap order (`hooks.json`, `plugin.json`), backup + rollback on failure, `targetBase` auto-creation, `lstatSync` symlink guards, junk filtering, stale root `.tmp` pruning, POSIX `0o755` exec-bit repair on unchanged scripts, Windows `EACCES` retry parity, `--dry-run`, and `--status`.
- `scripts/uninstall.mjs`: strict CLI flag validation, `AGY_PLUGIN_DATA_DIR` containment guards (blocking root/home/cwd/repo/protected `.gemini/*`, `agy-powertools`, `agy-infinity`, `.git`/`package.json` dirs, and non-matching basenames), dangling symlink unlink without traversal, `--dry-run`, and Windows retries.
- `scripts/doctor.mjs`: read-only zero-network diagnostics CLI (`--json`) checking Node/`globalThis.WebSocket`, bundle sync, manifest/ID/version parity (including installed `plugin.json` name), `hooks.json`, `DevToolsActivePort` candidates, and privacy-safe `plugin_data` summaries (including `persistentStrategy`).
- `scripts/sync-bundle.mjs`: atomic temp-rename writes, no-op skip when identical, symlink refusal, and `--check` drift mode.
- `scripts/verify-integrity.mjs`: JS state-machine comment lexer, host-anchored loopback URL allowlist regex, `sidecar.json`/`plugin.json`/`hooks.json` schema and path-escape checks, `preview/workbench.html` & `assets/logo.svg` safety checks, stale `README.md` `plugin_data` regression check, and `node --check` syntax pass across all `.js`/`.mjs` files.
- `scripts/serve-workbench.mjs`: strict `PORT` (`1..65535`), `GET`/`HEAD`, loopback `Host`, and URL checks, security headers (`nosniff`, `referrer-policy`, `x-frame-options: DENY`), `/assets/logo.svg` + `204 /favicon.ico`, error handling, and graceful shutdown.
- `.github/workflows/ci.yml`: least-privilege 3-OS matrix (`ubuntu-latest`, `macos-latest`, `windows-latest` on Node 22) running `sync:check`, `check`, `test`, and isolated install/status/doctor/uninstall smoke tests.
- `package.json`, `plugin.json`, `README.md`, and `.gitignore`: aligned `engines.node` to `>=22.0.0`, added `sync:check`/`verify`/`workbench`/`doctor` scripts + repo metadata + `agy-infinity`/`antigravity` keywords, fixed documented `plugin_data` path to `agy-powertools-mods-codex-effort-slider`, documented Linux/Windows launch commands & env vars, and tightened `.gitignore`.

## [1.2.0] - 2026-12-27

### Added
- 1:1 Codex-style (Dec 2026) reasoning-effort slider, model selector, inline preferences, aurora/bokeh starfield, and Light & Dark theme parity without modifying `app.asar`.
- Persistent Mode (`∞`) adapter with official `hooks.json` (`PreInvocation` + `Stop`), atomic nonce-guarded lockfile synchronization, subagent/background-task guards, cancel phrases, quota/error fail-closed checks, and rapid-spin circuit breaker.
- Local loopback CDP sidecar & Aux Pane control panel with fail-closed constant-time `x-sidecar-token` authentication, strict CSP, and Host/Origin/`Sec-Fetch-Site` enforcement.
- Antigravity 2.42 / 2.43 compatibility (slug-keyed `effortIndex`, localized EN/ZH badges, split-pane scoped Fiber discovery, Base UI popup suppression).
- Repository documentation renamed to `agy-infinity` while retaining canonical plugin ID `agy-powertools-mods-codex-effort-slider`.
