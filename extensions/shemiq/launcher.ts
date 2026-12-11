/**
 * Prompt launcher dialog: model selection and session mode before
 * dispatching a refinement or implementation workflow.
 */

import type {
  ExtensionAPI,
  ExtensionCommandContext,
  KeybindingsManager,
  Theme,
} from "@earendil-works/pi-coding-agent";
import type { Api, Model, ModelThinkingLevel } from "@earendil-works/pi-ai";
import {
  clampThinkingLevel,
  getSupportedThinkingLevels,
} from "@earendil-works/pi-ai";
import type { Component, TUI } from "@earendil-works/pi-tui";
import type { ExtUi } from "./ext-ui.ts";
import {
  matchesKey,
  SelectList,
  visibleWidth,
  truncateToWidth,
} from "@earendil-works/pi-tui";
import type { SelectItem, SelectListTheme } from "@earendil-works/pi-tui";

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface LaunchSettings {
  provider: string;
  modelId: string;
  session: "fresh" | "current";
  /** Per-launch effort; omitted means "leave the session's effort as is". */
  thinkingLevel?: ModelThinkingLevel;
}

/** Effective Pi settings consulted for the initial per-model effort. */
export type EffortSettings = Pick<
  ReturnType<ExtensionAPI["getSettings"]>,
  "defaultThinkingLevel" | "modelThinkingLevels"
>;

/**
 * Show the launcher dialog in place of the browser.
 * Returns selected settings or null if the user cancels.
 */
export async function showLauncher(
  ctx: ExtensionCommandContext,
  extUi: ExtUi,
  actionLabel: string,
  settings: EffortSettings,
): Promise<LaunchSettings | null> {
  const models = await getAvailableChatModels(ctx);

  if (models.length === 0) {
    return extUi.showDialog((finish, tui, theme) =>
      new EmptyModelsComponent(tui, theme, actionLabel, finish),
    );
  }

  const currentModel = ctx.model;

  return extUi.showDialog((finish, tui, theme, keybindings) =>
    new LauncherComponent(
      tui,
      theme,
      actionLabel,
      models,
      currentModel,
      settings,
      resolveEffortKeys(keybindings),
      finish,
    ),
  );
}

// ---------------------------------------------------------------------------
// Model discovery
// ---------------------------------------------------------------------------

async function getAvailableChatModels(
  ctx: ExtensionCommandContext,
): Promise<Model<Api>[]> {
  const models = await ctx.modelRegistry.getAvailable();

  const selected =
    ctx.scopedModels.length === 0
      ? models
      : ctx.scopedModels.flatMap(({ model }) => {
          const available = models.find(
            (candidate) =>
              candidate.provider === model.provider &&
              candidate.id === model.id,
          );
          return available ? [available] : [];
        });

  return [...selected].reverse();
}

/** Build a display label for a model: "provider / model-id". */
export function modelLabel(model: Model<Api>): string {
  return `${model.provider} / ${model.id}`;
}

/** Find the index of a model matching the current one. */
function findCurrentModelIndex(
  models: Model<Api>[],
  current: Model<Api> | undefined,
): number {
  if (!current) return 0;
  const idx = models.findIndex(
    (m) => m.provider === current.provider && m.id === current.id,
  );
  return idx >= 0 ? idx : 0;
}

// ---------------------------------------------------------------------------
// Effort defaults and key mappings
// ---------------------------------------------------------------------------

/** Mirrors Pi's built-in DEFAULT_THINKING_LEVEL, which is not exported. */
const PI_DEFAULT_THINKING_LEVEL: ModelThinkingLevel = "medium";

/**
 * Initial effort for a model: per-model setting → global default → Pi's
 * built-in default, normalized to the model's supported levels.
 */
export function defaultThinkingLevel(
  model: Model<Api>,
  settings: EffortSettings,
): ModelThinkingLevel {
  const configured =
    settings.modelThinkingLevels?.[`${model.provider}/${model.id}`] ??
    settings.defaultThinkingLevel ??
    PI_DEFAULT_THINKING_LEVEL;
  return clampThinkingLevel(model, configured);
}

export const EFFORT_HIGHER_ACTION = "shemiq.launcher.effortHigher";
export const EFFORT_LOWER_ACTION = "shemiq.launcher.effortLower";
const EFFORT_DEFAULT_KEYS: Record<string, string[]> = {
  [EFFORT_HIGHER_ACTION]: ["alt+p"],
  [EFFORT_LOWER_ACTION]: ["alt+n"],
};

/** Launcher-owned keys (besides tui.select.*) that win over effort actions. */
const LAUNCHER_KEYS = ["q", "c"];
const SELECT_ACTIONS = [
  "tui.select.up",
  "tui.select.down",
  "tui.select.pageUp",
  "tui.select.pageDown",
  "tui.select.confirm",
  "tui.select.cancel",
] as const;

