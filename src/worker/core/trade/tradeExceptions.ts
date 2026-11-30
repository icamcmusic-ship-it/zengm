// Trade Exceptions (League Extras): a traded player exception (TPE), like the NBA's. With a soft cap, a team over the cap that
// sends out more salary than it takes back in a trade keeps an exception for the difference, good for one year. Later it can
// take in one player whose salary fits the exception without matching salaries (the rest of that trade still has to match).
// Using it takes the player's salary off the exception, and what's left stays until it expires.
import { PHASE } from "../../../common/constants.ts";
import type { Phase, Team } from "../../../common/types.ts";
import type { TradeException } from "../../../common/capExceptions.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";

export const tradeExceptionsEnabled = () =>
	featureOn("tradeExceptions") && g.get("salaryCapType") === "soft";

const isActive = (tpe: TradeException, season: number, phase: Phase) =>
	tpe.amount >= g.get("minContract") &&
	(season < tpe.expiresSeason ||
		(season === tpe.expiresSeason && phase < tpe.expiresPhase));

// Unexpired exceptions, biggest first
export const getActiveTradeExceptions = (t: Pick<Team, "capExceptions">) => {
	if (!tradeExceptionsEnabled()) {
		return [];
	}
	const season = g.get("season");
	const phase = g.get("phase");
	return (t.capExceptions?.trade ?? [])
		.filter((tpe) => isActive(tpe, season, phase))
		.toSorted((a, b) => b.amount - a.amount);
};

// Pure rule, like pickTradeDisabledPlayerException: which received player (the most expensive that works) a team over the cap
// can take in with one of its exceptions, so that the rest of what it receives is under the cap or matched. Amounts in thousands
export const pickTradeExceptionUse = ({
	exceptions,
	payrollBefore,
	received,
	sentTotal,
	salaryCap,
	softCapTradeSalaryMatch,
}: {
	exceptions: Pick<TradeException, "id" | "amount">[];
	payrollBefore: number;
	received: { pid: number; amount: number }[];
	sentTotal: number;
	salaryCap: number;
	softCapTradeSalaryMatch: number;
}) => {
	const receivedTotal = received.reduce((sum, p) => sum + p.amount, 0);
	let best: { pid: number; amount: number; id: number } | undefined;
	for (const p of received) {
		// The smallest exception it fits, so bigger ones are kept for bigger players
		const tpe = exceptions
			.filter((x) => x.amount >= p.amount)
			.toSorted((a, b) => a.amount - b.amount)[0];
		if (!tpe) {
			continue;
		}
		const rest = receivedTotal - p.amount;
		const ok =
			payrollBefore + rest - sentTotal <= salaryCap ||
			(sentTotal > 0
				? Math.floor((100 * rest) / sentTotal) <= softCapTradeSalaryMatch
				: rest === 0);
		if (ok && (!best || p.amount > best.amount)) {
			best = { pid: p.pid, amount: p.amount, id: tpe.id };
		}
	}
	return best;
};

export const pickTradeException = (
	t: Pick<Team, "capExceptions">,
	payrollBefore: number,
	received: { pid: number; amount: number }[],
	sentTotal: number,
) => {
	const exceptions = getActiveTradeExceptions(t);
	if (exceptions.length === 0) {
		return;
	}
	return pickTradeExceptionUse({
		exceptions,
		payrollBefore,
		received,
		sentTotal,
		salaryCap: g.get("salaryCap"),
		softCapTradeSalaryMatch: g.get("softCapTradeSalaryMatch"),
	});
};

// A new exception from a trade where a team over the cap sends out more salary than it takes back. Amounts in thousands
export const tradeExceptionAmount = ({
	payrollAfter,
	sentTotal,
	receivedTotal,
	salaryCap,
	minContract,
}: {
	payrollAfter: number;
	sentTotal: number;
	receivedTotal: number;
	salaryCap: number;
	minContract: number;
}) => {
	const amount = sentTotal - receivedTotal;
	if (payrollAfter <= salaryCap || amount < minContract) {
		return 0;
	}
	return amount;
};

// Exceptions last a year: until the same phase next season
export const grantTradeException = async (
	tid: number,
	amount: number,
	eid?: number,
) => {
	const t = await idb.cache.teams.get(tid);
	if (!t || amount <= 0) {
		return;
	}
	t.capExceptions ??= { uses: [] };
	const season = g.get("season");
	const phase = g.get("phase");
	// Expired ones are pruned here
	const trade = (t.capExceptions.trade ?? []).filter((tpe) =>
		isActive(tpe, season, phase),
	);
	trade.push({
		id: Math.max(-1, ...trade.map((tpe) => tpe.id)) + 1,
		amount,
		season,
		phase,
		expiresSeason: season + 1,
		expiresPhase: phase === PHASE.FREE_AGENCY ? PHASE.FREE_AGENCY : phase,
		eid,
	});
	t.capExceptions.trade = trade;
	await idb.cache.teams.put(t);
};

export const spendTradeException = async (
	tid: number,
	id: number,
	amount: number,
) => {
	const t = await idb.cache.teams.get(tid);
	const tpe = t?.capExceptions?.trade?.find((x) => x.id === id);
	if (!t || !tpe) {
		return;
	}
	tpe.amount -= amount;
	if (tpe.amount < g.get("minContract")) {
		t.capExceptions!.trade = t.capExceptions!.trade!.filter((x) => x.id !== id);
	}
	await idb.cache.teams.put(t);
};
