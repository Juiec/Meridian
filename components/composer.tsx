"use client";

import { ArrowUp, ChevronDown, Paperclip, RotateCcw, Square, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { LiveThinkingText } from "@/components/ui/binary-text";
import { Textarea } from "@/components/ui/textarea";
import type { ChatMode } from "@/lib/chat-mode";
import { modeLabel } from "@/lib/chat-mode";
import {
  LONG_PASTE_CHARS,
  MAX_COMPOSER_ATTACHMENTS,
  decidePlainPaste,
  insertedText,
  plainTextFromPaste,
} from "@/lib/paste-text";
import { parseSkillCommand } from "@/lib/skill-command";
import {
  MODE_ITEMS,
  applySlashSelection,
  filterSlashItems,
  insertSkillToken,
  slashTokenAt,
  stripLeadingMode,
  type SlashItem,
  type SlashKind,
} from "@/lib/slash-menu";

export type ComposerAttachment = {
  name: string;
  mediaType: string;
  text?: string;
  dataUrl?: string;
};

export type ComposerSkill = { name: string; description: string };
export type ComposerTool = { name: string; description: string };

const SECRET = /(^|[\\/])\.env($|\.)|\.pem$|(^|[\\/])id_rsa($|\.)|(^|[\\/])\.npmrc$|(^|[\\/])\.netrc$/i;

const MODE_FACE: Record<ChatMode, string> = {
  agent: "bg-primary! text-primary-foreground! hover:bg-primary/80!",
  plan: "border-[color-mix(in_oklch,var(--mode-plan-ink)_22%,transparent)]! bg-[var(--mode-plan)]! text-[var(--mode-plan-ink)]! hover:bg-[color-mix(in_oklch,var(--mode-plan)_92%,black)]!",
  ask: "border-[color-mix(in_oklch,var(--mode-ask-ink)_28%,transparent)]! bg-[var(--mode-ask)]! text-[var(--mode-ask-ink)]! hover:bg-[color-mix(in_oklch,var(--mode-ask)_88%,black)]!",
};

const GROUP_LABEL: Record<SlashKind, string> = {
  mode: "Modes",
  skill: "Skills",
  tool: "Tools",
};

export function Composer({
  draft,
  onDraft,
  attachments,
  onAttachments,
  onAttachError,
  onSubmit,
  onSteer,
  onStop,
  onRetry,
  canRetry,
  running,
  status,
  thinkingKey,
  disabledReason,
  awaitingQuestion = false,
  chatMode,
  onMode,
  compactionEnabled,
  canCompact = true,
  onCompaction,
  skills,
  tools,
}: {
  draft: string;
  onDraft: (value: string) => void;
  attachments: ComposerAttachment[];
  onAttachments: (value: ComposerAttachment[]) => void;
  onAttachError: (message: string) => void;
  onSubmit: () => void;
  onSteer: () => void;
  onStop: () => void;
  onRetry: () => void;
  canRetry: boolean;
  running: boolean;
  status: string | null;
  thinkingKey?: string;
  disabledReason: string | null;
  awaitingQuestion?: boolean;
  chatMode: ChatMode;
  onMode: (mode: ChatMode) => void;
  compactionEnabled: boolean;
  canCompact?: boolean;
  onCompaction: (enabled: boolean) => void;
  skills: ComposerSkill[];
  tools: ComposerTool[];
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const pasteHandled = useRef(false);
  const [caret, setCaret] = useState(0);
  const [highlight, setHighlight] = useState(0);
  const [highlightQuery, setHighlightQuery] = useState("");
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const [modeMenu, setModeMenu] = useState(false);
  const modeMenuRef = useRef<HTMLDivElement>(null);
  const canSend = (draft.trim().length > 0 || attachments.length > 0) && !running && !disabledReason;
  const canSteer = running && draft.trim().length > 0 && attachments.length === 0 && !disabledReason;
  const calledMode = parseSkillCommand(draft)?.mode;
  const shownMode = calledMode ?? chatMode;

  const catalog = useMemo<SlashItem[]>(() => {
    const skillItems: SlashItem[] = skills.map((skill) => ({
      kind: "skill",
      name: skill.name,
      description: skill.description,
      insert: `/${skill.name} `,
    }));
    const toolItems: SlashItem[] = tools.map((tool) => ({
      kind: "tool",
      name: tool.name,
      description: tool.description,
      insert: `use \`${tool.name}\` to `,
    }));
    return [...MODE_ITEMS, ...skillItems, ...toolItems];
  }, [skills, tools]);

  const token = slashTokenAt(draft, caret);
  const tokenKey = token ? `${token.start}:${token.query}` : "";
  const matches = token ? filterSlashItems(token.query, catalog) : [];
  const menuOpen = Boolean(token) && !running && closedFor !== tokenKey;

  if (token && token.query !== highlightQuery) {
    setHighlightQuery(token.query);
    setHighlight(0);
  }
  const activeIndex = matches.length === 0 ? 0 : Math.min(highlight, matches.length - 1);

  useEffect(() => {
    if (pendingCaret.current === null) return;
    const place = pendingCaret.current;
    pendingCaret.current = null;
    const area = areaRef.current;
    if (!area) return;
    area.focus();
    area.setSelectionRange(place, place);
    setCaret(place);
  }, [draft]);

  useEffect(() => {
    if (!menuOpen) return;
    document.getElementById(`slash-item-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [menuOpen, activeIndex, tokenKey]);

  useEffect(() => {
    if (!modeMenu) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setModeMenu(false);
    }
    function onPointer(event: PointerEvent) {
      if (!modeMenuRef.current?.contains(event.target as Node)) setModeMenu(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [modeMenu]);

  useEffect(() => {
    if (!/^\s*\/(?:ask|plan|agent)(?:-mode)?\s+/i.test(draft)) return;
    const parsed = parseSkillCommand(draft);
    if (!parsed?.mode) return;
    const text = stripLeadingMode(draft);
    if (text === draft) return;
    onMode(parsed.mode);
    writeDraft(text, text.length);
  }, [draft, onMode]);

  function rememberCaret(element: HTMLTextAreaElement) {
    setCaret(element.selectionStart ?? element.value.length);
  }

  function writeDraft(text: string, place: number) {
    pendingCaret.current = place;
    onDraft(text);
  }

  function choose(item: SlashItem) {
    if (!token) return;
    const next = applySlashSelection(draft, token.start, caret, item);
    writeDraft(next.text, next.caret);
    if (item.kind === "mode" && (item.name === "agent" || item.name === "ask" || item.name === "plan")) {
      onMode(item.name);
    }
  }

  function chooseMode(mode: ChatMode) {
    const item = MODE_ITEMS.find((entry) => entry.name === mode);
    if (token && item) {
      const next = applySlashSelection(draft, token.start, caret, item);
      writeDraft(next.text, next.caret);
    } else {
      const text = stripLeadingMode(draft);
      writeDraft(text, Math.min(caret, text.length));
    }
    onMode(mode);
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const next = [...attachments];
    for (const file of Array.from(list)) {
      if (next.length >= MAX_COMPOSER_ATTACHMENTS) {
        onAttachError("Attach at most 4 files.");
        break;
      }
      if (SECRET.test(file.name) || file.name.startsWith(".env")) {
        onAttachError(`${file.name} looks like a secret file. It was not attached.`);
        continue;
      }
      if (file.type.startsWith("image/")) {
        if (file.size > 900_000) {
          onAttachError(`${file.name} is too large to attach.`);
          continue;
        }
        const dataUrl = await readFile(file, "url");
        next.push({ name: file.name, mediaType: file.type, dataUrl });
        continue;
      }
      if (file.size > 400_000) {
        onAttachError(`${file.name} is too large to attach.`);
        continue;
      }
      const text = await readFile(file, "text");
      next.push({ name: file.name, mediaType: file.type || "text/plain", text });
    }
    onAttachments(next);
    if (fileRef.current) fileRef.current.value = "";
  }

  function takeLongPaste(pasted: string, nextDraft: string) {
    const decision = decidePlainPaste({
      before: draft,
      after: nextDraft,
      pasted,
      existingNames: attachments.map((file) => file.name),
      attachmentCount: attachments.length,
      now: new Date(),
    });
    if (decision.action === "insert") return false;
    onDraft(decision.draft);
    if (decision.action === "reject") {
      onAttachError(decision.error);
      return true;
    }
    onAttachments([
      ...attachments,
      { name: decision.name, mediaType: "text/plain", text: decision.text },
    ]);
    return true;
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const data = event.clipboardData;
    const text = plainTextFromPaste({
      fileCount: data?.files?.length ?? 0,
      fileItemCount: data ? Array.from(data.items).filter((item) => item.kind === "file").length : 0,
      text: data?.getData("text/plain") ?? "",
    });
    if (!text || text.length < LONG_PASTE_CHARS) return;
    const area = event.currentTarget;
    const start = area.selectionStart ?? draft.length;
    const end = area.selectionEnd ?? start;
    event.preventDefault();
    pasteHandled.current = true;
    takeLongPaste(text, draft.slice(0, start) + text + draft.slice(end));
  }

  let previousKind: SlashKind | null = null;

  return (
    <form
      className="shrink-0 px-4 py-3 md:px-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (menuOpen) return;
        if (running) {
          if (canSteer) onSteer();
          return;
        }
        if (canSend) onSubmit();
      }}
    >
      <div className="mx-auto w-full max-w-3xl">
        <label className="sr-only" htmlFor="composer">
          Message Meridian
        </label>
        <div className="relative rounded-2xl border border-border bg-card p-2">
          {menuOpen ? (
            <div
              id="slash-menu"
              role="listbox"
              aria-label="Modes, skills, and tools"
              className="absolute inset-x-0 bottom-full z-30 mb-2 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-md"
            >
              {matches.length === 0 ? (
                <p className="px-2 py-2 text-xs text-muted-foreground">No matches for /{token?.query}</p>
              ) : (
                matches.map((item, index) => {
                  const showHeading = item.kind !== previousKind;
                  previousKind = item.kind;
                  const selected = index === activeIndex;
                  return (
                    <div key={`${item.kind}:${item.name}`}>
                      {showHeading ? (
                        <p className="px-2 pt-2 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                          {GROUP_LABEL[item.kind]}
                        </p>
                      ) : null}
                      <button
                        id={`slash-item-${index}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setHighlight(index)}
                        onClick={() => choose(item)}
                        className={`flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-left ${
                          selected ? "bg-accent text-accent-foreground" : "hover:bg-muted"
                        }`}
                      >
                        <span className="shrink-0 font-mono text-sm">
                          {item.kind === "tool" ? item.name : `/${item.name}`}
                        </span>
                        <span className="min-w-0 truncate text-xs text-muted-foreground">{item.description}</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          ) : null}
          {attachments.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5 px-1 pt-1">
              {attachments.map((file) => (
                <li key={file.name} className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs">
                  <span className="max-w-40 truncate font-mono">{file.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => onAttachments(attachments.filter((item) => item !== file))}
                    className="flex size-8 items-center justify-center rounded-full hover:bg-background"
                  >
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <Textarea
            ref={areaRef}
            id="composer"
            value={draft}
            role="combobox"
            aria-expanded={menuOpen}
            aria-controls="slash-menu"
            aria-autocomplete="list"
            aria-activedescendant={menuOpen && matches.length > 0 ? `slash-item-${activeIndex}` : undefined}
            onPaste={onPaste}
            onChange={(event) => {
              const next = event.target.value;
              if (pasteHandled.current) {
                pasteHandled.current = false;
                if (next !== draft) event.target.value = draft;
                rememberCaret(event.target);
                return;
              }
              const found = insertedText(draft, next);
              if (found && found.inserted.length >= LONG_PASTE_CHARS) {
                takeLongPaste(found.inserted, next);
                rememberCaret(event.target);
                return;
              }
              onDraft(next);
              rememberCaret(event.target);
            }}
            onSelect={(event) => rememberCaret(event.currentTarget)}
            onKeyUp={(event) => rememberCaret(event.currentTarget)}
            onClick={(event) => rememberCaret(event.currentTarget)}
            onKeyDown={(event) => {
              if (menuOpen && event.key === "Escape") {
                event.preventDefault();
                setClosedFor(tokenKey);
                return;
              }
              if (menuOpen && matches.length > 0 && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                event.preventDefault();
                setHighlight((current) => {
                  const index = Math.min(current, matches.length - 1);
                  if (event.key === "ArrowDown") return (index + 1) % matches.length;
                  return (index - 1 + matches.length) % matches.length;
                });
                return;
              }
              if (menuOpen && matches.length > 0 && (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey))) {
                event.preventDefault();
                const item = matches[activeIndex];
                if (item) choose(item);
                return;
              }
              if (menuOpen && event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                return;
              }
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (running) {
                  if (canSteer) onSteer();
                  return;
                }
                if (canSend) onSubmit();
              }
            }}
            rows={2}
            placeholder={
              running
                ? "Steer this turn. Enter sends the correction. Stop ends it."
                : awaitingQuestion
                  ? "Or type your own answer."
                  : "Message Meridian. Type / for modes, skills, and tools."
            }
            className="min-h-16 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1 max-md:flex-nowrap">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div ref={modeMenuRef} className="relative shrink-0 md:hidden">
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  className={`${MODE_FACE[shownMode]} disabled:opacity-100`}
                  aria-haspopup="menu"
                  aria-expanded={modeMenu}
                  aria-label={`Chat mode ${modeLabel(shownMode)}${compactionEnabled ? ", compaction on" : ", compaction off"}`}
                  disabled={running}
                  onClick={() => setModeMenu((open) => !open)}
                >
                  {modeLabel(shownMode)}
                  <ChevronDown />
                </Button>
                {modeMenu ? (
                  <div
                    role="menu"
                    aria-label="Chat mode"
                    className="absolute bottom-full left-0 z-30 mb-2 w-44 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-md"
                  >
                    {(["agent", "ask", "plan"] as const).map((mode) => {
                      const selected = shownMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          className={`flex w-full rounded-lg px-2 py-1.5 text-left text-xs ${selected ? MODE_FACE[mode] : "hover:bg-muted"}`}
                          onClick={() => {
                            chooseMode(mode);
                            setModeMenu(false);
                          }}
                        >
                          {modeLabel(mode)}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={compactionEnabled}
                      disabled={running || !canCompact}
                      className={`flex w-full rounded-lg px-2 py-1.5 text-left text-xs hover:bg-muted disabled:opacity-50 ${
                        compactionEnabled ? "text-[var(--sage)]" : "text-muted-foreground"
                      }`}
                      onClick={() => {
                        onCompaction(!compactionEnabled);
                        setModeMenu(false);
                      }}
                    >
                      Compact {compactionEnabled ? "on" : "off"}
                    </button>
                  </div>
                ) : null}
              </div>
              <div className="hidden shrink-0 items-center gap-0.5 md:flex" role="group" aria-label="Chat mode">
                {(["agent", "ask", "plan"] as const).map((mode) => {
                  const selected = shownMode === mode;
                  return (
                    <Button
                      key={mode}
                      type="button"
                      size="xs"
                      variant="ghost"
                      className={selected ? MODE_FACE[mode] : undefined}
                      aria-pressed={selected}
                      disabled={running}
                      onClick={() => chooseMode(mode)}
                    >
                      {modeLabel(mode)}
                    </Button>
                  );
                })}
              </div>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className={
                  compactionEnabled
                    ? "hidden bg-[color-mix(in_oklch,var(--sage)_18%,transparent)]! text-[var(--sage)]! hover:bg-[color-mix(in_oklch,var(--sage)_28%,transparent)]! md:inline-flex"
                    : "hidden text-muted-foreground md:inline-flex"
                }
                aria-pressed={compactionEnabled}
                aria-label={compactionEnabled ? "Compaction on" : "Compaction off"}
                title={
                  compactionEnabled
                    ? "Older turns are summarized when the chat grows. The full transcript stays stored."
                    : "Compaction is off. The model keeps the full history in the prompt."
                }
                disabled={running || !canCompact}
                onClick={() => onCompaction(!compactionEnabled)}
              >
                Compact
              </Button>
              <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground" aria-live="polite">
                {status === "Thinking" ? (
                  <LiveThinkingText onceKey={thinkingKey} />
                ) : (
                  status ||
                  disabledReason ||
                  (running ? "Steering keeps the turn. Stop ends it." : "Enter to send · Shift+Enter for a new line")
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <input
                ref={fileRef}
                type="file"
                className="sr-only"
                aria-label="Attach files"
                multiple
                accept=".md,.txt,.json,.js,.jsx,.ts,.tsx,.py,.css,.html,.csv,.xml,image/png,image/jpeg,image/gif,image/webp"
                onChange={(event) => void addFiles(event.target.files)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Attach a file"
                disabled={running}
                onClick={() => fileRef.current?.click()}
              >
                <Paperclip />
              </Button>
              {canRetry && !running ? (
                <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                  <RotateCcw />
                  Retry
                </Button>
              ) : null}
              {running ? (
                <>
                  <Button
                    type="submit"
                    size="sm"
                    className={MODE_FACE[shownMode]}
                    disabled={!canSteer}
                    aria-label="Steer"
                  >
                    Steer
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={onStop}>
                    <Square />
                    Stop
                  </Button>
                </>
              ) : (
                <Button
                  type="submit"
                  size="sm"
                  className={MODE_FACE[shownMode]}
                  disabled={!canSend}
                  aria-label="Send message"
                >
                  <ArrowUp />
                  Send
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}

export function ComposerDock({
  seed = null,
  onSeedApplied,
  skillInsert = null,
  clearDraft = 0,
  onSend,
  onSteerText,
  ...props
}: Omit<ComponentProps<typeof Composer>, "draft" | "onDraft" | "onSubmit" | "onSteer"> & {
  seed?: string | null;
  onSeedApplied?: () => void;
  skillInsert?: { id: number; name: string } | null;
  clearDraft?: number;
  onSend: (text: string, mode: ChatMode | null) => void;
  onSteerText: (text: string) => boolean | Promise<boolean>;
}) {
  const [draft, setDraft] = useState("");
  const [appliedSeed, setAppliedSeed] = useState<string | null>(null);
  const [appliedInsert, setAppliedInsert] = useState<number | null>(null);
  const [appliedClear, setAppliedClear] = useState(0);
  if (seed && seed !== appliedSeed) {
    setAppliedSeed(seed);
    setDraft((current) => {
      if (!current.trim()) return seed;
      if (current.includes(seed)) return current;
      return `${current.replace(/\s+$/, "")}\n${seed}`;
    });
  }
  if (skillInsert && skillInsert.id !== appliedInsert) {
    setAppliedInsert(skillInsert.id);
    setDraft((current) => insertSkillToken(current, skillInsert.name));
  }
  if (clearDraft !== appliedClear) {
    setAppliedClear(clearDraft);
    if (clearDraft > 0) setDraft("");
  }
  useEffect(() => {
    if (!seed) return;
    onSeedApplied?.();
    document.getElementById("composer")?.focus();
  }, [seed, onSeedApplied]);
  useEffect(() => {
    if (!skillInsert || skillInsert.id !== appliedInsert) return;
    document.getElementById("composer")?.focus();
  }, [skillInsert, appliedInsert]);

  function send() {
    const parsed = parseSkillCommand(draft);
    const content = (parsed?.mode ? stripLeadingMode(draft) : draft).trim();
    if (parsed?.mode) props.onMode(parsed.mode);
    if ((!content && props.attachments.length === 0) || props.running) {
      if (parsed?.mode) setDraft("");
      return;
    }
    setDraft("");
    onSend(content, parsed?.mode ?? null);
  }

  function steer() {
    const content = draft.trim();
    if (!content || !props.running || props.attachments.length > 0) return;
    setDraft("");
    void Promise.resolve(onSteerText(content)).then((ok) => {
      if (!ok) setDraft(content);
    });
  }

  return <Composer {...props} draft={draft} onDraft={setDraft} onSubmit={send} onSteer={steer} />;
}

function readFile(file: File, mode: "text"): Promise<string>;
function readFile(file: File, mode: "url"): Promise<string>;
function readFile(file: File, mode: "text" | "url"): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    if (mode === "text") reader.readAsText(file);
    else reader.readAsDataURL(file);
  });
}
