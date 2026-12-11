/** Workflow checks: prompt routing, quoting, and destination-command transport. */

import { describe, it, expect, vi } from "vitest";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import type { ActionHandler } from "./browser.ts";
import type { ActionKind } from "./controller.ts";
import type { ExtUi } from "./ext-ui.ts";
import {
  builtPromptMessage,
  dispatchLaunch,
  registerWorkflowHandlers,
  type PromptLaunch,
} from "./workflows.ts";
import { flattenTree } from "./controller.ts";
import { makeTreeNode, type TreeNodeDefinition } from "./test/test-fixtures.ts";
import { TreeStatusRefined } from "./types.ts";

// ---------------------------------------------------------------------------
// Prompt routing
// ---------------------------------------------------------------------------

describe("builtPromptMessage", () => {
  const cwd = "/project";
  const parent: TreeNodeDefinition = {
    title: "Feature X",
    status: TreeStatusRefined,
    path: "/project/.shemiq/tasks/feature-x/top-level.md",
  };

  it("routes top-level refinement", () => {
    const [row] = flattenTree([
      makeTreeNode({
        title: "Feature Y",
        path: "/project/.shemiq/tasks/feature-y/top-level.md",
      }),
    ]);
    const result = builtPromptMessage(
      { kind: "refine" },
      row,
      cwd,
    );
    expect(result.template).toBe("shemiq-refine-and-split");
    expect(result.message).toBe(
      "/shemiq-refine-and-split '.shemiq/tasks/feature-y/top-level.md'",
    );
  });

  it("routes subtask refinement with parent path and title", () => {
    const [, row] = flattenTree([
      makeTreeNode({ ...parent, subtasks: [{ title: "Build widget" }] }),
    ]);
    const result = builtPromptMessage(
      { kind: "refine" },
      row,
      cwd,
    );
    expect(result.template).toBe("shemiq-refine-sub-task");
    expect(result.message).toBe(
      "/shemiq-refine-sub-task '.shemiq/tasks/feature-x/top-level.md' 'Build widget'",
    );
  });

  it("routes refined subtask implementation", () => {
    const [, row] = flattenTree([
      makeTreeNode({
        ...parent,
        subtasks: [
          {
            title: "Build widget",
            status: TreeStatusRefined,
            path: "/project/.shemiq/tasks/feature-x/build-widget.md",
          },
        ],
      }),
    ]);
    const result = builtPromptMessage(
      { kind: "implement" },
      row,
      cwd,
    );
    expect(result.template).toBe("shemiq-implement-task");
    expect(result.message).toBe(
      "/shemiq-implement-task '.shemiq/tasks/feature-x/build-widget.md'",
    );
  });

  it("routes new subtask implementation through parent", () => {
    const [, row] = flattenTree([
      makeTreeNode({ ...parent, subtasks: [{ title: "Build widget" }] }),
    ]);
    const result = builtPromptMessage(
      { kind: "implement" },
      row,
      cwd,
    );
    expect(result.template).toBe("shemiq-implement-task-parent");
    expect(result.message).toBe(
      "/shemiq-implement-task-parent '.shemiq/tasks/feature-x/top-level.md' 'Build widget'",
    );
  });

  it("quotes titles with single quotes", () => {
    const [, row] = flattenTree([
      makeTreeNode({ ...parent, subtasks: [{ title: "it's a test" }] }),
    ]);
    const result = builtPromptMessage(
      { kind: "refine" },
      row,
      cwd,
    );
    expect(result.message).toContain(`'it'"'"'s a test'`);
  });

  it("uses relative paths including .. for external tasks", () => {
    const [row] = flattenTree([
      makeTreeNode({
        title: "External",
        projectRoot: "/other-project",
        path: "/other-project/.shemiq/tasks/ext/top-level.md",
      }),
    ]);
    const result = builtPromptMessage(
      { kind: "refine" },
      row,
      cwd,
    );
    expect(result.message).toContain("../other-project/");
  });
});

// ---------------------------------------------------------------------------
// JSON transport into the registered destination-session command
// ---------------------------------------------------------------------------

