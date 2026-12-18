// SQLite storage: every task is one row in the "tasks" table of tasks.db.
// Uses Node's built-in node:sqlite module, so there is nothing to install.
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const SEED_TITLES = [
  { title: "Read the BE-01 brief", done: 1 },
  { title: "Build the CRUD endpoints", done: 0 },
  { title: "Publish to GitHub", done: 0 },
];

function openDatabase(file = process.env.SQLITE_FILE || path.join(__dirname, "..", "tasks.db")) {
  const db = new DatabaseSync(file); // creates the file if it is missing

  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id    INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT    NOT NULL,
      done  INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
    )
  `);

  // Seed only on the very first run: an empty table means a fresh database.
  const { count } = db.prepare("SELECT COUNT(*) AS count FROM tasks").get();
  if (count === 0) {
    const insert = db.prepare("INSERT INTO tasks (title, done) VALUES (?, ?)");
    for (const t of SEED_TITLES) insert.run(t.title, t.done);
  }
  return db;
}

module.exports = { openDatabase };
