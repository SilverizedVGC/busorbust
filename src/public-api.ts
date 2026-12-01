import { agencyLabel, DEFAULT_AGENCY } from "./constants.ts";
import {
	getCancelTotal,
	getEarliestServiceDate,
	getPlayerDisplayNames,
	listGuesses,
	listRecentCancelTotals,
	listGlobalLeaderboard,
	insertGuess,
	upsertPlayerDisplayName,
} from "./db.ts";
import { fetchDiscordDisplayName } from "./discord/api.ts";
import { currentWebUser, webAuthJson } from "./discord/web-auth.ts";
import { pickWinners, buildLeaderboard } from "./finalize.ts";
import { countCanceledTrips } from "./kv-cancels.ts";
import {
	activeServiceDate,
	betCloseUnix,
	countIsVisible,
	countStopsUnix,
	formatServiceDate,
	gamePhase,
	nextServiceDate,
	resultsUnix,
} from "./time.ts";

/** Fallback if D1 has no history yet. */
const GAME_START_FALLBACK = "20261119";

function json(data: unknown, status = 200): Response {
	return Response.json(data, {
		status,
		headers: {
			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type",
			"Cache-Control": "public, max-age=15",
		},
	});
}

/** Accept one authenticated web guess per user and service day. */
export async function handlePublicGuess(request: Request, env: Env): Promise<Response> {
	const user = await currentWebUser(request, env);
	if (!user) return webAuthJson(request, env, { error: "Choose a username or continue with Discord to submit a guess." }, 401);
	const phase = gamePhase();
	if (phase !== "betting") return webAuthJson(request, env, { error: "Bets are closed for this round." }, 409);
	let body: { guess?: unknown };
	try { body = await request.json(); } catch { return webAuthJson(request, env, { error: "Invalid JSON." }, 400); }
	const guess = body.guess;
	if (typeof guess !== "number" || !Number.isSafeInteger(guess) || guess < 0 || guess > 100000) return webAuthJson(request, env, { error: "Enter a whole number from 0 to 100,000." }, 400);
	const userId = user.id;
	const serviceDate = activeServiceDate();
	const inserted = await insertGuess(env.HISTORY, { serviceDate, agency: DEFAULT_AGENCY, userId, guess });
	if (!inserted) return webAuthJson(request, env, { error: "You already submitted a guess for this round." }, 409);
	if (user.provider === "discord") {
		await upsertPlayerDisplayName(env.HISTORY, userId, user.global_name || user.username);
	}
	return webAuthJson(request, env, { ok: true, guess });
}

export async function handlePublicLeaderboard(env: Env): Promise<Response> {
	const leaderboard = await listGlobalLeaderboard(env.HISTORY);
	return json({
		leaderboard: leaderboard.map((row) => ({
			discord_user_id: row.discord_user_id,
			display_name: row.display_name,
			xp: row.xp,
		})),
	});
}

export function publicOptions(): Response {
	return new Response(null, {
		status: 204,
		headers: {
			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
			"Access-Control-Allow-Headers": "Content-Type",
			"Access-Control-Max-Age": "86400",
		},
	});
}

function agencyOf(url: URL): string {
	return url.searchParams.get("agency") ?? DEFAULT_AGENCY;
}

/** Live board payload for the Astro site. */
export async function handlePublicLive(
	url: URL,
	env: Env,
): Promise<Response> {
	const agency = agencyOf(url);
	const serviceDate = activeServiceDate();
	const phase = gamePhase();
	const count = await countCanceledTrips(
		env.CANCELED_TRIPS,
		agency,
		serviceDate,
	);
	const visible = countIsVisible(phase);

	return json({
		agency,
		agency_label: agencyLabel(agency),
		service_date: serviceDate,
		service_date_label: formatServiceDate(serviceDate),
		phase,
		cancel_count: visible ? count : null,
		schedule: {
			bets_close: betCloseUnix(serviceDate),
			count_stops: countStopsUnix(serviceDate),
			results: resultsUnix(serviceDate),
		},
	});
}

