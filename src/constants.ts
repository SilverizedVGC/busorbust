export const DEFAULT_AGENCY = "SC";

/** Display names for 511 agency codes. */
export const AGENCY_LABELS: Record<string, string> = {
	SC: "VTA",
};

export function agencyLabel(agency: string): string {
	return AGENCY_LABELS[agency] ?? agency;
}

/** Discord slash command mentions (</name:id>). */
export const CMD_GUESS = "</guess:1572826732409651271>";
export const CMD_STATS = "</stats:1572826732409651276>";

export const SCAN_CRON = "*/5 * * * *";
export const FINALIZE_CRON = "0 3 * * *";

/** Expire KV a few minutes after the finalize cron. */
export const KV_EXPIRE_HOUR_UTC = 3;
export const KV_EXPIRE_MINUTE_UTC = 5;

/** +1 for submitting a guess. */
export const XP_SUBMIT = 1;
/** Exact match at finalize. */
export const XP_EXACT = 100;
/** Subtracted per cancel off the actual (floor 0). */
export const XP_PER_POINT = 5;

export function accuracyXp(delta: number): number {
	return Math.max(0, XP_EXACT - XP_PER_POINT * delta);
}

export const GTFS_TRIPUPDATES_URL =
	"https://api.511.org/transit/tripupdates";
