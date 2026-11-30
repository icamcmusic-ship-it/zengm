// All-Star improvements (docs/allstar-ideas.md, Applied): the vote's fan totals, starter floor, coaches' rank and wild cards,
// snubs, healthy by game day, the career effects, dunk judging, the money-ball rack and the Hall of Fame story's streak
import { afterAll, assert, beforeEach, describe, test } from "vitest";
import { makeSeededRandom } from "../../../common/random.ts";
import { resetG } from "../../../test/helpers.ts";
import { g } from "../../util/index.ts";
import {
	castVotes,
	selectFromVotes,
	STARTER_FLOOR_FACTOR,
	type VoteCandidate,
} from "./vote.ts";
import { computeSnubs } from "./selectionExtras.ts";
import { ALL_STAR_HEALTHY_GAMES, healthyByGameDay } from "./weekend.ts";
import {
	allStarContractFactor,
	allStarMood,
	allStarTradeFactor,
	CAREER_EFFECTS,
} from "./careerEffects.ts";
import { getDunkScoreRaw, getJudgedScore } from "./dunkContest.ts";
import { dunkInfos } from "../../../common/dunkContest.ts";
import {
	maxThreeScore,
	threeResultScore,
} from "../../../common/threeContestScore.ts";
import { plaqueText } from "../../../common/hofStory.ts";
import type { AllStarVoteRow, AllStars } from "../../../common/types.ts";

const candidates = (n: number, cid: number, pop = 3): VoteCandidate[] =>
	Array.from({ length: n }, (_, i) => ({
		pid: cid * 1000 + i,
		tid: cid * 100 + (i % 15),
		name: `P${i}`,
		cid,
		court: i % 3 === 0 ? ("backcourt" as const) : ("frontcourt" as const),
		value: 30 - i * 0.2,
		ppg: 30 - i * 0.2,
		teamWinp: 0.3 + 0.03 * (i % 15),
		teamHype: 0.5,
		teamPop: pop,
		prevAllStars: 0,
	}));

