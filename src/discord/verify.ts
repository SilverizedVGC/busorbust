export async function verifyDiscordRequest(
	request: Request,
	publicKeyHex: string,
): Promise<{ valid: boolean; body: string }> {
	const body = await request.text();
	const signature = request.headers.get("X-Signature-Ed25519");
	const timestamp = request.headers.get("X-Signature-Timestamp");
	if (!signature || !timestamp) {
		return { valid: false, body };
	}

	const key = await crypto.subtle.importKey(
		"raw",
		hexToBytes(publicKeyHex),
		{ name: "Ed25519" },
		false,
		["verify"],
	);

	const valid = await crypto.subtle.verify(
		"Ed25519",
		key,
		hexToBytes(signature),
		new TextEncoder().encode(timestamp + body),
	);

	return { valid, body };
}

function hexToBytes(hex: string): Uint8Array {
	if (hex.length % 2 !== 0) throw new Error("invalid hex");
	const out = new Uint8Array(hex.length / 2);
	for (let i = 0; i < out.length; i++) {
		out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	}
	return out;
}
