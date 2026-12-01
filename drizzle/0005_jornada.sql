CREATE TABLE guest_journeys(token TEXT PRIMARY KEY, draft TEXT NOT NULL UNIQUE, started INTEGER NOT NULL, expires INTEGER NOT NULL, owner TEXT, trip TEXT);
--> statement-breakpoint
CREATE TABLE journey_versions(id TEXT PRIMARY KEY, trip TEXT NOT NULL REFERENCES trips(id), author TEXT NOT NULL, generation INTEGER NOT NULL, payload TEXT NOT NULL, created TEXT NOT NULL, origin TEXT, UNIQUE(trip,generation));
--> statement-breakpoint
CREATE TABLE discover_choices(trip TEXT NOT NULL REFERENCES trips(id), uid TEXT NOT NULL REFERENCES users(id), experience TEXT NOT NULL, choice TEXT NOT NULL, PRIMARY KEY(trip,uid,experience));
--> statement-breakpoint
CREATE TABLE journey_events(session TEXT NOT NULL, event TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(session,event));

