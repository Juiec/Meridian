import { describe, expect, it } from "vitest";

import { groupMessages, type ToolPart } from "@/lib/group-messages";
import type { StoredMessage } from "@/lib/types";
import { foldToolSteps, formatWorkDuration, isFoldableToolStep, workLogLabel } from "@/lib/work-log";

function tool(partial: Partial<ToolPart> & Pick<ToolPart, "id" | "name">): ToolPart {
  return {
    kind: "tool",
    arguments: "{}",
    pending: false,
    ok: true,
    result: JSON.stringify({ ok: true, message: "Finished" }),
    ...partial,
  };
}

const questionArgs = JSON.stringify({
  prompt: "Which way?",
  options: [
    { label: "Stay in Kyoto", value: "kyoto" },
    { label: "Add Osaka", value: "osaka" },
  ],
});

describe("formatWorkDuration", () => {
  it("rounds a measured stretch up to a readable clock", () => {
    expect(formatWorkDuration(0)).toBeNull();
    expect(formatWorkDuration(400)).toBe("1s");
    expect(formatWorkDuration(12_000)).toBe("12s");
    expect(formatWorkDuration(90_000)).toBe("1m 30s");
    expect(formatWorkDuration(3_600_000)).toBe("1h");
    expect(formatWorkDuration(3_660_000)).toBe("1h 1m");
  });
});

describe("workLogLabel", () => {
  it("matches the folded summary line", () => {
    expect(workLogLabel({ steps: 4, failed: 0, durationMs: 12_000 })).toBe("Worked for 12s · 4 steps");
    expect(workLogLabel({ steps: 4, failed: 1, durationMs: 12_000 })).toBe("Worked for 12s · 4 steps · 1 failed");
    expect(workLogLabel({ steps: 2, failed: 0, durationMs: null })).toBe("Worked · 2 steps");
    expect(workLogLabel({ steps: 1, failed: 0, durationMs: 1000 })).toBe("Worked for 1s · 1 step");
  });
});

