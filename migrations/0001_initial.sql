CREATE TABLE domains (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1))
);
INSERT INTO domains(name) VALUES ('daicanau.site');
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_exp ON sessions(expires_at);
CREATE TABLE mailboxes (
  id TEXT PRIMARY KEY,
  domain_id INTEGER NOT NULL REFERENCES domains(id),
  local_part TEXT NOT NULL COLLATE NOCASE,
  owner_id TEXT REFERENCES users(id),
  visibility TEXT NOT NULL CHECK(visibility IN ('public','private')),
  created_at INTEGER NOT NULL,
  CHECK((visibility='public' AND owner_id IS NULL) OR (visibility='private' AND owner_id IS NOT NULL)),
  UNIQUE(domain_id, local_part)
);
CREATE INDEX mailbox_owner ON mailboxes(owner_id, created_at DESC);
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  mailbox_id TEXT NOT NULL REFERENCES mailboxes(id),
  sender TEXT NOT NULL,
  envelope_from TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  attachment_count INTEGER NOT NULL DEFAULT 0,
  raw_size INTEGER NOT NULL
);
CREATE INDEX messages_mailbox ON messages(mailbox_id, received_at DESC, id DESC);
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX rate_exp ON rate_limits(expires_at);
-- Database-level guard against accidental owner/visibility reassignment.
CREATE TRIGGER mailbox_immutable BEFORE UPDATE OF domain_id,local_part,owner_id,visibility ON mailboxes
BEGIN SELECT RAISE(ABORT,'mailbox identity and owner are immutable'); END;
