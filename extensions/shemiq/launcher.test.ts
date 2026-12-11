/** Launcher effort selection: defaults, cycling, key mappings, and legend. */

import { describe, expect, it, vi } from "vitest";
import type {
	ExtensionCommandContext,
	KeybindingsManager,
	Theme,
} from "@earendil-works/pi-coding-agent";
import type { Api, Model } from "@earendil-works/pi-ai";
import {
	KeybindingsManager as TuiKeybindingsManager,
	TUI_KEYBINDINGS,
	type Component,
	type TUI,
} from "@earendil-works/pi-tui";
import type { ExtUi } from "./ext-ui.ts";
import { showLauncher, type EffortSettings, type LaunchSettings } from "./launcher.ts";

const ALT_P = "\x1bp";
const ALT_N = "\x1bn";
const UP = "\x1b[A";
const ENTER = "\r";

const reasoning = model("reasoning", { reasoning: true });
const xhigh = model("xhigh", {
	reasoning: true,
	thinkingLevelMap: { xhigh: "xhigh" },
});
const plain = model("plain", { reasoning: false });

describe("launcher effort", () => {
	it("defaults per model → global → built-in, normalized to capabilities", async () => {
		const settings: EffortSettings = {
			defaultThinkingLevel: "xhigh",
			modelThinkingLevels: { "test/reasoning": "low" },
		};
		// Models are listed in reverse; the current model is preselected.
		const per = await open([xhigh, reasoning], reasoning, settings);
		expect(per.screen()).toContain("[low]");
		per.send(UP);
		expect(per.screen()).toContain("[xhigh]");

		const global = await open([reasoning], reasoning, { defaultThinkingLevel: "xhigh" });
		expect(global.screen()).toContain("[high]"); // clamped: no xhigh support

		const builtin = await open([reasoning], reasoning, {});
		expect(builtin.screen()).toContain("[medium]");
		builtin.send(ENTER);
		expect((await builtin.result)?.thinkingLevel).toBe("medium");
	});

	it("wraps in both directions and resets effort on model change", async () => {
		const ui = await open([plain, reasoning], reasoning, {});
		expect(ui.screen()).toContain("alt+p/alt+n effort");
		ui.send(ALT_P); // medium → high
		ui.send(ALT_P); // high → off (wrap)
		expect(ui.screen()).toContain("[off]");
		ui.send(ALT_N); // off → high (wrap)
		expect(ui.screen()).toContain("[high]");

		ui.send(UP); // single-level model: only "off", keys ignored
		ui.send(ALT_P);
		expect(ui.screen()).toContain("Effort:  [off]");
		expect(ui.screen()).not.toContain("effort");

		ui.send(UP); // back: reset to default, not the earlier edit
		expect(ui.screen()).toContain("[medium]");
		ui.send(ENTER);
		expect(await ui.result).toMatchObject({ modelId: "reasoning", thinkingLevel: "medium" });
	});

	it("uses custom and disabled mappings, with launcher keys winning", async () => {
		const custom = await open([reasoning], reasoning, {}, {
			"shemiq.launcher.effortHigher": ["ctrl+k", "q", "up"],
			"shemiq.launcher.effortLower": ["ctrl+k", "ctrl+o"],
		});
		expect(custom.screen()).toContain("ctrl+k/ctrl+o effort");
		custom.send("\x0b"); // ctrl+k → higher wins over lower
		expect(custom.screen()).toContain("[high]");
		custom.send("\x0f"); // ctrl+o → lower
		expect(custom.screen()).toContain("[medium]");
		custom.send(ALT_P); // defaults replaced
		expect(custom.screen()).toContain("[medium]");
		custom.send("q"); // reserved: still cancels
		expect(await custom.result).toBeNull();

		const disabled = await open([reasoning], reasoning, {}, {
			"shemiq.launcher.effortHigher": [],
			"shemiq.launcher.effortLower": [],
		});
		expect(disabled.screen()).not.toContain("effort");
		disabled.send(ALT_P);
		expect(disabled.screen()).toContain("[medium]");
	});

	it("accepts a string mapping in place of the default", async () => {
		const ui = await open([reasoning], reasoning, {}, {
			"shemiq.launcher.effortHigher": "ctrl+k",
		});
		expect(ui.screen()).toContain("ctrl+k/alt+n effort");
		ui.send("\x0b");
		expect(ui.screen()).toContain("[high]");
	});

	it("discards effort edits on cancellation", async () => {
		const settings: EffortSettings = { defaultThinkingLevel: "low" };
		const ui = await open([reasoning], reasoning, settings);
		ui.send(ALT_P);
		expect(ui.screen()).toContain("[medium]");
		ui.send("\x1b");
		expect(await ui.result).toBeNull();
		expect(settings).toEqual({ defaultThinkingLevel: "low" });

		const reopened = await open([reasoning], reasoning, settings);
		expect(reopened.screen()).toContain("[low]");
	});
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function model(id: string, props: Partial<Model<Api>>): Model<Api> {
	return { provider: "test", id, name: id, ...props } as Model<Api>;
}

async function open(
	models: Model<Api>[],
	current: Model<Api>,
	settings: EffortSettings,
	userBindings: Record<string, string | string[]> = {},
) {
	const keybindings = new TuiKeybindingsManager(
		TUI_KEYBINDINGS,
		userBindings,
	) as unknown as KeybindingsManager;
	const theme = { fg: (_: string, s: string) => s, bold: (s: string) => s } as unknown as Theme;
	const tui = { requestRender: vi.fn() } as unknown as TUI;
	let component: Component | undefined;
	const extUi = {
		showDialog: (create) =>
			new Promise((resolve) => {
				component = create(resolve, tui, theme, keybindings);
			}),
	} as ExtUi;
	const ctx = {
		model: current,
		scopedModels: [],
		// getAvailableChatModels lists models in reverse.
		modelRegistry: { getAvailable: async () => [...models].reverse() },
	} as unknown as ExtensionCommandContext;
	const result = showLauncher(ctx, extUi, "Refine", settings) as Promise<LaunchSettings | null>;
	await vi.waitFor(() => expect(component).toBeDefined());
	return {
		result,
		send: (data: string) => component!.handleInput(data),
		screen: () => component!.render(120).join("\n"),
	};
}
