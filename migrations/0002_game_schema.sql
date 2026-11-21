-- replace early stub with agency-aware totals
DROP TABLE IF EXISTS cancellation_totals;

CREATE TABLE cancellation_totals (
	service_date TEXT NOT NULL,
	agency TEXT NOT NULL,
	cancel_count INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	updated_at TEXT NOT NULL DEFAULT (datetime('now')),
	PRIMARY KEY (service_date, agency)
);

CREATE TABLE players (
	discord_user_id TEXT NOT NULL PRIMARY KEY,
	xp INTEGER NOT NULL DEFAULT 0,
	daily_streak INTEGER NOT NULL DEFAULT 0,
	last_guess_date TEXT,
	last_win_date TEXT,
	updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE guesses (
	service_date TEXT NOT NULL,
	agency TEXT NOT NULL,
	discord_user_id TEXT NOT NULL,
	guess INTEGER NOT NULL,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	PRIMARY KEY (service_date, agency, discord_user_id)
);

CREATE TABLE guild_settings (
	guild_id TEXT NOT NULL PRIMARY KEY,
	winner_channel_id TEXT,
	winner_role_id TEXT,
	agency TEXT NOT NULL DEFAULT 'SC',
	updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Discord Linked Roles OAuth tokens (per user)
CREATE TABLE linked_role_tokens (
	discord_user_id TEXT NOT NULL PRIMARY KEY,
	access_token TEXT NOT NULL,
	refresh_token TEXT,
	expires_at INTEGER,
	updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
