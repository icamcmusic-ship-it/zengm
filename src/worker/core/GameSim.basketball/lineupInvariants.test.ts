// Coaching audit R1 (docs/audit-coaching.md): cheap lineup invariants in the normal suite (simEdgeAudit.script.test.ts has the long list,
// opt-in). Seeded games with the realistic rotation features on: after every substitution each team has numPlayersOnCourt distinct
// players on the court and nobody who fouled out or was ejected unless the team has no one else; minutes add up to the players on court ×
// the game's length; the same seed gives the same box score; a team whose bench is all injured and whose starters foul out still plays
// with a full lineup.
import { afterAll, assert, test } from "vitest";
import GameSim from "./index.ts";
import loadTeams from "../game/loadTeams.ts";
import { g } from "../../util/index.ts";
import { resetG } from "../../../test/helpers.ts";
import { genTeams, withSeededRandom } from "./simLiveGameForTests.ts";

afterAll(() => resetG());

const SETTINGS = {
	realisticPossessions: true,
	simFixes: true,
	positionalComposites: true,
	realisticRotations: true,
	expandedRatings: true,
	playerTraits: true,
	smartEndgame: true,
};

const play = async (
	seed: number,
	{
		settings = {},
		healthy,
	}: { settings?: Record<string, unknown>; healthy?: number } = {},
) =>
	withSeededRandom(seed, async () => {
		await genTeams();
		for (const [k, v] of Object.entries({ ...SETTINGS, ...settings })) {
			g.setWithoutSavingToDB(k as any, v as any);
		}
		g.setWithoutSavingToDB("storePlayByPlay", false);
		const teams = await loadTeams([0, 1], {});
		if (healthy !== undefined) {
			for (const t of [teams[0]!, teams[1]!]) {
				t.player.forEach((p: any, i: number) => {
					if (i >= healthy) {
						p.injured = true;
						p.injury = { type: "Test", gamesRemaining: 5 };
					}
				});
			}
		}
		const sim: any = new GameSim({
			gid: seed,
			teams: [teams[0]!, teams[1]!],
			baseInjuryRate: 0,
			doPlayByPlay: false,
			homeCourtFactor: 1,
			allStarGame: false,
			neutralSite: false,
		});
		const violations: string[] = [];
		const limit = g.get("foulsNeededToFoulOut");
		const n = g.get("numPlayersOnCourt");
		const orig = sim.updatePlayersOnCourt.bind(sim);
		sim.updatePlayersOnCourt = (...args: any[]) => {
			const out = orig(...args);
			for (const t of [0, 1]) {
				const court = sim.playersOnCourt[t];
				if (court.length !== n || new Set(court).size !== n) {
					violations.push(`team ${t}: ${court.length} on court`);
				}
				const out2 = (p: any) =>
					sim.ejected.has(p) || (limit > 0 && p.stat.pf >= limit);
				const available = sim.team[t].player.filter(
					(p: any) => !p.injured && !out2(p) && !court.includes(p),
				);
				if (court.some(out2) && available.length > 0) {
					violations.push(`team ${t}: fouled out player on court`);
				}
			}
			return out;
		};
		const res = sim.run();
		return { res, violations, n };
	});

const minutesOk = (res: any, n: number) => {
	const length =
		g.get("numPeriods") * g.get("quarterLength") +
		res.overtimes * g.get("overtimeLength");
	return res.team.every(
		(t: any) =>
			Math.abs(
				t.player.reduce((s: number, p: any) => s + p.stat.min, 0) - n * length,
			) < 1e-6,
	);
};

test("lineup invariants over 20 seeded games", async () => {
	for (let seed = 1; seed <= 20; seed++) {
		const { res, violations, n } = await play(seed);
		assert.deepStrictEqual(violations, [], `seed ${seed}`);
		assert(minutesOk(res, n), `minutes, seed ${seed}`);
	}
}, 120_000);

test("same seed, same box score", async () => {
	const box = (res: any) =>
		JSON.stringify(
			res.team.map((t: any) =>
				t.player.map((p: any) => [p.id, p.stat.min, p.stat.pts, p.stat.pf]),
			),
		);
	const a = await play(7);
	const b = await play(7);
	assert.strictEqual(box(a.res), box(b.res));
}, 30_000);

test("all-injured bench and early foul-outs still play five", async () => {
	// 6 healthy players and fouling out at 2: starters foul out with nobody left on the bench
	for (let seed = 1; seed <= 5; seed++) {
		const { res, violations, n } = await play(seed, {
			settings: { foulsNeededToFoulOut: 2 },
			healthy: 6,
		});
		assert.deepStrictEqual(violations, [], `seed ${seed}`);
		assert(minutesOk(res, n), `minutes, seed ${seed}`);
	}
}, 60_000);
