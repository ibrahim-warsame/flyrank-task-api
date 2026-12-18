# Stage 4: SQLite explored by hand

Output of `python scripts/explore_sqlite.py`, run against `tasks.db` while the API was running on port 3000.

```text

sqlite> SELECT * FROM tasks;
id | title | done
1 | Read the BE-01 brief | 1
2 | Build the CRUD endpoints | 0
3 | Publish to GitHub | 0

sqlite> SELECT * FROM tasks WHERE done = 1;
id | title | done
1 | Read the BE-01 brief | 1

sqlite> SELECT COUNT(*) FROM tasks;
COUNT(*)
3

sqlite> UPDATE tasks SET done = 1;
(3 row(s) changed)
API  GET /stats -> {'total': 3, 'done': 3, 'open': 0}

sqlite> DELETE FROM tasks WHERE done = 1;
(3 row(s) changed)
API  GET /tasks -> []

API  POST /reset -> 3 example tasks restored
```
