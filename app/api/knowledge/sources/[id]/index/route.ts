import { connection } from "next/server";

import { listKnowledgeSources, reindexKnowledgeSource } from "@/lib/knowledge";
import { caught } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  try {
    await reindexKnowledgeSource(decodeURIComponent(id));
    return Response.json({ ok: true, sources: listKnowledgeSources() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return caught(error, /embedding|fetch failed|ECONN|timed out/i.test(message) ? 502 : 400);
  }
}
