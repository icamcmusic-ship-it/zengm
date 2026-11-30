// Not a real test: a headless spectator league (all AI teams, new-league defaults) that scores each season's awards with the
// defaults from before the awards audit ("old"), with the first audit version ("v2": MVP_FORMULA_V2, DEF_FORMULA_V2 and its Perimeter
// Defense twin with 2 x trkDef, All-League "gfc") and with the current ones ("new"), on the same simulated seasons, and logs what
// docs/audit-awards.md ("Applied") reports. Skipped unless AWARDS_AUDIT is set:
//
//   AWARDS_AUDIT=1 AWARDS_AUDIT_SEASONS=6 AWARDS_AUDIT_SEED=1 AWARDS_AUDIT_OUT=/path/out.jsonl \
//     node_modules/.bin/vitest run --project basketball src/worker/core/awards/awardsAudit.script.test.ts
import "fake-indexeddb/auto";
// @ts-expect-error node types are not in the web tsconfig, but tests run in node
import fs from "node:fs";
import { describe, test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import {
	DEF_FORMULA_V1,
	DEF_FORMULA_V2,
	MIN_GP_FRAC,
	MIP_FORMULA_V1,
	MVP_FORMULA_V1,
	MVP_FORMULA_V2,
	ROY_FORMULA_V1,
	defaultGameAttributes,
} from "../../../common/defaultGameAttributes.ts";
import {
	DEFAULT_COY_FORMULA_V1,
	DEFAULT_EOY_FORMULA_V1,
} from "../../../common/coachExecAwards.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { draft, freeAgents, game, league, phase, season } from "../index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers } from "../../util/index.ts";
import { idb } from "../../db/index.ts";
import { processAwards } from "./processAwards.ts";
import {
	PERIMETER_DEFENSE_FORMULA_V1,
	PERIMETER_DEFENSE_FORMULA_V2,
	perimeterDefenseFormula,
} from "./perimeterDefense.ts";
import { TRACKING_FORMULA_TERMS } from "./trackingAwards.ts";
import { getCoyCandidates, getEoyCandidates } from "./coachExecAwards.ts";

const env = (globalThis as any).process.env;
const SEASONS = Number(env.AWARDS_AUDIT_SEASONS ?? 6);
const SEED = Number(env.AWARDS_AUDIT_SEED ?? 1);
const log = (tag: string, o: unknown) => {
	const line = `${tag} ${JSON.stringify(o)}`;
	console.log(line);
	if (env.AWARDS_AUDIT_OUT) {
		fs.appendFileSync(env.AWARDS_AUDIT_OUT, `${line}\n`);
	}
};

// The awards as a league scored them before the audit (formulas kept apart from the stock ones with " + 0")
const oldAwards = () =>
	g.get("awards").map((a: any) => {
		const b = { ...a };
		if (a.shortName === "MVP" || a.shortName === "ALL") {
			b.formula = `${MVP_FORMULA_V1} + ${TRACKING_FORMULA_TERMS.mvp} + 0`;
			b.minGpFrac = 0;
			if (a.shortName === "ALL") {
				b.teamSelection = "none";
			}
		} else if (a.shortName === "DPOY" || a.shortName === "DEF") {
			const base =
				perimeterDefenseFormula(a) !== undefined
					? PERIMETER_DEFENSE_FORMULA_V1
					: DEF_FORMULA_V1;
			b.formula = `${base} + 1 * seasonFraction * trkDef + 0`;
			b.minGpFrac = 0;
		} else if (a.shortName === "ROY" || a.shortName === "ALR") {
			b.formula = `${ROY_FORMULA_V1} + 0`;
		} else if (a.shortName === "MIP") {
			b.formula = `${MIP_FORMULA_V1} + 0`;
		}
		return b;
	});

// The first audit version (MVP/All-League, DPOY/All-Defensive; ROY and MIP are unchanged since). Its trkDef is the current one
const v2Awards = () =>
	g.get("awards").map((a: any) => {
		const b = { ...a };
		if (a.shortName === "MVP" || a.shortName === "ALL") {
			b.formula = `${MVP_FORMULA_V2} + ${TRACKING_FORMULA_TERMS.mvp} + 0`;
			b.minGpFrac = MIN_GP_FRAC;
			if (a.shortName === "ALL") {
				b.teamSelection = "gfc";
			}
		} else if (a.shortName === "DPOY" || a.shortName === "DEF") {
			const base =
				perimeterDefenseFormula(a) !== undefined
					? PERIMETER_DEFENSE_FORMULA_V2
					: DEF_FORMULA_V2;
			b.formula = `${base} + 2 * seasonFraction * trkDef + 0`;
			b.minGpFrac = MIN_GP_FRAC;
		}
		return b;
	});

const EXTRA = [
	"gp",
	"min",
	"ws",
	"ws48",
	"bpm",
	"dbpm",
	"vorp",
	"dws",
	"pts",
	"per",
	"blk",
	"stl",
	"drb",
	"ewa",
	"trkDef",
	"trkImpact",
	"ast",
	"trb",
	"usgp",
	"obpm",
	"ows",
	"chg",
	"dDiff",
	"dPoss",
	"dfgVsX",
	"rimVsX",
	"rimDfga",
	"dfga",
	"onOffDrtg",
	"rimDeter",
	"con36",
];

