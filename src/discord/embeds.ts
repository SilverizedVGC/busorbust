import { agencyLabel, CMD_GUESS } from "../constants.ts";
import {
	discordTimestamp,
	formatServiceDate,
	nextFinalizeUnix,
} from "../time.ts";

type Embed = {
	title?: string;
	description?: string;
	color?: number;
	fields?: Array<{ name: string; value: string; inline?: boolean }>;
	footer?: { text: string };
	timestamp?: string;
};

const COLOR_GUESS = 0x22c55e;

export type LeaderboardRow = {
	discord_user_id: string;
	guess: number;
	/** null if went over */
	delta: number | null;
	xpGain: number;
	winner: boolean;
};

const COLOR_START = 0x3b82f6;

export function guessEmbed(userId: string, guess: number): Embed {
	return {
		color: COLOR_GUESS,
		// footers are plain text — command mentions only work in description
		description:
			`<@${userId}> guessed **${guess}**!\n` +
			`-# Place your guess with ${CMD_GUESS}`,
	};
}

function formatDelta(delta: number | null): string {
	if (delta === null) return "over";
	if (delta === 0) return "exact";
	return `off by ${delta}`;
}

function formatCountDelta(delta: number | null): string {
	if (delta === null) return "";
	const sign = delta >= 0 ? "+" : "";
	return ` (${sign}${delta})`;
}

export function startGameEmbed(opts: {
	agency: string;
	serviceDate: string;
	endsAtUnix?: number;
	currentCount?: number;
	countDelta?: number | null;
}): Embed {
	const endsAt = opts.endsAtUnix ?? nextFinalizeUnix();
	const label = agencyLabel(opts.agency);

	let countLine = "";
	if (opts.currentCount !== undefined) {
		countLine =
			`\n\nCurrent cancellations so far: **${opts.currentCount}**` +
			formatCountDelta(
				opts.countDelta === undefined ? null : opts.countDelta,
			);
	}

	return {
		title: "Bus or Bust",
		color: COLOR_START,
		description:
			`Guess how many **${label}** trips get canceled today.\n\n` +
			`${CMD_GUESS} one guess locked until next round.\n\n` +
			`Closest without going over wins.` +
			countLine,
		fields: [
			{
				name: "Service day",
				value: formatServiceDate(opts.serviceDate),
				inline: true,
			},
			{
				name: "Agency",
				value: label,
				inline: true,
			},
			{
				name: "Ends",
				value: discordTimestamp(endsAt, "R"),
				inline: true,
			},
		],
		timestamp: new Date().toISOString(),
	};
}

/** Plain markdown results so <@user> pings land. */
export function resultsMessage(opts: {
	agency: string;
	serviceDate: string;
	cancelCount: number;
	leaderboard: LeaderboardRow[];
	nextGameUnix: number;
}): { content: string; userIds: string[] } {
	const label = agencyLabel(opts.agency);
	const board =
		opts.leaderboard.length === 0
			? "_No guesses._"
			: opts.leaderboard
					.map((row, i) => {
						const mark = row.winner ? "👑 " : "";
						return (
							`${i + 1}. ${mark}<@${row.discord_user_id}> guessed **${row.guess}**` +
							` ${formatDelta(row.delta)} +${row.xpGain} XP`
						);
					})
					.join("\n");

	const content =
		`# Bus or Bust\n` +
		`The correct answer today was **${opts.cancelCount}** cancellations.\n\n` +
		`### ${formatServiceDate(opts.serviceDate)} ${label}\n\n` +
		`## Leaderboard\n` +
		`${board}\n\n` +
		`Next game ${discordTimestamp(opts.nextGameUnix, "R")}`;

	return {
		content,
		userIds: opts.leaderboard.map((r) => r.discord_user_id),
	};
}
