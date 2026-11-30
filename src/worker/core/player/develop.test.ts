// Invariants of player development (progression audit item 7, docs/audit-progression.md): ratings stay whole numbers in [0, 100], locked
// rows and 0-year developments don't change ratings, the same seed gives the same ratings, the per-age cache matches the live formula,
// pot >= ovr and pot = ovr from 29, pot doesn't touch the game's random stream, broken ratings are repaired, Career Aging's parts are
// balanced over the league, and Realistic Aging's targets are realized.
import { afterEach, assert, describe, test } from "vitest";
import { player } from "../index.ts";
import { g } from "../../util/index.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { DEFAULT_LEVEL } from "../../../common/budgetLevels.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { RATINGS } from "../../../common/constants.ts";
import developSeason, {
	resetAgeRowsCache,
} from "./developSeason.basketball.ts";
import { REALISTIC_AGING_TARGETS } from "./realisticAging.basketball.ts";
import { fillMissingRatings, monteCarloPot } from "./develop.ts";
import limitRating from "./limitRating.ts";
import {
	getCareerAgingDevelopment,
	injuryAthleticLoss,
	injuryRecoveryDelta,
} from "./careerAging.ts";

afterEach(() => {
	resetG();
});

const withSeed = async <T>(seed: number, fn: () => Promise<T> | T) => {
	const original = Math.random;
	Math.random = makeSeededRandom(seed);
	try {
		return await fn();
	} finally {
		Math.random = original;
	}
};

const flat = (x: number, hgt = x): any => {
	const r: any = { hgt };
	for (const key of RATINGS) {
		if (key !== "hgt") {
			r[key] = x;
		}
	}
	return r;
};

const assertValid = (r: any, label: string) => {
	for (const key of RATINGS) {
		const x = r[key];
		assert.isTrue(Number.isInteger(x), `${label} ${key}=${x} not an integer`);
		assert.isAtLeast(x, 0, `${label} ${key}`);
		assert.isAtMost(x, 100, `${label} ${key}`);
	}
};

describe("developSeason (basketball)", () => {
	for (const realistic of [false, true]) {
		test(`ratings stay integers in [0, 100] for edge inputs (realistic aging ${realistic ? "on" : "off"})`, async () => {
			resetG();
			g.setWithoutSavingToDB("realisticAging", realistic);
			await withSeed(3, () => {
				for (const start of [flat(0), flat(100), flat(50, 100), flat(1, 0)]) {
					for (const startAge of [19, 26, 34]) {
						const r = { ...start };
						for (let i = 0; i < 25; i++) {
							developSeason(r, startAge + i, DEFAULT_LEVEL);
							assertValid(r, `start ${start.stre} age ${startAge + i}`);
						}
					}
				}
			});
		});
	}

	test("the same seed gives the same ratings", async () => {
		resetG();
		g.setWithoutSavingToDB("realisticAging", true);
		const run = () =>
			withSeed(11, () => {
				const r = flat(45);
				for (let age = 20; age <= 36; age++) {
					developSeason(r, age, DEFAULT_LEVEL);
				}
				return r;
			});
		assert.deepStrictEqual(await run(), await run());
	});

	test("the per-age cache gives the same ratings as the live formula (fractional age)", async () => {
		resetG();
		g.setWithoutSavingToDB("realisticAging", true);
		for (const age of [23, 27, 31, 38, 42]) {
			resetAgeRowsCache();
			const cached = await withSeed(age, () => {
				const r = flat(50, 60);
				developSeason(r, age, DEFAULT_LEVEL);
				return r;
			});
			// A non-integer age skips the cache; the formulas only look at Math.round(age) and the age brackets
			const live = await withSeed(age, () => {
				const r = flat(50, 60);
				developSeason(r, age + 1e-9, DEFAULT_LEVEL);
				return r;
			});
			assert.deepStrictEqual(cached, live, `age ${age}`);
		}
	});

	test("Realistic Aging targets are the realized mean yearly change (stochastic rounding, no floor bias)", async () => {
		resetG();
		g.setWithoutSavingToDB("realisticAging", true);
		const n = 4000;
		for (const [key, age] of [
			["fg", 27],
			["drb", 27],
			["oiq", 24],
			["spd", 30],
			["stre", 31],
		] as const) {
			const mean = await withSeed(age * 13 + key.length, () => {
				let total = 0;
				for (let i = 0; i < n; i++) {
					const r = flat(50);
					developSeason(r, age, DEFAULT_LEVEL);
					total += r[key] - 50;
				}
				return total / n;
			});
			const target = REALISTIC_AGING_TARGETS[key].byAge[age - 19]!;
			assert.approximately(mean, target, 0.25, `${key} at ${age}`);
		}
	});
});

