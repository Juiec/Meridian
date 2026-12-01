import { db } from "@/lib/db";
import type { ChatFolder } from "@/lib/types";

function cleanName(value: string): string {
  const name = value.trim().replace(/\s+/g, " ");
  if (!name) throw new Error("Give the folder a name.");
  if (name.length > 40) throw new Error("Folder name must be 40 characters or fewer.");
  return name;
}

export function listFolders(): ChatFolder[] {
  const rows = db().prepare("SELECT id, name, created_at FROM chat_folders ORDER BY created_at DESC").all() as Array<{
    id: string;
    name: string;
    created_at: number | bigint;
  }>;
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    createdAt: typeof row.created_at === "bigint" ? Number(row.created_at) : row.created_at,
  }));
}

export function getFolder(id: string): ChatFolder | null {
  return listFolders().find((folder) => folder.id === id) ?? null;
}

export function createFolder(name: string): ChatFolder {
  const cleaned = cleanName(name);
  const folder: ChatFolder = { id: crypto.randomUUID(), name: cleaned, createdAt: Date.now() };
  db().prepare("INSERT INTO chat_folders (id, name, created_at) VALUES (?, ?, ?)").run(folder.id, folder.name, folder.createdAt);
  return folder;
}

export function renameFolder(id: string, name: string): ChatFolder | null {
  const cleaned = cleanName(name);
  const result = db().prepare("UPDATE chat_folders SET name = ? WHERE id = ?").run(cleaned, id);
  if (result.changes === 0) return null;
  return getFolder(id);
}

export function deleteFolder(id: string): boolean {
  const result = db().prepare("DELETE FROM chat_folders WHERE id = ?").run(id);
  if (result.changes === 0) return false;
  db().prepare("UPDATE sessions SET folder_id = NULL WHERE folder_id = ?").run(id);
  return true;
}
