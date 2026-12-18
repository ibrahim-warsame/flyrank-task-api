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

Start a real PostgreSQL server in a container, with a named volume so the data outlives the container:

```bash
docker run --name taskdb -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=tasks \
  -p 5432:5432 -v taskdata:/var/lib/postgresql/data -d postgres
# same thing: npm run db:docker
docker ps                                          # taskdb is running
docker exec -it taskdb psql -U postgres -d tasks   # a SQL prompt inside the container
```

## Project structure

```text
server.js                 Express app: routes and validation (no SQL in here)
repositories/sqlite.js    every SQL statement: table, seed, CRUD, stats
scripts/explore_sqlite.py runs the Stage 4 queries against tasks.db by hand
openapi.json              OpenAPI 3 description of the API, rendered by Swagger UI at /docs
docs/                     screenshots and the Stage 4 query log
```
