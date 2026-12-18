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
  if (count === 0) seed(db);
  return db;
}

function seed(db) {
  const insert = db.prepare("INSERT INTO tasks (title, done) VALUES (?, ?)");
  for (const t of SEED_TITLES) insert.run(t.title, t.done);
}

// SQLite stores booleans as 0/1; the API speaks true/false.
function toTask(row) {
  return row ? { id: row.id, title: row.title, done: row.done === 1 } : null;
}

// Escape % and _ so a search for "50%" means the text "50%", not a wildcard.
function escapeLike(text) {
  return text.replace(/[\\%_]/g, (c) => "\\" + c);
}

function createSqliteRepository(db = openDatabase()) {
  return {
    name: "sqlite",

    async list({ done, search } = {}) {
      const where = [];
      const params = [];
      if (done !== undefined) {
        where.push("done = ?");
        params.push(done ? 1 : 0);
      }
      if (search) {
        where.push("title LIKE ? ESCAPE '\\'");
        params.push(`%${escapeLike(search)}%`);
      }
      const sql = `SELECT id, title, done FROM tasks${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY id`;
      return db.prepare(sql).all(...params).map(toTask);
    },

    async get(id) {
      return toTask(db.prepare("SELECT id, title, done FROM tasks WHERE id = ?").get(id));
    },

    async create(title) {
      // RETURNING hands back the new row, id included, in one round trip
      const row = db.prepare("INSERT INTO tasks (title, done) VALUES (?, 0) RETURNING id, title, done").get(title);
      return toTask(row);
    },

    async stats() {
      const row = db.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(done), 0) AS done FROM tasks").get();
      return { total: row.total, done: row.done, open: row.total - row.done };
    },
  };
}

module.exports = { openDatabase, createSqliteRepository };
