CREATE TABLE IF NOT EXISTS ai_calls (
 message_id TEXT PRIMARY KEY,
 year TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_calls_year ON ai_calls(year);