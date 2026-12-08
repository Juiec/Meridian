import { fetchPublicUrl } from "@/lib/fetch-url";
import { validSize } from "@/lib/image-generator";
import { ImageSettingsError, resolveImageTarget } from "@/lib/image-settings";
import { applyMemory, MEMORY_LIMITS, type MemoryOp, type MemoryTarget } from "@/lib/memory";
import { getProject } from "@/lib/projects";
import { createSkill, readSkillSource, updateSkill } from "@/lib/skill-store";
import { discoverSkills, readSkillFile, repoAgentsRoots, type ExtraSkillRoot } from "@/lib/skills";
import { fileSessionAsTrip, getSession } from "@/lib/sessions";
import { executeTravelTool } from "@/lib/travel";
import { executeWorkspaceTool } from "@/lib/workspace";

export type ToolDefinition = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

const operationSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    action: { type: "string", enum: ["add", "patch", "remove"] },
    content: { type: "string" },
    old_text: {
      type: "string",
      description:
        "Unique substring identifying one entry for patch or remove. An exact full-entry match rewrites that entry on patch.",
    },
  },
  required: ["action"],
};

export const TOOLS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "memory",
      description:
        "Add, patch, or remove entries in MEMORY (agent notes, 2200 chars) or USER (profile, 1375 chars). Over-limit writes return an error and change nothing. The system-prompt snapshot stays frozen until the next session; this result is the live state.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          target: {
            type: "string",
            enum: ["memory", "user"],
            description: "memory = agent notes. user = the person's profile.",
          },
          operations: { type: "array", items: operationSchema },
        },
        required: ["target", "operations"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "skill_view",
      description:
        "Load a skill's instructions, or a reference file inside that skill. Includes this install and, when the chat is bound to a project, each cloned repository's .agents folder (projects/<id>/<repo>/.agents). Call this when a task matches a skill before following the procedure.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string", description: "Skill name from the index, such as code-explain." },
          path: {
            type: "string",
            description: "Optional path inside the skill, such as references/source-rubric.md. Omit to load SKILL.md.",
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_skills",
      description:
        "List installed skills with name, description, and path. Includes this install and, when the chat is bound to a project, skills under each cloned repository's .agents folder. The index is already in the system prompt; use this to confirm the live disk state.",
      parameters: { type: "object", additionalProperties: false, properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "skill_write",
      description:
        "Create or replace a skill. Call only when the user explicitly asked to create, edit, or change a skill. Do not call it because a task seems repeatable, and do not suggest a skill they did not ask for.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string", description: "Skill name: lowercase words and single hyphens, 64 characters or fewer." },
          description: {
            type: "string",
            description: "What the skill does and the situation that should load it. 1024 characters or fewer.",
          },
          body: { type: "string", description: "The procedure, without frontmatter. 20000 characters or fewer." },
          previousName: {
            type: "string",
            description: "Existing name, only when the user asked to rename the skill.",
          },
          disableModelInvocation: {
            type: "boolean",
            description: "True only when the user wants the skill hidden from the index and loaded by /name.",
          },
          references: {
            type: "array",
            description: "Optional references/ files. On an edit, omit this to keep the current files.",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                name: { type: "string", description: "File name such as notes.md or notes.txt." },
                content: { type: "string" },
              },
              required: ["name", "content"],
            },
          },
        },
        required: ["name", "description", "body"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delegate",
      description:
        "Hand one task to a subagent that starts from a short context summary, not this chat. Use it when the next step would fill the context with a page, search results, or several lookups. The subagent does not see this conversation. Always pass context with the facts, constraints, and decisions it needs. You receive a short result, not its tool trace. Up to 3 calls per turn.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          task: { type: "string", description: "One assignment. Say what done looks like." },
          context: {
            type: "string",
            description: "Facts the subagent cannot see: names, dates, constraints, and decisions so far. Keep it short.",
          },
          title: { type: "string", description: "Optional label, about 3 to 6 words." },
        },
        required: ["task"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "fetch_url",
      description:
        "Fetch a public http(s) URL and return readable text. Refuses private, loopback, and link-local addresses. Truncates long pages and says so.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          url: { type: "string", description: "Absolute http or https URL." },
        },
        required: ["url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "current_time",
      description: "Return the server clock as UTC and local time. Use when the answer depends on the actual time.",
      parameters: { type: "object", additionalProperties: false, properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "image_generate",
      description:
        "Prepare an image with the saved Image Studio endpoint and its API key. Does not call the provider. The user confirms in the chat, and that confirmation sends the request. Omit endpointId and model so the Image Studio default is used (gpt-image-2 when that endpoint offers it). Use it when the user asks for an image, or after /image.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          prompt: {
            type: "string",
            description: "Detailed description of the image to create.",
          },
          size: {
            type: "string",
            description: 'Optional: "auto", "1024x1024", "1536x1024", "1024x1536", or WIDTHxHEIGHT (256-4096, multiples of 16).',
          },
          n: { type: "integer", minimum: 1, maximum: 10, description: "How many images, 1 to 10. Defaults to 1." },
          endpointId: {
            type: "string",
            description: "Optional saved image endpoint id. Omit it to use the Image Studio default. A chat endpoint is refused.",
          },
          model: {
            type: "string",
            description: "Optional image model id. Defaults to gpt-image-2 when the Image Studio endpoint offers it.",
          },
        },
        required: ["prompt"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "travel_geocode",
      description:
        "Look up a place name with Open-Meteo geocoding. Returns latitude, longitude, and a label. Use this before weather, places, or pinning. Do not invent coordinates. Do not assume a home city.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: { query: { type: "string", description: "City, neighborhood, or address." } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "travel_weather",
      description:
        "Forecast from Open-Meteo for a place name or coordinates. Only the returned days are known. Do not invent weather outside that window.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: { place: { type: "string" }, lat: { type: "number" }, lng: { type: "number" } },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "travel_places",
      description:
        "Find nearby points of interest from OpenStreetMap. Pass a place name or coordinates and a query such as museum or station. An empty list means nothing matched.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          place: { type: "string" },
          lat: { type: "number" },
          lng: { type: "number" },
          query: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "travel_route",
      description:
        "Distance and duration between two places. Uses OSRM when it responds, and always includes straight-line distance. Do not state a travel time this tool did not return.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          fromLat: { type: "number" },
          fromLng: { type: "number" },
          toLat: { type: "number" },
          toLng: { type: "number" },
          profile: { type: "string", enum: ["driving", "foot"] },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "travel_prices",
      description:
        "Compare fare quotes between two places. Without a configured price URL these are illustrative distance estimates and live is false. Links only open a public search. Never book, pay, or collect card details.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          date: { type: "string", description: "YYYY-MM-DD if known." },
          passengers: { type: "number" },
        },
        required: ["from", "to"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "travel_plan",
      description:
        "List, add, remove, or update places on the Travel Planner map. Add geocodes a name when coordinates are omitted. This does not book anything.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          action: { type: "string", enum: ["list", "add", "remove", "update"] },
          name: { type: "string" },
          lat: { type: "number" },
          lng: { type: "number" },
          kind: { type: "string", enum: ["destination", "stay", "poi", "transit"] },
          day: { type: "number", description: "Optional itinerary day, a whole number from 1 to 365." },
          note: { type: "string" },
          id: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "workspace_list",
      description:
        "List files and folders in the project this chat is bound to. Paths are relative to that project. Omit path to list the top. Refuses paths outside the project.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          path: { type: "string", description: "Optional folder inside the project, such as src or a cloned repository name." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "workspace_read",
      description:
        "Read a text file inside the bound project as numbered lines (number|text). Long files return a window. Pass start_line and end_line to read another range. Refuses secrets, binary files, and paths outside the project.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          path: { type: "string", description: "Relative path, such as README.md or repo/src/app.ts." },
          start_line: { type: "number", description: "First line to return, starting at 1. Omit to start at the top." },
          end_line: { type: "number", description: "Last line to return, inclusive. Omit to read onward until the window is full." },
        },
        required: ["path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "workspace_edit",
      description:
        "Replace a line range in a project file with your own text. Lines are 1-based and inclusive, matching workspace_read. content can be one line or several, and can be shorter or longer than the range. An empty content deletes those lines. Does not rewrite the rest of the file.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          path: { type: "string", description: "Relative path of an existing text file." },
          start_line: { type: "number", description: "First line to replace, starting at 1." },
          end_line: { type: "number", description: "Last line to replace, inclusive. Omit to replace only start_line." },
          content: { type: "string", description: "The replacement lines. Use a newline between lines." },
        },
        required: ["path", "start_line", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "workspace_write",
      description:
        "Create or replace a text file inside the bound project. Parent folders are created. Refuses secrets and paths outside the project. Does not run the file.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          path: { type: "string" },
          content: { type: "string" },
        },
        required: ["path", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "workspace_run",
      description:
        "Run a shell command in the bound project folder, such as a test or a build. Output is capped and the command stops after 60 seconds. The command starts in the project folder.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          command: { type: "string", description: "Command to run, such as npm test." },
        },
        required: ["command"],
      },
    },
  },
];

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function parseToolArguments(raw: string): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: {} };
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    const record = asRecord(parsed);
    if (!record) return { ok: false, error: "Tool arguments must be a JSON object." };
    return { ok: true, value: record };
  } catch {
    return { ok: false, error: "Arguments were not valid JSON." };
  }
}

