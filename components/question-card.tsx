"use client";

import { Check, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { parseAskUser, readAskAnswer } from "@/lib/ask-user";
import type { ToolPart } from "@/lib/group-messages";
import { cn } from "cn";

const ADVANCE_MS = 480;

export function isQuestionPart(part: ToolPart): boolean {
  if (part.name !== "ask_user") return false;
  const parsed = parseAskUser(part.arguments);
  if (!parsed.ok) return false;
  if (part.result && !readAskAnswer(part.result)) return false;
  return true;
}

export function QuestionCard({
  part,
  onAnswer,
  className,
}: {
  part: ToolPart;
  onAnswer?: (label: string) => void;
  className?: string;
}) {
  const labelId = useId();
  const parsed = parseAskUser(part.arguments);
  const settled = parsed.ok ? readAskAnswer(part.result) : null;
  const interactive = Boolean(onAnswer) && !settled;
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState<number | null>(null);
  const [custom, setCustom] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sent = useRef(false);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  if (!parsed.ok) return null;

  function commit(label: string) {
    const text = label.trim();
    if (!text || !onAnswer || sent.current) return;
    sent.current = true;
    if (timer.current) clearTimeout(timer.current);
    onAnswer(text);
  }

  function pick(index: number) {
    if (!interactive) return;
    const label = parsed.ok ? parsed.options[index]?.label : "";
    if (!label) return;
    setPicked(index);
    setCustom("");
    if (timer.current) clearTimeout(timer.current);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = setTimeout(() => commit(label), reduce ? 0 : ADVANCE_MS);
  }

  function send() {
    if (picked !== null && parsed.ok) {
      commit(parsed.options[picked]?.label ?? "");
      return;
    }
    commit(custom);
  }

  if (settled) {
    return (
      <div role="group" aria-labelledby={labelId} className={cn("rounded-xl border border-border bg-card px-4 py-3", className)}>
        <p id={labelId} className="text-[15px] leading-7">
          {parsed.prompt}
        </p>
        <p className="mt-3 flex items-start gap-2.5 text-[15px] leading-6">
          <span className="mt-1 flex size-4 shrink-0 items-center justify-center rounded-full bg-sage text-background">
            <Check className="size-2.5" strokeWidth={3} aria-hidden />
          </span>
          <span>
            <span className="sr-only">Chosen. </span>
            {settled.answer}
          </span>
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <div className={cn("flex w-full justify-center", className)}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
        >
          Open question
        </button>
      </div>
    );
  }

  const hasAnswer = picked !== null || custom.trim().length > 0;

  return (
    <div className={cn("w-full", className)}>
      <div className="relative overflow-hidden rounded-xl border border-border bg-card text-card-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Dismiss"
          onClick={() => {
            if (timer.current) clearTimeout(timer.current);
            setOpen(false);
          }}
          className="absolute top-2 right-2 z-10 text-muted-foreground"
        >
          <X />
        </Button>
        <div className="px-4 pt-3.5 pb-2">
          <p id={labelId} className="pr-7 text-[15px] leading-6 font-medium">
            {parsed.prompt}
          </p>
          <OptionMenu>
            <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col gap-0.5">
              {parsed.options.map((option, index) => {
                const on = picked === index;
                return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  data-menu-row
                  aria-checked={on}
                  disabled={!interactive}
                  onClick={() => pick(index)}
                  className="relative z-10 flex items-center gap-1.5 rounded-lg py-1.5 pr-2 pl-1 text-left focus-visible:bg-muted disabled:opacity-70"
                >
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-full transition-colors",
                      on ? "bg-primary text-primary-foreground" : "border-[1.5px] border-border text-transparent",
                    )}
                  >
                    <span
                      className="size-1.5 rounded-full bg-primary-foreground transition-transform duration-200 motion-reduce:transition-none"
                      style={{ transform: on ? "scale(1)" : "scale(0)" }}
                    />
                  </span>
                  <span className={cn("text-sm leading-5", on ? "font-medium text-foreground" : "text-foreground/80")}>
                    {option.label}
                  </span>
                </button>
              );
            })}
            </div>
            {interactive ? (
              <label data-menu-row className="relative z-10 flex items-center rounded-lg py-1 pr-2 pl-1 focus-within:bg-muted">
                <input
                  value={custom}
                  onChange={(event) => {
                    setCustom(event.target.value);
                    setPicked(null);
                    if (timer.current) clearTimeout(timer.current);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && hasAnswer) {
                      event.preventDefault();
                      send();
                    }
                  }}
                  placeholder="Something else…"
                  aria-label="Custom answer"
                  className="min-w-0 flex-1 bg-transparent px-1.5 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
              </label>
            ) : null}
          </OptionMenu>
        </div>
        <div className="flex items-center justify-end gap-1.5 border-t border-border px-3 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (timer.current) clearTimeout(timer.current);
              setOpen(false);
            }}
          >
            Skip
          </Button>
          <Button type="button" size="sm" disabled={!interactive || !hasAnswer} onClick={send}>
            Send
          </Button>
        </div>
      </div>
    </div>
  );
}

function OptionMenu({ children }: { children: React.ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);

  function place(target: EventTarget | null) {
    const root = rootRef.current;
    if (!root || !(target instanceof Element)) return;
    const row = target.closest("[data-menu-row]");
    if (!(row instanceof HTMLElement) || !root.contains(row)) return;
    setBox({ top: row.offsetTop, height: row.offsetHeight });
  }

  return (
    <div
      ref={rootRef}
      className="relative mt-2.5 flex flex-col gap-0.5"
      onMouseMove={(event) => place(event.target)}
      onMouseLeave={() => setBox(null)}
      onFocus={(event) => place(event.target)}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 rounded-lg bg-muted transition-[transform,height,opacity] duration-150 motion-reduce:transition-none"
        style={{
          height: box?.height ?? 0,
          transform: `translateY(${box?.top ?? 0}px)`,
          opacity: box ? 1 : 0,
        }}
      />
      {children}
    </div>
  );
}
