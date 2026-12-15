import { describe, expect, it } from "vitest";

import { groupMessages } from "@/lib/group-messages";
import type { StoredMessage } from "@/lib/types";

function message(partial: Partial<StoredMessage> & Pick<StoredMessage, "id" | "seq" | "role">): StoredMessage {
  return {
    sessionId: "s",
    content: "",
    toolCalls: null,
    toolCallId: null,
    toolName: null,
    reasoning: null,
    attachments: [],
    createdAt: partial.seq,
    ...partial,
  };
}

describe("groupMessages", () => {
  it("folds a tool call and its result into one assistant turn", () => {
    const items = groupMessages([
      message({ id: "u", seq: 1, role: "user", content: "Remember this" }),
      message({
        id: "a",
        seq: 2,
        role: "assistant",
        content: "Saving it.",
        toolCalls: [{ id: "c1", name: "memory", arguments: "{}" }],
      }),
      message({
        id: "t",
        seq: 3,
        role: "tool",
        toolCallId: "c1",
        toolName: "memory",
        content: JSON.stringify({ ok: true, message: "Updated USER." }),
      }),
      message({ id: "a2", seq: 4, role: "assistant", content: "Done." }),
    ]);
    expect(items).toHaveLength(2);
    expect(items[1]?.kind).toBe("assistant");
    if (items[1]?.kind === "assistant") {
      expect(items[1].parts.map((part) => part.kind)).toEqual(["text", "tool", "text"]);
      const tool = items[1].parts[1];
      expect(tool?.kind).toBe("tool");
      if (tool?.kind === "tool") {
        expect(tool.ok).toBe(true);
        expect(tool.startedAt).toBe(2);
        expect(tool.finishedAt).toBe(3);
        expect(tool.result).toContain("Updated USER.");
      }
    }
  });

  it("keeps an unanswered plan question waiting instead of running", () => {
    const items = groupMessages([
      message({
        id: "a",
        seq: 1,
        role: "assistant",
        toolCalls: [
          {
            id: "q1",
            name: "ask_user",
            arguments: JSON.stringify({
              prompt: "Which way?",
              options: [
                { label: "Stay in Kyoto", value: "kyoto" },
                { label: "Add Osaka", value: "osaka" },
              ],
            }),
          },
        ],
      }),
    ]);
    expect(items[0]?.kind).toBe("assistant");
    if (items[0]?.kind !== "assistant") return;
    const part = items[0].parts[0];
    expect(part?.kind).toBe("tool");
    if (part?.kind === "tool") {
      expect(part.pending).toBe(false);
      expect(part.awaitingUser).toBe(true);
    }
  });

  it("places a later thought after the finished tasks", () => {
    const short = "I should read the file and report what it says to the user.";
    const later = `${short} Then answer.`;
    const items = groupMessages([
      message({ id: "u", seq: 1, role: "user", content: "Read it" }),
      message({
        id: "a1",
        seq: 2,
        role: "assistant",
        reasoning: short,
        toolCalls: [{ id: "c1", name: "workspace_read", arguments: "{}" }],
      }),
      message({ id: "t", seq: 3, role: "tool", toolCallId: "c1", toolName: "workspace_read", content: "body" }),
      message({ id: "a2", seq: 4, role: "assistant", reasoning: later, content: "Done." }),
    ]);
    expect(items[1]?.kind).toBe("assistant");
    if (items[1]?.kind !== "assistant") return;
    expect(items[1].parts.map((part) => part.kind)).toEqual(["reasoning", "tool", "reasoning", "text"]);
    expect(items[1].parts[0]).toEqual({ kind: "reasoning", text: short });
    expect(items[1].parts[2]).toEqual({ kind: "reasoning", text: later });
  });
});
