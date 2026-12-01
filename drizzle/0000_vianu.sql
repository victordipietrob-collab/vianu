CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT, created TEXT NOT NULL, seen TEXT NOT NULL, suspended INTEGER NOT NULL DEFAULT 0, plus_until TEXT NOT NULL DEFAULT '', customer TEXT, source TEXT);
--> statement-breakpoint
CREATE TABLE sessions(token TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE auth_tokens(token TEXT PRIMARY KEY, email TEXT NOT NULL, purpose TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE attempts(key TEXT PRIMARY KEY, count INTEGER NOT NULL, start INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE plans(code TEXT PRIMARY KEY, price INTEGER NOT NULL, trips INTEGER NOT NULL, docs INTEGER NOT NULL, people INTEGER NOT NULL, ai INTEGER NOT NULL, days INTEGER NOT NULL, storage INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE trips(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, destination TEXT NOT NULL, cities TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, tz TEXT NOT NULL, currency TEXT NOT NULL, profile TEXT NOT NULL, origin TEXT NOT NULL, party INTEGER NOT NULL, cover TEXT NOT NULL, budget INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0, premium_until TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE members(trip TEXT NOT NULL REFERENCES trips(id), uid TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL, PRIMARY KEY(trip,uid));
--> statement-breakpoint
CREATE TABLE entries(id TEXT PRIMARY KEY, trip TEXT NOT NULL REFERENCES trips(id), author TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, day TEXT NOT NULL, time TEXT NOT NULL, data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX entry_lookup ON entries(trip,kind,day,time);
--> statement-breakpoint
CREATE TABLE files(id TEXT PRIMARY KEY, trip TEXT NOT NULL REFERENCES trips(id), owner TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, hash TEXT NOT NULL, private INTEGER NOT NULL, category TEXT NOT NULL, entry TEXT, day TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX files_trip ON files(trip,day);
--> statement-breakpoint
CREATE TABLE invitations(token TEXT PRIMARY KEY, trip TEXT NOT NULL REFERENCES trips(id), issuer TEXT NOT NULL, email TEXT NOT NULL, role TEXT NOT NULL, expires INTEGER NOT NULL, claimed TEXT);
--> statement-breakpoint
CREATE TABLE notices(id TEXT PRIMARY KEY, uid TEXT NOT NULL, trip TEXT NOT NULL, title TEXT NOT NULL, created TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE preferences(uid TEXT PRIMARY KEY, minutes INTEGER NOT NULL DEFAULT 60, enabled INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE content(slug TEXT PRIMARY KEY, city TEXT NOT NULL, country TEXT NOT NULL, intro TEXT NOT NULL, stops TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 1, revision INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE drafts(slug TEXT PRIMARY KEY, payload TEXT NOT NULL, state TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE audit(id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, created TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE support(id TEXT PRIMARY KEY, uid TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Aberto', created TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE orders(id TEXT PRIMARY KEY, uid TEXT NOT NULL, trip TEXT NOT NULL, plan TEXT NOT NULL, amount INTEGER NOT NULL, state TEXT NOT NULL, session TEXT, created TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE payments(id TEXT PRIMARY KEY, uid TEXT NOT NULL, plan TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, created TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE usage(uid TEXT NOT NULL, trip TEXT NOT NULL, period TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(uid,trip,period));
--> statement-breakpoint
CREATE TABLE snapshots(id TEXT PRIMARY KEY, trip TEXT NOT NULL, creator TEXT NOT NULL, payload TEXT NOT NULL, created TEXT NOT NULL);
