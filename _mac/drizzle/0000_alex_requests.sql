CREATE TABLE IF NOT EXISTS alex_requests (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL,
  request_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  team TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(owner, request_id)
);

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS work (staff TEXT,run TEXT,state TEXT,at INTEGER,PRIMARY KEY(staff,run));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS choices (id INTEGER PRIMARY KEY,answers TEXT);
