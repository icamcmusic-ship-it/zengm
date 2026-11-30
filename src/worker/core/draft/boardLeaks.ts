// Big board leaks (docs/audit-draft.md new feature 1): when the draft starts, the outlets report what a few AI front offices think. "The
// X are high on Y" is true LEAK_TRUE_SHARE of the time (Y is the prospect the team's own board, aiScouting.ts, has on top among the ones
// likely there at its pick); otherwise it's a smokescreen or a bad tip (another prospect projected near that pick). News only, seeded per
// league, class and team: the user learns something real about the AI's private boards, but can't tell which reports are true.
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { OUTLETS } from "../../../common/draftOutlets.ts";
import { Rng } from "../../../common/ratingsBuilds/rng.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";
import { draftOutletsOn, getClassBoards } from "../draftOutlets/index.ts";
import { leagueSeed } from "../scoutingReports/input.ts";
import { getTeamFacts } from "./aiScouting.ts";
import { canBeDrafted } from "./canBeDrafted.ts";
import { getClassFactsCached } from "./draftDecisionData.ts";
import getOrder from "./getOrder.ts";

export const LEAK_TRUE_SHARE = 0.6;
// How many teams leak, from the first LEAK_TOP picks
export const LEAK_MAX = 4;
const LEAK_TOP = 14;

export type BoardLeak = {
	tid: number;
	overall: number;
	pid: number;
	outlet: number;
	true: boolean;
};

/**
 * Pure part: given each team's favorite near its pick and the consensus order, which leaks to report. consensusOrder: pids best first.
 */
export const pickLeaks = ({
	seed,
	season,
	slots,
	favorites,
	consensusOrder,
}: {
	seed: string;
	season: number;
	slots: { tid: number; overall: number }[];
	favorites: Map<number, number>;
	consensusOrder: number[];
}): BoardLeak[] => {
	const rng = new Rng(`boardLeaks|${seed}|${season}`);
	const seen = new Set<number>();
	const candidates = slots.filter((s) => {
		if (seen.has(s.tid) || !favorites.has(s.tid)) {
			return false;
		}
		seen.add(s.tid);
		return true;
	});
	const chosen = candidates
		.map((s) => ({ s, r: rng.random() }))
		.sort((a, b) => a.r - b.r)
		.slice(0, LEAK_MAX)
		.map((x) => x.s)
		.sort((a, b) => a.overall - b.overall);
	const out: BoardLeak[] = [];
	for (const s of chosen) {
		const teamRng = new Rng(`boardLeak|${seed}|${season}|${s.tid}`);
		const favorite = favorites.get(s.tid)!;
		const isTrue = teamRng.chance(LEAK_TRUE_SHARE);
		let pid = favorite;
		if (!isTrue) {
			// Someone else projected around that pick
			const lo = Math.max(0, s.overall - 3);
			const pool = consensusOrder
				.slice(lo, s.overall + 4)
				.filter((x) => x !== favorite);
			if (pool.length === 0) {
				continue;
			}
			pid = pool[teamRng.int(0, pool.length - 1)]!;
		}
		out.push({
			tid: s.tid,
			overall: s.overall,
			pid,
			outlet: teamRng.int(0, OUTLETS.length - 1),
			true: isTrue,
		});
	}
	return out;
};

export const afterNewPhase = async (phase: number) => {
	if (
		phase !== PHASE.DRAFT ||
		__SPORT !== "basketball" ||
		!draftOutletsOn() ||
		g.get("expansionDraft").phase === "draft"
	) {
		return;
	}
	const season = g.get("season");
	const boards = await getClassBoards(season).catch(() => undefined);
	if (!boards || boards.consensus.size === 0) {
		return;
	}
	const prospects = (
		await idb.cache.players.indexGetAll("playersByDraftYearRetiredYear", [
			[season],
			[season, Infinity],
		])
	).filter((p) => p.tid === PLAYER.UNDRAFTED && canBeDrafted(p));
	if (prospects.length === 0) {
		return;
	}
	const consensusOrder = [...boards.consensus]
		.sort((a, b) => a[1].rank - b[1].rank)
		.map(([pid]) => pid)
		.filter((pid) => prospects.some((p) => p.pid === pid));
	const order = await getOrder();
	const numTeams = g.get("numActiveTeams");
	const slots = order
		.map((dp) => ({
			tid: dp.tid,
			overall: (dp.round - 1) * numTeams + dp.pick,
		}))
		.filter((s) => s.overall <= LEAK_TOP && !userRunsTeam(s.tid));

	const classFacts = await getClassFactsCached(prospects, season);
	const favorites = new Map<number, number>();
	for (const s of slots) {
		if (favorites.has(s.tid)) {
			continue;
		}
		const facts = await getTeamFacts(classFacts, s.tid, season);
		// Its favorite among the prospects the consensus has going near or after its pick (who it could hope to get)
		const reachable = new Set(consensusOrder.slice(Math.max(0, s.overall - 3)));
		let best: { pid: number; value: number } | undefined;
		for (const p of prospects) {
			const f = facts.get(p.pid);
			if (f && reachable.has(p.pid) && (!best || f.value > best.value)) {
				best = { pid: p.pid, value: f.value };
			}
		}
		if (best) {
			favorites.set(s.tid, best.pid);
		}
	}

	const leaks = pickLeaks({
		seed: leagueSeed(),
		season,
		slots,
		favorites,
		consensusOrder,
	});
	const teamInfoCache = g.get("teamInfoCache");
	for (const leak of leaks) {
		const p = prospects.find((p2) => p2.pid === leak.pid);
		const t = teamInfoCache[leak.tid];
		if (!p || !t) {
			continue;
		}
		const rank = boards.consensus.get(p.pid)?.rank;
		await logEvent({
			type: "draftLottery",
			text: `${OUTLETS[leak.outlet]!.name}: the <a href="${helpers.leagueUrl(["roster", `${t.abbrev}_${leak.tid}`, season])}">${t.region} ${t.name}</a>, picking No. ${leak.overall}, are said to be high on <a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${p.lastName}</a>${rank ? ` (No. ${rank} on the consensus board)` : ""}. Draft-night reports are right more often than not, but not always.`,
			pids: [p.pid],
			tids: [leak.tid],
			score: 0,
			showNotification: false,
		});
	}
};