describe("All-Star improvements", () => {
	const realRandom = Math.random;
	afterAll(() => {
		Math.random = realRandom;
	});
	beforeEach(() => {
		Math.random = makeSeededRandom(3);
		resetG();
	});

	test("fan vote totals: no round-number tie, bigger markets vote more", () => {
		const east = castVotes(candidates(60, 0), makeSeededRandom(1));
		const west = castVotes(candidates(60, 1), makeSeededRandom(2));
		const leader = (rows: AllStarVoteRow[]) =>
			Math.max(...rows.map((r) => r.fanVotes));
		assert.notStrictEqual(leader(east), 4_000_000);
		assert.notStrictEqual(leader(east), leader(west));
		const big = castVotes(candidates(60, 0, 8), makeSeededRandom(1));
		assert.isAbove(leader(big), leader(east));
		// Ranks still go with the totals' order at the top
		const top = east.toSorted((a, b) => b.fanVotes - a.fanVotes)[0]!;
		assert.strictEqual(top.fanRank, 1);
		for (const r of east) {
			assert.isNumber(r.coachRank);
		}
	});

	test("merit format: the fans don't count", () => {
		const rows = castVotes(candidates(40, 0), makeSeededRandom(1), {
			format: "merit",
		});
		for (const r of rows) {
			assert.closeTo(r.score, 0.5 * r.playerRank + 0.5 * r.mediaRank, 1e-9);
		}
	});

	test("starter floor: a fans-only favorite isn't a starter", () => {
		const rows: AllStarVoteRow[] = Array.from({ length: 30 }, (_, i) => ({
			pid: i,
			tid: i,
			name: `P${i}`,
			cid: 0,
			court: "frontcourt",
			fanVotes: 1000 - i,
			fanRank: i + 1,
			playerRank: i + 1,
			mediaRank: i + 1,
			coachRank: i + 1,
			score: i + 1,
		}));
		// pid 29: the fans' favorite by far, the players and media rank him last
		const fav = rows[29]!;
		fav.fanRank = 1;
		fav.score = 0.5;
		const picked = selectFromVotes(rows, 12, 5);
		const starters = picked.filter((r) => r.selected === "starter");
		assert.isFalse(starters.some((r) => r.pid === 29));
		assert.isAbove(29 + 1, STARTER_FLOOR_FACTOR * 5);
	});

	test("wild cards: a clearly better guard beats a frontcourt minimum", () => {
		// 6 good guards and only weak frontcourt players besides the starters
		const rows: AllStarVoteRow[] = [];
		for (let i = 0; i < 40; i++) {
			const back = i < 8;
			const rank = back ? i + 1 : i < 11 ? i + 1 : i + 30;
			rows.push({
				pid: i,
				tid: i,
				name: `P${i}`,
				cid: 0,
				court: back ? "backcourt" : "frontcourt",
				fanVotes: 1000 - i,
				fanRank: rank,
				playerRank: rank,
				mediaRank: rank,
				coachRank: rank,
				score: rank,
			});
		}
		const picked = selectFromVotes(rows, 12, 5);
		assert.strictEqual(picked.length, 12);
		// The frontcourt minimum gave way to one guard (at most one a court): 7 guards, not 6
		assert.strictEqual(picked.filter((r) => r.court === "backcourt").length, 7);
	});

	test("healthy by game day", () => {
		assert.isTrue(healthyByGameDay({ injury: { gamesRemaining: 0 } }));
		assert.isTrue(
			healthyByGameDay({ injury: { gamesRemaining: ALL_STAR_HEALTHY_GAMES } }),
		);
		assert.isFalse(
			healthyByGameDay({
				injury: { gamesRemaining: ALL_STAR_HEALTHY_GAMES + 1 },
			}),
		);
	});

	test("snubs: the best healthy players left off, per conference", () => {
		const cands = Array.from({ length: 40 }, (_, i) => ({
			pid: i,
			tid: i % 2,
			name: `P${i}`,
			injury: { gamesRemaining: i === 1 ? 10 : 0 },
			stats: { ewa: 10 - i * 0.2, ws: 5, gp: 50, pts: 20 },
		}));
		const named = new Set([0, 2, 3, 4]);
		const snubs = computeSnubs(
			cands,
			named,
			new Map([
				[0, 0],
				[1, 1],
			]),
			new Map([
				[0, 50],
				[1, 50],
			]),
			true,
		);
		// pid 1 is hurt, 0/2/3/4 picked: the first snubs are 5, 6, 7 ...
		assert.strictEqual(snubs[0]!.pid, 5);
		assert.isFalse(snubs.some((s) => s.pid === 1 || named.has(s.pid)));
		assert.isAtMost(snubs.filter((s) => s.cid === 0).length, 3);
	});

	test("career effects: bounded, and nothing with the setting off", () => {
		const season = g.get("season");
		const p = {
			pid: 1,
			awards: [0, 1, 2, 3, 4].map((i) => ({
				season: season - i,
				type: "All-Star",
			})),
			contracts: [] as any,
		};
		g.setWithoutSavingToDB("allStarCareerEffects", false);
		assert.strictEqual(allStarContractFactor(p), 1);
		assert.strictEqual(allStarTradeFactor(p), 1);
		assert.strictEqual(allStarMood(p, undefined, season), 0);
		g.setWithoutSavingToDB("allStarCareerEffects", true);
		assert.closeTo(
			allStarContractFactor(p),
			1 + CAREER_EFFECTS.contractMax,
			1e-9,
		);
		assert.closeTo(allStarTradeFactor(p), 1 + CAREER_EFFECTS.tradeMax, 1e-9);
		assert.strictEqual(
			allStarMood(p, undefined, season),
			CAREER_EFFECTS.moodSelected,
		);
		const snubbed = { pid: 2, awards: [], contracts: [] as any };
		const allStars = {
			snubs: [{ pid: 2, tid: 0, name: "", cid: 0, valueRank: 5, ppg: 25 }],
		} as unknown as AllStars;
		assert.strictEqual(
			allStarMood(snubbed, allStars, season),
			CAREER_EFFECTS.moodSnubbed,
		);
	});

	test("dunk judges: five cards of 6-10, a repeat costs points", () => {
		// A dunk in the middle of the scale (raw 35-45), so a penalty shows
		let dunk = {
			toss: "none",
			distance: "at-rim",
			move1: "none",
			move2: "none",
		};
		search: for (const toss of Object.keys(dunkInfos.toss)) {
			for (const distance of Object.keys(dunkInfos.distance)) {
				for (const move1 of Object.keys(dunkInfos.move)) {
					const d = { toss, distance, move1, move2: "none" };
					const raw = getDunkScoreRaw(d);
					if (raw >= 35 && raw <= 45) {
						dunk = d;
						break search;
					}
				}
			}
		}
		for (let i = 0; i < 50; i++) {
			const { judges, score } = getJudgedScore(dunk, 1, [], 0);
			assert.strictEqual(judges.length, 5);
			assert.isTrue(judges.every((j) => j >= 6 && j <= 10));
			assert.strictEqual(
				score,
				judges.reduce((a, b) => a + b, 0),
			);
		}
		let fresh = 0;
		let repeat = 0;
		for (let i = 0; i < 200; i++) {
			fresh += getJudgedScore(dunk, 1, [], 0).score;
			repeat += getJudgedScore(dunk, 1, [{ index: 0, attempt: dunk }], 0).score;
		}
		assert.isBelow(repeat, fresh);
	});

	test("three-point contest: money-ball rack and starry balls, 40 max", () => {
		assert.strictEqual(maxThreeScore(false), 30);
		assert.strictEqual(maxThreeScore(true), 40);
		const all = Array.from({ length: 5 }, () => [true, true, true, true, true]);
		assert.strictEqual(threeResultScore({ racks: all }), 30);
		assert.strictEqual(
			threeResultScore({ racks: all, moneyRack: 0, starry: [true, true] }),
			40,
		);
	});

	test("Hall of Fame story: a long run of All-Star selections", () => {
		const text = plaqueText({
			pid: 1,
			firstName: "A",
			lastName: "B",
			teams: [],
			titles: [],
			mvps: 0,
			finalsMvps: 0,
			allStars: 9,
			allStarStreak: 7,
			firstAllStarAge: 23,
			dpoys: 0,
			roy: false,
			career: { gp: 0, pts: 0, trb: 0, ast: 0, seasons: 12 },
		} as any);
		assert.include(text, "An All-Star 7 years running, the first time at 23.");
	});
});
