const express = require("express");
const swaggerUi = require("swagger-ui-express");
const openapi = require("./openapi.json");
const { openDatabase } = require("./repositories/sqlite");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Interactive docs: every endpoint with a "Try it out" button
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi));

// In-memory "database": lives only as long as the process does
const SEED_TASKS = [
  { id: 1, title: "Read the BE-01 brief", done: true },
  { id: 2, title: "Build the CRUD endpoints", done: false },
  { id: 3, title: "Publish to GitHub", done: false },
];
let tasks = SEED_TASKS.map((t) => ({ ...t }));

function findTask(id) {
  return tasks.find((t) => t.id === Number(id));
}

function notFound(res, id) {
  return res.status(404).json({ error: `Task ${id} not found` });
}

function isValidTitle(title) {
  return typeof title === "string" && title.trim().length > 0;
}

function nextId() {
  return tasks.length ? Math.max(...tasks.map((t) => t.id)) + 1 : 1;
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
app.get("/tasks", (req, res) => {
  const { done, search } = req.query;
  let result = tasks;

  if (done !== undefined) {
    if (done !== "true" && done !== "false") {
      return res.status(400).json({ error: "done must be true or false" });
    }
    result = result.filter((t) => t.done === (done === "true"));
  }
  if (search) {
    const needle = String(search).toLowerCase();
    result = result.filter((t) => t.title.toLowerCase().includes(needle));
  }
  res.json(result);
});

// Stats computed by the server, not just stored
app.get("/stats", (req, res) => {
  const done = tasks.filter((t) => t.done).length;
  res.json({ total: tasks.length, done, open: tasks.length - done });
});

// Restore the 3 example tasks (handy for demos)
app.post("/reset", (req, res) => {
  tasks = SEED_TASKS.map((t) => ({ ...t }));
  res.json(tasks);
});

// READ: one task by id
app.get("/tasks/:id", (req, res) => {
  const task = findTask(req.params.id);
  if (!task) return notFound(res, req.params.id);
  res.json(task);
});

// CREATE: a new task (the server never trusts the client)
app.post("/tasks", (req, res) => {
  const { title } = req.body ?? {};
  if (!isValidTitle(title)) {
    return res.status(400).json({ error: "title is required and must be a non-empty string" });
  }
  const task = { id: nextId(), title: title.trim(), done: false };
  tasks.push(task);
  res.status(201).json(task);
});

// UPDATE: change a task's title and/or done
app.put("/tasks/:id", (req, res) => {
  const task = findTask(req.params.id);
  if (!task) return notFound(res, req.params.id);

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

  if (hasTitle) task.title = body.title.trim();
  if (hasDone) task.done = body.done;
  res.json(task);
});

// DELETE: remove a task
app.delete("/tasks/:id", (req, res) => {
  const task = findTask(req.params.id);
  if (!task) return notFound(res, req.params.id);
  tasks = tasks.filter((t) => t !== task);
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

// Open (or create) tasks.db before accepting requests
const db = openDatabase();
const { count } = db.prepare("SELECT COUNT(*) AS count FROM tasks").get();
console.log(`SQLite ready: tasks.db has ${count} task(s)`);

app.listen(PORT, () => {
  console.log(`Task API listening on http://localhost:${PORT}`);
});
