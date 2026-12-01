ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE inboxes(trip TEXT PRIMARY KEY REFERENCES trips(id), alias TEXT NOT NULL UNIQUE, owner TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE imports(id TEXT PRIMARY KEY, source TEXT NOT NULL, external_id TEXT NOT NULL, trip TEXT NOT NULL, recipient TEXT NOT NULL, token TEXT UNIQUE, payload TEXT NOT NULL, expires INTEGER NOT NULL, created TEXT NOT NULL, UNIQUE(source,external_id));
--> statement-breakpoint
CREATE TABLE feedback(entry TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE, uid TEXT NOT NULL REFERENCES users(id), vote INTEGER NOT NULL, comment TEXT NOT NULL, PRIMARY KEY(entry,uid));

