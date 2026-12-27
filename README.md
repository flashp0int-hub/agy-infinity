# Codex Effort Slider (`agy-powertools-mods-codex-effort-slider`)

A non-intrusive companion plugin for **Google Antigravity Desktop** (macOS, Windows, and Linux) that recreates OpenAI Codex's (Dec 2026) model selector, luminous reasoning-effort slider, and **Persistent Mode (`∞`)** recursive self-review workflow — without patching `app.asar` or intercepting any Google API traffic.

## Features

- **1:1 Codex Reasoning Effort Slider**:
  - `296px` floating popover card with `21px` concentric corners, `26px` capsule rail, `30px` crowning white knob (`2px` crown), and crisp `4.5px` detent dots.
  - Smooth critically-damped slider physics (Smooth / Fast / Instant presets), `1/3` detent hysteresis, macOS trackpad smooth-wheel hysteresis, radiant sky-blue fill, and top-tier violet aurora with a 2× Retina 34-star circular radial-bokeh starfield (18 airy stars on Extra + 16 cosmic micro-dust particles on Persistent) and unclipped micro-burst.
  - Seamless morph between **Effort Slider**, **Select Model** list, and **Inline Preferences** (`400px` compact height, Light & Dark themes), plus `"Select effort ⌄"` open composer pill overlay (implemented via CSS `::after` so React text nodes are never mutated).
- **Codex Persistent Mode (`∞ 持续 / ∞ Persistent`) — Adapted Cleanly for Antigravity**:
  - Displays Codex's circular `∞` button right beside the effort rail. Clicking `∞` or **dragging the slider thumb past the rightmost stop into `∞`** seamlessly merges the rail and button into a full-width deep cosmic nebula rail with an `∞`-emblazoned white knob.
  - Because Antigravity has no native `"Persistent"` reasoning tier, arming `∞ Persistent`:
    1. Automatically selects the active model's **highest real native Antigravity reasoning effort** (`Extra`/`xhigh` on 4-tier models, `High` on 3-tier models) via Antigravity's own model selector.
    2. Persists `persistentMode: true` locally so the plugin's official Antigravity **`hooks.json`** (`PreInvocation` + `Stop`) enforces continuous recursive self-audit & deliverable refinement until the 5-hour quota is exhausted, an optional `persistentMaxRounds` cap is reached, or you explicitly stop/disable Persistent Mode.
  - **Built-in Safety Guards in `hooks.json`**:
    - Zero-overhead no-op (`{}`) whenever `∞ Persistent` is off.
    - Injects the `PreInvocation` directive **at most once per conversation** (even across OFF → ON re-arms) so context is never bloated.
    - Immediately stops on `USER_CANCELED`, `ERROR`, `MAX_TOKEN_BUDGET_EXCEEDED`, `MAX_FORCED_INVOCATIONS`, quota/429 errors, unrecognized `terminationReason` (explicit `NO_TOOL_CALL`/`MAX_INVOCATIONS` allowlist), rapid-spin circuit breaker (`3` consecutive stops within `< 3s` intervals), or explicit cancel phrases (`/stop`, `停止持续模式`, `stop/turn off/quit/end persistent mode` — persisted per conversation until `∞` is re-armed).
    - Never hijacks subagents (`conversationId !== rootConversationId`), waits cleanly while background tasks are active (`fullyIdle === false`), and automatically disarms if you externally downgrade reasoning effort in Antigravity's native menu.
- **Antigravity 2.42 / 2.43 Compatibility**:
  - Intercepts Base UI `Menu.Trigger` (`pointerdown`/`mousedown`/`click`/`keydown`/`keyup`) cleanly so the native model menu never overlaps behind the Codex slider; `Shift+Click` opens the native menu anytime.
  - Resolves clean human display names from slug-keyed `effortIndex` (`gemini-4-neon` → `Gemini Neon`), supports localized English & Chinese trigger effort badges (`极高`, `最高`, etc.), and cleanly defers to Antigravity's native menu for `Orchestrator`, Context-Window suffixes (`· 1M`), `Best-of-N`, or loading state.
  - Split-pane safe: React Fiber discovery is strictly scoped to the clicked composer trigger.

## Quick Install (macOS, Windows, Linux)

**Prerequisites**: **Node.js `>= 20.0.0`** and **Google Antigravity Desktop**.

### macOS & Linux

```bash
git clone https://github.com/flashp0int-hub/agy-powertools-mods-codex-effort-slider.git
cd agy-powertools-mods-codex-effort-slider
npm run install:plugin
```

