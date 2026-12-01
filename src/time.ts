import {
	BET_CLOSE_HOUR_PT,
	FINAL_SNAPSHOT_EXPIRE_HOUR_PT,
	KV_EXPIRE_HOUR_PT,
	KV_EXPIRE_MINUTE_PT,
	KV_WIPE_MINUTE_PT,
	REVEAL_HOUR_PT,
	SERVICE_DAY_START_HOUR_PT,
} from "./constants.ts";

/**
 * preopen  3:00–8:59 PT — next service day counting, bets closed, count visible
 * betting  9:00–18:59 PT — guesses open, count visible
 * watching 19:00–23:59 PT — guesses locked, count visible
 * hidden   00:00–2:59 PT — ending service day, count hidden, still scanning
 */
export type GamePhase = "preopen" | "betting" | "watching" | "hidden";

export type PacificParts = {
	year: string;
	month: string;
	day: string;
	hour: number;
	minute: number;
	/** YYYYMMDD in America/Los_Angeles */
	ymd: string;
};

/** Wall-clock parts in Pacific. */
export function pacificParts(now = new Date()): PacificParts {
	const dtf = new Intl.DateTimeFormat("en-US", {
		timeZone: "America/Los_Angeles",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	});
	const bag: Record<string, string> = {};
	for (const p of dtf.formatToParts(now)) {
		if (p.type !== "literal") bag[p.type] = p.value;
	}
	return {
		year: bag.year,
		month: bag.month,
		day: bag.day,
		hour: Number(bag.hour),
		minute: Number(bag.minute),
		ymd: `${bag.year}${bag.month}${bag.day}`,
	};
}

/** Pacific calendar YYYYMMDD (clock date, not game service day). */
export function pacificServiceDate(now = new Date()): string {
	return pacificParts(now).ymd;
}

/**
 * GTFS / KV service day.
 * Day D runs from 3am PT on calendar D through 2:59am PT on calendar D+1.
 */
export function activeServiceDate(now = new Date()): string {
	const p = pacificParts(now);
	if (p.hour < SERVICE_DAY_START_HOUR_PT) return previousServiceDate(p.ymd);
	return p.ymd;
}

/** YYYYMMDD → mm/dd/yyyy for Discord embeds. */
export function formatServiceDate(yyyymmdd: string): string {
	const y = yyyymmdd.slice(0, 4);
	const m = yyyymmdd.slice(4, 6);
	const d = yyyymmdd.slice(6, 8);
	return `${m}/${d}/${y}`;
}

export function previousServiceDate(yyyymmdd: string): string {
	const y = Number(yyyymmdd.slice(0, 4));
	const m = Number(yyyymmdd.slice(4, 6));
	const d = Number(yyyymmdd.slice(6, 8));
	const dt = new Date(Date.UTC(y, m - 1, d));
	dt.setUTCDate(dt.getUTCDate() - 1);
	return formatYmdUtc(dt);
}

export function nextServiceDate(yyyymmdd: string): string {
	const y = Number(yyyymmdd.slice(0, 4));
	const m = Number(yyyymmdd.slice(4, 6));
	const d = Number(yyyymmdd.slice(6, 8));
	const dt = new Date(Date.UTC(y, m - 1, d));
	dt.setUTCDate(dt.getUTCDate() + 1);
	return formatYmdUtc(dt);
}

function formatYmdUtc(dt: Date): string {
	const yy = dt.getUTCFullYear();
	const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
	const dd = String(dt.getUTCDate()).padStart(2, "0");
	return `${yy}${mm}${dd}`;
}

/**
 * Convert a Pacific wall time to unix seconds (handles PST/PDT).
 * ymd is YYYYMMDD.
 */
export function pacificWallToUnix(
	ymd: string,
	hour: number,
	minute = 0,
	second = 0,
): number {
	const y = Number(ymd.slice(0, 4));
	const m = Number(ymd.slice(4, 6)) - 1;
	const d = Number(ymd.slice(6, 8));
	const want = Date.UTC(y, m, d, hour, minute, second);
	let utcMs = Date.UTC(y, m, d, hour + 8, minute, second);
	for (let i = 0; i < 4; i++) {
		const parts = pacificParts(new Date(utcMs));
		const asIfUtc = Date.UTC(
			Number(parts.year),
			Number(parts.month) - 1,
			Number(parts.day),
			parts.hour,
			parts.minute,
			0,
		);
		utcMs += want - asIfUtc;
	}
	return Math.floor(utcMs / 1000);
}

