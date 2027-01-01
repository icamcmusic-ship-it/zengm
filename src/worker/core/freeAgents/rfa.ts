// Realistic Free Agency, option Restricted Free Agency (faRfa): a player coming off his rookie contract gets a qualifying offer from
// his team, which makes him a restricted free agent. Another team's offer he accepts is an offer sheet his old team can match (AI:
// at once, by value; the user: within 2 days, on the Free Agent Offers page). Unsigned at the end of free agency, he takes the
// qualifying offer, a one season deal. Cap holds and Bird rights (option faCapHolds) live here too: the holds the user's unsigned
// players keep, renouncing them, and the end of free agency. See docs/native-features.md.
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import type { Player } from "../../../common/types.ts";
import { SECOND_APRON_FACTOR } from "../../../common/capExceptions.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";
import {
	capExceptionsEnabled,
	recordCapExceptionSigning,
} from "../contract/capExceptions.ts";
import sign from "../player/sign.ts";
import release from "../player/release.ts";
import moodInfo from "../player/moodInfo.ts";
import getPayroll from "../team/getPayroll.ts";
import rosterAutoSort from "../team/rosterAutoSort.ts";
const player = { sign, release, moodInfo };
const team = { getPayroll, rosterAutoSort };
import {
	capHoldsOn,
	getBirdTier,
	getCapHoldAmount,
	getPlayerMaxContract,
	getPriorSalary,
	getYearsOfService,
	rfaOn,
} from "./faRealism.ts";
import { offerStillFits, type FaOffer } from "./offers.ts";
import { getCapHolds } from "./capHolds.ts";
export { getCapHolds };

// Days the user has to match an offer sheet
export const OFFER_SHEET_DAYS = 2;

const playerLink = (p: Player) =>
	`<a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${p.lastName}</a>`;
const teamName = (tid: number) => {
	const t = g.get("teamInfoCache")[tid];
	return t ? `${t.region} ${t.name}` : "team";
};
const teamLink = (tid: number) =>
	`<a href="${helpers.leagueUrl(["roster", `${g.get("teamInfoCache")[tid]?.abbrev}_${tid}`, g.get("season")])}">${teamName(tid)}</a>`;

// Coming off a rookie contract, early in his career
export const isRfaEligible = (p: Player) => {
	if (!rfaOn()) {
		return false;
	}
	const contract = getCurrentContract(p) ?? p.contracts.at(-1);
	return (
		contract?.type === "rookie" &&
		p.draft.round >= 1 &&
		getYearsOfService(p) <= 5
	);
};

export const getQualifyingOfferAmount = (p: Player) =>
	helpers.bound(
		helpers.roundContract(
			Math.max(1.3 * getPriorSalary(p), 1.5 * g.get("minContract")),
		),
		g.get("minContract"),
		getPlayerMaxContract(p, true),
	);

// League year a new contract would start in, which is what holds and qualifying offers are for
const leagueYear = () => g.get("season") + 1;

export const tenderQualifyingOffer = (p: Player, tid: number) => {
	p.rfa = { tid, season: leagueYear(), qo: getQualifyingOfferAmount(p) };
};

export const rfaActive = (p: Player) =>
	p.rfa !== undefined &&
	p.rfa.season === getContractStartSeason() &&
	g.get("phase") >= PHASE.RESIGN_PLAYERS;

// Cap hold for one of the user's expiring players, set when the re-signing phase starts
export const setCapHold = (p: Player, tid: number) => {
	if (!capHoldsOn()) {
		return;
	}
	const bird = getBirdTier(p, tid);
	const rookieScale =
		(getCurrentContract(p) ?? p.contracts.at(-1))?.type === "rookie";
	p.capHold = {
		tid,
		season: leagueYear(),
		bird,
		amount: getCapHoldAmount(
			bird,
			getPriorSalary(p),
			getPlayerMaxContract(p, true),
			rookieScale,
		),
	};
};

