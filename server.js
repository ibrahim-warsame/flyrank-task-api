const express = require("express");
const swaggerUi = require("swagger-ui-express");
const openapi = require("./openapi.json");
const { createRepository } = require("./repositories");

// Settings and secrets come from .env (git-ignored), if the file exists
try {
  process.loadEnvFile();
} catch {
  // no .env file: use the real environment (Docker, CI) as it is
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Interactive docs: every endpoint with a "Try it out" button
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi));

// The storage engine is chosen at startup (see repositories/index.js)
let repo;

function notFound(res, id) {
  return res.status(404).json({ error: `Task ${id} not found` });
}

function isValidTitle(title) {
  return typeof title === "string" && title.trim().length > 0;
}

// Describes the API: the "front door"
app.get("/", (req, res) => {
  res.json({ name: "Task API", version: "1.0", endpoints: ["/tasks", "/stats", "/reset", "/health", "/docs"] });
});

// Liveness check used by monitoring tools
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// READ: all tasks, optionally filtered by ?done=true|false and ?search=word
// The filtering now happens in SQL (WHERE done = ? / title LIKE ?).
app.get("/tasks", async (req, res) => {
  const { done, search } = req.query;
  if (done !== undefined && done !== "true" && done !== "false") {
    return res.status(400).json({ error: "done must be true or false" });
  }
  const result = await repo.list({
    done: done === undefined ? undefined : done === "true",
    search: search ? String(search) : undefined,
  });
  res.json(result);
});

// Stats computed by the server, not just stored
app.get("/stats", async (req, res) => {
  res.json(await repo.stats()); // COUNT() and SUM() in SQL
});

// Restore the 3 example tasks (handy for demos)
app.post("/reset", async (req, res) => {
  res.json(await repo.reset());
});

// READ: one task by id
app.get("/tasks/:id", async (req, res) => {
  const task = await repo.get(Number(req.params.id));
  if (!task) return notFound(res, req.params.id);
  res.json(task);
});

// CREATE: a new task (the server never trusts the client)
app.post("/tasks", async (req, res) => {
  const { title } = req.body ?? {};
  if (!isValidTitle(title)) {
    return res.status(400).json({ error: "title is required and must be a non-empty string" });
  }
  const task = await repo.create(title.trim()); // INSERT INTO tasks ...
  res.status(201).json(task);
});

// UPDATE: change a task's title and/or done
app.put("/tasks/:id", async (req, res) => {
  const body = req.body ?? {};
  const hasTitle = "title" in body;
  const hasDone = "done" in body;

  if (!hasTitle && !hasDone) {
    return res.status(400).json({ error: "body must include title and/or done" });
  }
  if (hasTitle && !isValidTitle(body.title)) {
    return res.status(400).json({ error: "title must be a non-empty string" });
  }
  if (hasDone && typeof body.done !== "boolean") {
    return res.status(400).json({ error: "done must be true or false" });
  }

  const task = await repo.update(Number(req.params.id), {
    title: hasTitle ? body.title.trim() : undefined,
    done: hasDone ? body.done : undefined,
  }); // UPDATE tasks SET ... WHERE id = ?
  if (!task) return notFound(res, req.params.id);
  res.json(task);
});

// DELETE: remove a task
app.delete("/tasks/:id", async (req, res) => {
  const deleted = await repo.remove(Number(req.params.id)); // DELETE FROM tasks WHERE id = ?
  if (!deleted) return notFound(res, req.params.id);
  res.status(204).end();
});

// Malformed JSON bodies -> 400 with a JSON error (instead of an HTML page)
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "request body is not valid JSON" });
  }
  console.error(err);
  res.status(500).json({ error: "internal server error" });
});

async function start() {
  repo = await createRepository();
  app.listen(PORT, () => {
    console.log(`Task API listening on http://localhost:${PORT} (storage: ${repo.name})`);
  });
}

start().catch((err) => {
  console.error("Could not start:", err.message);
  process.exit(1);
});
