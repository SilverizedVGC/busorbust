import { getLinkedTokens, getPlayer, saveLinkedTokens } from "../db.ts";
import { putUserRoleConnection } from "./api.ts";

export async function syncLinkedRoleMetadata(
	env: Env,
	userId: string,
): Promise<void> {
	const tokens = await getLinkedTokens(env.HISTORY, userId);
	if (!tokens) return;

	let accessToken = tokens.access_token;
	if (
		tokens.expires_at &&
		tokens.expires_at * 1000 < Date.now() + 60_000 &&
		tokens.refresh_token
	) {
		const refreshed = await refreshAccessToken(env, tokens.refresh_token);
		if (!refreshed) return;
		accessToken = refreshed.access_token;
		await saveLinkedTokens(
			env.HISTORY,
			userId,
			refreshed.access_token,
			refreshed.refresh_token ?? tokens.refresh_token,
			refreshed.expires_at,
		);
	}

	const player = await getPlayer(env.HISTORY, userId);
	if (!player) return;

	const res = await putUserRoleConnection(
		accessToken,
		env.DISCORD_APPLICATION_ID,
		"Bus or Bust",
		{ xp: player.xp, daily_streak: player.daily_streak },
	);
	if (!res.ok) {
		console.error("linked role sync failed", res.status, await res.text());
	}
}

async function refreshAccessToken(
	env: Env,
	refreshToken: string,
): Promise<{
	access_token: string;
	refresh_token?: string;
	expires_at: number;
} | null> {
	const body = new URLSearchParams({
		client_id: env.DISCORD_APPLICATION_ID,
		client_secret: env.DISCORD_CLIENT_SECRET,
		grant_type: "refresh_token",
		refresh_token: refreshToken,
	});
	const res = await fetch("https://discord.com/api/v10/oauth2/token", {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body,
	});
	if (!res.ok) {
		console.error("oauth refresh failed", res.status, await res.text());
		return null;
	}
	const data = (await res.json()) as {
		access_token: string;
		refresh_token?: string;
		expires_in: number;
	};
	return {
		access_token: data.access_token,
		refresh_token: data.refresh_token,
		expires_at: Math.floor(Date.now() / 1000) + data.expires_in,
	};
}

export function linkedRoleAuthorizeUrl(env: Env, redirectUri: string): string {
	const u = new URL("https://discord.com/api/oauth2/authorize");
	u.searchParams.set("client_id", env.DISCORD_APPLICATION_ID);
	u.searchParams.set("redirect_uri", redirectUri);
	u.searchParams.set("response_type", "code");
	u.searchParams.set(
		"scope",
		"role_connections.write identify",
	);
	return u.toString();
}

export async function exchangeCode(
	env: Env,
	code: string,
	redirectUri: string,
): Promise<{
	access_token: string;
	refresh_token?: string;
	expires_in: number;
} | null> {
	const body = new URLSearchParams({
		client_id: env.DISCORD_APPLICATION_ID,
		client_secret: env.DISCORD_CLIENT_SECRET,
		grant_type: "authorization_code",
		code,
		redirect_uri: redirectUri,
	});
	const res = await fetch("https://discord.com/api/v10/oauth2/token", {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body,
	});
	if (!res.ok) {
		console.error("oauth exchange failed", res.status, await res.text());
		return null;
	}
	return (await res.json()) as {
		access_token: string;
		refresh_token?: string;
		expires_in: number;
	};
}

export async function fetchOAuthUserId(
	accessToken: string,
): Promise<string | null> {
	const res = await fetch("https://discord.com/api/v10/users/@me", {
		headers: { Authorization: `Bearer ${accessToken}` },
	});
	if (!res.ok) return null;
	const data = (await res.json()) as { id: string };
	return data.id;
}
