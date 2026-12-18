// PostgreSQL storage: the same repository interface as memory.js and sqlite.js,
// backed by a real database server (Docker in development).
const { Pool } = require("pg");

const SEED_TASKS = [
  { title: "Read the BE-01 brief", done: true },
  { title: "Build the CRUD endpoints", done: false },
  { title: "Publish to GitHub", done: false },
];

// Create the table if it is missing, then seed only when it is empty.
async function prepareDatabase(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id    SERIAL  PRIMARY KEY,
      title TEXT    NOT NULL,
      done  BOOLEAN NOT NULL DEFAULT false
    )
  `);
  const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM tasks");
  if (rows[0].count === 0) await seed(pool);
}

async function seed(pool) {
  for (const t of SEED_TASKS) {
    await pool.query("INSERT INTO tasks (title, done) VALUES ($1, $2)", [t.title, t.done]);
  }
}

// Escape % and _ so a search for "50%" means the text "50%", not a wildcard.
function escapeLike(text) {
  return text.replace(/[\\%_]/g, (c) => "\\" + c);
}

async function createPostgresRepository(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL is not set (copy .env.example to .env)");
  const pool = new Pool({ connectionString });
  await prepareDatabase(pool); // fails fast here if the database is unreachable

  return {
    name: "postgres",

    // $1, $2 ... are parameter placeholders: values travel separately from the SQL text
    async list({ done, search } = {}) {
      const where = [];
      const params = [];
      if (done !== undefined) {
        params.push(done);
        where.push(`done = $${params.length}`);
      }
      if (search) {
        params.push(`%${escapeLike(search)}%`);
        where.push(`title ILIKE $${params.length}`);
      }
      const sql = `SELECT id, title, done FROM tasks${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY id`;
      return (await pool.query(sql, params)).rows;
    },

    async get(id) {
      if (!Number.isInteger(id)) return null; // "abc" is not a valid id, so: not found
      const { rows } = await pool.query("SELECT id, title, done FROM tasks WHERE id = $1", [id]);
      return rows[0] ?? null;
    },

    async create(title) {
      // RETURNING hands back the new row, id included
      const { rows } = await pool.query(
        "INSERT INTO tasks (title, done) VALUES ($1, $2) RETURNING id, title, done",
        [title, false]
      );
      return rows[0];
    },

    // Only the fields that were sent change; COALESCE keeps the old value for the rest.
    async update(id, { title, done }) {
      if (!Number.isInteger(id)) return null;
      const { rows } = await pool.query(
        `UPDATE tasks SET title = COALESCE($1, title), done = COALESCE($2, done)
         WHERE id = $3 RETURNING id, title, done`,
        [title ?? null, done ?? null, id]
      );
      return rows[0] ?? null; // null when no row has that id
    },

    async remove(id) {
      if (!Number.isInteger(id)) return false;
      const { rowCount } = await pool.query("DELETE FROM tasks WHERE id = $1", [id]);
      return rowCount > 0;
    },

    // Restore the 3 example tasks; RESTART IDENTITY makes the ids start from 1 again
    async reset() {
      await pool.query("TRUNCATE tasks RESTART IDENTITY");
      await seed(pool);
      return this.list();
    },

    async stats() {
      const { rows } = await pool.query(
        "SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE done)::int AS done FROM tasks"
      );
      return { total: rows[0].total, done: rows[0].done, open: rows[0].total - rows[0].done };
    },

    async close() {
      await pool.end();
    },
  };
}

module.exports = { createPostgresRepository };
