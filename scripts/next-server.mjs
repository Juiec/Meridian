import { spawn } from "node:child_process";
import path from "node:path";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
const [mode] = process.argv.slice(2);

if (mode !== "dev" && mode !== "start") {
  throw new Error("Usage: node scripts/next-server.mjs <dev|start>");
}

const projectDir = process.cwd();
loadEnvConfig(projectDir, mode === "dev");

const hostname = process.env.MERIDIAN_HOSTNAME?.trim() || "0.0.0.0";
const nextCli = path.join(projectDir, "node_modules", "next", "dist", "bin", "next");
const child = spawn(
  process.execPath,
  [nextCli, mode, "--hostname", hostname, "--port", "43123"],
  { cwd: projectDir, env: process.env, stdio: "inherit" },
);

child.on("error", (error) => {
  console.error(`Could not start Next.js: ${error.message}`);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
