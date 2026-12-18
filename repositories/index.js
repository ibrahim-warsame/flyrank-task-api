// Picks the storage engine. The routes only ever see the repository interface:
// list, get, create, update, remove, reset, stats.
//
//   DATABASE_URL set   -> PostgreSQL   (BE-04)
//   STORAGE=memory     -> in-memory    (BE-01)
//   otherwise          -> SQLite file  (BE-02)
const { createMemoryRepository } = require("./memory");
const { createSqliteRepository, openDatabase } = require("./sqlite");
const { createPostgresRepository } = require("./postgres");

async function createRepository(env = process.env) {
  if (env.STORAGE === "memory") return createMemoryRepository();
  if (env.STORAGE === "sqlite") return createSqliteRepository(openDatabase());
  if (env.DATABASE_URL || env.STORAGE === "postgres") return createPostgresRepository(env.DATABASE_URL);
  return createSqliteRepository(openDatabase());
}

module.exports = { createRepository };
