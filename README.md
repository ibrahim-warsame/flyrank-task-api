# Task API: one API, a storage engine that keeps growing

A small REST API for a to-do list, built with **Node.js + Express** for the FlyRank AI Internship (Backend AI Engineering track).
It supports full **CRUD** (Create, Read, Update, Delete) on tasks and documents itself with **Swagger UI**.
The same repo grows assignment by assignment. The API stays the same; only the place the tasks are stored changes.

| Assignment | Where tasks live | Code |
|---|---|---|
| **BE-01** First CRUD API | an array in memory (gone on restart) | tag [`a1-in-memory`](../../tree/a1-in-memory) |
| **BE-02** Connecting to the database | a SQLite file, `tasks.db` (survives restarts) | `main` ([section below](#be-02-sqlite)) |
| **BE-04** Containerize your stack | PostgreSQL in Docker | `main` ([section below](#be-04-postgres-in-docker)) |

![Swagger UI showing every endpoint](docs/swagger.png)

## Run it

You need [Node.js](https://nodejs.org) **22.13 or newer** (the SQLite driver is Node's built-in `node:sqlite` module, so there is no database to install).

```bash
git clone <this-repo-url>
cd flyrank-task-api
npm install
npm start
```

The server starts on **http://localhost:3000**. Set `PORT` to use another port.
On the first start it creates `tasks.db` next to `server.js`, creates the `tasks` table and inserts three example tasks.

- Interactive docs (Swagger UI): http://localhost:3000/docs
- Health check: http://localhost:3000/health

## Endpoints

| Method | Path | What it does | Success | Errors |
|---|---|---|---|---|
| GET | `/` | Describes the API | 200 | |
| GET | `/health` | Liveness check, `{ "status": "ok" }` | 200 | |
| GET | `/tasks` | List all tasks | 200 | 400 bad `done` filter |
| GET | `/tasks/:id` | Get one task | 200 | 404 unknown id |
| POST | `/tasks` | Create a task from `{ "title": "..." }` | 201 | 400 missing/empty title |
| PUT | `/tasks/:id` | Update `title` and/or `done` | 200 | 400 invalid body, 404 unknown id |
| DELETE | `/tasks/:id` | Delete a task | 204 (empty body) | 404 unknown id |
| GET | `/stats` | `{ total, done, open }` counts *(extra)* | 200 | |
| POST | `/reset` | Restore the 3 example tasks *(extra)* | 200 | |

A task looks like `{ "id": 1, "title": "Buy milk", "done": false }`.

Every error comes back as JSON with an `error` message, for example `{ "error": "Task 99 not found" }`.

### Validation rules

- `POST /tasks`: `title` must be a non-empty string, otherwise **400**.
- `PUT /tasks/:id`: the body must contain `title`, `done` or both. `title` must be a non-empty string and `done` must be `true` or `false`, otherwise **400**.
- A body that is not valid JSON gets **400** `{ "error": "request body is not valid JSON" }`.

### Filtering and search (extras)

- `GET /tasks?done=true` returns only finished tasks; `?done=false` returns only open ones.
- `GET /tasks?search=milk` returns tasks whose title contains "milk" (case-insensitive).
- The two can be combined: `GET /tasks?done=false&search=git`.

## Example: `curl -i`

```text
$ curl -i -X POST http://localhost:3000/tasks -H "Content-Type: application/json" -d '{"title":"Buy milk"}'
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8
Content-Length: 40

{"id":4,"title":"Buy milk","done":false}
```

The full CRUD cycle, with the status code each step returns:

```bash
curl -i -X POST   http://localhost:3000/tasks   -H "Content-Type: application/json" -d '{"title":"Walk the dog"}'  # 201
curl -i -X PUT    http://localhost:3000/tasks/4 -H "Content-Type: application/json" -d '{"done":true}'             # 200
curl -i -X DELETE http://localhost:3000/tasks/4                                                                    # 204
curl -i           http://localhost:3000/tasks/4                                                                    # 404
curl -i -X POST   http://localhost:3000/tasks   -H "Content-Type: application/json" -d '{}'                        # 400
```

The same cycle also works from Swagger UI at `/docs`: open an endpoint, click **Try it out**, then **Execute**.

## BE-02: SQLite

### Why SQLite

SQLite is a real SQL database that lives in one file. There is no server to install or start, it ships inside Node itself (`node:sqlite`), and the SQL I write for it (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `WHERE`, `COUNT`) is the same SQL I will use against PostgreSQL next. That makes it the smallest step from "data in memory" to "data in a database".

### Where the database lives

- File: `tasks.db` in the project root (set `SQLITE_FILE` to put it somewhere else). It is in `.gitignore`: the code is the recipe, so the file is rebuilt on any machine.
- Table: `tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, done INTEGER 0/1)`. SQLite has no boolean type, so `done` is stored as `0`/`1` and turned back into `true`/`false` before it leaves the API.
- On start the app runs `CREATE TABLE IF NOT EXISTS` and seeds the three example tasks **only when the table is empty**, so restarting never duplicates them.

### What changed and what did not

Every SQL statement lives in one file, [`repositories/sqlite.js`](repositories/sqlite.js). The routes in `server.js` call `repo.list()`, `repo.get()`, `repo.create()`, `repo.update()`, `repo.remove()`; they kept the same URLs, request bodies, responses and status codes as BE-01. The extras moved into SQL too: `?done=` is a `WHERE done = ?`, `?search=` is a `LIKE` and `/stats` is `COUNT(*)` and `SUM(done)`. Every value goes in through a `?` placeholder, never glued into the SQL string.

### Persistence check

I created `Buy milk` (201, id 4), stopped the server, started it again and ran `GET /tasks`: `Buy milk` was still there. In BE-01 the same experiment lost it.

### Exploring the database by hand

![sqlite-web showing SELECT * FROM tasks](docs/sqlite-viewer.png)

I opened `tasks.db` in a SQLite viewer (above: [sqlite-web](https://github.com/coleifer/sqlite-web), `sqlite_web tasks.db`) and ran the brief's queries with [`scripts/explore_sqlite.py`](scripts/explore_sqlite.py), which talks to the file directly while the API is running. One of them:

```sql
UPDATE tasks SET done = 1;
```

Straight after it, `GET /stats` returned `{"total":3,"done":3,"open":0}`, and after `DELETE FROM tasks WHERE done = 1;` the API's `GET /tasks` returned `[]`. The server keeps no copy of the data, so it shows whatever is in the database. The full output is in [docs/sqlite-exploration.md](docs/sqlite-exploration.md).

## BE-04: Postgres in Docker

### Run the whole stack with one command

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) (free) and nothing else: no Node, no Postgres install.

```bash
git clone https://github.com/ibrahim-warsame/flyrank-task-api.git
cd flyrank-task-api
cp .env.example .env        # then change POSTGRES_PASSWORD if you like
docker compose up --build
```

`compose.yaml` starts two containers: **db** (the official `postgres:17` image, data in the named volume `taskdata`) and **api** (this app, built from the 8-line `Dockerfile`). The API waits for the database's health check (`pg_isready`), creates the `tasks` table if it is missing and seeds the three example tasks only on the first run. Then `GET http://localhost:3000/tasks` answers from Postgres.

### Settings (`.env`, git-ignored; `.env.example` is the committed template)

| Variable | What it is |
|---|---|
| `POSTGRES_PASSWORD` | Password of the Postgres container. `compose.yaml` refuses to start without it, so no password is written in any committed file. |
| `DATABASE_URL` | Connection string the API uses. In compose it is built for you and points at the service name `db`; on your own machine it is `postgres://postgres:<password>@localhost:5432/tasks`. |
| `PORT` | Port the API listens on (default 3000). |

Which storage the API uses is decided at startup in [`repositories/index.js`](repositories/index.js): `DATABASE_URL` set means Postgres, `STORAGE=memory` means BE-01's array, otherwise SQLite.

### Running only the database in Docker

```bash
npm run db:docker      # docker run --name taskdb ... -v taskdata:/var/lib/postgresql/data postgres
npm install && npm start
docker exec -it taskdb psql -U postgres -d tasks -c "SELECT * FROM tasks;"
```

### One `curl -i` against Postgres

```text
$ curl -i -X POST http://localhost:3000/tasks -H "Content-Type: application/json" -d '{"title":"Ship the Docker stack"}'
HTTP/1.1 201 Created
X-Powered-By: Express
Content-Type: application/json; charset=utf-8
Content-Length: 53
ETag: W/"35-u6wTNUqsjXNzOfLdTw3mxC9zFcI"
Date: Fri, 18 Dec 2026 20:27:49 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":4,"title":"Ship the Docker stack","done":false}
```

### Service and routes unchanged (honestly)

The only new code is [`repositories/postgres.js`](repositories/postgres.js), which implements the same seven methods as [`memory.js`](repositories/memory.js) and [`sqlite.js`](repositories/sqlite.js): `list`, `get`, `create`, `update`, `remove`, `reset`, `stats`. One honest exception: to support choosing the engine at startup, `server.js` changed in two places. It now loads `.env` and awaits `createRepository()` before `listen()`, because opening a Postgres pool is asynchronous. No route handler changed in BE-04. All SQL uses `$1, $2` placeholders; no value is ever glued into a query string.

### Proving the swap

[`tests/api.test.js`](tests/api.test.js) runs **one** test suite (seeded list, filters, full CRUD cycle with 201/200/204/404, every 400 case) against all three engines without changing a line:

```text
$ npm test
✔ Task API on memory
✔ Task API on sqlite
✔ Task API on postgres
ℹ tests 12
ℹ pass 12
ℹ fail 0
```

Identical answers from an array, a file and a database server is the proof that storage is an implementation detail behind the API.

### Persistence: how I checked it

1. Created `Survive a full restart` (201, id 4) through the API on Postgres.
2. Stopped the API **and** the database server, then started both again.
3. `GET /tasks` still returned it as id 4. The data lives in the database's data directory (in Docker: the `taskdata` volume), not in either process.

On this machine I ran steps 1–3 against a local Postgres-protocol server ([PGlite](https://pglite.dev) via `npm run db:local`, a stand-in for Docker), using the real `pg` driver and the same connection string. With Docker the check is `docker compose down` then `docker compose up`. `down` without `-v` keeps the volume, so the rows come back.

### Database screenshot

To add: `docs/postgres-data.png`, a screenshot of `docker exec -it taskdb psql -U postgres -d tasks -c "\dt" -c "SELECT * FROM tasks;"` after `docker compose up`.

## Project structure

```text
server.js                 Express app: routes and validation (no SQL in here)
repositories/index.js     picks the storage engine at startup
repositories/memory.js    BE-01: tasks in an array
repositories/sqlite.js    BE-02: every SQLite statement (table, seed, CRUD, stats)
repositories/postgres.js  BE-04: the same methods on PostgreSQL ($1 placeholders)
tests/api.test.js         one test suite, run against all three engines
Dockerfile, compose.yaml  BE-04: the app + Postgres, started with docker compose up
scripts/explore_sqlite.py runs the Stage 4 queries against tasks.db by hand
openapi.json              OpenAPI 3 description of the API, rendered by Swagger UI at /docs
docs/                     screenshots and the Stage 4 query log
```