1. Open Antigravity Desktop → **Plugins → Installed** and enable **Codex Effort Slider** (or restart Antigravity).
2. **Local DevTools port on macOS**: Antigravity writes `~/Library/Application Support/Antigravity/DevToolsActivePort` when launched with `--remote-debugging-port=0`.
   - If you use **`agy-powertools`**, its launcher enables this automatically.
   - Otherwise, launch Antigravity from Terminal with:
     ```bash
     open -a "Antigravity" --args --remote-debugging-port=0
     ```

### Windows (PowerShell)

```powershell
git clone https://github.com/flashp0int-hub/agy-powertools-mods-codex-effort-slider.git
cd agy-powertools-mods-codex-effort-slider
npm run install:plugin
```

1. Open Antigravity Desktop → **Plugins → Installed** and enable **Codex Effort Slider**.
2. Launch Antigravity with `--remote-debugging-port=0` (automated if `agy-powertools` is installed).
3. Re-running `npm run install:plugin` while Antigravity is open performs atomic in-place file replacement so the running sidecar automatically hot-reloads the updated UI without restarting Antigravity.

### Usage Tips

- **Click** the model pill to open the Codex effort slider; click the header (`Gemini Neon >`) to switch models, click the left slider icon for inline preferences, or click the right reset icon to return to default effort.
- **Click `∞`** or **drag past the rightmost stop** to arm/disarm `∞ Persistent Mode` (configure an optional round cap like `5 / 15 / 30` or `Unlimited` in the sidecar panel).
- **`Shift + Click`** the model pill anytime to open Antigravity's native model menu directly.

## Runtime Scope, Local Paths & Security Disclosure

This plugin stays strictly within documented local customization boundaries:

| Surface | Behavior & Scope |
| --- | --- |
| **Client Binaries / `app.asar`** | **Never read or modified.** Zero installation file patches. |
| **Network & API Traffic** | **Zero outbound network requests.** Never proxies, hooks, or inspects Google/Gemini RPC or HTTP traffic. |
| **Credentials / Tokens** | **Zero access.** Never reads OAuth/refresh tokens, cookies, or OS credential stores. |
| **Local Loopback CDP** | Sidecar reads Antigravity's local `DevToolsActivePort` (`~/Library/Application Support/Antigravity/DevToolsActivePort` on macOS, `%APPDATA%`/`%LOCALAPPDATA%\Antigravity\DevToolsActivePort` on Windows, `~/.config/Antigravity/DevToolsActivePort` on Linux) and connects strictly to `127.0.0.1` / `localhost` / `[::1]` main-window renderer targets (accepting both `http://` and `https://` loopback pages; blocking `devtools:`, `chrome-extension:`, `vscode-webview:`). |
| **Sidecar Control Panel** | Listens strictly on `127.0.0.1` (`ANTIGRAVITY_SIDECAR_WEB_PORT`), enforces fail-closed constant-time `x-sidecar-token` header authentication (never embedded in `/app.js`), validates exact `Host` port / `Origin` / `Sec-Fetch-Site`, and serves a strict CSP. |
| **Official Lifecycle Hooks** | `hooks.json` runs `node ./scripts/persistent-hook.mjs` on `PreInvocation` and `Stop` with atomic nonce-guarded lockfile synchronization. Fails open (`{}` + exit `0`) on any error or oversized stdin. |
| **Local Files Read / Written** | Writes only to `~/.gemini/antigravity/plugin_data/agy-powertools-mods-codex-effort-slider/` (`settings.json`, `runtime.json`, `persistent-sessions.json`). Reads only the `language` field from `~/.gemini/antigravity/plugin_data/agy-powertools/settings.json` when language is `auto`. Never writes to `agy-powertools` or `~/.gemini/config/config.json`. |
| **Reversibility** | Disabling the plugin triggers full `dispose()` teardown (removing all listeners, observers, style tag, portal DOM, and data attributes). Uninstalling leaves zero residue. |

## Scripts

```bash
npm run sync            # Sync src/codex-effort-slider.js -> sidecars/codex-slider/payload.js
npm run check           # Run static security, BOM, schema, version, and hash integrity audit
npm test                # Run full slider, sidecar, and persistent hook test suites
npm run install:plugin  # Atomically install/update into ~/.gemini/config/plugins/
npm run uninstall:plugin
```

## License

MIT — see [LICENSE](./LICENSE).
