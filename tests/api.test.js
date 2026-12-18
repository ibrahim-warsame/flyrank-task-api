// One API test suite, run unchanged against every storage engine.
// If the same requests give the same answers on memory, SQLite and Postgres,
// then storage really is an implementation detail behind the API.
//
//   npm test                      memory + SQLite (+ Postgres when DATABASE_URL is reachable)
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");

const SERVER = path.join(__dirname, "..", "server.js");
try {
  process.loadEnvFile(path.join(__dirname, "..", ".env"));
} catch {
  // no .env: Postgres runs only if DATABASE_URL is already set
}

function canReach(url) {
  if (!url) return Promise.resolve(false);
  const { hostname, port } = new URL(url);
  return new Promise((resolve) => {
    const socket = net.connect(Number(port) || 5432, hostname);
    socket.setTimeout(1000);
    socket.on("connect", () => (socket.destroy(), resolve(true)));
    socket.on("error", () => resolve(false));
    socket.on("timeout", () => (socket.destroy(), resolve(false)));
  });
}

function startServer(env, port) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER], {
      env: { ...env, PORT: String(port) },
      cwd: os.tmpdir(), // no .env in here: the test decides the storage
      stdio: ["ignore", "pipe", "pipe"],
    });
    const timer = setTimeout(() => reject(new Error("server did not start")), 8000);
    child.stdout.on("data", (chunk) => {
      if (chunk.toString().includes("listening")) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on("data", (chunk) => process.stderr.write(chunk));
  });
}

const engines = [
  { name: "memory", env: { STORAGE: "memory" } },
  {
    name: "sqlite",
    env: { STORAGE: "sqlite", SQLITE_FILE: path.join(os.tmpdir(), `tasks-test-${process.pid}.db`) },
  },
  { name: "postgres", env: { STORAGE: "postgres", DATABASE_URL: process.env.DATABASE_URL }, needsPg: true },
];

let nextPort = 3100;

for (const engine of engines) {
  describe(`Task API on ${engine.name}`, async () => {
    const reachable = engine.needsPg ? await canReach(engine.env.DATABASE_URL) : true;
    const port = nextPort++;
    const base = `http://localhost:${port}`;
    let server;

    const call = async (method, url, body) => {
      const res = await fetch(base + url, {
        method,
        headers: body === undefined ? {} : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null };
    };

    before(async () => {
      if (!reachable) return;
      const env = { ...process.env, ...engine.env };
      if (!engine.needsPg) delete env.DATABASE_URL;
      server = await startServer(env, port);
      await call("POST", "/reset");
    });

    after(async () => {
      if (server) {
        const exited = new Promise((resolve) => server.once("exit", resolve));
        server.kill();
        await exited; // Windows keeps the .db file locked until the process is gone
      }
      if (engine.env.SQLITE_FILE) fs.rmSync(engine.env.SQLITE_FILE, { force: true });
    });

    const it = (name, fn) => test(name, { skip: !reachable && "Postgres not reachable at DATABASE_URL" }, fn);

    it("lists the three seeded tasks", async () => {
      const { status, body } = await call("GET", "/tasks");
      assert.equal(status, 200);
      assert.deepEqual(
        body.map((t) => t.title),
        ["Read the BE-01 brief", "Build the CRUD endpoints", "Publish to GitHub"]
      );
      assert.equal(typeof body[0].done, "boolean");
    });

    it("filters with ?done= and ?search=", async () => {
      assert.equal((await call("GET", "/tasks?done=true")).body.length, 1);
      assert.deepEqual((await call("GET", "/tasks?done=false&search=crud")).body.map((t) => t.id), [2]);
      assert.equal((await call("GET", "/tasks?done=maybe")).status, 400);
    });

    it("runs the full CRUD cycle with the right status codes", async () => {
      const created = await call("POST", "/tasks", { title: "Walk the dog" });
      assert.equal(created.status, 201);
      assert.deepEqual(created.body, { id: 4, title: "Walk the dog", done: false });

      const updated = await call("PUT", "/tasks/4", { done: true });
      assert.equal(updated.status, 200);
      assert.deepEqual(updated.body, { id: 4, title: "Walk the dog", done: true });

      assert.deepEqual((await call("GET", "/stats")).body, { total: 4, done: 2, open: 2 });

      const deleted = await call("DELETE", "/tasks/4");
      assert.equal(deleted.status, 204);
      assert.equal(deleted.body, null);
      assert.equal((await call("GET", "/tasks/4")).status, 404);
    });

    it("rejects bad input with 400 and unknown ids with 404", async () => {
      assert.equal((await call("POST", "/tasks", {})).status, 400);
      assert.equal((await call("POST", "/tasks", { title: "   " })).status, 400);
      assert.equal((await call("POST", "/tasks", "{not json")).status, 400);
      assert.equal((await call("PUT", "/tasks/1", {})).status, 400);
      assert.equal((await call("PUT", "/tasks/1", { done: "yes" })).status, 400);
      assert.equal((await call("PUT", "/tasks/999", { done: true })).status, 404);
      assert.equal((await call("DELETE", "/tasks/999")).status, 404);
      assert.equal((await call("GET", "/tasks/abc")).status, 404);
    });
  });
}
