# Codex Effort Slider (`agy-infinity`) · v1.4.0

A non-intrusive dual-platform companion plugin with **explicitly separated targets** for **Google Antigravity Desktop (`AGY`)** and **DeepSeek Harness (`DSH`)** (macOS, Windows, and Linux). Recreates OpenAI Codex's calm, minimal model selector, luminous reasoning-effort slider with **isolation-barrier repulsion-to-snap** `∞` Persistent entry, and **Goal-Re-Auditing Persistent Mode (`∞`)** — without patching `app.asar` or intercepting any external API traffic.

> **Plugin ID & Repo Name**: This GitHub repository is named **`agy-infinity`**, while the canonical plugin ID remains **`agy-powertools-mods-codex-effort-slider`** for seamless upgrade continuity across existing installs and saved settings.

## Choose Your Platform / 按平台区分（AGY 与 DSH）

本仓库同时包含两个相互独立、数据隔离的客户端适配版本，请按你使用的软件选择对应入口或从 [Releases](https://github.com/flashp0int-hub/agy-infinity/releases) 下载独立压缩包：

| Platform / 适用平台 | Badge | Standalone Release Package / 独立包 | Install Entry / 安装方式 | Data Directory / 独立数据目录 |
| --- | --- | --- | --- | --- |
| **Google Antigravity Desktop (`AGY`)** | `[AGY 专用]` | `agy-infinity-v1.4.0-AGY-Antigravity.tar.gz` | `npm run install:plugin` → enable in **Plugins → Installed** | `~/.gemini/antigravity/plugin_data/agy-powertools-mods-codex-effort-slider/` |
| **DeepSeek Harness (`DSH`)** | `[DSH 专用]` | `agy-infinity-v1.4.0-DSH-DeepSeek-Harness.tar.gz` | **DeepSeek Harness → 插件管理 / Plugins** → load extracted folder | `~/.dsh/agy-infinity/data/` (or `$DSH_HOME/agy-infinity/data/`) |

## File Map / 文件归属标注（一目了然）

为兼容 Antigravity 的根目录 `plugin.json`/`hooks.json` 规范与 DSH 的根目录 `package.json` 插件规范，两个版本共存于根目录，但职责严格分离：

| Scope / 归属 | Files & Directories / 对应文件与目录 | Notes / 说明 |
| --- | --- | --- |
| **`[AGY 专用]`** Antigravity Desktop | `plugin.json`, `hooks.json`, `src/codex-effort-slider.js`, `sidecars/`, `assets/logo.svg`, `preview/workbench.html`, `lib/cdp-bridge.mjs`, `lib/web-ui.mjs`, `scripts/install.mjs`, `scripts/uninstall.mjs`, `scripts/doctor.mjs`, `scripts/sync-bundle.mjs`, `scripts/serve-workbench.mjs`, `tests/slider.test.mjs`, `tests/sidecar.test.mjs`, `tests/persistent-hook.test.mjs` | Loopback CDP 注入、Aux Pane 侧栏控制面板、官方 `PreInvocation`/`Stop` 生命周期钩子与安装/体检工具 |
| **`[DSH 专用]`** DeepSeek Harness | `index.js`, `client.js`, `lib/dsh-persistent.mjs`, `cordis.patch.yml`, `locale/en.json`, `locale/zh.json`, `icon.svg`, `docs/DETAIL.md`, `docs/DETAIL.zh.md`, `tests/dsh-client.test.mjs`, `tests/dsh-persistent.test.mjs` | DSH 原生 RPC 通道、4 个界面槽位、无边框紫光星云客户端与 `agent/turn-stopping` 持续自审钩子 |
| **`[双端共用]`** Shared Core | `lib/store.mjs`, `scripts/persistent-hook.mjs` *(AGY hook entry; DSH imports pure directive/redaction helpers)*, `scripts/verify-integrity.mjs`, `package.json`, `README.md`, `CHANGELOG.md`, `LICENSE` | 共享配置读写、目标脱敏规则与三套审查提示词，但运行时数据目录按环境变量严格隔离 |

## Features

- **1:1 Codex (Dec 2026) Reasoning Effort Slider & Aesthetic Parity**:
  - `296px` floating popover card with `21px` concentric corners, `26px` capsule rail, `30px` crowning white knob (`2px` crown), and crisp `4.5px` detent dots — focused on calm, restrained geometry with Light & Dark theme parity, WCAG AA Light-mode contrast, and inset Codex focus rings.
  - Smooth critically-damped slider physics (Smooth / Fast / Instant presets), `1/3` detent hysteresis, macOS trackpad smooth-wheel hysteresis, radiant sky-blue fill, and top-tier violet aurora with a DPR-aware `ResizeObserver` 34-star circular radial-bokeh starfield (18 airy stars on Extra + 16 cosmic micro-dust particles on Persistent) and unclipped micro-burst.
  - Seamless morph between **Effort Slider**, **Select Model** list (with `ArrowUp`/`ArrowDown`/`Home`/`End` keyboard navigation, type-ahead, and a subtle filter input shown only when `10+` models are present), and **Inline Preferences** (in-place patching for zero focus loss, inline **Language** switcher `Auto / 中文 / EN`, Light & Dark themes), plus `"Select effort ⌄"` open composer pill overlay (implemented via CSS `::after` so React text nodes are never mutated).
- **Codex Persistent Mode (`∞ 持续 / ∞ Persistent`) — Isolation Barrier + Goal Re-Audit**:
  - Displays a clean negative-space isolation gap between the maximum regular effort stop and an enlarged `34px` circular `∞` orb (featuring a symmetric lemniscate glyph and zero distracting focus frames or divider lines). Entering Persistent Mode is always intentional:
    - **Repulsion-then-snap drag physics**: Dragging past the highest effort stop first encounters magnetic repulsion (subtle backward knob pushback, synced fill compression, outward `∞` orb retreat, violet nebula mist, and clockwise SVG charge arc) and springs back cleanly if released early; only pulling firmly across the threshold breaks through into a magnetic snap-in, fusing into a full-width mystical flowing cosmic nebula bar with drifting purple aurora clouds and confirming on release.
    - **Two-step click & keyboard confirmation**: Clicking `∞` or pressing `ArrowRight`/`End` past the highest stop enters a calm inline confirmation state (`Enter Persistent?`), requiring a second click/press (`Enter` / `ArrowRight` / `∞`) to arm; wheel/trackpad scrolling never crosses into Persistent Mode by accident.
  - Because Antigravity has no native `"Persistent"` reasoning tier, confirming `∞ Persistent`:
    1. Automatically selects the active model's **highest real native Antigravity reasoning effort** (`Extra`/`xhigh` on 4-tier models, `High` on 3-tier models) via Antigravity's own model selector **without overwriting** your remembered per-model normal effort (`settings.modelEfforts`).
    2. Persists `persistentMode: true` locally so the plugin's official Antigravity **`hooks.json`** (`PreInvocation` + `Stop`) enforces **goal-re-auditing, harsh self-critique rounds** — explicitly forbidding mindless continuation/padding, anchoring each round to the user's secret-redacted initial goal & follow-up notes, uncovering latent requirements, ruthlessly critiquing completed deliverables against real evidence, and setting the next concrete finish line toward the user's true goal.
  - **Audit Strategies (`persistentStrategy`)**:
    - `recursive` *(default · Goal Re-Audit / 目标重审自批)*: zoom back out to the user's initial & latent intent, harshly critique completed work against real evidence, and lock the highest-impact gap as the next finish line.
    - `strict-verify` *(Strict Verify / 苛刻证伪验证)*: ruthlessly falsify current work with tests, edge cases, and failure paths until clean.
    - `ui-polish` *(UI Polish / 体验界面苛评)*: critique visual craft, tactile interaction physics, contrast, and keyboard a11y like a demanding real user.
  - **Built-in Safety Guards in `hooks.json`**:
    - Zero-overhead no-op (`{}`) whenever `∞ Persistent` is off.
    - Injects the `PreInvocation` directive **at most once per conversation** (even across OFF → ON re-arms) so context is never bloated; `Stop` nudges stay concise with live round context (`Round #N` / `Round #N / M`).
    - Immediately stops on `USER_CANCELED`, `TERMINAL_CUSTOM_HOOK`, `ERROR`, `MAX_TOKEN_BUDGET_EXCEEDED`, `MAX_FORCED_INVOCATIONS`, `TERMINAL_STEP_TYPE`, non-string/structured runtime errors, quota/429 errors (including underscore enums such as `QUOTA_EXCEEDED`, `RESOURCE_EXHAUSTED`, `RATE_LIMIT_EXCEEDED`, `HTTP_429`), unrecognized `terminationReason` (explicit `NO_TOOL_CALL`/`MAX_INVOCATIONS` allowlist), rapid-spin circuit breaker (`3` consecutive stops within `< 3s` intervals), sustained spin guard (`15` stops within `60s`), or tightly anchored explicit cancel phrases (`/stop`, `/stop persistent`, `/stop_persistent`, `/cancel`, `[stop_persistent]`, `停止持续模式`, `stop/pause/turn off/quit/end persistent mode` — avoiding false triggers on commands like `/stop the dev server`).
    - Never hijacks subagents (`conversationId !== rootConversationId`), waits cleanly while background tasks are active (`fullyIdle === false`), and automatically disarms if you externally downgrade reasoning effort in Antigravity's native menu.
- **Codex-Styled Aux Pane Control Panel & Session Controls**:
  - Serves `GET /logo.svg` (`image/svg+xml`) and unauthenticated `204 /favicon.ico` under a strict CSP (`img-src 'self'`), redesigned in Codex monochrome restraint (warm charcoal dark `#1d1d20` / `#262629`, crisp light `#f7f7f8` / `#ffffff`) with in-place DOM patching, hidden-tab poll pausing, and 2-step inline Reset confirmation.
  - Choose **Iteration Strategy** (`recursive` / `strict-verify` / `ui-polish`), **Round Cap** (`Unlimited` / `5` / `15` / `30`), inspect live active/paused/halted/cancelled session counts, manage conversations via **`POST /api/persistent/session`** (`pause`, `resume`, `reset`, `clear-inactive`), and expand **Diagnostics** (`Copy status` included) or **Security Boundaries** when needed.
- **Antigravity 2.42 / 2.43 Compatibility**:
  - Intercepts Base UI `Menu.Trigger` (`pointerdown`/`mousedown`/`click`/`keydown`/`keyup`) cleanly so the native model menu never overlaps behind the Codex slider; `Shift+Click` opens the native menu anytime.
  - Resolves clean human display names from slug-keyed `effortIndex` (`gemini-4-neon` → `Gemini Neon`), supports localized English & Chinese trigger effort badges (`极高`, `最高`, etc.), and cleanly defers to Antigravity's native menu for `Orchestrator`, Context-Window suffixes (`· 1M`), `Best-of-N`, or loading state.
  - Split-pane safe: React Fiber discovery is strictly scoped to the clicked composer trigger, and external Persistent disarms sync across sibling triggers.

## [DSH] DeepSeek Harness — Quick Install (`[DSH 专用]`)

Use the standalone **`agy-infinity-v1.4.0-DSH-DeepSeek-Harness.tar.gz`** package from Releases (or clone this repo). It implements the full `v1.4.0` frameless UI, repulsion-barrier physics, flowing cosmic nebula glow, and Goal-Re-Audit loop over DSH's native RPC and `agent/turn-stopping` hooks:

1. Extract (or clone) the folder locally.
2. Open **DeepSeek Harness → 插件管理 / Plugins** and load that directory.
3. State is stored separately under `$DSH_HOME/agy-infinity/data` (defaults to `~/.dsh/agy-infinity/data`) and never collides with Antigravity's `plugin_data`.
4. See [docs/DETAIL.md](./docs/DETAIL.md) / [docs/DETAIL.zh.md](./docs/DETAIL.zh.md) for DSH-specific details.

## [AGY] Antigravity Desktop — Quick Install (`[AGY 专用]`, macOS / Windows / Linux)

**Prerequisites**: **Node.js `>= 22.0.0`** (required for unflagged `globalThis.WebSocket` used by the standalone loopback CDP sidecar; Node 20 requires `--experimental-websocket` and triggers a warning in `doctor`/`install`) and **Google Antigravity Desktop**.

### macOS

```bash
git clone https://github.com/flashp0int-hub/agy-infinity.git
cd agy-infinity
npm run install:plugin
```

1. Open Antigravity Desktop → **Plugins → Installed** and enable **Codex Effort Slider** (or restart Antigravity).
2. **Local DevTools port**: Antigravity writes `~/Library/Application Support/Antigravity/DevToolsActivePort` when launched with `--remote-debugging-port=0`.
   - If you use **`agy-powertools`**, its launcher enables this automatically.
   - Otherwise, launch Antigravity from Terminal with:
     ```bash
     open -a "Antigravity" --args --remote-debugging-port=0
     ```

### Linux

```bash
git clone https://github.com/flashp0int-hub/agy-infinity.git
cd agy-infinity
npm run install:plugin
```

1. Open Antigravity Desktop → **Plugins → Installed** and enable **Codex Effort Slider**.
2. Launch Antigravity with `--remote-debugging-port=0` (writes `${XDG_CONFIG_HOME:-~/.config}/Antigravity/DevToolsActivePort`):
   ```bash
   antigravity --remote-debugging-port=0
   ```

### Windows (PowerShell)

```powershell
git clone https://github.com/flashp0int-hub/agy-infinity.git
cd agy-infinity
npm run install:plugin
```

1. Open Antigravity Desktop → **Plugins → Installed** and enable **Codex Effort Slider**.
2. Launch Antigravity with `--remote-debugging-port=0` (automated if `agy-powertools` is installed), e.g.:
   ```powershell
   & "$env:LOCALAPPDATA\Programs\Antigravity\Antigravity.exe" --remote-debugging-port=0
   ```
3. Re-running `npm run install:plugin` while Antigravity is open performs atomic staged replacement (with automatic rollback on lock/write error, POSIX `0o755` exec-bit repair, and manifests written last) so the running sidecar reloads cleanly.

### Usage Tips

- **Click** the model pill to open the Codex effort slider; click the header (`Gemini Neon >`) to switch models, click the left slider icon for inline preferences (including Language `Auto / 中文 / EN`), or click the right reset icon to return to default effort.
- **Click `∞` twice** (or **pull firmly past the repulsion barrier** and release) to confirm `∞ Persistent Mode` (configure **Audit Strategy**, optional round cap `5 / 15 / 30` or `Unlimited`, inspect captured goal anchors, and Pause/Resume/Reset conversations in the sidecar panel).
- **`Shift + Click`** the model pill anytime to open Antigravity's native model menu directly.
- Run `npm run doctor` anytime for a read-only local health check (Node/WebSocket, bundle sync, installed files/ID/version, `DevToolsActivePort` candidates, and `plugin_data` sanity including `persistentStrategy`).

## Runtime Scope, Local Paths & Security Disclosure

This plugin stays strictly within documented local customization boundaries:

| Surface | Behavior & Scope |
| --- | --- |
| **Client Binaries / `app.asar`** | **Never read or modified.** Zero installation file patches. |
| **Network & API Traffic** | **Zero outbound network requests.** Never proxies, hooks, or inspects Google/Gemini RPC or HTTP traffic. |
| **Credentials / Tokens** | **Zero access.** Never reads OAuth/refresh tokens, cookies, or OS credential stores. |
| **Local Loopback CDP** | Sidecar reads Antigravity's local `DevToolsActivePort` (`~/Library/Application Support/Antigravity/DevToolsActivePort` on macOS, `%APPDATA%`/`%LOCALAPPDATA%\Antigravity\DevToolsActivePort` on Windows, `${XDG_CONFIG_HOME:-~/.config}/Antigravity/DevToolsActivePort` on Linux), connects strictly to `127.0.0.1` / `[::1]` main-window renderer targets with WebSocket port pinning and `/devtools/` path validation (blocking `devtools:`, `chrome-extension:`, `vscode-webview:`), and watches `plugin_data` via debounced `fs.watch` with 2.5s poll fallback. |
| **Sidecar Control Panel** | Listens strictly on `127.0.0.1` (`ANTIGRAVITY_SIDECAR_WEB_PORT`), enforces fail-closed constant-time `x-sidecar-token` header authentication (never embedded in `/app.js`), validates exact `Host` port / `Origin` / `Sec-Fetch-Site`, serves `GET /logo.svg` + `204 /favicon.ico` and a strict CSP (`img-src 'self'`), and exposes `POST /api/persistent/session` with lockfile-safe validation. |
| **Official Lifecycle Hooks** | `hooks.json` runs `node ./scripts/persistent-hook.mjs` on `PreInvocation` and `Stop` with atomic nonce-guarded lockfile synchronization. Fails open (`{}` + exit `0`) on any error or oversized stdin. |
| **Local Files Read / Written** | Installs to `~/.gemini/config/plugins/agy-powertools-mods-codex-effort-slider/`. Writes runtime state only to `~/.gemini/antigravity/plugin_data/agy-powertools-mods-codex-effort-slider/` (`settings.json`, `runtime.json`, `persistent-sessions.json`). Reads only the `language` field from `~/.gemini/antigravity/plugin_data/agy-powertools/settings.json` (or under `ANTIGRAVITY_APP_DATA_DIR/plugin_data/agy-powertools/settings.json` when set) when language is `auto`, plus a bounded read-only prefix (up to 64 KiB, `O_NOFOLLOW`/`fstat` regular-file guarded) of Antigravity's `transcriptPath` JSONL when Persistent Mode activates mid-conversation solely to anchor the secret-redacted opening user goal (which is stored truncated in `persistent-sessions.json` and shown in the local Aux Pane `/api/status`). Never writes to `agy-powertools` or `~/.gemini/config/config.json`. |
| **Reversibility** | Disabling the plugin triggers full `dispose()` teardown (removing all listeners, observers, style tag, portal DOM, and data attributes). Uninstalling removes the plugin directory cleanly (or preserves settings with `--keep-settings`). |

## Environment Variable Overrides

| Variable | Purpose |
| --- | --- |
| `AGY_PLUGINS_DIR` | Override base directory for `install:plugin`, `uninstall:plugin`, and `doctor` (defaults to `~/.gemini/config/plugins`). |
| `AGY_PLUGIN_DATA_DIR` | Override plugin data directory (defaults to `~/.gemini/antigravity/plugin_data/agy-powertools-mods-codex-effort-slider`). `uninstall.mjs` refuses unsafe/non-matching targets unless `--keep-settings` is passed. |
| `ANTIGRAVITY_CDP_PORT_FILE` / `ANTIGRAVITY_DEVTOOLS_PORT_FILE` | Explicit path to `DevToolsActivePort`. |
| `ANTIGRAVITY_USER_DATA_DIR` | Custom Antigravity user data directory containing `DevToolsActivePort`. |
| `ANTIGRAVITY_APP_DATA_DIR` | Custom Antigravity app data directory (used to locate sidecar `preload.js` and read-only `agy-powertools/settings.json` `language` lookup when `language === 'auto'`). |
| `PORT` | Port (`1..65535`) for `npm run workbench` (defaults to `47123`). |

## Scripts

```bash
npm run sync                                # Atomically sync src/codex-effort-slider.js -> sidecars/codex-slider/payload.js
npm run sync:check                          # Verify src and payload.js match without writing (exit 1 on drift)
npm run check                               # Run static security, BOM, schema, manifest, SVG/HTML, and syntax audit
npm test                                    # Run full slider, sidecar, and persistent hook test suites
npm run verify                              # Run sync:check + check + test
npm run workbench                           # Serve local preview/workbench.html on 127.0.0.1 (PORT=47123)
npm run doctor                              # Read-only local health diagnostics (supports --json)
npm run install:plugin                      # Atomically install/update with rollback (supports --dry-run, --status)
npm run uninstall:plugin                    # Remove plugin and data safely (supports --keep-settings, --dry-run)
npm run uninstall:plugin -- --keep-settings # Remove plugin directory while preserving settings & session history
```

## Changelog & License

- Changelog: [CHANGELOG.md](./CHANGELOG.md)
- License: MIT — see [LICENSE](./LICENSE).
