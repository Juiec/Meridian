# Graph Report - Meridian  (2026-11-26)

## Corpus Check
- 181 files · ~128,775 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 3, .example 1, .ico 1)

## Summary
- 1282 nodes · 3879 edges · 69 communities (53 shown, 16 thin omitted)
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
- subagent.ts
- projects.ts
- transcript.tsx
- agent.ts
- Design System: Meridian
- custom-tools.ts
- Sidebar
- image-studio.tsx
- composer.tsx
- mcp-config.ts
- mcp-runtime.ts
- chat-screen.tsx
- components.json
- image-store.ts
- ask-user.ts
- compilerOptions
- clean-context.ts
- Meridian
- memory.ts
- text-tool-calls.ts
- agent-tools.ts
- package.json
- compact.ts
- dependencies
- DatabaseSync
- tools-panel.tsx
- devDependencies
- tools.ts
- image-generator.ts
- demo-mcp.mjs
- scripts
- shell.tsx
- travel-screen.tsx
- context-summary.ts
- AGENTS.md
- SOUL.md
- markdown-text.tsx
- Button
- paths.ts
- image-tool.test.ts
- tool-types.ts
- Product
- assertToolUrl
- eslint.config.mjs
- tool-registry.ts
- Brief examples
- code-explain/SKILL.md
- cursor-phraser/SKILL.md
- allowScripts
- lmstudio.ts
- vitest
- project-files.tsx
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
4. `getSession()` - 50 edges
5. `ChatScreen()` - 44 edges
6. `next` - 43 edges
7. `runTurn()` - 40 edges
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
- `generate()` --calls--> `batchFileStamp()`  [EXTRACTED]
  components/image-studio.tsx → lib/image-names.ts
- `render()` --indirect_call--> `MarkdownText()`  [INFERRED]
  lib/markdown-text.test.ts → components/markdown-text.tsx

## Import Cycles
- None detected.

## Communities (69 total, 16 thin omitted)

### Community 0 - "sessions.ts"
Cohesion: 0.19
Nodes (19): GET(), parseStoredAttachments(), isChatMode(), alignTravelSession(), createSession(), createTripPlan(), getOrCreateTravelSession(), importSession() (+11 more)

### Community 1 - "travel.ts"
Cohesion: 0.07
Nodes (68): DELETE(), num(), PATCH(), POST(), escapeHtml(), TripMap(), messageOf(), BLOCKED_HOSTS (+60 more)

### Community 2 - "settings.ts"
Cohesion: 0.10
Nodes (47): GET(), GET(), PUT(), catalog(), chooseModel(), DEFAULT_IMAGE_MODEL, ImageTarget, isImageEndpoint() (+39 more)

### Community 3 - "caught"
Cohesion: 0.06
Nodes (74): POST(), GET(), isTarget(), PUT(), GET(), PATCH(), POST(), Context (+66 more)

### Community 4 - "subagent.ts"
Cohesion: 0.14
Nodes (30): CompletionDelta, CompletionRequest, renderMemorySnapshot(), agentDir(), assembleSystemPrompt(), loadIdentity(), loadProjectContext(), readCapped() (+22 more)

### Community 5 - "projects.ts"
Cohesion: 0.08
Nodes (52): attachmentNote(), IMAGE_TYPES, IncomingAttachment, isSecretFilename(), looksLikeEnvFile(), mediaTypeFor(), parseImage(), prepareAttachments() (+44 more)

### Community 6 - "transcript.tsx"
Cohesion: 0.20
Nodes (21): isQuestionPart(), argumentHint(), CompactionNote(), DelegateResult(), delegateView(), DisclosureChevron(), GeneratedImages(), imagePending() (+13 more)

### Community 7 - "agent.ts"
Cohesion: 0.17
Nodes (25): Acc, accumulate(), buildApiMessages(), cleanGeneratedTitle(), CompleteFn, deliverSteers(), deliverSteerTexts(), expandUserContent() (+17 more)

### Community 8 - "Design System: Meridian"
Cohesion: 0.07
Nodes (28): Buttons, Cards / Containers, Chips, Colors, Components, Composer, Design System: Meridian, Do: (+20 more)

### Community 9 - "custom-tools.ts"
Cohesion: 0.19
Nodes (20): Context, DELETE(), PUT(), POST(), apply(), assertParameterSchema(), cleanDescription(), cleanMethod() (+12 more)

### Community 10 - "Sidebar"
Cohesion: 0.13
Nodes (12): readJson(), save(), runningSessionKey(), subscribeRunning(), ProjectFiles(), clone(), forget(), Sidebar() (+4 more)

### Community 11 - "image-studio.tsx"
Cohesion: 0.15
Nodes (12): ImagesPage(), ACCEPTED_IMAGE_TYPES, fetchSavedImages(), GeneratedImage, IMAGE_SIZES, ImageStudio(), addReferences(), generate() (+4 more)

