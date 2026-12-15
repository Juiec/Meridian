import { messageOf } from "@/lib/errors";
import { finishRun, noteRunEvent } from "@/lib/runs";
import { insertMessage } from "@/lib/sessions";
import { encodeSse } from "@/lib/sse";
import type { AgentEvent } from "@/lib/types";

/**
 * Stream events to the browser, and keep the turn going if the browser leaves.
 * `cancel` only stops writing. It does not abort the run. Stop does that.
 */
export function createDetachedChatStream(input: {
  sessionId: string;
  run: (emit: (event: AgentEvent) => void) => Promise<void>;
}): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let detached = false;
  return new ReadableStream({
    async start(controller) {
      const emit = (event: AgentEvent): boolean => {
        noteRunEvent(input.sessionId, event);
        if (detached) return false;
        try {
          controller.enqueue(encoder.encode(encodeSse(event.type, event)));
          return true;
        } catch {
          detached = true;
          return false;
        }
      };
      try {
        await input.run((event) => {
          emit(event);
        });
      } catch (err) {
        const message = messageOf(err);
        if (!emit({ type: "error", message })) {
          try {
            insertMessage({ sessionId: input.sessionId, role: "note", content: message });
          } catch {
            // The session may already be gone.
          }
        }
      } finally {
        finishRun(input.sessionId);
        if (!detached) {
          try {
            controller.close();
          } catch {
            // The client already hung up.
          }
        }
      }
    },
    cancel() {
      detached = true;
    },
  });
}
