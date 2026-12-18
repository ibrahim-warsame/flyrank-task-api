"""Stage 4: run the brief's SQL by hand against tasks.db and watch the API follow.

Usage (with the API running in another terminal):
    python scripts/explore_sqlite.py

Every query goes straight to the database file, behind the API's back.
After each change the script calls the API, to show it reflects the database
immediately: there is no copy of the data inside the server any more.
"""
import json
import sqlite3
import urllib.request
from pathlib import Path

DB_FILE = Path(__file__).resolve().parent.parent / "tasks.db"
API = "http://localhost:3000"


def api(path: str, method: str = "GET"):
    req = urllib.request.Request(API + path, method=method)
    with urllib.request.urlopen(req, timeout=5) as res:
        return json.loads(res.read() or "null")


def show(conn: sqlite3.Connection, sql: str) -> None:
    print(f"\nsqlite> {sql}")
    cur = conn.execute(sql)
    if cur.description:  # SELECT: print the rows as a small table
        cols = [c[0] for c in cur.description]
        print(" | ".join(cols))
        for row in cur.fetchall():
            print(" | ".join(str(v) for v in row))
    else:  # UPDATE / DELETE: commit and report how many rows changed
        conn.commit()
        print(f"({cur.rowcount} row(s) changed)")


def main() -> None:
    conn = sqlite3.connect(DB_FILE)

    show(conn, "SELECT * FROM tasks;")
    show(conn, "SELECT * FROM tasks WHERE done = 1;")
    show(conn, "SELECT COUNT(*) FROM tasks;")

    show(conn, "UPDATE tasks SET done = 1;")
    print("API  GET /stats ->", api("/stats"))

    show(conn, "DELETE FROM tasks WHERE done = 1;")
    print("API  GET /tasks ->", api("/tasks"))

    conn.close()
    print("\nAPI  POST /reset ->", len(api("/reset", "POST")), "example tasks restored")


if __name__ == "__main__":
    main()
