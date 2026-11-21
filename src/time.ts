import {
	KV_EXPIRE_HOUR_UTC,
	KV_EXPIRE_MINUTE_UTC,
} from "./constants.ts";

/** Pacific calendar YYYYMMDD for "today's" game/service day. */
export function pacificServiceDate(now = new Date()): string {
	const fmt = new Intl.DateTimeFormat("en-CA", {
		timeZone: "America/Los_Angeles",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	});
	// en-CA → YYYY-MM-DD
	return fmt.format(now).replaceAll("-", "");
}

/** YYYYMMDD → mm/dd/yyyy for Discord embeds. */
export function formatServiceDate(yyyymmdd: string): string {
	const y = yyyymmdd.slice(0, 4);
	const m = yyyymmdd.slice(4, 6);
	const d = yyyymmdd.slice(6, 8);
	return `${m}/${d}/${y}`;
}

/** Next 03:00 UTC finalize instant (unix seconds). */
export function nextFinalizeUnix(now = new Date()): number {
	const next = new Date(
		Date.UTC(
			now.getUTCFullYear(),
			now.getUTCMonth(),
			now.getUTCDate(),
			3,
			0,
			0,
		),
	);
	if (next.getTime() <= now.getTime()) {
		next.setUTCDate(next.getUTCDate() + 1);
	}
	return Math.floor(next.getTime() / 1000);
}

/** Discord timestamp markdown. */
export function discordTimestamp(
	unix: number,
	style: "R" | "F" | "t" | "T" | "d" | "D" = "R",
): string {
	return `<t:${unix}:${style}>`;
}

/** Seconds until the next 03:05 UTC (KV shared expiry). Min 60s for KV API. */
export function secondsUntilKvExpiry(now = new Date()): number {
	const next = new Date(
		Date.UTC(
			now.getUTCFullYear(),
			now.getUTCMonth(),
			now.getUTCDate(),
			KV_EXPIRE_HOUR_UTC,
			KV_EXPIRE_MINUTE_UTC,
			0,
		),
	);
	if (next.getTime() <= now.getTime()) {
		next.setUTCDate(next.getUTCDate() + 1);
	}
	return Math.max(60, Math.floor((next.getTime() - now.getTime()) / 1000));
}

/** Service date that the 03:00 UTC finalize job is closing out (Pacific "today" at that instant is still prior evening). */
export function finalizeServiceDate(now = new Date()): string {
	return pacificServiceDate(now);
}

export function previousServiceDate(yyyymmdd: string): string {
	const y = Number(yyyymmdd.slice(0, 4));
	const m = Number(yyyymmdd.slice(4, 6));
	const d = Number(yyyymmdd.slice(6, 8));
	const dt = new Date(Date.UTC(y, m - 1, d));
	dt.setUTCDate(dt.getUTCDate() - 1);
	const yy = dt.getUTCFullYear();
	const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
	const dd = String(dt.getUTCDate()).padStart(2, "0");
	return `${yy}${mm}${dd}`;
}
