// Runs the Go server and the Vite dev server together. If either one stops,
// so does the other.
import { existsSync } from "node:fs";
import { join } from "node:path";

const backend = join(import.meta.dir, "backend");
const frontend = join(import.meta.dir, "frontend");
const server = join(backend, "bin", process.platform === "win32" ? "server.exe" : "server");
const output = { stdout: "inherit", stderr: "inherit" } as const;

function step(command: string[], cwd: string) {
  const { exitCode } = Bun.spawnSync(command, { cwd, ...output });
  if (exitCode !== 0) process.exit(exitCode ?? 1);
}

if (!existsSync(join(backend, ".env"))) {
  console.error("backend/.env is missing. Copy backend/.env.example and fill in the database URLs.");
  process.exit(1);
}
step([process.execPath, "install", "--frozen-lockfile"], frontend);
// Built first because stopping `go run` would leave the server itself running.
step(["go", "build", "-o", server, "./cmd/server"], backend);

const running = [
  Bun.spawn([server], { cwd: backend, ...output }),
  Bun.spawn([process.execPath, join("node_modules", "vite", "bin", "vite.js")], { cwd: frontend, ...output }),
];
const stop = () => running.forEach((child) => child.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

await Promise.race(running.map((child) => child.exited));
stop();
await Promise.all(running.map((child) => child.exited));
