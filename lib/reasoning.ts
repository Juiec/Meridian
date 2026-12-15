import type { ApiMessage } from "@/lib/lmstudio";
import type { StoredMessage, ToolCallRecord } from "@/lib/types";

/** Thinking cap while tools are still offered. The endpoint budget applies on the answer pass. */
export const TOOL_PASS_REASONING_TOKENS = 4_096;

export const CONTINUE_FROM_TOOLS =
  "Tool results are above. Continue from them. Call the next tool or answer.";

export const REPEATED_STEP =
  "That step repeated. Answer now from the results you have. Do not call tools.";

const THINK_OPEN = "<think>";
const THINK_CLOSE = "</think>";
const REPLAY_MIN = 48;
const LOOP_MIN = 240;
const LOOP_TAIL = 120;
const PREFIX_KEY = 240;
const NEAR_COPY_MIN = 48;

type HistoryMessage = {
  role: string;
  content?: string;
  reasoning?: string | null;
  toolCalls?: Array<Pick<ToolCallRecord, "name" | "arguments">> | null;
};

export function passReasoningTokens(
  configured: number | null | undefined,
  toolsOffered: boolean,
): number | undefined {
  if (!configured || configured <= 0) return undefined;
  if (!toolsOffered) return configured;
  return Math.min(configured, TOOL_PASS_REASONING_TOKENS);
}

export function withPassInstructions(system: string, pass: number, forceText: boolean): string {
  if (pass > 1 && !forceText) return `${system}\n\n${CONTINUE_FROM_TOOLS}`;
  return system;
}

/** A later chunk that already contains the buffer is a cumulative snapshot, not a new delta. */
export function mergeReasoningDelta(buffer: string, chunk: string): string {
  if (!chunk) return buffer;
  if (!buffer) return chunk;
  if (chunk.startsWith(buffer)) return chunk;
  if (chunk.length >= REPLAY_MIN && buffer.startsWith(chunk)) return buffer;
  return buffer + chunk;
}

export function takeReasoning(
  buffer: string,
  chunk: string,
): { buffer: string; addition: string; looping: boolean } {
  const next = mergeReasoningDelta(buffer, chunk);
  const addition = next.startsWith(buffer) ? next.slice(buffer.length) : "";
  return { buffer: next, addition, looping: reasoningIsLooping(next) };
}

export function mergeDistinct(base: string, extra: string): string {
  const next = extra.trim();
  if (!next) return base;
  const have = base.trim();
  if (!have) return next;
  if (have.includes(next)) return have;
  if (next.includes(have)) return next;
  return `${have}\n\n${next}`;
}

export function absorbStreamedThinking(buffer: string, chunk: string): { buffer: string; addition: string } {
  const next = mergeDistinct(buffer, chunk);
  if (next === buffer) return { buffer, addition: "" };
  const addition = next.startsWith(buffer) ? next.slice(buffer.length).replace(/^\n+/, "") : chunk.trim();
  return { buffer: next, addition };
}

export function extractThinking(text: string): { prose: string; thinking: string } {
  if (!text.toLowerCase().includes(THINK_OPEN)) return { prose: text, thinking: "" };
  let prose = "";
  let thinking = "";
  let cursor = 0;
  const lower = text.toLowerCase();
  while (cursor < text.length) {
    const open = lower.indexOf(THINK_OPEN, cursor);
    if (open === -1) {
      prose += text.slice(cursor);
      break;
    }
    prose += text.slice(cursor, open);
    const body = open + THINK_OPEN.length;
    const close = lower.indexOf(THINK_CLOSE, body);
    if (close === -1) {
      thinking += text.slice(body);
      cursor = text.length;
      break;
    }
    thinking += text.slice(body, close);
    cursor = close + THINK_CLOSE.length;
  }
  return { prose: prose.trim(), thinking: thinking.trim() };
}

function partialTagHold(buffer: string, tag: string): number {
  const max = Math.min(buffer.length, tag.length - 1);
  const lower = buffer.toLowerCase();
  for (let size = max; size > 0; size -= 1) {
    if (tag.startsWith(lower.slice(-size))) return size;
  }
  return 0;
}

/** Split `<think>` out of a live reply so the answer channel stays prose. */
export function createThoughtSplitter(): {
  push(chunk: string): { prose: string; thinking: string };
  flush(): { prose: string; thinking: string };
} {
  let pending = "";
  let inThink = false;

  const push = (chunk: string) => {
    pending += chunk;
    let prose = "";
    let thinking = "";
    while (pending.length > 0) {
      const lower = pending.toLowerCase();
      if (!inThink) {
        const open = lower.indexOf(THINK_OPEN);
        if (open === -1) {
          const hold = partialTagHold(pending, THINK_OPEN);
          prose += pending.slice(0, pending.length - hold);
          pending = pending.slice(pending.length - hold);
          break;
        }
        prose += pending.slice(0, open);
        pending = pending.slice(open + THINK_OPEN.length);
        inThink = true;
        continue;
      }
      const close = lower.indexOf(THINK_CLOSE);
      if (close === -1) {
        const hold = partialTagHold(pending, THINK_CLOSE);
        thinking += pending.slice(0, pending.length - hold);
        pending = pending.slice(pending.length - hold);
        break;
      }
      thinking += pending.slice(0, close);
      pending = pending.slice(close + THINK_CLOSE.length);
      inThink = false;
    }
    return { prose, thinking };
  };

  return {
    push,
    flush() {
      if (!pending) return { prose: "", thinking: "" };
      const rest = pending;
      pending = "";
      if (inThink) {
        inThink = false;
        return { prose: "", thinking: rest };
      }
      return { prose: rest, thinking: "" };
    },
  };
}

