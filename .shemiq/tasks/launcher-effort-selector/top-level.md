# Launcher effort selector
:::shemiq
type: top-level
uuid: 58a46ead-1ef0-41ab-9491-48b7a08c7fd6
status: refined
:::

## Description

- Add per-launch reasoning-effort selection to the Pi extension launcher for Refine and Implement, in both fresh and current sessions.
- Initialize the selection from Pi's per-model thinking defaults, falling back to its global and built-in defaults; allow a launch-specific override without saving new defaults.

## Context

- The original task was a placeholder titled “launcher effort selector,” with no further description.
- `extensions/shemiq/launcher.ts` owns model selection, the fresh/current session toggle, and `LaunchSettings`.
- `extensions/shemiq/workflows.ts` extends those settings through `PromptLaunch`, validates launch prerequisites, and dispatches the task prompt after the browser closes.
- Fresh-session dispatch serializes launch data into `/shemiq-launch`; the destination extension runtime resolves the model and sends the prompt. Preserve this runtime boundary rather than retaining a source-session Pi API.
- `extensions/shemiq/browser.ts` currently discards the injected keybinding manager; `extensions/shemiq/ext-ui.ts` owns the existing host and dialog contract.
- Pi exposes effective settings through `pi.getSettings()`, model capability helpers through pi-ai, and thinking-level application through `pi.setThinkingLevel()`.
- Existing coverage includes `extensions/shemiq/workflows.test.ts`, `extensions/shemiq/ext-ui.test.ts`, `extensions/shemiq/workflows.e2e.test.ts`, and the real-runtime harness under `extensions/shemiq/test/`.
- The separate [Actions settings task](../actions-settings/top-level.md) concerns action model/effort settings; persistent action defaults are outside this task.

## Interview

- Approved per-launch extension support only; no CLI changes or saved action defaults.
- Inspected the user's `~/.pi/agent/settings.json`: it uses `modelThinkingLevels` for model-specific `medium` defaults and a global `defaultThinkingLevel` of `high`.
- Approved precedence: per-model setting → global default → Pi's built-in default; ignore scoped-model effort and current-session overrides.
- Approved the single-screen launcher approach instead of a second selection screen or a focusable form.
- Initially considered reusing Pi's editor effort bindings; the user instead requested independent Shemiq actions with Alt+P / Alt+N defaults and user remapping.
- Approved wrapping in both directions rather than stopping at the limits.
- Approved extending the existing launch payload with optional effort, preserving omitted-field behavior and delivering dispatch capability before enabling the UI.
- Approved rejecting invalid or unsupported launch effort rather than silently clamping it; capability normalization applies to configured defaults in the selector instead.
- Approved both design sections, including architecture, compatibility, error handling, and testing.
- Approved one subtask covering the complete feature instead of splitting backend dispatch and launcher UI into separate tasks.

## Design

### Approved scope and launcher behavior

- Use the existing launcher for both actions and both session modes; retain the model list and current-session toggle.
- Show the highlighted model's selected effort above the model list; retain existing Enter-to-launch and cancellation behavior.
- Read Pi's effective settings through `pi.getSettings()` rather than reading configuration files directly.
- Resolve the initial effort as `modelThinkingLevels["provider/model"]` → `defaultThinkingLevel` → Pi's built-in default. Do not inherit scoped-model effort overrides or the current session's temporary effort.
- Use Pi's own capability helpers to enumerate supported levels and normalize configured defaults; do not maintain an independent capability table.
- Moving to another model resets effort to that model's default, normalized for its capabilities; do not retain per-model edits within a launcher visit.
- A single-level model displays its supported level and ignores effort-change keys.
- Selection and cancellation must not change session model/effort or save defaults; application happens only through launch dispatch.

### Approved keybinding contract

- Independent launcher-only actions:
  - `shemiq.launcher.effortHigher`: default `alt+p`.
  - `shemiq.launcher.effortLower`: default `alt+n`.
