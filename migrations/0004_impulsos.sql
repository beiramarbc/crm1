CREATE TABLE IF NOT EXISTS impulsos (
  id TEXT PRIMARY KEY,
  broker_email TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  message TEXT NOT NULL,
  presentation_link TEXT,
  media_kind TEXT,
  media_name TEXT,
  media_mime TEXT,
  media_data TEXT,
  agenda_event_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_impulsos_broker ON impulsos(broker_email);
CREATE INDEX IF NOT EXISTS idx_impulsos_starts ON impulsos(starts_at);
