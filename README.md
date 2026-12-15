# Meridian

Meridian is a personal agent UI for a model you already run. The Next.js server talks to LM Studio’s OpenAI-compatible API (`/v1/chat/completions` and `/v1/models`), including streaming and tool calls. The browser never dials your tailnet itself. Sessions, a skill index, and two short memory files stay on disk.

It borrows the shape of [Hermes Agent](https://hermes-agent.nousresearch.com/docs/developer-guide/prompt-assembly) and [Pi](https://pi.dev/docs/latest/skills): a cache-friendly prompt, skills loaded on demand, and bounded memory that errors instead of silently truncating. The prose and code are original.

![Meridian product view](docs/meridian-product.png)

Wireframe overview of the app layout.

## Run locally

Node.js 22 or newer (the app uses `node:sqlite`).

```bash
npm install
cp .env.example .env.local
npm run dev
```

With the default settings, open `http://127.0.0.1:43123` on this machine. To use a particular network interface, set `MERIDIAN_HOSTNAME` in `.env.local`; use that address or the machine's MagicDNS name to connect from your tailnet. For a native window on this machine, use [Desktop](#desktop).

## Places

The left edge is a slim rail: **Chats**, **Image Studio**, **Travel Planner**, **Knowledge**, **Desk**, and **Settings**. Rest the pointer on the rail and it widens to show those names beside the icons. On a phone those same places sit in a bottom bar, so the chat list is not a second column beside the conversation.

**Chats** is the conversation. The Chats button also folds and unfolds the chat list. **Desk** opens the skills, tools, and memory panel already on the right. It is not a separate page. **Image Studio**, **Travel Planner**, **Knowledge**, and **Settings** cover the chat. The conversation stays mounted underneath, so the draft, the scroll position, and the keyboard focus are still there when you come back to Chats.

**Knowledge** indexes local text files and linked folders for semantic retrieval. Choose an embedding model served by a saved endpoint in the Knowledge panel, then upload supported text/code files or link a folder by its full path on the Meridian machine. Linked folders are snapshots: use **Re-index** after files change. Hidden files, common secrets, and dependency/build folders are skipped; source files are never modified. The indexed passages and vectors stay in `data/meridian.sqlite`.

**Use knowledge in chat** is off until enabled and saved. When enabled, Meridian searches matching indexed sources for relevant passages and adds them to new turns with their source paths. Existing chats are not rewritten. If retrieval fails, the chat shows a note and tells the model not to claim it searched the library. Re-index sources after changing the embedding endpoint or model. The endpoint must expose an OpenAI-compatible `POST /embeddings` route.

`npm run dev` and `npm start` bind to `MERIDIAN_HOSTNAME` on port `43123`. The default is `0.0.0.0` (all interfaces); set a specific interface address in `.env.local` to restrict the bind. Do not forward port 43123 on your router. Tailscale is the access boundary, and the app has no login: anyone who can reach that address can use Meridian. The phone talks to Meridian. LM Studio still runs on the machine you configured in Settings.

`npm test` runs the agent, memory, skill, and client tests against a mock OpenAI server. Tailscale does not need to be running.

## Desktop

`npm run desktop` opens Meridian in a native window. `npm run electron` is the same command. The first run installs Electron into `desktop/` (it is not part of the Next.js install, and the Docker image does not download it). Electron 45 needs Node.js 22.12 or newer.

The shell finds this machine’s Tailscale IPv4 and starts Next.js on that address at port 43123. The address is whatever `tailscale ip -4` prints, or the `100.x` address on the Tailscale interface, for example `100.64.0.1`. The window loads that URL, such as `http://100.64.0.1:43123`. Another device on your tailnet opens the same URL. Closing the window, or Ctrl+C in the terminal, quits the app and stops the server this shell started.

`npm run dev` uses `MERIDIAN_HOSTNAME` from `.env.local`; set it to `0.0.0.0` if you also want to reach the dev server through localhost. The desktop app does not bind every interface, and it adds no login. Do not forward port 43123 on your router.

Set `MERIDIAN_TAILSCALE_IP` only when you need to pick the address yourself. It has to be a Tailscale IPv4, such as `100.64.0.1`. If Tailscale is not connected, the desktop app stops and says so. It does not fall back to localhost.

If Meridian is already listening on that Tailscale address, the window uses that server and leaves it running when you quit. If some other program has the address, the app stops and says so. It does not kill that program.

The first launch compiles the dev server, so the window can sit on “Starting Meridian…” for a bit. After `npm run build`, the same window can use the production server:

```bash
MERIDIAN_DESKTOP_MODE=start npm run desktop
```

`npm run desktop -- --start` does the same thing. `MERIDIAN_DESKTOP_DEVTOOLS=1`, or `npm run desktop -- --devtools`, opens DevTools. Leave that off for ordinary use.

Chat, memory, and the model stay in the Next.js app, on this machine, as they do in the browser. The shell is the window and the process that owns the server.

## Point it at LM Studio over Tailscale

1. In LM Studio, load a model and start the local server (default port **1234**). Enable the OpenAI-compatible endpoint. Tool calling has to be supported by the model you loaded.
2. Join the LM Studio machine to your tailnet. MagicDNS gives it a name like `studio.tailnet-name.ts.net`. Install steps are under [Install Tailscale](#install-tailscale).
3. In Meridian, open **Settings** and set the base URL:

```text
http://studio.tailnet-name.ts.net:1234/v1
```

Use `https` if you terminate TLS in front of LM Studio. If you leave the path off (`http://host:1234`), Meridian appends `/v1`. Put an API key in the key field only when the server expects `Authorization: Bearer …`. The profile is written to `data/endpoints.json`. The key is written to `data/secrets/endpoints.json` (mode 0600) and is not returned to the browser.

4. **Save & test connection**. The app calls `GET /v1/models` from the Next.js process and lists what the endpoint reports. Pick a default model id.

Settings can hold up to 16 named endpoints, each with its own base URL, key, and model list. Choose which endpoint new chats should use; existing chats keep their endpoint and model, and the chat header can switch either one for that session.

The same values can come from the environment until you save. A saved profile wins. The environment key is not copied into `data/endpoints.json`.

| Variable | Purpose |
| --- | --- |
| `LM_STUDIO_BASE_URL` | Base URL, including `/v1` |
| `LM_STUDIO_API_KEY` | Optional bearer token |
| `MODEL` | Default model id |

`npm run dev` does not need Tailscale installed. Set the URL to wherever LM Studio is reachable from that process. The Docker stack below joins the tailnet for you.

## Chat

- Streaming tokens, a thinking disclosure when the model emits reasoning, and a tool card for every call. A turn with two or more finished tool steps folds those cards into one line, such as “Worked for 12s · 4 steps”. Expand it to see each card and its result. A step that is still running, a question, or an image waiting on Generate stays on its own card. While the turn is still going, finished steps fold the same way once two of them are done. Markdown replies have copyable fenced code blocks; generated images and image attachments render inline.
- The loop keeps going until the model returns text with no tool calls, or after 8 passes. The last pass is forced to answer without tools. A steer can add up to 2 more passes.
- `delegate` sends one task to a subagent. The subagent starts from a short context summary, does the lookups, and returns only the result. Its tool trace stays out of this chat. A turn can start up to 3 subagents. Ask and Plan modes cannot delegate.
- While a turn is running, the composer stays open. **Steer** sends a correction into the current turn. Meridian interrupts the model call in progress, keeps any partial answer, and follows the new instruction on the next pass. A running subagent sees the same steer. **Stop** still ends the turn. On a phone, Agent, Ask, Plan, and Compact sit in one mode chip so Steer and Stop stay on that row.
- After the first answer is complete, Meridian names the chat from the user's request and the finished answer. The title appears in the header as soon as it is ready. If naming fails, it falls back to the first message and shows a brief naming note.
- **Stop** aborts the LM Studio request. Partial text is kept, a “Generation stopped.” note is stored, and unrun tool calls are closed with an error so the next turn stays valid. Closing the tab, locking the phone, or dropping the connection does not stop the turn: it keeps running on this machine. Opening the chat again shows the finished answer, or the text written so far when the turn is still going. **Retry** drops the last assistant turn and runs the same user message again.
- The header model control lists ids from the last successful `GET /v1/models`. If LM Studio is unreachable, that list stays available and a banner says the server is offline. You can still type an id before the first successful check. On a phone the header is one row: the menu, the session title, and a session menu for clean context, export, the endpoint, the model, and skills. Wide screens keep the controls in the header.
- **Image Studio** opens from the places rail and covers the chat. It can generate batches with `gpt-image-2`, choose a preset or custom canvas size, edit an uploaded PNG/JPEG/WebP, and attach reference pictures to look at. One request holds 16 pictures, shared by the picture being changed and the references. Each result and each saved image has a download button. The prompt stays on screen while the gallery scrolls. It uses the saved endpoint key from this machine. The results and their prompts are kept in the backend image log.
- Type `/image` plus a description in any chat. The model calls `image_generate`, which waits for **Generate image** in the transcript. That confirmation uses the Image Studio endpoint and its saved key, with default model `gpt-image-2` when the endpoint offers it, then writes the file under `data/images` and stores a record in SQLite beside the chat logs. The default endpoint and model live in `data/image-settings.json` and are the same pair Image Studio selects. Generated images appear in the transcript and in the Image Studio’s **Saved images** list. `GET /api/images?sessionId=…` lists records; `GET /api/images/<id>` serves the file.
- Attach text, markdown, code, or a PNG/JPEG/GIF/WebP image. Text is stored with the message and sent to the model as part of the turn. Images are sent as OpenAI-style `image_url` parts when the loaded model supports vision. Files named like `.env`, keys, or pems are refused, and a file that is mostly `KEY=value` lines is refused too.
- A plain-text paste of 4,000 characters or more becomes a `pasted-YYYYMMDD-HHMMSS.txt` chip (local time) instead of filling the composer. The message text limit stays 32,000 characters; the file does not count toward it. Shorter pastes stay in the field. Image and file pastes are unchanged. Text attachments still stop at 80,000 characters.
- Sessions can be renamed, pinned, archived, filed into sidebar folders, searched (title or transcript), exported as Markdown or JSON, and imported from a Meridian JSON export. Deleting a chat does not touch memory. SQLite lives at `data/meridian.sqlite`. Renaming updates the chat header immediately.
- `/name` at the start of a message loads that skill for the model. The transcript stores what you typed. Up to five leading skill tokens are honored. The older `/skill:name` form still works.
- `/ask` or `/ask-mode` switches the session to Ask mode: Meridian answers with read-only tools and will not write memory, generate images, update the trip, write project files, run commands, or call MCP or custom tools. `/plan` or `/plan-mode` uses those same tools, then stops with a plan instead of carrying it out. If a missing choice would change the plan, Meridian asks one question with a few directions. Pick one, or type your own answer, and planning continues with that choice. `/agent` returns to Agent mode, where every tool is available. The mode stays until another mode command. Typing `/` opens a menu of modes, skills, and tools. The text after `/` is a case-insensitive regular expression; an unfinished pattern is matched literally.
- When the visible history passes about 18,000 characters and there are more than two turns, older turns are summarized. The transcript shows a compaction note. The full messages stay in SQLite. The summary is what the model sees. Skill index changes are refreshed in existing chats on the next message; compaction also rebuilds the full system prompt from disk.
- The chat and trip headers show an approximate token count for the next request (prompt, history, and tools). When the host reports a context window, the count is shown against that limit. **Clean context** drops stored thinking. On a trip it also folds the lookup trace away and leaves the day being refined, the day before it, and at most two days after, each with its site description. Other days stay on the map.

## Projects

The sidebar **Projects** tab is a list of folders the model can work in. **Create project** makes a folder under `data/projects/`. **Link folder** points at a folder that already exists on this machine. The list is `data/projects.json`. Forgetting a linked folder removes it from the list and leaves the files. Forgetting a project Meridian created deletes that folder.

**Work here** binds the open chat to that project. The header shows the name. With no project bound, the workspace tools return an error and ask you to choose one.

| Tool | What it does |
| --- | --- |
| `workspace_list` | List files inside the project. Paths that leave the folder are refused. |
| `workspace_read` | Read a text file. Secret filenames and binary files are refused. |
| `workspace_write` | Create or replace a text file. Agent mode only. |
| `workspace_run` | Run a command in that folder. Agent mode only. It times out after 60 seconds. |

Ask and Plan can list and read. They cannot write files or run commands. A bracket mention such as `[Name/file]` is a file in a saved project. Its text is included with the message when it can be read.

A project can clone an `https` git URL into its folder (`git clone --depth 1`). The URL cannot contain a username or password. Git has to be installed on the machine. The clone times out after 3 minutes, and a failed clone is removed.

## Skills

Skills use the Agent Skills layout, the same folder shape most harnesses install. Each one is a directory with `SKILL.md`, and it may also have `references/`, `scripts/`, and `assets/`. Meridian reads three places. The same name in an earlier place wins.

| Place | Path |
| --- | --- |
| This install | `.agents/skills/` |
| An older checkout | `skills/` — still read. Saving that skill moves it into `.agents/skills/` |
| Your user, every install on this machine | `~/.agents/skills/` |

`npm run dev` sees the user folder. The Compose container does not, unless you mount it, for example `~/.agents/skills:/root/.agents/skills:ro`.

A skill file looks like this:

```markdown
---
name: my-skill
description: "What it does and when to load it. The description is the only part the model sees up front."
---

# The procedure

Steps the model should follow after skill_view, or after /my-skill.
```

Names are lowercase letters, numbers, and single hyphens. A missing description means the skill is skipped.

At session start Meridian injects only an index: name, description, and path. The model loads the body with the `skill_view` tool, and a reference file with `skill_view` plus `path` (for example `references/source-rubric.md`). `list_skills` reports the live directory. Set `disable-model-invocation: true` to hide a skill from the index while still allowing `/name`. Other harnesses ignore that field.

Copy a skill folder into `~/.agents/skills/<name>/` to install it for this machine. That is the same global folder other harnesses use, so one copy is available in Meridian and in those tools. The desk can open a global skill. Saving writes a copy under `.agents/skills/` that overrides the global one. The desk does not delete the global folder.

Shipped skills:

| Skill | Use it when |
| --- | --- |
| `image` | The user wants a picture generated from a description (`/image`) |
| `web-research` | The user wants a short research brief from real URLs |
| `code-explain` | They pasted code and want it explained, not replaced |
| `daily-planning` | They want a plan for the day or the next block of work |
| `prompt-refine` | They want a prompt rewritten for a local model |
| `cursor-phraser` | They want something added, fixed, or built, phrased as a brief for a Cursor cloud agent |
| `trip-planning` | They want an outline that uses geocoding, weather, the map, and fare tools |
| `packing-list` | They want a list shaped by destination and the forecast |
| `itinerary-day` | They want a day-by-day plan from the pinned map |
| `travel-research` | They want fares, weather, or entry notes looked up rather than invented |

`create-skill` is installed and left out of that index. It loads when the user asks to create or edit a skill, or types `/create-skill`. It saves with `skill_write`. It does not offer to make a skill on its own.

The desk can create, edit, and delete skills without a restart. Its Skills section searches this install, the older `skills/` folder, and `~/.agents/skills`. Create, pinned above that list, takes a spark, shapes it into a name, a description, and a procedure, and saves that brief as `SKILL.md` under `.agents/skills/`. The desk does not download skills. A new skill needs a name (`lowercase-words`), a description of 1024 characters or fewer, and a body of 20,000 characters or fewer. Optional references live in `references/` as `notes.md` or `notes.txt`. `disable-model-invocation` hides a skill from the index while `/name` can still load it. Saving or adding a skill file refreshes the index in existing chats on the next message. You can also add a skill by creating `.agents/skills/your-name/SKILL.md` on disk. The desk inserts `/your-name` into the composer. Names `ask`, `plan`, and `agent` are reserved for chat modes, so a skill should not use them.

## Memory

Two files, created on first write under `data/memory/`:

| File | Role | Limit |
| --- | --- | --- |
| `MEMORY.md` | The agent’s notes: environment, conventions, lessons | 2,200 characters |
| `USER.md` | Who you are: name, preferences, working style | 1,375 characters |

Character counts are the entry text, not the `§` separators. Entries are separated by a line that is only `§`, so a note can span lines.

A snapshot is frozen into the system prompt when the session is created. Writes during the chat hit disk immediately and come back in the tool result, but they do not change that prompt until the next session or a compaction rebuild. The desk shows the live files and the character meters. You can add or remove entries there; the same function the model calls enforces the limit.

The `memory` tool takes `target` (`memory` or `user`) and `operations`: `add`, `patch` (`old_text` plus `content`), or `remove` (`old_text`). A write that would overflow returns an error and changes nothing. The model is told to retry as one batch that frees space and adds the new fact. Exact duplicates are ignored. Entries that look like prompt injection are refused.

## Identity

The desk edits two more files. They are not injected mid-session until the prompt is rebuilt.

| File | Role | Limit |
| --- | --- | --- |
| `agent/SOUL.md` | Stable identity | 6,000 characters |
| `agent/AGENTS.md` | Context instructions for this app | 8,000 characters |

A save that would pass the limit returns an error and leaves the file unchanged.

## Tools

Skills and tools are different. A skill is a prompt playbook: the model sees a short index, then loads the procedure with `skill_view` or `/name`. A tool is a function the model can call. Built-in tools are `memory`, `skill_view`, `list_skills`, `skill_write`, `delegate`, `fetch_url`, `current_time`, `image_generate`, the `workspace_*` tools above, and the `travel_*` lookups below. MCP tools and custom HTTP tools join that same list. Their calls show up in the transcript, folded into one work log when a turn finishes several of them. The settings catalog lists every name the next turn can call.

The browser never talks to an MCP server or a webhook. Settings and the desk ask this Next.js server, and the server connects.

### Add an MCP server

Open **Settings** (or the desk’s Tools section, which links there). Add a server with a name, a transport, and either a command or a URL. Enable it. Meridian connects, lists tools, and prefixes each one so it cannot replace a built-in: `mcp_<server>_<tool>`, lowercased, with anything outside `[a-z0-9_-]` turned into `_`. A remote tool named `memory` on a server named Desk is exposed as `mcp_desk_memory`. If two exposed names would match, the later one gets a numeric suffix.

Transports in this version:

| Transport | What you fill in |
| --- | --- |
| stdio | Command and arguments. Meridian spawns the process with `node:child_process` and speaks MCP on stdin/stdout. The child gets a safe default environment (PATH and similar) plus only the variables you save. It does not inherit `LM_STUDIO_API_KEY`. |
| HTTP | Streamable HTTP URL. Optional headers, such as `Authorization`. |
| SSE | Older HTTP+SSE MCP URL, with the same header rules. |

`scripts/demo-mcp.mjs` is a tiny stdio server with one tool, `ping`. Command `node`, argument `scripts/demo-mcp.mjs`. It imports Zod 3 from the MCP SDK, because that package does not understand Zod 4 schemas. Refresh reconnects and reloads the tool list. Status is Connected, Error, Disabled, or Not connected. A server that fails to connect is skipped on the next chat turn until you Refresh or save it again. One dead server does not stop the chat.

Disable, edit, or remove servers from the same page. Environment values and header values are stored in `data/mcp-servers.json`. The API returns the key names only.

### Register a custom tool

On the same page, add a tool with a name, a description, a JSON Schema for its parameters (`type` must be `object` when set), an HTTP method, and a URL. Optional headers are stored the same way as MCP headers: saved on the server, not echoed back.

POST, PUT, and PATCH send the model’s arguments as a JSON body. GET and DELETE append them to the query string. The response text is what the model sees, capped, with `[truncated]` when it is long. Timeouts are 15 seconds.

If the name collides with a built-in or another tool already in the list, Meridian calls it `custom_<name>` instead of replacing the built-in. Two custom tools cannot share the same sanitized name.

### Security

Meridian assumes it is running on your machine, for you. `npm run dev` binds to `MERIDIAN_HOSTNAME`, which can be limited to a private interface in `.env.local`. Do not expose port 43123 to the internet, and do not forward it on your router. Tailscale ACLs are the boundary. The app does not add a login.

- stdio servers are arbitrary commands. Only add servers you trust. The process runs as the same user as the app.
- `workspace_run` is an arbitrary command in the bound project folder, and it runs as the same user as the app. Only bind folders you trust. Environment variables whose names look like keys, tokens, secrets, or passwords are removed before the command starts. `workspace_write` can create or replace files inside that folder. Paths that leave the project are refused, and secret filenames are refused.
- Custom tools may call localhost and private addresses. That is deliberate, so a webhook on your machine works. `fetch_url` still refuses those addresses. Webhook redirects are checked again, metadata addresses such as `169.254.169.254` are blocked, and headers are dropped if a redirect leaves the original host.
- Do not put secrets in a URL. Put them in environment variables or headers. Those values live under `data/`, which is gitignored, and are not included in API responses.
- Inside Docker, a stdio command has to exist in the image (or a mounted path). `node scripts/demo-mcp.mjs` works because the image includes Node and this repo. A server on the host is reachable at `http://host.docker.internal:<port>/…`.
- Compose publishes Meridian on `127.0.0.1:43123` only, and joins the tailnet through a Tailscale sidecar. Other devices on your tailnet open `http://meridian:43123` (the sidecar’s MagicDNS name), not the Docker host’s name. That does not add a login to the app. Anyone allowed to reach that tailnet address can use it. A checkout running `npm run dev` is reached at the host’s own Tailscale IP or MagicDNS name.

## Travel Planner

**Travel Planner** opens from the places rail and covers the chat. **New trip** starts another one. The trip conversation sits on the left and the map, itinerary, route distances, and fare checks sit on the right. **Export PDF** downloads that trip’s itinerary, route, and day notes. The conversation uses a saved endpoint. The header can switch that host and model. If the stored model is no longer offered by its endpoint, the conversation follows the active saved endpoint and that endpoint's model. You can leave stops unscheduled or assign any trip day from 1 to 365. Scroll over the map to zoom and drag to pan. The travel tools are also available to the model from an ordinary chat when useful. Meridian is told not to invent coordinates, weather, distances, or fares, and not to assume a home city.

The map is [Leaflet](https://leafletjs.com/) with [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles. No Google key. Pin a place by name and Meridian geocodes it, or let `travel_plan` do that from chat. Markers are colored by kind (destination, stay, place, transit). Places on the same day are joined by a straight line. Legs list straight-line kilometers and, when the public router answers, road distance and minutes.

| Tool | What it reads |
| --- | --- |
| `travel_geocode` | [Open-Meteo geocoding](https://open-meteo.com/en/docs/geocoding-api), then [Nominatim](https://nominatim.org/release-docs/latest/api/Search/) if that lookup fails or has no match |
| `travel_weather` | [Open-Meteo forecast](https://open-meteo.com/en/docs), about seven days. Dates outside that window are not invented. |
| `travel_places` | [Nominatim](https://nominatim.org/release-docs/latest/api/Search/) search near a point. Calls are spaced about one second apart and send an identifying user agent. |
| `travel_route` | Straight-line distance, plus [OSRM](https://project-osrm.org/) driving or walking time when the public router responds |
| `travel_prices` | Fare comparison. See below. Links open a search. Nothing is booked. |
| `travel_plan` | List, add, move, or remove places on the shared trip map |

Those lookups only talk to `geocoding-api.open-meteo.com`, `api.open-meteo.com`, `nominatim.openstreetmap.org`, and `router.project-osrm.org`. `fetch_url` is unchanged and can still read other public pages. A price URL you configure is checked with the same public-host rules as `fetch_url`: loopback, private, and link-local addresses are refused. A fare API on your own machine belongs in a custom tool, which may call localhost.

### Fares

There is no keyless live flight API in this setup. With no price URL, `travel_prices` geocodes both ends and returns an **illustrative** distance estimate (`live: false`). Flight quotes always appear. Train quotes appear under about 1,500 km, bus quotes under about 900 km. The note says it is not a live fare. The link is a Google Flights or Rome2Rio search, not a checkout.

To use another source, set a public HTTPS URL. Meridian POSTs `{ from, to, date, passengers }` and, if you saved a key, `Authorization: Bearer …`. It does not follow redirects. A non-2xx response is an error; Meridian does not silently fall back to the illustrative quote. `live` is true only when the JSON says `"live": true`. Expected JSON is `{ "quotes": [{ "mode": "flight"|"train"|"bus", "price": 120, "currency": "USD", "carrier": "…", "link": "https://…", "live": false }] }`.

| Variable | Purpose |
| --- | --- |
| `TRAVEL_PRICE_URL` | Optional search endpoint. Blank uses illustrative quotes. |
| `TRAVEL_PRICE_API_KEY` | Optional bearer token for that URL only. |

The Travel page can save the same two fields. They override the environment and live in `data/travel-settings.json`, which is gitignored. The browser receives a masked hint (`••••` plus the last four characters), never the key. Each trip is a file in `data/trips/<id>.json`, up to 40 places, with optional notes per day. `data/travel-plan.json` only seeds the original trip. Meridian does not complete a booking or take payment.

## Architecture

Hermes and Pi ideas, and where they live here:

| Idea | In Meridian |
| --- | --- |
| Prompt tiers: stable → context → volatile | `lib/prompt.ts`. Stable is `agent/SOUL.md` plus tool guidance. Context is `agent/AGENTS.md`. Volatile is the skills index, MEMORY and USER snapshots, and the timestamp. |
| Skills index, body on demand | `lib/skills.ts` and `lib/skill-store.ts`. `skill_view` / `list_skills` / `skill_write` in `lib/tools.ts`. `/name` in `lib/skill-command.ts` and `lib/agent.ts` |
| Frozen memory snapshot, char-limit errors | `lib/memory.ts`. Snapshot text is rendered in `renderMemorySnapshot` and stored on the session row. |
| Agent loop: stream, tools, append, repeat | `lib/agent.ts`. OpenAI-compatible streaming client in `lib/lmstudio.ts`, with short retries on 408/429/5xx and network blips (`lib/retry.ts`). |
| Subagent with a fresh context | `delegate` in `lib/subagent.ts`. `lib/context-summary.ts` builds the brief and compacts the child when its own tool output grows. |
| Compaction that keeps the original transcript | `lib/compact.ts`. Summary and boundary seq are columns on the session. Messages stay in SQLite. |
| Session tree / persistence | `lib/sessions.ts` and `lib/db.ts` (`node:sqlite`). This version stores a single active branch per chat, not Pi’s full message tree. Generated images get an `images` row plus a file in `data/images` (`lib/image-store.ts`, `lib/image-generator.ts`). |
| Server-side tools only | `app/api/chat/route.ts` runs the loop. `fetch_url` (`lib/fetch-url.ts`, `lib/net.ts`) refuses loopback, private, link-local, Tailscale CGNAT, and encoded or leading-zero numeric hosts. |
| MCP client and custom tools | `lib/mcp-runtime.ts` connects stdio, streamable HTTP, and SSE. `lib/custom-tools.ts` calls webhooks. `lib/tool-registry.ts` merges them with built-ins without letting either replace a built-in name, including `memory`, `skill_view`, `list_skills`, `skill_write`, `fetch_url`, `current_time`, `image_generate`, `workspace_*`, or `travel_*`. |
| Travel lookups and the trip map | `lib/travel.ts` calls Open-Meteo, Nominatim, and OSRM. `lib/travel-math.ts` is the haversine and illustrative fare math. `lib/travel-store.ts` stores each plan and the price URL. `lib/trip-pdf.ts` builds the export. `components/travel-screen.tsx` and `components/trip-map.tsx` are the page and Leaflet map. |
| Project folder bound to a chat | `lib/projects.ts` stores the list in `data/projects.json`. `lib/workspace.ts` lists, reads, writes, and runs inside that folder. |
| Desktop window | `desktop/main.mjs` binds Next.js to this machine’s Tailscale IPv4 and opens `http://<that-address>:43123`. `npm run dev` and `npm start` bind to `MERIDIAN_HOSTNAME`. |

`agent/AGENTS.md` is the model’s project context.

Built-in tools: `memory`, `skill_view`, `list_skills`, `skill_write`, `delegate`, `fetch_url`, `current_time`, `image_generate`, `workspace_list`, `workspace_read`, `workspace_write`, `workspace_run`, `travel_geocode`, `travel_weather`, `travel_places`, `travel_route`, `travel_prices`, and `travel_plan`. MCP and custom tools are added beside them at request time. `delegate` (`lib/subagent.ts`, `lib/context-summary.ts`) runs a child session whose prompt is the task plus a bounded summary. The parent tool result is that answer, not the child transcript. Child sessions use purpose `subagent` and stay out of the chat list. Deleting the parent chat deletes them.

## Docker

```bash
cp .env.example .env
docker compose up --build
```

Set `TS_AUTHKEY` in `.env` before that first start. [Install Tailscale](#install-tailscale) is the full procedure.

The app listens on port **43123**. SQLite, `data/endpoints.json`, and `data/secrets/endpoints.json` live in the `meridian-data` volume. `.agents/skills/` and `agent/` are mounted from this directory, so desk edits and files you add on the host are the same tree. Compose reads `.env` for the bootstrap variables and the auth key. Copy `.env.example` to `.env.local` for `npm run dev`. Saved profiles replace the LM Studio variables.

### Install Tailscale

Install Tailscale as the Compose sidecar. Do not add it to the Meridian `Dockerfile`, and do not install the client on the host just to run this stack. Compose pulls `tailscale/tailscale:stable` and Meridian shares that container's network.

1. Install Docker Engine and the Compose plugin. The host needs `/dev/net/tun`. If it is missing, `sudo modprobe tun`.
2. In the [tailnet policy](https://login.tailscale.com/admin/acls), allow a tag such as `tag:meridian`.
3. On the [Keys page](https://login.tailscale.com/admin/settings/keys), generate an auth key. Make it reusable, pre-approved, and non-ephemeral, and assign `tag:meridian` so the node is not owned by your user login. Copy the key when it is shown. It is not shown again.
4. `cp .env.example .env`, then set `TS_AUTHKEY` to that key. `.env` is gitignored. Leave the key out of the Dockerfile and `docker-compose.yml`.
5. `docker compose up --build`.
6. `docker compose exec tailscale tailscale status` should list this node with a `100.x` address. From another device on the tailnet, open `http://meridian:43123` or `http://<tailscale-ip>:43123`. For a machine that should stay signed in, open the Machines page and disable key expiry on `meridian`.

The sidecar logs in from `TS_AUTHKEY` on first start. `TS_STATE_DIR` points at the `tailscale-state` volume, and `TS_AUTH_ONCE=true` reuses that node on later starts instead of logging in again. `TS_USERSPACE=false` uses the tun device, with `net_admin` and `net_raw`. `TS_ACCEPT_DNS=true` installs MagicDNS in the shared network, so `LM_STUDIO_BASE_URL` can be `http://studio.tailnet-name.ts.net:1234/v1`. `TS_HOSTNAME=meridian` is the name other devices use.

Compose publishes **43123** on `127.0.0.1` on the Docker host for local access; tailnet devices connect directly to the sidecar's Tailscale IP or `meridian` MagicDNS name on port **43123**. A server on the Docker host is `http://host.docker.internal:1234/v1`. That name is on the sidecar's hosts file, which Meridian uses because it shares the sidecar network.

`npm run dev` listens on the address in `MERIDIAN_HOSTNAME`. For tailnet access, bind to the machine's Tailscale IPv4 or use `0.0.0.0`; then connect from another device at `http://<tailscale-ip>:43123` or the machine's MagicDNS name. The host running the app needs Tailscale connected and its firewall must allow port **43123** on the tailnet interface. The dev server allows Tailscale IP and `*.ts.net` origins for its development assets. `npm run dev` does not start the sidecar. When LM Studio is on another machine and you are not using Compose, install the client on each of those machines instead. On Linux:

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
```

That script is the one on the [download page](https://tailscale.com/download). Other systems use the package listed there. `tailscale status` should show a `100.x` address before you set the MagicDNS base URL.

## Scripts

```bash
npm run dev      # binds to MERIDIAN_HOSTNAME from .env.local
npm run desktop  # native window on this machine’s Tailscale IP, port 43123 (npm run electron is the same command)
npm test         # vitest, including prompt assembly, memory limits, the skill loader, and the desktop shell
npm run lint
npm run build
npm start        # production server on MERIDIAN_HOSTNAME after npm run build
```