- Both actions wrap through the selected model's supported levels in their respective directions.
- User overrides live in Pi's existing `keybindings.json`; a string selects one binding, an array selects multiple bindings, and `[]` disables an action.
- The legend displays effective mappings.
- Forward Pi's injected keybinding configuration through the existing UI host and resolve the two Shemiq actions locally.
- Do not modify Pi's global keybindings or register editor-wide effort shortcuts.

### Approved launch architecture and compatibility

- Extend existing `LaunchSettings` and inherited `PromptLaunch` with optional `thinkingLevel`, using Pi's thinking-level type rather than a parallel representation.
- Once enabled, the selector always returns a concrete supported level.
- Carry that level through the existing dispatcher and fresh-session serialized `/shemiq-launch` payload; do not introduce another dispatch or session-replacement path.
- An absent field preserves existing behavior, including older serialized launch commands, with no additional effort-setting call.
- For an explicit valid level, apply model → effort → task prompt using the destination runtime's Pi API.
- No new settings persistence: per-launch effort affects the selected session, not configured defaults.

### Approved validation and error handling

- Workflow dispatch owns validation of supplied effort for both session modes; filtering choices in the UI is not sufficient enforcement.
- Reject malformed or unsupported supplied levels before model changes or task-prompt dispatch.
- Revalidate against the resolved destination model after fresh-session replacement.
- Normalize configured defaults in the selector with Pi's helper, but do not silently normalize an invalid explicit launch request.
- Preserve existing error presentation: pre-launch failures remain in the browser; destination-command failures use the existing “Shemiq launch failed” notification.
- Do not send the task prompt after validation or application failure.

### Approved delivery and testing

- Implement dispatch capability first while the unchanged launcher still omits `thinkingLevel`; enable the selector afterward within the same subtask.
- Omitted-field compatibility preserves behavior during that gap; no feature flag, duplicate API, or parallel implementation is required.
- Keep tests focused on useful development feedback and end-to-end behavior:
  - Default precedence and model-capability normalization.
  - Model changes resetting effort, bidirectional wrapping, and single-level models.
  - Default/custom/disabled key mappings and effective legend hints.
  - Cancellation without session mutation.
  - Legacy payloads, malformed/unsupported effort rejection, and model → effort → prompt ordering.
  - Real-runtime launches carrying the selected effort in both fresh and current sessions.
- Extend the existing focused tests and runtime harness rather than introducing another test execution path.

### Non-goals

- Go CLI support or changes to its agent launcher.
- Persisted action defaults, writing Pi settings, or implementing Actions settings.
- Reusing Pi editor effort actions, global effort shortcuts, or a generalized launcher-form redesign.

### Deferred decisions and approval requirements

- The single subtask owns refinement of detailed layout and behavior for conflicting user keybindings; neither policy is approved here.
- Its refinement must settle those task-specific impactful choices before implementation, consistent with the shared contracts above.
- There are no additional approved proposals beyond the decisions recorded above.
- If an unapproved impactful choice becomes necessary, the implementer must pause and ask; documenting a deviation after implementation is not approval.

## Current status

- Parent context, shared design, and single-task split explicitly approved; parent refinement complete.
- Subtask refined (layout, keybinding-conflict policy, mirrored `"medium"` built-in default approved) and implemented; see [task notes](./launcher-effort-selector.md#implementation-notes).
- `ExtUi.showDialog` factories now also receive Pi's `KeybindingsManager`; this is relevant to the [Actions settings task](../actions-settings/top-level.md) if it reuses the launcher.
- Follow-up test cleanup: consolidated effort-launch e2e into one happy-path scenario for both session modes; cancellation, validation, and application-failure cases are covered by focused tests. Extension suite: 82 tests passing.
- No outstanding work.

## Tasks

### Add per-launch effort selection
:::shemiq
type: task
source: ./launcher-effort-selector.md
status: done
:::
Add model-default effort selection with configurable launcher actions, validated dispatch in both session modes, backward compatibility, and focused plus end-to-end tests.