describe("foldToolSteps", () => {
  it("folds a finished multi-tool run and leaves the reply outside it", () => {
    const fetch = tool({
      id: "c1",
      name: "fetch_url",
      result: JSON.stringify({ ok: true, url: "https://example.com" }),
      startedAt: 1_000,
      finishedAt: 4_000,
    });
    const memory = tool({
      id: "c2",
      name: "memory",
      result: JSON.stringify({ ok: true, message: "Updated USER." }),
      startedAt: 1_000,
      finishedAt: 13_000,
    });
    const blocks = foldToolSteps([
      { kind: "text", text: "Looking it up." },
      fetch,
      memory,
      { kind: "text", text: "Saved." },
    ]);
    expect(blocks.map((block) => block.kind)).toEqual(["item", "work", "item"]);
    const work = blocks[1];
    expect(work?.kind).toBe("work");
    if (work?.kind !== "work") return;
    expect(work.tools.map((part) => part.id)).toEqual(["c1", "c2"]);
    expect(work.tools[0]?.result).toBe(fetch.result);
    expect(work.tools[1]?.result).toBe(memory.result);
    expect(work.label).toBe("Worked for 12s · 2 steps");
    expect(work.id).toBe("work:c1");
  });

  it("leaves a single tool as its own card", () => {
    const only = tool({ id: "c1", name: "current_time" });
    const blocks = foldToolSteps([{ kind: "text", text: "Now." }, only]);
    expect(blocks).toEqual([
      { kind: "item", part: { kind: "text", text: "Now." } },
      { kind: "item", part: only },
    ]);
  });

  it("folds finished steps and keeps the step that is still running", () => {
    const doneA = tool({ id: "a", name: "fetch_url", startedAt: 10_000, finishedAt: 12_000 });
    const doneB = tool({ id: "b", name: "memory", startedAt: 10_000, finishedAt: 15_000 });
    const running = tool({ id: "c", name: "workspace_read", pending: true, result: undefined, ok: undefined });
    const blocks = foldToolSteps([doneA, doneB, running]);
    expect(blocks.map((block) => block.kind)).toEqual(["work", "item"]);
    expect(blocks[0]?.kind).toBe("work");
    if (blocks[0]?.kind === "work") {
      expect(blocks[0].label).toBe("Worked for 5s · 2 steps");
      expect(blocks[0].tools.map((part) => part.name)).toEqual(["fetch_url", "memory"]);
    }
    expect(blocks[1]).toEqual({ kind: "item", part: running });
  });

  it("does not fold one finished step that is still beside a running step", () => {
    const done = tool({ id: "a", name: "fetch_url" });
    const running = tool({ id: "b", name: "memory", pending: true, result: undefined });
    const blocks = foldToolSteps([done, running]);
    expect(blocks.map((block) => block.kind)).toEqual(["item", "item"]);
  });

  it("keeps a question, an image confirm, and generated pictures outside the log", () => {
    const before = [
      tool({ id: "a", name: "fetch_url" }),
      tool({ id: "b", name: "memory" }),
    ];
    const question = tool({
      id: "q",
      name: "ask_user",
      arguments: questionArgs,
      awaitingUser: false,
      result: JSON.stringify({ ok: true, answer: "Stay in Kyoto", option: "kyoto" }),
    });
    const after = [
      tool({ id: "c", name: "current_time" }),
      tool({ id: "d", name: "list_skills" }),
    ];
    const confirm = tool({
      id: "img",
      name: "image_generate",
      result: JSON.stringify({ needsConfirm: true, prompt: "A cedar desk", model: "gpt-image-2" }),
    });
    const pictures = tool({
      id: "pic",
      name: "image_generate",
      result: JSON.stringify({ ok: true, images: [{ url: "/api/images/1", prompt: "desk" }] }),
    });
    expect(isFoldableToolStep(question)).toBe(false);
    expect(isFoldableToolStep(confirm)).toBe(false);
    expect(isFoldableToolStep(pictures)).toBe(false);

    const split = foldToolSteps([...before, question, ...after]);
    expect(split.map((block) => (block.kind === "work" ? block.steps : block.part.kind === "tool" ? block.part.id : "text"))).toEqual([
      2,
      "q",
      2,
    ]);

    const visual = foldToolSteps([...before, confirm, pictures]);
    expect(visual.map((block) => (block.kind === "work" ? "work" : block.part.kind === "tool" ? block.part.id : "text"))).toEqual([
      "work",
      "img",
      "pic",
    ]);
  });

  it("counts a failed step in the summary and still keeps its result", () => {
    const failed = tool({
      id: "bad",
      name: "fetch_url",
      ok: false,
      result: JSON.stringify({ ok: false, error: "The page did not answer." }),
    });
    const blocks = foldToolSteps([
      tool({ id: "ok", name: "memory" }),
      failed,
      { kind: "reasoning", text: "Try the mirror." },
    ]);
    const work = blocks[0];
    expect(work?.kind).toBe("work");
    if (work?.kind !== "work") return;
    expect(work.failed).toBe(1);
    expect(work.label).toBe("Worked · 2 steps · 1 failed");
    expect(work.tools[1]?.result).toContain("The page did not answer.");
    expect(blocks[1]).toEqual({ kind: "item", part: { kind: "reasoning", text: "Try the mirror." } });
  });

  it("keeps a grouped transcript's results and measures the stored clock", () => {
    const stored = (partial: Partial<StoredMessage> & Pick<StoredMessage, "id" | "seq" | "role">): StoredMessage => ({
      sessionId: "s",
      content: "",
      toolCalls: null,
      toolCallId: null,
      toolName: null,
      reasoning: null,
      attachments: [],
      createdAt: partial.seq,
      ...partial,
    });
    const items = groupMessages([
      stored({ id: "u", seq: 1, role: "user", content: "Check both.", createdAt: 1_000 }),
      stored({
        id: "a",
        seq: 2,
        role: "assistant",
        content: "Looking.",
        createdAt: 2_000,
        toolCalls: [
          { id: "c1", name: "memory", arguments: "{}" },
          { id: "c2", name: "fetch_url", arguments: "{\"url\":\"https://example.com\"}" },
        ],
      }),
      stored({
        id: "t1",
        seq: 3,
        role: "tool",
        toolCallId: "c1",
        toolName: "memory",
        content: JSON.stringify({ ok: true, message: "Updated USER." }),
        createdAt: 5_000,
      }),
      stored({
        id: "t2",
        seq: 4,
        role: "tool",
        toolCallId: "c2",
        toolName: "fetch_url",
        content: JSON.stringify({ ok: true, url: "https://example.com" }),
        createdAt: 14_000,
      }),
      stored({ id: "a2", seq: 5, role: "assistant", content: "Done.", createdAt: 14_100 }),
    ]);
    const turn = items[1];
    expect(turn?.kind).toBe("assistant");
    if (turn?.kind !== "assistant") return;
    const blocks = foldToolSteps(turn.parts);
    const work = blocks.find((block) => block.kind === "work");
    expect(work?.kind).toBe("work");
    if (work?.kind !== "work") return;
    expect(work.label).toBe("Worked for 12s · 2 steps");
    expect(work.tools.map((part) => part.result)).toEqual([
      JSON.stringify({ ok: true, message: "Updated USER." }),
      JSON.stringify({ ok: true, url: "https://example.com" }),
    ]);
    expect(blocks.filter((block) => block.kind === "item").map((block) => block.kind === "item" && block.part.kind === "text" ? block.part.text : "")).toEqual([
      "Looking.",
      "Done.",
    ]);
  });

  it("splits the log when prose sits between tool runs", () => {
    const blocks = foldToolSteps([
      tool({ id: "a", name: "fetch_url" }),
      { kind: "text", text: "Next lookup." },
      tool({ id: "b", name: "memory" }),
      tool({ id: "c", name: "current_time" }),
    ]);
    expect(blocks.map((block) => block.kind)).toEqual(["item", "item", "work"]);
  });
});
