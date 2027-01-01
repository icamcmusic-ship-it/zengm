// Realistic Free Agency (League Extras: featureFaRealism, basketball): AI signings as offers. Every day each AI team that acts (more
// of them in free agency, every one in its last 3 days) makes offers to the free agents it wants most per dollar (value gained over its
// rotation's edge against the price), up to 3 a day when it has open spots. An offer is the player's mood price for that team (the
// same price the user pays, so a team he dislikes pays up to 50% more), with the AI's option or guarantee priced in like the user's,
// capped by what the team can pay (cap space, or its biggest salary cap exception). Then each free agent, best first, takes the best
// offer by money over mood if it reaches his agent's share of his ask (falling with days on the market); a top free agent with a
// hard-line agent waits a few days for more bids. Offers he didn't take are kept on him (p.faOffers) for the Competing Offers UI and
// the user's price. Restricted free agents go to their old team for a match (rfa.ts). See docs/audit-free-agency.md #2, #4, #5, #7, #9.
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { getAcceptShare } from "../../../common/faRealism.ts";
import { shuffle } from "../../../common/random.ts";
import type { ContractTerms, Player, Team } from "../../../common/types.ts";
import { orderBy } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";
import sign from "../player/sign.ts";
import release from "../player/release.ts";
import moodInfo from "../player/moodInfo.ts";
import getPayroll from "../team/getPayroll.ts";
import rosterAutoSort from "../team/rosterAutoSort.ts";
const player = { sign, release, moodInfo };
const team = { getPayroll, rosterAutoSort };
import {
	capExceptionsEnabled,
	getAvailableCapExceptions,
	makeAiCapExceptionPicker,
	recordCapExceptionSigning,
} from "../contract/capExceptions.ts";
import { getContractDemand } from "../contract/index.ts";
import { applyTermsToAmount } from "../contract/extension.ts";
import { pickAiContractTerms } from "../contract/options.ts";
import { getContractTermsFactor } from "../../../common/contractTerms.ts";
import { getAllGmWeights, gmFaPayroll } from "../gm/index.ts";
import { careerAgingOn } from "../player/careerAging.ts";
import {
	getDailyTraitFactorCache,
	sortFreeAgentsForTeam,
	veteranMinimumSigning,
} from "./autoSign.ts";
import { FREE_AGENCY_DAYS } from "../phase/newPhaseResignPlayers.ts";
import {
	capYearsForAge,
	getAgentInfo,
	getAgentStyle,
	getPlayerMaxContract,
} from "./faRealism.ts";
import { rfaOfferAccepted } from "./rfa.ts";
import { twoWayPass } from "./twoWay.ts";
import { buyoutPass, isBuyoutPlayer } from "./buyouts.ts";
import { processOfferSheets } from "./rfa.ts";

export type FaOffer = {
	tid: number;
	amount: number;
	exp: number;
	terms?: ContractTerms;
	// His price factor for this team: mood, times the terms' premium. amount / mult is the offer on his own scale
	mult: number;
	// Tie breaker between equal offers: his mood toward the team
	mood: number;
	exception?: Awaited<
		ReturnType<NonNullable<ReturnType<typeof makeAiCapExceptionPicker>>>
	>;
	payrollBefore: number;
};

// Utility = value gained over the team's rotation edge - PRICE_WEIGHT x (price above the minimum as a share of the max). Stops a
// contender spending all its space on someone barely better than its bench (docs/audit-free-agency.md, getBest)
const PRICE_WEIGHT = { contending: 10, rebuilding: 16 } as const;
// The rotation edge: the team's 10th best player
const ROTATION_SIZE = 10;
// How many free agents an AI team looks at for an offer, in its own order
const CANDIDATES = 40;

// Chance an AI team acts on a day. Free agency is a month long, and a team with space is in the market: more active than the stock
// 25%/10%, and everyone acts in the last 3 days so the best free agents don't go unsigned into the season
const probActs = (t: Team, inFreeAgency: boolean, lastDays: boolean) => {
	if (!inFreeAgency) {
		return t.strategy === "rebuilding" && !featureOn("parityBalance")
			? 0.1
			: 0.25;
	}
	if (lastDays) {
		return 1;
	}
	return t.strategy === "rebuilding" ? 0.4 : 0.55;
};

