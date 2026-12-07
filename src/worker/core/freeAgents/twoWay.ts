// Realistic Free Agency, option Two-Way Contracts (faTwoWay): extra roster spots (faTwoWaySlots, default 3) for young players (25 or
// younger, at most 3 seasons in the league) on a one or two season deal at half the minimum. A two-way player doesn't count against
// the roster maximum (team/checkRosterSizes.ts) or the cap (team/getPayroll.ts), plays in at most faTwoWayGames regular season games
// (scaled to the season length) and no playoff games (game/loadTeams.ts), and can be converted to a standard minimum contract. AI
// teams fill their spots from free agency and convert one when they need a roster player. See docs/native-features.md.
import { PHASE, PLAYER } from "../../../common/constants.ts";
import {
	TWO_WAY_MAX_AGE,
	TWO_WAY_MAX_SERVICE,
} from "../../../common/faRealism.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import type { Player } from "../../../common/types.ts";
import { orderBy } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { featureOption } from "../../util/nativeFeatures.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";
import sign from "../player/sign.ts";
import release from "../player/release.ts";
import moodInfo from "../player/moodInfo.ts";
import getPayroll from "../team/getPayroll.ts";
import rosterAutoSort from "../team/rosterAutoSort.ts";
const player = { sign, release, moodInfo };
const team = { getPayroll, rosterAutoSort };
import { getContractDemand } from "../contract/index.ts";
import { scaleGamesToSeason } from "../season/scheduleDayScale.ts";
import { getTwoWaySlots, getYearsOfService, twoWayOn } from "./faRealism.ts";

export const getTwoWayAmount = () =>
	helpers.roundContract(g.get("minContract") / 2);

// Regular season games a two-way player can play in
export const getTwoWayGameLimit = () =>
	scaleGamesToSeason(featureOption<number>("faTwoWayGames"));

export const isTwoWay = (p: Pick<Player, "twoWay">, tid?: number) =>
	p.twoWay !== undefined && (tid === undefined || p.twoWay.tid === tid);

// Two-way games played this season (the count resets with the season)
export const twoWayGames = (p: Pick<Player, "twoWay">) =>
	p.twoWay && p.twoWay.season === g.get("season") ? p.twoWay.games : 0;

// Can he play in this game? Not in the playoffs, not past the game limit
export const twoWayCanPlay = (p: Pick<Player, "twoWay">) => {
	if (!p.twoWay) {
		return true;
	}
	if (g.get("phase") === PHASE.PLAYOFFS) {
		return false;
	}
	return twoWayGames(p) < getTwoWayGameLimit();
};

// Standard-contract players needed before a two-way player is left inactive (NBA two-way players spend most of the season in the G
// League and are called up when the roster is short; sim-audit-3 C2: dressing them for every game spread garbage time over 12 players)
export const TWO_WAY_ACTIVE_BELOW = 10;

// The players who dress for a regular-season or playoff game: two-way players only when they can play (twoWayCanPlay) and the team has
// fewer than TWO_WAY_ACTIVE_BELOW healthy standard-contract players
export const filterTwoWayForGame = <
	T extends Pick<Player, "twoWay"> & { injury: { gamesRemaining: number } },
>(
	players: T[],
) => {
	if (!players.some((p) => p.twoWay)) {
		return players;
	}
	const healthyStandard = players.filter(
		(p) => !p.twoWay && p.injury.gamesRemaining === 0,
	).length;
	if (healthyStandard >= TWO_WAY_ACTIVE_BELOW) {
		return players.filter((p) => !p.twoWay);
	}
	return players.filter(twoWayCanPlay);
};

// After a game he played in
export const countTwoWayGame = (p: Pick<Player, "twoWay">) => {
	if (!p.twoWay || g.get("phase") === PHASE.PLAYOFFS) {
		return;
	}
	const season = g.get("season");
	if (p.twoWay.season !== season) {
		p.twoWay.season = season;
		p.twoWay.games = 0;
	}
	p.twoWay.games += 1;
};

export const twoWayEligible = (p: Player) => {
	const season = g.get("season");
	const age = season - p.born.year;
	return (
		age <= TWO_WAY_MAX_AGE &&
		getYearsOfService(p) <= TWO_WAY_MAX_SERVICE &&
		p.injury.gamesRemaining < 20
	);
};

export const getTwoWayPlayers = async (tid: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", tid)).filter((p) =>
		isTwoWay(p, tid),
	);

