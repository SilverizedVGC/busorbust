import { DEFAULT_AGENCY } from "./constants.ts";
import { listGuildsWithChannels, setStartMessageId } from "./db.ts";
import { editChannelMessage, postChannelMessage } from "./discord/api.ts";
import { startGameEmbed } from "./discord/embeds.ts";
import {
	countCanceledTrips,
	getLastPublishedCount,
	setLastPublishedCount,
} from "./kv-cancels.ts";
import {
	activeServiceDate,
	gamePhase,
	nextPhaseUnix,
	type GamePhase,
} from "./time.ts";

/** After a scan: refresh every guild's start message with live count + delta. */
export async function refreshStartBoards(
	env: Env,
	agency = DEFAULT_AGENCY,
	serviceDate = activeServiceDate(),
): Promise<{ total: number; delta: number | null; phase: GamePhase }> {
	const phase = gamePhase();
	const total = await countCanceledTrips(
		env.CANCELED_TRIPS,
		agency,
		serviceDate,
	);
	const previous = await getLastPublishedCount(
		env.CANCELED_TRIPS,
		agency,
		serviceDate,
	);
	const delta = previous === null ? null : total - previous;

	const endsAtUnix = nextPhaseUnix();
	const embed = startGameEmbed({
		agency,
		serviceDate,
		endsAtUnix,
		currentCount: total,
		countDelta: delta,
		phase,
	});

	const guilds = (await listGuildsWithChannels(env.HISTORY)).filter(
		(g) => g.agency === agency,
	);

	for (const guild of guilds) {
		if (!guild.winner_channel_id || !guild.start_message_id) continue;
		await editChannelMessage(
			env.DISCORD_BOT_TOKEN,
			guild.winner_channel_id,
			guild.start_message_id,
			{ embeds: [embed] },
		);
	}

	await setLastPublishedCount(env.CANCELED_TRIPS, agency, serviceDate, total);
	return { total, delta, phase };
}

/** Post a fresh start embed and remember its message id for later edits. */
export async function postAndTrackStartMessage(
	env: Env,
	guildId: string,
	channelId: string,
	opts: {
		agency: string;
		serviceDate: string;
		endsAtUnix?: number;
		currentCount?: number;
		phase?: GamePhase;
	},
): Promise<string | null> {
	const phase = opts.phase ?? gamePhase();
	const messageId = await postChannelMessage(env.DISCORD_BOT_TOKEN, channelId, {
		embeds: [
			startGameEmbed({
				agency: opts.agency,
				serviceDate: opts.serviceDate,
				endsAtUnix: opts.endsAtUnix ?? nextPhaseUnix(),
				currentCount: opts.currentCount,
				countDelta: null,
				phase,
			}),
		],
	});
	if (messageId) {
		await setStartMessageId(env.HISTORY, guildId, messageId);
	}
	return messageId;
}
