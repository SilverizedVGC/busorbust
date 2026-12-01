import { accuracyXp, DEFAULT_AGENCY } from "./constants.ts";
import { postAndTrackStartMessage } from "./board.ts";
import {
	addPlayerXp,
	getCancelTotal,
	listGuesses,
	listGuildsWithChannels,
	saveCancelTotal,
	type Guess,
} from "./db.ts";
import { postChannelMessage } from "./discord/api.ts";
import {
	resultsMessage,
	type LeaderboardRow,
} from "./discord/embeds.ts";
import { syncLinkedRoleMetadata } from "./discord/linked-roles.ts";
import { resolveCancelCount, wipeServiceDayKeys } from "./kv-cancels.ts";
import {
	activeServiceDate,
	finalizeServiceDate,
	isKvWipeWindow,
	isRevealWindow,
	nextBetCloseUnix,
	nextPhaseUnix,
} from "./time.ts";

export type Winner = {
	discord_user_id: string;
	guess: number;
	delta: number;
};

/** Closest absolute guess wins; ties share the win. */
export function pickWinners(guesses: Guess[], actual: number): Winner[] {
	const ranked = guesses
		.map((g) => ({
			discord_user_id: g.discord_user_id,
			guess: g.guess,
			delta: Math.abs(actual - g.guess),
		}));
	if (ranked.length === 0) return [];
	const best = Math.min(...ranked.map((w) => w.delta));
	return ranked.filter((w) => w.delta === best);
}

export function buildLeaderboard(
	guesses: Guess[],
	actual: number,
	winners: Winner[],
): LeaderboardRow[] {
	const winnerIds = new Set(winners.map((w) => w.discord_user_id));
	const rows: LeaderboardRow[] = guesses.map((g) => {
		const delta = Math.abs(actual - g.guess);
		return {
			discord_user_id: g.discord_user_id,
			guess: g.guess,
			delta,
			xpGain: accuracyXp(delta),
			winner: winnerIds.has(g.discord_user_id),
		};
	});

	rows.sort((a, b) => {
		if (a.winner !== b.winner) return a.winner ? -1 : 1;
		if (a.delta !== b.delta) return a.delta - b.delta;
		return b.guess - a.guess;
	});

	return rows;
}

/**
 * Reveal overnight results at 9am PT and open today's board.
 * Idempotent: skips if this service day is already in D1.
 */
export async function finalizeDay(
	env: Env,
	agency = DEFAULT_AGENCY,
	opts: {
		force?: boolean;
		serviceDate?: string;
		cancelCount?: number;
		/** When correcting, skip posting a fresh start board. */
		resultsOnly?: boolean;
	} = {},
): Promise<{
	serviceDate: string;
	cancelCount: number;
	winners: Winner[];
	skipped?: boolean;
}> {
	const serviceDate = opts.serviceDate ?? finalizeServiceDate();
	if (!opts.force) {
		const existing = await getCancelTotal(env.HISTORY, serviceDate, agency);
		if (existing !== null) {
			return {
				serviceDate,
				cancelCount: existing,
				winners: [],
				skipped: true,
			};
		}
	}

	const cancelCount =
		opts.cancelCount ??
		(await resolveCancelCount(env.CANCELED_TRIPS, agency, serviceDate));
	await saveCancelTotal(env.HISTORY, serviceDate, agency, cancelCount);

	const guesses = await listGuesses(env.HISTORY, serviceDate, agency);
	const winners = pickWinners(guesses, cancelCount);
	const winnerIds = new Set(winners.map((w) => w.discord_user_id));
	const leaderboard = buildLeaderboard(guesses, cancelCount, winners);

	for (const g of guesses) {
		const xpGain = accuracyXp(Math.abs(g.guess - cancelCount));
		if (xpGain <= 0 && !winnerIds.has(g.discord_user_id)) continue;

		await addPlayerXp(env.HISTORY, g.discord_user_id, xpGain, {
			winDate: winnerIds.has(g.discord_user_id) ? serviceDate : undefined,
		});
		if (!g.discord_user_id.startsWith("guest_")) {
			await syncLinkedRoleMetadata(env, g.discord_user_id);
		}
	}

	const guilds = (await listGuildsWithChannels(env.HISTORY)).filter(
		(g) => g.agency === agency,
	);

	const nextService = activeServiceDate();
	const nextGameUnix = nextBetCloseUnix();

	for (const guild of guilds) {
		if (!guild.winner_channel_id) continue;

		const results = resultsMessage({
			agency,
			serviceDate,
			cancelCount,
			leaderboard,
			nextGameUnix,
		});
		await postChannelMessage(env.DISCORD_BOT_TOKEN, guild.winner_channel_id, {
			content: results.content,
			allowed_mentions: { users: results.userIds },
		});

		if (!opts.resultsOnly) {
			await postAndTrackStartMessage(
				env,
				guild.guild_id,
				guild.winner_channel_id,
				{
					agency,
					serviceDate: nextService,
					endsAtUnix: nextPhaseUnix(),
					currentCount: 0,
					phase: "betting",
				},
			);
		}
	}

	return { serviceDate, cancelCount, winners };
}

/** Run finalize only inside the 9:00–9:04 PT window, once per service day. */
export async function maybeFinalizeDay(
	env: Env,
	agency = DEFAULT_AGENCY,
): Promise<{
	serviceDate: string;
	cancelCount: number;
	winners: Winner[];
	skipped?: boolean;
} | null> {
	if (!isRevealWindow()) return null;
	return finalizeDay(env, agency);
}

/**
 * After 9:05 PT, delete yesterday's trip keys — only if D1 already has the total.
 * Leaves today's accumulating keys alone.
 */
export async function maybeWipeFinalizedKv(
	env: Env,
	agency = DEFAULT_AGENCY,
): Promise<{ serviceDate: string; cleared: number } | null> {
	if (!isKvWipeWindow()) return null;
	const serviceDate = finalizeServiceDate();
	const total = await getCancelTotal(env.HISTORY, serviceDate, agency);
	if (total === null) return null;
	const cleared = await wipeServiceDayKeys(
		env.CANCELED_TRIPS,
		agency,
		serviceDate,
	);
	return { serviceDate, cleared };
}