describe("limitRating and missing ratings", () => {
	test("NaN gives 0, not NaN", () => {
		assert.strictEqual(limitRating(NaN), 0);
		assert.strictEqual(limitRating(-3), 0);
		assert.strictEqual(limitRating(101), 100);
		assert.strictEqual(limitRating(42.9), 42);
	});

	test("a missing or broken rating is filled in and develops normally", async () => {
		resetG();
		g.setWithoutSavingToDB("season", 2020);
		await resetCache({});
		await withSeed(7, async () => {
			const p = player.generate(0, 25, 2020, true, 50);
			const r: any = p.ratings[0];
			delete r.drb;
			r.pss = NaN;
			r.tp = "x";
			player.addRatingsRow(p, DEFAULT_LEVEL);
			await player.develop(p, 1, false, DEFAULT_LEVEL);
			const last: any = p.ratings.at(-1);
			assertValid(last, "repaired");
			assert.isTrue(Number.isFinite(last.ovr));
			assert.isTrue(Number.isFinite(last.pot));
		});
		const filled = fillMissingRatings({ ...flat(60), stre: undefined } as any);
		assert.deepStrictEqual(filled, ["stre"]);
	});
});

describe("develop", () => {
	test("locked rows and 0-year developments don't change ratings", async () => {
		resetG();
		g.setWithoutSavingToDB("season", 2020);
		await resetCache({});
		await withSeed(9, async () => {
			const p = player.generate(0, 22, 2020, true, 50);
			await player.develop(p, 0);
			const before = { ...p.ratings[0] } as any;
			await player.develop(p, 0);
			for (const key of RATINGS) {
				assert.strictEqual((p.ratings[0] as any)[key], before[key], key);
			}
			(p.ratings[0] as any).locked = true;
			await player.develop(p, 3);
			for (const key of RATINGS) {
				assert.strictEqual((p.ratings[0] as any)[key], before[key], key);
			}
		});
	});

	test("pot >= ovr, pot = ovr from 29, and pot sims don't use the game's random stream", async () => {
		resetG();
		g.setWithoutSavingToDB("season", 2020);
		await resetCache({});
		await withSeed(21, async () => {
			for (const age of [19, 22, 25, 28]) {
				const p = player.generate(0, age, 2020, true, 50);
				await player.develop(p, 0);
				const r = p.ratings[0];
				assert.isAtLeast(r.pot, r.ovr, `age ${age}`);
				for (const old of [29, 33]) {
					assert.strictEqual(
						await monteCarloPot({ ratings: r, age: old }),
						r.ovr,
						`age ${old}`,
					);
				}
			}
			const p = player.generate(0, 20, 2020, true, 50);
			await player.develop(p, 0);
			const r = p.ratings[0];
			// The same ratings give the same pot, and asking for it draws nothing from Math.random
			const probe = Math.random;
			let draws = 0;
			Math.random = () => {
				draws += 1;
				return probe();
			};
			try {
				const a = await monteCarloPot({ ratings: r, age: 20 });
				const b = await monteCarloPot({ ratings: r, age: 20 });
				assert.strictEqual(a, b);
				assert.strictEqual(draws, 0);
			} finally {
				Math.random = probe;
			}
			// Range around pot for a young player
			const range: any = (r as any).potRange;
			assert.isArray(range);
			assert.isAtMost(range[0], r.pot);
			assert.isAtLeast(range[1], r.pot);
		});
	});
});

