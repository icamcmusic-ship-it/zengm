// Bugs found in the January 2027 code sweep: signings, undo, offer sheets, two-way extensions and the fantasy draft
import { assert, beforeEach, describe, test } from "vitest";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import type { Phase, Player } from "../../../common/types.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/index.ts";
import { g, helpers } from "../../util/index.ts";
import { getExtensionIneligibleReason } from "../contract/extension.ts";
import { isBuyoutPlayer } from "../freeAgents/buyouts.ts";
import { signOffer, type FaOffer } from "../freeAgents/offers.ts";
import { aiMatches } from "../freeAgents/rfa.ts";
import { contractNegotiation, player, team } from "../index.ts";
import newPhaseFantasyDraft from "../phase/newPhaseFantasyDraft.ts";
import { getSignedLockGames } from "../player/sign.ts";

const NUM_FREE_AGENTS = 40;

const setup = async (phase: Phase) => {
	resetG();
	g.setWithoutSavingToDB("featureFaRealism", true);
	g.setWithoutSavingToDB("contractOptions", true);
	g.setWithoutSavingToDB("contractExtensions", true);
	g.setWithoutSavingToDB("phase", phase);
	const season = g.get("season");
	const players = Array.from({ length: NUM_FREE_AGENTS }, () => {
		const p = player.generate(PLAYER.FREE_AGENT, 32, season - 12, true, 50);
		p.contractDemand = { amount: 10000, exp: season + 3 };
		return p;
	});
	await resetCache({
		players,
		teams: helpers
			.getTeamsDefault()
			.slice(0, 5)
			.map((t) => team.generate(t)),
	});
};

const freeAgent = async (i: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT))[i]!;

describe("signings", () => {
	beforeEach(() => setup(PHASE.FREE_AGENCY));

	test("an AI team's offer without terms is signed at the amount it offered", async () => {
		const season = g.get("season");
		const players = await idb.cache.players.indexGetAll(
			"playersByTid",
			PLAYER.FREE_AGENT,
		);
		for (const [i, p] of players.entries()) {
			await signOffer(p, {
				tid: 1 + (i % 4),
				amount: 10000,
				exp: season + 3,
			} as FaOffer);
			const contract = p.contracts.at(-1)!;
			assert.strictEqual(contract.amounts[0], 10000);
			assert.isUndefined(contract.option);
		}
	});

	test("an AI team doesn't match an offer sheet over a hard cap", async () => {
		const p = await freeAgent(0);
		const offer = { amount: 10000, exp: g.get("season") + 2 };
		assert.isTrue(await aiMatches(p, offer, 3));
		g.setWithoutSavingToDB("salaryCapType", "hard");
		assert.isTrue(await aiMatches(p, offer, 3));
		g.setWithoutSavingToDB("salaryCap", 5000);
		assert.isFalse(await aiMatches(p, offer, 3));
	});

	test("bought out players get bids from every team after the season", () => {
		const p = { buyout: { tid: 1, season: g.get("season") } } as Pick<
			Player,
			"buyout"
		>;
		assert.isFalse(isBuyoutPlayer(p));
		g.setWithoutSavingToDB("phase", PHASE.AFTER_TRADE_DEADLINE);
		assert.isTrue(isBuyoutPlayer(p));
	});
});

test("undoing a re-signing gives back the cap hold, the right to match and the offers", async () => {
	await setup(PHASE.RESIGN_PLAYERS);
	const tid = g.get("userTid");
	const season = g.get("season");
	const p = await freeAgent(0);
	p.value = 40;
	p.valueNoPot = 40;
	p.capHold = { tid, season: season + 1, amount: 15000, bird: "full" };
	p.rfa = { tid, season: season + 1, qo: 9000 };
	p.contractDemand = { amount: 1000, exp: season + 3 };
	await idb.cache.players.put(p);
	const before = helpers.deepCopy({ capHold: p.capHold, rfa: p.rfa });
	const negotiation = { pid: p.pid, tid, resigning: true };
	await idb.cache.negotiations.add(negotiation);

	const undo = await contractNegotiation.accept({
		negotiation,
		amount: 50000,
		exp: season + 3,
		dryRun: false,
	});
	assert.isFunction(undo, String(undo));
	assert.isUndefined(p.capHold);
	assert.isTrue(await (undo as () => Promise<boolean>)());

	const p2 = (await idb.cache.players.get(p.pid))!;
	assert.strictEqual(p2.tid, PLAYER.FREE_AGENT);
	assert.deepEqual({ capHold: p2.capHold, rfa: p2.rfa }, before);
	assert.notProperty(p2, "faOffers");
	assert.notProperty(p2, "signAndTrade");
});

test("the longer trade lock for a re-signing with a raise applies to the user's players and compares with his old salary", async () => {
	await setup(PHASE.RESIGN_PLAYERS);
	g.setWithoutSavingToDB("featureTradeRestrictions", true);
	const season = g.get("season");
	const resign = async (i: number, amount: number) => {
		const p = await freeAgent(i);
		p.contracts = [
			{ type: "freeAgent", start: season, amounts: [5000], payments: [] },
		];
		p.contractDemand = { amount, exp: season + 2 };
		await player.sign(
			p,
			g.get("userTid"),
			{ amount, exp: season + 2 },
			PHASE.RESIGN_PLAYERS,
		);
		return p.gamesUntilTradable;
	};
	assert.strictEqual(await resign(0, 10000), getSignedLockGames(true));
	assert.strictEqual(await resign(1, 5500), getSignedLockGames(false));
	assert.isAbove(getSignedLockGames(true), getSignedLockGames(false));
});

test("a player on a two-way contract can't be extended", async () => {
	await setup(PHASE.REGULAR_SEASON);
	const season = g.get("season");
	const p = await freeAgent(0);
	await player.sign(
		p,
		2,
		{ amount: 600, exp: season, twoWay: true },
		PHASE.REGULAR_SEASON,
	);
	p.twoWay = { tid: 2, season, games: 0 };
	assert.include(getExtensionIneligibleReason(p, 2) ?? "", "two-way");
	delete p.twoWay;
	delete getCurrentContract(p)!.twoWay;
	assert.isUndefined(getExtensionIneligibleReason(p, 2));
});

test("a fantasy draft clears pick protections and swaps, and two-way contracts", async () => {
	await setup(PHASE.PRESEASON);
	const season = g.get("season");
	const p = await freeAgent(0);
	p.twoWay = { tid: 2, season, games: 3 };
	p.capHold = { tid: 2, season, amount: 1000, bird: "full" };
	await idb.cache.players.put(p);
	await idb.cache.draftPicks.add({
		dpid: 9001,
		tid: 4,
		originalTid: 4,
		round: 1,
		pick: 0,
		season,
		swap: { tid: 2 },
	} as any);
	await idb.cache.draftPicks.add({
		dpid: 9002,
		tid: 1,
		originalTid: 3,
		round: 1,
		pick: 0,
		season,
		protection: { tid: 2, top: 5, rollover: [] },
	} as any);

	await newPhaseFantasyDraft({}, [0]);

	for (const dpid of [9001, 9002]) {
		const dp = (await idb.cache.draftPicks.get(dpid))!;
		assert.strictEqual(dp.tid, dp.originalTid);
		assert.notProperty(dp, "swap");
		assert.notProperty(dp, "protection");
	}
	const p2 = (await idb.cache.players.get(p.pid))!;
	assert.strictEqual(p2.tid, PLAYER.UNDRAFTED);
	assert.notProperty(p2, "twoWay");
	assert.notProperty(p2, "capHold");
});
