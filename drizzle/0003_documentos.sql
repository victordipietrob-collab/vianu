ALTER TABLE files ADD COLUMN object_key TEXT;
--> statement-breakpoint
ALTER TABLE files ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