export function reasoningIsLooping(text: string): boolean {
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length < LOOP_MIN) return false;
  const window = compact.length > 2_400 ? compact.slice(-2_400) : compact;
  const tail = window.slice(-LOOP_TAIL);
  const earlier = window.slice(0, -LOOP_TAIL);
  const at = earlier.lastIndexOf(tail);
  if (at < 0) return false;
  return earlier.length - at === LOOP_TAIL;
}

function reasoningKey(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, PREFIX_KEY).toLowerCase();
}

function sameCalls(
  prev: Array<Pick<ToolCallRecord, "name" | "arguments">>,
  next: Array<Pick<ToolCallRecord, "name" | "arguments">>,
): boolean {
  if (prev.length === 0 || next.length === 0 || prev.length !== next.length) return false;
  return prev.every((call, index) => call.name === next[index]?.name && call.arguments === next[index]?.arguments);
}

/** True when this pass restates the previous think or issues the same tool call. */
export function repeatedStep(history: HistoryMessage[], reasoning: string, toolCalls: ToolCallRecord[]): boolean {
  let lastUser = -1;
  history.forEach((message, index) => {
    if (message.role === "user") lastUser = index;
  });
  const prior = [...history.slice(lastUser + 1)].reverse().find((message) => message.role === "assistant");
  if (!prior) return false;
  const prevKey = reasoningKey(prior.reasoning ?? "");
  const nextKey = reasoningKey(reasoning);
  if (prevKey && nextKey && prevKey === nextKey) return true;
  return sameCalls(prior.toolCalls ?? [], toolCalls);
}

function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function nearCopy(a: string, b: string): boolean {
  const left = normalize(a);
  const right = normalize(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left];
  if (shorter.length < NEAR_COPY_MIN) return false;
  return longer.startsWith(shorter);
}

export function foldReasoningBlocks(blocks: string[], next: string): string[] {
  const incoming = next.trim();
  if (!incoming) return blocks;
  const last = blocks[blocks.length - 1];
  if (!last) return [incoming];
  if (!nearCopy(last, incoming)) return [...blocks, incoming];
  const kept = incoming.length >= last.length ? incoming : last;
  return [...blocks.slice(0, -1), kept];
}

/**
 * The part of a later thought that is not already on screen.
 * A pass that only restates the previous thought adds nothing.
 * A pass that continues it contributes the new sentences.
 */
export function freshThinking(previous: string | null, incoming: string): string | null {
  const text = incoming.trim();
  if (!text) return null;
  if (!previous?.trim()) return text;
  const prev = normalize(previous);
  const next = normalize(text);
  if (!next || prev.startsWith(next)) return null;
  if (!next.startsWith(prev)) return text;
  const rest = next.slice(prev.length).trim();
  if (!rest) return null;
  const pattern = rest
    .split(" ")
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  const found = new RegExp(pattern, "i").exec(text);
  if (!found || found.index === undefined) return rest;
  return text.slice(found.index).trim();
}

/** The full thought the next pass should be compared against. */
export function carryThinking(previous: string | null, incoming: string): string | null {
  const text = incoming.trim();
  if (!text) return previous;
  if (!previous?.trim()) return text;
  const prev = normalize(previous);
  const next = normalize(text);
  if (next.startsWith(prev) || prev.startsWith(next)) return next.length >= prev.length ? text : previous;
  return text;
}

/** Tool-call steps in the current user turn keep reasoning_content. Older turns omit it. */
export function reasoningInOpenRound(messages: HistoryMessage[], index: number): boolean {
  const message = messages[index];
  if (!message || message.role !== "assistant" || !(message.toolCalls?.length)) return false;
  if (!message.reasoning?.trim()) return false;
  let lastUser = -1;
  for (let i = 0; i < messages.length; i += 1) {
    if (messages[i]?.role === "user") lastUser = i;
  }
  return index > lastUser;
}

export function assistantApiMessage(message: StoredMessage, includeReasoning: boolean): ApiMessage | null {
  const calls = message.toolCalls ?? [];
  const prose = extractThinking(message.content).prose.trim();
  if (calls.length === 0 && !prose) return null;
  const reasoning = includeReasoning ? message.reasoning?.trim() : "";
  return {
    role: "assistant",
    content: calls.length > 0 ? prose || null : prose,
    tool_calls: calls.length
      ? calls.map((call) => ({
          id: call.id,
          type: "function" as const,
          function: { name: call.name, arguments: call.arguments || "{}" },
        }))
      : undefined,
    ...(reasoning ? { reasoning_content: reasoning } : {}),
  };
}
