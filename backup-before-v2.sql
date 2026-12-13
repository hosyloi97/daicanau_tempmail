PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE IF NOT EXISTS "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(1,'0001_initial.sql','2026-12-13 17:20:24');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(2,'0002_password_auth.sql','2026-12-13 17:59:21');
CREATE TABLE domains (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1))
);
INSERT INTO "domains" ("id","name","enabled") VALUES(1,'daicanau.site',1);
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL
, username TEXT COLLATE NOCASE, password_hash TEXT, password_salt TEXT);
INSERT INTO "users" ("id","google_sub","name","email","created_at","username","password_hash","password_salt") VALUES('bdc33682-f4a4-43e5-8750-78e6e0af90f9','local:bdc33682-f4a4-43e5-8750-78e6e0af90f9','test','',1797184833656,'test','aafcf90b2186ae3f286a675f3d798455be4d17989640d024254a936cbf312d79','d191162d5df124f4bd897da1f4124ba602f46f5aaeeda756991178055ba48ffa');
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
INSERT INTO "sessions" ("token_hash","user_id","expires_at") VALUES('4d6ff35655b14f9ca77575d6590492e2874a313483476648d0bdc38c02128b92','bdc33682-f4a4-43e5-8750-78e6e0af90f9',1799776833666);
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
INSERT INTO "mailboxes" ("id","domain_id","local_part","owner_id","visibility","created_at") VALUES('1f0fd0c9-a917-4179-9988-c8397826ba91',1,'mail-7ffc3139fce02a',NULL,'public',1797183536213);
INSERT INTO "mailboxes" ("id","domain_id","local_part","owner_id","visibility","created_at") VALUES('a46f4c05-fb9b-4636-86eb-422f70ff729d',1,'test','bdc33682-f4a4-43e5-8750-78e6e0af90f9','private',1797184853756);
INSERT INTO "mailboxes" ("id","domain_id","local_part","owner_id","visibility","created_at") VALUES('c1d303fd-4407-4e6b-8f33-81e92006f009',1,'test1','bdc33682-f4a4-43e5-8750-78e6e0af90f9','private',1797185038584);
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
INSERT INTO "messages" ("id","mailbox_id","sender","envelope_from","subject","body","received_at","attachment_count","raw_size") VALUES('aa321a25-7c74-43f1-a8e1-dcd77ea7d4d4','1f0fd0c9-a917-4179-9988-c8397826ba91','Loi Ho Mr <mrloihotest@gmail.com>','mrloihotest@gmail.com','ê',replace('tétt\n\n','\n',char(10)),1797183569132,0,7227);
INSERT INTO "messages" ("id","mailbox_id","sender","envelope_from","subject","body","received_at","attachment_count","raw_size") VALUES('90e6c060-c5d5-4fd6-8206-cb1ea2c532bc','a46f4c05-fb9b-4636-86eb-422f70ff729d','Loi Ho Mr <mrloihotest@gmail.com>','mrloihotest@gmail.com','test',replace('ver2\ncode is 239045\n\n','\n',char(10)),1797184898854,0,7080);
INSERT INTO "messages" ("id","mailbox_id","sender","envelope_from","subject","body","received_at","attachment_count","raw_size") VALUES('54d1570d-0294-4b5a-8e5d-9787fe87fdaa','a46f4c05-fb9b-4636-86eb-422f70ff729d','Loi Ho Mr <mrloihotest@gmail.com>','mrloihotest@gmail.com','Re: test',replace('code is WADSID\n\n\nVào Thứ 2, 14 thg 12, 2026 vào lúc 01:01 Loi Ho Mr <mrloihotest@gmail.com>\nđã viết:\n\n> ver2\n> code is 239045\n>\n\n','\n',char(10)),1797184951717,0,9056);
INSERT INTO "messages" ("id","mailbox_id","sender","envelope_from","subject","body","received_at","attachment_count","raw_size") VALUES('4fafc00a-d02d-490d-845d-e0142c3a854a','a46f4c05-fb9b-4636-86eb-422f70ff729d','Loi Ho Mr <mrloihotest@gmail.com>','mrloihotest@gmail.com','test nè',replace('code is WADSID\n\n','\n',char(10)),1797185009854,0,7809);
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
INSERT INTO "rate_limits" ("key","count","expires_at") VALUES('90df713c6217e1d93f03332bbba0a6f8b961c4cd0019f40c50148d4dbf6b2d2c',1,1797184800000);
INSERT INTO "rate_limits" ("key","count","expires_at") VALUES('6c949d4ef27ba1898b7c61fcc4692a1321dd3cbe44696f173159b8d9267d2c2d',1,1797188400000);
INSERT INTO "rate_limits" ("key","count","expires_at") VALUES('382a50bfad289cc4f92ebaed916c3cfe780aac018e3bcd8e261193993dfa2edf',2,1797188400000);
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('d1_migrations',2);
CREATE INDEX sessions_exp ON sessions(expires_at);
CREATE INDEX mailbox_owner ON mailboxes(owner_id, created_at DESC);
CREATE INDEX messages_mailbox ON messages(mailbox_id, received_at DESC, id DESC);
CREATE INDEX rate_exp ON rate_limits(expires_at);
CREATE UNIQUE INDEX users_username ON users(username);
CREATE TRIGGER mailbox_immutable BEFORE UPDATE OF domain_id,local_part,owner_id,visibility ON mailboxes
BEGIN SELECT RAISE(ABORT,'mailbox identity and owner are immutable'); END;