function memoryOps(value: unknown): MemoryOp[] | { error: string } {
  if (!Array.isArray(value)) return { error: "operations must be an array." };
  const ops: MemoryOp[] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (!record) return { error: "Each operation must be an object." };
    const action = record.action;
    if (action !== "add" && action !== "patch" && action !== "remove") {
      return { error: "Each operation needs action add, patch, or remove." };
    }
    ops.push({
      action,
      content: typeof record.content === "string" ? record.content : undefined,
      old_text: typeof record.old_text === "string" ? record.old_text : undefined,
    });
  }
  return ops;
}

export function projectSkillRoots(projectId: string | null | undefined): ExtraSkillRoot[] {
  if (!projectId) return [];
  const project = getProject(projectId);
  if (!project) return [];
  return repoAgentsRoots(project.root);
}

function sessionSkillRoots(sessionId: string | undefined): ExtraSkillRoot[] {
  if (!sessionId) return [];
  return projectSkillRoots(getSession(sessionId)?.projectId);
}

export type ToolContext = {
  sessionId?: string;
  toolCallId?: string;
  mode?: "agent" | "ask" | "plan";
  delegate?: (rawArgs: string) => Promise<Record<string, unknown>>;
};

const RESERVED_SKILL_NAMES = new Set(["ask", "plan", "agent"]);

