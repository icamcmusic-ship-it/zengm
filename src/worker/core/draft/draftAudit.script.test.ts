// Not a real test: audit measurement (docs/audit-draft.md). Creates seeded leagues, runs the lottery and a full AI draft,
// checks invariants and prints timing, class shape (age, value spread) and contract numbers. Skipped unless DRAFT_AUDIT is set:
//   DRAFT_AUDIT=1 [DRAFT_AUDIT_SEEDS=4] node_modules/.bin/vitest run --project basketball --disableConsoleIntercept \
//     src/worker/core/draft/draftAudit.script.test.ts
import "fake-indexeddb/auto";
import { test } from "vitest";
import {
	LEAGUE_DATABASE_VERSION,
	PHASE,
	PLAYER,
} from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { draft, league } from "../index.ts";
import { idb } from "../../db/index.ts";
import { g, helpers } from "../../util/index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { getContractSummary } from "../contract/index.ts";
import { afterNewPhase as combineAfterNewPhase } from "../draftCombine/index.ts";
import {
	afterNewPhase as outletsAfterNewPhase,
	getClassBoards,
} from "../draftOutlets/index.ts";

const env = (globalThis as any).process.env;

test.skipIf(!env.DRAFT_AUDIT)(
	"draft audit",
	async () => {
		const seeds = Number(env.DRAFT_AUDIT_SEEDS ?? 4);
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
				lid: 100 + seed,
				name: "draft audit",
				setLeagueCreationStatus: () => {},
				settings: getDefaultSettings(),
				shuffleRosters: false,
				startingSeasonFromInput: "2025",
				teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
				tid: 0,
			} as any);
			await league.loadGameAttributes();
			const season = g.get("season");
			g.setWithoutSavingToDB("phase", PHASE.DRAFT_LOTTERY);
			let t0 = performance.now();
			await combineAfterNewPhase(PHASE.DRAFT_LOTTERY);
			await outletsAfterNewPhase(PHASE.DRAFT);
			const tPre = performance.now() - t0;
			g.setWithoutSavingToDB("phase", PHASE.DRAFT);
			const pool = (
				await idb.cache.players.indexGetAll("playersByDraftYearRetiredYear", [
					[season],
					[season, Infinity],
				])
			).filter((p) => p.draft.year === season);
			const valueRank = new Map(
				[...pool]
					.sort((a, b) => b.value - a.value)
					.map((p, i) => [p.pid, i + 1]),
			);
			const ages = pool.map((p) => season - p.born.year);
			const vals = pool.map((p) => p.value).sort((a, b) => b - a);
			const pots = pool.map((p) => p.ratings.at(-1)!.pot).sort((a, b) => b - a);
			const consensus = (await getClassBoards(season))?.consensus;
			const picksBefore = (await idb.cache.draftPicks.getAll()).filter(
				(dp) => dp.season === season,
			).length;
			t0 = performance.now();
			await draft.genOrder(false);
			const tOrder = performance.now() - t0;
			g.setWithoutSavingToDB("spectator", true);
			t0 = performance.now();
			await draft.runPicks({ type: "untilEnd" });
			const tPicks = performance.now() - t0;
			g.setWithoutSavingToDB("spectator", false);
			const numTeams = g.get("numActiveTeams");
			const all = await idb.cache.players.getAll();
			const drafted = all
				.filter((p) => p.draft.year === season && p.draft.round > 0)
				.sort(
					(a, b) =>
						(a.draft.round - b.draft.round) * 1000 +
						a.draft.pick -
						b.draft.pick,
				);
			const problems: string[] = [];
			const slots = new Set<string>();
			for (const p of drafted) {
				const k = `${p.draft.round}-${p.draft.pick}`;
				if (slots.has(k)) {
					problems.push(`dup slot ${k}`);
				}
				slots.add(k);
				if (p.tid !== p.draft.tid) {
					problems.push(
						`tid ${p.tid} != draft.tid ${p.draft.tid} pid ${p.pid}`,
					);
				}
				const c = getContractSummary(p);
				if (!c || !c.rookie || !(c.amount > 0) || c.exp <= season) {
					problems.push(
						`contract ${p.pid} tid ${p.tid} ${JSON.stringify(c)} demand ${JSON.stringify((p as any).contractDemand)}`,
					);
				}
			}
			const picksAfter = await idb.cache.draftPicks.getAll();
			const leftPicks = picksAfter.filter((dp) => dp.season === season);
			const future = picksAfter.filter(
				(dp) => typeof dp.season === "number" && dp.season > season,
			);
			const undrafted = pool.length - drafted.length;
			const sal = drafted.map((p) => getContractSummary(p)?.amount);
			const exps = drafted.map(
				(p) => (getContractSummary(p)?.exp ?? NaN) - season,
			);
			// Slides: value top-5 drafted outside top 10; value rank of each top-10 pick
			let slides = 0;
			let maxReach = 0;
			for (const p of drafted) {
				const overall = (p.draft.round - 1) * numTeams + p.draft.pick;
				const r = valueRank.get(p.pid)!;
				if (r <= 5 && overall > 10) {
					slides++;
				}
				if (overall <= 30) {
					maxReach = Math.max(maxReach, r - overall);
				}
			}
			const top10Ranks = drafted
				.slice(0, 10)
				.map((p) => valueRank.get(p.pid))
				.join(",");
			const undraftedBest = Math.min(
				...pool
					.filter((p) => !drafted.some((d) => d.pid === p.pid))
					.map((p) => valueRank.get(p.pid)!),
			);
			// Consensus (outlets) deviation in round 1, top-10 consensus sliding past 12, top-10 picks that are 8+ consensus reaches
			let devSum = 0;
			let devN = 0;
			let consSlides = 0;
			let consReaches = 0;
			for (const p of drafted) {
				const overall = (p.draft.round - 1) * numTeams + p.draft.pick;
				const c = consensus?.get(p.pid)?.rank;
				if (c === undefined) {
					continue;
				}
				if (overall <= numTeams) {
					devSum += Math.abs(overall - c);
					devN++;
				}
				if (c <= 10 && overall > 12) {
					consSlides++;
				}
				if (overall <= 10 && c - overall >= 8) {
					consReaches++;
				}
			}
			// The same against true value (how far the AI strays from the truth)
			let valDevSum = 0;
			let valSlides = 0;
			let valReaches = 0;
			for (const p of drafted) {
				const overall = (p.draft.round - 1) * numTeams + p.draft.pick;
				const r = valueRank.get(p.pid)!;
				if (overall <= numTeams) {
					valDevSum += Math.abs(overall - r);
				}
				if (r <= 10 && overall > 12) {
					valSlides++;
				}
				if (overall <= 10 && r - overall >= 8) {
					valReaches++;
				}
			}
			const stashed = all.filter(
				(p) => p.draft.year === season && p.tid === PLAYER.STASHED,
			).length;
			const undraftedPool = pool.filter(
				(p) => !drafted.some((d) => d.pid === p.pid),
			);
			const undraftedTop = undraftedPool
				.map((p) => p.value)
				.sort((a, b) => b - a)
				.slice(0, 5)
				.map((v) => v.toFixed(1))
				.join(",");
			const salTable = [1, 5, 10, 14, 20, 25, 30, 31, 45, 60]
				.map((k) => `#${k} ${sal[k - 1] ?? "-"}`)
				.join(" ");
			console.log(
				`DRAFT_AUDIT2 seed ${seed}: stashed ${stashed} (R1 ${all.filter((p) => p.draft.year === season && p.tid === PLAYER.STASHED && p.draft.round === 1).length}); ` +
					`R1 mean |pick-consensus| ${(devSum / Math.max(1, devN)).toFixed(2)} (n ${devN}); top-10 consensus past 12: ${consSlides}; top-10 picks reaching 8+: ${consReaches} | ` +
					`vs value: R1 mean |pick-value rank| ${(valDevSum / numTeams).toFixed(2)}; top-10 value past 12: ${valSlides}; top-10 picks reaching 8+: ${valReaches} | ` +
					`salaries ${salTable} (min ${g.get("minContract")}) | R1 exp years ${exps[0]} R2 ${exps[numTeams]} | ` +
					`undrafted ${undraftedPool.length}, top values ${undraftedTop}`,
			);
			console.log(
				`DRAFT_AUDIT seed ${seed}: pool ${pool.length} (age<=19 ${ages.filter((a) => a <= 19).length}, 20-21 ${ages.filter((a) => a >= 20 && a <= 21).length}, 22+ ${ages.filter((a) => a >= 22).length}) ` +
					`value #1 ${vals[0]?.toFixed(1)} #5 ${vals[4]?.toFixed(1)} #30 ${vals[29]?.toFixed(1)} #60 ${vals[59]?.toFixed(1)}; pot #1 ${pots[0]} #10 ${pots[9]} #30 ${pots[29]} | ` +
					`drafted ${drafted.length}/${picksBefore} picks, undrafted ${undrafted} (best undrafted value rank ${undraftedBest}), leftover picks ${leftPicks.length}, future picks ${future.length} | ` +
					`top-10 picks' value ranks ${top10Ranks}; top-5 value sliding past 10: ${slides}; max R1 reach ${maxReach} | ` +
					`salary #1 ${sal[0]} #30 ${sal[29]} #31 ${sal[30]} #60 ${sal.at(-1)}; years R1 ${exps[0]} R2 ${exps.at(-1)} | ` +
					`ms combine+outlets ${tPre.toFixed(0)} genOrder ${tOrder.toFixed(0)} runPicks ${tPicks.toFixed(0)} (${(tPicks / Math.max(1, drafted.length)).toFixed(0)}/pick) | problems ${problems.length} ${problems
						.filter((x) => !x.startsWith("contract"))
						.slice(0, 5)
						.join("; ")}`,
			);
		}
	},
	3_600_000,
);
