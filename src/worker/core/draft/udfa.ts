// Undrafted free agents (docs/audit-draft.md new feature 4, "exhibit 10" deals): right after the draft, AI teams with an open roster spot
// sign one of the best undrafted prospects, as their own scouts see him (aiScouting.ts), to a one-season minimum deal: a training camp
// invite, he makes the team or is cut with the preseason roster trim. Two-way contracts don't exist in the game, so this is the only kind.
// The rest become free agents with the re-signing phase as before. Seeded team order, no game random numbers.
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { FlatContractInfo } from "../../../common/types.ts";
import { Rng } from "../../../common/ratingsBuilds/rng.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";
import { player } from "../index.ts";
import { leagueSeed } from "../scoutingReports/input.ts";
import { aiScoutError, aiScoutSd, getAiScoutQuality } from "./aiScouting.ts";

// At most this many signings a summer, from the best UDFA_POOL undrafted prospects by the league's view (value as the media sees it is
// not stored, so each team's own read decides)
export const UDFA_MAX = 8;
const UDFA_POOL = 15;

export const udfaOn = () =>
	__SPORT === "basketball" && featureOn("undraftedSignings");

export const aiSignUndrafted = async () => {
	if (!udfaOn() || g.get("phase") !== PHASE.AFTER_DRAFT) {
		return;
	}
	const season = g.get("season");
	const undrafted = (
		await idb.cache.players.indexGetAll("playersByDraftYearRetiredYear", [
			[season],
			[season, Infinity],
		])
	)
		.filter((p) => p.tid === PLAYER.UNDRAFTED && p.draft.year === season)
		.sort((a, b) => b.valueFuzz - a.valueFuzz)
		.slice(0, UDFA_POOL);
	if (undrafted.length === 0) {
		return;
	}
	const teams = (await idb.cache.teams.getAll()).filter(
		(t) => !t.disabled && !userRunsTeam(t.tid),
	);
	const seed = leagueSeed();
	const rng = new Rng(`udfa|${seed}|${season}`);
	const order = teams
		.map((t) => ({ t, r: rng.random() }))
		.sort((a, b) => a.r - b.r)
		.map((x) => x.t);

	const signed = new Set<number>();
	for (const t of order) {
		if (signed.size >= UDFA_MAX) {
			break;
		}
		// (two-way players don't take a roster spot)
		const roster = (
			await idb.cache.players.indexGetAll("playersByTid", t.tid)
		).filter((p) => !p.twoWay);
		if (roster.length >= g.get("maxRosterSize")) {
			continue;
		}
		const sd = aiScoutSd(await getAiScoutQuality(t.tid, season));
		const left = undrafted.filter((p) => !signed.has(p.pid));
		const best = left
			.map((p) => ({
				p,
				read: p.value + sd * aiScoutError(seed, season, t.tid, p.pid),
			}))
			.sort((a, b) => b.read - a.read)[0];
		if (!best) {
			break;
		}
		// Only if he'd be at least near the end of the roster in their eyes
		const worst = Math.min(...roster.map((p) => p.value));
		if (roster.length > 0 && best.read < worst - 3) {
			continue;
		}
		const p = best.p;
		// (player.sign logs the signing, with the contract, in the transactions feed)
		const contract: FlatContractInfo = {
			amount: g.get("minContract"),
			exp: season + 1,
		};
		await player.sign(p, t.tid, contract, PHASE.AFTER_DRAFT);
		await idb.cache.players.put(p);
		signed.add(p.pid);
	}
};
