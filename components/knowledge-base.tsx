"use client";

import { BookOpen, FileText, FolderPlus, LoaderCircle, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { readJson } from "@/components/client-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  KnowledgeEndpoint,
  KnowledgeSettings,
  KnowledgeSource,
} from "@/lib/knowledge";
import { cn } from "cn";

type KnowledgeResponse = {
  settings: KnowledgeSettings;
  endpoints: KnowledgeEndpoint[];
  sources: KnowledgeSource[];
  extensions: string[];
};

async function fetchKnowledge(signal?: AbortSignal): Promise<KnowledgeResponse> {
  return readJson<KnowledgeResponse>(
    await fetch("/api/knowledge", { cache: "no-store", signal }),
  );
}

function formatDate(value: number | null): string {
  if (!value) return "Not indexed";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(value);
}

export function KnowledgeBase() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [settings, setSettings] = useState<KnowledgeSettings | null>(null);
  const [endpoints, setEndpoints] = useState<KnowledgeEndpoint[]>([]);
  const [sources, setSources] = useState<KnowledgeSource[]>([]);
  const [extensions, setExtensions] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [sourceBusy, setSourceBusy] = useState(false);
  const [pendingSource, setPendingSource] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [sourceKind, setSourceKind] = useState<"upload" | "folder">("upload");
  const [folderName, setFolderName] = useState("");
  const [folderRoot, setFolderRoot] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const data = await fetchKnowledge(signal);
    if (signal?.aborted) return;
    setSettings(data.settings);
    setEndpoints(data.endpoints);
    setSources(data.sources);
    setExtensions(data.extensions);
    setLoaded(true);
    setLoadError(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchKnowledge(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setSettings(data.settings);
        setEndpoints(data.endpoints);
        setSources(data.sources);
        setExtensions(data.extensions);
        setLoaded(true);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : "Could not load the knowledge base.");
        setLoaded(true);
      });
    return () => controller.abort();
  }, []);

  async function saveSettings() {
    if (!settings) return;
    setSettingsBusy(true);
    setSettingsError(null);
    setMessage(null);
    try {
      const data = await readJson<{ settings: KnowledgeSettings }>(
        await fetch("/api/knowledge", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(settings),
        }),
      );
      setSettings(data.settings);
      setMessage("Knowledge settings saved.");
      await load();
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : "Could not save knowledge settings.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function addUploads() {
    const files = fileInput.current?.files;
    if (!files?.length) {
      setSourceError("Choose one or more text files to add.");
      return;
    }
    if (files.length > 8) {
      setSourceError("Add at most 8 files at a time.");
      return;
    }
    setSourceBusy(true);
    setSourceError(null);
    setMessage(null);
    try {
      const uploads = await Promise.all(
        [...files].map(async (file) => ({ name: file.name, content: await file.text() })),
      );
      await readJson(
        await fetch("/api/knowledge/sources", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "upload", files: uploads }),
        }),
      );
      if (fileInput.current) fileInput.current.value = "";
      setShowAdd(false);
      setMessage(`${uploads.length} file${uploads.length === 1 ? "" : "s"} indexed.`);
      await load();
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : "Could not index those files.");
    } finally {
      setSourceBusy(false);
    }
  }

  async function addFolder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSourceBusy(true);
    setSourceError(null);
    setMessage(null);
    try {
      await readJson(
        await fetch("/api/knowledge/sources", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "folder", name: folderName, root: folderRoot }),
        }),
      );
      setFolderName("");
      setFolderRoot("");
      setShowAdd(false);
      setMessage("Folder indexed. Re-index it when its files change.");
      await load();
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : "Could not index that folder.");
    } finally {
      setSourceBusy(false);
    }
  }

  async function reindex(source: KnowledgeSource) {
    setPendingSource(source.id);
    setSourceError(null);
    setMessage(null);
    try {
      await readJson(
        await fetch(`/api/knowledge/sources/${encodeURIComponent(source.id)}/index`, { method: "POST" }),
      );
      setMessage(`${source.name} re-indexed.`);
      await load();
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : `Could not re-index ${source.name}.`);
    } finally {
      setPendingSource(null);
    }
  }

  async function removeSource(source: KnowledgeSource) {
    if (!window.confirm(`Remove ${source.name} from the knowledge base? The original files will stay on disk.`)) return;
    setPendingSource(source.id);
    setSourceError(null);
    setMessage(null);
    try {
      await readJson(
        await fetch(`/api/knowledge/sources/${encodeURIComponent(source.id)}`, { method: "DELETE" }),
      );
      setMessage(`${source.name} removed from the knowledge base.`);
      await load();
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : `Could not remove ${source.name}.`);
    } finally {
      setPendingSource(null);
    }
  }

  const selectedEndpoint = endpoints.find((endpoint) => endpoint.id === settings?.endpointId);
  const embeddingModels = selectedEndpoint
    ? [...new Set([selectedEndpoint.model, ...selectedEndpoint.models].filter(Boolean))]
    : [];
  const savedModelMissingFromCatalog =
    settings?.embeddingModel && !embeddingModels.includes(settings.embeddingModel);

  if (!loaded && !loadError) {
    return <div className="grid h-full place-items-center text-sm text-muted-foreground">Loading knowledge…</div>;
  }

  return (
    <main className="flex h-full min-h-0 flex-col bg-background">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-5 py-4 md:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <BookOpen className="size-5 shrink-0 text-copper" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl leading-none tracking-tight">Knowledge</h1>
            <p className="mt-1 truncate text-sm text-muted-foreground">
              Local documents Meridian can retrieve while you chat.
            </p>
          </div>
        </div>
        <Button type="button" onClick={() => setShowAdd((value) => !value)} disabled={!settings?.embeddingModel}>
          {showAdd ? <X /> : <FolderPlus />}
          {showAdd ? "Close" : "Add sources"}
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loadError ? (
          <div role="alert" className="mx-5 mt-5 border border-destructive/50 px-4 py-3 text-sm text-destructive md:mx-8">
            {loadError}
          </div>
        ) : null}
        <div className="grid min-h-full grid-cols-1 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="min-w-0 px-5 py-6 md:px-8">
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border pb-3">
              <h2 className="font-display text-xl tracking-tight">Sources</h2>
              <span className="text-sm text-muted-foreground">
                {sources.length} source{sources.length === 1 ? "" : "s"}
              </span>
            </div>

            {showAdd ? (
              <div className="mt-5 border border-border p-4">
                <div className="flex gap-5 border-b border-border" role="tablist" aria-label="Source type">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sourceKind === "upload"}
                    className={cn(
                      "min-h-11 border-b-2 text-sm",
                      sourceKind === "upload" ? "border-copper text-foreground" : "border-transparent text-muted-foreground",
                    )}
                    onClick={() => setSourceKind("upload")}
                  >
                    Upload files
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sourceKind === "folder"}
                    className={cn(
                      "min-h-11 border-b-2 text-sm",
                      sourceKind === "folder" ? "border-copper text-foreground" : "border-transparent text-muted-foreground",
                    )}
                    onClick={() => setSourceKind("folder")}
                  >
                    Link a folder
                  </button>
                </div>
                {sourceKind === "upload" ? (
                  <div className="pt-4">
                    <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 border border-dashed border-border px-4 py-5 text-center hover:bg-muted/40">
                      <Upload className="size-5 text-copper" aria-hidden="true" />
                      <span className="text-sm">Choose text files to index</span>
                      <span className="text-xs text-muted-foreground">Text, Markdown, CSV, JSON and common source files · 8 at a time</span>
                      <input
                        ref={fileInput}
                        type="file"
                        accept={extensions.join(",")}
                        multiple
                        className="sr-only"
                        aria-label="Choose knowledge files"
                      />
                    </label>
                    <Button type="button" className="mt-3" disabled={sourceBusy} onClick={() => void addUploads()}>
                      {sourceBusy ? <LoaderCircle className="animate-spin" /> : <FileText />}
                      {sourceBusy ? "Indexing…" : "Index selected files"}
                    </Button>
                  </div>
                ) : (
                  <form className="space-y-3 pt-4" onSubmit={(event) => void addFolder(event)}>
                    <Input
                      value={folderName}
                      onChange={(event) => setFolderName(event.target.value)}
                      placeholder="Name this source"
                      aria-label="Folder source name"
                      required
                      maxLength={120}
                    />
                    <Input
                      value={folderRoot}
                      onChange={(event) => setFolderRoot(event.target.value)}
                      placeholder="Full folder path on the Meridian machine"
                      aria-label="Folder path"
                      required
                      spellCheck={false}
                    />
                    <p className="text-xs leading-5 text-muted-foreground">
                      Meridian reads supported text files from this folder. Hidden files, secrets, and dependency folders are skipped. Re-index manually after changes; originals are never modified.
                    </p>
                    <Button type="submit" disabled={sourceBusy || !folderName.trim() || !folderRoot.trim()}>
                      {sourceBusy ? <LoaderCircle className="animate-spin" /> : <FolderPlus />}
                      {sourceBusy ? "Indexing…" : "Link and index folder"}
                    </Button>
                  </form>
                )}
              </div>
            ) : null}

            {sourceError ? <p role="alert" className="mt-4 text-sm text-destructive">{sourceError}</p> : null}
            {message ? <p role="status" className="mt-4 text-sm text-sage">{message}</p> : null}

            {sources.length === 0 ? (
              <div className="mt-6 border-y border-border py-10 text-center">
                <BookOpen className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
                <p className="mt-3 font-medium">No sources yet</p>
                <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-foreground">
                  Add a text file or link a folder. Indexed passages stay on this machine and are retrieved only when chat access is turned on.
                </p>
                {!settings?.embeddingModel ? (
                  <p className="mt-3 text-sm text-copper">Set an embedding model in the panel to start indexing.</p>
                ) : null}
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-border" aria-label="Knowledge sources">
                {sources.map((source) => {
                  const pending = pendingSource === source.id;
                  return (
                    <li key={source.id} className="flex min-w-0 items-start gap-3 py-4">
                      {source.kind === "folder" ? (
                        <FolderPlus className="mt-0.5 size-4 shrink-0 text-copper" aria-hidden="true" />
                      ) : (
                        <FileText className="mt-0.5 size-4 shrink-0 text-copper" aria-hidden="true" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{source.name}</p>
                        <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                          {source.root || `${source.files} file${source.files === 1 ? "" : "s"}`} · {source.chunks} passages
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {source.stale ? (
                            <span className="text-copper">Embedding settings changed · re-index required</span>
                          ) : (
                            <>Indexed {formatDate(source.indexedAt)}</>
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Re-index ${source.name}`}
                          disabled={pending || !settings?.embeddingModel}
                          onClick={() => void reindex(source)}
                        >
                          {pending ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove ${source.name}`}
                          disabled={pending}
                          onClick={() => void removeSource(source)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <aside className="border-t border-border bg-card px-5 py-6 xl:border-t-0 xl:border-l xl:px-6">
            <h2 className="font-display text-xl tracking-tight">Retrieval</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Embeddings help find relevant passages. Use an embedding model served by one of your saved endpoints.
            </p>

            {settings ? (
              <div className="mt-5 space-y-4">
                <label className="block">
                  <span className="text-sm font-medium">Endpoint</span>
                  <select
                    value={settings.endpointId}
                    onChange={(event) => setSettings({ ...settings, endpointId: event.target.value })}
                    className="mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                    aria-label="Embedding endpoint"
                  >
                    {endpoints.map((endpoint) => (
                      <option key={endpoint.id} value={endpoint.id}>{endpoint.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-sm font-medium">Embedding model</span>
                  <select
                    value={settings.embeddingModel}
                    onChange={(event) => setSettings({ ...settings, embeddingModel: event.target.value })}
                    aria-label="Embedding model"
                    className="mt-1.5 h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={embeddingModels.length === 0}
                  >
                    <option value="" disabled>
                      {embeddingModels.length ? "Choose an embedding model" : "No models available"}
                    </option>
                    {savedModelMissingFromCatalog ? (
                      <option value={settings.embeddingModel}>{settings.embeddingModel} (saved)</option>
                    ) : null}
                    {embeddingModels.map((model) => (
                      <option key={model} value={model}>{model}</option>
                    ))}
                  </select>
                </label>
                <p className="text-xs leading-5 text-muted-foreground">
                  {selectedEndpoint
                    ? embeddingModels.length
                      ? `${selectedEndpoint.name} · choose an available model.`
                      : `${selectedEndpoint.name} · no models are listed for this endpoint.`
                    : "Choose an endpoint in Settings before configuring embeddings."}
                  {" "}Changing the embedding model means existing sources need re-indexing.
                </p>
                <label className="flex min-h-11 items-center gap-3 border-y border-border py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })}
                    className="size-4 accent-[var(--copper)]"
                  />
                  <span>Use knowledge in chat</span>
                </label>
                <Button
                  type="button"
                  variant="outline"
                  disabled={settingsBusy || endpoints.length === 0}
                  onClick={() => void saveSettings()}
                >
                  {settingsBusy ? <LoaderCircle className="animate-spin" /> : null}
                  {settingsBusy ? "Saving…" : "Save retrieval settings"}
                </Button>
                {settingsError ? <p role="alert" className="text-sm text-destructive">{settingsError}</p> : null}
              </div>
            ) : (
              <p className="mt-5 text-sm text-muted-foreground">Knowledge settings are unavailable.</p>
            )}
            {settings?.enabled ? (
              <p className="mt-5 border-t border-border pt-4 text-xs leading-5 text-sage">
                Relevant passages will be added to new chat turns with source paths. Existing chats are not changed.
              </p>
            ) : null}
            {endpoints.length === 0 ? (
              <p className="mt-4 text-sm text-destructive">Add an endpoint in Settings before indexing documents.</p>
            ) : null}
          </aside>
        </div>
      </div>
    </main>
  );
}