describe("Career Aging balance", () => {
	const mk = (pid: number, age: number, extra: any = {}) => ({
		pid,
		born: { year: 2020 - age },
		ratings: [
			{
				season: 2019,
				...flat(55),
				spd: 40 + (pid % 30),
				jmp: 40 + (pid % 25),
				oiq: 60,
			},
		],
		stats: [],
		injuries: [],
		...extra,
	});

	test("reinvention, past 39 and injury losses/recovery add up to zero over the league", () => {
		resetG();
		g.setWithoutSavingToDB("careerAging", true);
		const players: any[] = [];
		for (let i = 0; i < 300; i++) {
			const age = 21 + (i % 21);
			const p = mk(i, age);
			// A faded athlete for reinvention
			if (i % 5 === 0) {
				p.ratings.unshift({ ...p.ratings[0], season: 2014, spd: 80, jmp: 80 });
			}
			if (i % 7 === 0) {
				p.injuries.push({
					season: 2019,
					type: "Torn ACL",
					games: 70,
					ratingsLoss: { spd: 6, jmp: 7, endu: 4 },
				});
			}
			if (i % 11 === 0) {
				p.injuries.push({
					season: 2018,
					type: "Torn Achilles Tendon",
					games: 80,
					ratingsLoss: { spd: 8, jmp: 9, endu: 5 },
				});
			}
			players.push(p);
		}
		const dev = getCareerAgingDevelopment(players, 2020);
		const totals: Record<string, number> = {};
		for (const d of dev.values()) {
			for (const [key, x] of Object.entries(d.ratingDelta)) {
				totals[key] = (totals[key] ?? 0) + x;
			}
		}
		// What last season's injuries took, which the league gets back on average
		const lost: Record<string, number> = { spd: 0, jmp: 0, endu: 0 };
		for (const p of players) {
			for (const rec of p.injuries) {
				if (rec.season === 2019) {
					for (const [key, x] of Object.entries(rec.ratingsLoss)) {
						lost[key]! += x as number;
					}
				}
			}
		}
		for (const [key, total] of Object.entries(totals)) {
			assert.approximately(total, lost[key] ?? 0, 1e-6, key);
		}
		// Recovery: a quarter back after one season, 15% after two, none for "never the same"
		const p = mk(1, 28, {
			injuries: [
				{ season: 2019, type: "x", games: 50, ratingsLoss: { spd: 8 } },
				{ season: 2018, type: "x", games: 50, ratingsLoss: { spd: 10 } },
				{
					season: 2019,
					type: "x",
					games: 50,
					ratingsLoss: { jmp: 8 },
					neverSame: true,
				},
			],
		});
		assert.deepStrictEqual(injuryRecoveryDelta(p, 2020), { spd: 2 + 1.5 });
	});

	test("a long non-major injury takes ratings with chance games/82, a major one always", () => {
		resetG();
		let takes = 0;
		const n = 2000;
		for (let i = 0; i < n; i++) {
			const loss = injuryAthleticLoss({
				pid: i,
				type: "Sprained Ankle",
				games: 41,
				age: 28,
				season: 2020,
				n: 1,
				seed: 1,
			});
			if (loss) {
				takes += 1;
			}
			assert.isDefined(
				injuryAthleticLoss({
					pid: i,
					type: "Torn ACL",
					games: 30,
					age: 28,
					season: 2020,
					n: 1,
					seed: 1,
				}),
			);
		}
		assert.approximately(takes / n, 0.5, 0.05);
	});
});
