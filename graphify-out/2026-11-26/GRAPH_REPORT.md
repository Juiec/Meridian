# Graph Report - Meridian  (2026-11-26)

## Corpus Check
- 181 files · ~128,331 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 1276 nodes · 3858 edges · 63 communities (47 shown, 16 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 23 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1c53ff3e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- sessions.ts
- travel.ts
- settings.ts
- caught
- agent.ts
- projects.ts
- transcript.tsx
- chat/route.ts
- Design System: Meridian
- custom-tools.ts
- sidebar.tsx
- image-studio.tsx
- composer.tsx
- workspace.ts
- mcp-runtime.ts
- chat-screen.tsx
- components.json
- paths.ts
- ask-user.ts
- compilerOptions
- clean-context.ts
- Meridian
- memory.ts
- text-tool-calls.ts
- live-flight.ts
- package.json
- compact.ts
- dependencies
- DatabaseSync
- inspector.tsx
- devDependencies
- skill-store.ts
- image-generator.ts
- demo-mcp.mjs
- scripts
- travel-screen.tsx
- AGENTS.md
- SOUL.md
- markdown-text.tsx
- Button
- group-messages.ts
- Product
- tools.ts
- Brief examples
- code-explain/SKILL.md
- cursor-phraser/SKILL.md
- tools-panel.tsx
- lmstudio.ts
- vitest
- readJson
- types.ts
- daily-planning/SKILL.md
- image/SKILL.md
- create-skill/SKILL.md
- itinerary-day/SKILL.md
- packing-list/SKILL.md
- local-model-notes.md
- prompt-refine/SKILL.md
- travel-research/SKILL.md
- trip-planning/SKILL.md
- source-rubric.md
- web-research/SKILL.md

## God Nodes (most connected - your core abstractions)
1. `caught()` - 66 edges
2. `jsonError()` - 52 edges
3. `readBody()` - 51 edges
4. `getSession()` - 49 edges
5. `ChatScreen()` - 44 edges
6. `next` - 43 edges
7. `runTurn()` - 39 edges
8. `Button()` - 36 edges
9. `vitest` - 35 edges
10. `Sidebar()` - 30 edges

## Surprising Connections (you probably didn't know these)
- `Architecture` --references--> `renderMemorySnapshot()`  [INFERRED]
  README.md → lib/memory.ts
- `Memory` --references--> `remove()`  [INFERRED]
  README.md → components/skill-editor.tsx
- `GET()` --calls--> `listGeneratedImages()`  [EXTRACTED]
  app/api/images/route.ts → lib/image-store.ts
- `GET()` --calls--> `listSessions()`  [EXTRACTED]
  app/api/sessions/route.ts → lib/sessions.ts
- `GET()` --calls--> `discoverSkills()`  [EXTRACTED]
  app/api/skills/route.ts → lib/skills.ts

## Import Cycles
- None detected.

## Communities (63 total, 16 thin omitted)

### Community 0 - "sessions.ts"
Cohesion: 0.12
Nodes (37): Context, GET(), attachmentNote(), parseStoredAttachments(), isChatMode(), db(), confirmImageGeneration(), PendingImage (+29 more)

### Community 1 - "travel.ts"
Cohesion: 0.07
Nodes (71): DELETE(), num(), PATCH(), POST(), escapeHtml(), TripMap(), fetchPublicUrl(), FetchUrlResult (+63 more)

### Community 2 - "settings.ts"
Cohesion: 0.14
Nodes (34): GET(), GET(), PUT(), writeAtomic(), listModels(), endpointSecretsPath(), endpointsPath(), EndpointInput (+26 more)

### Community 3 - "caught"
Cohesion: 0.08
Nodes (53): GET(), isTarget(), PUT(), GET(), PATCH(), POST(), GET(), POST() (+45 more)

### Community 4 - "agent.ts"
Cohesion: 0.10
Nodes (49): Acc, accumulate(), cleanGeneratedTitle(), CompleteFn, defaultComplete(), deliverSteers(), deliverSteerTexts(), finishedCalls() (+41 more)

### Community 5 - "projects.ts"
Cohesion: 0.16
Nodes (24): Context, GET(), addProject(), cleanName(), cleanRelative(), createProject(), entryName(), hiddenEntry() (+16 more)

### Community 6 - "transcript.tsx"
Cohesion: 0.20
Nodes (21): isQuestionPart(), argumentHint(), CompactionNote(), DelegateResult(), delegateView(), DisclosureChevron(), GeneratedImages(), imagePending() (+13 more)

### Community 7 - "chat/route.ts"
Cohesion: 0.17
Nodes (18): POST(), IMAGE_TYPES, IncomingAttachment, isSecretFilename(), looksLikeEnvFile(), mediaTypeFor(), parseImage(), prepareAttachments() (+10 more)

### Community 8 - "Design System: Meridian"
Cohesion: 0.07
Nodes (28): Buttons, Cards / Containers, Chips, Colors, Components, Composer, Design System: Meridian, Do: (+20 more)

### Community 9 - "custom-tools.ts"
Cohesion: 0.06
Nodes (71): Context, DELETE(), PUT(), POST(), Context, POST(), Context, DELETE() (+63 more)

### Community 10 - "sidebar.tsx"
Cohesion: 0.16
Nodes (11): runningSessionKey(), subscribeRunning(), Sidebar(), importFile(), moveToTravel(), patchSession(), selectSession(), TravelSessionList() (+3 more)

### Community 11 - "image-studio.tsx"
Cohesion: 0.13
Nodes (17): ImagesPage(), ACCEPTED_IMAGE_TYPES, fetchSavedImages(), GeneratedImage, IMAGE_SIZES, ImageStudio(), addReferences(), generate() (+9 more)

### Community 12 - "composer.tsx"
Cohesion: 0.10
Nodes (34): Composer(), addFiles(), choose(), chooseMode(), writeDraft(), ComposerAttachment, ComposerSkill, ComposerTool (+26 more)

### Community 13 - "workspace.ts"
Cohesion: 0.22
Nodes (19): modeInstructions(), getProject(), resolveProjectPath(), assertHttpsRepo(), assertInside(), clip(), cloneGit(), cloneIntoProject() (+11 more)

### Community 14 - "mcp-runtime.ts"
Cohesion: 0.16
Nodes (23): executeAgentTool(), modeAllowsTool(), modeRefusal(), messageOf(), listen(), build(), callMcpTool(), clip() (+15 more)

### Community 15 - "chat-screen.tsx"
Cohesion: 0.12
Nodes (30): appendReasoning(), appendText(), ChatScreen(), applyEvent(), begin(), chooseDirection(), retryLast(), runChat() (+22 more)

### Community 16 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 18 - "paths.ts"
Cohesion: 0.15
Nodes (24): columnNames(), migrate(), pools, batchFileStamp(), batchImageBaseName(), batchSlotTaken(), deleteImagesForSession(), getGeneratedImage() (+16 more)

### Community 19 - "ask-user.ts"
Cohesion: 0.23
Nodes (13): QuestionCard(), ASK_USER_TOOL, askAnswerPayload(), AskOption, clipLabel(), findPendingQuestion(), matchAskOption(), parseAskUser() (+5 more)

### Community 20 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 21 - "clean-context.ts"
Cohesion: 0.23
Nodes (16): buildApiMessages(), filterToolsForMode(), cachedContextLimit(), cleanSessionContext(), limitCache, measureSessionContext(), sessionContextUsage(), apiMessageChars() (+8 more)

### Community 22 - "Meridian"
Cohesion: 0.12
Nodes (16): Add an MCP server, Architecture, Chat, Docker, Fares, Identity, Install Tailscale, Meridian (+8 more)

### Community 23 - "memory.ts"
Cohesion: 0.20
Nodes (17): GET(), view(), applyMemory(), applyOps(), closest(), findMatch(), MEMORY_LIMITS, memoryFile() (+9 more)

### Community 24 - "text-tool-calls.ts"
Cohesion: 0.26
Nodes (11): extractTextToolCalls(), parametersFromArguments(), parseJsonCall(), readParameters(), splitToolCallText(), stripEdge(), file, TextToolParameter (+3 more)

### Community 25 - "live-flight.ts"
Cohesion: 0.17
Nodes (14): bumpEpoch(), clearFlight(), emit(), epochs, FlightLive, flights, listeners, pending (+6 more)

### Community 26 - "package.json"
Cohesion: 0.10
Nodes (19): eslintConfig, allowScripts, esbuild@0.28.2, unrs-resolver@1.12.2, name, private, version, class-variance-authority (+11 more)

### Community 27 - "compact.ts"
Cohesion: 0.12
Nodes (19): clip(), COMPACT_CHAR_LIMIT, COMPACT_KEEP_TURNS, COMPACT_SYSTEM, CompactionPlan, extractiveSummary(), groupTurns(), messageWeight() (+11 more)

### Community 28 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, @base-ui/react, class-variance-authority, cn, leaflet, lucide-react, @modelcontextprotocol/sdk, next (+5 more)

### Community 29 - "DatabaseSync"
Cohesion: 0.17
Nodes (4): DatabaseSync, node:sqlite, SqlValue, StatementSync

### Community 30 - "inspector.tsx"
Cohesion: 0.26
Nodes (8): useAppState(), Doc, DocEditor(), Field(), Inspector(), MemoryEditor(), Textarea(), cn

### Community 31 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/turbopack, @types/leaflet, @types/node, @types/react (+3 more)

### Community 32 - "skill-store.ts"
Cohesion: 0.10
Nodes (41): agentDir(), globalSkillDirs(), legacySkillsDir(), meridianHome(), skillsDir(), loadIdentity(), loadProjectContext(), readCapped() (+33 more)

### Community 33 - "image-generator.ts"
Cohesion: 0.10
Nodes (35): GET(), ImageRequest, parseRequest(), POST(), ACCEPTED_IMAGE_TYPES, assertImageFile(), collectInputImages(), downloadImage() (+27 more)

### Community 34 - "demo-mcp.mjs"
Cohesion: 0.29
Nodes (4): @modelcontextprotocol/sdk, require, server, { z }

### Community 35 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, test

### Community 37 - "travel-screen.tsx"
Cohesion: 0.12
Nodes (25): TravelPage(), Reference, SkillEditor(), Source, gapLabel(), ItineraryRow, itineraryRows(), KIND_OPTIONS (+17 more)

### Community 41 - "markdown-text.tsx"
Cohesion: 0.26
Nodes (12): AssistantText(), CodeBlock(), codeLanguage(), copyText(), MarkdownText(), nodeText(), safeImageSrc(), TextToolCallBlock() (+4 more)

### Community 42 - "Button"
Cohesion: 0.17
Nodes (14): SettingsPage(), draftFromEndpoint(), EndpointDraft, SettingsForm(), check(), save(), SidebarToggle(), ThemeToggle() (+6 more)

### Community 44 - "group-messages.ts"
Cohesion: 0.31
Nodes (6): ASK_USER_NAME, groupMessages(), toolOk(), ToolPart, TranscriptItem, StoredMessage

### Community 46 - "Product"
Cohesion: 0.18
Nodes (10): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product, Product Principles (+2 more)

### Community 49 - "tools.ts"
Cohesion: 0.09
Nodes (27): expandUserContent(), validSize(), catalogEndpoint, chatEndpoint, imageEndpoint, PNG, prepare(), readSkillFile() (+19 more)

### Community 50 - "Brief examples"
Cohesion: 0.50
Nodes (3): Brief examples, Strong, Weak

### Community 53 - "tools-panel.tsx"
Cohesion: 0.35
Nodes (9): CustomForm(), McpForm(), parseEnv(), parseHeaders(), statusClass(), statusLabel(), ToolsDeskSummary(), ToolsPanel() (+1 more)

### Community 54 - "lmstudio.ts"
Cohesion: 0.14
Nodes (22): summarize(), isAbortError(), scrubSecrets(), ChoiceChunk, consumeSseBuffer(), contextLimitFromModel(), deltasFromChoice(), endpoint() (+14 more)

### Community 55 - "vitest"
Cohesion: 0.25
Nodes (4): DOC_LIMITS, FILES, makeHome(), vitest

### Community 56 - "readJson"
Cohesion: 0.17
Nodes (16): readJson(), save(), DirRow(), FileRow(), NameTag(), ProjectDir(), ProjectFiles(), clone() (+8 more)

### Community 57 - "types.ts"
Cohesion: 0.14
Nodes (16): display, geistMono, geistSans, metadata, RootLayout(), AppState, AppStateContext, AppStateProvider() (+8 more)

## Knowledge Gaps
- **9 isolated node(s):** `shadcn`, `tw-animate-css`, `@tailwindcss/turbopack`, `@types/leaflet`, `@types/node` (+4 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 358 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `caught` to `sessions.ts`, `image-generator.ts`, `settings.ts`, `travel.ts`, `projects.ts`, `travel-screen.tsx`, `chat/route.ts`, `custom-tools.ts`, `Button`, `image-studio.tsx`, `sidebar.tsx`, `tools-panel.tsx`, `memory.ts`, `types.ts`, `package.json`, `inspector.tsx`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `ChatScreen()` (e.g. with `getDeskCollapsed()` and `subscribeDesk()`) actually correct?**
  _`ChatScreen()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `shadcn`, `tw-animate-css`, `@tailwindcss/turbopack` to the rest of the system?**
  _9 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `sessions.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1202020202020202 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `sessions.ts`, `travel.ts`, `skill-store.ts`, `agent.ts`, `chat/route.ts`, `markdown-text.tsx`, `group-messages.ts`, `composer.tsx`, `mcp-runtime.ts`, `workspace.ts`, `tools.ts`, `paths.ts`, `ask-user.ts`, `clean-context.ts`, `lmstudio.ts`, `text-tool-calls.ts`, `package.json`, `compact.ts`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Should `travel.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06566347469220246 - nodes in this community are weakly interconnected._
- **Why does `readJson()` connect `readJson` to `travel-screen.tsx`, `Button`, `image-studio.tsx`, `sidebar.tsx`, `chat-screen.tsx`, `tools-panel.tsx`, `types.ts`, `inspector.tsx`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._