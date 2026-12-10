import { isAskUserQuestion } from "@/lib/ask-user";
import type { ToolPart } from "@/lib/group-messages";

/** A transcript fragment the work log can sit between. */
export type StepPart =
  | { kind: "text"; text: string }
  | { kind: "reasoning"; text: string }
  | ToolPart;

export type WorkLogBlock = {
  kind: "work";
  id: string;
  tools: ToolPart[];
  steps: number;
  failed: number;
  durationMs: number | null;
  label: string;
};

export type FoldedStep<T extends StepPart = StepPart> = { kind: "item"; part: T } | WorkLogBlock;

/** One finished card is still a card. Two or more consecutive steps become a work log. */
const FOLD_AT = 2;

export function formatWorkDuration(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes < 60) return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`;
  const hours = Math.floor(minutes / 60);
  const minuteRest = minutes % 60;
  return minuteRest === 0 ? `${hours}h` : `${hours}h ${minuteRest}m`;
}

export function workLogLabel(input: { steps: number; failed: number; durationMs: number | null }): string {
  const steps = `${input.steps} ${input.steps === 1 ? "step" : "steps"}`;
  const failed = input.failed > 0 ? ` · ${input.failed} failed` : "";
  const duration = input.durationMs === null ? null : formatWorkDuration(input.durationMs);
  if (duration) return `Worked for ${duration} · ${steps}${failed}`;
  return `Worked · ${steps}${failed}`;
}

function imageNeedsConfirm(result?: string): boolean {
  if (!result) return false;
  try {
    const parsed = JSON.parse(result) as { needsConfirm?: boolean };
    return parsed.needsConfirm === true;
  } catch {
    return false;
  }
}

function hasGeneratedImages(part: ToolPart): boolean {
  if (part.name !== "image_generate" || !part.result) return false;
  try {
    const parsed = JSON.parse(part.result) as { ok?: boolean; images?: unknown };
    if (parsed.ok === false || !Array.isArray(parsed.images)) return false;
    return parsed.images.some(
      (item) => Boolean(item) && typeof item === "object" && typeof (item as { url?: unknown }).url === "string",
    );
  } catch {
    return false;
  }
}

/** Finished process steps fold. Anything the person still has to see or press stays a card. */
export function isFoldableToolStep(part: ToolPart): boolean {
  if (part.pending || part.awaitingUser) return false;
  if (isAskUserQuestion(part)) return false;
  if (imageNeedsConfirm(part.result)) return false;
  if (hasGeneratedImages(part)) return false;
  return true;
}

function workDuration(tools: ToolPart[]): number | null {
  let start = Infinity;
  let end = -Infinity;
  let found = false;
  for (const tool of tools) {
    const toolStart = tool.startedAt ?? tool.finishedAt;
    const toolEnd = tool.finishedAt ?? tool.startedAt;
    if (typeof toolStart !== "number" || typeof toolEnd !== "number") continue;
    found = true;
    start = Math.min(start, toolStart);
    end = Math.max(end, toolEnd);
  }
  if (!found) return null;
  const ms = end - start;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return ms;
}

function workBlock(tools: ToolPart[], index: number): WorkLogBlock {
  const failed = tools.filter((tool) => tool.ok === false).length;
  const durationMs = workDuration(tools);
  const first = tools[0]?.id;
  return {
    kind: "work",
    id: first ? `work:${first}` : `work:${index}`,
    tools,
    steps: tools.length,
    failed,
    durationMs,
    label: workLogLabel({ steps: tools.length, failed, durationMs }),
  };
}

/**
 * Collapse consecutive finished tool steps into one work log.
 * A step that is still running stays after the log, so a live turn keeps its active card.
 */
export function foldToolSteps<T extends StepPart>(parts: readonly T[]): FoldedStep<T>[] {
  const blocks: FoldedStep<T>[] = [];
  let run: ToolPart[] = [];

  const flush = () => {
    if (run.length >= FOLD_AT) blocks.push(workBlock(run, blocks.length));
    else {
      for (const tool of run) blocks.push({ kind: "item", part: tool as T });
    }
    run = [];
  };

  for (const part of parts) {
    if (part.kind === "tool" && isFoldableToolStep(part)) {
      run.push(part);
      continue;
    }
    flush();
    blocks.push({ kind: "item", part });
  }
  flush();
  return blocks;
}
