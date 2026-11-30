// @ts-nocheck
/* eslint-disable */
// audit L1 2061: the contradiction lint (common/archetypes/v2/lint.ts) on generated leagues over several seasons, read as
// the game reads them: a new league (new-league defaults: Expanded Ratings, Sub-Ratings, traits), labels stored with
// stickiness (storeArchetype, last season's label passed on), players developed a year between seasons. Prints the label
// distribution of each season, how many labels were kept from last season, and every contradiction.
//   RUN_ARCH_LINT=out.json ARCH_LINT_SEEDS=1,2 ARCH_LINT_SEASONS=4 npx vitest --run --project basketball \
//     src/worker/core/player/archetypeLint.script.test.ts
import "fake-indexeddb/auto";
import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PLAYER } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { league, player } from "../index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers } from "../../util/index.ts";
import {
	archetypeTraits,
	getLeagueNorms,
	ratingsForArchetype,
	storeArchetype,
} from "./archetype.ts";
import { archetypeById } from "../../../common/archetypes/index.ts";
import { labelContradictions } from "../../../common/archetypes/v2/lint.ts";
import { currentEntry } from "../../../common/archetypes/helpers.ts";

const OUT = process.env.RUN_ARCH_LINT;
const SEEDS = (process.env.ARCH_LINT_SEEDS ?? "1").split(",").map(Number);
const SEASONS = Number(process.env.ARCH_LINT_SEASONS ?? 4);

test.skipIf(!OUT)(
	"archetype contradiction lint over seasons",
	async () => {
		const report = [];
		for (const seed of SEEDS) {
			Math.random = makeSeededRandom(seed);
			await league.createStream(
				{},
				{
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
					lid: 100 + seed,
					name: `lint ${seed}`,
					setLeagueCreationStatus: () => {},
					settings: getDefaultSettings() as any,
					shuffleRosters: false,
					startingSeasonFromInput: "2025",
					teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
					tid: 0,
				},
			);
			await league.loadGameAttributes();
			for (let s = 0; s < SEASONS; s++) {
				const players = await idb.cache.players.indexGetAll("playersByTid", [
					PLAYER.FREE_AGENT,
					Infinity,
				]);
				if (s > 0) {
					g.setWithoutSavingToDB("season", g.get("season") + 1);
					for (const p of players) {
						player.addRatingsRow(p);
						await player.develop(p, 1);
						await player.updateValues(p);
					}
				}
				const norms = await getLeagueNorms(true);
				const counts = {};
				let kept = 0;
				const bad = [];
				for (const p of players) {
					storeArchetype(p, norms);
					const e = currentEntry(p.archetypes);
					const name = e ? archetypeById(e.id)?.name : undefined;
					if (!name) continue;
					counts[name] = (counts[name] ?? 0) + 1;
					if (e.why?.variant === "kept from last season") kept++;
					const row = last(p.ratings);
					const probs = labelContradictions({
						name,
						r: ratingsForArchetype(p),
						pos: row.pos,
						rq: norms.nq,
						shownTraits: archetypeTraits(p, row.season),
					});
					if (probs.length > 0) {
						bad.push(
							`${name} [${e.id} | ${e.why?.variant ?? ""}] (${row.pos}, ovr ${row.ovr}): ${probs.join("; ")}`,
						);
					}
				}
				const n = Object.values(counts).reduce((a, b) => a + b, 0);
				const top = Object.entries(counts)
					.sort((a, b) => b[1] - a[1])
					.slice(0, 15);
				report.push({
					seed,
					season: s,
					n,
					distinct: Object.keys(counts).length,
					kept,
					bad: bad.length,
					badEx: bad.slice(0, 15),
					top,
					counts,
				});
				console.log(
					seed,
					s,
					n,
					"distinct",
					Object.keys(counts).length,
					"kept",
					kept,
					"lint",
					bad.length,
					bad.slice(0, 8),
				);
			}
		}
		writeFileSync(OUT, JSON.stringify(report, null, 1));
	},
	3_000_000,
);
