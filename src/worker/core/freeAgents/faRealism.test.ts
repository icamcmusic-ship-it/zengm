// Realistic Free Agency (featureFaRealism): the rules (agents, contract length by age, tiered max and supermax, Bird rights, cap
// holds, two-way contracts) and the offers-based AI signings, in a small generated league.
import { assert, beforeEach, describe, test } from "vitest";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { DEFAULT_LEVEL } from "../../../common/budgetLevels.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import {
	getAcceptShare,
	getAgentStyleForPid,
	getBirdTierFromSeasons,
	maxYearsForAge,
} from "../../../common/faRealism.ts";
import type { Player } from "../../../common/types.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/index.ts";
import { g, helpers } from "../../util/index.ts";
import { draft, player, team } from "../index.ts";
import { getContractDemand } from "../contract/index.ts";
import {
	capYearsForAge,
	getBirdLimit,
	getMaxTierInfo,
	getPlayerMaxContract,
	getSeasonsWithTeam,
	hasSupermaxHonors,
} from "./faRealism.ts";
import { offersAutoSign } from "./offers.ts";
import normalizeContractDemands from "./normalizeContractDemands.ts";
import { getCapHolds, renounce, setCapHold } from "./rfa.ts";
import { convertTwoWay, signTwoWay } from "./twoWay.ts";
import moodInfo from "../player/moodInfo.ts";

const NUM_TEAMS = 30;

const mulberry32 = (seed: number) => () => {
	seed |= 0;
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const statsRow = (season: number, tid: number) =>
	({ season, tid, playoffs: false, gp: 70 }) as any;

const setupLeague = async (phase: any = PHASE.FREE_AGENCY) => {
	resetG();
	g.setWithoutSavingToDB("featureFaRealism", true);
	g.setWithoutSavingToDB("phase", phase);
	g.setWithoutSavingToDB("daysLeft", 30);
	const rand = mulberry32(7);
	const teams = helpers
		.getTeamsDefault()
		.slice(0, NUM_TEAMS)
		.map((t) => team.generate(t));
	g.setWithoutSavingToDB("numTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("numActiveTeams", NUM_TEAMS);
	await resetCache({ teams });

	const players: Player[] = [];
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		const rosterSize = 11 + Math.floor(rand() * 3);
		for (let i = 0; i < rosterSize; i++) {
			players.push(
				player.generate(
					tid,
					22 + Math.floor(rand() * 11),
					2015,
					true,
					DEFAULT_LEVEL,
				) as Player,
			);
		}
	}
	for (let i = 0; i < 120; i++) {
		players.push(
			player.generate(
				PLAYER.FREE_AGENT,
				21 + Math.floor(rand() * 14),
				2015,
				true,
				DEFAULT_LEVEL,
			) as Player,
		);
	}
	for (const [i, p] of players.entries()) {
		p.pid = i;
		await player.develop(p, 0);
		await player.updateValues(p);
		p.contractDemand = player.genContract(p);
	}
	await resetCache({ players: players as any, teams });

	// Payrolls 75-110% of the cap
	const salaryCap = g.get("salaryCap");
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
		const target = (0.75 + 0.35 * rand()) * salaryCap;
		const payroll = roster.reduce(
			(sum, p) => sum + getCurrentContract(p)!.amounts[0]!,
			0,
		);
		for (const p of roster) {
			delete p.contractDemand;
			const contract = getCurrentContract(p)!;
			contract.amounts = contract.amounts.map((amount) =>
				helpers.roundContract(
					helpers.bound(
						(amount * target) / payroll,
						g.get("minContract"),
						g.get("maxContract"),
					),
				),
			);
			await idb.cache.players.put(p);
		}
	}
	for (const p of await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	)) {
		player.addToFreeAgents(p, {});
		await idb.cache.players.put(p);
	}
	await normalizeContractDemands({ type: "freeAgentsOnly" });
};

describe("rules", () => {
	test("agent styles: about 25% hard-liners, 50% balanced, 25% quick closers", () => {
		const counts = { hardliner: 0, balanced: 0, quickClose: 0 };
		for (let pid = 0; pid < 4000; pid++) {
			counts[getAgentStyleForPid(pid)] += 1;
		}
		assert.closeTo(counts.hardliner / 4000, 0.25, 0.04);
		assert.closeTo(counts.balanced / 4000, 0.5, 0.04);
		assert.closeTo(counts.quickClose / 4000, 0.25, 0.04);
	});

	test("acceptance falls with days on the market, to a floor", () => {
		assert.strictEqual(getAcceptShare("hardliner", 0), 1);
		assert.isBelow(
			getAcceptShare("balanced", 10),
			getAcceptShare("balanced", 0),
		);
		assert.strictEqual(getAcceptShare("quickClose", 1000), 0.8);
	});

	test("contract length by age: no 5-year deal at 30+, 1 year at 36+", () => {
		assert.strictEqual(maxYearsForAge(25), 5);
		assert.strictEqual(maxYearsForAge(30), 4);
		assert.strictEqual(maxYearsForAge(33), 3);
		assert.strictEqual(maxYearsForAge(35), 2);
		assert.strictEqual(maxYearsForAge(37), 1);
	});

	test("Bird tiers by seasons with the team", () => {
		assert.strictEqual(getBirdTierFromSeasons(0), "non");
		assert.strictEqual(getBirdTierFromSeasons(1), "non");
		assert.strictEqual(getBirdTierFromSeasons(2), "early");
		assert.strictEqual(getBirdTierFromSeasons(3), "full");
	});
});

