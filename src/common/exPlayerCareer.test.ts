import { describe, expect, test } from "vitest";
import {
	coachChance,
	coachDelay,
	exPlayerCareer,
	exPlayerRole,
	exPlayerStyleLean,
	gmCandidateChance,
	GM_BASE_CHANCE,
	HOMETOWN_FACTOR,
	isGreatExPlayer,
	startsAsHead,
} from "./exPlayerCareer.ts";
import { ALL_COACH_ROLES } from "./staff.ts";

const makePlayer = ({
	seasons = 10,
	tid = 3,
	min = 2000,
	pos = "SF",
	oiq = 55,
	diq = 55,
	tp = 50,
	allStars = 0,
	hof = false,
	moodTraits = [] as string[],
}) => ({
	pid: 1,
	born: { year: 1990 },
	retiredYear: 1990 + 22 + seasons,
	hof: hof ? (1 as const) : undefined,
	awards: Array.from({ length: allStars }, (_, i) => ({
		season: 2015 + i,
		type: "All-Star",
	})),
	ratings: [{ oiq, diq, tp, spd: 50, pos }],
	stats: Array.from({ length: seasons }, (_, i) => ({
		season: 2012 + i,
		tid,
		playoffs: false,
		min,
		per: 15,
	})),
	moodTraits,
});

describe("exPlayerCareer", () => {
	test("counts productive seasons by team", () => {
		const c = exPlayerCareer(makePlayer({ seasons: 11 }))!;
		expect(c.proSeasons).toBe(11);
		expect(c.productive[3]).toBe(11);
		const bench = exPlayerCareer(makePlayer({ seasons: 11, min: 300 }))!;
		expect(bench.productive[3]).toBeUndefined();
	});

	test("not retired: no career", () => {
		expect(
			exPlayerCareer({ ...makePlayer({}), retiredYear: undefined }),
		).toBeUndefined();
	});

	test("coach chance: short careers out, IQ and point guards up", () => {
		expect(coachChance(exPlayerCareer(makePlayer({ seasons: 2 }))!)).toBe(0);
		const base = coachChance(exPlayerCareer(makePlayer({}))!);
		const smart = coachChance(
			exPlayerCareer(makePlayer({ oiq: 75, diq: 75 }))!,
		);
		const pg = coachChance(exPlayerCareer(makePlayer({ pos: "PG" }))!);
		expect(smart).toBeGreaterThan(base);
		expect(pg).toBeGreaterThan(base);
		expect(smart).toBeLessThanOrEqual(0.35);
	});

	test("delay 0-5, most within two years", () => {
		const d = Array.from({ length: 100 }, (_, i) => coachDelay(i / 100));
		expect(Math.min(...d)).toBe(0);
		expect(Math.max(...d)).toBe(5);
		expect(d.filter((x) => x <= 2).length).toBeGreaterThan(60);
	});

	test("role leans on his game, never head from exPlayerRole", () => {
		const shooter = exPlayerCareer(makePlayer({ tp: 85 }))!;
		const counts: Record<string, number> = {};
		for (let i = 0; i < 100; i++) {
			const r = exPlayerRole(shooter, ALL_COACH_ROLES, i / 100);
			counts[r] = (counts[r] ?? 0) + 1;
		}
		expect(counts.head).toBeUndefined();
		expect(counts.shoot).toBeGreaterThan(counts.sc ?? 0);
		expect(exPlayerStyleLean(shooter).threes).toBeGreaterThan(0.5);
	});

	test("only stars start as head coaches", () => {
		expect(startsAsHead(exPlayerCareer(makePlayer({}))!, 0)).toBe(false);
		expect(
			startsAsHead(
				exPlayerCareer(makePlayer({ allStars: 5, oiq: 70, diq: 65 }))!,
				0.1,
			),
		).toBe(true);
	});

	test("GM: great players only, hometown lean", () => {
		expect(isGreatExPlayer(exPlayerCareer(makePlayer({}))!)).toBe(false);
		const star = exPlayerCareer(makePlayer({ allStars: 3 }))!;
		expect(isGreatExPlayer(star)).toBe(true);
		expect(gmCandidateChance(star, 7)).toBeCloseTo(GM_BASE_CHANCE);
		expect(gmCandidateChance(star, 3)).toBeCloseTo(
			GM_BASE_CHANCE * HOMETOWN_FACTOR,
		);
		const shortStint = exPlayerCareer(makePlayer({ allStars: 3, seasons: 9 }))!;
		expect(gmCandidateChance(shortStint, 3)).toBeCloseTo(GM_BASE_CHANCE);
	});
});