// The user gives up his rights to a player: the cap hold, Bird rights and (restricted free agent) the right to match go away. During
// the re-signing phase this also ends the negotiation, so he's an ordinary free agent
export const renounce = async (pid: number) => {
	const p = await idb.cache.players.get(pid);
	if (!p || p.tid !== PLAYER.FREE_AGENT) {
		return "He isn't one of your free agents.";
	}
	const tid = p.capHold?.tid ?? p.rfa?.tid;
	if (tid === undefined || !g.get("userTids").includes(tid)) {
		return "You have no rights to renounce on him.";
	}
	delete p.capHold;
	delete p.rfa;
	await idb.cache.players.put(p);
	const negotiation = await idb.cache.negotiations.get(pid);
	if (negotiation && negotiation.resigning) {
		await idb.cache.negotiations.delete(pid);
	}
	await logEvent({
		type: "offerSheet",
		text: `The ${teamLink(tid)} renounced their rights to ${playerLink(p)}.`,
		pids: [p.pid],
		tids: [tid],
		showNotification: false,
	});
};

// An AI team matches an offer sheet for a player it values: one of its 6 best (3 best into the luxury tax), not past the 2nd apron
export const aiMatches = async (
	p: Player,
	offer: Pick<FaOffer, "amount" | "exp">,
	tid: number,
) => {
	const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
	const rank = roster.filter((p2) => p2.value > p.value).length;
	const payrollAfter = (await team.getPayroll(tid)) + offer.amount;
	if (offer.amount > getPlayerMaxContract(p, true)) {
		return false;
	}
	// (Bird rights don't go over a hard cap, same for the user in decideOfferSheet)
	if (g.get("salaryCapType") === "hard" && payrollAfter > g.get("salaryCap")) {
		return false;
	}
	if (rank < 3) {
		return payrollAfter <= SECOND_APRON_FACTOR * g.get("luxuryPayroll");
	}
	return rank < 6 && payrollAfter <= g.get("luxuryPayroll");
};

// A restricted free agent accepted an offer (offers.ts): "proceed" signs him with the offering team, "matched" with his old team (AI
// matched), "pending" leaves him unsigned while the user decides
export const rfaOfferAccepted = async (
	p: Player,
	offer: Pick<FaOffer, "tid" | "amount" | "exp" | "exception" | "terms">,
): Promise<"proceed" | "matched" | "pending"> => {
	if (!p.rfa || !rfaActive(p) || p.rfa.tid === offer.tid) {
		return "proceed";
	}
	const tid = p.rfa.tid;
	if (userRunsTeam(tid)) {
		if (p.rfa.offerSheet) {
			return "pending";
		}
		p.rfa.offerSheet = {
			tid: offer.tid,
			amount: offer.amount,
			exp: offer.exp,
			deadline: Math.max(0, g.get("daysLeft") - OFFER_SHEET_DAYS),
			...(offer.exception?.exception
				? { exception: offer.exception.exception.type }
				: undefined),
			...(offer.terms ? { terms: offer.terms } : undefined),
		};
		await idb.cache.players.put(p);
		await logEvent({
			type: "offerSheet",
			text: `${playerLink(p)} signed an offer sheet with the ${teamLink(offer.tid)}: ${helpers.formatCurrency(offer.amount / 1000, "M")}/year through ${offer.exp}. You have ${OFFER_SHEET_DAYS} days to <a href="${helpers.leagueUrl(["free_agent_offers"])}">match it</a>.`,
			pids: [p.pid],
			tids: [tid, offer.tid],
			showNotification: true,
			saveToDb: true,
		});
		return "pending";
	}
	const match = await aiMatches(p, offer, tid);
	await logEvent({
		type: "offerSheet",
		text: match
			? `The ${teamLink(tid)} matched the ${teamLink(offer.tid)}'s offer sheet to restricted free agent ${playerLink(p)} (${helpers.formatCurrency(offer.amount / 1000, "M")}/year through ${offer.exp}).`
			: `The ${teamLink(tid)} declined to match the ${teamLink(offer.tid)}'s offer sheet to restricted free agent ${playerLink(p)}.`,
		pids: [p.pid],
		tids: [tid, offer.tid],
		showNotification: false,
	});
	if (!match) {
		delete p.rfa;
	}
	return match ? "matched" : "proceed";
};

const signSheet = async (
	p: Player,
	tid: number,
	sheet: NonNullable<NonNullable<Player["rfa"]>["offerSheet"]>,
	// The offering team signs him with cap space or this exception (not when his old team matches with his Bird rights)
	offering: boolean,
) => {
	const payroll = await team.getPayroll(tid);
	const exception =
		offering &&
		sheet.exception &&
		sheet.amount > g.get("minContract") &&
		payroll + sheet.amount > g.get("salaryCap")
			? sheet.exception
			: undefined;
	await player.sign(
		p,
		tid,
		// (the price of the terms is in the amount already)
		{ amount: sheet.amount, exp: sheet.exp, terms: sheet.terms ?? {} },
		g.get("phase"),
		exception,
	);
	if (
		offering &&
		capExceptionsEnabled() &&
		sheet.amount > g.get("minContract")
	) {
		await recordCapExceptionSigning(tid, {
			pid: p.pid,
			amount: sheet.amount,
			exception,
			payroll,
		});
	}
	delete p.faOffers;
	await idb.cache.players.put(p);
	await team.rosterAutoSort(tid);
};

