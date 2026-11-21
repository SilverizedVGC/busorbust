import { secondsUntilKvExpiry } from "./time.ts";

export function cancelKey(
	agency: string,
	serviceDate: string,
	tripId: string,
): string {
	return `canceled:${agency}:${serviceDate}:${tripId}`;
}

function tripPrefix(agency: string, serviceDate: string): string {
	return `canceled:${agency}:${serviceDate}:`;
}

function lastCountKey(agency: string, serviceDate: string): string {
	return `lastcount:${agency}:${serviceDate}`;
}

async function listAllKeys(
	kv: KVNamespace,
	prefix: string,
): Promise<string[]> {
	const keys: string[] = [];
	let cursor: string | undefined;
	do {
		const page = await kv.list({ prefix, cursor, limit: 1000 });
		for (const k of page.keys) keys.push(k.name);
		cursor = page.list_complete ? undefined : page.cursor;
	} while (cursor);
	return keys;
}

async function deleteKeys(kv: KVNamespace, keys: string[]): Promise<void> {
	const chunk = 50;
	for (let i = 0; i < keys.length; i += chunk) {
		await Promise.all(keys.slice(i, i + chunk).map((k) => kv.delete(k)));
	}
}

/** Wipe this day's trip keys (+ legacy undated keys) so a rebuild starts clean. */
export async function clearCanceledTrips(
	kv: KVNamespace,
	agency: string,
	serviceDate: string,
): Promise<number> {
	const dated = await listAllKeys(kv, tripPrefix(agency, serviceDate));
	// legacy undated keys from before the fix
	const legacyTrips = await listAllKeys(kv, `canceled:${agency}:`);
	const legacyOnly = legacyTrips.filter(
		(k) => !k.startsWith(tripPrefix(agency, serviceDate)),
	);
	const extras = [
		`set:${agency}`,
		`set:${agency}:${serviceDate}`,
		`lastcount:${agency}`,
		lastCountKey(agency, serviceDate),
	];
	const toDelete = [...new Set([...dated, ...legacyOnly, ...extras])];
	await deleteKeys(kv, toDelete);
	return toDelete.length;
}

/**
 * Write each canceled trip as its own KV key.
 * Returns unique trip count for this service day (from the keys we just wrote,
 * plus any that already existed).
 */
export async function recordCanceledTrips(
	kv: KVNamespace,
	agency: string,
	serviceDate: string,
	tripIds: string[],
): Promise<number> {
	const ttl = secondsUntilKvExpiry();
	const unique = [...new Set(tripIds.filter(Boolean))];

	await Promise.all(
		unique.map((id) =>
			kv.put(cancelKey(agency, serviceDate, id), "true", {
				expirationTtl: ttl,
			}),
		),
	);

	// source of truth: per-trip keys
	const keys = await listAllKeys(kv, tripPrefix(agency, serviceDate));
	return keys.length;
}

export async function countCanceledTrips(
	kv: KVNamespace,
	agency: string,
	serviceDate: string,
): Promise<number> {
	const keys = await listAllKeys(kv, tripPrefix(agency, serviceDate));
	return keys.length;
}

export async function getLastPublishedCount(
	kv: KVNamespace,
	agency: string,
	serviceDate: string,
): Promise<number | null> {
	const raw = await kv.get(lastCountKey(agency, serviceDate));
	if (raw === null) return null;
	const n = Number(raw);
	return Number.isFinite(n) ? n : null;
}

export async function setLastPublishedCount(
	kv: KVNamespace,
	agency: string,
	serviceDate: string,
	count: number,
): Promise<void> {
	await kv.put(lastCountKey(agency, serviceDate), String(count), {
		expirationTtl: secondsUntilKvExpiry(),
	});
}
