import { DEFAULT_AGENCY, GTFS_TRIPUPDATES_URL } from "./constants.ts";
import { refreshStartBoards } from "./board.ts";
import {
	TripScheduleRelationship,
	type TripUpdatesFeed,
} from "./gtfs-realtime.ts";
import {
	clearCanceledTrips,
	recordCanceledTrips,
} from "./kv-cancels.ts";
import { pacificServiceDate } from "./time.ts";

async function fetchCanceledTripIds(
	env: Env,
	agency: string,
	serviceDate: string,
): Promise<string[]> {
	const url = new URL(GTFS_TRIPUPDATES_URL);
	url.searchParams.set("api_key", env.GTFS_API_KEY);
	url.searchParams.set("agency", agency);
	url.searchParams.set("format", "json");

	const res = await fetch(url.toString(), {
		headers: { Accept: "application/json" },
	});
	if (!res.ok) {
		throw new Error(`tripupdates ${res.status}: ${await res.text()}`);
	}

	const feed = (await res.json()) as TripUpdatesFeed;
	const tripIds: string[] = [];

	for (const entity of feed.Entities) {
		const trip = entity.TripUpdate?.Trip;
		if (!trip) continue;
		if (trip.schedule_relationship !== TripScheduleRelationship.Canceled) {
			continue;
		}
		if (trip.StartDate !== serviceDate) continue;
		tripIds.push(trip.TripId);
	}

	return tripIds;
}

export async function scanCanceledTrips(
	env: Env,
	agency = DEFAULT_AGENCY,
): Promise<{
	found: number;
	total: number;
	delta: number | null;
	serviceDate: string;
}> {
	const serviceDate = pacificServiceDate();
	const tripIds = await fetchCanceledTripIds(env, agency, serviceDate);
	const total = await recordCanceledTrips(
		env.CANCELED_TRIPS,
		agency,
		serviceDate,
		tripIds,
	);
	const board = await refreshStartBoards(env, agency, serviceDate);
	return {
		found: tripIds.length,
		total: board.total,
		delta: board.delta,
		serviceDate,
	};
}

/** Wipe today's trip keys and rebuild from the live feed. */
export async function rebuildCanceledTrips(
	env: Env,
	agency = DEFAULT_AGENCY,
): Promise<{
	cleared: number;
	found: number;
	total: number;
	serviceDate: string;
}> {
	const serviceDate = pacificServiceDate();
	const cleared = await clearCanceledTrips(
		env.CANCELED_TRIPS,
		agency,
		serviceDate,
	);
	const tripIds = await fetchCanceledTripIds(env, agency, serviceDate);
	const total = await recordCanceledTrips(
		env.CANCELED_TRIPS,
		agency,
		serviceDate,
		tripIds,
	);
	const board = await refreshStartBoards(env, agency, serviceDate);
	return {
		cleared,
		found: tripIds.length,
		total: board.total,
		serviceDate,
	};
}
