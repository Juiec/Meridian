"use client";

import { ArrowDown, Download, PanelRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { useAppState } from "@/components/app-state";
import { readJson } from "@/components/client-api";
import { getDeskCollapsed, getDeskSheet, subscribeDesk, writeDeskCollapsed, writeDeskSheet } from "@/components/desk-state";
import {
  claimTurn,
  clearFlight,
  flightFor,
  sessionEpoch,
  releaseTurn,
  startFlight,
  subscribeFlights,
  updateFlight,
  type Flight,
  type FlightLive,
} from "@/components/live-flight";
import { ComposerDock, type ComposerAttachment, type ComposerTool } from "@/components/composer";
import { SessionMenu } from "@/components/session-menu";
import { Inspector } from "@/components/inspector";
import { QuestionCard } from "@/components/question-card";
import { useOpenSidebar } from "@/components/shell-context";
import { SidebarToggle } from "@/components/sidebar";
import { Transcript, type LivePart, type TranscriptHandle } from "@/components/transcript";
import type { ToolPart } from "@/lib/group-messages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { askAnswerPayload, findPendingQuestion } from "@/lib/ask-user";
import type { ChatMode } from "@/lib/chat-mode";
import { CONTEXT_CLEANED_PREFIX, type ContextUsage } from "@/lib/context-usage";
import { unpersistedDraft, type RunDraft } from "@/lib/run-draft";
import { readSse } from "@/lib/sse";
import { extractTextToolCalls } from "@/lib/text-tool-calls";
import type { AgentEvent, SessionRecord, StoredMessage } from "@/lib/types";
import type { ToolsOverview } from "@/lib/tool-types";

type DetailResponse = {
  session: SessionRecord;
  messages: StoredMessage[];
  running?: boolean;
  draft?: RunDraft | null;
};

function liveFromDraft(messages: StoredMessage[], draft: RunDraft | null | undefined): FlightLive {
  const visible = unpersistedDraft(messages, draft ?? null);
  const parts: LivePart[] = [];
  if (visible?.reasoning) parts.push({ kind: "reasoning", text: visible.reasoning });
  if (visible?.text) parts.push({ kind: "text", text: visible.text });
  return { parts, status: visible?.status || "Thinking" };
}

function settledStatus(messages: StoredMessage[]): string | null {
  return findPendingQuestion(messages) ? "Waiting for your answer" : null;
}

export function ChatScreen({
  embedded = false,
  embeddedSessionId,
  headerPortal = null,
}: {
  embedded?: boolean;
  embeddedSessionId?: string | null;
  headerPortal?: HTMLElement | null;
} = {}) {
  const openSidebar = useOpenSidebar();
  const {
    activeSessionId: selectedSessionId,
    setActiveSessionId,
    createSession,
    settings,
    health,
    sessions,
    refreshSessions,
    refreshMemory,
    composerSeed,
    queueComposer,
    skills,
    assignProject,
  } = useAppState();
  const activeSessionId = embedded ? embeddedSessionId ?? null : selectedSessionId;
  const [detail, setDetail] = useState<SessionRecord | null>(null);
  const [titleOverride, setTitleOverride] = useState<{ sessionId: string; title: string } | null>(null);
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [skillInsert, setSkillInsert] = useState<{ id: number; name: string } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streamedQuestion, setStreamedQuestion] = useState<ToolPart | null>(null);
  const deskCollapsed = useSyncExternalStore(subscribeDesk, getDeskCollapsed, () => false);
  const deskSheet = useSyncExternalStore(subscribeDesk, getDeskSheet, () => false);
  const [toolCatalog, setToolCatalog] = useState<ComposerTool[]>([]);
  const [modelDraft, setModelDraft] = useState("");
  const [modelFor, setModelFor] = useState<string | null>(null);
  const [endpointDraft, setEndpointDraft] = useState("");
  const [contextUsage, setContextUsage] = useState<ContextUsage | null>(null);
  const [tripDayState, setTripDayState] = useState<{ id: string; days: number[]; focus: number | null; area: string | null } | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [stagedMode, setStagedMode] = useState<ChatMode | null>(null);
  const modeRef = useRef<ChatMode | null>(null);
  const transcriptRef = useRef<TranscriptHandle>(null);
  const leftBottom = useRef(false);
  const [showJump, setShowJump] = useState(false);
  const sendingRef = useRef(false);
  const localId = useRef(0);
  const streamOpen = useRef<string | null>(null);
  const followers = useRef(new Set<string>());
  const viewRef = useRef(activeSessionId);
  viewRef.current = activeSessionId;

  useEffect(() => {
    setShowJump(false);
    leftBottom.current = false;
  }, [activeSessionId]);
  const flight = useSyncExternalStore(
    subscribeFlights,
    () => flightFor(activeSessionId),
    () => null,
  );
  const flightPresent = Boolean(flight);
  const flightSettled = Boolean(flight && !flight.running);
  const running = Boolean(flight?.running);
  const live = flight?.live ?? null;
  const shownStatus = flight ? flight.status : status;
  const shownError = flight ? flight.streamError : streamError;
  const shownQuestion = flight ? flight.streamedQuestion : streamedQuestion;
  const viewedDetail =
    (flight?.detail?.id === activeSessionId ? flight.detail : null) ??
    (detail?.id === activeSessionId ? detail : null);
  const messagesRef = useRef(messages);
  const detailRef = useRef(detail);
  messagesRef.current = flight?.messages ?? messages;
  detailRef.current = flight?.detail ?? detail;

  const toggleDesk = useCallback(() => {
    writeDeskCollapsed(!getDeskCollapsed());
  }, []);
  const closeDesk = useCallback(() => writeDeskSheet(false), []);
  const insertSkill = useCallback((name: string) => {
    setSkillInsert({ id: Date.now(), name });
    writeDeskSheet(false);
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    void (async () => {
      try {
        const data = await readJson<ToolsOverview>(await fetch("/api/tools", { signal: ac.signal }));
        if (ac.signal.aborted) return;
        setToolCatalog(data.catalog.map((item) => ({ name: item.name, description: item.description })));
      } catch {
        /* Modes and skills still appear in the slash menu. */
      }
    })();
    return () => ac.abort();
  }, []);

  const contextTicket = useRef(0);
  const refreshContext = useCallback(async (id: string) => {
    const ticket = ++contextTicket.current;
    try {
      const data = await readJson<{ context: ContextUsage }>(await fetch(`/api/sessions/${id}/context`));
      if (contextTicket.current === ticket && viewRef.current === id) setContextUsage(data.context);
    } catch {
      if (contextTicket.current === ticket && viewRef.current === id) setContextUsage(null);
    }
  }, []);

  const load = useCallback(async (id: string): Promise<DetailResponse | null> => {
    setThreadError(null);
    try {
      const data = await readJson<DetailResponse>(await fetch(`/api/sessions/${id}`));
      if (viewRef.current === id && !flightFor(id)?.running) {
        setDetail(data.session);
        setMessages(data.messages);
        setModelDraft(data.session.model);
        setEndpointDraft(data.session.endpointId);
      }
      void refreshContext(id);
      return data;
    } catch (err) {
      if (viewRef.current === id) setThreadError(err instanceof Error ? err.message : "Could not open the session.");
      return null;
    }
  }, [refreshContext]);

  const followRemote = useCallback((sessionId: string) => {
    if (followers.current.has(sessionId) || streamOpen.current === sessionId) return;
    followers.current.add(sessionId);
    void (async () => {
      try {
        for (;;) {
          if (!flightFor(sessionId)?.running) break;
          await new Promise((resolve) => setTimeout(resolve, 1000));
          if (!flightFor(sessionId)?.running) break;
          const loaded = await readSession(sessionId);
          if (!loaded || !flightFor(sessionId)?.running) break;
          if (loaded.running) {
            const live = liveFromDraft(loaded.messages, loaded.draft);
            updateFlight(sessionId, (current) => ({
              ...current,
              messages: loaded.messages.length > 0 ? loaded.messages : current.messages,
              detail: loaded.session ?? current.detail,
              live: streamOpen.current === sessionId ? current.live : live,
              status: streamOpen.current === sessionId ? current.status : live.status,
            }));
            continue;
          }
          updateFlight(sessionId, (current) => ({
            ...current,
            messages: loaded.messages,
            detail: loaded.session ?? current.detail,
            live: null,
            running: false,
            streamError: null,
            status: settledStatus(loaded.messages),
          }));
          break;
        }
      } finally {
        followers.current.delete(sessionId);
      }
    })();
  }, []);

  const adoptRemote = useCallback((sessionId: string, loaded: DetailResponse) => {
    if (loaded.running && streamOpen.current === sessionId) return;
    if (!loaded.running) {
      if (flightFor(sessionId)?.running) {
        updateFlight(sessionId, (current) => ({
          ...current,
          messages: loaded.messages,
          detail: loaded.session,
          live: null,
          running: false,
          streamError: null,
          status: settledStatus(loaded.messages),
        }));
      }
      return;
    }
    const live = liveFromDraft(loaded.messages, loaded.draft);
    if (!flightFor(sessionId)) {
      startFlight({
        sessionId,
        messages: loaded.messages,
        live,
        status: live.status,
        running: true,
        streamError: null,
        streamedQuestion: null,
        detail: loaded.session,
        abort: new AbortController(),
        startedAt: Date.now(),
        round: null,
      });
    } else {
      updateFlight(sessionId, (current) => ({
        ...current,
        messages: loaded.messages.length > 0 ? loaded.messages : current.messages,
        detail: loaded.session ?? current.detail,
        running: true,
        live,
        status: live.status,
      }));
    }
    followRemote(sessionId);
  }, [followRemote]);

  useEffect(() => {
    if (!activeSessionId || flightFor(activeSessionId)) return;
    const ac = new AbortController();
    const epoch = sessionEpoch(activeSessionId);
    void (async () => {
      try {
        const response = await fetch(`/api/sessions/${activeSessionId}`, { signal: ac.signal });
        const data = await readJson<DetailResponse>(response);
        if (ac.signal.aborted || sessionEpoch(activeSessionId) !== epoch) return;
        setThreadError(null);
        setDetail(data.session);
        setMessages(data.messages);
        setModelDraft(data.session.model);
        void refreshContext(activeSessionId);
        setEndpointDraft(data.session.endpointId);
        setStatus(settledStatus(data.messages));
        if (data.running) adoptRemote(activeSessionId, data);
      } catch (err) {
        if (ac.signal.aborted) return;
        setThreadError(err instanceof Error ? err.message : "Could not open the session.");
      }
    })();
    return () => ac.abort();
  }, [activeSessionId, flightPresent, refreshContext, adoptRemote]);

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === "hidden") return;
      const id = viewRef.current;
      if (!id) return;
      void readSession(id).then((loaded) => {
        if (!loaded || viewRef.current !== id) return;
        if (loaded.running || flightFor(id)?.running) adoptRemote(id, loaded);
        else if (!flightFor(id)?.running) {
          setMessages(loaded.messages);
          setDetail(loaded.session);
        }
      });
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, [adoptRemote]);

  useEffect(() => {
    if (!flightSettled || !activeSessionId) return;
    const finished = flightFor(activeSessionId);
    if (!finished || finished.running) return;
    setMessages(finished.messages);
    if (finished.detail) {
      setDetail(finished.detail);
      setModelDraft(finished.detail.model);
      setEndpointDraft(finished.detail.endpointId);
    }
    setStatus(finished.status);
    setStreamError(finished.streamError);
    setStreamedQuestion(finished.streamedQuestion);
    clearFlight(finished.sessionId);
    void refreshContext(finished.sessionId);
  }, [flightSettled, activeSessionId, refreshContext]);

  const travelPlanId = viewedDetail?.purpose === "travel" ? viewedDetail.id : null;
  const tripDays = tripDayState?.id === travelPlanId ? tripDayState.days : [];
  const focusDay = tripDayState?.id === travelPlanId ? tripDayState.focus : null;
  const tripArea = tripDayState?.id === travelPlanId ? tripDayState.area : null;
  const travelSubtitle = tripArea || "Area not named yet";

  useEffect(() => {
    if (!travelPlanId) return;
    const ac = new AbortController();
    void (async () => {
      try {
        const data = await readJson<{ places: Array<{ day: number | null }>; area?: string | null }>(
          await fetch(`/api/travel?trip=${encodeURIComponent(travelPlanId)}`, { signal: ac.signal }),
        );
        if (ac.signal.aborted) return;
        const days = [...new Set(data.places.map((place) => place.day).filter((day): day is number => typeof day === "number"))]
          .sort((a, b) => a - b);
        const area = typeof data.area === "string" && data.area.trim() ? data.area.trim() : null;
        setTripDayState((current) => ({
          id: travelPlanId,
          days,
          area,
          focus: current?.id === travelPlanId && current.focus && days.includes(current.focus)
            ? current.focus
            : days[days.length - 1] ?? null,
        }));
      } catch {
        if (!ac.signal.aborted) setTripDayState({ id: travelPlanId, days: [], focus: null, area: null });
      }
    })();
    return () => ac.abort();
  }, [travelPlanId, flightSettled]);

  function applyEvent(event: AgentEvent, sessionId: string) {
    if (event.type === "title") {
      setTitleOverride({ sessionId, title: event.title });
      void refreshSessions().catch((err) => {
        const message = err instanceof Error ? `Could not refresh chat list: ${err.message}` : "Could not refresh chat list.";
        updateFlight(sessionId, (current) => ({ ...current, streamError: message }));
      });
    }
    updateFlight(sessionId, (current) => reduceFlight(current, event));
  }

  async function runChat(sessionId: string, body: Record<string, unknown>, seed: Flight) {
    let waiting = false;
    const abort = seed.abort;
    let settledMessages = seed.messages;
    let settledDetail = seed.detail;
    let failed: string | null = null;
    let follow = false;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, ...body }),
        signal: abort.signal,
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `Request failed (${response.status})`);
      }
      streamOpen.current = sessionId;
      try {
        await readSse(response, (name, data) => {
          const event = data as AgentEvent;
          if (event && typeof event === "object" && "type" in event) {
            if (event.type === "done" && event.awaiting === "question") waiting = true;
            applyEvent(event, sessionId);
          } else if (name === "error") {
            updateFlight(sessionId, (current) => ({ ...current, streamError: "The stream returned an unreadable event." }));
          }
        });
      } finally {
        if (streamOpen.current === sessionId) streamOpen.current = null;
      }
      const loaded = await readSession(sessionId);
      if (loaded?.running) {
        follow = true;
        adoptRemote(sessionId, loaded);
      } else if (loaded) {
        settledMessages = loaded.messages;
        settledDetail = loaded.session;
        waiting = findPendingQuestion(loaded.messages) !== null;
      }
      await refreshSessions();
      await refreshMemory();
    } catch (err) {
      if (streamOpen.current === sessionId) streamOpen.current = null;
      const userStop = abort.signal.aborted;
      const loaded = await readSession(sessionId);
      if (!userStop && loaded?.running) {
        follow = true;
        adoptRemote(sessionId, loaded);
      } else if (loaded) {
        settledMessages = loaded.messages;
        settledDetail = loaded.session;
        waiting = findPendingQuestion(loaded.messages) !== null;
        const saved = loaded.messages.some((message) => !seed.messages.some((item) => item.id === message.id));
        if (!userStop && !saved) {
          failed = err instanceof Error ? err.message : "The turn failed.";
          updateFlight(sessionId, (current) => ({
            ...current,
            messages: current.messages.filter((message) => !message.id.startsWith("local-")),
            streamError: failed,
          }));
        }
      } else if (!userStop) {
        failed = err instanceof Error ? err.message : "The turn failed.";
        updateFlight(sessionId, (current) => ({
          ...current,
          messages: current.messages.filter((message) => !message.id.startsWith("local-")),
          streamError: failed,
        }));
      }
    } finally {
      if (follow) {
        void refreshSessions();
        void refreshMemory();
        return;
      }
      const stopped = abort.signal.aborted;
      updateFlight(sessionId, (current) => ({
        ...current,
        messages: settledMessages,
        detail: settledDetail ?? current.detail,
        live: null,
        running: false,
        streamError: failed ?? current.streamError,
        streamedQuestion: waiting ? current.streamedQuestion : null,
        status: stopped ? "Stopped" : waiting ? "Waiting for your answer" : null,
      }));
    }
  }

  async function begin(sessionId: string | null) {
    if (!sessionId) {
      if (embedded) throw new Error("The travel conversation is not ready yet.");
      const id = await createSession();
      setActiveSessionId(id);
      const loaded = await load(id);
      return { id, messages: loaded?.messages ?? [], detail: loaded?.session ?? null };
    }
    return {
      id: sessionId,
      messages: messagesRef.current,
      detail: detailRef.current?.id === sessionId ? detailRef.current : null,
    };
  }

  async function cleanContext() {
    if (!activeSessionId || running || cleaning) return;
    setCleaning(true);
    setStreamError(null);
    try {
      const body = viewedDetail?.purpose === "travel" && focusDay ? { day: focusDay } : {};
      const data = await readJson<{ context: ContextUsage }>(
        await fetch(`/api/sessions/${activeSessionId}/context`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
      setContextUsage(data.context);
      await load(activeSessionId);
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : "Could not clean context.");
    } finally {
      setCleaning(false);
    }
  }

  async function submit(text: string, files: ComposerAttachment[], modeOverride?: ChatMode | null) {
    const content = text.trim();
    if (sendingRef.current || flightFor(activeSessionId)?.running) return;
    if (!content && files.length === 0) return;
    sendingRef.current = true;
    setStreamError(null);
    let claimed: string | null = null;
    try {
      const started = await begin(activeSessionId);
      if (!claimTurn(started.id)) return;
      claimed = started.id;
      const requestedMode = modeOverride ?? modeRef.current ?? stagedMode ?? null;
      if (requestedMode) {
        await fetch(`/api/sessions/${started.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chatMode: requestedMode }),
        });
        modeRef.current = null;
      }
      const seededDetail =
        started.detail && requestedMode ? { ...started.detail, chatMode: requestedMode } : started.detail;
      if (requestedMode) {
        setStagedMode(null);
        setDetail((current) => (current?.id === started.id ? { ...current, chatMode: requestedMode } : current));
      }
      localId.current += 1;
      const pending = findPendingQuestion(started.messages);
      const answerText = content || "Look at the attached files.";
      const answered = pending ? askAnswerPayload(pending.options, answerText) : null;
      const optimistic: StoredMessage[] = [];
      if (pending && answered) {
        optimistic.push({
          id: `local-tool-${localId.current}`,
          sessionId: started.id,
          seq: -1,
          role: "tool",
          content: JSON.stringify(answered, null, 2),
          toolCalls: null,
          toolCallId: pending.call.id,
          toolName: "ask_user",
          reasoning: null,
          attachments: [],
          createdAt: Date.now(),
        });
      }
      if (!pending || files.length > 0) {
        optimistic.push({
          id: `local-${localId.current}`,
          sessionId: started.id,
          seq: -1,
          role: "user",
          content: answered?.answer ?? answerText,
          toolCalls: null,
          toolCallId: null,
          toolName: null,
          reasoning: null,
          attachments: files.map((file, index) => ({
            id: `local-file-${index}`,
            name: file.name,
            mediaType: file.mediaType,
            kind: file.dataUrl ? "image" : "text",
            text: file.text,
            dataUrl: file.dataUrl,
          })),
          createdAt: Date.now(),
        });
      }
      const seed: Flight = {
        sessionId: started.id,
        messages: [...started.messages, ...optimistic],
        live: { parts: [], status: "Sending" },
        status: "Sending",
        running: true,
        streamError: null,
        streamedQuestion: null,
        detail: seededDetail,
        abort: new AbortController(),
        startedAt: Date.now(),
        round: null,
      };
      startFlight(seed);
      claimed = null;
      await runChat(started.id, { content, attachments: files }, seed);
    } catch (err) {
      if (claimed) releaseTurn(claimed);
      setStreamError(err instanceof Error ? err.message : "The turn failed.");
    } finally {
      sendingRef.current = false;
    }
  }

  async function setMode(mode: ChatMode) {
    modeRef.current = mode;
    if (!activeSessionId || !threadDetail) {
      setStagedMode(mode);
      return;
    }
    const previous = threadDetail.chatMode;
    const apply = (value: ChatMode) => {
      setStagedMode(null);
      setDetail((current) => (current?.id === activeSessionId ? { ...current, chatMode: value } : current));
      updateFlight(activeSessionId, (flight) => ({
        ...flight,
        detail: flight.detail ? { ...flight.detail, chatMode: value } : flight.detail,
      }));
    };
    apply(mode);
    try {
      const response = await fetch(`/api/sessions/${activeSessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatMode: mode }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Could not change the mode.");
      }
    } catch (err) {
      apply(previous);
      setStreamError(err instanceof Error ? err.message : "Could not change the mode.");
    }
  }

  async function setCompaction(enabled: boolean) {
    if (!activeSessionId || !threadDetail || running) return;
    const previous = threadDetail.compactionEnabled;
    const apply = (value: boolean) => {
      setDetail((current) => (current?.id === activeSessionId ? { ...current, compactionEnabled: value } : current));
      updateFlight(activeSessionId, (flight) => ({
        ...flight,
        detail: flight.detail ? { ...flight.detail, compactionEnabled: value } : flight.detail,
      }));
    };
    apply(enabled);
    try {
      const response = await fetch(`/api/sessions/${activeSessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ compactionEnabled: enabled }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Could not change compaction.");
      }
    } catch (err) {
      apply(previous);
      setStreamError(err instanceof Error ? err.message : "Could not change compaction.");
    }
  }

  const [draftClear, setDraftClear] = useState(0);
  const noteNearBottom = useCallback((near: boolean) => {
    if (!near) {
      leftBottom.current = true;
      return;
    }
    if (leftBottom.current) setShowJump(false);
  }, []);
  const retryOpen = useCallback(() => {
    const id = viewRef.current;
    if (id) void load(id);
  }, [load]);
  const confirmImage = useCallback(async (toolCallId: string) => {
    const sessionId = viewRef.current;
    if (!sessionId) return;
    const data = await readJson<{ content: string }>(
      await fetch("/api/images/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, toolCallId }),
      }),
    );
    const apply = (current: StoredMessage[]) =>
      current.map((message) =>
        message.role === "tool" && message.toolCallId === toolCallId ? { ...message, content: data.content } : message,
      );
    setMessages(apply);
    updateFlight(sessionId, (current) => ({ ...current, messages: apply(current.messages) }));
  }, []);

  function sendFromComposer(content: string, mode: ChatMode | null) {
    const files = attachments;
    setShowJump(true);
    leftBottom.current = false;
    setAttachments([]);
    void submit(content, files, mode);
  }

  function chooseDirection(label: string) {
    if (running || sendingRef.current) return;
    setDraftClear((value) => value + 1);
    document.getElementById("composer")?.focus();
    void submit(label, []);
  }

  async function stopTurn() {
    const id = activeSessionId;
    if (!id) return;
    updateFlight(id, (current) => ({ ...current, status: "Stopping" }));
    const response = await fetch(`/api/sessions/${id}/stop`, { method: "POST" });
    if (response.status === 409) {
      const loaded = await readSession(id);
      if (loaded) adoptRemote(id, loaded);
      return;
    }
    if (!response.ok) setStreamError("Could not stop the turn.");
  }

  async function steer(content: string) {
    if (!content || !activeSessionId || !running || attachments.length > 0) return false;
    setStreamError(null);
    localId.current += 1;
    const optimistic: StoredMessage = {
      id: `local-${localId.current}`,
      sessionId: activeSessionId,
      seq: -1,
      role: "user",
      content,
      toolCalls: null,
      toolCallId: null,
      toolName: null,
      reasoning: null,
      attachments: [],
      createdAt: Date.now(),
    };
    updateFlight(activeSessionId, (current) => ({
      ...current,
      messages: [...current.messages, optimistic],
      status: "Steering",
    }));
    try {
      const response = await fetch(`/api/sessions/${activeSessionId}/steer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Could not steer.");
      }
    } catch (err) {
      updateFlight(activeSessionId, (current) => ({
        ...current,
        messages: current.messages.filter((message) => message.id !== optimistic.id),
        streamError: err instanceof Error ? err.message : "Could not steer.",
      }));
      return false;
    }
    return true;
  }

  async function retryLast() {
    if (!activeSessionId || flightFor(activeSessionId)?.running || sendingRef.current) return;
    if (!claimTurn(activeSessionId)) return;
    setStreamError(null);
    const currentMessages = messagesRef.current;
    const lastUser = [...currentMessages].reverse().find((message) => message.role === "user");
    const kept = lastUser
      ? currentMessages.filter((message) => message.seq <= lastUser.seq || message.seq < 0)
      : currentMessages;
    const seed: Flight = {
      sessionId: activeSessionId,
      messages: kept,
      live: { parts: [], status: "Retrying" },
      status: "Retrying",
      running: true,
      streamError: null,
      streamedQuestion: null,
      detail: detailRef.current?.id === activeSessionId ? detailRef.current : null,
      abort: new AbortController(),
      startedAt: Date.now(),
      round: null,
    };
    startFlight(seed);
    try {
      await runChat(activeSessionId, { retry: true }, seed);
    } catch (err) {
      clearFlight(activeSessionId);
      setStreamError(err instanceof Error ? err.message : "Could not retry.");
    }
  }

  async function download(format: "md" | "json", title: string) {
    if (!activeSessionId) return;
    const response = await fetch(`/api/sessions/${activeSessionId}/export?format=${format}`);
    if (!response.ok) {
      setStreamError("Could not export this session.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const safe = title.replace(/[^\w.-]+/g, "-").replace(/^-|-$/g, "") || "session";
    link.download = `${safe}.${format === "md" ? "md" : "json"}`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function saveModel(nextModel?: string, nextEndpointId?: string) {
    const current = detailRef.current;
    if (!current || current.id !== activeSessionId) return;
    const model = (nextModel ?? modelDraft).trim();
    const endpointId = nextEndpointId ?? endpointDraft ?? current.endpointId;
    if (model === current.model && endpointId === current.endpointId) return;
    try {
      await readJson(
        await fetch(`/api/sessions/${current.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model, endpointId }),
        }),
      );
      const next = { ...current, model, endpointId };
      setDetail(next);
      updateFlight(current.id, (existing) => ({
        ...existing,
        detail: existing.detail ? { ...existing.detail, model, endpointId } : existing.detail,
      }));
      setEndpointDraft(endpointId);
      await refreshSessions();
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : "Could not change the endpoint or model.");
    }
  }

  const threadDetail = viewedDetail;
  const ownsThread = Boolean(threadDetail) || Boolean(flight);
  const activeSummary = sessions.find((session) => session.id === activeSessionId);
  const headerSource =
    titleOverride?.sessionId === activeSessionId
      ? titleOverride.title
      : activeSummary && (!threadDetail || activeSummary.updatedAt >= threadDetail.updatedAt)
        ? activeSummary.title
        : threadDetail?.title;
  const headerTitle = headerSource && headerSource !== "New session" ? headerSource : "Meridian";
  const threadMessages = flight ? flight.messages : ownsThread ? messages : [];
  const pendingQuestion = ownsThread ? findPendingQuestion(threadMessages) : null;
  const pendingId = pendingQuestion?.call.id ?? null;
  const questionLanded = Boolean(pendingId && shownQuestion);
  useEffect(() => {
    if (!questionLanded || !activeSessionId) return;
    const current = flightFor(activeSessionId);
    if (current?.streamedQuestion) {
      updateFlight(activeSessionId, (existing) => (existing.streamedQuestion ? { ...existing, streamedQuestion: null } : existing));
      return;
    }
    setStreamedQuestion(null);
  }, [questionLanded, activeSessionId]);
  const pinnedQuestion: ToolPart | null = pendingQuestion
    ? {
        kind: "tool",
        id: pendingQuestion.call.id,
        name: "ask_user",
        arguments: pendingQuestion.call.arguments,
        awaitingUser: true,
      }
    : shownQuestion;
  if (threadDetail && modelFor !== threadDetail.id) {
    setModelFor(threadDetail.id);
    setModelDraft(threadDetail.model);
    setEndpointDraft(threadDetail.endpointId);
  }

  const preferredEndpointId =
    threadDetail?.endpointId ||
    endpointDraft ||
    (settings?.endpoints.some((endpoint) => endpoint.id === "default") ? "default" : settings?.endpointId) ||
    "";
  const selectedEndpoint =
    settings?.endpoints.find((endpoint) => endpoint.id === preferredEndpointId) ??
    settings?.endpoints.find((endpoint) => endpoint.id === settings.endpointId);
  const selectedEndpointId = selectedEndpoint?.id ?? preferredEndpointId;
  const modelChoices = selectedEndpoint?.models ?? settings?.models ?? [];
  const canRetry = threadMessages.some((message) => message.role === "user");
  const offline = Boolean(selectedEndpoint?.baseUrl) && health?.endpointId === selectedEndpointId && !health.ok;

  const disabledReason = !settings
    ? null
    : !selectedEndpoint?.baseUrl
      ? "Set this endpoint’s URL in settings before sending."
      : !(threadDetail?.model || selectedEndpoint.model || modelDraft)
        ? "Set a model id before sending."
        : null;
  const foldedThroughSeq =
    threadDetail?.compactedSummary?.startsWith(CONTEXT_CLEANED_PREFIX) ? threadDetail.compactedUntilSeq : null;
  function cleanControls(stacked: boolean) {
    if (!threadDetail) return null;
    return (
      <div className={stacked ? "flex flex-col gap-2" : "flex items-center gap-1.5"}>
        {threadDetail.purpose === "travel" && tripDays.length > 0 ? (
          <label className={stacked ? "flex flex-col gap-1" : "flex items-center gap-1.5"}>
            <span className={stacked ? "text-[11px] tracking-wide text-muted-foreground uppercase" : "hidden text-[11px] tracking-wide text-muted-foreground uppercase sm:inline"}>Day</span>
            <select
              aria-label="Day to keep in context"
              className={stacked ? "h-8 w-full rounded-lg border border-input bg-background px-2 text-xs" : "h-8 rounded-lg border border-input bg-background px-2 text-xs"}
              value={focusDay ?? tripDays[tripDays.length - 1]}
              disabled={running || cleaning}
              onChange={(event) => {
                const next = Number(event.target.value);
                setTripDayState((current) =>
                  current && current.id === travelPlanId ? { ...current, focus: next } : current,
                );
              }}
            >
              {tripDays.map((day) => (
                <option key={day} value={day}>
                  Day {day}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={stacked ? "h-8 justify-start px-2 text-xs" : "h-8 px-2 text-xs"}
          disabled={running || cleaning}
          onClick={() => void cleanContext()}
        >
          {cleaning ? "Cleaning" : "Clean context"}
        </Button>
      </div>
    );
  }
  function endpointControls(stacked: boolean) {
    const labelClass = stacked
      ? "text-[11px] tracking-wide text-muted-foreground uppercase"
      : "hidden text-[11px] tracking-wide text-muted-foreground uppercase sm:inline";
    return (
      <>
        {(settings?.endpoints.length ?? 0) > 1 ? (
          <label className={stacked ? "flex flex-col gap-1" : "flex items-center gap-1.5"}>
            <span className={labelClass}>Host</span>
            <select
              aria-label="Endpoint for this session"
              className={stacked ? "h-8 w-full rounded-lg border border-input bg-background px-2 text-xs" : "h-8 max-w-36 rounded-lg border border-input bg-background px-2 text-xs md:max-w-48"}
              value={selectedEndpointId}
              disabled={!threadDetail || running}
              onChange={(event) => {
                const nextEndpointId = event.target.value;
                const nextEndpoint = settings?.endpoints.find((endpoint) => endpoint.id === nextEndpointId);
                const nextModel =
                  nextEndpoint?.models.includes(modelDraft)
                    ? modelDraft
                    : nextEndpoint?.model || nextEndpoint?.models[0] || "";
                setEndpointDraft(nextEndpointId);
                setModelDraft(nextModel);
                void saveModel(nextModel, nextEndpointId);
              }}
            >
              {settings?.endpoints.map((endpoint) => (
                <option key={endpoint.id} value={endpoint.id}>{endpoint.name}</option>
              ))}
            </select>
          </label>
        ) : null}
        <label className={stacked ? "flex flex-col gap-1" : "flex min-w-0 items-center gap-2"}>
          <span className={labelClass}>Model</span>
          {modelChoices.length > 0 ? (
            <select
              aria-label="Model for this session"
              className={stacked ? "h-8 w-full rounded-lg border border-input bg-background px-2 text-xs" : "h-8 w-44 rounded-lg border border-input bg-background px-2 text-xs md:w-80"}
              value={modelDraft || threadDetail?.model || selectedEndpoint?.model || ""}
              disabled={!threadDetail || running}
              onChange={(event) => {
                setModelDraft(event.target.value);
                void saveModel(event.target.value);
              }}
            >
              {!modelDraft || modelChoices.includes(modelDraft) ? null : <option value={modelDraft}>{modelDraft}</option>}
              {modelChoices.map((id) => (
                <option key={id} value={id}>{id}</option>
              ))}
            </select>
          ) : (
            <Input
              value={modelDraft}
              onChange={(event) => setModelDraft(event.target.value)}
              onBlur={() => void saveModel()}
              placeholder={selectedEndpoint?.model || "model id"}
              aria-label="Model id for this session"
              className={stacked ? "w-full" : "w-32 md:w-56"}
              disabled={!threadDetail || running}
            />
          )}
        </label>
      </>
    );
  }
  function phoneActions(close: () => void) {
    return (
      <>
        {!embedded && activeSummary?.projectName && activeSessionId ? (
          <p className="text-xs text-copper">
            <span className="break-words">Working in {activeSummary.projectName}</span>{" "}
            <button
              type="button"
              className="text-muted-foreground underline-offset-2 hover:underline"
              onClick={() => {
                void assignProject(activeSessionId, null);
                close();
              }}
            >
              Leave
            </button>
          </p>
        ) : null}
        <ContextMeter usage={threadDetail ? contextUsage : null} />
        {cleanControls(true)}
        {threadDetail && !embedded ? (
          <>
            <Button type="button" variant="ghost" size="sm" className="justify-start" onClick={() => { void download("md", headerTitle); close(); }}>
              Export markdown
            </Button>
            <Button type="button" variant="ghost" size="sm" className="justify-start" onClick={() => { void download("json", headerTitle); close(); }}>
              Export JSON
            </Button>
          </>
        ) : null}
        {endpointControls(true)}
        {!embedded ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={() => {
              writeDeskSheet(true);
              close();
            }}
          >
            <PanelRight />
            Skills and memory
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
{embedded && headerPortal ? createPortal(
          <>
            <div className="hidden min-w-0 flex-1 flex-wrap items-center gap-2 md:flex">
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-xl leading-none">Trip conversation</p>
                <div className="mt-1 flex min-w-0 items-center gap-2">
                  <p className="truncate text-xs text-muted-foreground">{travelSubtitle}</p>
                  <ContextMeter usage={threadDetail ? contextUsage : null} />
                </div>
              </div>
              {cleanControls(false)}
              {endpointControls(false)}
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
              <p className="min-w-0 flex-1 truncate font-display text-xl leading-none">Trip conversation</p>
              <SessionMenu>{(close) => phoneActions(close)}</SessionMenu>
            </div>
          </>,
          headerPortal,
        ) : (
          <>
            <header className="hidden flex-wrap items-center gap-2 border-b border-border px-3 py-2 md:flex md:px-4">
              {embedded ? null : <SidebarToggle onOpen={openSidebar} />}
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-xl leading-none">
                  {embedded ? "Trip conversation" : headerTitle}
                </p>
                <div className="mt-1 flex min-w-0 items-center gap-2">
                  <p className="truncate text-xs text-muted-foreground">
                    {embedded
                      ? travelSubtitle
                      : threadDetail
                        ? "Prompt snapshot frozen for this session"
                        : "Sessions, skills, and a short memory"}
                  </p>
                  {!embedded && activeSummary?.projectName && activeSessionId ? (
                    <span className="inline-flex min-w-0 items-center gap-1 text-xs text-copper">
                      <span className="truncate">Working in {activeSummary.projectName}</span>
                      <button
                        type="button"
                        className="shrink-0 text-muted-foreground underline-offset-2 hover:underline"
                        onClick={() => void assignProject(activeSessionId, null)}
                      >
                        Leave
                      </button>
                    </span>
                  ) : null}
                  <ContextMeter usage={threadDetail ? contextUsage : null} />
                </div>
              </div>
              {cleanControls(false)}
              {threadDetail && !embedded ? (
                <div className="flex items-center gap-1">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Export markdown" onClick={() => void download("md", headerTitle)}>
                    <Download />
                  </Button>
                  <Button type="button" variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => void download("json", headerTitle)}>
                    JSON
                  </Button>
                </div>
              ) : null}
              {endpointControls(false)}
              {!embedded ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Open skills and memory"
                  onClick={() => writeDeskSheet(true)}
                  className="xl:hidden"
                >
                  <PanelRight />
                </Button>
              ) : null}
            </header>
            <header className="relative z-20 flex items-center gap-2 border-b border-border px-3 py-2 md:hidden">
              {embedded ? null : <SidebarToggle onOpen={openSidebar} />}
              <p className="min-w-0 flex-1 truncate font-display text-xl leading-none">
                {embedded ? "Trip conversation" : headerTitle}
              </p>
              <SessionMenu>{(close) => phoneActions(close)}</SessionMenu>
            </header>
          </>
        )}
        {offline ? (
          <p className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive" role="status">
            LM Studio is offline{health?.error ? `: ${health.error}` : "."}
            {health?.stale ? " The last model list is still available." : ""}
          </p>
        ) : null}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <Transcript
            ref={transcriptRef}
            messages={threadMessages}
            live={ownsThread ? live : null}
            thinkingKey={flight ? `${flight.sessionId}:${flight.startedAt}` : undefined}
            compactedSummary={threadDetail?.compactedSummary ?? null}
            foldedThroughSeq={foldedThroughSeq}
            loading={Boolean(activeSessionId) && !ownsThread && !threadError}
            error={threadError}
            pendingToolCallId={pendingId}
            endPad={Boolean(pinnedQuestion)}
            onNearBottom={noteNearBottom}
            onRetry={retryOpen}
            onConfirmImage={confirmImage}
          empty={
            activeSessionId ? (
              <EmptySession />
            ) : (
              <Welcome
                onStart={() =>
                  void createSession()
                    .then((id) => setActiveSessionId(id))
                    .catch((err) =>
                      setStreamError(err instanceof Error ? err.message : "Could not start a session."),
                    )
                }
              />
            )
          }
          />
          {pinnedQuestion ? (
            <div className="pointer-events-none absolute inset-0 z-20">
              <div className="question-hover-veil backdrop-blur-[5px]" aria-hidden />
              <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex justify-center px-4 pb-4 md:px-6">
                <QuestionCard
                  key={pinnedQuestion.id}
                  part={pinnedQuestion}
                  onAnswer={!running ? chooseDirection : undefined}
                  className="w-full max-w-sm"
                />
              </div>
            </div>
          ) : null}
        </div>
        {shownError ? (
          <p className="mx-auto w-full max-w-3xl px-4 pb-2 text-sm text-destructive md:px-6">{shownError}</p>
        ) : null}
        <div className="relative">
          {showJump ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-full z-10 flex justify-center pb-[8px]">
              <Button
                type="button"
                size="icon-sm"
                variant="secondary"
                className="pointer-events-auto"
                aria-label="Go to the latest messages"
                onClick={() => {
                  transcriptRef.current?.scrollToBottom();
                  leftBottom.current = false;
                  setShowJump(false);
                }}
              >
                <ArrowDown />
              </Button>
            </div>
          ) : null}
        <ComposerDock
          seed={embedded ? null : composerSeed}
          onSeedApplied={() => {
            if (!embedded && composerSeed) queueComposer(null);
          }}
          skillInsert={skillInsert}
          clearDraft={draftClear}
          attachments={attachments}
          onAttachments={setAttachments}
          onAttachError={setStreamError}
          onSend={sendFromComposer}
          onSteerText={steer}
          onStop={() => void stopTurn()}
          onRetry={() => void retryLast()}
          canRetry={canRetry}
          running={running}
          status={shownStatus}
          thinkingKey={flight ? `${flight.sessionId}:${flight.startedAt}` : undefined}
          disabledReason={disabledReason}
          awaitingQuestion={Boolean(pinnedQuestion)}
          chatMode={stagedMode ?? threadDetail?.chatMode ?? "agent"}
          onMode={(mode) => void setMode(mode)}
          compactionEnabled={threadDetail?.compactionEnabled ?? true}
          canCompact={Boolean(threadDetail)}
          onCompaction={(enabled) => void setCompaction(enabled)}
          skills={skills}
          tools={toolCatalog}
        />
        </div>
      </section>
      {!embedded ? (
        <Inspector
          open={deskSheet}
          collapsed={deskCollapsed}
          onToggleCollapsed={toggleDesk}
          onClose={closeDesk}
          systemPrompt={threadDetail?.systemPrompt ?? null}
          onInsertSkill={insertSkill}
        />
      ) : null}
      {!embedded && deskSheet ? (
        <button
          type="button"
          aria-label="Close skills and memory"
          className="fixed inset-0 z-20 bg-black/40 xl:hidden"
          onClick={() => writeDeskSheet(false)}
        />
      ) : null}
    </div>
  );
}

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div className="mx-auto max-w-lg pt-16">
      <p className="font-display text-5xl leading-none tracking-tight">Meridian</p>
      <p className="mt-4 text-[15px] leading-7 text-muted-foreground">
        A personal agent for the model running on your machine. Point it at LM Studio — a Tailscale MagicDNS
        URL works — then keep sessions, a skill index, and two short memory files here.
      </p>
      <Button type="button" className="mt-6" onClick={onStart}>
        Start a session
      </Button>
    </div>
  );
}

function EmptySession() {
  return (
    <div className="max-w-lg pt-10 text-[15px] leading-7 text-muted-foreground">
      <p>This session is empty. Its prompt snapshot is already frozen.</p>
      <ul className="mt-4 list-disc space-y-1 pl-5">
        <li>Tell it something it should still know next time.</li>
        <li>Paste a function and ask what it actually does.</li>
        <li>
          Type <span className="font-mono text-foreground">/daily-planning</span> and name the day.
        </li>
      </ul>
    </div>
  );
}

function formatCount(value: number): string {
  if (value < 1000) return String(value);
  const scaled = value / 1000;
  return `${scaled >= 10 ? Math.round(scaled) : scaled.toFixed(1)}k`;
}

function ContextMeter({ usage }: { usage: ContextUsage | null }) {
  if (!usage) return null;
  const limit = usage.limitTokens;
  const pct = limit ? Math.min(100, Math.round((usage.tokens / limit) * 100)) : null;
  const label = limit
    ? `~${formatCount(usage.tokens)} / ${formatCount(limit)} tokens`
    : `~${formatCount(usage.tokens)} tokens`;
  const thinking = usage.thinkingChars > 0 ? ` · ${formatCount(usage.thinkingChars)} thinking` : "";
  return (
    <div
      className="flex shrink-0 items-center gap-2"
      title="Approximate size of the prompt, history, and tools on the next turn. Thinking is stored with the chat and is not sent."
    >
      {pct !== null ? (
        <div
          className="h-1 w-14 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Context used"
          aria-valuemin={0}
          aria-valuemax={limit ?? 0}
          aria-valuenow={Math.min(usage.tokens, limit ?? usage.tokens)}
        >
          <div className={`h-full ${pct > 80 ? "bg-destructive" : "bg-copper"}`} style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      <span className="font-mono text-[11px] whitespace-nowrap text-muted-foreground">
        {label}
        {thinking}
      </span>
    </div>
  );
}

async function readSession(id: string): Promise<DetailResponse | null> {
  try {
    return await readJson<DetailResponse>(await fetch(`/api/sessions/${id}`));
  } catch {
    return null;
  }
}

function reduceFlight(current: Flight, event: AgentEvent): Flight {
  if (event.type === "mode") {
    return {
      ...current,
      detail: current.detail ? { ...current.detail, chatMode: event.mode } : current.detail,
    };
  }
  if (event.type === "title") {
    return {
      ...current,
      detail: current.detail ? { ...current.detail, title: event.title, updatedAt: Date.now() } : current.detail,
    };
  }
  if (event.type === "title_error" || event.type === "error") {
    return { ...current, streamError: event.message };
  }
  if (event.type === "iteration") {
    const round = { n: event.n, max: event.max };
    const parts = current.live?.parts ?? [];
    if (event.phase === "answer") {
      return {
        ...current,
        round,
        status: "Writing the answer",
        live: { parts: dropBlankThought(parts), status: "Writing" },
      };
    }
    const last = parts[parts.length - 1];
    const withThought =
      event.n > 1 && last && last.kind !== "reasoning" ? [...parts, { kind: "reasoning" as const, text: "" }] : parts;
    return {
      ...current,
      round,
      status: "Thinking",
      live: { parts: withThought, status: "Thinking" },
    };
  }
  if (event.type === "partial") {
    return {
      ...current,
      messages: [...current.messages, event.message],
      status: "Steering",
      live: current.live
        ? { parts: current.live.parts.filter((part) => part.kind === "tool"), status: "Steering" }
        : current.live,
    };
  }
  if (event.type === "user") {
    const index = current.messages.findIndex((message) => message.role === "user" && message.id.startsWith("local-"));
    if (index === -1) return { ...current, messages: [...current.messages, event.message] };
    const messages = [...current.messages];
    messages[index] = event.message;
    return { ...current, messages };
  }
  if (event.type === "question") {
    const parts = (current.live?.parts ?? []).map((part) =>
      part.kind === "tool" && part.id === event.toolCallId ? { ...part, pending: false, awaitingUser: true } : part,
    );
    return {
      ...current,
      status: "Waiting for your answer",
      streamedQuestion: {
        kind: "tool",
        id: event.toolCallId,
        name: "ask_user",
        arguments: JSON.stringify({ prompt: event.prompt, options: event.options }),
        awaitingUser: true,
      },
      live: { parts, status: "Waiting for your answer" },
    };
  }
  if (event.type === "note") {
    return { ...current, messages: [...current.messages, event.message] };
  }
  if (event.type === "delta") {
    return { ...current, live: appendText(current.live, event.text) };
  }
  if (event.type === "reasoning") {
    return { ...current, live: appendReasoning(current.live, event.text) };
  }
  if (event.type === "tool_call") {
    const label = `Running ${event.call.name}`;
    const kept: LivePart[] = dropBlankThought(current.live?.parts ?? []).flatMap((part): LivePart[] => {
      if (part.kind !== "text") return [part];
      const prose = extractTextToolCalls(part.text).prose;
      return prose ? [{ ...part, text: prose }] : [];
    });
    const round = current.round;
    const parts: LivePart[] = [
      ...kept,
      {
        kind: "tool",
        id: event.call.id,
        name: event.call.name,
        arguments: event.call.arguments,
        pending: true,
        startedAt: Date.now(),
      },
    ];
    return {
      ...current,
      status: round && round.n > 1 ? `Pass ${round.n} of ${round.max} · ${label}` : label,
      live: {
        parts,
        status: label,
      },
    };
  }
  if (event.type === "subagent") {
    return {
      ...current,
      status: event.detail,
      live: {
        parts: (current.live?.parts ?? []).map((part) =>
          part.kind === "tool" && part.pending && part.name === "delegate" ? { ...part, status: event.detail } : part,
        ),
        status: event.detail,
      },
    };
  }
  if (event.type === "tool_result") {
    if (!current.live) return current;
    return {
      ...current,
      live: {
        ...current.live,
        parts: current.live.parts.map((part) =>
          part.kind === "tool" && part.id === event.toolCallId
            ? { ...part, result: event.content, pending: false, ok: event.ok, finishedAt: Date.now() }
            : part,
        ),
      },
    };
  }
  if (event.type === "compaction") {
    return {
      ...current,
      status: event.mode === "model" ? "Compacting earlier context" : "Compacting without the model",
      detail: current.detail ? { ...current.detail, compactedSummary: event.summary } : current.detail,
    };
  }
  return current;
}

function dropBlankThought(parts: LivePart[]): LivePart[] {
  const last = parts[parts.length - 1];
  if (last?.kind === "reasoning" && !last.text.trim()) return parts.slice(0, -1);
  return parts;
}

function appendText(
  current: { parts: LivePart[]; status: string } | null,
  text: string,
): { parts: LivePart[]; status: string } {
  const parts = dropBlankThought(current?.parts ?? []);
  const last = parts[parts.length - 1];
  if (last?.kind === "text") {
    return {
      status: current?.status ?? "Writing",
      parts: [...parts.slice(0, -1), { kind: "text", text: last.text + text }],
    };
  }
  return { status: current?.status ?? "Writing", parts: [...parts, { kind: "text", text }] };
}

function appendReasoning(
  current: { parts: LivePart[]; status: string } | null,
  text: string,
): { parts: LivePart[]; status: string } {
  const parts = current?.parts ?? [];
  const last = parts[parts.length - 1];
  if (last?.kind === "reasoning") {
    return {
      status: "Thinking",
      parts: [...parts.slice(0, -1), { kind: "reasoning", text: last.text + text }],
    };
  }
  return { status: "Thinking", parts: [...parts, { kind: "reasoning", text }] };
}
