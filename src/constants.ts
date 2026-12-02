export const DEFAULT_AGENCY = "AC";

/** Display names for 511 agency codes. */
export const AGENCY_LABELS: Record<string, string> = {
	AC: "AC Transit",
};

export function agencyLabel(agency: string): string {
	return AGENCY_LABELS[agency] ?? agency;
}

/** Discord slash command mentions (</name:id>). */
export const CMD_GUESS = "</guess:1572826732409651271>";
export const CMD_STATS = "</stats:1572826732409651276>";

export const SCAN_CRON = "*/5 * * * *";
/** 9am PT is 16:00 UTC (PDT) or 17:00 UTC (PST). Gate in code. */
export const FINALIZE_CRON = "0 16,17 * * *";

/** Pacific schedule (America/Los_Angeles). Same every day. */
/** Service day D runs until 3am calendar D+1; then D+1 counting starts. */
export const SERVICE_DAY_START_HOUR_PT = 3;
export const BET_CLOSE_HOUR_PT = 19; // bets lock 7pm
export const REVEAL_HOUR_PT = 9; // results + bets open
/** Explicit wipe of yesterday's trip keys after finalize (9:05 PT). */
export const KV_WIPE_MINUTE_PT = 5;
/**
 * Safety-net TTL for trip keys: noon PT on the reveal morning.
 * Real cleanup is the 9:05 wipe after finalize.
 */
export const KV_EXPIRE_HOUR_PT = 12;
export const KV_EXPIRE_MINUTE_PT = 0;
/** Final count snapshot lives until noon PT on the reveal morning. */
export const FINAL_SNAPSHOT_EXPIRE_HOUR_PT = 12;

/** Exact hit award, reduced by five XP for each point away. */
export const XP_EXACT = 100;
export const XP_PER_POINT = 5;

export function accuracyXp(delta: number): number {
	return Math.max(0, XP_EXACT - XP_PER_POINT * delta);
}

export const GTFS_TRIPUPDATES_URL =
	"https://api.511.org/transit/tripupdates";
