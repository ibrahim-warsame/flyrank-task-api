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

async function createPostgresRepository(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL is not set (copy .env.example to .env)");
  const pool = new Pool({ connectionString });
  await prepareDatabase(pool); // fails fast here if the database is unreachable

  return {
    name: "postgres",

    async close() {
      await pool.end();
    },
  };
}

module.exports = { createPostgresRepository };
