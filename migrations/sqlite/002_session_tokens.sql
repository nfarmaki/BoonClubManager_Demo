-- Access tokens for non-browser clients such as the MCP server. Only the SHA-256 hash of a token
-- is stored, so a copy of the database cannot be used to act as anyone.
CREATE TABLE session_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL
);
