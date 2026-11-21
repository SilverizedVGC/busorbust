import { DEFAULT_AGENCY } from "./constants.ts";
import { listGuildsWithChannels, setStartMessageId } from "./db.ts";
import { editChannelMessage, postChannelMessage } from "./discord/api.ts";
import { startGameEmbed } from "./discord/embeds.ts";
import {
	countCanceledTrips,
	getLastPublishedCount,
	setLastPublishedCount,
} from "./kv-cancels.ts";
import { nextFinalizeUnix, pacificServiceDate } from "./time.ts";

/** After a scan: refresh every guild's start message with live count + delta. */
export async function refreshStartBoards(
	env: Env,
	agency = DEFAULT_AGENCY,
	serviceDate = pacificServiceDate(),
): Promise<{ total: number; delta: number | null }> {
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

	const endsAtUnix = nextFinalizeUnix();
	const embed = startGameEmbed({
		agency,
		serviceDate,
		endsAtUnix,
		currentCount: total,
		countDelta: delta,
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
	return { total, delta };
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
	},
): Promise<string | null> {
	const messageId = await postChannelMessage(env.DISCORD_BOT_TOKEN, channelId, {
		embeds: [
			startGameEmbed({
				agency: opts.agency,
				serviceDate: opts.serviceDate,
				endsAtUnix: opts.endsAtUnix,
				currentCount: opts.currentCount,
				countDelta: null,
			}),
		],
	});
	if (messageId) {
		await setStartMessageId(env.HISTORY, guildId, messageId);
	}
	return messageId;
}