describe("workflow launches", () => {
  const [, row] = flattenTree([
    makeTreeNode({
      title: "Parent",
      status: TreeStatusRefined,
      path: "/project/.shemiq/tasks/parent with spaces/top-level.md",
      subtasks: [{ title: "It's \"quoted\" \\ Ω\nnext\tline" }],
    }),
  ]);
  const launch: PromptLaunch = {
    ...builtPromptMessage({ kind: "refine" }, row, "/project"),
    provider: "test",
    modelId: "chat:latest",
    session: "fresh",
  };

  it("round-trips JSON.stringify(launch) through the command before sending the original prompt", async () => {
    const destination = makeLaunchDestination(launch);
    const source = { setModel: vi.fn(), sendUserMessage: vi.fn() };
    const sendUserMessage = vi.fn(async (text: string) => {
      // Pi splits extension commands at the first space and passes raw args.
      const separator = text.indexOf(" ");
      expect(text.slice(0, separator)).toBe("/shemiq-launch");
      await destination.command.handler(text.slice(separator + 1), destination.ctx);
    });
    const newSession = vi.fn<ExtensionCommandContext["newSession"]>(async (options) => {
      await options!.withSession!(Object.assign(destination.ctx, {
        sendUserMessage,
        sendMessage: vi.fn(async () => {}),
      }));
      return { cancelled: false };
    });

    await dispatchLaunch(
      source as unknown as ExtensionAPI,
      { newSession } as unknown as ExtensionCommandContext,
      launch,
    );

    expect(sendUserMessage).toHaveBeenCalledWith(
      `/shemiq-launch ${JSON.stringify(launch)}`,
      { expandPromptTemplates: true },
    );
    expect(destination.api.setModel).toHaveBeenCalledExactlyOnceWith(destination.model);
    expect(destination.api.sendUserMessage).toHaveBeenCalledExactlyOnceWith(
      launch.message, { expandPromptTemplates: true },
    );
    expect(destination.api.setModel.mock.invocationCallOrder[0]).toBeLessThan(
      destination.api.sendUserMessage.mock.invocationCallOrder[0],
    );
    expect(destination.notify).not.toHaveBeenCalled();
    // Legacy payload without thinkingLevel: no effort call.
    expect(destination.api.setThinkingLevel).not.toHaveBeenCalled();
    expect(source.setModel).not.toHaveBeenCalled();
    expect(source.sendUserMessage).not.toHaveBeenCalled();
  });

  it("applies model, then effort, then the task prompt", async () => {
    const withEffort: PromptLaunch = { ...launch, thinkingLevel: "high" };
    const destination = makeLaunchDestination(withEffort, { reasoning: true });
    await destination.command.handler(JSON.stringify(withEffort), destination.ctx);

    expect(destination.notify).not.toHaveBeenCalled();
    expect(destination.api.setModel).toHaveBeenCalledExactlyOnceWith(destination.model);
    expect(destination.api.setThinkingLevel).toHaveBeenCalledExactlyOnceWith("high");
    expect(destination.api.sendUserMessage).toHaveBeenCalledExactlyOnceWith(
      launch.message, { expandPromptTemplates: true },
    );
    const order = [
      destination.api.setModel,
      destination.api.setThinkingLevel,
      destination.api.sendUserMessage,
    ].map((fn) => fn.mock.invocationCallOrder[0]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it.each([
    ["unsupported", { thinkingLevel: "high" }, { reasoning: false }],
    ["unknown", { thinkingLevel: "turbo" }, { reasoning: true }],
    ["malformed", { thinkingLevel: 3 }, { reasoning: true }],
  ])("rejects %s effort without changing the model or sending a prompt", async (_, extra, model) => {
    const destination = makeLaunchDestination(launch, model);
    await destination.command.handler(
      JSON.stringify({ ...launch, ...extra }),
      destination.ctx,
    );
    expect(destination.notify).toHaveBeenCalledWith(
      expect.stringContaining("Shemiq launch failed:"), "error",
    );
    expect(destination.api.setModel).not.toHaveBeenCalled();
    expect(destination.api.setThinkingLevel).not.toHaveBeenCalled();
    expect(destination.api.sendUserMessage).not.toHaveBeenCalled();
  });

  it.each(["fresh", "current"] as const)("validates %s effort before leaving the browser", async (session) => {
    const destination = makeLaunchDestination(launch, { reasoning: false });
    // Bypass UI filtering to verify workflow-owned enforcement.
    const extUi = {
      showDialog: vi.fn(async () => ({ ...launch, session, thinkingLevel: "high" })),
    } as unknown as ExtUi;

    await expect(destination.handlers.get("refine")!(
      { kind: "refine" }, row, destination.ctx, extUi,
    )).rejects.toThrow("is not supported");
    expect(destination.api.setModel).not.toHaveBeenCalled();
    expect(destination.api.setThinkingLevel).not.toHaveBeenCalled();
    expect(destination.api.sendUserMessage).not.toHaveBeenCalled();
    expect(destination.ctx.newSession).not.toHaveBeenCalled();
  });

  it("returns no launch and makes no session changes when the launcher is cancelled", async () => {
    const destination = makeLaunchDestination(launch);
    const extUi = { showDialog: vi.fn(async () => null) } as unknown as ExtUi;

    const result = await destination.handlers.get("refine")!(
      { kind: "refine" }, row, destination.ctx, extUi,
    );
    expect(result).toEqual({});
    expect(destination.api.setModel).not.toHaveBeenCalled();
    expect(destination.api.setThinkingLevel).not.toHaveBeenCalled();
    expect(destination.api.sendUserMessage).not.toHaveBeenCalled();
    expect(destination.ctx.newSession).not.toHaveBeenCalled();
  });

  it("rejects unsupported effort on current-session dispatch before mutation", async () => {
    const destination = makeLaunchDestination(launch, { reasoning: false });
    await expect(dispatchLaunch(
      destination.api as unknown as ExtensionAPI,
      destination.ctx,
      { ...launch, session: "current", thinkingLevel: "high" },
    )).rejects.toThrow("is not supported");
    expect(destination.api.setModel).not.toHaveBeenCalled();
    expect(destination.api.setThinkingLevel).not.toHaveBeenCalled();
    expect(destination.api.sendUserMessage).not.toHaveBeenCalled();
  });

  it.each(["model", "effort"])("does not send the prompt when %s application fails", async (failure) => {
    const destination = makeLaunchDestination(launch, { reasoning: true });
    if (failure === "model") {
      destination.api.setModel.mockResolvedValue(false);
    } else {
      destination.api.setThinkingLevel.mockImplementation(() => {
        throw new Error("Failed to apply effort");
      });
    }
    await destination.command.handler(
      JSON.stringify({ ...launch, thinkingLevel: "high" }), destination.ctx,
    );
    expect(destination.notify).toHaveBeenCalledWith(
      expect.stringContaining(failure === "model" ? "Failed to set model" : "Failed to apply effort"),
      "error",
    );
    expect(destination.api.setModel).toHaveBeenCalledExactlyOnceWith(destination.model);
    if (failure === "model") {
      expect(destination.api.setThinkingLevel).not.toHaveBeenCalled();
    } else {
      expect(destination.api.setThinkingLevel).toHaveBeenCalledExactlyOnceWith("high");
    }
    expect(destination.api.sendUserMessage).not.toHaveBeenCalled();
  });

  it.each(["{not-json", "{}"])("rejects invalid payload %s without changing the model or sending a prompt", async (args) => {
    const destination = makeLaunchDestination(launch);
    await destination.command.handler(args, destination.ctx);
    expect(destination.notify).toHaveBeenCalledWith(
      expect.stringContaining("Shemiq launch failed:"), "error",
    );
    expect(destination.api.setModel).not.toHaveBeenCalled();
    expect(destination.api.sendUserMessage).not.toHaveBeenCalled();
  });
});

function makeLaunchDestination(launch: PromptLaunch, modelProps: { reasoning?: boolean } = {}) {
  const model = { provider: launch.provider, id: launch.modelId, ...modelProps };
  const commands = new Map<string, Parameters<ExtensionAPI["registerCommand"]>[1]>();
  const api = {
    registerCommand: (name: string, command: Parameters<ExtensionAPI["registerCommand"]>[1]) => commands.set(name, command),
    getCommands: () => [{ name: launch.template }],
    getSettings: () => ({}),
    setModel: vi.fn(async () => true),
    setThinkingLevel: vi.fn(),
    sendUserMessage: vi.fn(),
  };
  const notify = vi.fn();
  const ctx = {
    cwd: "/project",
    scopedModels: [],
    modelRegistry: { getAvailable: () => [model] },
    newSession: vi.fn(),
    ui: { notify },
  } as unknown as ExtensionCommandContext;
  const handlers = new Map<ActionKind, ActionHandler>();
  registerWorkflowHandlers(api as unknown as ExtensionAPI, (kind, handler) => {
    handlers.set(kind, handler);
  });
  return { api, ctx, model, notify, handlers, command: commands.get("shemiq-launch")! };
}
