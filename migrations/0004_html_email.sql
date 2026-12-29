-- V2.2 additive migration. Existing messages remain readable as plain text.
ALTER TABLE messages ADD COLUMN body_html TEXT NOT NULL DEFAULT '';