// The most this team can pay him in the first season right now: cap space, or (over the cap) its biggest exception the AI would use on
// him. Minimum contracts always fit (soft cap), so this is about more than the minimum
const getBudget = (
	t: Team,
	payroll: number,
	p: Player,
	picker: ReturnType<typeof makeAiCapExceptionPicker>,
	exp: number,
) => {
	const salaryCapType = g.get("salaryCapType");
	const salaryCap = g.get("salaryCap");
	if (salaryCapType === "none") {
		return g.get("luxuryTax") > 0
			? { amount: g.get("luxuryPayroll") - payroll }
			: { amount: Infinity };
	}
	const space = salaryCap - payroll;
	if (salaryCapType === "hard" || !picker) {
		return { amount: space };
	}
	let best: { amount: number; exception?: FaOffer["exception"] } = {
		amount: space,
	};
	for (const exception of getAvailableCapExceptions(t, payroll)) {
		if (exception.amount <= best.amount) {
			continue;
		}
		const picked = picker(p, { amount: exception.amount, exp });
		if (picked) {
			best = { amount: exception.amount, exception: picked };
		}
	}
	return best;
};

const rotationEdge = (values: number[]) => {
	const sorted = values.toSorted((a, b) => b - a);
	return sorted[Math.min(sorted.length, ROTATION_SIZE) - 1] ?? -Infinity;
};

// The price for this team with his mood: moodInfo's price, exactly what the user would pay (mood, loyalty, ring chasing), as a factor
// of his ask, and his mood toward the team
const getMoodPrice = async (p: Player, tid: number) => {
	const ask = getContractDemand(p).amount;
	const info = await player.moodInfo(p, tid, { contractAmount: ask });
	let sum = 0;
	for (const [key, value] of Object.entries(info.components)) {
		if (key === "custom") {
			for (const row of (value ?? []) as { amount: number }[]) {
				sum += row.amount;
			}
		} else {
			sum += value as number;
		}
	}
	return {
		mult: ask > g.get("minContract") ? info.contractAmount / ask : 1,
		mood: sum,
	};
};

