CREATE TABLE IF NOT EXISTS outbox (
 version TEXT PRIMARY KEY,
 status TEXT NOT NULL CHECK(status IN ('preparando','enviando','enviada','entregada','fallida','revisar')),
 provider_id TEXT UNIQUE,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);