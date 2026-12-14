import { connection } from "next/server";

import { jsonError } from "@/lib/http";
import { stopRun } from "@/lib/runs";
import { getSession } from "@/lib/sessions";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  if (!getSession(id)) return jsonError("Session not found.", 404);
  if (!stopRun(id)) return jsonError("Nothing is running to stop.", 409);
  return Response.json({ ok: true });
}