// Make today's offers. Returns them by pid
const makeOffers = async (freeAgents: Player[]) => {
	const phase = g.get("phase");
	const inFreeAgency = phase === PHASE.FREE_AGENCY;
	const lastDays = inFreeAgency && g.get("daysLeft") <= 3;
	const minContract = g.get("minContract");
	const maxContract = g.get("maxContract");
	const maxRosterSize = g.get("maxRosterSize");
	const minRosterSize = g.get("minRosterSize");
	const contractStart = getContractStartSeason();

	const getTraitFactor = getDailyTraitFactorCache();
	getTraitFactor.newPass();

	const teams = (await idb.cache.teams.getAll()).filter(
		(t) => !t.disabled && !userRunsTeam(t.tid),
	);
	shuffle(teams);
	const gms = await getAllGmWeights();

	const offers = new Map<number, FaOffer[]>();
	const vetSignings: { t: Team; p: Player }[] = [];

	for (const t of teams) {
		const gm = gms.get(t.tid);
		let act = probActs(t, inFreeAgency, lastDays);
		if (gm) {
			act *= gm.faActivity;
		}
		if (Math.random() >= act) {
			continue;
		}

		const roster = [
			...(await idb.cache.players.indexGetAll("playersByTid", t.tid)),
		].filter((p) => !p.twoWay);
		if (roster.length >= minRosterSize && g.get("forceHistoricalRosters")) {
			continue;
		}
		let payroll = gmFaPayroll(await team.getPayroll(t.tid), gm);
		const realPayroll = await team.getPayroll(t.tid);
		let picker = makeAiCapExceptionPicker({
			t,
			roster,
			payroll: realPayroll,
			gm,
		});

		const { playersForTeam, traitValues } = sortFreeAgentsForTeam({
			t,
			gm,
			playersSorted: freeAgents,
			playersOnRoster: roster,
			getTraitFactor,
		});

		// Up to 3 offers a day for a team that needs players, 2 with a couple of open spots, else 1
		const open = maxRosterSize - roster.length;
		let numOffers =
			roster.length < minRosterSize ? 3 : open >= 3 ? 2 : open >= 1 ? 1 : 1;
		if (!inFreeAgency) {
			numOffers = 1;
		}
		const priceWeight =
			PRICE_WEIGHT[t.strategy === "rebuilding" ? "rebuilding" : "contending"];
		const values = roster.map((p) => traitValues?.get(p as any) ?? p.value);
		const offered = new Set<number>();

		for (let k = 0; k < numOffers; k++) {
			const edge = rotationEdge(values);
			const worst = values.length > 0 ? Math.min(...values) : -Infinity;
			const rosterCount = values.length;
			let best:
				| {
						p: Player;
						utility: number;
						ask: number;
						exp: number;
				  }
				| undefined;
			let looked = 0;
			for (const p of playersForTeam) {
				if (looked >= CANDIDATES) {
					break;
				}
				if (offered.has(p.pid) || p.twoWay) {
					continue;
				}
				// Buyout market: bought out veterans only look at contenders
				if (isBuyoutPlayer(p) && t.strategy !== "contending") {
					continue;
				}
				looked += 1;
				const demand = getContractDemand(p);
				const ask = demand.amount;
				const value = traitValues?.get(p) ?? p.value;
				const years = capYearsForAge(p, demand.exp - contractStart + 1);
				const exp = contractStart + years - 1;

				if (ask <= minContract) {
					// Minimum contracts: to fill out the roster, or someone better than the team's worst player (cut later, before the
					// preseason or the next game day). Stops rosters piling up minimum deals (docs/audit-free-agency.md #9)
					const fill = rosterCount < maxRosterSize - 2;
					const upgrade = rosterCount < maxRosterSize && value > worst + 3;
					if (!fill && !upgrade) {
						continue;
					}
					if (
						g.get("salaryCapType") === "hard" &&
						payroll + minContract > g.get("salaryCap")
					) {
						continue;
					}
					const utility = value - Math.max(edge, worst) + (fill ? 1 : 0);
					if (rosterCount >= minRosterSize && utility <= 0 && !fill) {
						continue;
					}
					if (!best || utility > best.utility) {
						best = { p, utility, ask, exp };
					}
					continue;
				}

				if (rosterCount >= maxRosterSize && value <= worst + 3) {
					continue;
				}
				const gain = value - edge;
				const priceShare =
					(ask - minContract) / Math.max(1, maxContract - minContract);
				const utility =
					gain -
					priceWeight * priceShare +
					(rosterCount < minRosterSize ? 3 : 0);
				if (utility <= 0 && rosterCount >= minRosterSize) {
					continue;
				}
				if (best && utility <= best.utility) {
					continue;
				}
				// Can the team get anywhere near his price?
				const budget = getBudget(t, payroll, p, picker, exp);
				if (
					budget.amount <
					ask * (lastDays ? 0.5 : getAgentInfo(p).acceptFloor)
				) {
					continue;
				}
				best = { p, utility, ask, exp };
			}

			if (!best) {
				// Career Aging: with nobody else to sign, a useful veteran on a one season minimum deal
				if (k === 0 && careerAgingOn()) {
					const vet = veteranMinimumSigning(
						t,
						roster,
						freeAgents.filter((p) => !offered.has(p.pid) && !p.twoWay),
						payroll,
					);
					if (vet) {
						vetSignings.push({ t, p: vet });
					}
				}
				break;
			}

			const { p, ask } = best;
			let { exp } = best;
			offered.add(p.pid);
			const { mult: moodMult, mood } = await getMoodPrice(p, t.tid);
			const playerMax = getPlayerMaxContract(p);
			let amount = Math.min(playerMax, Math.round(ask * moodMult));
			let exception: FaOffer["exception"];
			let mult = moodMult;
			let terms: ContractTerms | undefined;
			if (ask > minContract) {
				const budget = getBudget(t, payroll, p, picker, exp);
				if (budget.amount < amount) {
					amount = Math.floor(budget.amount);
				}
				exception =
					budget.exception && amount + payroll > g.get("salaryCap")
						? budget.exception
						: undefined;
				if (exception) {
					exp = Math.min(exp, exception.exp);
				}
				if (amount <= minContract) {
					continue;
				}
				// The AI pays for the terms it asks for, like the user does (docs/audit-free-agency.md #7)
				if (featureOn("contractOptions")) {
					const years = exp - contractStart + 1;
					const picked = pickAiContractTerms(p, { amount, exp });
					if (picked) {
						const priced = applyTermsToAmount(amount, picked, years);
						if (priced <= budget.amount && priced <= playerMax) {
							terms = picked;
							amount = priced;
							mult *= getContractTermsFactor(picked, years);
						}
					}
				}
			} else {
				amount = minContract;
				mult = 1;
			}

			const list = offers.get(p.pid) ?? [];
			list.push({
				tid: t.tid,
				amount,
				exp,
				terms,
				mult,
				mood,
				exception,
				payrollBefore: realPayroll,
			});
			offers.set(p.pid, list);

			// Plan the next offer as if this one is taken
			values.push(traitValues?.get(p) ?? p.value);
			if (amount > minContract) {
				payroll += amount;
				if (exception) {
					picker = undefined;
				}
			}
		}
	}

	return { offers, vetSignings };
};

