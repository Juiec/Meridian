import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({
  connection: async () => undefined,
}));

import { DELETE, PATCH } from "@/app/api/folders/[id]/route";
import { POST } from "@/app/api/folders/route";
import { PATCH as patchSession } from "@/app/api/sessions/[id]/route";
import { createFolder, deleteFolder, listFolders, renameFolder } from "@/lib/folders";
import { createSession, createTripPlan, listSessions, updateSession } from "@/lib/sessions";
import { makeHome } from "@/lib/test-home";

beforeEach(() => {
  makeHome();
});

describe("chat folders", () => {
  it("renames a trip and keeps a chat in a folder until the folder is removed", () => {
    const trip = createTripPlan();
    expect(updateSession(trip.id, { title: "Central EU" })?.title).toBe("Central EU");
    const folder = createFolder("  Work notes  ");
    expect(folder.name).toBe("Work notes");
    const chat = createSession();
    expect(updateSession(chat.id, { folderId: folder.id })?.folderId).toBe(folder.id);
    expect(listSessions().find((session) => session.id === chat.id)?.folderId).toBe(folder.id);
    expect(() => updateSession(trip.id, { folderId: folder.id })).toThrow(/Travel/);
    deleteFolder(folder.id);
    expect(listFolders()).toEqual([]);
    expect(listSessions().find((session) => session.id === chat.id)?.folderId).toBeNull();
    expect(renameFolder("missing", "Later")).toBeNull();
  });

  it("creates a folder from the route and files a chat into it", async () => {
    const created = await POST(new Request("http://localhost/api/folders", { method: "POST", body: JSON.stringify({ name: "Reading" }) }));
    expect(created.status).toBe(201);
    const folder = (await created.json()).folder as { id: string; name: string };
    expect(folder.name).toBe("Reading");
    const chat = createSession();
    const moved = await patchSession(
      new Request("http://localhost/api/sessions", { method: "PATCH", body: JSON.stringify({ folderId: folder.id }) }),
      { params: Promise.resolve({ id: chat.id }) },
    );
    expect(moved.status).toBe(200);
    expect((await moved.json()).session.folderId).toBe(folder.id);
    const renamed = await PATCH(
      new Request("http://localhost/api/folders", { method: "PATCH", body: JSON.stringify({ name: "Books" }) }),
      { params: Promise.resolve({ id: folder.id }) },
    );
    expect((await renamed.json()).folder.name).toBe("Books");
    const removed = await DELETE(new Request("http://localhost/api/folders"), { params: Promise.resolve({ id: folder.id }) });
    expect(removed.status).toBe(200);
    expect(listSessions().find((session) => session.id === chat.id)?.folderId).toBeNull();
  });
});
