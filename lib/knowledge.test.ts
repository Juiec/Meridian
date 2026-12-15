import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  addKnowledgeFolder,
  addKnowledgeUploads,
  deleteKnowledgeSource,
  getKnowledgeEndpoints,
  getKnowledgeSettings,
  listKnowledgeSources,
  reindexKnowledgeSource,
  saveKnowledgeSettings,
  searchKnowledge,
  splitKnowledgeText,
} from "@/lib/knowledge";
import { rememberModels, saveEndpointProfiles } from "@/lib/settings";
import { makeHome } from "@/lib/test-home";

let server: Server | null = null;
let failEmbeddings = false;
let folderToClean: string | null = null;

beforeEach(() => {
  makeHome();
  failEmbeddings = false;
});

afterEach(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => (error ? reject(error) : resolve()));
    });
    server = null;
  }
  if (folderToClean && existsSync(folderToClean)) rmSync(folderToClean, { recursive: true, force: true });
  folderToClean = null;
});

async function startEmbeddingServer(): Promise<string> {
  server = createServer((request: IncomingMessage, response: ServerResponse) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      if (failEmbeddings) {
        response.writeHead(503, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: { message: "embedding service unavailable" } }));
        return;
      }
      const payload = JSON.parse(body) as { input: string[] };
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          data: payload.input.map((text, index) => {
            const value = text.toLowerCase();
            return {
              index,
              embedding: [
                value.includes("quartz") ? 1 : 0,
                value.includes("mango") ? 1 : 0,
                value.includes("orbit") ? 1 : 0,
              ],
            };
          }),
        }),
      );
    });
  });
  return new Promise((resolve) => {
    server?.listen(0, "127.0.0.1", () => {
      const address = server?.address() as AddressInfo;
      resolve(`http://127.0.0.1:${address.port}/v1`);
    });
  });
}

async function configureKnowledge() {
  const baseUrl = await startEmbeddingServer();
  saveEndpointProfiles(
    [{ id: "default", name: "Local endpoint", baseUrl, model: "chat-model" }],
    "default",
  );
  saveKnowledgeSettings({ enabled: true, endpointId: "default", embeddingModel: "embed-model" });
}

describe("local knowledge base", () => {
  it("lists available models for each saved embedding endpoint", async () => {
    const baseUrl = await startEmbeddingServer();
    saveEndpointProfiles(
      [{
        id: "default",
        name: "Local endpoint",
        baseUrl,
        model: "chat-model",
      }],
      "default",
    );
    rememberModels(["chat-model", "embed-model"], "default");

    expect(getKnowledgeEndpoints()).toEqual([
      { id: "default", name: "Local endpoint", model: "chat-model", models: ["chat-model", "embed-model"] },
    ]);
  });

  it("uses a saved endpoint to index text, retrieve relevant passages, and disable retrieval", async () => {
    await configureKnowledge();
    const [sourceId] = await addKnowledgeUploads([
      { name: "geology.md", content: "Quartz is a hard mineral found in many rocks." },
      { name: "fruit.txt", content: "A mango is a tropical fruit with sweet orange flesh." },
    ]);

    expect(listKnowledgeSources()).toHaveLength(2);
    await expect(searchKnowledge("Explain quartz")).resolves.toEqual([
      expect.objectContaining({ source: "geology.md/geology.md", content: expect.stringContaining("Quartz") }),
    ]);
    await expect(searchKnowledge("Tell me about orbit")).resolves.toEqual([]);

    saveKnowledgeSettings({ enabled: false, endpointId: "default", embeddingModel: "embed-model" });
    await expect(searchKnowledge("Explain quartz")).resolves.toEqual([]);
    expect(getKnowledgeSettings().enabled).toBe(false);
    deleteKnowledgeSource(sourceId);
    expect(listKnowledgeSources()).toHaveLength(1);
  });

  it("leaves an existing index intact if re-indexing fails", async () => {
    await configureKnowledge();
    const [sourceId] = await addKnowledgeUploads([
      { name: "guide.md", content: "Quartz is used in glass and electronics." },
    ]);
    failEmbeddings = true;

    await expect(reindexKnowledgeSource(sourceId)).rejects.toThrow(/embedding request failed/i);
    expect(listKnowledgeSources()[0]).toMatchObject({ chunks: 1, stale: false });
  });

  it("indexes linked folders without following hidden, secret, or dependency paths", async () => {
    await configureKnowledge();
    const root = mkdtempSync(path.join(tmpdir(), "meridian-knowledge-"));
    folderToClean = root;
    mkdirSync(path.join(root, "node_modules"));
    mkdirSync(path.join(root, ".private"));
    writeFileSync(path.join(root, "notes.md"), "Quartz is mentioned in the visible notes.");
    writeFileSync(path.join(root, ".env"), "LOCAL_SECRET=value");
    writeFileSync(path.join(root, ".private", "hidden.txt"), "Mango content hidden from indexing.");
    writeFileSync(path.join(root, "node_modules", "package.txt"), "Orbit content skipped.");
    writeFileSync(path.join(root, "settings.json"), JSON.stringify({ apiKey: "sensitive-local-key-value" }));

    const sourceId = await addKnowledgeFolder("Reference folder", root);
    expect(listKnowledgeSources()[0]).toMatchObject({ id: sourceId, files: 1, chunks: 1, kind: "folder" });
    await expect(searchKnowledge("Where is quartz mentioned?")).resolves.toHaveLength(1);

    writeFileSync(path.join(root, "new.txt"), "Mango content added later.");
    await reindexKnowledgeSource(sourceId);
    expect(listKnowledgeSources()[0]?.files).toBe(2);
    deleteKnowledgeSource(sourceId);
    expect(existsSync(path.join(root, "notes.md"))).toBe(true);
  });

  it("rejects secret uploads and keeps chunk overlap", async () => {
    await configureKnowledge();
    await expect(addKnowledgeUploads([{ name: ".env", content: "SECRET=value" }])).rejects.toThrow(/secret/i);
    await expect(
      addKnowledgeUploads([
        { name: "settings.json", content: JSON.stringify({ apiKey: "sensitive-local-key-value" }) },
      ]),
    ).rejects.toThrow(/credentials/i);

    const chunks = splitKnowledgeText("a".repeat(2_500));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].slice(-100)).toBe(chunks[1].slice(0, 100));
  });
});
