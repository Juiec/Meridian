# Graph Report - Meridian  (2026-12-01)

## Corpus Check
- 188 files · ~135,000 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 1360 nodes · 4147 edges · 74 communities (58 shown, 16 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 24 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `39fda00c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- sessions.ts
- travel-screen.tsx
- settings.ts
- caught
- subagent.ts
- lmstudio.ts
- transcript.tsx
- agent.ts
- Design System: Meridian
- custom-tools.ts
- TravelScreen
- image-studio.tsx
- composer.tsx
- mcp-config.ts
- mcp-runtime.ts
- chat-screen.tsx
- components.json
- trip-pdf.ts
- ask-user.ts
- compilerOptions
- clean-context.ts
- Meridian
- image-settings.ts
- text-tool-calls.ts
- tools-panel.tsx
- package.json
- types.ts
- dependencies
- DatabaseSync
- ref_node_fs
- devDependencies
- tools.ts
- image-store.ts
- demo-mcp.mjs
- scripts
- app-state.tsx
- places/route.ts
- AGENTS.md
- SOUL.md
- markdown-text.tsx
- projects.ts
- paths.ts
- tool-types.ts
- Product
- workspace.ts
- eslint.config.mjs
- tool-registry.ts
- Brief examples
- code-explain/SKILL.md
- cursor-phraser/SKILL.md
- allowScripts
- agent-tools.ts
- vitest
- project-files.tsx
- travel-store.ts
- daily-planning/SKILL.md
- image/SKILL.md
- create-skill/SKILL.md
- travel.ts
- itinerary-day/SKILL.md
- net.ts
- packing-list/SKILL.md
- local-model-notes.md
- prompt-refine/SKILL.md
- travel-research/SKILL.md
- trip-planning/SKILL.md
- source-rubric.md
- web-research/SKILL.md
- prompt.ts
- chat/route.ts
- trip-pdf.test.ts
- sidebar.tsx
- Button

## God Nodes (most connected - your core abstractions)
1. `caught()` - 72 edges
2. `jsonError()` - 57 edges
3. `readBody()` - 55 edges
4. `getSession()` - 53 edges
5. `next` - 46 edges
6. `ChatScreen()` - 44 edges
7. `runTurn()` - 41 edges
8. `Button()` - 38 edges
9. `vitest` - 37 edges
10. `Sidebar()` - 35 edges

## Surprising Connections (you probably didn't know these)
- `Architecture` --references--> `renderMemorySnapshot()`  [INFERRED]
  README.md → lib/memory.ts
- `Memory` --references--> `remove()`  [INFERRED]
  README.md → components/skill-editor.tsx
- `GET()` --calls--> `listSessions()`  [EXTRACTED]
  app/api/sessions/route.ts → lib/sessions.ts
- `generate()` --calls--> `batchFileStamp()`  [EXTRACTED]
  components/image-studio.tsx → lib/image-names.ts
- `render()` --indirect_call--> `MarkdownText()`  [INFERRED]
  lib/markdown-text.test.ts → components/markdown-text.tsx

## Import Cycles
- None detected.

## Communities (74 total, 16 thin omitted)

### Community 0 - "sessions.ts"
Cohesion: 0.12
Nodes (28): Context, GET(), attachmentNote(), parseStoredAttachments(), isChatMode(), db(), confirmImageGeneration(), PendingImage (+20 more)

### Community 1 - "travel-screen.tsx"
Cohesion: 0.14
Nodes (26): KIND_OPTIONS, TravelPayload, TripMap, escapeHtml(), TripMap(), dayLinks(), gapLabel(), groupPlaces() (+18 more)

### Community 2 - "settings.ts"
Cohesion: 0.17
Nodes (27): writeAtomic(), endpointSecretsPath(), endpointsPath(), EndpointInput, EndpointsFile, envBootstrap(), keyHint(), LegacyEndpoint (+19 more)

### Community 3 - "caught"
Cohesion: 0.06
Nodes (81): Context, DELETE(), PUT(), POST(), isTarget(), PUT(), Context, DELETE() (+73 more)

### Community 4 - "subagent.ts"
Cohesion: 0.12
Nodes (33): prepareAgentTools(), buildContextSummary(), clip(), CONTEXT_SUMMARY_MAX, planSubagentFit(), SUBAGENT_CHAR_LIMIT, SUBAGENT_KEEP_TAIL, SUBAGENT_WORK_MAX (+25 more)

### Community 5 - "lmstudio.ts"
Cohesion: 0.12
Nodes (24): GET(), defaultComplete(), ChoiceChunk, consumeSseBuffer(), contextLimitFromModel(), deltasFromChoice(), endpoint(), errorFromResponse() (+16 more)

### Community 6 - "transcript.tsx"
Cohesion: 0.20
Nodes (21): isQuestionPart(), argumentHint(), CompactionNote(), DelegateResult(), delegateView(), DisclosureChevron(), GeneratedImages(), imagePending() (+13 more)

### Community 7 - "agent.ts"
Cohesion: 0.17
Nodes (23): Acc, accumulate(), cleanGeneratedTitle(), CompleteFn, deliverSteers(), deliverSteerTexts(), expandUserContent(), finishedCalls() (+15 more)

### Community 8 - "Design System: Meridian"
Cohesion: 0.07
Nodes (28): Buttons, Cards / Containers, Chips, Colors, Components, Composer, Design System: Meridian, Do: (+20 more)

### Community 9 - "custom-tools.ts"
Cohesion: 0.17
Nodes (23): apply(), assertParameterSchema(), assertResolved(), cleanDescription(), cleanMethod(), cleanName(), createCustomTool(), CustomToolRecord (+15 more)

### Community 10 - "TravelScreen"
Cohesion: 0.11
Nodes (20): TravelPage(), SkillEditor(), remove(), save(), TravelScreen(), addPlace(), movePlace(), reload() (+12 more)

### Community 11 - "image-studio.tsx"
Cohesion: 0.15
Nodes (12): ImagesPage(), ACCEPTED_IMAGE_TYPES, fetchSavedImages(), GeneratedImage, IMAGE_SIZES, ImageStudio(), addReferences(), generate() (+4 more)

### Community 12 - "composer.tsx"
Cohesion: 0.09
Nodes (34): Composer(), addFiles(), choose(), chooseMode(), writeDraft(), ComposerAttachment, ComposerSkill, ComposerTool (+26 more)

### Community 13 - "mcp-config.ts"
Cohesion: 0.22
Nodes (18): apply(), assertRunnable(), BLOCKED_HEADERS, cleanArgs(), cleanCommand(), cleanName(), cleanStringMap(), cleanTransport() (+10 more)

### Community 14 - "mcp-runtime.ts"
Cohesion: 0.22
Nodes (22): messageOf(), scrubSecrets(), getMcpServer(), build(), callMcpTool(), clip(), closeClient(), connectServer() (+14 more)

### Community 15 - "chat-screen.tsx"
Cohesion: 0.08
Nodes (45): appendReasoning(), appendText(), ChatScreen(), applyEvent(), begin(), chooseDirection(), retryLast(), runChat() (+37 more)

### Community 16 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 18 - "trip-pdf.ts"
Cohesion: 0.10
Nodes (30): buildFile(), buildTripPdf(), clean(), COPPER, directByte(), exportedLabel(), FOLD, foldChar() (+22 more)

### Community 19 - "ask-user.ts"
Cohesion: 0.23
Nodes (13): QuestionCard(), askAnswerPayload(), AskOption, clipLabel(), findPendingQuestion(), matchAskOption(), parseAskUser(), PendingQuestion (+5 more)

### Community 20 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 21 - "clean-context.ts"
Cohesion: 0.22
Nodes (17): buildApiMessages(), filterToolsForMode(), cachedContextLimit(), cleanSessionContext(), limitCache, measureSessionContext(), sessionContextUsage(), apiMessageChars() (+9 more)

### Community 22 - "Meridian"
Cohesion: 0.12
Nodes (16): Add an MCP server, Architecture, Chat, Docker, Fares, Identity, Install Tailscale, Meridian (+8 more)

### Community 23 - "image-settings.ts"
Cohesion: 0.26
Nodes (13): catalog(), chooseModel(), DEFAULT_IMAGE_MODEL, ImageTarget, isImageEndpoint(), pickImageEndpoint(), readStored(), resolveImageTarget() (+5 more)

### Community 24 - "text-tool-calls.ts"
Cohesion: 0.26
Nodes (11): extractTextToolCalls(), parametersFromArguments(), parseJsonCall(), readParameters(), splitToolCallText(), stripEdge(), file, TextToolParameter (+3 more)

### Community 25 - "tools-panel.tsx"
Cohesion: 0.16
Nodes (20): Doc, DocEditor(), Field(), Inspector(), MemoryEditor(), Reference, Source, CustomForm() (+12 more)

### Community 26 - "package.json"
Cohesion: 0.14
Nodes (13): name, private, version, class-variance-authority, shadcn, tailwindcss, @tailwindcss/turbopack, tw-animate-css (+5 more)

### Community 27 - "types.ts"
Cohesion: 0.13
Nodes (17): ASK_USER_NAME, clip(), COMPACT_CHAR_LIMIT, COMPACT_KEEP_TURNS, COMPACT_SYSTEM, CompactionPlan, extractiveSummary(), groupTurns() (+9 more)

### Community 28 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, @base-ui/react, class-variance-authority, cn, leaflet, lucide-react, @modelcontextprotocol/sdk, next (+5 more)

### Community 29 - "DatabaseSync"
Cohesion: 0.17
Nodes (4): DatabaseSync, node:sqlite, SqlValue, StatementSync

### Community 30 - "ref_node_fs"
Cohesion: 0.26
Nodes (7): GET(), DOC_LIMITS, docPath(), DocTarget, FILES, readDoc(), writeDoc()

### Community 31 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/turbopack, @types/leaflet, @types/node, @types/react (+3 more)

### Community 32 - "tools.ts"
Cohesion: 0.06
Nodes (69): GET(), fetchPublicUrl(), FetchUrlResult, readLimited(), htmlToText(), validSize(), applyMemory(), applyOps() (+61 more)

### Community 33 - "image-store.ts"
Cohesion: 0.09
Nodes (39): GET(), GET(), ImageRequest, parseRequest(), POST(), ACCEPTED_IMAGE_TYPES, assertImageFile(), collectInputImages() (+31 more)

### Community 34 - "demo-mcp.mjs"
Cohesion: 0.29
Nodes (4): @modelcontextprotocol/sdk, require, server, { z }

### Community 35 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, test

### Community 36 - "app-state.tsx"
Cohesion: 0.12
Nodes (17): display, geistMono, geistSans, metadata, RootLayout(), AppState, AppStateContext, AppStateProvider() (+9 more)

### Community 37 - "places/route.ts"
Cohesion: 0.40
Nodes (12): DELETE(), num(), PATCH(), POST(), openTrip(), planAction(), addTripPlace(), listTripPlaces() (+4 more)

### Community 41 - "markdown-text.tsx"
Cohesion: 0.29
Nodes (11): AssistantText(), CodeBlock(), codeLanguage(), copyText(), MarkdownText(), nodeText(), safeImageSrc(), TextToolCallBlock() (+3 more)

### Community 42 - "projects.ts"
Cohesion: 0.17
Nodes (25): Context, GET(), isSecretFilename(), addProject(), cleanName(), cleanRelative(), createProject(), entryName() (+17 more)

### Community 44 - "paths.ts"
Cohesion: 0.27
Nodes (7): columnNames(), migrate(), pools, dataDir(), dbPath(), memoryDir(), settingsPath()

### Community 45 - "tool-types.ts"
Cohesion: 0.22
Nodes (8): CatalogEntry, HttpMethod, McpConnectionStatus, McpTransport, PublicCustomTool, PublicMcpServer, PublicMcpTool, ToolsOverview

### Community 46 - "Product"
Cohesion: 0.18
Nodes (10): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product, Product Principles (+2 more)

### Community 47 - "workspace.ts"
Cohesion: 0.26
Nodes (15): getProject(), assertHttpsRepo(), assertInside(), clip(), cloneGit(), cloneIntoProject(), executeWorkspaceTool(), expandProjectMentions() (+7 more)

### Community 48 - "eslint.config.mjs"
Cohesion: 0.50
Nodes (3): eslintConfig, eslint, eslint-config-next

### Community 49 - "tool-registry.ts"
Cohesion: 0.20
Nodes (12): BUILTIN_TOOL_NAMES, clip(), CustomRegistryInput, McpRegistryInput, mergeToolRegistry(), RegistryTool, schemaOrEmpty(), builtins (+4 more)

### Community 50 - "Brief examples"
Cohesion: 0.50
Nodes (3): Brief examples, Strong, Weak

### Community 53 - "allowScripts"
Cohesion: 0.67
Nodes (3): allowScripts, esbuild@0.28.2, unrs-resolver@1.12.2

### Community 54 - "agent-tools.ts"
Cohesion: 0.39
Nodes (7): buildToolBundle(), executeAgentTool(), safeList(), modeAllowsTool(), modeRefusal(), listMcpServers(), ToolContext

### Community 55 - "vitest"
Cohesion: 0.14
Nodes (22): rebuildPrompt(), skipSteeredTools(), listen(), catalogEndpoint, chatEndpoint, imageEndpoint, PNG, prepare() (+14 more)

### Community 56 - "project-files.tsx"
Cohesion: 0.33
Nodes (9): DirRow(), FileRow(), NameTag(), ProjectDir(), ProjectHeader(), useNametagRename(), handlers(), ProjectEntry (+1 more)

### Community 58 - "travel-store.ts"
Cohesion: 0.19
Nodes (22): travelPlanPath(), travelSettingsPath(), tripPlanPath(), blankPlan(), cleanTripArea(), getTravelSettings(), KINDS, persistPlan() (+14 more)

### Community 62 - "travel.ts"
Cohesion: 0.21
Nodes (22): checkFares(), enrichLegs(), executeTravelTool(), fetchTravelJson(), geocodeNominatim(), geocodeOpenMeteo(), geocodePlace(), HOSTS (+14 more)

### Community 64 - "net.ts"
Cohesion: 0.52
Nodes (4): BLOCKED_HOSTS, classifyUrl(), explainUrlBlock(), isBlockedIp()

### Community 72 - "prompt.ts"
Cohesion: 0.44
Nodes (10): renderMemorySnapshot(), agentDir(), assembleSystemPrompt(), loadIdentity(), loadProjectContext(), readCapped(), skillsChangedNote(), indexSkills() (+2 more)

### Community 73 - "chat/route.ts"
Cohesion: 0.16
Nodes (18): POST(), Context, POST(), IMAGE_TYPES, IncomingAttachment, looksLikeEnvFile(), mediaTypeFor(), parseImage() (+10 more)

### Community 74 - "trip-pdf.test.ts"
Cohesion: 0.29
Nodes (4): decodeLiteral(), exportedAt, FROM_WIN, pdfText()

### Community 75 - "sidebar.tsx"
Cohesion: 0.10
Nodes (23): readJson(), save(), runningSessionKey(), subscribeRunning(), ProjectFiles(), clone(), forget(), Sidebar() (+15 more)

### Community 76 - "Button"
Cohesion: 0.22
Nodes (11): SettingsPage(), useAppState(), draftFromEndpoint(), EndpointDraft, SettingsForm(), check(), save(), SidebarToggle() (+3 more)

## Knowledge Gaps
- **9 isolated node(s):** `shadcn`, `tw-animate-css`, `@tailwindcss/turbopack`, `@types/leaflet`, `@types/node` (+4 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 381 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `caught` to `sessions.ts`, `image-store.ts`, `travel-screen.tsx`, `app-state.tsx`, `lmstudio.ts`, `places/route.ts`, `chat/route.ts`, `projects.ts`, `image-studio.tsx`, `Button`, `sidebar.tsx`, `tools-panel.tsx`, `package.json`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **What connects `shadcn`, `tw-animate-css`, `@tailwindcss/turbopack` to the rest of the system?**
  _9 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `sessions.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12096774193548387 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `settings.ts`, `caught`, `subagent.ts`, `lmstudio.ts`, `agent.ts`, `composer.tsx`, `ask-user.ts`, `clean-context.ts`, `text-tool-calls.ts`, `package.json`, `types.ts`, `ref_node_fs`, `tools.ts`, `image-store.ts`, `markdown-text.tsx`, `projects.ts`, `workspace.ts`, `tool-registry.ts`, `travel-store.ts`, `net.ts`, `chat/route.ts`, `trip-pdf.test.ts`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Should `travel-screen.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.13548387096774195 - nodes in this community are weakly interconnected._
- **Why does `Meridian` connect `Meridian` to `TravelScreen`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Should `caught` be split into smaller, more focused modules?**
  _Cohesion score 0.05568268497330282 - nodes in this community are weakly interconnected._