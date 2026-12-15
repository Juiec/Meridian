import { describe, expect, it } from "vitest";

import {
  CONTINUE_FROM_TOOLS,
  TOOL_PASS_REASONING_TOKENS,
  absorbStreamedThinking,
  assistantApiMessage,
  createThoughtSplitter,
  extractThinking,
  carryThinking,
  foldReasoningBlocks,
  freshThinking,
  mergeReasoningDelta,
  passReasoningTokens,
  reasoningInOpenRound,
  reasoningIsLooping,
  repeatedStep,
  takeReasoning,
  withPassInstructions,
} from "@/lib/reasoning";
import type { StoredMessage } from "@/lib/types";

function stored(partial: Partial<StoredMessage> & Pick<StoredMessage, "role">): StoredMessage {
  return {
    id: partial.id ?? "m",
    sessionId: "s",
    seq: partial.seq ?? 1,
    content: "",
    toolCalls: null,
    toolCallId: null,
    toolName: null,
    reasoning: null,
    attachments: [],
    createdAt: 0,
    ...partial,
  };
}

describe("reasoning stream", () => {
  it("replaces the buffer when a chunk is the full text so far", () => {
    const first = takeReasoning("", "I should check the clock");
    const second = takeReasoning(first.buffer, "I should check the clock before answering");
    expect(second.buffer).toBe("I should check the clock before answering");
    expect(second.addition).toBe(" before answering");
    expect(mergeReasoningDelta(second.buffer, second.buffer)).toBe(second.buffer);
  });

  it("keeps a short delta that happens to be a prefix", () => {
    expect(mergeReasoningDelta("I should read the file", "I")).toBe("I should read the fileI");
  });

  it("pulls a closed think block out of the reply and keeps an unclosed one as thinking", () => {
    expect(extractThinking("<think>\nRead the clock.\n</think>\n\nChecking.")).toEqual({
      prose: "Checking.",
      thinking: "Read the clock.",
    });
    expect(extractThinking("Answer so far.<think>still going")).toEqual({
      prose: "Answer so far.",
      thinking: "still going",
    });
  });

  it("holds a think tag split across chunks", () => {
    const splitter = createThoughtSplitter();
    expect(splitter.push("Hello <thi")).toEqual({ prose: "Hello ", thinking: "" });
    expect(splitter.push("nk>plan</think> Done")).toEqual({ prose: " Done", thinking: "plan" });
    expect(splitter.flush()).toEqual({ prose: "", thinking: "" });
  });

  it("treats an unclosed think at the end of the stream as thinking", () => {
    const splitter = createThoughtSplitter();
    expect(splitter.push("<think>not done")).toEqual({ prose: "", thinking: "not done" });
    const held = createThoughtSplitter();
    expect(held.push("<think>not </thi")).toEqual({ prose: "", thinking: "not " });
    expect(held.flush()).toEqual({ prose: "", thinking: "</thi" });
  });

  it("does not append a think body the reasoning channel already has", () => {
    const absorbed = absorbStreamedThinking("Read the clock.", "Read the clock.");
    expect(absorbed).toEqual({ buffer: "Read the clock.", addition: "" });
  });

  it("stops when the same span is written twice in a row", () => {
    const span = "x".repeat(60);
    expect(reasoningIsLooping(span)).toBe(false);
    expect(reasoningIsLooping(span.repeat(4))).toBe(true);
  });
});

describe("reasoning in the tool loop", () => {
  it("caps tool passes and keeps the endpoint budget for the answer", () => {
    expect(passReasoningTokens(262_144, true)).toBe(TOOL_PASS_REASONING_TOKENS);
    expect(passReasoningTokens(262_144, false)).toBe(262_144);
    expect(passReasoningTokens(1_024, true)).toBe(1_024);
    expect(passReasoningTokens(null, true)).toBeUndefined();
  });

  it("adds the continuation only after the first tool pass", () => {
    expect(withPassInstructions("System", 1, false)).toBe("System");
    expect(withPassInstructions("System", 2, false)).toBe(`System\n\n${CONTINUE_FROM_TOOLS}`);
    expect(withPassInstructions("System", 2, true)).toBe("System");
  });

  it("sends reasoning_content only for tool calls in the open turn", () => {
    const history = [
      stored({ id: "u0", seq: 1, role: "user", content: "Earlier" }),
      stored({
        id: "a0",
        seq: 2,
        role: "assistant",
        content: "",
        reasoning: "Old plan.",
        toolCalls: [{ id: "c0", name: "current_time", arguments: "{}" }],
      }),
      stored({ id: "u1", seq: 3, role: "user", content: "Now" }),
      stored({
        id: "a1",
        seq: 4,
        role: "assistant",
        content: "<think>Check.</think>",
        reasoning: "Check the clock.",
        toolCalls: [{ id: "c1", name: "current_time", arguments: "{}" }],
      }),
    ];
    expect(reasoningInOpenRound(history, 1)).toBe(false);
    expect(reasoningInOpenRound(history, 3)).toBe(true);
    const older = assistantApiMessage(history[1], false);
    expect(older?.content).toBeNull();
    expect(older?.reasoning_content).toBeUndefined();
    expect(assistantApiMessage(history[3], true)).toMatchObject({
      content: null,
      reasoning_content: "Check the clock.",
    });
    expect(assistantApiMessage(history[3], true)?.content).toBeNull();
  });

  it("drops a reasoning-only message from the model history", () => {
    const message = stored({ id: "a", role: "assistant", content: "", reasoning: "Still thinking." });
    expect(assistantApiMessage(message, false)).toBeNull();
  });

  it("treats a repeated tool signature as a stall", () => {
    const history = [
      stored({ id: "u", role: "user", content: "Time?" }),
      stored({
        id: "a",
        role: "assistant",
        reasoning: "Check the clock.",
        toolCalls: [{ id: "c1", name: "current_time", arguments: "{}" }],
      }),
    ];
    expect(
      repeatedStep(history, "A different plan.", [{ id: "c2", name: "current_time", arguments: "{}" }]),
    ).toBe(true);
    expect(
      repeatedStep(history, "Read the file next.", [{ id: "c2", name: "workspace_read", arguments: "{\"path\":\"a\"}" }]),
    ).toBe(false);
  });
});

describe("reasoning blocks", () => {
  it("keeps the longer copy when the next think extends the previous one", () => {
    const short = "I should read the file and report what it says to the user.";
    const longer = `${short} Then I should answer.`;
    expect(foldReasoningBlocks([short], longer)).toEqual([longer]);
    expect(foldReasoningBlocks([short], "A different plan about the map and the weather.")).toEqual([
      short,
      "A different plan about the map and the weather.",
    ]);
  });

  it("keeps only the new sentences when a later pass continues the earlier thought", () => {
    const short = "I should read the file and report what it says to the user.";
    const later = `${short}\n\nThen I should answer.`;
    expect(freshThinking(null, short)).toBe(short);
    expect(freshThinking(short, short)).toBeNull();
    expect(freshThinking(short, later)).toBe("Then I should answer.");
    expect(freshThinking(later, short)).toBeNull();
    expect(freshThinking(short, "A different plan about the map and the weather.")).toBe(
      "A different plan about the map and the weather.",
    );
    expect(carryThinking(short, later)).toBe(later);
    expect(carryThinking(later, short)).toBe(later);
  });
});
