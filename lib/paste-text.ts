/**
 * Chat messages are refused above this length (`app/api/chat/route.ts`, `lib/agent.ts`).
 * A paste at least `LONG_PASTE_CHARS` long is filed as text instead, so the body
 * does not consume that budget. 4,000 characters is about a page: a sentence or a
 * short snippet stays in the composer.
 */
export const CHAT_MESSAGE_MAX_CHARS = 32_000;

/** Same ceiling `prepareAttachments` enforces for a text file. */
export const ATTACHMENT_TEXT_MAX_CHARS = 80_000;

export const LONG_PASTE_CHARS = 4_000;

export const MAX_COMPOSER_ATTACHMENTS = 4;

export function pastedTextFilename(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `pasted-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.txt`;
}

export function uniquePastedFilename(date: Date, existingNames: readonly string[]): string {
  const base = pastedTextFilename(date);
  if (!existingNames.includes(base)) return base;
  const stem = base.slice(0, -".txt".length);
  let n = 2;
  while (existingNames.includes(`${stem}-${n}.txt`)) n += 1;
  return `${stem}-${n}.txt`;
}

/**
 * Text a single edit inserted. `without` is the result with that insertion removed
 * and any replaced selection left deleted.
 */
export function insertedText(before: string, after: string): { inserted: string; without: string } | null {
  if (after.length <= before.length) return null;
  let start = 0;
  const maxStart = Math.min(before.length, after.length);
  while (start < maxStart && before[start] === after[start]) start += 1;
  let beforeEnd = before.length;
  let afterEnd = after.length;
  while (beforeEnd > start && afterEnd > start && before[beforeEnd - 1] === after[afterEnd - 1]) {
    beforeEnd -= 1;
    afterEnd -= 1;
  }
  const inserted = after.slice(start, afterEnd);
  if (!inserted) return null;
  const without = before.slice(0, start) + before.slice(beforeEnd);
  return { inserted, without };
}

export type PasteClipboard = {
  fileCount: number;
  fileItemCount: number;
  text: string;
};

/** Plain text from a paste. Files and images stay on the browser's existing path. */
export function plainTextFromPaste(clipboard: PasteClipboard): string | null {
  if (clipboard.fileCount > 0 || clipboard.fileItemCount > 0) return null;
  return clipboard.text ? clipboard.text : null;
}

export type PasteDecision =
  | { action: "insert" }
  | { action: "attach"; name: string; text: string; draft: string }
  | { action: "reject"; error: string; draft: string };

export function decidePlainPaste(input: {
  before: string;
  after: string;
  pasted: string;
  existingNames: readonly string[];
  attachmentCount: number;
  now: Date;
}): PasteDecision {
  if (input.pasted.length < LONG_PASTE_CHARS) return { action: "insert" };
  let draft = input.before;
  if (input.after !== input.before) {
    const found = insertedText(input.before, input.after);
    if (found && found.inserted === input.pasted) draft = found.without;
  }
  if (input.attachmentCount >= MAX_COMPOSER_ATTACHMENTS) {
    return { action: "reject", error: "Attach at most 4 files.", draft };
  }
  if (input.pasted.length > ATTACHMENT_TEXT_MAX_CHARS) {
    return {
      action: "reject",
      error: `That paste is ${input.pasted.length} characters. Text attachments stop at ${ATTACHMENT_TEXT_MAX_CHARS}. Nothing was attached.`,
      draft,
    };
  }
  return {
    action: "attach",
    name: uniquePastedFilename(input.now, input.existingNames),
    text: input.pasted,
    draft,
  };
}
