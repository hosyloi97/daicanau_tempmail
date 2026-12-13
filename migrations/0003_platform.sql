-- Additive V2 migration. Keep existing users, messages, domains, mailbox IDs.
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','admin'));
ALTER TABLE users ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1));
ALTER TABLE users ADD COLUMN avatar INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN hash_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE domains ADD COLUMN kind TEXT NOT NULL DEFAULT 'official' CHECK(kind IN ('official','community','private','members'));
ALTER TABLE domains ADD COLUMN owner_id TEXT REFERENCES users(id);
ALTER TABLE domains ADD COLUMN ingress TEXT NOT NULL DEFAULT 'native' CHECK(ingress IN ('native','bridge'));
ALTER TABLE domains ADD COLUMN last_received INTEGER;
ALTER TABLE domains ADD COLUMN health TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE domains ADD COLUMN checked_at INTEGER;
ALTER TABLE mailboxes ADD COLUMN creator_id TEXT REFERENCES users(id);
CREATE INDEX mailbox_creator ON mailboxes(creator_id);
CREATE TABLE favorites(user_id TEXT NOT NULL REFERENCES users(id),mailbox_id TEXT NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE,PRIMARY KEY(user_id,mailbox_id));
CREATE TABLE message_reads(user_id TEXT NOT NULL REFERENCES users(id),message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,PRIMARY KEY(user_id,message_id));
CREATE TABLE api_keys(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,key_hash TEXT UNIQUE NOT NULL,scopes TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER,last_used INTEGER);
CREATE INDEX api_keys_user ON api_keys(user_id);
CREATE TABLE domain_requests(id TEXT PRIMARY KEY,domain TEXT NOT NULL UNIQUE COLLATE NOCASE,user_id TEXT NOT NULL REFERENCES users(id),kind TEXT NOT NULL CHECK(kind IN ('community','private','members')),dns_token TEXT NOT NULL,probe TEXT NOT NULL,bridge_hash TEXT NOT NULL,verified_at INTEGER,test_at INTEGER,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),reason TEXT,created_at INTEGER NOT NULL);
CREATE TABLE ingress_nonces(key TEXT PRIMARY KEY,expires_at INTEGER NOT NULL);
CREATE TABLE tickets(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),kind TEXT NOT NULL,category TEXT NOT NULL,related TEXT NOT NULL,description TEXT NOT NULL,contact TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','resolved')),admin_note TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE pages(slug TEXT PRIMARY KEY,title_vi TEXT NOT NULL,title_en TEXT NOT NULL,body_vi TEXT NOT NULL,body_en TEXT NOT NULL,updated_at INTEGER NOT NULL);
CREATE TABLE audit(id TEXT PRIMARY KEY,actor TEXT,action TEXT NOT NULL,target TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE INDEX audit_time ON audit(created_at DESC);
CREATE TABLE theme_history(id TEXT PRIMARY KEY,value TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE daily_traffic(day TEXT PRIMARY KEY,received INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS blocked_ips(ip_hash TEXT PRIMARY KEY,reason TEXT NOT NULL,created_at INTEGER NOT NULL);
-- Older schemas had a restrictive FK on messages. Delete their rows atomically
-- with the parent, so a reused address gets a new mailbox UUID and no old mail.
CREATE TRIGGER mailbox_cleanup BEFORE DELETE ON mailboxes
BEGIN
 DELETE FROM messages WHERE mailbox_id=OLD.id;
 DELETE FROM favorites WHERE mailbox_id=OLD.id;
END;
CREATE TRIGGER message_cleanup BEFORE DELETE ON messages
BEGIN DELETE FROM message_reads WHERE message_id=OLD.id; END;
CREATE TRIGGER message_traffic AFTER INSERT ON messages
BEGIN
 UPDATE domains SET last_received=NEW.received_at WHERE id=(SELECT domain_id FROM mailboxes WHERE id=NEW.mailbox_id);
 INSERT INTO daily_traffic(day,received) VALUES(strftime('%Y-%m-%d',NEW.received_at/1000,'unixepoch'),1) ON CONFLICT(day) DO UPDATE SET received=received+1;
END;
