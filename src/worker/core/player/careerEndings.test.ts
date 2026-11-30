// Retirements audit (docs/audit-retirements.md, Applied): the retirement decision with its reason (young free agents leaving, 39+ free
// agents not waiting a year, money left on a contract, medical retirements, farewell seasons) and Career Endings' pure rules.
import { afterAll, afterEach, assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import { DEFAULT_LEVEL } from "../../../common/budgetLevels.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import {
	careerSummaryText,
	farewellAnnounceChance,
	isMajorRetirement,
	isNotableRetirement,
	lastDanceContractMult,
	pickPostCareer,
	postCareerChances,
} from "../../../common/careerEndings.ts";
import { mockIDBLeague, resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import player from "./index.ts";
import {
	medicalRetireProb,
	MONEY_LEFT_MAX_PROB,
	retireDecision,
} from "./shouldRetire.ts";
import {
	freeAgentYearsBeforeRetiring,
	RETIRE_AGE_SCALE,
} from "./careerAging.ts";
import { unsignedVeteranRetireChance } from "./careerEndings.ts";
import {
	getLivingRetired,
	noteRetired,
	resetLivingRetired,
	setLivingRetired,
} from "./livingRetired.ts";

const withSeed = async <T>(seed: number, fn: () => Promise<T> | T) => {
	const original = Math.random;
	Math.random = makeSeededRandom(seed);
	try {
		return await fn();
	} finally {
		Math.random = original;
	}
};

const make = (age: number, tid: number, value: number) => {
	const season = g.get("season");
	const p = player.generate(tid, age, season - 3, true, DEFAULT_LEVEL) as any;
	p.pid = Math.floor(Math.random() * 1e6);
	p.born.year = season - age;
	p.value = value;
	p.yearsFreeAgent = 0;
	p.stats = [];
	p.injuries = [];
	p.injury = { type: "Healthy", gamesRemaining: 0 };
	p.contracts = [];
	p.awards = [];
	return p;
};

beforeAll(() => {
	resetG();
	idb.league = mockIDBLeague();
});
afterAll(() => {
	// @ts-expect-error
	idb.league = undefined;
});
afterEach(() => {
	g.setWithoutSavingToDB("careerAging" as any, false as any);
	g.setWithoutSavingToDB("featureCareerEndings" as any, false as any);
});

describe("retirement decision", () => {
	test("young free agents nobody signs leave the league instead of waiting for minRetireAge", async () => {
		await resetCache({ players: [] });
		g.setWithoutSavingToDB("careerAging" as any, true as any);
		const junk = make(22, PLAYER.FREE_AGENT, 30);
		junk.yearsFreeAgent = 1;
		assert.deepEqual(await retireDecision(junk), {
			retire: true,
			reason: "overseas",
		});
		// First season unsigned: stays
		junk.yearsFreeAgent = 0;
		assert.isFalse((await retireDecision(junk)).retire);
		// A prospect with a real future stays longer
		const prospect = make(22, PLAYER.FREE_AGENT, 41);
		prospect.yearsFreeAgent = 1;
		assert.isFalse((await retireDecision(prospect)).retire);
		prospect.yearsFreeAgent = 2;
		assert.isTrue((await retireDecision(prospect)).retire);
		// Not with Career Aging off (stock rule)
		g.setWithoutSavingToDB("careerAging" as any, false as any);
		assert.isFalse((await retireDecision(junk)).retire);
	});

	test("a 39+ free agent who can't play doesn't sit out a year first", () => {
		assert.strictEqual(freeAgentYearsBeforeRetiring(40, 42), 0);
		assert.strictEqual(freeAgentYearsBeforeRetiring(40, 52), 1);
		assert.strictEqual(freeAgentYearsBeforeRetiring(35, 50), 2);
		assert.strictEqual(freeAgentYearsBeforeRetiring(30, 40), 1);
	});

	test("one age table, not two multiplied", () => {
		assert.closeTo(RETIRE_AGE_SCALE[35]!, 0.16, 1e-9);
		assert.closeTo(RETIRE_AGE_SCALE[40]!, 1.4, 1e-9);
	});

	test("a healthy player rarely walks away from real money left on his contract", async () => {
		await resetCache({ players: [] });
		g.setWithoutSavingToDB("careerAging" as any, true as any);
		const season = g.get("season");
		const vet = make(36, 0, 45);
		vet.ratings.at(-1).ovr = 40;
		// Far below his peak, which alone would retire him often
		vet.ratings.unshift({ ...vet.ratings.at(-1), ovr: 70, season: season - 5 });
		vet.contracts = [
			{
				type: "unknown",
				start: season - 1,
				amounts: [10000, 10000, 10000, 10000],
				payments: [],
			},
		];
		let n = 0;
		await withSeed(1, async () => {
			for (let i = 0; i < 1000; i++) {
				if ((await retireDecision(vet)).retire) {
					n += 1;
				}
			}
		});
		assert.isAtMost(n / 1000, MONEY_LEFT_MAX_PROB + 0.02);
		// The same player with his contract up retires much more often
		vet.contracts[0].amounts = [10000];
		vet.contracts[0].start = season;
		let m = 0;
		await withSeed(1, async () => {
			for (let i = 0; i < 1000; i++) {
				if ((await retireDecision(vet)).retire) {
					m += 1;
				}
			}
		});
		assert.isAbove(m, 4 * n);
	});

	test("medical retirement: 30+, out into next season and well below his peak", () => {
		const p = {
			injury: { type: "Torn ACL", gamesRemaining: 100 },
			ratings: [{ ovr: 65 }, { ovr: 54 }],
		} as any;
		assert.isAbove(medicalRetireProb(p, 32, 54, 82), 0);
		assert.strictEqual(medicalRetireProb(p, 28, 54, 82), 0);
		assert.strictEqual(medicalRetireProb(p, 32, 60, 82), 0);
		assert.strictEqual(
			medicalRetireProb({ ...p, injury: { gamesRemaining: 30 } }, 32, 54, 82),
			0,
		);
	});

	test("an announced final season ends in retirement (Career Endings)", async () => {
		await resetCache({ players: [] });
		const vet = make(37, 0, 60);
		vet.lastSeason = { season: g.get("season"), announced: g.get("season") };
		g.setWithoutSavingToDB("featureCareerEndings" as any, true as any);
		assert.deepEqual(await retireDecision(vet), {
			retire: true,
			reason: "farewell",
		});
		g.setWithoutSavingToDB("featureCareerEndings" as any, false as any);
		vet.ratings.at(-1).ovr = 70;
		vet.value = 70;
		const res = await withSeed(2, () => retireDecision(vet));
		assert.notStrictEqual(res.reason, "farewell");
	});
});

describe("retire() with a reason", () => {
	const withContract = () => {
		const season = g.get("season");
		const p = make(33, 0, 50);
		p.contracts = [
			{
				type: "unknown",
				start: season - 1,
				amounts: [9000, 9000, 9000, 9000],
				payments: [],
			},
		];
		return p;
	};

	test("medical retirement with the cap hit option: his team owes one more season", async () => {
		await resetCache({ players: [] });
		const season = g.get("season");
		g.setWithoutSavingToDB("featureCareerEndings" as any, true as any);
		g.setWithoutSavingToDB("careerEndingsMedicalCapHit" as any, true as any);
		const p = withContract();
		await player.retire(p, undefined, { reason: "medical" });
		const c = p.contracts[0];
		assert.strictEqual(c.start + c.amounts.length - 1, season + 1);
		assert.strictEqual(c.endedEarly.reason, "released");
		assert.strictEqual(c.endedEarly.tid, 0);
		assert.deepEqual(p.owedByTids, [0]);
		assert.strictEqual(p.retireReason, "medical");
		assert.strictEqual(p.tid, PLAYER.RETIRED);

		// Option off: the contract just ends
		g.setWithoutSavingToDB("careerEndingsMedicalCapHit" as any, false as any);
		const q = withContract();
		await player.retire(q, undefined, { reason: "medical" });
		assert.strictEqual(q.contracts[0].endedEarly.reason, "retired");
		assert.strictEqual(q.owedByTids, undefined);
	});
});

describe("Career Endings rules", () => {
	test("career line and notability", () => {
		const c = {
			name: "A B",
			age: 37,
			seasons: 15,
			allStars: 3,
			titles: 1,
			mvps: 0,
			hof: false,
		};
		assert.strictEqual(
			careerSummaryText(c),
			"after 15 seasons (age 37): 3x All-Star, 1 title",
		);
		assert.isTrue(isNotableRetirement(c));
		assert.isTrue(isMajorRetirement(c));
		assert.isFalse(
			isNotableRetirement({ ...c, seasons: 4, allStars: 0, titles: 0 }),
		);
	});

	test("farewell announcements: veterans only, likelier when declining or a star", () => {
		const base = { age: 36, ovr: 55, maxOvr: 60, allStars: 0 };
		assert.strictEqual(farewellAnnounceChance({ ...base, age: 34 }), 0);
		assert.isAbove(
			farewellAnnounceChance({ ...base, ovr: 40 }),
			farewellAnnounceChance(base),
		);
		assert.isAbove(
			farewellAnnounceChance({ ...base, allStars: 5 }),
			farewellAnnounceChance(base),
		);
		assert.isAtMost(farewellAnnounceChance({ ...base, age: 45, ovr: 20 }), 0.5);
	});

	test("post-career paths", () => {
		const base = {
			retiredYear: 2030,
			ageAtRetire: 36,
			proSeasons: 14,
			allStars: 0,
			titles: 0,
			hof: false,
			oiq: 60,
			diq: 60,
			homeTid: 3,
			homeSeasons: 12,
			loyal: true,
			fame: false,
		};
		const star = postCareerChances({ ...base, allStars: 5, hof: true });
		assert.isAbove(star.media, postCareerChances(base).media);
		assert.isAbove(postCareerChances(base).ambassador, 0);
		assert.strictEqual(
			postCareerChances({ ...base, homeSeasons: 3 }).ambassador,
			0,
		);
		assert.strictEqual(postCareerChances({ ...base, proSeasons: 2 }).media, 0);
		const pick = pickPostCareer(base, 0, 0)!;
		assert.strictEqual(pick.path, "media");
		assert.strictEqual(pick.start, 2031);
		assert.isUndefined(pickPostCareer(base, 0.999, 0));
		const amb = pickPostCareer(
			base,
			postCareerChances(base).media + 0.001,
			0.95,
		)!;
		assert.strictEqual(amb.path, "ambassador");
		assert.strictEqual(amb.tid, 3);
		assert.strictEqual(amb.start, 2033);
	});

	test("last dance: a discount for contenders only", () => {
		assert.isBelow(lastDanceContractMult(1), 1);
		assert.strictEqual(lastDanceContractMult(-1), 1);
	});

	test("unsigned veterans after free agency: 35+, more with age, less if still useful", () => {
		assert.strictEqual(unsignedVeteranRetireChance(34, 40), 0);
		assert.isAbove(
			unsignedVeteranRetireChance(38, 40),
			unsignedVeteranRetireChance(35, 40),
		);
		assert.isBelow(
			unsignedVeteranRetireChance(38, 50),
			unsignedVeteranRetireChance(38, 40),
		);
		assert.isAtMost(unsignedVeteranRetireChance(45, 40), 0.85);
	});

	test("living retired set: only once built, per league", () => {
		resetLivingRetired();
		noteRetired(5);
		// Not built yet: nothing to add to
		assert.isUndefined(getLivingRetired());
		setLivingRetired([1, 2]);
		noteRetired(5);
		assert.deepEqual([...getLivingRetired()!].sort(), [1, 2, 5]);
		resetLivingRetired();
	});
});
