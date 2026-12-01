import { CMD_GUESS, DEFAULT_AGENCY } from "../constants.ts";
import { postAndTrackStartMessage } from "../board.ts";
import {
	getGuildSettings,
	getPlayer,
	insertGuess,
	setWinnerChannel,
	touchPlayerGuess,
	upsertPlayerDisplayName,
} from "../db.ts";
import { countCanceledTrips } from "../kv-cancels.ts";
import {
	activeServiceDate,
	discordTimestamp,
	gamePhase,
	nextPhaseUnix,
	previousServiceDate,
} from "../time.ts";
import { postChannelMessage } from "./api.ts";
import { guessEmbed } from "./embeds.ts";
import { syncLinkedRoleMetadata } from "./linked-roles.ts";

type Interaction = {
	type: number;
	id?: string;
	token?: string;
	guild_id?: string;
	channel_id?: string;
	member?: {
		user?: {
			id: string;
			username?: string;
			global_name?: string | null;
		};
		nick?: string | null;
		permissions?: string;
	};
	user?: {
		id: string;
		username?: string;
		global_name?: string | null;
	};
	data?: {
		name: string;
		options?: Array<{ name: string; type: number; value: unknown }>;
	};
};

const PONG = { type: 1 };
const CHANNEL_MESSAGE = 4;

function reply(content: string, ephemeral = true) {
	return Response.json({
		type: CHANNEL_MESSAGE,
		data: {
			content,
			flags: ephemeral ? 64 : 0,
		},
	});
}

function userId(i: Interaction): string | null {
	return i.member?.user?.id ?? i.user?.id ?? null;
}

function displayNameOf(i: Interaction): string | null {
	const nick = i.member?.nick?.trim();
	if (nick) return nick;
	const u = i.member?.user ?? i.user;
	if (!u) return null;
	const global = u.global_name?.trim();
	if (global) return global;
	const username = u.username?.trim();
	return username || null;
}

function opt<T>(i: Interaction, name: string): T | undefined {
	return i.data?.options?.find((o) => o.name === name)?.value as T | undefined;
}

function hasManageChannels(i: Interaction): boolean {
	const perms = BigInt(i.member?.permissions ?? "0");
	return (perms & 0x20n) === 0x20n; // MANAGE_CHANNELS
}

export async function handleInteraction(
	env: Env,
	interaction: Interaction,
): Promise<Response> {
	if (interaction.type === 1) return Response.json(PONG);

	if (interaction.type !== 2 || !interaction.data) {
		return reply("Unsupported interaction.");
	}

	switch (interaction.data.name) {
		case "guess":
			return handleGuess(env, interaction);
		case "setchannel":
			return handleSetChannel(env, interaction);
		case "stats":
			return handleStats(env, interaction);
		case "current":
			return handleCurrent(env, interaction);
		default:
			return reply(`Unknown command: ${interaction.data.name}`);
	}
}

async function handleGuess(
	env: Env,
	interaction: Interaction,
): Promise<Response> {
	const uid = userId(interaction);
	if (!uid) return reply("Could not resolve your user id.");

	const number = opt<number>(interaction, "number");
	if (number === undefined || !Number.isInteger(number) || number < 0) {
		return reply("Invalid guess.");
	}

	const phase = gamePhase();
	if (phase !== "betting") {
		const when = discordTimestamp(nextPhaseUnix(), "R");
		if (phase === "watching") {
			return reply(`Bets closed. Count hides ${when}.`);
		}
		if (phase === "preopen") {
			return reply(`Bets open ${when}.`);
		}
		return reply(`Results ${when}.`);
	}

	const guildId = interaction.guild_id;
	const settings = guildId
		? await getGuildSettings(env.HISTORY, guildId)
		: null;
	const agency = settings?.agency ?? DEFAULT_AGENCY;
	const serviceDate = activeServiceDate();
	const prev = previousServiceDate(serviceDate);

	const inserted = await insertGuess(env.HISTORY, {
		serviceDate,
		agency,
		userId: uid,
		guess: number,
	});
	if (!inserted) {
		return reply("Guess already locked for this round.");
	}

	const name = displayNameOf(interaction);
	if (name) {
		await upsertPlayerDisplayName(env.HISTORY, uid, name);
	}

	const player = await touchPlayerGuess(
		env.HISTORY,
		uid,
		serviceDate,
		prev,
		0,
	);

	await syncLinkedRoleMetadata(env, uid);

	const channelId = settings?.winner_channel_id;
	if (channelId) {
		await postChannelMessage(env.DISCORD_BOT_TOKEN, channelId, {
			embeds: [guessEmbed(uid, number)],
			allowed_mentions: { users: [uid] },
		});
	}

	return reply(`XP **${player.xp}** streak **${player.daily_streak}**`);
}

async function handleSetChannel(
	env: Env,
	interaction: Interaction,
): Promise<Response> {
	if (!interaction.guild_id || !interaction.channel_id) {
		return reply("Use this inside a server channel.");
	}
	if (!hasManageChannels(interaction)) {
		return reply("Need Manage Channels.");
	}

	await setWinnerChannel(
		env.HISTORY,
		interaction.guild_id,
		interaction.channel_id,
		DEFAULT_AGENCY,
	);

	const serviceDate = activeServiceDate();
	const phase = gamePhase();
	const count = await countCanceledTrips(
		env.CANCELED_TRIPS,
		DEFAULT_AGENCY,
		serviceDate,
	);
	await postAndTrackStartMessage(
		env,
		interaction.guild_id,
		interaction.channel_id,
		{
			agency: DEFAULT_AGENCY,
			serviceDate,
			currentCount: count,
			phase,
		},
	);

	return reply("Done.");
}

async function handleStats(
	env: Env,
	interaction: Interaction,
): Promise<Response> {
	const uid = userId(interaction);
	if (!uid) return reply("Could not resolve your user id.");
	const player = await getPlayer(env.HISTORY, uid);
	if (!player) {
		return reply(`No stats yet try ${CMD_GUESS}.`);
	}
	return reply(
		`XP **${player.xp}** streak **${player.daily_streak}**` +
			(player.last_win_date ? ` last win ${player.last_win_date}` : ""),
	);
}

async function handleCurrent(
	env: Env,
	interaction: Interaction,
): Promise<Response> {
	if (gamePhase() === "hidden") {
		return reply(`Hidden. Results ${discordTimestamp(nextPhaseUnix(), "R")}`);
	}

	const guildId = interaction.guild_id;
	const settings = guildId
		? await getGuildSettings(env.HISTORY, guildId)
		: null;
	const agency = settings?.agency ?? DEFAULT_AGENCY;
	const count = await countCanceledTrips(
		env.CANCELED_TRIPS,
		agency,
		activeServiceDate(),
	);
	return reply(`**${count}** canceled so far`);
}
