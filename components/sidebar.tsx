"use client";

import { Archive, ChevronRight, Compass, Folder, FolderInput, ImageIcon, Menu, Pencil, Plus, Settings, Star, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useAppState } from "@/components/app-state";
import { runningSessionKey, subscribeRunning } from "@/components/live-flight";
import { readJson } from "@/components/client-api";
import { ProjectFiles } from "@/components/project-files";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { relativeStamp } from "@/lib/format";
import type { ChatFolder, SessionSummary } from "@/lib/types";
import { cn } from "cn";

function TravelSessionList({
  sessions,
  pathname,
  now,
  tripQuery,
  onOpen,
  editingId,
  titleDraft,
  onTitleDraft,
  onBeginRename,
  onSaveTitle,
  onCancelRename,
}: {
  sessions: SessionSummary[];
  pathname: string;
  now: number | null;
  tripQuery: string | null;
  onOpen: (id: string) => void;
  editingId: string | null;
  titleDraft: string;
  onTitleDraft: (value: string) => void;
  onBeginRename: (session: SessionSummary) => void;
  onSaveTitle: (id: string, explicit?: string) => void;
  onCancelRename: () => void;
}) {
  const opened = tripQuery || [...sessions].sort((a, b) => a.createdAt - b.createdAt)[0]?.id;
  return (
    <ul className="space-y-0.5">
      {sessions.map((session) => {
        const active = pathname === "/travel" && session.id === opened;
        return (
          <li key={session.id}>
            {editingId === session.id ? (
              <form
                className="pl-7"
                onSubmit={(event) => {
                  event.preventDefault();
                  onSaveTitle(session.id);
                }}
              >
                <Input
                  aria-label="Trip title"
                  value={titleDraft}
                  autoFocus
                  onChange={(event) => onTitleDraft(event.target.value)}
                  onBlur={(event) => onSaveTitle(session.id, event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") onCancelRename();
                  }}
                />
              </form>
            ) : (
              <div
                className={cn(
                  "group flex items-center rounded-lg pr-1 pl-5",
                  active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-sidebar-accent/60",
                )}
              >
                <button
                  type="button"
                  onClick={() => onOpen(session.id)}
                  aria-current={active ? "page" : undefined}
                  className="min-w-0 flex-1 py-1.5 text-left"
                >
                  <span className="block truncate text-sm">{session.title}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">{relativeStamp(session.updatedAt, now)}</span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="opacity-100 md:opacity-0 md:group-hover:opacity-100"
                  aria-label={`Rename ${session.title}`}
                  onClick={() => onBeginRename(session)}
                >
                  <Pencil />
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function TravelSessionListFromUrl({
  onOpen,
  ...props
}: Omit<React.ComponentProps<typeof TravelSessionList>, "tripQuery" | "onOpen"> & {
  onOpen: (id: string, tripQuery: string | null) => void;
}) {
  const tripQuery = useSearchParams().get("trip");
  return <TravelSessionList {...props} tripQuery={tripQuery} onOpen={(id) => onOpen(id, tripQuery)} />;
}

export function Sidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    sessions,
    sessionsLoading,
    sessionsError,
    refreshSessions,
    createSession,
    renameSession,
    deleteSession,
    activeSessionId,
    setActiveSessionId,
    now,
    health,
    healthChecking,
    queueComposer,
    assignProject,
  } = useAppState();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [pendingDelete, setPendingDelete] = useState<SessionSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<SessionSummary[] | null>(null);
  const [pane, setPane] = useState<"chats" | "files">("chats");
  const [showArchived, setShowArchived] = useState(false);
  const [archivedSessions, setArchivedSessions] = useState<SessionSummary[]>([]);
  const [travelSessions, setTravelSessions] = useState<SessionSummary[]>([]);
  const [travelOpen, setTravelOpen] = useState(true);
  const [folders, setFolders] = useState<ChatFolder[]>([]);
  const [openFolderIds, setOpenFolderIds] = useState<string[]>([]);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [folderNameDraft, setFolderNameDraft] = useState("");
  const [moveMenuId, setMoveMenuId] = useState<string | null>(null);
  const [pendingFolder, setPendingFolder] = useState<ChatFolder | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const runningKey = useSyncExternalStore(subscribeRunning, runningSessionKey, () => "");
  const stillThinking = (id: string) => runningKey.split("\n").includes(id);

  async function startNew() {
    setBusy(true);
    setActionError(null);
    try {
      const id = await createSession();
      setActiveSessionId(id);
      onClose();
      if (pathname !== "/") router.push("/");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not start a session.");
    } finally {
      setBusy(false);
    }
  }

  function selectSession(id: string, href: "/" | "/travel" = "/", currentTrip: string | null = null) {
    setActiveSessionId(id);
    onClose();
    const target = href === "/travel" ? `/travel?trip=${encodeURIComponent(id)}` : "/";
    if (`${pathname}${href === "/travel" && currentTrip ? `?trip=${currentTrip}` : ""}` !== target) router.push(target);
  }

  async function startTrip() {
    setBusy(true);
    setActionError(null);
    try {
      const data = await readJson<{ session: SessionSummary }>(
        await fetch("/api/travel/session", { method: "POST" }),
      );
      const listed = await readJson<{ sessions: SessionSummary[] }>(await fetch("/api/sessions?purpose=travel"));
      setTravelSessions(listed.sessions);
      setTravelOpen(true);
      onClose();
      router.push(`/travel?trip=${encodeURIComponent(data.session.id)}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not start a trip.");
    } finally {
      setBusy(false);
    }
  }

  function mentionFile(line: string) {
    queueComposer(line);
    onClose();
    if (pathname !== "/") router.push("/");
  }

  async function useProject(projectId: string) {
    setActionError(null);
    try {
      let sessionId = activeSessionId;
      if (!sessionId) {
        sessionId = await createSession();
        setActiveSessionId(sessionId);
      }
      await assignProject(sessionId, projectId);
      if (pathname !== "/") router.push("/");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not use that project.");
    }
  }

  async function saveTitle(id: string, explicit?: string) {
    const title = (explicit ?? titleDraft).trim();
    setEditingId(null);
    if (!title) return;
    try {
      await renameSession(id, title);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not rename the session.");
    }
  }

  useEffect(() => {
    const term = query.trim();
    if (!term) return;
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const data = await readJson<{ sessions: SessionSummary[] }>(
            await fetch(`/api/sessions?q=${encodeURIComponent(term)}&archived=all&purpose=all`, { signal: ac.signal }),
          );
          if (!ac.signal.aborted) setMatches(data.sessions);
        } catch (err) {
          if (!ac.signal.aborted) {
            setActionError(err instanceof Error ? err.message : "Search failed.");
          }
        }
      })();
    }, 200);
    return () => {
      window.clearTimeout(timer);
      ac.abort();
    };
  }, [query]);

  useEffect(() => {
    if (!showArchived) return;
    const ac = new AbortController();
    void (async () => {
      try {
        const data = await readJson<{ sessions: SessionSummary[] }>(
          await fetch("/api/sessions?archived=only", { signal: ac.signal }),
        );
        if (!ac.signal.aborted) setArchivedSessions(data.sessions);
      } catch {
        if (!ac.signal.aborted) setArchivedSessions([]);
      }
    })();
    return () => ac.abort();
  }, [showArchived, sessions]);

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      try {
        const data = await readJson<{ sessions: SessionSummary[] }>(
          await fetch("/api/sessions?purpose=travel", { signal: ac.signal }),
        );
        if (!ac.signal.aborted) setTravelSessions(data.sessions);
      } catch {
        if (!ac.signal.aborted) setTravelSessions([]);
      }
    })();
    return () => ac.abort();
  }, [sessions, pathname]);

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      try {
        const data = await readJson<{ folders: ChatFolder[] }>(await fetch("/api/folders", { signal: ac.signal }));
        if (!ac.signal.aborted) setFolders(data.folders);
      } catch {
        if (!ac.signal.aborted) setFolders([]);
      }
    })();
    return () => ac.abort();
  }, [sessions]);

  async function moveToTravel(id: string) {
    setActionError(null);
    setBusy(true);
    try {
      await readJson(
        await fetch(`/api/sessions/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purpose: "travel" }),
        }),
      );
      setTravelOpen(true);
      await refreshSessions();
      onClose();
      router.push(`/travel?trip=${encodeURIComponent(id)}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not move that chat into Travel.");
    } finally {
      setBusy(false);
    }
  }

  async function createFolder(explicit?: string) {
    const name = (explicit ?? newFolderName).trim();
    if (!name) return;
    setBusy(true);
    setActionError(null);
    try {
      const data = await readJson<{ folder: ChatFolder }>(
        await fetch("/api/folders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name }),
        }),
      );
      setFolders((current) => [data.folder, ...current.filter((folder) => folder.id !== data.folder.id)]);
      setOpenFolderIds((current) => (current.includes(data.folder.id) ? current : [data.folder.id, ...current]));
      setCreatingFolder(false);
      setNewFolderName("");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not create that folder.");
    } finally {
      setBusy(false);
    }
  }

  async function saveFolderName(id: string) {
    const name = folderNameDraft.trim();
    setEditingFolderId(null);
    if (!name) return;
    try {
      const data = await readJson<{ folder: ChatFolder }>(
        await fetch(`/api/folders/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name }),
        }),
      );
      setFolders((current) => current.map((folder) => (folder.id === id ? data.folder : folder)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not rename that folder.");
    }
  }

  async function moveToFolder(id: string, folderId: string | null) {
    setMoveMenuId(null);
    setActionError(null);
    try {
      await readJson(
        await fetch(`/api/sessions/${id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ folderId }),
        }),
      );
      if (folderId) setOpenFolderIds((current) => (current.includes(folderId) ? current : [folderId, ...current]));
      await refreshSessions();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not move that chat.");
    }
  }

  async function confirmDeleteFolder() {
    if (!pendingFolder) return;
    setBusy(true);
    try {
      await readJson(await fetch(`/api/folders/${encodeURIComponent(pendingFolder.id)}`, { method: "DELETE" }));
      setFolders((current) => current.filter((folder) => folder.id !== pendingFolder.id));
      setPendingFolder(null);
      await refreshSessions();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not delete that folder.");
    } finally {
      setBusy(false);
    }
  }

  async function patchSession(id: string, body: { pinned?: boolean; archived?: boolean }) {
    setActionError(null);
    await readJson(
      await fetch(`/api/sessions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    await refreshSessions();
  }

  async function importFile(file: File) {
    setBusy(true);
    setActionError(null);
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const data = await readJson<{ session: SessionSummary }>(
        await fetch("/api/sessions/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed),
        }),
      );
      await refreshSessions();
      selectSession(data.session.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not import that file.");
    } finally {
      setBusy(false);
      if (importRef.current) importRef.current.value = "";
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      await deleteSession(pendingDelete.id);
      setPendingDelete(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not delete the session.");
    } finally {
      setBusy(false);
    }
  }

  const visible = (query.trim() ? (matches ?? []) : sessions).filter((session) => session.purpose !== "travel");
  const travelVisible = query.trim() ? (matches ?? []).filter((session) => session.purpose === "travel") : travelSessions;
  const statusLabel = healthChecking
    ? "Checking LM Studio"
    : health?.ok
      ? `Reachable · ${health.models.length} model${health.models.length === 1 ? "" : "s"}`
      : health?.error
        ? "Unreachable"
        : "Not checked";
  const searching = Boolean(query.trim());
  const unfiled = searching ? visible : visible.filter((session) => !session.folderId);
  const tripRename = {
    editingId,
    titleDraft,
    onTitleDraft: setTitleDraft,
    onBeginRename: (session: SessionSummary) => {
      setEditingId(session.id);
      setTitleDraft(session.title);
    },
    onSaveTitle: (id: string, explicit?: string) => void saveTitle(id, explicit),
    onCancelRename: () => setEditingId(null),
  };

  function chatRow(session: SessionSummary) {
    const active = session.id === activeSessionId && pathname === "/";
    return (
      <li key={session.id} className="relative">
        {editingId === session.id ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void saveTitle(session.id);
            }}
          >
            <Input
              aria-label="Session title"
              value={titleDraft}
              autoFocus
              onChange={(event) => setTitleDraft(event.target.value)}
              onBlur={(event) => void saveTitle(session.id, event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setEditingId(null);
              }}
            />
          </form>
        ) : (
          <div
            className={cn(
              "group flex items-center gap-1 rounded-lg pr-1",
              active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-sidebar-accent/60",
            )}
          >
            <button
              type="button"
              onClick={() => selectSession(session.id)}
              aria-current={active ? "page" : undefined}
              className="min-w-0 flex-1 px-2 py-2 text-left"
            >
              <span className="flex items-center gap-1.5 truncate text-sm">
                {stillThinking(session.id) ? <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden /> : null}
                <span className="truncate">
                  {session.pinned ? "★ " : ""}
                  {session.title}
                  {session.archived ? " · archived" : ""}
                  {stillThinking(session.id) ? <span className="sr-only">, still thinking</span> : null}
                </span>
              </span>
              <span className="block text-[11px] text-muted-foreground">
                {relativeStamp(session.updatedAt, now)}
                {session.compacted ? " · compacted" : ""}
              </span>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className={cn("opacity-100 md:opacity-0 md:group-hover:opacity-100", session.pinned && "opacity-100")}
              aria-label={session.pinned ? `Unpin ${session.title}` : `Pin ${session.title}`}
              onClick={() => void patchSession(session.id, { pinned: !session.pinned }).catch((err) => setActionError(err.message))}
            >
              <Star className={session.pinned ? "fill-current" : ""} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="opacity-100 md:opacity-0 md:group-hover:opacity-100"
              aria-label={`Rename ${session.title}`}
              onClick={() => {
                setMoveMenuId(null);
                setEditingId(session.id);
                setTitleDraft(session.title);
              }}
            >
              <Pencil />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="opacity-100 md:opacity-0 md:group-hover:opacity-100"
              aria-expanded={moveMenuId === session.id}
              aria-label={`Move ${session.title} to a folder`}
              onClick={() => setMoveMenuId((current) => (current === session.id ? null : session.id))}
            >
              <Folder />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="opacity-100 md:opacity-0 md:group-hover:opacity-100"
              aria-label={`Move ${session.title} to Travel`}
              onClick={() => void moveToTravel(session.id)}
            >
              <FolderInput />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="opacity-100 md:opacity-0 md:group-hover:opacity-100"
              aria-label={session.archived ? `Unarchive ${session.title}` : `Archive ${session.title}`}
              onClick={() =>
                void patchSession(session.id, { archived: !session.archived }).catch((err) =>
                  setActionError(err instanceof Error ? err.message : "Could not archive the session."),
                )
              }
            >
              <Archive />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="opacity-100 md:opacity-0 md:group-hover:opacity-100"
              aria-label={`Delete ${session.title}`}
              onClick={() => setPendingDelete(session)}
            >
              <Trash2 />
            </Button>
          </div>
        )}
        {moveMenuId === session.id ? (
          <div className="absolute top-full right-1 z-20 mt-1 w-44 rounded-lg border border-border bg-popover p-1 shadow-md">
            {session.folderId ? (
              <button
                type="button"
                className="block w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-sidebar-accent/60"
                onClick={() => void moveToFolder(session.id, null)}
              >
                Out of folder
              </button>
            ) : null}
            {folders.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">Create a folder first.</p>
            ) : (
              folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  className="block w-full truncate rounded-md px-2 py-1.5 text-left text-sm hover:bg-sidebar-accent/60"
                  onClick={() => void moveToFolder(session.id, folder.id)}
                >
                  {folder.name}
                </button>
              ))
            )}
          </div>
        ) : null}
      </li>
    );
  }

  return (
    <aside
      className={cn(
        "z-30 flex h-full w-[min(100%,18.5rem)] shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
        open
          ? "fixed inset-y-0 left-0 flex pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:static md:pt-0 md:pb-0"
          : "hidden md:flex",
      )}
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <Link href="/" className="group" onClick={onClose}>
          <span className="font-display text-[1.65rem] leading-none tracking-tight">Meridian</span>
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            aria-label="Close navigation"
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
      </div>
      <nav aria-label="Studios" className="space-y-0.5 border-b border-sidebar-border px-3 pb-3">
        <Link
          href="/images"
          onClick={onClose}
          className={cn(
            "flex items-center gap-2 rounded-lg px-2 py-2 text-sm",
            pathname === "/images" ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-sidebar-accent/60",
          )}
        >
          <ImageIcon className="size-4 text-copper" />
          Image Studio
        </Link>
        <Link
          href="/travel"
          onClick={onClose}
          className={cn(
            "flex items-center gap-2 rounded-lg px-2 py-2 text-sm",
            pathname === "/travel" ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-sidebar-accent/60",
          )}
        >
          <Compass className="size-4 text-copper" />
          Travel Planner
        </Link>
      </nav>
      <div className="space-y-2 px-3 pt-3 pb-3">
        <div className="flex gap-3 px-1" role="tablist" aria-label="Sidebar">
          <button
            type="button"
            role="tab"
            aria-selected={pane === "chats"}
            className={cn(
              "border-b pb-0.5 text-[11px] tracking-[0.14em] uppercase",
              pane === "chats" ? "border-copper text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
            onClick={() => setPane("chats")}
          >
            Chats
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pane === "files"}
            className={cn(
              "border-b pb-0.5 text-[11px] tracking-[0.14em] uppercase",
              pane === "files" ? "border-copper text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
            onClick={() => setPane("files")}
          >
            Projects
          </button>
        </div>
        {pane === "chats" ? (
          <>
            <Button type="button" className="w-full" onClick={() => void startNew()} disabled={busy}>
              <Plus />
              New chat
            </Button>
            <Input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setMatches(null);
              }}
              placeholder="Search chats"
              aria-label="Search chats"
            />
          </>
        ) : null}
      </div>
      <nav
        aria-label={pane === "chats" ? "Chats" : "Projects"}
        className="scroll-hidden min-h-0 flex-1 overflow-y-auto px-2 pb-3"
      >
        {pane === "files" ? (
          <ProjectFiles
            onMention={mentionFile}
            onUse={useProject}
            onChanged={() => void refreshSessions()}
            activeProjectId={sessions.find((session) => session.id === activeSessionId)?.projectId ?? null}
          />
        ) : sessionsLoading ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">Loading sessions…</p>
        ) : sessionsError ? (
          <div className="px-2 py-3">
            <p className="text-sm text-destructive">{sessionsError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => void refreshSessions().catch((err) => setActionError(err.message))}
            >
              Retry
            </Button>
          </div>
        ) : (
          <>
            <div className="mb-2">
              <button
                type="button"
                className="flex w-full items-center gap-1.5 rounded-lg px-2 py-2 text-left text-sm hover:bg-sidebar-accent/60"
                aria-expanded={travelOpen}
                onClick={() => setTravelOpen((open) => !open)}
              >
                <ChevronRight className={cn("size-3.5", travelOpen && "rotate-90")} />
                <Folder className="size-4" />
                Travel
              </button>
              {travelOpen ? (
                <>
                  <button
                    type="button"
                    className="flex w-full items-center gap-1.5 rounded-lg py-1.5 pr-2 pl-7 text-left text-sm text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
                    onClick={() => void startTrip()}
                    disabled={busy}
                  >
                    <Plus className="size-3.5" />
                    New trip
                  </button>
                  {travelVisible.length === 0 ? (
                    <p className="px-7 py-1 text-xs text-muted-foreground">No trips yet.</p>
                  ) : (
                  <Suspense
                    fallback={
                      <TravelSessionList
                        sessions={travelVisible}
                        pathname={pathname}
                        now={now}
                        tripQuery={null}
                        onOpen={(id) => selectSession(id, "/travel")}
                        {...tripRename}
                      />
                    }
                  >
                    <TravelSessionListFromUrl
                      sessions={travelVisible}
                      pathname={pathname}
                      now={now}
                      onOpen={(id, tripQuery) => selectSession(id, "/travel", tripQuery)}
                      {...tripRename}
                    />
                  </Suspense>
                  )}
                </>
              ) : null}
            </div>
            {searching ? null : (
              <div className="mb-2">
                {creatingFolder ? (
                  <form
                    className="px-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const field = event.currentTarget.elements.namedItem("folderName");
                      void createFolder(field instanceof HTMLInputElement ? field.value : newFolderName);
                    }}
                  >
                    <Input
                      name="folderName"
                      aria-label="Folder name"
                      placeholder="Folder name"
                      value={newFolderName}
                      autoFocus
                      onChange={(event) => setNewFolderName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          setCreatingFolder(false);
                          setNewFolderName("");
                        }
                      }}
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    className="flex w-full items-center gap-1.5 rounded-lg px-2 py-2 text-left text-sm hover:bg-sidebar-accent/60"
                    onClick={() => setCreatingFolder(true)}
                  >
                    <Plus className="size-3.5" />
                    New folder
                  </button>
                )}
                {folders.map((folder) => {
                  const open = openFolderIds.includes(folder.id);
                  const chats = visible.filter((session) => session.folderId === folder.id);
                  return (
                    <div key={folder.id}>
                      {editingFolderId === folder.id ? (
                        <form
                          className="px-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void saveFolderName(folder.id);
                          }}
                        >
                          <Input
                            aria-label="Folder name"
                            value={folderNameDraft}
                            autoFocus
                            onChange={(event) => setFolderNameDraft(event.target.value)}
                            onBlur={() => void saveFolderName(folder.id)}
                            onKeyDown={(event) => {
                              if (event.key === "Escape") setEditingFolderId(null);
                            }}
                          />
                        </form>
                      ) : (
                        <div className="group flex items-center rounded-lg pr-1 hover:bg-sidebar-accent/60">
                          <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-2 text-left text-sm"
                            aria-expanded={open}
                            onClick={() =>
                              setOpenFolderIds((current) =>
                                open ? current.filter((id) => id !== folder.id) : [folder.id, ...current],
                              )
                            }
                          >
                            <ChevronRight className={cn("size-3.5", open && "rotate-90")} />
                            <Folder className="size-4" />
                            <span className="truncate">{folder.name}</span>
                          </button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100"
                            aria-label={`Rename ${folder.name}`}
                            onClick={() => {
                              setEditingFolderId(folder.id);
                              setFolderNameDraft(folder.name);
                            }}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100"
                            aria-label={`Delete ${folder.name}`}
                            onClick={() => setPendingFolder(folder)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      )}
                      {open ? (
                        chats.length === 0 ? (
                          <p className="px-7 py-1 text-xs text-muted-foreground">No chats in this folder.</p>
                        ) : (
                          <ul className="space-y-0.5 pl-4">{chats.map(chatRow)}</ul>
                        )
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
            {searching && matches === null ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">Searching…</p>
        ) : searching && visible.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">No sessions match that search.</p>
        ) : !searching && folders.length === 0 && unfiled.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            No sessions yet. Start one and the transcript stays on this machine.
          </p>
        ) : unfiled.length > 0 ? (
          <ul className="space-y-0.5">{unfiled.map(chatRow)}</ul>
            ) : null}
          </>
        )}
        {actionError ? <p className="px-2 pt-2 text-xs text-destructive">{actionError}</p> : null}
        {pane === "chats" ? (
        <button
          type="button"
          className="mt-3 px-2 text-xs text-muted-foreground underline-offset-2 hover:underline"
          onClick={() => setShowArchived((value) => !value)}
        >
          {showArchived ? "Hide archived" : "Show archived"}
        </button>
        ) : null}
        {pane === "chats" && showArchived ? (
          archivedSessions.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">No archived sessions.</p>
          ) : (
            <ul className="mt-1 space-y-0.5">
              {archivedSessions.map((session) => (
                <li key={session.id}>
                  <button
                    type="button"
                    className="w-full truncate px-2 py-1.5 text-left text-sm text-muted-foreground"
                    onClick={() => selectSession(session.id)}
                  >
                    {session.title}
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </nav>
      <div className="space-y-2 border-t border-sidebar-border p-3">
        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Import a session JSON file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
          }}
        />
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-sidebar-accent/60"
          onClick={() => importRef.current?.click()}
        >
          <Upload className="size-4" />
          Import JSON
        </button>
        <Link
          href="/settings"
          onClick={onClose}
          className={cn(
            "flex items-center gap-2 rounded-lg px-2 py-2 text-sm",
            pathname === "/settings" ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60",
          )}
        >
          <Settings className="size-4" />
          Settings
        </Link>
        <p className="flex items-center gap-2 px-2 text-xs text-muted-foreground">
          <span
            className={cn(
              "size-1.5 rounded-full",
              health?.ok ? "bg-sage" : health?.error ? "bg-destructive" : "bg-copper",
            )}
            aria-hidden
          />
          <span className="truncate" title={health?.error}>
            {statusLabel}
          </span>
        </p>
      </div>
      <Dialog open={pendingFolder !== null} onOpenChange={(open) => !open && setPendingFolder(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this folder?</DialogTitle>
            <DialogDescription>
              {pendingFolder
                ? `“${pendingFolder.name}” is removed. The chats inside it stay in the list.`
                : "The folder is removed. The chats stay in the list."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingFolder(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirmDeleteFolder()}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this session?</DialogTitle>
            <DialogDescription>
              {pendingDelete
                ? `“${pendingDelete.title}” and its transcript are removed. MEMORY and USER stay on disk.`
                : "The transcript is removed. Memory files stay."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirmDelete()}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>
  );
}

export function SidebarToggle({ onOpen }: { onOpen: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className="md:hidden"
      aria-label="Open navigation"
      onClick={onOpen}
    >
      <Menu />
    </Button>
  );
}
