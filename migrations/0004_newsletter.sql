CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  status TEXT NOT NULL DEFAULT 'pending',
  subscribed_at TEXT NOT NULL,
  confirmed_at TEXT,
  last_confirm_sent_at TEXT
);

CREATE TABLE IF NOT EXISTS newsletter_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
