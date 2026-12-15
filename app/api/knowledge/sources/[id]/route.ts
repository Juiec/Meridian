import { connection } from "next/server";

import { deleteKnowledgeSource, listKnowledgeSources } from "@/lib/knowledge";
import { caught } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  try {
    deleteKnowledgeSource(decodeURIComponent(id));
    return Response.json({ ok: true, sources: listKnowledgeSources() });
  } catch (error) {
    return caught(error, 400);
  }
}
