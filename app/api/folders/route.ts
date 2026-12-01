import { connection } from "next/server";

import { createFolder, listFolders } from "@/lib/folders";
import { caught, readBody } from "@/lib/http";

export async function GET() {
  await connection();
  return Response.json({ folders: listFolders() });
}

export async function POST(request: Request) {
  await connection();
  const body = await readBody(request);
  if (body instanceof Response) return body;
  try {
    const folder = createFolder(typeof body.name === "string" ? body.name : "");
    return Response.json({ folder }, { status: 201 });
  } catch (err) {
    return caught(err, 400);
  }
}
