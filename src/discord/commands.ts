export const SLASH_COMMANDS = [
	{
		name: "guess",
		description: "Guess today's canceled trip count",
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
		description: "Live canceled trip count so far today",
	},
] as const;