export function gamePhase(now = new Date()): GamePhase {
	const p = pacificParts(now);
	const service = activeServiceDate(now);
	if (p.ymd !== service) {
		// calendar D+1, hour 0–2 — still service D, count hidden
		return "hidden";
	}
	if (p.hour < REVEAL_HOUR_PT) return "preopen";
	if (p.hour < BET_CLOSE_HOUR_PT) return "betting";
	return "watching";
}

/** Next phase boundary players care about (unix seconds). */
export function nextPhaseUnix(now = new Date()): number {
	const service = activeServiceDate(now);
	const phase = gamePhase(now);
	if (phase === "preopen") {
		return pacificWallToUnix(service, REVEAL_HOUR_PT);
	}
	if (phase === "betting") {
		return pacificWallToUnix(service, BET_CLOSE_HOUR_PT);
	}
	if (phase === "watching") {
		return pacificWallToUnix(nextServiceDate(service), 0);
	}
	// hidden → results at 9am on the calendar morning after service day
	return pacificWallToUnix(nextServiceDate(service), REVEAL_HOUR_PT);
}

/** @deprecated alias — prefer nextPhaseUnix */
export function nextFinalizeUnix(now = new Date()): number {
	return nextPhaseUnix(now);
}

/**
 * Service day the 9am PT reveal closes out.
 * Always the calendar yesterday (the day that ended at 3am this morning).
 */
export function finalizeServiceDate(now = new Date()): string {
	return previousServiceDate(pacificParts(now).ymd);
}

/** True during the 9am PT reveal window (finalize). */
export function isRevealWindow(now = new Date()): boolean {
	const p = pacificParts(now);
	return p.hour === REVEAL_HOUR_PT && p.minute < KV_WIPE_MINUTE_PT;
}

/** True at/after 9:05 PT — wipe yesterday's KV once finalize has written D1. */
export function isKvWipeWindow(now = new Date()): boolean {
	const p = pacificParts(now);
	return (
		p.hour === REVEAL_HOUR_PT &&
		p.minute >= KV_WIPE_MINUTE_PT &&
		p.minute < 20
	);
}

/** Discord timestamp markdown. */
export function discordTimestamp(
	unix: number,
	style: "R" | "F" | "t" | "T" | "d" | "D" = "R",
): string {
	return `<t:${unix}:${style}>`;
}

/**
 * Trip KV for service day D expires at 10am PT on calendar D+1
 * (after the 9am reveal window).
 */
export function secondsUntilKvExpiry(now = new Date()): number {
	const service = activeServiceDate(now);
	const expireAt = pacificWallToUnix(
		nextServiceDate(service),
		KV_EXPIRE_HOUR_PT,
		KV_EXPIRE_MINUTE_PT,
	);
	const nowSec = Math.floor(now.getTime() / 1000);
	return Math.max(60, expireAt - nowSec);
}

/** Snapshot TTL for a finished service day's final count (noon PT reveal morning). */
export function secondsUntilFinalSnapshotExpiry(
	serviceDate: string,
	now = new Date(),
): number {
	const expireAt = pacificWallToUnix(
		nextServiceDate(serviceDate),
		FINAL_SNAPSHOT_EXPIRE_HOUR_PT,
	);
	const nowSec = Math.floor(now.getTime() / 1000);
	return Math.max(60, expireAt - nowSec);
}

/** 7pm PT bet-close for a service day (stays valid after close → Discord "… ago"). */
export function betCloseUnix(serviceDate: string): number {
	return pacificWallToUnix(serviceDate, BET_CLOSE_HOUR_PT);
}

/** 3am PT next calendar morning — service day count stops, next day starts. */
export function countStopsUnix(serviceDate: string): number {
	return pacificWallToUnix(
		nextServiceDate(serviceDate),
		SERVICE_DAY_START_HOUR_PT,
	);
}

/** 9am PT next calendar morning — results for this service day. */
export function resultsUnix(serviceDate: string): number {
	return pacificWallToUnix(nextServiceDate(serviceDate), REVEAL_HOUR_PT);
}

/** Next 7pm PT bet-close for today's open round. */
export function nextBetCloseUnix(now = new Date()): number {
	const p = pacificParts(now);
	// Before 9am reveal, the upcoming betting day is today's calendar date.
	const day = p.hour < REVEAL_HOUR_PT ? p.ymd : activeServiceDate(now);
	return betCloseUnix(day);
}

export function countIsVisible(phase: GamePhase = gamePhase()): boolean {
	return phase !== "hidden";
}