/**
 * Day strip: game start → today → future.
 * Ascending left-to-right; client focuses today.
 */
export async function handlePublicDays(
	url: URL,
	env: Env,
): Promise<Response> {
	const agency = agencyOf(url);
	const futureDays = Math.min(
		14,
		Math.max(0, Number(url.searchParams.get("future") ?? 7) || 7),
	);
	const today = activeServiceDate();
	const start =
		(await getEarliestServiceDate(env.HISTORY, agency)) ?? GAME_START_FALLBACK;

	const rows = await listRecentCancelTotals(env.HISTORY, agency, 90);
	const byDate = new Map(rows.map((r) => [r.service_date, r.cancel_count]));

	const end = (() => {
		let d = today;
		for (let i = 0; i < futureDays; i++) d = nextServiceDate(d);
		return d;
	})();

	const days: Array<{
		service_date: string;
		service_date_label: string;
		cancel_count: number | null;
		is_today: boolean;
	}> = [];

	let cursor = start > today ? today : start;
	// guard runaway loops
	for (let i = 0; i < 120; i++) {
		days.push({
			service_date: cursor,
			service_date_label: formatServiceDate(cursor),
			cancel_count: byDate.get(cursor) ?? null,
			is_today: cursor === today,
		});
		if (cursor >= end) break;
		cursor = nextServiceDate(cursor);
	}

	return json({
		agency,
		agency_label: agencyLabel(agency),
		today,
		game_start: start,
		days,
	});
}

/** One day's reveal + leaderboard. */
export async function handlePublicDay(
	url: URL,
	env: Env,
): Promise<Response> {
	const agency = agencyOf(url);
	const serviceDate = url.searchParams.get("service_date");
	if (!serviceDate || !/^\d{8}$/.test(serviceDate)) {
		return json({ error: "service_date=YYYYMMDD required" }, 400);
	}

	const cancelCount = await getCancelTotal(env.HISTORY, serviceDate, agency);
	if (cancelCount === null) {
		return json(
			{
				agency,
				agency_label: agencyLabel(agency),
				service_date: serviceDate,
				service_date_label: formatServiceDate(serviceDate),
				finalized: false,
				cancel_count: null,
				leaderboard: [],
			},
			404,
		);
	}

	const guesses = await listGuesses(env.HISTORY, serviceDate, agency);
	const winners = pickWinners(guesses, cancelCount);
	const names = await resolveDisplayNames(
		env,
		guesses.map((g) => g.discord_user_id),
		guesses,
	);
	const leaderboard = buildLeaderboard(guesses, cancelCount, winners).map(
		(row) => ({
			discord_user_id: row.discord_user_id,
			display_name: names.get(row.discord_user_id) ?? null,
			guess: row.guess,
			delta: row.delta,
			xp_gain: row.xpGain,
			winner: row.winner,
		}),
	);

	return json({
		agency,
		agency_label: agencyLabel(agency),
		service_date: serviceDate,
		service_date_label: formatServiceDate(serviceDate),
		finalized: true,
		cancel_count: cancelCount,
		leaderboard,
	});
}

async function resolveDisplayNames(
	env: Env,
	userIds: string[],
	guesses: Array<{ discord_user_id: string; display_name?: string | null }>,
): Promise<Map<string, string>> {
	const names = new Map<string, string>();
	for (const g of guesses) {
		if (g.display_name) names.set(g.discord_user_id, g.display_name);
	}
	const missing = userIds.filter((id) => !names.has(id));
	if (missing.length === 0) return names;

	const cached = await getPlayerDisplayNames(env.HISTORY, missing);
	for (const [id, name] of cached) names.set(id, name);

	const stillMissing = missing.filter((id) => !names.has(id));
	await Promise.all(
		stillMissing.map(async (id) => {
			const fetched = await fetchDiscordDisplayName(
				env.DISCORD_BOT_TOKEN,
				id,
			);
			if (!fetched) return;
			names.set(id, fetched);
			await upsertPlayerDisplayName(env.HISTORY, id, fetched);
		}),
	);
	return names;
}
