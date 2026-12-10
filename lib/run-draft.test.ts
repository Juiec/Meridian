import { describe, expect, it } from "vitest";

import { emptyDraft, noteDraft, unpersistedDraft } from "@/lib/run-draft";

describe("run draft", () => {
  it("keeps reasoning as thinking and clears it once the pass is stored", () => {
    let draft = emptyDraft();
    draft = noteDraft(draft, { type: "iteration", n: 1, max: 8, phase: "tools" });
    draft = noteDraft(draft, { type: "reasoning", text: "still " });
    draft = noteDraft(draft, { type: "reasoning", text: "going" });
    expect(draft).toEqual({ text: "", reasoning: "still going", status: "Thinking" });

    const hidden = unpersistedDraft(
      [{ role: "assistant", content: "", reasoning: "still going" }],
      draft,
    );
    expect(hidden?.reasoning).toBe("");
    expect(hidden?.status).toBe("Thinking");
  });

  it("drops the previous pass when the next one starts", () => {
    let draft = noteDraft(emptyDraft(), { type: "delta", text: "First." });
    draft = noteDraft(draft, { type: "iteration", n: 2, max: 8, phase: "answer" });
    draft = noteDraft(draft, { type: "delta", text: "Second." });
    expect(draft.text).toBe("Second.");
    expect(draft.status).toBe("Writing");
  });

  it("clears streamed text once a tool call has stored it", () => {
    let draft = noteDraft(emptyDraft(), { type: "delta", text: "Looking." });
    draft = noteDraft(draft, {
      type: "tool_call",
      call: { id: "1", name: "current_time", arguments: "{}" },
    });
    expect(draft.text).toBe("");
    expect(draft.status).toBe("Running current_time");
  });
});