function writeSkill(args: Record<string, unknown>): Record<string, unknown> {
  const name = typeof args.name === "string" ? args.name.trim() : "";
  if (!name) return { ok: false, error: "skill_write requires name." };
  if (RESERVED_SKILL_NAMES.has(name)) return { ok: false, error: `"${name}" is reserved for a chat mode.` };
  const previousName = typeof args.previousName === "string" ? args.previousName.trim() : "";
  if (previousName && RESERVED_SKILL_NAMES.has(previousName)) {
    return { ok: false, error: `"${previousName}" is reserved for a chat mode.` };
  }
  const target = previousName || name;
  if (name === "create-skill" && target !== "create-skill") {
    return { ok: false, error: "create-skill cannot be replaced by another skill." };
  }
  const existing = discoverSkills().skills.find((skill) => skill.name === target);
  let current: ReturnType<typeof readSkillSource> | null = null;
  if (existing) {
    try {
      current = readSkillSource(target);
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Could not read the skill." };
    }
  } else if (previousName) {
    return { ok: false, error: `No skill named "${previousName}".` };
  }
  const description = typeof args.description === "string" ? args.description : (current?.description ?? "");
  const body = typeof args.body === "string" ? args.body : (current?.body ?? "");
  let disableModelInvocation = current?.disableModelInvocation ?? false;
  if (typeof args.disableModelInvocation === "boolean") disableModelInvocation = args.disableModelInvocation;
  if (name === "create-skill" && args.disableModelInvocation !== false) disableModelInvocation = true;
  let references = current?.references ?? [];
  if (Array.isArray(args.references)) {
    references = [];
    for (const item of args.references) {
      if (!item || typeof item !== "object") return { ok: false, error: "Each reference must be an object." };
      const record = item as Record<string, unknown>;
      references.push({
        name: typeof record.name === "string" ? record.name.trim() : "",
        content: typeof record.content === "string" ? record.content : "",
      });
    }
  }
  const draft = { name, description, body, disableModelInvocation, references };
  try {
    const saved = existing ? updateSkill(target, draft) : createSkill(draft);
    return {
      ok: true,
      action: existing ? "updated" : "created",
      name: saved.name,
      description: saved.description,
      path: saved.path,
      disableModelInvocation: saved.disableModelInvocation,
      files: saved.files,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not write the skill." };
  }
}

export async function executeTool(
  name: string,
  rawArgs: string,
  context: ToolContext = {},
): Promise<Record<string, unknown>> {
  const parsed = parseToolArguments(rawArgs);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const args = parsed.value;

  if (name.startsWith("travel_")) {
    const session = context.sessionId ? getSession(context.sessionId) : null;
    return executeTravelTool(name, args, session?.purpose === "travel" ? session.id : undefined);
  }

  if (name === "memory") {
    const target = args.target;
    if (target !== "memory" && target !== "user") {
      return {
        ok: false,
        error: 'target must be "memory" or "user".',
        limits: MEMORY_LIMITS,
      };
    }
    const ops = memoryOps(args.operations);
    if ("error" in ops) return { ok: false, error: ops.error };
    const result = applyMemory(target as MemoryTarget, ops);
    return { ...result };
  }

  if (name === "skill_view") {
    const skillName = typeof args.name === "string" ? args.name.trim() : "";
    if (!skillName) return { ok: false, error: "skill_view requires name." };
    if (skillName === "itinerary-day" && context.sessionId) fileSessionAsTrip(context.sessionId);
    const rel = typeof args.path === "string" ? args.path : undefined;
    return readSkillFile(skillName, rel, sessionSkillRoots(context.sessionId));
  }

  if (name === "list_skills") {
    const { skills, skipped } = discoverSkills(undefined, sessionSkillRoots(context.sessionId));
    return {
      ok: true,
      skills: skills.map((skill) => ({
        name: skill.name,
        description: skill.description,
        path: skill.rel,
        disableModelInvocation: skill.disableModelInvocation,
        files: skill.files,
      })),
      skipped,
    };
  }

  if (name === "skill_write") return writeSkill(args);

  if (name === "fetch_url") {
    const url = typeof args.url === "string" ? args.url : "";
    if (!url) return { ok: false, error: "fetch_url requires url." };
    return fetchPublicUrl(url);
  }

  if (name === "image_generate") {
    const prompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
    if (!prompt) return { ok: false, error: "image_generate requires a prompt." };
    const size = typeof args.size === "string" && args.size.trim() ? args.size.trim() : "auto";
    const n = typeof args.n === "number" && Number.isInteger(args.n) ? args.n : 1;
    if (!validSize(size)) return { ok: false, error: "Choose a supported image size (dimensions must be multiples of 16)." };
    if (n < 1 || n > 10) return { ok: false, error: "Batch amount must be between 1 and 10." };
    try {
      const target = resolveImageTarget({
        endpointId: typeof args.endpointId === "string" ? args.endpointId : undefined,
        model: typeof args.model === "string" ? args.model : undefined,
      });
      const keyNote = target.apiKeySet
        ? "The saved Image Studio key is sent only after you confirm."
        : "This endpoint has no saved key. Confirm only if the service does not need one.";
      return {
        ok: true,
        needsConfirm: true,
        text: `Confirm to generate with ${target.endpointName} · ${target.model}. ${keyNote}`,
        prompt,
        size,
        n,
        endpointId: target.endpointId,
        endpointName: target.endpointName,
        model: target.model,
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof ImageSettingsError || error instanceof Error ? error.message : "Image generation failed.",
      };
    }
  }

  if (name.startsWith("workspace_")) {
    return executeWorkspaceTool(name, args, context.sessionId);
  }

  if (name === "current_time") {
    const now = new Date();
    return {
      ok: true,
      utc: now.toISOString(),
      epochMs: now.getTime(),
      local: now.toString(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    };
  }

  return { ok: false, error: `Unknown tool "${name}".` };
}