export interface EffortKeys {
  /** Effective keys, after removing those shadowed by higher precedence. */
  higher: string[];
  lower: string[];
  /** True when the input belongs to the launcher's own (winning) keys. */
  isReserved(data: string): boolean;
}

/**
 * Resolve the two Shemiq launcher actions from Pi's keybindings.json
 * (string, array, or [] to disable), with alt+p / alt+n defaults.
 * Precedence: launcher keys and tui.select.* → effortHigher → effortLower.
 */
export function resolveEffortKeys(keybindings: KeybindingsManager): EffortKeys {
  const user = keybindings.getUserBindings() as Record<
    string,
    string | string[] | undefined
  >;
  const configured = (action: string): string[] => {
    const value = user[action];
    if (value === undefined) return EFFORT_DEFAULT_KEYS[action];
    return (Array.isArray(value) ? value : [value]).map((k) => k.toLowerCase());
  };
  const reserved = new Set([
    ...LAUNCHER_KEYS,
    ...SELECT_ACTIONS.flatMap((id) =>
      keybindings.getKeys(id).map((k) => k.toLowerCase()),
    ),
  ]);
  const higher = unique(configured(EFFORT_HIGHER_ACTION)).filter(
    (k) => !reserved.has(k),
  );
  const lower = unique(configured(EFFORT_LOWER_ACTION)).filter(
    (k) => !reserved.has(k) && !higher.includes(k),
  );
  return {
    higher,
    lower,
    isReserved: (data) =>
      LAUNCHER_KEYS.includes(data) ||
      SELECT_ACTIONS.some((id) => keybindings.matches(data, id)),
  };
}

function unique(keys: string[]): string[] {
  return [...new Set(keys)];
}

function matchesAny(data: string, keys: string[]): boolean {
  return keys.some((key) => matchesKey(data, key as Parameters<typeof matchesKey>[1]));
}

// ---------------------------------------------------------------------------
// Launcher component
// ---------------------------------------------------------------------------

class LauncherComponent implements Component {
  private tui: TUI;
  private theme: Theme;
  private actionLabel: string;
  private models: Model<Api>[];
  private done: (result: LaunchSettings | null) => void;
  private selectList: SelectList;
  private useCurrentSession = false;
  private confirmed = false;
  private settings: EffortSettings;
  private effortKeys: EffortKeys;
  /** Supported levels of the highlighted model, and the selected one. */
  private levels: ModelThinkingLevel[] = [];
  private level: ModelThinkingLevel = PI_DEFAULT_THINKING_LEVEL;

  constructor(
    tui: TUI,
    theme: Theme,
    actionLabel: string,
    models: Model<Api>[],
    currentModel: Model<Api> | undefined,
    settings: EffortSettings,
    effortKeys: EffortKeys,
    done: (result: LaunchSettings | null) => void,
  ) {
    this.settings = settings;
    this.effortKeys = effortKeys;
    this.tui = tui;
    this.theme = theme;
    this.actionLabel = actionLabel;
    this.models = models;
    this.done = done;

    const items: SelectItem[] = models.map((m) => ({
      value: `${m.provider}:${m.id}`,
      label: modelLabel(m),
      description: m.name !== m.id ? m.name : undefined,
    }));

    const selectTheme: SelectListTheme = {
      selectedPrefix: (text) => theme.fg("accent", text),
      selectedText: (text) => theme.fg("accent", text),
      description: (text) => theme.fg("muted", text),
      scrollInfo: (text) => theme.fg("dim", text),
      noMatch: (text) => theme.fg("warning", text),
    };

    const maxVisible = Math.min(items.length, 15);
    this.selectList = new SelectList(items, maxVisible, selectTheme);

    const initialIndex = findCurrentModelIndex(models, currentModel);
    this.selectList.setSelectedIndex(initialIndex);
    this.resetEffort(models[initialIndex]);

    // Moving to another model resets effort to that model's default.
    this.selectList.onSelectionChange = (item) =>
      this.resetEffort(this.findModel(item));
    this.selectList.onSelect = (item) => this.confirm(item);
    this.selectList.onCancel = () => this.cancel();
  }

  private confirm(item: SelectItem): void {
    if (this.confirmed) return;
    this.confirmed = true;
    const model = this.findModel(item);
    if (!model) {
      this.done(null);
      return;
    }
    this.done({
      provider: model.provider,
      modelId: model.id,
      session: this.useCurrentSession ? "current" : "fresh",
      thinkingLevel: this.level,
    });
  }

  private findModel(item: SelectItem): Model<Api> | undefined {
    return this.models.find((m) => `${m.provider}:${m.id}` === item.value);
  }

  private resetEffort(model: Model<Api> | undefined): void {
    if (!model) return;
    this.levels = getSupportedThinkingLevels(model);
    this.level = defaultThinkingLevel(model, this.settings);
  }

  /** Cycle through supported levels, wrapping in both directions. */
  private stepEffort(delta: 1 | -1): void {
    if (this.levels.length <= 1) return;
    const idx = Math.max(0, this.levels.indexOf(this.level));
    const next = (idx + delta + this.levels.length) % this.levels.length;
    this.level = this.levels[next];
    this.tui.requestRender();
  }

