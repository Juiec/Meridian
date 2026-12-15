import { describe, expect, it } from "vitest";

import { readBody } from "@/lib/http";

describe("HTTP JSON body reader", () => {
  it("parses an object within the configured byte limit", async () => {
    const result = await readBody(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ok: true }),
      }),
      64,
    );

    expect(result).toEqual({ ok: true });
  });

  it("rejects a streamed body that exceeds the configured byte limit", async () => {
    const result = await readBody(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: "x".repeat(128) }),
      }),
      64,
    );

    expect(result).toBeInstanceOf(Response);
    if (result instanceof Response) {
      expect(result.status).toBe(413);
    }
  });
});
