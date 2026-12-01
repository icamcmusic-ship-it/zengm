// Not a real test: measurement of draft-year college lines by ACTUAL draft slot (docs/native-features.md, College stats round 4).
// Creates seeded new leagues (defaults, so every class gets its stats), runs the AI draft of the current class and prints lines
// by slot. Skipped unless COLSTATS_DRAFT is set:
//   COLSTATS_DRAFT=1 [COLSTATS_DRAFT_SEEDS=3] node_modules/.bin/vitest run --project basketball --disableConsoleIntercept \
//     src/worker/core/draft/colstatsDraftees.script.test.ts
import "fake-indexeddb/auto";
import { test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { isOverseasLeague } from "../../../common/collegeStats/overseas.ts";
import { draft, league } from "../index.ts";
import { idb } from "../../db/index.ts";
import { g, helpers } from "../../util/index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";

const env = (globalThis as any).process.env;
const q = (xs: number[], p: number) => {
	const s = [...xs].sort((a, b) => a - b);
	return s.length > 0
		? s[Math.min(s.length - 1, Math.floor(p * s.length))]!
		: Number.NaN;
};

test.skipIf(!env.COLSTATS_DRAFT)(
	"college lines by draft slot",
	async () => {
		const seeds = Number(env.COLSTATS_DRAFT_SEEDS ?? 3);
		const rows: any[] = [];
		for (let seed = 1; seed <= seeds; seed++) {
			Math.random = makeSeededRandom(seed);
			await league.createStream({}, {
				confs: last(defaultGameAttributes.confs).value,
				divs: last(defaultGameAttributes.divs).value,
				fromFile: {
					gameAttributes: undefined,
					hasRookieContracts: true,
					maxGid: undefined,
					startingSeason: undefined,
					teams: undefined,
					version: LEAGUE_DATABASE_VERSION,
				},
				getLeagueOptions: undefined,
				keptKeys: new Set(),
				lid: 200 + seed,
				name: "colstats",
				setLeagueCreationStatus: () => {},
				settings: getDefaultSettings(),
				shuffleRosters: false,
				startingSeasonFromInput: "2025",
				teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
				tid: 0,
			} as any);
			await league.loadGameAttributes();
			const season = g.get("season");
			g.setWithoutSavingToDB("phase", PHASE.DRAFT);
			await draft.genOrder(false);
			g.setWithoutSavingToDB("spectator", true);
			await draft.runPicks({ type: "untilEnd" });
			g.setWithoutSavingToDB("spectator", false);
			const numTeams = g.get("numActiveTeams");
			const all = (await idb.cache.players.getAll()).filter(
				(p) => p.draft.year === season,
			);
			const vr = new Map(
				[...all]
					.sort((a, b) => b.value - a.value)
					.map((p, i) => [p.pid, i + 1]),
			);
			for (const p of all) {
				const row = p.stats.findLast((s: any) => s.season === season) as any;
				if (!row || !row.gp) {
					continue;
				}
				const overall =
					p.draft.round > 0
						? (p.draft.round - 1) * numTeams + p.draft.pick
						: 999;
				const gp = row.gp;
				const tsa = row.fga + 0.44 * row.fta;
				const r = p.ratings.at(-1)!;
				rows.push({
					seed,
					overall,
					vr: vr.get(p.pid),
					os: isOverseasLeague(row.teamName),
					ppg: row.pts / gp,
					mpg: row.min / gp,
					usg: row.usgp ?? Number.NaN,
					ts: tsa > 0 ? row.pts / (2 * tsa) : Number.NaN,
					age: season - p.born.year,
					cls: (p as any).preDraftCareer?.years?.at(-1)?.cls,
					ovr: r.ovr,
					pot: r.pot,
					pos: r.pos,
					team: row.teamName,
					n: all.length,
				});
			}
		}
		const buckets: [string, (o: number) => boolean][] = [
			["1-10", (o) => o <= 10],
			["11-30", (o) => o > 10 && o <= 30],
			["31-45", (o) => o > 30 && o <= 45],
			["46-60", (o) => o > 45 && o <= 60],
			["undrafted", (o) => o > 60],
		];
		for (const os of [false, true]) {
			console.log(os ? "OVERSEAS" : "NCAA");
			for (const [name, f] of buckets) {
				const set = rows.filter((x) => x.os === os && f(x.overall));
				const ppg = set.map((x) => x.ppg);
				console.log(
					name.padEnd(10),
					`n=${set.length}`,
					`ppg ${q(ppg, 0.1).toFixed(1)}/${q(ppg, 0.5).toFixed(1)}/${q(ppg, 0.9).toFixed(1)}`,
					`mpg ${q(
						set.map((x) => x.mpg),
						0.5,
					).toFixed(1)}`,
					`usg ${q(
						set.map((x) => x.usg),
						0.5,
					).toFixed(1)}`,
					`ts ${q(
						set.map((x) => x.ts),
						0.5,
					).toFixed(3)}`,
					`dbl ${((100 * set.filter((x) => x.ppg >= 10).length) / set.length).toFixed(0)}%`,
					`bad ${((100 * set.filter((x) => x.ppg < 8 || x.mpg < 20).length) / set.length).toFixed(0)}%`,
				);
			}
		}
	},
	1_800_000,
);
