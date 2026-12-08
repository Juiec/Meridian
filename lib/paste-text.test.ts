import { describe, expect, it } from "vitest";

import {
  ATTACHMENT_TEXT_MAX_CHARS,
  LONG_PASTE_CHARS,
  decidePlainPaste,
  insertedText,
  pastedTextFilename,
  plainTextFromPaste,
  uniquePastedFilename,
} from "@/lib/paste-text";

const now = new Date(2026, 11, 8, 14, 5, 9);

describe("long paste as text", () => {
  it("names the file from the local clock", () => {
    expect(pastedTextFilename(now)).toBe("pasted-20261208-140509.txt");
    expect(uniquePastedFilename(now, ["pasted-20261208-140509.txt"])).toBe("pasted-20261208-140509-2.txt");
  });

  it("leaves short snippets and file pastes alone", () => {
    expect(plainTextFromPaste({ fileCount: 0, fileItemCount: 0, text: "a short note" })).toBe("a short note");
    expect(plainTextFromPaste({ fileCount: 1, fileItemCount: 0, text: "x".repeat(LONG_PASTE_CHARS) })).toBeNull();
    expect(plainTextFromPaste({ fileCount: 0, fileItemCount: 1, text: "caption" })).toBeNull();
    const snippet = "function ship() { return true; }";
    expect(
      decidePlainPaste({
        before: "See ",
        after: `See ${snippet}`,
        pasted: snippet,
        existingNames: [],
        attachmentCount: 0,
        now,
      }).action,
    ).toBe("insert");
  });

  it("files a long paste and keeps it out of the draft", () => {
    const pasted = "Line\n".repeat(LONG_PASTE_CHARS / 5);
    expect(pasted.length).toBeGreaterThanOrEqual(LONG_PASTE_CHARS);
    const decision = decidePlainPaste({
      before: "Look at this. ",
      after: `Look at this. ${pasted}`,
      pasted,
      existingNames: [],
      attachmentCount: 0,
      now,
    });
    expect(decision).toMatchObject({
      action: "attach",
      name: "pasted-20261208-140509.txt",
      text: pasted,
      draft: "Look at this. ",
    });
    if (decision.action === "attach") expect(decision.draft.length).toBeLessThan(LONG_PASTE_CHARS);
  });

  it("finds a paste dropped into the middle of a draft", () => {
    const pasted = "p".repeat(LONG_PASTE_CHARS);
    const found = insertedText("AB", `A${pasted}B`);
    expect(found).toEqual({ inserted: pasted, without: "AB" });
  });

  it("refuses a paste over the text-attachment ceiling without keeping the body", () => {
    const pasted = "q".repeat(ATTACHMENT_TEXT_MAX_CHARS + 1);
    const decision = decidePlainPaste({
      before: "",
      after: pasted,
      pasted,
      existingNames: [],
      attachmentCount: 0,
      now,
    });
    expect(decision.action).toBe("reject");
    if (decision.action === "reject") expect(decision.draft).toBe("");
  });

  it("refuses a fifth attachment", () => {
    const pasted = "q".repeat(LONG_PASTE_CHARS);
    const decision = decidePlainPaste({
      before: "stay",
      after: "stay",
      pasted,
      existingNames: [],
      attachmentCount: 4,
      now,
    });
    expect(decision).toMatchObject({ action: "reject", draft: "stay", error: "Attach at most 4 files." });
  });
});
