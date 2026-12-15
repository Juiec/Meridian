import { connection } from "next/server";

import {
  getKnowledgeEndpoints,
  getKnowledgeSettings,
  getSupportedKnowledgeExtensions,
  listKnowledgeSources,
  saveKnowledgeSettings,
} from "@/lib/knowledge";
import { caught, jsonError, readBody } from "@/lib/http";

export async function GET() {
  await connection();
  try {
    return Response.json({
      settings: getKnowledgeSettings(),
      endpoints: getKnowledgeEndpoints(),
      sources: listKnowledgeSources(),
      extensions: getSupportedKnowledgeExtensions(),
    });
  } catch (error) {
    return caught(error);
  }
}

export async function PUT(request: Request) {
  await connection();
  const body = await readBody(request);
  if (body instanceof Response) return body;
  const enabled = body.enabled;
  const endpointId = body.endpointId;
  const embeddingModel = body.embeddingModel;
  if (typeof enabled !== "boolean") return jsonError("enabled must be a boolean.");
  if (typeof endpointId !== "string") return jsonError("endpointId must be a string.");
  if (typeof embeddingModel !== "string") return jsonError("embeddingModel must be a string.");
  try {
    const settings = saveKnowledgeSettings({ enabled, endpointId, embeddingModel });
    return Response.json({ settings });
  } catch (error) {
    return caught(error, 400);
  }
}
