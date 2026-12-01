CREATE TABLE accounts(id TEXT PRIMARY KEY, trip TEXT NOT NULL REFERENCES trips(id), name TEXT NOT NULL, type TEXT NOT NULL, currency TEXT NOT NULL, opening INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE transfers(id TEXT PRIMARY KEY, trip TEXT NOT NULL REFERENCES trips(id), source TEXT NOT NULL REFERENCES accounts(id), target TEXT NOT NULL REFERENCES accounts(id), debit INTEGER NOT NULL, credit INTEGER NOT NULL, created TEXT NOT NULL);
