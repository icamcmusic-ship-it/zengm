import { PLAYER } from "../../../common/constants.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import madeHof from "./madeHof.ts";
import type { Conditions, Player } from "../../../common/types.ts";
import { player } from "../index.ts";
import addAward from "./addAward.ts";
import { endContractEarly, updateOwedByTids } from "../contract/index.ts";
import type { RetireReason } from "../../../common/careerEndings.ts";
import {
	assignPostCareer,
	careerEndingsOn,
	careerSummary,
	logRetirement,
} from "./careerEndings.ts";
import { featureOption } from "../../util/nativeFeatures.ts";
import {
	getContractExp,
	getCurrentContract,
} from "../../../common/contracts.ts";
import { advOnRetire } from "./advStatsStorage.ts";
import { storeHofStoryAtInduction } from "../../util/hofStory.ts";
import { hofBallotOn } from "../hallOfFame/index.ts";
import { endRunningStreaks } from "./featLedger.ts";
import { noteRetired } from "./livingRetired.ts";

// Medical retirement with the cap hit option: his team keeps owing next season's salary (as for a released player, so it counts against
// its payroll and comes off after a season), and the rest is gone. False if there's nothing left after this season.
const medicalCapHit = (p: Player) => {
	const season = g.get("season");
	const contract = getCurrentContract(p);
	if (!contract || p.tid < 0 || getContractExp(contract) <= season) {
		return false;
	}
	contract.amounts = contract.amounts.slice(0, season + 2 - contract.start);
	if (contract.guaranteed) {
		contract.guaranteed = contract.guaranteed.slice(0, contract.amounts.length);
	}
	delete contract.option;
	contract.endedEarly = {
		season,
		phase: g.get("phase"),
		reason: "released",
		tid: p.tid,
	};
	updateOwedByTids(p);
	return true;
};
/**
 * Have a player retire, including all event and HOF bookkeeping.
 *
 * This just updates a player object. You need to write it to the database after.
 *
 * @memberOf core.player
 * @param {IDBTransaction} ot An IndexedDB transaction on events.
 * @param {Object} p Player object.
 * @return {Object} p Updated (retired) player object.
 */
const retire = async (
	p: Player,
	conditions?: Conditions,
	{
		logRetiredEvent = true,
		forceHofNotification = false,
		died = false,
		reason,
	}: {
		logRetiredEvent?: boolean;
		forceHofNotification?: boolean;
		died?: boolean;
		// Why he retired (shouldRetire.ts retireDecision), stored on him and, with Career Endings, in the news
		reason?: RetireReason;
	} = {},
) => {
	const endings = careerEndingsOn() && !died;
	// Before his contract ends, for the money he leaves on the table
	const summary = endings ? careerSummary(p) : undefined;
	if (conditions && logRetiredEvent) {
		logRetirement(p, reason, summary, conditions);
	}
	if (reason !== undefined && !died) {
		p.retireReason = reason;
	} else {
		delete p.retireReason;
	}
	delete p.lastSeason;

	// Add to Hall of Fame? With the Hall of Fame Ballot (League Extras) he is voted in later instead (core/hallOfFame)
	let inducted = false;
	if (conditions && !p.hof && !hofBallotOn() && madeHof(p)) {
		p.hof = 1;
		inducted = true;
		addAward(p, {
			season: g.get("season"),
			type: "Inducted into the Hall of Fame",
		});

		logEvent(
			{
				type: "hallOfFame",
				text: `<a href="${helpers.leagueUrl(["player", p.pid])}">${
					p.firstName
				} ${p.lastName}</a> was inducted into the <a href="${helpers.leagueUrl([
					"hall_of_fame",
				])}">Hall of Fame</a>.`,
				showNotification:
					p.statsTids.includes(g.get("userTid")) || forceHofNotification,
				pids: [p.pid],
				tids: p.statsTids,
				score: 20,
			},
			conditions,
		);
	}

	// Any remaining seasons on his contract won't be paid. Contracts owed by teams that released him are still owed.
	// Career Endings "Medical Retirement Cap Hit": a medical retirement still counts against his team for one more season
	if (
		!(
			endings &&
			reason === "medical" &&
			featureOption<boolean>("careerEndingsMedicalCapHit") &&
			medicalCapHit(p)
		)
	) {
		endContractEarly(p, {
			season: g.get("season"),
			phase: g.get("phase"),
			reason: died ? "died" : "retired",
		});
	}
	delete p.contractDemand;

	p.tid = PLAYER.RETIRED;
	p.retiredYear = g.get("season");
	noteRetired(p.pid);
	// Advanced Tracking Stats: his tracking folded into a career total ("Keep Career Tracking for Retired Players"), or only his last
	// few seasons keep their records (setting off)
	await advOnRetire(p);
	p.injury = {
		type: "Healthy",
		gamesRemaining: 0,
	};
	p.numDaysFreeAgent = 0;
	p.gamesUntilTradable = 0;
	// Feat Rarity & Streaks: his running streaks end
	endRunningStreaks(p.pid);
	delete p.numPlayersTradedAwayNormalized;

	await player.checkJerseyNumberRetirement(p);

	// Career Endings: TV analyst, team ambassador or scout (decided once, seeded)
	if (endings) {
		assignPostCareer(p);
	}

	// His plaque text and induction speech, written once now (with his career complete) and stored on him
	if (inducted) {
		// Inducted because he died (killOne sets diedYear right after this, to the same season): the words say it was posthumous
		if (died && p.diedYear === undefined) {
			p.diedYear = g.get("season");
		}
		await storeHofStoryAtInduction(p);
	}
};

export default retire;
