import type { SkillOrigin } from "@/lib/types";

/** Chat-mode names. A skill cannot use one, or `/name` would be a mode switch. */
export const RESERVED_SKILL_NAMES = new Set(["ask", "plan", "agent"]);

const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const NAME_STOP = new Set(["a", "an", "the", "from", "for", "to", "of", "and", "or", "with", "when", "into", "on", "in"]);
const MAX_DESCRIPTION = 1024;
const MAX_BODY = 20_000;

export type SkillShelfId = "install" | "older" | "home" | "project";

export type SkillShelf = {
  id: SkillShelfId;
  label: string;
  hint: string;
  short: string;
};

const SHELF_ORDER: SkillShelfId[] = ["install", "older", "home", "project"];

export type DeskSkill = {
  name: string;
  description: string;
  path: string;
  origin: SkillOrigin;
};

function parentPath(value: string): string {
  const index = value.lastIndexOf("/");
  return index > 0 ? value.slice(0, index) : value;
}

/** Where a discovered skill sits on the desk. Shipped skills and saved briefs share the install shelf. */
export function shelfForSkill(skill: Pick<DeskSkill, "origin" | "path">): SkillShelf {
  if (skill.origin === "legacy") {
    return { id: "older", label: "Older folder", hint: "skills/", short: "Older" };
  }
  if (skill.origin === "global") {
    const hint = skill.path.startsWith("~/.agents/skills") ? "~/.agents/skills" : parentPath(skill.path);
    return { id: "home", label: "On this machine", hint, short: "Home" };
  }
  if (skill.path === ".agents/skills" || skill.path.startsWith(".agents/skills/")) {
    return { id: "install", label: "This install", hint: ".agents/skills", short: "Install" };
  }
  return { id: "project", label: "Bound project", hint: parentPath(skill.path), short: "Project" };
}

export function filterSkills<T extends DeskSkill>(
  skills: readonly T[],
  query: string,
  shelf: SkillShelfId | "all",
): T[] {
  const needle = query.trim().toLowerCase();
  return skills.filter((skill) => {
    if (shelf !== "all" && shelfForSkill(skill).id !== shelf) return false;
    if (!needle) return true;
    return `${skill.name}\n${skill.description}\n${skill.path}`.toLowerCase().includes(needle);
  });
}

export function groupSkills<T extends DeskSkill>(skills: readonly T[]): { shelf: SkillShelf; skills: T[] }[] {
  const buckets = new Map<SkillShelfId, { shelf: SkillShelf; skills: T[] }>();
  for (const skill of skills) {
    const shelf = shelfForSkill(skill);
    const bucket = buckets.get(shelf.id);
    if (bucket) bucket.skills.push(skill);
    else buckets.set(shelf.id, { shelf, skills: [skill] });
  }
  return SHELF_ORDER.flatMap((id) => {
    const bucket = buckets.get(id);
    return bucket ? [bucket] : [];
  });
}

export function emptySkillMessage(query: string, shelf: SkillShelfId | "all"): string {
  if (query.trim()) return "No skill matches that search.";
  if (shelf === "home") return "No skills in ~/.agents/skills.";
  if (shelf === "install") return "No skills in .agents/skills.";
  if (shelf === "older") return "No skills in the older skills folder.";
  if (shelf === "project") return "No skills in a bound project.";
  return "No skills on this machine yet.";
}

export type SkillFilter = { id: SkillShelfId | "all"; label: string };

export function skillFilters(skills: readonly DeskSkill[]): SkillFilter[] {
  const present = new Set(skills.map((skill) => shelfForSkill(skill).id));
  const filters: SkillFilter[] = [
    { id: "all", label: "All" },
    { id: "install", label: "Install" },
    { id: "home", label: "Home" },
  ];
  if (present.has("older")) filters.push({ id: "older", label: "Older" });
  if (present.has("project")) filters.push({ id: "project", label: "Project" });
  return filters;
}

export type SkillBrief = {
  name: string;
  description: string;
  body: string;
  truncated: boolean;
};

/** A lowercase hyphenated name from the spark, skipping reserved mode names and names already on disk. */
export function suggestSkillName(spark: string, taken: readonly string[] = []): string {
  const slug = spark
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
  const parts = slug.split("-").filter(Boolean);
  const content = parts.filter((word) => !NAME_STOP.has(word));
  const base = (content.length > 0 ? content : parts).slice(0, 5).join("-").slice(0, 64).replace(/-+$/g, "");
  if (!base || !NAME_RE.test(base) || RESERVED_SKILL_NAMES.has(base)) return "";
  if (!taken.includes(base)) return base;
  for (let n = 2; n < 100; n += 1) {
    const suffix = `-${n}`;
    const candidate = `${base.slice(0, 64 - suffix.length).replace(/-+$/g, "")}${suffix}`;
    if (NAME_RE.test(candidate) && !RESERVED_SKILL_NAMES.has(candidate) && !taken.includes(candidate)) return candidate;
  }
  return "";
}

function titleFrom(name: string, spark: string): string {
  if (name) {
    return name
      .split("-")
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }
  const line = spark.trim().split("\n")[0]?.replace(/\s+/g, " ").trim() ?? "";
  if (!line) return "New skill";
  return line.length > 72 ? `${line.slice(0, 69)}…` : line;
}

/**
 * Turn a spark into a skill brief the store can write.
 * An empty spark yields empty fields. A long spark is cut to the skill limits and marked truncated.
 */
export function briefSaveError(input: {
  name: string;
  description: string;
  body: string;
  taken: readonly string[];
}): string | null {
  const name = input.name.trim();
  const description = input.description.trim();
  const body = input.body.trim();
  if (!name || !description || !body) return "Name, description, and procedure are required.";
  if (RESERVED_SKILL_NAMES.has(name)) return `"${name}" is reserved for a chat mode.`;
  if (!NAME_RE.test(name) || name.length > 64) {
    return "Name must be 1–64 characters of lowercase letters, numbers, and single hyphens.";
  }
  if (input.taken.includes(name)) return `A skill named "${name}" is already on this machine.`;
  if (description.length > MAX_DESCRIPTION) return "Description must be 1024 characters or fewer.";
  if (body.length > MAX_BODY) return `Procedure is ${body.length} characters. The limit is ${MAX_BODY}.`;
  return null;
}

export function briefFromSpark(spark: string, taken: readonly string[] = []): SkillBrief {
  const raw = spark.trim();
  if (!raw) return { name: "", description: "", body: "", truncated: false };
  const name = suggestSkillName(raw, taken);
  const flat = raw.replace(/\s+/g, " ").trim();
  const description = flat.slice(0, MAX_DESCRIPTION);
  const head = [
    `# ${titleFrom(name, raw)}`,
    "",
    "Follow the spark. Do not widen the task.",
    "",
    "1. Check that the request matches the description. If it does not, stop.",
    "2. Do the work named in the spark.",
    "3. Reply with that outcome, and leave out steps the spark did not ask for.",
    "",
    "## Spark",
    "",
  ].join("\n");
  const room = Math.max(0, MAX_BODY - head.length - 1);
  const sparkText = raw.slice(0, room);
  const body = `${head}${sparkText}\n`.slice(0, MAX_BODY);
  return {
    name,
    description,
    body,
    truncated: description.length < flat.length || sparkText.length < raw.length,
  };
}
