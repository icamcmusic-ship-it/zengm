// @ts-nocheck (diagnostic script)
/* eslint-disable no-undef */
// Coaching audit L1 and A1 (docs/audit-coaching.md): A/B tests of lineup rules on the same rosters. Each pair of rosters plays both ways
// (rule B on team 0 against rule A on team 1, then swapped, same seeds), so the rosters cancel and what is left is the rule.
// - LINEUP_AB=closers: closing lineups scored by fit (spacing, rim protection, ball handler, opponent size) against value only
// - LINEUP_AB=starters: three starter rules against each other (pure top 5 by value, the auto sort's findStarters rule, the fit score)
// Run with LINEUP_AB=closers npx vitest --run --silent=false <this file> (LINEUP_AB_LEAGUES, LINEUP_AB_GAMES)
import { test } from "vitest";
import GameSim from "./index.ts";
import loadTeams from "../game/loadTeams.ts";
import { g } from "../../util/index.ts";
import { idb } from "../../db/index.ts";
import { genTeams, withSeededRandom } from "./simLiveGameForTests.ts";
import { genLeague } from "./coachSystemsMetrics.ts";
import { range } from "../../../common/utils.ts";
import { findStarters } from "../team/rosterAutoSort.basketball.ts";
import { LINEUP_FIT, pickClosers } from "./rotationPlanner.ts";

// LINEUP_AB_FIT='{"spacing":25}': other fit weights (tuning)
if (process.env.LINEUP_AB_FIT) {
	Object.assign(LINEUP_FIT, JSON.parse(process.env.LINEUP_AB_FIT));
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs) => {
	const m = mean(xs);
	return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};

const SETTINGS = {
	realisticPossessions: true,
	simFixes: true,
	positionalComposites: true,
	realisticRotations: true,
	expandedRatings: true,
	playerTraits: true,
};

const fitOf = (p) => {
	const c = p.compositeRating;
	return {
		three: c.shootingThreePointer ?? 0,
		rim: 0.5 * (c.blocking ?? 0) + 0.5 * (c.defenseInterior ?? c.defense ?? 0),
		handle: 0.5 * (c.dribbling ?? 0) + 0.5 * (c.passing ?? 0),
	};
};

// Starter rules: reorder t.player (the first 5 start), the rest by value
export const STARTER_RULES = {
	top5: (players) => players,
	autoSort: (players) => {
		const idx = findStarters(players.map((p) => p.pos));
		return [
			...idx.map((i) => players[i]),
			...players.filter((_, i) => !idx.includes(i)),
		];
	},
	fit: (players) => {
		const healthy = players.filter((p) => !p.injured);
		const picked = pickClosers(
			healthy.map((p) => ({
				pos: p.pos,
				valueNoPot: p.valueNoPot,
				fit: fitOf(p),
				p,
			})),
			5,
			{ oppSmall: false },
		);
		const starters = [...picked].map((x) => x.p);
		return [...starters, ...players.filter((p) => !starters.includes(p))];
	},
};

const RULES = {
	closers: {
		A: (t) => {
			t.lineupFit = false;
		},
		B: (t) => {
			t.lineupFit = true;
		},
	},
};
for (const [a, b] of [
	["autoSort", "top5"],
	["autoSort", "fit"],
	["top5", "fit"],
]) {
	const apply = (name) => (t) => {
		t.lineupFit = false;
		const sorted = t.player.toSorted(
			(x, y) =>
				Number(x.injured) - Number(y.injured) || y.valueNoPot - x.valueNoPot,
		);
		t.player = STARTER_RULES[name](sorted);
	};
	RULES[`${b} vs ${a}`] = { A: apply(a), B: apply(b) };
}

test.skipIf(!process.env.LINEUP_AB)(
	"lineup rule A/B on the same rosters",
	async () => {
		const which = process.env.LINEUP_AB;
		const numLeagues = Number(process.env.LINEUP_AB_LEAGUES ?? 2);
		const games = Number(process.env.LINEUP_AB_GAMES ?? 40);
		const names = Object.keys(RULES).filter((n) =>
			which === "closers" ? n === "closers" : n !== "closers",
		);
		for (const name of names) {
			const rule = RULES[name];
			const margins = [];
			const wins = [];
			let close = 0;
			for (const L of range(numLeagues)) {
				const league = await genLeague({
					numPairs: 15,
					seed: 700 + L,
					settings: SETTINGS,
				});
				for (let pair = 0; pair * 2 < league.length; pair++) {
					let m = 0;
					let w = 0;
					for (const bSide of [0, 1]) {
						await withSeededRandom((L * 1000 + pair) * 7919 + 17, async () => {
							await genTeams();
							for (const p of await idb.cache.players.getAll()) {
								await idb.cache.players.delete(p.pid);
							}
							for (const tid of [0, 1]) {
								for (const p of league[pair * 2 + tid].players) {
									await idb.cache.players.put(structuredClone(p));
								}
							}
							g.setWithoutSavingToDB("storePlayByPlay", false);
							for (const [key, value] of Object.entries(SETTINGS)) {
								g.setWithoutSavingToDB(key, value);
							}
							for (const i of range(games)) {
								const teams = await loadTeams([0, 1], {});
								rule.B(teams[bSide]);
								rule.A(teams[1 - bSide]);
								const home = i % 2;
								const result = new GameSim({
									gid: i,
									teams: [teams[home], teams[1 - home]],
									baseInjuryRate: 0,
									doPlayByPlay: false,
									homeCourtFactor: 1,
									allStarGame: false,
									neutralSite: false,
								}).run();
								const b = result.team.find((t) => t.id === bSide).stat.pts;
								const a = result.team.find((t) => t.id !== bSide).stat.pts;
								m += b - a;
								w += b > a ? 1 : 0;
								close += Math.abs(b - a) <= 5 ? 1 : 0;
							}
						});
					}
					margins.push(m / (2 * games));
					wins.push(w / (2 * games) - 0.5);
				}
			}
			const n = margins.length;
			console.log(
				`${name} (B vs A): margin ${mean(margins).toFixed(3)} pts/game (SE ${(sd(margins) / Math.sqrt(n)).toFixed(3)}), ` +
					`wins ${(82 * mean(wins)).toFixed(2)} per 82 above .500 (SE ${((82 * sd(wins)) / Math.sqrt(n)).toFixed(2)}), ` +
					`${n} roster pairs x ${2 * games} games, ${close} games within 5`,
			);
		}
	},
	3_600_000,
);
