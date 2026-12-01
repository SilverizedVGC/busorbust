/** Discord-style relative label from unix seconds. */
export function relativeFromUnix(unix: number, now = Date.now()): string {
	const diffSec = Math.round(unix - Math.floor(now / 1000));
	const abs = Math.abs(diffSec);
	const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

	if (abs < 60) return rtf.format(diffSec, "second");
	const mins = Math.round(diffSec / 60);
	if (Math.abs(mins) < 60) return rtf.format(mins, "minute");
	const hours = Math.round(diffSec / 3600);
	if (Math.abs(hours) < 48) return rtf.format(hours, "hour");
	const days = Math.round(diffSec / 86400);
	return rtf.format(days, "day");
}

export function formatDelta(delta: number | null): string {
	if (delta === null) return "—";
	if (delta === 0) return "exact";
	return `off by ${delta}`;
}
