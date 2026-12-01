import { DEFAULT_AGENCY, FINALIZE_CRON, SCAN_CRON } from "./constants.ts";
import { maybeFinalizeDay, maybeWipeFinalizedKv } from "./finalize.ts";
import { scanCanceledTrips } from "./gtfs.ts";
import { handleHttp } from "./http.ts";

export default {
	async fetch(request, env, _ctx) {
		return handleHttp(request, env);
	},

	async scheduled(controller, env, ctx) {
		if (controller.cron === SCAN_CRON) {
			ctx.waitUntil(
				(async () => {
					const finalized = await maybeFinalizeDay(env, DEFAULT_AGENCY);
					if (finalized && !finalized.skipped) {
						console.log(
							`finalize ${finalized.serviceDate}: ${finalized.cancelCount} cancels, ${finalized.winners.length} winners`,
						);
					}

					const wiped = await maybeWipeFinalizedKv(env, DEFAULT_AGENCY);
					if (wiped) {
						console.log(
							`kv wipe ${wiped.serviceDate}: cleared ${wiped.cleared} keys`,
						);
					}

					const r = await scanCanceledTrips(env, DEFAULT_AGENCY);
					console.log(
						`scan: found ${r.found} total ${r.total} delta ${r.delta}`,
					);
				})().catch((err) => console.error("scan/finalize failed", err)),
			);
			return;
		}

		if (controller.cron === FINALIZE_CRON) {
			ctx.waitUntil(
				(async () => {
					const r = await maybeFinalizeDay(env, DEFAULT_AGENCY);
					if (!r) {
						console.log("finalize: outside 9:00–9:04 PT window");
						return;
					}
					if (r.skipped) {
						console.log(`finalize ${r.serviceDate}: already done`);
						return;
					}
					console.log(
						`finalize ${r.serviceDate}: ${r.cancelCount} cancels, ${r.winners.length} winners`,
					);
				})().catch((err) => console.error("finalize failed", err)),
			);
		}
	},
} satisfies ExportedHandler<Env>;
