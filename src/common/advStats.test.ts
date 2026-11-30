import { assert, test } from "vitest";
import {
	addAdv,
	addTeamAdv,
	ADV,
	ADV_LEN,
	advHeadline,
	advOfHeadline,
	advStat,
	defenseOfGame,
	MATCHUP_LOG_KEEP,
	mergeMatchupLog,
	seasonAdv,
	sumAdvH,
	LINEUPS_KEEP,
	LINEUPS_MAX,
	newAdv,
	playTypeProfile,
	ptIndex,
	PT_INDEX,
	PT_POSS,
	PT_PTS,
	pruneLineups,
	sumAdv,
} from "./advStats.ts";

test("player records add up element by element, older shorter layouts too", () => {
	const a = newAdv();
	a[ADV.dfga2] = 10;
	a[ADV.dfgm2] = 4;
	const b = newAdv().slice(0, ADV_LEN - 5);
	b[ADV.dfga2] = 10;
	b[ADV.dfgm2] = 6;
	addAdv(a, b);
	assert.strictEqual(advStat(a, "dfgp"), 50);
	assert.isUndefined(advStat(undefined, "dfgp"));
	assert.isUndefined(sumAdv([{}, {}]));
	assert.strictEqual(sumAdv([{ adv: a }, { adv: a }])![ADV.dfga2], 40);
});

test("play-type profile", () => {
	const a = newAdv();
	a[ptIndex(PT_INDEX.spot, PT_POSS)] = 30;
	a[ptIndex(PT_INDEX.spot, PT_PTS)] = 33;
	a[ptIndex(PT_INDEX.iso, PT_POSS)] = 10;
	a[ptIndex(PT_INDEX.iso, PT_PTS)] = 8;
	const profile = playTypeProfile(a)!;
	assert.strictEqual(profile.poss, 40);
	const spot = profile.types.find((t) => t.key === "spot")!;
	assert.strictEqual(spot.freq, 75);
	assert.closeTo(spot.ppp!, 1.1, 1e-9);
	assert.isUndefined(playTypeProfile(newAdv()));
});

test("lineups merge by their players and are pruned to the most used", () => {
	const season = { t: [1, 2], lu: [] as number[][] };
	addTeamAdv(
		season,
		{ t: [1, 1], lu: [[1, 2, 3, 4, 5, 600, 10, 8, 12, 12]] },
		5,
	);
	addTeamAdv(
		season,
		{
			t: [1, 1],
			lu: [
				[1, 2, 3, 4, 5, 60, 2, 1, 1, 1],
				[1, 2, 3, 4, 6, 30, 1, 0, 1, 1],
			],
		},
		5,
	);
	assert.deepStrictEqual(season.t, [3, 4]);
	assert.strictEqual(season.lu.length, 2);
	assert.deepStrictEqual(season.lu[0], [1, 2, 3, 4, 5, 660, 12, 9, 13, 13]);
	const many = Array.from({ length: LINEUPS_MAX + 1 }, (_, i) => [
		i,
		1000 + i,
		2000 + i,
		3000 + i,
		4000 + i,
		i,
		0,
		0,
		0,
		0,
	]);
	addTeamAdv(season, { t: [], lu: many }, 5);
	assert.strictEqual(season.lu.length, LINEUPS_KEEP);
	assert.strictEqual(season.lu[0]![5], 660);
	assert.strictEqual(pruneLineups(season.lu, 5, 3).length, 3);
});

test("defense audit: a folded season keeps its headline, and summed careers compare rim deterrence only where it was expected", () => {
	const a = newAdv();
	a[ADV.dfga2] = 300;
	a[ADV.dfgm2] = 150;
	a[ADV.chg] = 7;
	const h = advHeadline(a);
	assert.strictEqual(advStat(advOfHeadline(h), "dfgp"), 50);
	assert.strictEqual(advStat(advOfHeadline(h), "chg"), 7);
	assert.isUndefined(advOfHeadline(undefined));
	assert.strictEqual(seasonAdv({ advH: h })![ADV.dfga2], 300);
	assert.strictEqual(
		advOfHeadline(sumAdvH([{ advH: h }, { advH: h }]))![ADV.dfga2],
		600,
	);

	// A row from before oppRimExp (short layout) and a newer one: only the newer part is compared with its expectation
	const old = newAdv().slice(0, ADV.oppRimExp);
	old[ADV.oppRimOn] = 500;
	old[ADV.possAgainst] = 1000;
	old[ADV.tmOppRim] = 900;
	old[ADV.tmPossAgainst] = 2000;
	const cur = newAdv();
	cur[ADV.oppRimOn] = 300;
	cur[ADV.oppRimExp] = 330;
	cur[ADV.possAgainst] = 1000;
	const sum = sumAdv([{ adv: old }, { adv: cur }])!;
	assert.closeTo(advStat(sum, "rimDeter")!, -3, 1e-9);
});

test("defense audit: matchup logs merge and prune, and a game's defense line", () => {
	const a: Record<number, number[]> = {};
	for (let pid = 0; pid < 30; pid++) {
		a[pid] = [pid, 1, 0, 2];
	}
	const merged = mergeMatchupLog(undefined, a)!;
	assert.strictEqual(Object.keys(merged).length, MATCHUP_LOG_KEEP);
	assert.isDefined(merged[29]);
	assert.isUndefined(merged[0]);
	assert.deepEqual(mergeMatchupLog({ 5: [1, 1, 1, 2] }, { 5: [2, 1, 0, 0] }), {
		5: [3, 2, 1, 2],
	});
	const adv = newAdv();
	adv[ADV.dPoss] = 12;
	adv[ADV.dfga2] = 8;
	adv[ADV.dfgm2] = 3;
	adv[ADV.dPts] = 9;
	adv[ADV.chg] = 1;
	assert.deepEqual(
		defenseOfGame(adv, { 7: [10, 8, 3, 9], 8: [2, 0, 0, 0] }),
		[12, 8, 3, 9, 0, 0, 1, 0, 7],
	);
	assert.isUndefined(defenseOfGame(newAdv(), undefined));
});
