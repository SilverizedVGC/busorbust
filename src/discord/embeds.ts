import { agencyLabel, CMD_GUESS } from "../constants.ts";
import {
	betCloseUnix,
	countStopsUnix,
	discordTimestamp,
	formatServiceDate,
	gamePhase,
	resultsUnix,
	type GamePhase,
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
const COLOR_START = 0x3b82f6;

export type LeaderboardRow = {
	discord_user_id: string;
	guess: number;
	/** Absolute distance from the final count. */
	delta: number;
	xpGain: number;
	winner: boolean;
};

export function guessEmbed(userId: string, guess: number): Embed {
	return {
		color: COLOR_GUESS,
		description:
			`<@${userId}> guessed **${guess}**!\n` +
			`-# ${CMD_GUESS}`,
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

/** Rules only while betting. Other phases let the timed fields speak. */
function phaseBlurb(phase: GamePhase): string {
	if (phase !== "betting") return "";
	return (
		`\n\n${CMD_GUESS} one guess locked until next round.\n` +
		`Closest guess wins. Exact hit earns 100 XP.`
	);
}

export function startGameEmbed(opts: {
	agency: string;
	serviceDate: string;
	endsAtUnix?: number;
	currentCount?: number;
	countDelta?: number | null;
	phase?: GamePhase;
}): Embed {
	const phase = opts.phase ?? gamePhase();
	const label = agencyLabel(opts.agency);

	let countLine = "";
	if (phase !== "hidden" && opts.currentCount !== undefined) {
		countLine =
			`\n\n**${opts.currentCount}** canceled` +
			formatCountDelta(
				opts.countDelta === undefined ? null : opts.countDelta,
			);
	}

	return {
		title: "Bus or Bust",
		color: COLOR_START,
		description:
			`Guess how many **${label}** trips get canceled today.` +
			phaseBlurb(phase) +
			countLine,
		fields: [
			{
				name: "Service day",
				value: formatServiceDate(opts.serviceDate),
				inline: true,
			},
			{
				name: "Count stops",
				value: discordTimestamp(countStopsUnix(opts.serviceDate), "R"),
				inline: true,
			},
			{
				name: "Bets close",
				value: discordTimestamp(betCloseUnix(opts.serviceDate), "R"),
				inline: true,
			},
			{
				name: "Results",
				value: discordTimestamp(resultsUnix(opts.serviceDate), "R"),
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
		`**${opts.cancelCount}** cancellations\n` +
		`### ${formatServiceDate(opts.serviceDate)} ${label}\n\n` +
		`## Leaderboard\n` +
		`${board}\n\n` +
		`Bets close ${discordTimestamp(opts.nextGameUnix, "R")}`;

	return {
		content,
		userIds: opts.leaderboard.map((r) => r.discord_user_id),
	};
}