// The user matches (or not) an offer sheet
export const decideOfferSheet = async (pid: number, match: boolean) => {
	const p = await idb.cache.players.get(pid);
	if (
		!p ||
		p.tid !== PLAYER.FREE_AGENT ||
		!p.rfa?.offerSheet ||
		!g.get("userTids").includes(p.rfa.tid)
	) {
		return "There is no offer sheet to decide on.";
	}
	const sheet = p.rfa.offerSheet;
	const oldTid = p.rfa.tid;
	if (match) {
		// Matching uses his Bird rights: allowed over the cap (not over a hard cap)
		if (
			g.get("salaryCapType") === "hard" &&
			(await team.getPayroll(oldTid)) + sheet.amount > g.get("salaryCap")
		) {
			return "Matching would put you over the hard cap.";
		}
		delete p.rfa;
		delete p.capHold;
		await signSheet(p, oldTid, sheet, false);
	} else {
		// The offering team may have spent its space since
		if (
			!(await offerStillFits({
				tid: sheet.tid,
				amount: sheet.amount,
				exceptionType: sheet.exception,
			}))
		) {
			delete p.rfa.offerSheet;
			await idb.cache.players.put(p);
			return;
		}
		delete p.rfa;
		delete p.capHold;
		await signSheet(p, sheet.tid, sheet, true);
	}
	await logEvent({
		type: "offerSheet",
		text: match
			? `The ${teamLink(oldTid)} matched the ${teamLink(sheet.tid)}'s offer sheet to ${playerLink(p)}.`
			: `The ${teamLink(oldTid)} declined to match the ${teamLink(sheet.tid)}'s offer sheet to ${playerLink(p)}, who signs with them.`,
		pids: [p.pid],
		tids: [oldTid, sheet.tid],
		showNotification: false,
	});
};

// Each day of free agency: offer sheets the user let run out are declined
export const processOfferSheets = async (final: boolean = false) => {
	for (const p of await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	)) {
		const sheet = p.rfa?.offerSheet;
		if (sheet && (final || g.get("daysLeft") <= sheet.deadline)) {
			await decideOfferSheet(p.pid, false);
		}
	}
};

// End of free agency (before the preseason): pending offer sheets are declined, restricted free agents nobody signed take their
// qualifying offer (if his team has a roster spot, or it's an AI team, which cuts to the maximum, and it fits under a hard cap), and cap holds end
export const endOfFreeAgency = async () => {
	await processOfferSheets(true);
	for (const p of await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	)) {
		if (p.rfa && rfaActive(p)) {
			const tid = p.rfa.tid;
			const t = await idb.cache.teams.get(tid);
			const rosterSize = (
				await idb.cache.players.indexGetAll("playersByTid", tid)
			).filter((p2) => !p2.twoWay).length;
			if (
				t &&
				!t.disabled &&
				(!userRunsTeam(tid) || rosterSize < g.get("maxRosterSize")) &&
				(g.get("salaryCapType") !== "hard" ||
					(await team.getPayroll(tid)) + p.rfa.qo <= g.get("salaryCap"))
			) {
				const qo = p.rfa.qo;
				delete p.rfa;
				delete p.capHold;
				await player.sign(
					p,
					tid,
					{ amount: qo, exp: getContractStartSeason(), qualifyingOffer: true },
					g.get("phase"),
				);
				delete p.faOffers;
				await logEvent({
					type: "offerSheet",
					text: `Restricted free agent ${playerLink(p)} accepted the ${teamLink(tid)}'s qualifying offer (${helpers.formatCurrency(qo / 1000, "M")} for one season).`,
					pids: [p.pid],
					tids: [tid],
					showNotification: false,
				});
				await team.rosterAutoSort(tid);
			}
		}
		if (p.capHold || p.rfa || p.faOffers) {
			delete p.capHold;
			delete p.rfa;
			delete p.faOffers;
		}
		await idb.cache.players.put(p);
	}
};
