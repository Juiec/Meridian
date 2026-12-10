import { connection } from "next/server";

import { isChatMode } from "@/lib/chat-mode";
import { caught, jsonError, readBody } from "@/lib/http";
import { getFolder } from "@/lib/folders";
import { getProject } from "@/lib/projects";
import { runActive, runDraft } from "@/lib/runs";
import { deleteSession, fileSessionAsTrip, getSession, listMessages, toSummary, updateSession } from "@/lib/sessions";
import { endpointSettingsList } from "@/lib/settings";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  const session = getSession(id);
  if (!session) return jsonError("Session not found.", 404);
  return Response.json({
    session,
    messages: listMessages(id),
    summary: toSummary(session),
    running: runActive(id),
    draft: runDraft(id),
  });
}

export async function PATCH(request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  if (!getSession(id)) return jsonError("Session not found.", 404);
  const patch: {
    title?: string;
    endpointId?: string;
    model?: string;
    pinned?: boolean;
    archived?: boolean;
    compactionEnabled?: boolean;
    chatMode?: "agent" | "ask" | "plan";
    projectId?: string | null;
    folderId?: string | null;
  } = {};
  if (typeof body.title === "string") {
    const title = body.title.trim();
    if (!title) return jsonError("Title cannot be empty.");
    if (title.length > 80) return jsonError("Title must be 80 characters or fewer.");
    patch.title = title;
  }
  if (typeof body.model === "string") patch.model = body.model.trim();
  if (typeof body.endpointId === "string") {
    const endpointId = body.endpointId.trim();
    if (!endpointSettingsList().some((endpoint) => endpoint.endpointId === endpointId)) {
      return jsonError("Endpoint is not configured.");
    }
    patch.endpointId = endpointId;
  }
  if (typeof body.pinned === "boolean") patch.pinned = body.pinned;
  if (typeof body.archived === "boolean") patch.archived = body.archived;
  if (typeof body.compactionEnabled === "boolean") patch.compactionEnabled = body.compactionEnabled;
  if (isChatMode(body.chatMode)) patch.chatMode = body.chatMode;
  if (body.folderId === null) patch.folderId = null;
  else if (typeof body.folderId === "string") {
    const folderId = body.folderId.trim();
    if (!folderId || !getFolder(folderId)) return jsonError("Folder not found.", 404);
    patch.folderId = folderId;
  }
  if (body.projectId === null) patch.projectId = null;
  else if (typeof body.projectId === "string") {
    const projectId = body.projectId.trim();
    if (!projectId || !getProject(projectId)) return jsonError("Project not found.", 404);
    patch.projectId = projectId;
  }
  if (body.purpose === "travel") {
    const filed = fileSessionAsTrip(id);
    if (!filed) return jsonError("Session not found.", 404);
    if (Object.keys(patch).length === 0) return Response.json({ session: toSummary(filed) });
  }
  if (Object.keys(patch).length === 0) return jsonError("Nothing to update.");
  try {
    const session = updateSession(id, patch);
    if (!session) return jsonError("Session not found.", 404);
    return Response.json({ session: toSummary(session) });
  } catch (err) {
    return caught(err);
  }
}

export async function DELETE(_request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  if (!deleteSession(id)) return jsonError("Session not found.", 404);
  return Response.json({ ok: true });
}
