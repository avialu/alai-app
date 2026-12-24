CREATE TABLE learners (
  id TEXT PRIMARY KEY,           -- random secret created on the device
  google_sub TEXT UNIQUE,
  state TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  learner_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  type TEXT NOT NULL,
  screen TEXT,
  data TEXT
);
CREATE INDEX events_by_learner ON events (learner_id, ts);
CREATE TABLE ai_usage (day TEXT NOT NULL, who TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, who));
