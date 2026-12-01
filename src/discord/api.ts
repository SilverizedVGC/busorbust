const API = "https://discord.com/api/v10";

export type DiscordEmbed = {
	title?: string;
	description?: string;
	color?: number;
	fields?: Array<{ name: string; value: string; inline?: boolean }>;
	footer?: { text: string };
	timestamp?: string;
};

export async function discordFetch(
	token: string,
	path: string,
	init: RequestInit = {},
): Promise<Response> {
	const headers = new Headers(init.headers);
	headers.set("Authorization", `Bot ${token}`);
	if (init.body && !headers.has("Content-Type")) {
		headers.set("Content-Type", "application/json");
	}
	return fetch(`${API}${path}`, { ...init, headers });
}

/** Resolve a Discord user's public display name (global_name or username). */
export async function fetchDiscordDisplayName(
	token: string,
	userId: string,
): Promise<string | null> {
	const res = await discordFetch(token, `/users/${userId}`);
	if (!res.ok) {
		console.error("fetch user failed", userId, res.status, await res.text());
		return null;
	}
	const data = (await res.json()) as {
		username?: string;
		global_name?: string | null;
	};
	const name = (data.global_name || data.username || "").trim();
	return name || null;
}

export async function postChannelMessage(
	token: string,
	channelId: string,
	opts: {
		content?: string;
		embeds?: DiscordEmbed[];
		allowed_mentions?: {
			parse?: Array<"roles" | "users" | "everyone">;
			users?: string[];
			roles?: string[];
			replied_user?: boolean;
		};
	},
): Promise<string | null> {
	const res = await discordFetch(token, `/channels/${channelId}/messages`, {
		method: "POST",
		body: JSON.stringify(opts),
	});
	if (!res.ok) {
		console.error("post message failed", res.status, await res.text());
		return null;
	}
	const data = (await res.json()) as { id: string };
	return data.id;
}

export async function editChannelMessage(
	token: string,
	channelId: string,
	messageId: string,
	opts: { content?: string; embeds?: DiscordEmbed[] },
): Promise<boolean> {
	const res = await discordFetch(
		token,
		`/channels/${channelId}/messages/${messageId}`,
		{
			method: "PATCH",
			body: JSON.stringify(opts),
		},
	);
	if (!res.ok) {
		console.error("edit message failed", res.status, await res.text());
		return false;
	}
	return true;
}

export async function registerCommands(
	applicationId: string,
	token: string,
	commands: unknown[],
): Promise<Response> {
	return discordFetch(token, `/applications/${applicationId}/commands`, {
		method: "PUT",
		body: JSON.stringify(commands),
	});
}

export async function putUserRoleConnection(
	userAccessToken: string,
	applicationId: string,
	platformName: string,
	metadata: { xp: number; daily_streak: number },
): Promise<Response> {
	return fetch(
		`${API}/users/@me/applications/${applicationId}/role-connection`,
		{
			method: "PUT",
			headers: {
				Authorization: `Bearer ${userAccessToken}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				platform_name: platformName,
				platform_username: "Bus or Bust",
				metadata: {
					xp: metadata.xp,
					daily_streak: metadata.daily_streak,
				},
			}),
		},
	);
}

export async function registerRoleConnectionMetadata(
	applicationId: string,
	token: string,
): Promise<Response> {
	return discordFetch(
		token,
		`/applications/${applicationId}/role-connections/metadata`,
		{
			method: "PUT",
			body: JSON.stringify([
				{
					type: 2, // INTEGER_GREATER_THAN_OR_EQUAL
					key: "xp",
					name: "XP",
					description: "Experience points",
				},
				{
					type: 2,
					key: "daily_streak",
					name: "Daily streak",
					description: "Consecutive days with a guess",
				},
			]),
		},
	);
}
