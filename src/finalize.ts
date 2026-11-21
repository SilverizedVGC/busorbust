import { accuracyXp, DEFAULT_AGENCY, XP_SUBMIT } from "./constants.ts";
import { postAndTrackStartMessage } from "./board.ts";
import {
	addPlayerXp,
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
import { countCanceledTrips } from "./kv-cancels.ts";
import {
	finalizeServiceDate,
	nextFinalizeUnix,
	pacificServiceDate,
} from "./time.ts";

export type Winner = {
	discord_user_id: string;
	guess: number;
	delta: number;
};

/** Closest without going over. Over = out. */
export function pickWinners(guesses: Guess[], actual: number): Winner[] {
	const under = guesses
		.filter((g) => g.guess <= actual)
		.map((g) => ({
			discord_user_id: g.discord_user_id,
			guess: g.guess,
			delta: actual - g.guess,
		}));
	if (under.length === 0) return [];
	const best = Math.min(...under.map((w) => w.delta));
	return under.filter((w) => w.delta === best);
}

export function buildLeaderboard(
	guesses: Guess[],
	actual: number,
	winners: Winner[],
): LeaderboardRow[] {
	const winnerIds = new Set(winners.map((w) => w.discord_user_id));
	const rows: LeaderboardRow[] = guesses.map((g) => {
		const over = g.guess > actual;
		const delta = over ? null : actual - g.guess;
		const accuracy = over ? 0 : accuracyXp(delta!);
		return {
			discord_user_id: g.discord_user_id,
			guess: g.guess,
			delta,
			xpGain: XP_SUBMIT + accuracy,
			winner: winnerIds.has(g.discord_user_id),
		};
	});

	rows.sort((a, b) => {
		if (a.winner !== b.winner) return a.winner ? -1 : 1;
		if (a.delta === null && b.delta === null) return b.guess - a.guess;
		if (a.delta === null) return 1;
		if (b.delta === null) return -1;
		if (a.delta !== b.delta) return a.delta - b.delta;
		return b.guess - a.guess;
	});

	return rows;
}

export async function finalizeDay(
	env: Env,
	agency = DEFAULT_AGENCY,
): Promise<{ serviceDate: string; cancelCount: number; winners: Winner[] }> {
	const serviceDate = finalizeServiceDate();
	const cancelCount = await countCanceledTrips(
		env.CANCELED_TRIPS,
		agency,
		serviceDate,
	);
	await saveCancelTotal(env.HISTORY, serviceDate, agency, cancelCount);

	const guesses = await listGuesses(env.HISTORY, serviceDate, agency);
	const winners = pickWinners(guesses, cancelCount);
	const winnerIds = new Set(winners.map((w) => w.discord_user_id));
	const leaderboard = buildLeaderboard(guesses, cancelCount, winners);

	for (const g of guesses) {
		if (g.guess > cancelCount) continue;
		const delta = cancelCount - g.guess;
		const xpGain = accuracyXp(delta);
		if (xpGain <= 0 && !winnerIds.has(g.discord_user_id)) continue;

		await addPlayerXp(env.HISTORY, g.discord_user_id, xpGain, {
			winDate: winnerIds.has(g.discord_user_id) ? serviceDate : undefined,
		});
		await syncLinkedRoleMetadata(env, g.discord_user_id);
	}

	const guilds = (await listGuildsWithChannels(env.HISTORY)).filter(
		(g) => g.agency === agency,
	);

	const nextGameUnix = nextFinalizeUnix(new Date(Date.now() + 60_000));
	const nextServiceDate = pacificServiceDate(
		new Date(nextGameUnix * 1000 - 60_000),
	);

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

		await postAndTrackStartMessage(env, guild.guild_id, guild.winner_channel_id, {
			agency,
			serviceDate: nextServiceDate,
			endsAtUnix: nextGameUnix,
			currentCount: 0,
		});
	}

	return { serviceDate, cancelCount, winners };
}
