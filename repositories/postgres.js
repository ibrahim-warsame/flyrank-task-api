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

    async close() {
      await pool.end();
    },
  };
}

module.exports = { createPostgresRepository };
