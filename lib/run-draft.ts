import type { AgentEvent } from "@/lib/types";

/** Text the model has produced in the current pass and not yet stored as a message. */
export type RunDraft = {
  text: string;
  reasoning: string;
  status: string;
};

export function emptyDraft(): RunDraft {
  return { text: "", reasoning: "", status: "Thinking" };
}

export function noteDraft(draft: RunDraft, event: AgentEvent): RunDraft {
  switch (event.type) {
    case "delta":
      return { ...draft, text: draft.text + event.text, status: "Writing" };
    case "reasoning":
      return {
        ...draft,
        reasoning: draft.reasoning + event.text,
        status: draft.text ? draft.status : "Thinking",
      };
    case "iteration":
      return {
        text: event.n > 1 ? "" : draft.text,
        reasoning: event.n > 1 ? "" : draft.reasoning,
        status: event.phase === "answer" ? "Writing the answer" : "Thinking",
      };
    case "tool_call":
      return { text: "", reasoning: "", status: `Running ${event.call.name}` };
    case "partial":
      return { text: "", reasoning: "", status: "Steering" };
    case "subagent":
      return { ...draft, status: event.detail };
    case "compaction":
      return {
        ...draft,
        status: event.mode === "model" ? "Compacting earlier context" : "Compacting without the model",
      };
    case "note":
    case "done":
    case "error":
      return { text: "", reasoning: "", status: draft.status };
    default:
      return draft;
  }
}

/** Hide draft text that is already the latest saved assistant message. */
export function unpersistedDraft(
  messages: Array<{ role: string; content: string; reasoning: string | null }>,
  draft: RunDraft | null,
): RunDraft | null {
  if (!draft) return null;
  const last = [...messages].reverse().find((message) => message.role === "assistant");
  const text = last && draft.text && last.content === draft.text ? "" : draft.text;
  const reasoning =
    last && draft.reasoning && (last.reasoning ?? "") === draft.reasoning ? "" : draft.reasoning;
  return { text, reasoning, status: draft.status || "Thinking" };
}
