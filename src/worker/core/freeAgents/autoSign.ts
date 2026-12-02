import { PLAYER } from "../../../common/constants.ts";
import { player, team } from "../index.ts";
import getBest from "./getBest.ts";
import {
	careerAgingOn,
	RING_CHASE_AGE,
	usefulVeteran,
} from "../player/careerAging.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import {
	makeAiTraitValueFactorCache,
	traitsEnabled,
} from "../player/traits.ts";
import { getContractDemand } from "../contract/index.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { orderBy } from "../../../common/utils.ts";
import { shuffle } from "../../../common/random.ts";
import { getAllGmWeights, gmFaPayroll } from "../gm/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import {
	capExceptionsEnabled,
	makeAiCapExceptionPicker,
	recordCapExceptionSigning,
} from "../contract/capExceptions.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";
import type { Player } from "../../../common/types.ts";
import type { GmWeights } from "../../../common/gmPersonality.ts";
import { faRealismOn } from "./faRealism.ts";
import { offersAutoSign } from "./offers.ts";

/**
 * AI teams sign free agents.
 *
 * Each team (in random order) will sign free agents up to their salary cap or roster size limit. This should eventually be made smarter
 *
 * @memberOf core.freeAgents
 * @return {Promise}
 */
// Career Aging: for a contender, every free agent 33 or older asks for the minimum for one season (a copy of him, mapped back to him)
export const ringChaseOffers = <
	T extends { born: { year: number }; contractDemand?: any },
>(
	players: T[],
) => {
	const season = g.get("season");
	const minContract = g.get("minContract");
	const exp = getContractStartSeason();
	const original = new Map<T, T>();
	const out = players.map((p) => {
		if (
			season - p.born.year >= RING_CHASE_AGE &&
			p.contractDemand &&
			p.contractDemand.amount > minContract
		) {
			const copy = {
				...p,
				contractDemand: { amount: minContract, exp },
			};
			original.set(copy, p);
			return copy;
		}
		return p;
	});
	return original.size > 0 ? { players: out, original } : undefined;
};

// Career Aging: the best useful veteran (33-37, see usefulVeteran) a team with a free roster spot signs for the minimum
export const veteranMinimumSigning = <
	T extends {
		born: { year: number };
		value: number;
		injury: { gamesRemaining: number };
	},
>(
	t: { strategy: string },
	roster: { value: number }[],
	freeAgents: T[],
	payroll: number,
) => {
	if (roster.length >= g.get("maxRosterSize") - 1) {
		return;
	}
	if (
		g.get("salaryCapType") === "hard" &&
		payroll + g.get("minContract") > g.get("salaryCap")
	) {
		return;
	}
	const values = roster.map((p) => p.value);
	// freeAgents is sorted by value, best first
	return freeAgents.find((p) => usefulVeteran(p, values, t.strategy));
};

// orderBy(players, (p) => values.get(p)!, "desc"), without its generic comparator (this runs for every team, every day of free
// agency). The same comparisons, so the same (stable) order
export const sortDescBy = <T>(players: T[], values: Map<T, number>) =>
	players.slice().sort((a, b) => {
		const va = values.get(a)!;
		const vb = values.get(b)!;
		return va < vb ? 1 : va > vb ? -1 : 0;
	});

let traitFactorCache:
	| { key: string; cache: ReturnType<typeof makeAiTraitValueFactorCache> }
	| undefined;
export const getDailyTraitFactorCache = () => {
	// Kept from one day to the next in every phase (sim audit 3, second pass: in the regular season it was rebuilt every day, ~1 s of
	// CPU a season for the daily offers). Games change ratings rows in place (injuries), so the cache's stamp checks every value of
	// the row, not just which row it is
	const key = `${g.get("lid")}|${g.get("season")}|${g.get("phase")}`;
	if (traitFactorCache?.key !== key) {
		traitFactorCache = { key, cache: makeAiTraitValueFactorCache() };
	}
	return traitFactorCache.cache;
};