### Community 12 - "composer.tsx"
Cohesion: 0.10
Nodes (33): Composer(), addFiles(), choose(), chooseMode(), writeDraft(), ComposerAttachment, ComposerSkill, ComposerTool (+25 more)

### Community 13 - "mcp-config.ts"
Cohesion: 0.18
Nodes (21): Context, DELETE(), apply(), assertRunnable(), BLOCKED_HEADERS, cleanArgs(), cleanCommand(), cleanName() (+13 more)

### Community 14 - "mcp-runtime.ts"
Cohesion: 0.25
Nodes (19): PUT(), build(), callMcpTool(), clip(), closeClient(), connectServer(), disconnectAllMcp(), disconnectMcp() (+11 more)

### Community 15 - "chat-screen.tsx"
Cohesion: 0.08
Nodes (45): appendReasoning(), appendText(), ChatScreen(), applyEvent(), begin(), chooseDirection(), retryLast(), runChat() (+37 more)

### Community 16 - "components.json"
Cohesion: 0.09
Nodes (21): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+13 more)

### Community 18 - "image-store.ts"
Cohesion: 0.21
Nodes (17): GET(), batchFileStamp(), batchImageBaseName(), batchSlotTaken(), deleteImagesForSession(), getGeneratedImage(), imageExtension(), imageFilePath() (+9 more)

### Community 19 - "ask-user.ts"
Cohesion: 0.15
Nodes (19): QuestionCard(), ASK_USER_NAME, askAnswerPayload(), AskOption, clipLabel(), findPendingQuestion(), matchAskOption(), parseAskUser() (+11 more)

### Community 20 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 21 - "clean-context.ts"
Cohesion: 0.18
Nodes (20): filterToolsForMode(), cachedContextLimit(), cleanSessionContext(), limitCache, measureSessionContext(), sessionContextUsage(), apiMessageChars(), contentChars() (+12 more)

### Community 22 - "Meridian"
Cohesion: 0.11
Nodes (17): Add an MCP server, Architecture, Chat, Docker, Fares, Identity, Install Tailscale, Memory (+9 more)

### Community 23 - "memory.ts"
Cohesion: 0.21
Nodes (19): GET(), POST(), view(), applyMemory(), applyOps(), closest(), findMatch(), MEMORY_LIMITS (+11 more)

### Community 24 - "text-tool-calls.ts"
Cohesion: 0.25
Nodes (12): extractTextToolCalls(), parametersFromArguments(), parseJsonCall(), readParameters(), resolveTurnCalls(), splitToolCallText(), stripEdge(), file (+4 more)

### Community 25 - "agent-tools.ts"
Cohesion: 0.24
Nodes (15): buildToolBundle(), executeAgentTool(), prepareAgentTools(), safeList(), modeAllowsTool(), modeRefusal(), executeCustomTool(), listCustomTools() (+7 more)

### Community 26 - "package.json"
Cohesion: 0.12
Nodes (15): name, private, version, class-variance-authority, react-dom, react-markdown, shadcn, tailwindcss (+7 more)

### Community 27 - "compact.ts"
Cohesion: 0.23
Nodes (10): clip(), COMPACT_CHAR_LIMIT, COMPACT_KEEP_TURNS, COMPACT_SYSTEM, CompactionPlan, extractiveSummary(), groupTurns(), messageWeight() (+2 more)

### Community 28 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, @base-ui/react, class-variance-authority, cn, leaflet, lucide-react, @modelcontextprotocol/sdk, next (+5 more)

### Community 29 - "DatabaseSync"
Cohesion: 0.17
Nodes (4): DatabaseSync, node:sqlite, SqlValue, StatementSync

### Community 30 - "tools-panel.tsx"
Cohesion: 0.17
Nodes (18): Doc, DocEditor(), Field(), Inspector(), MemoryEditor(), CustomForm(), McpForm(), parseEnv() (+10 more)

### Community 31 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/turbopack, @types/leaflet, @types/node, @types/react (+3 more)

### Community 32 - "tools.ts"
Cohesion: 0.07
Nodes (57): GET(), writeAtomic(), fetchPublicUrl(), FetchUrlResult, readLimited(), htmlToText(), validSize(), globalSkillDirs() (+49 more)

### Community 33 - "image-generator.ts"
Cohesion: 0.13
Nodes (19): GET(), ImageRequest, parseRequest(), POST(), ACCEPTED_IMAGE_TYPES, assertImageFile(), collectInputImages(), downloadImage() (+11 more)

### Community 34 - "demo-mcp.mjs"
Cohesion: 0.29
Nodes (4): @modelcontextprotocol/sdk, require, server, { z }

### Community 35 - "scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, lint, start, test

### Community 36 - "shell.tsx"
Cohesion: 0.21
Nodes (10): display, geistMono, geistSans, metadata, RootLayout(), AppStateProvider(), ShellOpenContext, ShellOpenProvider() (+2 more)

### Community 37 - "travel-screen.tsx"
Cohesion: 0.11
Nodes (28): TravelPage(), Reference, SkillEditor(), remove(), save(), Source, gapLabel(), ItineraryRow (+20 more)

