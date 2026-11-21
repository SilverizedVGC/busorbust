import { DEFAULT_AGENCY, FINALIZE_CRON, SCAN_CRON } from "./constants.ts";
import { finalizeDay } from "./finalize.ts";
import { scanCanceledTrips } from "./gtfs.ts";
import { handleHttp } from "./http.ts";

export default {
	async fetch(request, env, _ctx) {
		return handleHttp(request, env);
	},

	async scheduled(controller, env, ctx) {
		if (controller.cron === SCAN_CRON) {
			ctx.waitUntil(
				scanCanceledTrips(env, DEFAULT_AGENCY)
					.then((r) =>
						console.log(
							`scan: found ${r.found} total ${r.total} delta ${r.delta}`,
						),
					)
					.catch((err) => console.error("scan failed", err)),
			);
			return;
		}

		if (controller.cron === FINALIZE_CRON) {
			ctx.waitUntil(
				finalizeDay(env, DEFAULT_AGENCY)
					.then((r) =>
						console.log(
							`finalize ${r.serviceDate}: ${r.cancelCount} cancels, ${r.winners.length} winners`,
						),
					)
					.catch((err) => console.error("finalize failed", err)),
			);
		}
	},
} satisfies ExportedHandler<Env>;
