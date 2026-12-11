# Add per-launch effort selection
:::shemiq
type: task
parent: ./top-level.md
status: done
uuid: 9d661d1f-bc36-4fad-9ddd-9240caceb2d2
:::

## Context

- Shared design, contracts, and non-goals are in the [parent task](./top-level.md).
- Parent deferred two task-specific decisions to this task: detailed launcher layout and the policy for conflicting user keybindings.
- Pi facts relevant to the plan:
  - `ctx.ui.custom()` injects Pi's `KeybindingsManager`; `getUserBindings()` keeps unknown ids from `keybindings.json` (e.g. `shemiq.launcher.*`), so the two actions can be resolved locally from it.
  - `getSupportedThinkingLevels(model)` / `clampThinkingLevel(model, level)` come from `@earendil-works/pi-ai`.
  - Pi's built-in default (`DEFAULT_THINKING_LEVEL = "medium"`) is not exported; it must be mirrored as a local constant.
  - `pi.setThinkingLevel()` silently clamps, so dispatch validates before calling it.

## Interview

- Approved layout: one `Effort:` line under the session checkbox listing all supported levels with the selected one highlighted; single-level models show just that level. Legend adds `<higher>/<lower> effort` with effective keys only; omitted when both actions are disabled or the model has a single level.
- Approved conflict policy: deterministic precedence, no error. Launcher's own keys (`q`, `c`, `tui.select.*`) win; a key bound to both actions counts as `effortHigher`. Legend shows only effective keys.
- Approved mirroring Pi's built-in default (`"medium"`) as a local constant.
- Follow-up testing preference: focus effort-launch e2e on happy paths; cover corner cases with focused unit/component tests.

## Implementation plan

- Dispatch first (`workflows.ts`):
  - Add optional `thinkingLevel` (Pi's `ThinkingLevel`) to `LaunchSettings`/`PromptLaunch`.
  - `parseLaunch` accepts omitted field; rejects non-string/unknown values.
  - `applyModelAndPrompt`: resolve model → validate level against `getSupportedThinkingLevels(model)` → `setModel` → `setThinkingLevel` → prompt. Absent field: no effort call.
  - Pre-launch check in the dispatcher validates the level against the selected model (browser-visible error).
- Launcher (`launcher.ts`, `browser.ts`, `ext-ui.ts`):
  - Forward the injected keybinding manager via the UI host (dialog factory gets it).
  - Resolve `shemiq.launcher.effortHigher` / `effortLower` from user bindings with `alt+p` / `alt+n` defaults (string, array, `[]`).
  - Default effort: `modelThinkingLevels["provider/id"]` → `defaultThinkingLevel` → `"medium"`, clamped to model capabilities; reset on highlight change; wrap on change; single-level models ignore keys.
  - Return `thinkingLevel` on confirm.
- Tests: extend `workflows.test.ts`, `ext-ui.test.ts`/launcher tests, `workflows.e2e.test.ts` per parent testing list.

## Implementation notes

- Dispatch (`workflows.ts`): optional `thinkingLevel` (pi-ai `ModelThinkingLevel`, same union as Pi's `ThinkingLevel`) on `LaunchSettings`/`PromptLaunch`. `requireSupportedThinkingLevel` rejects unknown and unsupported levels without clamping. It runs before the browser closes and again in `applyModelAndPrompt` against the destination model, before `setModel`. Order is model → `setThinkingLevel` → prompt. An absent field makes no effort call. `parseLaunch` rejects a `thinkingLevel` that isn't a string.
- UI host: `ExtUiHost` now takes Pi's injected `KeybindingsManager` and passes it as the 4th argument of the `showDialog` factory. `browser.ts` forwards it.
- Launcher: `showLauncher(ctx, extUi, label, settings)`, called with `pi.getSettings()`. Exported helpers: `defaultThinkingLevel` (precedence + `clampThinkingLevel`) and `resolveEffortKeys` (reads `getUserBindings()`, applies the approved precedence, returns only effective keys). Effort resets via `SelectList.onSelectionChange`.
- Launcher keys that win over effort keys: `q`, `c`, and all `tui.select.*` keys (up/down/pageUp/pageDown/confirm/cancel).
- Tests: `launcher.test.ts` covers defaults, clamping, wrapping, reset, single-level models, custom/disabled/conflicting mappings (string and array), effective legend, and discarding edits on cancellation. Folded the standalone default-legend test into cycling coverage.
- `workflows.test.ts` covers legacy payloads, ordering (including explicit call assertions), malformed/unsupported rejection, pre-launch validation in both session modes, cancellation without session changes, current-session dispatch validation, and no prompt after model/effort application failure.
- Consolidated the two launch e2e scenarios into the existing happy-path test: model/effort selection reaches the prompt in both fresh and current sessions. Defaults and effort-cancellation corner cases stay in focused tests. Unrelated viewport-preservation e2e coverage remains unchanged.
- e2e harness changes: faux models now `reasoning: true`, and captured prompts record `thinkingLevel`. Removed the no-longer-needed extra-settings option.
- Verification: `cd extensions/shemiq && npm test` — 82 tests passed across 8 files.