### Community 38 - "context-summary.ts"
Cohesion: 0.24
Nodes (10): buildContextSummary(), clip(), CONTEXT_SUMMARY_MAX, planSubagentFit(), SUBAGENT_CHAR_LIMIT, SUBAGENT_KEEP_TAIL, SUBAGENT_WORK_MAX, summarizeSubagentWork() (+2 more)

### Community 41 - "markdown-text.tsx"
Cohesion: 0.33
Nodes (10): AssistantText(), CodeBlock(), codeLanguage(), copyText(), MarkdownText(), nodeText(), safeImageSrc(), TextToolCallBlock() (+2 more)

### Community 42 - "Button"
Cohesion: 0.26
Nodes (8): SettingsPage(), draftFromEndpoint(), SettingsForm(), check(), save(), SidebarToggle(), Button(), buttonVariants

### Community 43 - "paths.ts"
Cohesion: 0.29
Nodes (7): columnNames(), db(), migrate(), pools, dataDir(), dbPath(), imagesDir()

### Community 44 - "image-tool.test.ts"
Cohesion: 0.24
Nodes (9): confirmImageGeneration(), PendingImage, readPending(), catalogEndpoint, chatEndpoint, imageEndpoint, PNG, prepare() (+1 more)

### Community 45 - "tool-types.ts"
Cohesion: 0.22
Nodes (8): CatalogEntry, HttpMethod, McpConnectionStatus, McpTransport, PublicCustomTool, PublicMcpServer, PublicMcpTool, ToolsOverview

### Community 46 - "Product"
Cohesion: 0.18
Nodes (10): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Positioning, Product, Product Principles (+2 more)

### Community 47 - "assertToolUrl"
Cohesion: 0.60
Nodes (4): assertResolved(), assertToolUrl(), isMetadataAddress(), METADATA_HOSTS

### Community 48 - "eslint.config.mjs"
Cohesion: 0.50
Nodes (3): eslintConfig, eslint, eslint-config-next

### Community 49 - "tool-registry.ts"
Cohesion: 0.18
Nodes (14): BUILTIN_TOOL_NAMES, clip(), CustomRegistryInput, McpRegistryInput, mergeToolRegistry(), RegistryTool, sanitizeToolToken(), schemaOrEmpty() (+6 more)

### Community 50 - "Brief examples"
Cohesion: 0.50
Nodes (3): Brief examples, Strong, Weak

### Community 53 - "allowScripts"
Cohesion: 0.67
Nodes (3): allowScripts, esbuild@0.28.2, unrs-resolver@1.12.2

### Community 54 - "lmstudio.ts"
Cohesion: 0.15
Nodes (20): defaultComplete(), isAbortError(), scrubSecrets(), ChoiceChunk, consumeSseBuffer(), deltasFromChoice(), endpoint(), errorFromResponse() (+12 more)

### Community 55 - "vitest"
Cohesion: 0.23
Nodes (6): listen(), PNG, deleteSession(), makeHome(), AgentEvent, vitest

### Community 56 - "project-files.tsx"
Cohesion: 0.44
Nodes (7): DirRow(), FileRow(), NameTag(), ProjectDir(), ProjectHeader(), useNametagRename(), handlers()

### Community 57 - "types.ts"
Cohesion: 0.14
Nodes (19): AppState, AppStateContext, SkillResponse, useAppState(), EndpointDraft, TravelSessionList(), TravelSessionListFromUrl(), ThemeToggle() (+11 more)

## Knowledge Gaps
- **9 isolated node(s):** `shadcn`, `tw-animate-css`, `@tailwindcss/turbopack`, `@types/leaflet`, `@types/node` (+4 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 359 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `caught` to `image-generator.ts`, `settings.ts`, `travel.ts`, `shell.tsx`, `travel-screen.tsx`, `custom-tools.ts`, `image-studio.tsx`, `mcp-config.ts`, `image-store.ts`, `memory.ts`, `types.ts`, `package.json`, `tools-panel.tsx`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `ChatScreen()` (e.g. with `getDeskCollapsed()` and `subscribeDesk()`) actually correct?**
  _`ChatScreen()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `shadcn`, `tw-animate-css`, `@tailwindcss/turbopack` to the rest of the system?**
  _9 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `travel.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07310126582278481 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `sessions.ts`, `travel.ts`, `settings.ts`, `caught`, `subagent.ts`, `projects.ts`, `agent.ts`, `composer.tsx`, `ask-user.ts`, `clean-context.ts`, `memory.ts`, `text-tool-calls.ts`, `package.json`, `compact.ts`, `tools.ts`, `image-generator.ts`, `context-summary.ts`, `markdown-text.tsx`, `image-tool.test.ts`, `tool-registry.ts`, `lmstudio.ts`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **Should `settings.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10030165912518854 - nodes in this community are weakly interconnected._
- **Why does `dependencies` connect `dependencies` to `package.json`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._