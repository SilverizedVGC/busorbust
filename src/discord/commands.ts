export const SLASH_COMMANDS = [
	{
		name: "guess",
		description: "Guess canceled trips (locks at 7pm PT)",
		options: [
			{
				type: 4, // INTEGER
				name: "number",
				description: "Canceled trips",
				required: true,
				min_value: 0,
			},
		],
	},
	{
		name: "setchannel",
		description: "Post the game in this channel",
		default_member_permissions: "32", // MANAGE_CHANNELS
	},
	{
		name: "stats",
		description: "Your XP and streak",
	},
	{
		name: "current",
		description: "Canceled trips so far",
	},
] as const;