export const signTwoWay = async (p: Player, tid: number) => {
	if (!twoWayOn()) {
		return "Two-way contracts are off in this league.";
	}
	if (p.tid !== PLAYER.FREE_AGENT) {
		return "He isn't a free agent.";
	}
	if (!twoWayEligible(p)) {
		return `Only players ${TWO_WAY_MAX_AGE} or younger with at most ${TWO_WAY_MAX_SERVICE} seasons in the league can sign a two-way contract.`;
	}
	if ((await getTwoWayPlayers(tid)).length >= getTwoWaySlots()) {
		return `You already have ${getTwoWaySlots()} two-way players.`;
	}
	const start = getContractStartSeason();
	const age = start - p.born.year;
	const exp = age <= 22 ? start + 1 : start;
	delete p.capHold;
	delete p.rfa;
	delete p.faOffers;
	await player.sign(
		p,
		tid,
		{ amount: getTwoWayAmount(), exp, twoWay: true },
		g.get("phase"),
	);
	p.twoWay = { tid, season: g.get("season"), games: 0 };
	await idb.cache.players.put(p);
	await logEvent({
		type: "twoWay",
		text: `The <a href="${helpers.leagueUrl(["roster", `${g.get("teamInfoCache")[tid]?.abbrev}_${tid}`, g.get("season")])}">${g.get("teamInfoCache")[tid]?.name}</a> signed <a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${p.lastName}</a> to a two-way contract.`,
		pids: [p.pid],
		tids: [tid],
		showNotification: false,
	});
};

// Two-way to a standard contract at the minimum (for its remaining seasons). Needs a roster spot
export const convertTwoWay = async (
	pid: number,
	checkRoster: boolean = true,
) => {
	const p = await idb.cache.players.get(pid);
	if (!p || !p.twoWay || p.tid < 0) {
		return "He isn't on a two-way contract.";
	}
	const tid = p.tid;
	if (checkRoster) {
		const roster = (
			await idb.cache.players.indexGetAll("playersByTid", tid)
		).filter((p2) => !p2.twoWay);
		if (roster.length >= g.get("maxRosterSize")) {
			return `Your roster is full (${g.get("maxRosterSize")} players). Make room first.`;
		}
	}
	const contract = getCurrentContract(p);
	if (contract) {
		delete contract.twoWay;
		const minContract = g.get("minContract");
		contract.amounts = contract.amounts.map((amount) =>
			Math.max(amount, minContract),
		);
	}
	delete p.twoWay;
	await idb.cache.players.put(p);
	await logEvent({
		type: "twoWay",
		text: `The <a href="${helpers.leagueUrl(["roster", `${g.get("teamInfoCache")[tid]?.abbrev}_${tid}`, g.get("season")])}">${g.get("teamInfoCache")[tid]?.name}</a> converted <a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${p.lastName}</a>'s two-way contract to a standard contract.`,
		pids: [p.pid],
		tids: [tid],
		showNotification: false,
	});
	await team.rosterAutoSort(tid);
};

// AI teams: fill open two-way spots with the best young free agents asking for little, one a day; and convert the best two-way
// player when the roster has room and he beats its worst player
export const twoWayPass = async () => {
	if (!twoWayOn()) {
		return;
	}
	const phase = g.get("phase");
	if (
		phase !== PHASE.FREE_AGENCY &&
		phase !== PHASE.REGULAR_SEASON &&
		phase !== PHASE.AFTER_TRADE_DEADLINE &&
		phase !== PHASE.PRESEASON
	) {
		return;
	}
	const slots = getTwoWaySlots();
	let candidates = orderBy(
		(
			await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT)
		).filter(
			(p) =>
				twoWayEligible(p) &&
				!p.rfa &&
				getContractDemand(p).amount <= 1.25 * g.get("minContract"),
		),
		"value",
		"desc",
	);
	for (const t of await idb.cache.teams.getAll()) {
		if (t.disabled || userRunsTeam(t.tid)) {
			continue;
		}
		const all = await idb.cache.players.indexGetAll("playersByTid", t.tid);
		// A two-way player who came over in a trade (before two-way contracts were untradable, or in God Mode) still had the old team's
		// tid on his two-way deal: he now belongs to this team's two-way spots. Over the limit, the worst ones are released
		let twoWays = all.filter((p) => p.twoWay);
		for (const p of twoWays) {
			if (p.twoWay!.tid !== t.tid) {
				p.twoWay = { ...p.twoWay!, tid: t.tid };
				await idb.cache.players.put(p);
			}
		}
		if (twoWays.length > slots) {
			const sorted = orderBy(twoWays, "value", "desc");
			for (const p of sorted.slice(slots)) {
				await player.release(p, false);
			}
			twoWays = sorted.slice(0, slots);
		}
		const roster = all.filter((p) => !p.twoWay);

		// Convert: a spot opened up and a two-way player is better than the worst roster player
		if (
			twoWays.length > 0 &&
			roster.length < g.get("maxRosterSize") &&
			phase !== PHASE.FREE_AGENCY
		) {
			const best = orderBy(twoWays, "value", "desc")[0]!;
			const worst = Math.min(...roster.map((p) => p.value));
			if (roster.length < g.get("minRosterSize") || best.value > worst) {
				await convertTwoWay(best.pid, false);
				continue;
			}
		}

		if (twoWays.length >= slots || candidates.length === 0) {
			continue;
		}
		// Prospects: by value, a little more for youth
		const season = g.get("season");
		const pick = orderBy(
			candidates.slice(0, 30),
			(p) => p.value + 0.5 * (25 - (season - p.born.year)),
			"desc",
		)[0]!;
		const result = await signTwoWay(pick, t.tid);
		if (result === undefined) {
			candidates = candidates.filter((p) => p !== pick);
		}
	}
};
