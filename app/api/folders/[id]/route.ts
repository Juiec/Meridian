import { connection } from "next/server";

import { deleteFolder, renameFolder } from "@/lib/folders";
import { caught, jsonError, readBody } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  try {
    const folder = renameFolder(id, typeof body.name === "string" ? body.name : "");
    if (!folder) return jsonError("Folder not found.", 404);
    return Response.json({ folder });
  } catch (err) {
    return caught(err, 400);
  }
}

export async function DELETE(_request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  if (!deleteFolder(id)) return jsonError("Folder not found.", 404);
  return Response.json({ ok: true });
}
