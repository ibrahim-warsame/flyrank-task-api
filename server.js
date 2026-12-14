const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// In-memory "database": lives only as long as the process does
let tasks = [
  { id: 1, title: "Read the BE-01 brief", done: true },
  { id: 2, title: "Build the CRUD endpoints", done: false },
  { id: 3, title: "Publish to GitHub", done: false },
];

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
  res.json({ name: "Task API", version: "1.0", endpoints: ["/tasks"] });
});

// Liveness check used by monitoring tools
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// READ: all tasks
app.get("/tasks", (req, res) => {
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

app.listen(PORT, () => {
  console.log(`Task API listening on http://localhost:${PORT}`);
});
