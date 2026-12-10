"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useAppState } from "@/components/app-state";
import { readJson } from "@/components/client-api";
import { SkillEditor } from "@/components/skill-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  briefFromSpark,
  briefSaveError,
  emptySkillMessage,
  filterSkills,
  groupSkills,
  shelfForSkill,
  skillFilters,
  type SkillShelfId,
} from "@/lib/skill-desk";
import type { SkillInfo } from "@/lib/types";
import { cn } from "cn";

export function SkillsDesk({ onInsertSkill }: { onInsertSkill: (name: string) => void }) {
  const { skills, skippedSkills, refreshSkills } = useAppState();
  const [query, setQuery] = useState("");
  const [shelfId, setShelfId] = useState<SkillShelfId | "all">("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [crafting, setCrafting] = useState(false);
  const skillListRef = useRef<HTMLDivElement>(null);
  const filters = skillFilters(skills);
  const shelf = filters.some((filter) => filter.id === shelfId) ? shelfId : "all";
  const shown = filterSkills(skills, query, shelf);
  const groups = groupSkills(shown);

  useEffect(() => {
    if (!expanded) return;
    const list = skillListRef.current;
    const item = document.getElementById(`skill-row-${expanded}`);
    if (!list || !item) return;
    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    const sticky = list.firstElementChild?.getBoundingClientRect().height ?? 0;
    const topEdge = listRect.top + sticky;
    if (itemRect.top < topEdge) list.scrollTop -= topEdge - itemRect.top;
    else if (itemRect.bottom > listRect.bottom) list.scrollTop += itemRect.bottom - listRect.bottom;
  }, [expanded, skills, query, shelf]);

  function openCraft() {
    setCrafting(true);
    setEditing(null);
  }

  return (
    <section>
      <h3 className="text-base font-medium tracking-tight">Skills</h3>
      <p className="mt-2 text-sm leading-6">
        Search skills on this machine, or shape an idea into a brief. Shipped skills and saved briefs live in
        .agents/skills. Skills in ~/.agents/skills are read too. Nothing is fetched.
      </p>
      {crafting ? (
        <CraftBrief
          taken={skills.map((skill) => skill.name)}
          onCancel={() => setCrafting(false)}
          onSaved={async (savedName) => {
            await refreshSkills();
            setCrafting(false);
            setExpanded(savedName);
            setShelfId("all");
            setQuery("");
          }}
        />
      ) : (
        <>
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or description"
            aria-label="Search skills"
            className="mt-3 h-11"
            spellCheck={false}
          />
          <div className="mt-1 flex gap-3 overflow-x-auto scroll-hidden" role="tablist" aria-label="Skill source">
            {filters.map((filter) => {
              const selected = shelf === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={cn(
                    "min-h-11 shrink-0 border-b pb-0.5 text-[11px] tracking-[0.14em] uppercase",
                    selected ? "border-copper text-foreground" : "border-transparent text-muted-foreground",
                  )}
                  onClick={() => setShelfId(filter.id)}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
          <div ref={skillListRef} className="max-h-[min(22rem,50dvh)] overflow-y-auto overscroll-contain">
            <div className="sticky top-0 z-10 bg-card pb-2">
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-border px-3 py-2 text-left"
                onClick={openCraft}
              >
                <Plus className="size-4 shrink-0 text-copper" />
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-sm text-copper">Create</span>
                  <span className="block truncate text-xs text-muted-foreground">Shape a spark into a skill brief</span>
                </span>
              </button>
            </div>
            <ul className="space-y-2" aria-label="Skills">
              {shown.length === 0 ? (
                <li className="px-1 text-sm text-muted-foreground">{emptySkillMessage(query, shelf)}</li>
              ) : null}
              {groups.map((group) => (
                <li key={group.shelf.id}>
                  <div className="px-1 pt-2 pb-1">
                    <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">{group.shelf.label}</p>
                    <p className="font-mono text-xs text-muted-foreground">{group.shelf.hint}</p>
                  </div>
                  <ul className="space-y-2" aria-label={group.shelf.label}>
                    {group.skills.map((skill) => (
                      <SkillRow
                        key={skill.name}
                        skill={skill}
                        open={expanded === skill.name}
                        onToggle={() => setExpanded(expanded === skill.name ? null : skill.name)}
                        onEdit={() => setEditing(skill.name)}
                        onInsert={() => onInsertSkill(skill.name)}
                      />
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
          {skippedSkills.length > 0 ? (
            <p className="mt-2 text-sm text-destructive">
              {skippedSkills.length} skill file{skippedSkills.length === 1 ? "" : "s"} skipped. Check the frontmatter.
            </p>
          ) : null}
        </>
      )}
      <SkillEditor
        key={editing ?? "closed"}
        open={editing !== null}
        skillName={editing}
        onClose={() => setEditing(null)}
        onSaved={async (savedName) => {
          await refreshSkills();
          setExpanded(savedName || null);
        }}
      />
    </section>
  );
}

function SkillRow({
  skill,
  open,
  onToggle,
  onEdit,
  onInsert,
}: {
  skill: SkillInfo;
  open: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onInsert: () => void;
}) {
  const panelId = `skill-panel-${skill.name}`;
  const summary = skill.description.replace(/\s+/g, " ").trim();
  const shelf = shelfForSkill(skill);
  const extras = skill.files.filter((file) => file !== "SKILL.md");
  return (
    <li id={`skill-row-${skill.name}`} className="overflow-hidden rounded-xl border border-border">
      <button
        type="button"
        className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <ChevronRight
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-out motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-mono text-sm text-copper">{skill.name}</span>
          {summary ? <span className="block truncate text-xs text-muted-foreground">{summary}</span> : null}
        </span>
        <span className="shrink-0 text-[11px] text-muted-foreground">{shelf.short}</span>
      </button>
      {open ? (
        <div id={panelId} className="border-t border-border px-3 pt-2 pb-3">
          <p className="text-sm leading-6">{skill.description}</p>
          <p className="mt-2 truncate font-mono text-xs text-muted-foreground">{skill.path}</p>
          {extras.length > 0 ? (
            <p className="mt-1 truncate font-mono text-xs text-muted-foreground">{extras.join(", ")}</p>
          ) : null}
          {skill.disableModelInvocation ? (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Hidden from the model index. /name still loads it.</p>
          ) : null}
          {skill.origin === "global" ? (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Editing saves a copy in .agents/skills and leaves this folder in place.
            </p>
          ) : null}
          {skill.origin === "legacy" ? (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Saving moves this skill into .agents/skills.</p>
          ) : null}
          <div className="mt-2 flex gap-1">
            <button
              type="button"
              className="inline-flex min-h-11 items-center px-2 text-sm underline-offset-2 hover:underline"
              onClick={onEdit}
            >
              Edit
            </button>
            <button
              type="button"
              className="inline-flex min-h-11 items-center px-2 text-sm underline-offset-2 hover:underline"
              onClick={onInsert}
            >
              Insert
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function CraftBrief({
  taken,
  onCancel,
  onSaved,
}: {
  taken: string[];
  onCancel: () => void;
  onSaved: (name: string) => Promise<void>;
}) {
  const [spark, setSpark] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [body, setBody] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [shaped, setShaped] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const problem = briefSaveError({ name, description, body, taken });
  const complete = Boolean(name.trim() && description.trim() && body.trim());
  const fieldError =
    problem && !problem.startsWith("Name, description, and procedure") && (shaped || complete) ? problem : null;

  function shape() {
    const brief = briefFromSpark(spark, taken);
    if (!brief.description) {
      setError("Write a spark first.");
      return;
    }
    setName(brief.name);
    setDescription(brief.description);
    setBody(brief.body);
    setTruncated(brief.truncated);
    setShaped(true);
    setError(null);
  }

  async function save() {
    if (problem) {
      setError(problem);
      return;
    }
    setPending(true);
    setError(null);
    try {
      await readJson(
        await fetch("/api/skills", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim(),
            body,
            disableModelInvocation: false,
            references: [],
          }),
        }),
      );
      await onSaved(name.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the skill.");
    } finally {
      setPending(false);
    }
  }

  const shownError = error ?? fieldError;

  return (
    <div className="mt-4">
      <button
        type="button"
        className="inline-flex min-h-11 items-center text-sm text-copper"
        onClick={onCancel}
      >
        Back to skills
      </button>
      <label className="mt-2 block text-sm">
        Spark
        <Textarea
          className="mt-1.5 min-h-20 text-sm"
          value={spark}
          onChange={(event) => setSpark(event.target.value)}
          aria-label="Skill spark"
          placeholder="What should this skill do, and when?"
        />
      </label>
      <p className="mt-5 text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Brief</p>
      <p className="mt-2 text-sm leading-6">
        Shape fills the name, when to use it, and the procedure. Edit those, then save. The brief is written as
        SKILL.md under .agents/skills.
      </p>
      <label className="mt-3 block text-sm">
        Name
        <Input
          className="mt-1.5 h-11 font-mono"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label="Skill name"
          spellCheck={false}
          placeholder="lowercase-words"
        />
      </label>
      {shaped && !name.trim() ? (
        <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
          This spark does not make a skill name. Use lowercase words and single hyphens. ask, plan, and agent are reserved.
        </p>
      ) : null}
      <label className="mt-3 block text-sm">
        <span className="flex items-baseline justify-between gap-3">
          When to use
          {description.trim() ? (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">{description.trim().length}/1024</span>
          ) : null}
        </span>
        <Textarea
          className="mt-1.5 min-h-16 text-sm"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          aria-label="Skill description"
          placeholder="What it does, and the situation that should load it."
        />
      </label>
      <label className="mt-3 block text-sm">
        Procedure
        <Textarea
          className="mt-1.5 min-h-40 font-mono text-xs"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-label="Skill procedure"
        />
      </label>
      {truncated ? (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          The spark is longer than a brief can hold. The fields stop at the limit. Shorten it if the cut matters.
        </p>
      ) : null}
      {shaped ? (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Shape again to refill the brief from the spark.</p>
      ) : null}
      {shownError ? <p className="mt-2 text-sm text-destructive">{shownError}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11" disabled={!spark.trim() || pending} onClick={shape}>
          Shape brief
        </Button>
        <Button type="button" className="h-11" disabled={pending || Boolean(problem)} onClick={() => void save()}>
          {pending ? "Saving…" : "Save skill"}
        </Button>
      </div>
    </div>
  );
}
