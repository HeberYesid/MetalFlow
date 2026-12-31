CREATE TABLE IF NOT EXISTS events (
 revision INTEGER PRIMARY KEY CHECK(revision>0),
 request_id TEXT NOT NULL UNIQUE,
 digest TEXT NOT NULL,
 at TEXT NOT NULL,
 action TEXT NOT NULL,
 changes TEXT NOT NULL CHECK(json_valid(changes))
);