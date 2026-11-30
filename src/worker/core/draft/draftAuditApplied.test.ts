// Pure parts of the draft audit's applied items (docs/audit-draft.md "Applied"): AI fog of war, board leaks, draft grades, workout
// refusals and the mock draft's track record.
import { assert, describe, test } from "vitest";
import { aiScoutSd, fogFacts } from "./aiScouting.ts";
import { LEAK_TRUE_SHARE, pickLeaks } from "./boardLeaks.ts";
import { gradeHauls } from "./draftGrades.ts";
import { declinesWorkout } from "./workouts.ts";
import { scoreMockClass } from "./mockAccuracy.ts";
import type { ProspectFacts } from "./draftDecision.ts";

const fact = (pid: number, value: number): ProspectFacts => ({
	pid,
	value,
	age: 19,
	ovr: 45,
	pot: 60,
	pos: "SF",
	skills: [],
	valueRank: pid + 1,
});

describe("AI fog of war", () => {
	test("better scouting, smaller error", () => {
		assert.isAbove(aiScoutSd(0.18), aiScoutSd(0.41));
		assert.isAbove(aiScoutSd(0.41), aiScoutSd(0.88));
		assert.isAtLeast(aiScoutSd(1), 1);
	});

	test("each team has its own seeded read, valueRank redone on its board", () => {
		const facts = new Map(
			Array.from({ length: 60 }, (_, i) => [i, fact(i, 70 - i * 0.5)]),
		);
		const a = fogFacts({ facts, tid: 1, sd: 3, seed: "s", draftYear: 2030 });
		const a2 = fogFacts({ facts, tid: 1, sd: 3, seed: "s", draftYear: 2030 });
		const b = fogFacts({ facts, tid: 2, sd: 3, seed: "s", draftYear: 2030 });
		assert.deepEqual([...a.values()], [...a2.values()], "deterministic");
		let diffAB = 0;
		let sq = 0;
		for (let i = 0; i < 60; i++) {
			diffAB += Math.abs(a.get(i)!.value - b.get(i)!.value);
			sq += (a.get(i)!.value - facts.get(i)!.value) ** 2;
		}
		assert.isAbove(diffAB, 0, "teams disagree");
		const sd = Math.sqrt(sq / 60);
		assert.isAbove(sd, 1.8);
		assert.isBelow(sd, 5.5);
		const ranks = [...a.values()]
			.map((f) => f.valueRank)
			.sort((x, y) => x! - y!);
		assert.deepEqual(
			ranks,
			Array.from({ length: 60 }, (_, i) => i + 1),
		);
		// The class facts themselves are untouched
		assert.strictEqual(facts.get(0)!.value, 70);
	});
});

describe("board leaks", () => {
	test("about 60% true, otherwise a prospect projected near the pick", () => {
		const consensusOrder = Array.from({ length: 40 }, (_, i) => 100 + i);
		let total = 0;
		let right = 0;
		for (let season = 2000; season < 2200; season++) {
			const slots = Array.from({ length: 14 }, (_, i) => ({
				tid: i,
				overall: i + 1,
			}));
			const favorites = new Map(slots.map((s) => [s.tid, 100 + s.overall]));
			const leaks = pickLeaks({
				seed: "x",
				season,
				slots,
				favorites,
				consensusOrder,
			});
			assert.isAtMost(leaks.length, 4);
			for (const leak of leaks) {
				total += 1;
				if (leak.true) {
					right += 1;
					assert.strictEqual(leak.pid, favorites.get(leak.tid));
				} else {
					assert.notStrictEqual(leak.pid, favorites.get(leak.tid));
					const rank = consensusOrder.indexOf(leak.pid) + 1;
					assert.isAtMost(Math.abs(rank - leak.overall), 4);
				}
			}
		}
		assert.closeTo(right / total, LEAK_TRUE_SHARE, 0.06);
	});
});

describe("draft grades", () => {
	test("value picks grade higher than reaches, on a curve", () => {
		const picks = [];
		for (let tid = 0; tid < 30; tid++) {
			// Team tid reaches by (tid - 15) slots at its pick
			picks.push({ tid, overall: tid + 1, rank: tid + 1 + (tid - 15) });
		}
		const grades = gradeHauls(picks);
		assert.strictEqual(grades.get(0)!.grade, "A");
		assert.strictEqual(grades.get(29)!.grade, "F");
		const counts: Record<string, number> = {};
		for (const g of grades.values()) {
			counts[g.grade] = (counts[g.grade] ?? 0) + 1;
		}
		assert.deepEqual(counts, { A: 5, B: 7, C: 9, D: 6, F: 3 });
	});
});

describe("workouts", () => {
	test("only top prospects decline, only teams picking far below", () => {
		const base = { seed: "s", draftYear: 2030, pid: 1, tid: 2 };
		assert.isFalse(declinesWorkout({ ...base, projected: 20, bestPick: 50 }));
		assert.isFalse(declinesWorkout({ ...base, projected: 3, bestPick: 5 }));
		let declined = 0;
		for (let pid = 0; pid < 400; pid++) {
			if (declinesWorkout({ ...base, pid, projected: 3, bestPick: 25 })) {
				declined += 1;
			}
		}
		assert.closeTo(declined / 400, 0.75, 0.08);
	});
});

describe("mock draft track record", () => {
	test("exact and within 3 for the mock's top 14", () => {
		const mk = (o: number, round: number, pick: number) => ({
			mockPick: { s: 2030, o },
			draft: { year: 2030, round, pick } as any,
		});
		const row = scoreMockClass(
			[mk(1, 1, 1), mk(2, 1, 5), mk(3, 1, 10), mk(20, 1, 20), mk(4, 0, 0)],
			2030,
			30,
		)!;
		assert.strictEqual(row.scored, 4);
		assert.strictEqual(row.exact, 1);
		assert.strictEqual(row.near, 2, "within 3, exact included");
	});
});
