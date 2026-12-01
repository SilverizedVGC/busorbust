import { defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "busorbust-web",
		compatibilityDate: "2026-11-22",
		workersDev: true,
	},
});
