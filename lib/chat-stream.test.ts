import { beforeEach, describe, expect, it, vi } from "vitest";

import { createDetachedChatStream } from "@/lib/chat-stream";
import { claimRun, completionSignal, finishRun, runActive, runDraft, stopRun } from "@/lib/runs";
import { makeHome } from "@/lib/test-home";

beforeEach(() => {
  makeHome();
  finishRun("session-stream");
  finishRun("session-stop");
});

describe("detached chat stream", () => {
  it("keeps the turn running after the client cancels the stream", async () => {
    const stop = claimRun("session-stream");
    expect(stop).not.toBeNull();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let finished = false;
    const stream = createDetachedChatStream({
      sessionId: "session-stream",
      run: async (emit) => {
        emit({ type: "iteration", n: 1, max: 8, phase: "tools" });
        emit({ type: "reasoning", text: "still going" });
        await gate;
        emit({ type: "delta", text: "finished" });
        finished = true;
      },
    });

    const reader = stream.getReader();
    const first = await reader.read();
    expect(first.done).toBe(false);
    await reader.cancel();

    expect(stop!.signal.aborted).toBe(false);
    expect(runActive("session-stream")).toBe(true);
    expect(runDraft("session-stream")?.reasoning).toBe("still going");
    expect(runDraft("session-stream")?.status).toBe("Thinking");

    release();
    await vi.waitFor(() => {
      expect(finished).toBe(true);
      expect(runActive("session-stream")).toBe(false);
    });
  });

  it("stops the turn only through stopRun", async () => {
    const stop = claimRun("session-stop");
    expect(stop).not.toBeNull();
    const signal = completionSignal("session-stop", stop!.signal);
    const aborted = new Promise<boolean>((resolve) => {
      signal.addEventListener("abort", () => resolve(true), { once: true });
    });

    expect(stopRun("session-stop")).toBe(true);
    expect(await aborted).toBe(true);
    expect(stop!.signal.aborted).toBe(true);
    expect(runActive("session-stop")).toBe(false);
    expect(stopRun("session-stop")).toBe(false);
  });
});