describe("league rules", () => {
	beforeEach(async () => {
		await setupLeague();
	});

	test("capYearsForAge only with the setting on", () => {
		const p = { born: { year: g.get("season") - 37, loc: "" } };
		assert.strictEqual(capYearsForAge(p, 5), 1);
		g.setWithoutSavingToDB("featureFaRealism", false);
		assert.strictEqual(capYearsForAge(p, 5), 5);
	});

	test("tiered max by service, supermax with honors for his own team", async () => {
		const p = (await idb.cache.players.indexGetAll("playersByTid", 1))[0]!;
		const maxContract = g.get("maxContract");
		p.stats = [];
		p.awards = [];
		p.draft.year = g.get("season") - 8;
		p.born.year = g.get("season") - 28;
		g.setWithoutSavingToDB("startingSeason", g.get("season") - 10);
		assert.strictEqual(
			getPlayerMaxContract(p),
			helpers.roundContract(0.75 * maxContract),
		);
		p.stats = Array.from({ length: 8 }, (_, i) =>
			statsRow(g.get("season") - 8 + i, 1),
		);
		assert.strictEqual(getMaxTierInfo(p, false).tier, 1);
		p.awards = [{ season: g.get("season"), type: "First Team All-League" }];
		assert.isTrue(hasSupermaxHonors(p));
		assert.strictEqual(getPlayerMaxContract(p, true), maxContract);
		assert.strictEqual(
			getPlayerMaxContract(p, false),
			helpers.roundContract(0.9 * maxContract),
		);
	});

	test("Bird limits", () => {
		const minContract = g.get("minContract");
		assert.strictEqual(getBirdLimit("full", 5000, 40000), 40000);
		assert.strictEqual(getBirdLimit("early", 10000, 40000), 17500);
		assert.strictEqual(getBirdLimit("non", 10000, 40000), 12000);
		assert.strictEqual(
			getBirdLimit("non", minContract, 40000),
			helpers.roundContract(1.2 * minContract),
		);
	});

	test("seasons with the team: trades keep them", async () => {
		const p = (await idb.cache.players.indexGetAll("playersByTid", 2))[0]!;
		const season = g.get("season");
		p.transactions = [
			{
				season: season - 4,
				phase: PHASE.DRAFT,
				tid: 5,
				type: "draft",
				pickNum: 3,
			},
			{
				season: season - 1,
				phase: PHASE.REGULAR_SEASON,
				tid: 2,
				type: "trade",
				fromTid: 5,
			},
		];
		assert.strictEqual(getSeasonsWithTeam(p, 2), 4);
		p.transactions.push({
			season: season - 1,
			phase: PHASE.FREE_AGENCY,
			tid: 2,
			type: "freeAgent",
		});
		assert.strictEqual(getSeasonsWithTeam(p, 2), 1);
	});

	test("a negative contract amount is signed as the minimum", async () => {
		const p = (
			await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT)
		)[0]!;
		await player.sign(
			p,
			3,
			{ amount: -5000, exp: g.get("season") + 1 },
			PHASE.FREE_AGENCY,
		);
		assert.strictEqual(getCurrentContract(p)!.amounts[0], g.get("minContract"));
	});

	test("rookie scale is never negative, even with odd settings", () => {
		for (const [rounds, autoRounds, percent] of [
			[2, 1, 25],
			[1, 3, 0],
			[3, 1, 500],
			[1, 1, -10],
		] as const) {
			g.setWithoutSavingToDB("numDraftRounds", rounds);
			g.setWithoutSavingToDB("draftPickAutoContractRounds", autoRounds);
			g.setWithoutSavingToDB("draftPickAutoContractPercent", percent);
			for (const amount of draft.getRookieSalaries()) {
				assert.isAtLeast(amount, g.get("minContract"));
			}
		}
	});
});

