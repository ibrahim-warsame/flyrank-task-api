# Task API: my first CRUD API

A small REST API for a to-do list, built with **Node.js + Express** for the FlyRank AI Internship (Backend AI Engineering, assignment BE-01).
It supports full **CRUD** (Create, Read, Update, Delete) on tasks, keeps its data **in memory** (no database yet) and documents itself with **Swagger UI**.

![Swagger UI showing every endpoint](docs/swagger.png)

## Run it

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
git clone <this-repo-url>
cd flyrank-task-api
npm install
npm start
```

The server starts on **http://localhost:3000**. Set `PORT` to use another port.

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

## The mortality experiment

I created a task (`Buy milk`, so `/stats` showed 4 tasks), stopped the server and started it again. `GET /tasks` then returned only the 3 example tasks: the new one was gone.
That happens because the tasks live in a JavaScript array inside the running process, so when the process stops its memory is freed and the data goes with it. Keeping data across restarts needs a database, which is the next assignment.

## Project structure

```text
server.js      Express app: routes, validation, in-memory store
openapi.json   OpenAPI 3 description of the API, rendered by Swagger UI at /docs
docs/          Swagger UI screenshot
```