const score = async (which: "old" | "v2" | "new", s: number) => {
	const awards = (
		which === "old"
			? oldAwards()
			: which === "v2"
				? v2Awards()
				: g.get("awards")
	).filter((a: any) => a.statRange === undefined);
	const { realizedAwards, players } = await processAwards({
		awards,
		extraStatRanges: [],
		extraStats: EXTRA,
		numPlayersPerIndividualAward: 5,
		season: s,
		statOverridesByMatchup: undefined,
	});
	const out: Record<string, number[] | number[][]> = {};
	for (const a of realizedAwards.flat()) {
		out[a.shortName] =
			a.numTeams === undefined
				? (a.winner as any[]).map((w) => w.pid).filter((x) => x !== undefined)
				: (a.winner as any[][]).map((t) => t.map((w) => w.pid));
	}
	return { out, players };
};

describe.skipIf(!env.AWARDS_AUDIT)("awards audit", () => {
	test("seasons", { timeout: 6 * 60 * 60 * 1000 }, async () => {
		Math.random = makeSeededRandom(SEED);
		const settings: any = getDefaultSettings();
		settings.spectator = true;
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
				lid: 0,
				name: `awardsAudit${SEED}`,
				setLeagueCreationStatus: () => {},
				settings,
				shuffleRosters: false,
				startingSeasonFromInput: "2025",
				teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
				tid: 0,
			},
		);
		await league.loadGameAttributes();

		for (let i = 0; i < SEASONS; i++) {
			const s = g.get("season");
			await phase.newPhase(PHASE.REGULAR_SEASON, {});
			const total = await season.getDaysLeftSchedule();
			// Award races at 60% and 85% of the schedule
			for (const frac of [0.6, 0.85]) {
				const target = Math.round(total * (1 - frac));
				const left = await season.getDaysLeftSchedule();
				if (left > target) {
					await game.play(left - target, {});
				}
				const races: any = { season: s, frac };
				for (const which of ["old", "v2", "new"] as const) {
					races[which] = (await score(which, s)).out;
				}
				log("RACE", races);
			}
			while ((await season.getDaysLeftSchedule()) > 0) {
				await game.play(await season.getDaysLeftSchedule(), {});
			}

			const final: any = { season: s };
			let players: any[] = [];
			for (const which of ["old", "v2", "new"] as const) {
				const r = await score(which, s);
				final[which] = r.out;
				if (which === "new") {
					players = r.players;
				}
			}
			log("AWARDS", final);
			// Raw defensive ratings, to check the defense metrics against (ratings composite defense: hgt, stre, spd, jmp/2, 2 diq)
			const rawRatings = new Map<number, any>();
			for (const p of await idb.cache.players.getAll()) {
				const r = p.ratings.findLast((row: any) => row.season === s);
				if (r) {
					rawRatings.set(p.pid, r);
				}
			}
			log("PLAYERS", {
				season: s,
				rows: players
					.filter((p) => p.currentStats.regularSeason)
					.map((p) => {
						const c = p.currentStats.regularSeason;
						const prev = p.stats.findLast(
							(r: any) => r.season === s - 1 && r.playoffs === false,
						);
						const pick = (r: any) =>
							Object.fromEntries(
								EXTRA.map((k) => [
									k,
									typeof r[k] === "number" ? +r[k].toFixed(3) : null,
								]),
							);
						const rt =
							p.ratings.findLast((r: any) => r.season === s) ?? last(p.ratings);
						return {
							pid: p.pid,
							pos: p.pos,
							ovr: (rt as any)?.ovr,
							...(() => {
								const r = rawRatings.get(p.pid);
								return r
									? {
											diq: r.diq,
											hgt: r.hgt,
											defR: +(
												(r.hgt + r.stre + r.spd + 0.5 * r.jmp + 2 * r.diq) /
												5.5
											).toFixed(1),
										}
									: {};
							})(),
							tid: c.tid,
							teamGp: c.teamGp,
							winp: +c.winp.toFixed(3),
							draftYear: p.draft.year,
							cur: pick(c),
							prev: prev ? pick(prev) : null,
						};
					}),
			});

			while (
				g.get("phase") === PHASE.REGULAR_SEASON ||
				g.get("phase") === PHASE.AFTER_TRADE_DEADLINE ||
				g.get("phase") === PHASE.PLAYOFFS
			) {
				await game.play(
					g.get("phase") === PHASE.PLAYOFFS
						? 100
						: await season.getDaysLeftSchedule(),
					{},
				);
			}
			// Coach/Executive of the Year, after the playoffs, old and new default formulas
			const ce: any = { season: s };
			for (const [kind, fn, v1] of [
				["coy", getCoyCandidates, DEFAULT_COY_FORMULA_V1],
				["eoy", getEoyCandidates, DEFAULT_EOY_FORMULA_V1],
			] as const) {
				const oldC = (await fn(s, { formula: v1 })).candidates;
				const newC = (await fn(s)).candidates;
				ce[kind] = {
					old: oldC
						.slice(0, 3)
						.map((c: any) => [c.tid, c.vars.playoffRoundsWon]),
					new: newC
						.slice(0, 3)
						.map((c: any) => [c.tid, c.vars.playoffRoundsWon]),
				};
			}
			log("COACHEXEC", ce);

			await phase.newPhase(PHASE.DRAFT, {});
			await draft.runPicks({ type: "untilEnd" }, {});
			await phase.newPhase(PHASE.RESIGN_PLAYERS, {});
			await phase.newPhase(PHASE.FREE_AGENCY, {});
			let day = 0;
			while (g.get("phase") === PHASE.FREE_AGENCY) {
				await freeAgents.play(1, {});
				day++;
				if (day > 40) {
					throw new Error("stuck");
				}
			}
		}
	});
});