// He takes the best offer (money over mood) once it reaches his agent's share of his ask. Returns the offer taken, if any
const chooseOffer = (
	p: Player,
	list: FaOffer[],
	rank: number,
): FaOffer | "wait" | undefined => {
	const ask = getContractDemand(p).amount;
	const sorted = orderBy(
		list,
		[(o) => o.amount / o.mult, (o) => o.mood],
		["desc", "desc"],
	);
	const style = getAgentStyle(p);
	const days = p.numDaysFreeAgent;
	if (
		g.get("phase") === PHASE.FREE_AGENCY &&
		rank < 50 &&
		ask > g.get("minContract") &&
		list.length < 2 &&
		days < getAgentInfo(p).waitDays &&
		g.get("daysLeft") > 3
	) {
		return "wait";
	}
	let share = getAcceptShare(style, days);
	// The last 3 days of free agency: he takes what's there rather than go unsigned into the season
	if (g.get("phase") === PHASE.FREE_AGENCY && g.get("daysLeft") <= 3) {
		share = Math.min(share, 0.5);
	}
	for (const offer of sorted) {
		if (
			ask <= g.get("minContract") ||
			offer.amount / offer.mult >= ask * share
		) {
			return offer;
		}
	}
};

// Still fits? Earlier signings today may have used the space or the exception
export const offerStillFits = async (offer: {
	tid: number;
	amount: number;
	exceptionType?: string;
}) => {
	const minContract = g.get("minContract");
	if (offer.amount <= minContract) {
		return g.get("salaryCapType") !== "hard"
			? true
			: (await team.getPayroll(offer.tid)) + minContract <= g.get("salaryCap");
	}
	const payroll = await team.getPayroll(offer.tid);
	const salaryCapType = g.get("salaryCapType");
	if (salaryCapType === "none") {
		return true;
	}
	if (payroll + offer.amount <= g.get("salaryCap")) {
		return true;
	}
	if (salaryCapType === "hard" || !offer.exceptionType) {
		return false;
	}
	const t = await idb.cache.teams.get(offer.tid);
	if (!t) {
		return false;
	}
	return getAvailableCapExceptions(t, payroll).some(
		(e) => e.type === offer.exceptionType && e.amount >= offer.amount,
	);
};

export const signOffer = async (p: Player, offer: FaOffer, tid = offer.tid) => {
	const contract = {
		amount: offer.amount,
		exp: offer.exp,
		// (no terms in the offer: none, rather than letting sign pick some and raise the price of the offer)
		terms: offer.terms ?? {},
	};
	const payroll = await team.getPayroll(tid);
	// (an old team matching a restricted free agent's offer sheet uses his Bird rights, not cap space or an exception)
	const offering = tid === offer.tid;
	const exception =
		offering &&
		offer.amount > g.get("minContract") &&
		payroll + offer.amount > g.get("salaryCap") &&
		offer.exception
			? offer.exception.exception.type
			: undefined;
	await player.sign(p, tid, contract, g.get("phase"), exception);
	if (
		offering &&
		capExceptionsEnabled() &&
		offer.amount > g.get("minContract")
	) {
		await recordCapExceptionSigning(tid, {
			pid: p.pid,
			amount: offer.amount,
			exception,
			payroll,
		});
	}
	delete p.faOffers;
	await idb.cache.players.put(p);
	await team.rosterAutoSort(tid);
};

