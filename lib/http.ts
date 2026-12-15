import { messageOf } from "@/lib/errors";

export function jsonError(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

export async function readBody(request: Request, maxBytes?: number): Promise<Record<string, unknown> | Response> {
  try {
    let parsed: unknown;
    if (maxBytes !== undefined && request.body) {
      const length = Number(request.headers.get("content-length"));
      if (Number.isFinite(length) && length > maxBytes) {
        return jsonError(`Request body exceeds the ${maxBytes.toLocaleString()} byte limit.`, 413);
      }
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          return jsonError(`Request body exceeds the ${maxBytes.toLocaleString()} byte limit.`, 413);
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    } else {
      parsed = (await request.json()) as unknown;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonError("Expected a JSON object.");
    }
    return parsed as Record<string, unknown>;
  } catch {
    return jsonError("Expected JSON.");
  }
}

export function caught(err: unknown, status = 500): Response {
  const message = messageOf(err);
  const code = /not found/i.test(message) ? 404 : status;
  return jsonError(message, code);
}
