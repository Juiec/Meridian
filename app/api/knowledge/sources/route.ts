import { connection } from "next/server";

import { addKnowledgeFolder, addKnowledgeUploads, listKnowledgeSources } from "@/lib/knowledge";
import { caught, jsonError, readBody } from "@/lib/http";

function serviceStatus(error: unknown): number {
  const message = error instanceof Error ? error.message : "";
  return /embedding|fetch failed|ECONN|timed out/i.test(message) ? 502 : 400;
}

export async function POST(request: Request) {
  await connection();
  const body = await readBody(request, 6_000_000);
  if (body instanceof Response) return body;
  try {
    if (body.kind === "upload") {
      if (!Array.isArray(body.files)) return jsonError("files must be a list.");
      const sourceIds = await addKnowledgeUploads(
        body.files.map((file) => {
          if (!file || typeof file !== "object" || Array.isArray(file)) {
            return { name: undefined, content: undefined };
          }
          const item = file as Record<string, unknown>;
          return { name: item.name, content: item.content };
        }),
      );
      return Response.json({ sourceIds, sources: listKnowledgeSources() }, { status: 201 });
    }
    if (body.kind === "folder") {
      if (typeof body.name !== "string") return jsonError("name must be a string.");
      if (typeof body.root !== "string") return jsonError("root must be a string.");
      const sourceId = await addKnowledgeFolder(body.name, body.root);
      return Response.json({ sourceId, sources: listKnowledgeSources() }, { status: 201 });
    }
    return jsonError('kind must be "upload" or "folder".');
  } catch (error) {
    return caught(error, serviceStatus(error));
  }
}
