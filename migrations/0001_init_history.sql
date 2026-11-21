-- daily cancellation totals (expand later)
CREATE TABLE IF NOT EXISTS cancellation_totals (
	service_date TEXT NOT NULL PRIMARY KEY, -- YYYYMMDD
	canceled_count INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