// The free agents in the order one AI team wants them: player traits (setting) and its GM's leanings (AI GM personalities) on top of
// value. values: the value each was compared by (trait adjusted), when traits are on
export const sortFreeAgentsForTeam = <T extends Player>({
	t,
	gm,
	playersSorted,
	playersOnRoster,
	getTraitFactor,
}: {
	t: { strategy: any };
	gm: GmWeights | undefined;
	playersSorted: T[];
	playersOnRoster: Player[];
	getTraitFactor: ReturnType<typeof getDailyTraitFactorCache>;
}) => {
	// Player traits (setting): this team's small trait adjustment to value, e.g. contenders and young rosters like savvy veterans, everyone avoids injury prone players
	let playersForTeam = playersSorted;
	let traitValues: Map<T, number> | undefined;
	if (traitsEnabled()) {
		// Who is on the team: young players to mentor, and the locker room (AI teams are warier of adding another big ego or hot head)
		const traitTeam = getTraitFactor.teamContext(playersOnRoster);
		// Computed once per player, not in every comparison of the sort
		const values = new Map<T, number>();
		for (const p of playersSorted) {
			values.set(
				p,
				p.value *
					(p.value > 0
						? getTraitFactor(p, { strategy: t.strategy, team: traitTeam })
						: 1),
			);
		}
		playersForTeam = sortDescBy(playersSorted, values);
		traitValues = values;
	}
	if (gm && (gm.faStarShift !== 0 || gm.faYouthShift !== 0)) {
		// Star hunters lean to the expensive free agents (the stars), depth builders to cheaper ones, by up to a few value points.
		// Patient GMs lean to young free agents, win-now GMs to veterans
		const minContract = g.get("minContract");
		const range = Math.max(1, g.get("maxContract") - minContract);
		const season = g.get("season");
		const keys = new Map<T, number>();
		for (const p of playersForTeam) {
			const amount = getContractDemand(p).amount;
			const starness = Math.min(
				1,
				Math.max(-1, (2 * (amount - minContract)) / range - 1),
			);
			// 1 at 23 or younger, -1 at 31 or older
			const youth = Math.min(
				1,
				Math.max(-1, (27 - (season - p.born.year)) / 4),
			);
			keys.set(
				p,
				(traitValues?.get(p) ?? p.value) +
					gm.faStarShift * starness +
					gm.faYouthShift * youth,
			);
		}
		playersForTeam = sortDescBy(playersForTeam, keys);
	}
	return { playersForTeam, traitValues };
};