export const offersAutoSign = async () => {
	const phase = g.get("phase");
	if (phase === PHASE.AFTER_TRADE_DEADLINE) {
		// Buyout market: rebuilding teams buy out veterans before the day's offers, so contenders can bid for them
		await buyoutPass();
	}

	if (phase === PHASE.FREE_AGENCY) {
		// Offer sheets the user let run out
		await processOfferSheets();
	}

	const players = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);
	if (players.length === 0) {
		return;
	}
	// A restricted free agent with an offer sheet waiting for the user's match is off the market
	const freeAgents = orderBy(
		players.filter((p) => !p.rfa?.offerSheet),
		"value",
		"desc",
	);
	const day =
		phase === PHASE.FREE_AGENCY
			? FREE_AGENCY_DAYS - g.get("daysLeft") + 1
			: 100 + Math.max(...players.map((p) => p.numDaysFreeAgent), 0);

	const { offers, vetSignings } = await makeOffers(freeAgents);

	// League-wide rank by value, for who waits for more offers
	const rankByPid = new Map(
		orderBy(
			await idb.cache.players.indexGetAll("playersByTid", [
				PLAYER.FREE_AGENT,
				Infinity,
			]),
			"value",
			"desc",
		).map((p, i) => [p.pid, i]),
	);

	const signedTids = new Set<number>();
	for (const p of freeAgents) {
		const list = offers.get(p.pid);
		if (!list) {
			if (p.faOffers) {
				delete p.faOffers;
				await idb.cache.players.put(p);
			}
			continue;
		}
		let remaining = [...list];
		let signed = false;
		const choice = chooseOffer(p, remaining, rankByPid.get(p.pid) ?? Infinity);
		if (choice && choice !== "wait") {
			// Best first, skipping offers that no longer fit
			const order = [
				choice,
				...orderBy(
					remaining.filter((o) => o !== choice),
					(o) => o.amount / o.mult,
					"desc",
				),
			];
			const ask = getContractDemand(p).amount;
			let share = getAcceptShare(getAgentStyle(p), p.numDaysFreeAgent);
			if (phase === PHASE.FREE_AGENCY && g.get("daysLeft") <= 3) {
				share = Math.min(share, 0.5);
			}
			for (const offer of order) {
				if (
					offer !== choice &&
					ask > g.get("minContract") &&
					offer.amount / offer.mult < ask * share
				) {
					break;
				}
				if (
					!(await offerStillFits({
						tid: offer.tid,
						amount: offer.amount,
						exceptionType: offer.exception?.exception.type,
					}))
				) {
					remaining = remaining.filter((o) => o !== offer);
					continue;
				}
				// Restricted free agent: his old team can match (rfa.ts). "pending": the user decides, so not signed today
				const rfa = await rfaOfferAccepted(p, offer);
				if (rfa === "pending") {
					signed = true;
					break;
				}
				await signOffer(p, offer, rfa === "matched" ? p.rfa!.tid : offer.tid);
				signedTids.add(offer.tid);
				signed = true;
				break;
			}
		}
		if (!signed) {
			p.faOffers = remaining.map((o) => ({
				tid: o.tid,
				amount: o.amount,
				exp: o.exp,
				mult: Math.round(o.mult * 1000) / 1000,
				day,
			}));
			await idb.cache.players.put(p);
		}
	}

	// Career Aging: veterans on one season minimum deals, if still free
	for (const { t, p } of vetSignings) {
		if (p.tid !== PLAYER.FREE_AGENT || signedTids.has(t.tid)) {
			continue;
		}
		await player.sign(
			p,
			t.tid,
			{ amount: g.get("minContract"), exp: getContractStartSeason() },
			g.get("phase"),
		);
		delete p.faOffers;
		await idb.cache.players.put(p);
		await team.rosterAutoSort(t.tid);
	}

	// Two-way contracts: AI teams fill their two-way spots with young players
	await twoWayPass();
};
