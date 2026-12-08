import { afterEach, describe, expect, it, vi } from "vitest";

import { createEndpointId } from "@/lib/endpoint-id";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createEndpointId", () => {
  it("uses randomUUID when it is available", () => {
    vi.stubGlobal("crypto", {
      randomUUID: () => "123e4567-e89b-12d3-a456-426614174000",
    });

    expect(createEndpointId()).toBe("123e4567e89b12d3a456426614174000");
  });

  it("creates an id when crypto.randomUUID is unavailable", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.fill(0xab);
        return bytes;
      },
    });

    expect(createEndpointId()).toBe("ab".repeat(16));
  });

  it("creates an id when the crypto global is unavailable", () => {
    vi.stubGlobal("crypto", undefined);

    expect(createEndpointId()).toMatch(/^[a-f0-9]{32}$/);
  });
});