const autoSign = async () => {
	// Realistic Free Agency (setting): AI teams make offers and free agents choose (freeAgents/offers.ts)
	if (faRealismOn()) {
		await offersAutoSign();
		return;
	}

	const players = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);

	if (players.length === 0) {
		return;
	}

	// List of free agents, sorted by value
	let playersSorted = orderBy(players, "value", "desc");

	// Player traits: the same free agents are valued by every team, so remember their trait factors. perf: kept from one day of
	// free agency to the next (each remembered part is checked against what it was computed from)
	const getTraitFactor = getDailyTraitFactorCache();
	getTraitFactor.newPass();

	// Randomly order teams
	const teams = await idb.cache.teams.getAll();
	shuffle(teams);

	// AI GM personalities (setting): more or less active, star hunters or depth builders. Empty with the setting off
	const gms = await getAllGmWeights();

	for (const t of teams) {
		// Skip the user's team
		if (userRunsTeam(t.tid)) {
			continue;
		}

		if (t.disabled) {
			continue;
		}

		let probSkip;
		if (__SPORT === "basketball") {
			// League Parity (setting): rebuilding teams, the ones with cap space, are as active as contenders
			probSkip =
				t.strategy === "rebuilding" && !featureOn("parityBalance") ? 0.9 : 0.75;
		} else {
			probSkip = 0.5;
		}

		const gm = gms.get(t.tid);
		if (gm) {
			// AI GM personalities: a big spender shops like a contender even while rebuilding
			if (__SPORT === "basketball" && gm.avoidTaxRankShift >= 2) {
				probSkip = Math.min(probSkip, 0.75);
			}
			probSkip = 1 - (1 - probSkip) * gm.faActivity;
		}

		// Skip teams sometimes
		if (Math.random() < probSkip) {
			continue;
		}

		const playersOnRoster = await idb.cache.players.indexGetAll(
			"playersByTid",
			t.tid,
		);

		// With forceHistoricalRosters, only sign FAs if we have to
		if (
			playersOnRoster.length >= g.get("minRosterSize") &&
			g.get("forceHistoricalRosters")
		) {
			continue;
		}

		// Ignore roster size, will drop bad player if necessary in checkRosterSizes, and getBest won't sign min contract player unless under the roster limit
		const payroll = await team.getPayroll(t.tid);
		const { playersForTeam } = sortFreeAgentsForTeam({
			t,
			gm,
			playersSorted,
			playersOnRoster,
			getTraitFactor,
		});
		// Salary cap exceptions (setting): an over the cap team can use its mid-level, bi-annual or room exception. Undefined with the setting off.
		const pickCapException = makeAiCapExceptionPicker({
			t,
			roster: playersOnRoster,
			payroll,
			gm,
		});
		// Career Aging: veterans take the minimum (one season) to chase a ring with a contender
		const ringChase =
			careerAgingOn() && t.strategy === "contending"
				? ringChaseOffers(playersForTeam)
				: undefined;
		const best = getBest(
			playersOnRoster,
			ringChase ? ringChase.players : playersForTeam,
			// A tax-averse GM keeps some cap room (AI GM personalities)
			gmFaPayroll(payroll, gm),
			pickCapException,
		);
		const ringChaser = best ? ringChase?.original.get(best) : undefined;
		const p = ringChaser ?? best;
		// Career Aging: with nobody else to sign, a useful veteran on a one season minimum deal (a spot on the roster left)
		const vet =
			!p && careerAgingOn()
				? veteranMinimumSigning(t, playersOnRoster, playersSorted, payroll)
				: undefined;
		if (vet) {
			playersSorted = playersSorted.filter((p2) => p2 !== vet);
			await player.sign(
				vet,
				t.tid,
				{ amount: g.get("minContract"), exp: getContractStartSeason() },
				g.get("phase"),
			);
			await idb.cache.players.put(vet);
			await team.rosterAutoSort(t.tid);
		} else if (p && ringChaser) {
			playersSorted = playersSorted.filter((p2) => p2 !== p);
			await player.sign(p, t.tid, best!.contractDemand!, g.get("phase"));
			await idb.cache.players.put(p);
			await team.rosterAutoSort(t.tid);
		} else if (p) {
			// Remove from list of free agents
			playersSorted = playersSorted.filter((p2) => p2 !== p);

			const contractDemand = getContractDemand(p);
			if (
				capExceptionsEnabled() &&
				contractDemand.amount > g.get("minContract")
			) {
				// Under the cap it uses cap space, otherwise an exception (with the contract shortened to what the exception allows)
				const picked =
					contractDemand.amount + payroll <= g.get("salaryCap")
						? undefined
						: pickCapException?.(p, contractDemand);
				await player.sign(
					p,
					t.tid,
					picked ? { ...contractDemand, exp: picked.exp } : contractDemand,
					g.get("phase"),
					picked?.exception.type,
				);
				await recordCapExceptionSigning(t.tid, {
					pid: p.pid,
					amount: contractDemand.amount,
					exception: picked?.exception.type,
					payroll,
				});
			} else {
				await player.sign(p, t.tid, contractDemand, g.get("phase"));
			}
			await idb.cache.players.put(p);
			await team.rosterAutoSort(t.tid);
		}
	}
};

export default autoSign;