  private cancel(): void {
    this.done(null);
  }

  handleInput(data: string): void {
    if (this.confirmed) return;

    if (data === "q") {
      this.cancel();
      return;
    }

    // Toggle current-session with 'c' without changing focus
    if (data === "c") {
      this.useCurrentSession = !this.useCurrentSession;
      this.tui.requestRender();
      return;
    }

    // Launcher keys win over user-configured effort keys.
    if (!this.effortKeys.isReserved(data)) {
      if (matchesAny(data, this.effortKeys.higher)) {
        this.stepEffort(1);
        return;
      }
      if (matchesAny(data, this.effortKeys.lower)) {
        this.stepEffort(-1);
        return;
      }
    }

    // SelectList handles Enter, Esc, and navigation
    this.selectList.handleInput(data);
    this.tui.requestRender();
  }

  invalidate(): void {
    this.selectList.invalidate();
  }

  render(width: number): string[] {
    const t = this.theme;
    const lines: string[] = [];
    const innerWidth = Math.max(20, width - 4);

    // Header
    lines.push("");
    lines.push(
      padCenter(
        t.bold(t.fg("accent", ` ${this.actionLabel} – Select Model `)),
        innerWidth,
      ),
    );
    lines.push(
      padCenter(t.fg("dim", "─".repeat(Math.min(innerWidth, 50))), innerWidth),
    );
    lines.push("");

    // Session mode checkbox
    const checkmark = this.useCurrentSession ? "✓" : " ";
    const sessionLine = `[${checkmark}] Use current session`;
    lines.push(
      padCenter(
        this.useCurrentSession
          ? t.fg("accent", sessionLine)
          : t.fg("muted", sessionLine),
        innerWidth,
      ),
    );
    lines.push("");

    // Effort of the highlighted model: all supported levels, selected marked
    const effortLine = [
      t.fg("muted", "Effort:"),
      ...this.levels.map((level) =>
        level === this.level
          ? t.bold(t.fg("accent", `[${level}]`))
          : t.fg("dim", level),
      ),
    ].join("  ");
    lines.push(padCenter(effortLine, innerWidth));
    lines.push("");

    // Model list
    const listLines = this.selectList.render(innerWidth);
    lines.push(...listLines);
    lines.push("");

    // Legend
    const legend = [
      `${t.bold("↑↓")} navigate`,
      this.effortHint(),
      `${t.bold("c")} toggle session`,
      `${t.bold("Enter")} launch`,
      `${t.bold("Esc/q")} cancel`,
    ]
      .filter((entry) => entry !== undefined)
      .join(t.fg("dim", "  │  "));
    lines.push(padCenter(legend, innerWidth));
    lines.push("");

    return lines;
  }

  /** Legend entry with effective keys; omitted when effort can't change. */
  private effortHint(): string | undefined {
    const { higher, lower } = this.effortKeys;
    if (this.levels.length <= 1 || (higher.length === 0 && lower.length === 0)) {
      return undefined;
    }
    const keys = [higher.join(","), lower.join(",")]
      .filter((k) => k)
      .join("/");
    return `${this.theme.bold(keys)} effort`;
  }
}

// ---------------------------------------------------------------------------
// Empty models component
// ---------------------------------------------------------------------------

class EmptyModelsComponent implements Component {
  private tui: TUI;
  private theme: Theme;
  private actionLabel: string;
  private done: (result: null) => void;

  constructor(
    tui: TUI,
    theme: Theme,
    actionLabel: string,
    done: (result: null) => void,
  ) {
    this.tui = tui;
    this.theme = theme;
    this.actionLabel = actionLabel;
    this.done = done;
  }

  handleInput(data: string): void {
    if (matchesKey(data, "escape") || data === "q" || matchesKey(data, "enter")) {
      this.done(null);
    }
  }

  invalidate(): void {}

  render(width: number): string[] {
    const t = this.theme;
    const lines: string[] = [];
    lines.push("");
    lines.push(
      padCenter(t.bold(t.fg("accent", ` ${this.actionLabel} `)), width),
    );
    lines.push("");
    lines.push(
      padCenter(
        t.fg("error", "No authenticated chat models available."),
        width,
      ),
    );
    lines.push(
      padCenter(
        t.fg(
          "muted",
          "Configure API keys or authenticate a provider, then try again.",
        ),
        width,
      ),
    );
    lines.push("");
    lines.push(
      padCenter(t.fg("dim", `Press ${t.bold("Esc/q")} to return`), width),
    );
    lines.push("");
    return lines;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function padCenter(content: string, width: number): string {
  const len = visibleWidth(content);
  if (len >= width) return truncateToWidth(content, width);
  const pad = width - len;
  const left = Math.floor(pad / 2);
  return " ".repeat(left) + content + " ".repeat(pad - left);
}