describe("free agency", () => {
	beforeEach(async () => {
		await setupLeague();
	});

	test("demands: no deal longer than his age allows, none above his max", async () => {
		const season = g.get("season");
		for (const p of await idb.cache.players.indexGetAll(
			"playersByTid",
			PLAYER.FREE_AGENT,
		)) {
			const demand = getContractDemand(p);
			const years = demand.exp - season;
			assert.isAtMost(years, Math.max(1, maxYearsForAge(season - p.born.year)));
			assert.isAtMost(demand.amount, getPlayerMaxContract(p));
		}
	});

	test("offers: signings fit under the cap (or are minimum deals or use an exception), several a day, offers kept on the rest", async () => {
		const salaryCap = g.get("salaryCap");
		const minContract = g.get("minContract");
		const before = new Map<number, number>();
		for (let tid = 0; tid < NUM_TEAMS; tid++) {
			before.set(tid, await team.getPayroll(tid));
		}
		let signed = 0;
		for (let day = 0; day < 5; day++) {
			await offersAutoSign();
			g.setWithoutSavingToDB("daysLeft", g.get("daysLeft") - 1);
			for (const p of await idb.cache.players.indexGetAll(
				"playersByTid",
				PLAYER.FREE_AGENT,
			)) {
				p.numDaysFreeAgent += 1;
			}
		}
		for (let tid = 1; tid < NUM_TEAMS; tid++) {
			for (const p of await idb.cache.players.indexGetAll(
				"playersByTid",
				tid,
			)) {
				const contract = getCurrentContract(p)!;
				if (
					!contract.twoWay &&
					p.transactions?.some((t) => t.type === "freeAgent")
				) {
					signed += 1;
					assert.isAtMost(contract.amounts[0]!, getPlayerMaxContract(p));
					assert.isAtLeast(contract.amounts[0]!, minContract);
					if (contract.amounts[0]! > minContract && !contract.exception) {
						// cap space
						assert.isAtMost(before.get(tid)!, salaryCap);
					}
				}
			}
		}
		assert.isAbove(signed, 5);
		const withOffers = (
			await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT)
		).filter((p) => (p.faOffers ?? []).length > 0);
		for (const p of withOffers) {
			for (const offer of p.faOffers!) {
				assert.isAtLeast(offer.mult, 0.5);
				assert.isAtLeast(offer.amount, minContract);
			}
		}
	});

	test("the user must beat the best competing offer", async () => {
		const p = (
			await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT)
		).find(
			// (below half the max, so a better competing offer can still raise his ask: a max player can't be bid higher)
			(p) =>
				getContractDemand(p).amount > 3 * g.get("minContract") &&
				getContractDemand(p).amount < 0.5 * g.get("maxContract"),
		)!;
		const base = (await moodInfo(p, 0)).contractAmount;
		p.faOffers = [
			{ tid: 5, amount: base * 2, exp: g.get("season") + 2, mult: 1, day: 1 },
		];
		const withOffer = (await moodInfo(p, 0)).contractAmount;
		assert.isAbove(withOffer, base);
		delete p.faOffers;
	});
});

describe("cap holds and two-way contracts", () => {
	beforeEach(async () => {
		await setupLeague(PHASE.RESIGN_PLAYERS);
	});

	test("a cap hold counts in the user's payroll until renounced", async () => {
		const p = (await idb.cache.players.indexGetAll("playersByTid", 0))[0]!;
		setCapHold(p, 0);
		player.addToFreeAgents(p, {});
		await idb.cache.players.put(p);
		const holds = await getCapHolds(0);
		assert.strictEqual(holds.length, 1);
		assert.isAbove(holds[0]!.amount, 0);
		const payrollWithHold = await team.getPayroll(0);
		await renounce(p.pid);
		assert.strictEqual((await getCapHolds(0)).length, 0);
		assert.strictEqual(
			await team.getPayroll(0),
			payrollWithHold - holds[0]!.amount,
		);
	});

	test("two-way: off the cap and the roster count, then converted", async () => {
		g.setWithoutSavingToDB("phase", PHASE.FREE_AGENCY);
		const season = g.get("season");
		const p = (
			await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT)
		).find((p) => season - p.born.year <= 25)!;
		p.stats = [];
		const payrollBefore = await team.getPayroll(4);
		const error = await signTwoWay(p, 4);
		assert.isUndefined(error);
		assert.strictEqual(p.tid, 4);
		assert.isDefined(p.twoWay);
		assert.isTrue(getCurrentContract(p)!.twoWay);
		assert.strictEqual(await team.getPayroll(4), payrollBefore);
		assert.isUndefined(await convertTwoWay(p.pid));
		const p2 = (await idb.cache.players.get(p.pid))!;
		assert.isUndefined(p2.twoWay);
		assert.isAtLeast(getCurrentContract(p2)!.amounts[0]!, g.get("minContract"));
		assert.isAbove(await team.getPayroll(4), payrollBefore);
	});
});
