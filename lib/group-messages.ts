import { ASK_USER_NAME } from "@/lib/ask-user";
import { foldReasoningBlocks } from "@/lib/reasoning";
import type { StoredMessage, ToolCallRecord } from "@/lib/types";

export type ToolPart = {
  kind: "tool";
  id: string;
  name: string;
  arguments: string;
  result?: string;
  pending?: boolean;
  /** Plan-mode ask_user is waiting for the user, not for a tool process. */
  awaitingUser?: boolean;
  ok?: boolean;
  status?: string;
  /** When the model issued this call. */
  startedAt?: number;
  /** When the tool result was stored. */
  finishedAt?: number;
};

export type TranscriptItem =
  | {
      kind: "user";
      id: string;
      content: string;
      attachments: { name: string; kind: "text" | "image"; dataUrl?: string }[];
    }
  | { kind: "note"; id: string; content: string }
  | {
      kind: "assistant";
      id: string;
      reasoning: string[];
      parts: Array<{ kind: "text"; text: string } | ToolPart>;
    };

export function groupMessages(messages: StoredMessage[]): TranscriptItem[] {
  const items: TranscriptItem[] = [];
  let current: Extract<TranscriptItem, { kind: "assistant" }> | null = null;

  const flush = () => {
    if (current && (current.parts.length > 0 || current.reasoning.length > 0)) items.push(current);
    current = null;
  };

  for (const message of messages) {
    if (message.role === "user") {
      flush();
      items.push({
        kind: "user",
        id: message.id,
        content: message.content,
        attachments: (message.attachments ?? []).map((item) => ({
          name: item.name,
          kind: item.kind,
          dataUrl: item.dataUrl,
        })),
      });
      continue;
    }
    if (message.role === "note") {
      flush();
      items.push({ kind: "note", id: message.id, content: message.content });
      continue;
    }
    if (!current) {
      current = { kind: "assistant", id: message.id, reasoning: [], parts: [] };
    }
    if (message.role === "assistant") {
      if (message.reasoning) current.reasoning = foldReasoningBlocks(current.reasoning, message.reasoning);
      if (message.content.trim()) current.parts.push({ kind: "text", text: message.content });
      for (const call of message.toolCalls ?? []) {
        current.parts.push(toolPart(call, message.createdAt));
      }
      continue;
    }
    const part = [...current.parts].reverse().find((item) => item.kind === "tool" && item.id === message.toolCallId);
    if (part && part.kind === "tool") {
      part.result = message.content;
      part.pending = false;
      part.awaitingUser = false;
      part.ok = toolOk(message.content);
      part.finishedAt = message.createdAt;
    } else {
      current.parts.push({
        kind: "tool",
        id: message.toolCallId || message.id,
        name: message.toolName || "tool",
        arguments: "",
        result: message.content,
        pending: false,
        ok: toolOk(message.content),
        startedAt: message.createdAt,
        finishedAt: message.createdAt,
      });
    }
  }
  flush();
  return items;
}

function toolPart(call: ToolCallRecord, startedAt: number): ToolPart {
  const awaitingUser = call.name === ASK_USER_NAME;
  return {
    kind: "tool",
    id: call.id,
    name: call.name,
    arguments: call.arguments,
    pending: !awaitingUser,
    awaitingUser,
    startedAt,
  };
}

function toolOk(content: string): boolean {
  try {
    const parsed = JSON.parse(content) as { ok?: boolean };
    return parsed.ok !== false;
  } catch {
    return true;
  }
}
