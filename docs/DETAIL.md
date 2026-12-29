# Codex Effort Slider ∞ for DeepSeek Harness (v1.4.0)

## What it does

- **Codex-parity effort slider**: open the model menu in a DSH session and choose **Reasoning effort / 思考强度**. The rail uses a clean `12px` negative-space isolation gap (no drawn divider lines or boxy focus outlines) separating the highest normal effort from an enlarged `34px` circular `∞` orb with a symmetric lemniscate glyph.
- **Intentional repulsion-then-snap `∞ Persistent Mode`**:
  - Dragging past the highest effort first hits same-pole magnetic repulsion (backward knob pushback, synced fill compression, outward `∞` retreat, violet mist, and SVG charge arc) and springs back cleanly if released early. Pulling firmly past the barrier flips repulsion to magnetic snap-in, unleashing a mystical flowing cosmic nebula rail (5 drifting nebula clouds, dual counter-flowing aurora silk waves, and 34-star radial bokeh).
  - Clicking `∞` (in the slider pane, model menu, or frameless composer toggle) or pressing `ArrowRight`/`End` past the top effort asks for a calm two-step confirmation (`6.5s` timeout, `Escape` cancels). Mouse wheel / trackpad scrolling never crosses into Persistent Mode accidentally.
- **Goal Re-Auditing & Harsh Self-Critique loop**:
  - When armed, every completed top-level turn injects a progressive self-critique round anchored to the conversation's secret-redacted `initialGoal` (plus distinct `latestUserNote` follow-ups). Instead of blind continuation or padding, each round re-checks the user's true & latent intent, ruthlessly critiques completed work against real evidence, and locks the next finish line.
  - Progressive strategies (`Goal Audit` / `Strict Verify` / `UI Polish`), round cap (`Unlimited`, `5`, `15`, `30`), rapid/sustained spin breakers, explicit cancel detection (`/stop`, `停止持续模式`, etc.), and automatic halts on error, quota exhaustion, cancellation, max tokens, or blocked turns.
- **Settings page**: **Settings → Codex Slider ∞** provides segmented controls, motion & language switchers, per-session `initialGoal` anchor previews, pause/resume/reset/clear-inactive actions, and 2-step reset-all.

## Behavior & privacy notes

- Arming `∞` remembers the current normal effort and elevates the active model to its highest native advertised reasoning effort; disarming restores it.
- Only top-level DSH Agents participate; subagents are never hijacked.
- Plugin state lives locally in `$DSH_HOME/agy-infinity/data` (`settings.json` and `persistent-sessions.json`). Goal anchors are secret-redacted and truncated before storage. No outbound network requests, credential access, or `app.asar` modifications occur.
- The Antigravity Desktop plugin remains fully intact in the same repository.
