// League development report (basketball): how much players developed this season, and why, by team and by age (progression audit
// feature, docs/audit-progression.md). Reads the development breakdown each player's ratings row already stores (devParts.ts), so it costs
// no simulation.
import { idb } from "../db/index.ts";
import { getActiveSeasonSelector } from "../db/merged/players.ts";
import { g } from "../util/index.ts";
import { defineView } from "../util/defineView.ts";
import { validateSeasonOnly } from "../util/processInputs.ts";
import { ratingsAt } from "../core/player/ratingsAt.ts";
import type { DevParts } from "../../common/types.basketball.ts";

export const DEV_REPORT_PARTS = [
	"base",
	"coach",
	"mentor",
	"traits",
	"minutes",
	"aging",
	"injury",
] as const satisfies readonly (keyof DevParts)[];

type Part = (typeof DEV_REPORT_PARTS)[number];

export type DevReportRow = {
	key: string;
	label: string;
	tid?: number;
	n: number;
	// Mean ovr change per player and its parts
	total: number;
	parts: Record<Part, number>;
};

const AGE_GROUPS: [string, number, number][] = [
	["22 and under", 0, 22],
	["23-25", 23, 25],
	["26-28", 26, 28],
	["29-31", 29, 31],
	["32-34", 32, 34],
	["35 and over", 35, Infinity],
];

const emptyAcc = () => ({
	n: 0,
	total: 0,
	parts: Object.fromEntries(DEV_REPORT_PARTS.map((k) => [k, 0])) as Record<
		Part,
		number
	>,
});
type Acc = ReturnType<typeof emptyAcc>;

const add = (acc: Acc, d: DevParts) => {
	acc.n += 1;
	for (const key of DEV_REPORT_PARTS) {
		const x = d[key] ?? 0;
		acc.parts[key] += x;
		acc.total += x;
	}
};

const finish = (key: string, label: string, acc: Acc, tid?: number) => {
	const r = (x: number) => Math.round((10 * x) / Math.max(1, acc.n)) / 10;
	return {
		key,
		label,
		tid,
		n: acc.n,
		total: r(acc.total),
		parts: Object.fromEntries(
			DEV_REPORT_PARTS.map((k) => [k, r(acc.parts[k])]),
		) as Record<Part, number>,
	} satisfies DevReportRow;
};

export default defineView({
	id: "developmentReport",
	processInputs: validateSeasonOnly,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (__SPORT !== "basketball") {
			return {
				errorMessage: "The development report is only in Basketball GM.",
			};
		}
		if (g.get("challengeNoRatings")) {
			return {
				errorMessage:
					"The development report shows ratings changes, which are hidden in this league (No Visible Ratings).",
			};
		}
		if (
			!updateEvents.has("firstRun") &&
			!updateEvents.has("newPhase") &&
			!(
				inputs.season === g.get("season") && updateEvents.has("playerMovement")
			) &&
			inputs.season === prevInputs?.season
		) {
			return;
		}
		const season = inputs.season;
		const players = await idb.merged.players.getAll(
			getActiveSeasonSelector(season),
		);
		const byTeam = new Map<number, Acc>();
		const byAge = AGE_GROUPS.map(() => emptyAcc());
		const league = emptyAcc();
		for (const p of players) {
			const row = ratingsAt(p, season) as { devParts?: DevParts } | undefined;
			const d = row?.devParts;
			if (!d) {
				continue;
			}
			// His team that season: the last regular season stats row, or his current team for this season before any games
			const statRow = (p.stats ?? []).findLast(
				(s) => s.season === season && !s.playoffs,
			);
			const tid =
				statRow?.tid ?? (season === g.get("season") ? p.tid : undefined);
			add(league, d);
			const age = season - p.born.year;
			const ageIndex = AGE_GROUPS.findIndex(
				([, lo, hi]) => age >= lo && age <= hi,
			);
			if (ageIndex >= 0) {
				add(byAge[ageIndex]!, d);
			}
			if (tid !== undefined && tid >= 0) {
				let acc = byTeam.get(tid);
				if (!acc) {
					acc = emptyAcc();
					byTeam.set(tid, acc);
				}
				add(acc, d);
			}
		}

		const teamInfoCache = g.get("teamInfoCache");
		const teams = [...byTeam.entries()]
			.map(([tid, acc]) =>
				finish(
					String(tid),
					teamInfoCache[tid]
						? `${teamInfoCache[tid].region} ${teamInfoCache[tid].name}`
						: String(tid),
					acc,
					tid,
				),
			)
			.sort((a, b) => b.total - a.total);
		const ages = AGE_GROUPS.map(([label], i) =>
			finish(label, label, byAge[i]!),
		);

		return {
			season,
			userTid: g.get("userTid"),
			league: finish("league", "League", league),
			teams,
			ages,
		};
	},
});
