import { PHASE } from "../../../common/constants.ts";
import type { MinimalPlayerRatings } from "../../../common/types.ts";
import { g, helpers } from "../../util/index.ts";
import genRatingsBaseball from "./genRatings.baseball.ts";
import genRatingsBasketball from "./genRatings.basketball.ts";
import genRatingsFootball from "./genRatings.football.ts";
import genRatingsHockey from "./genRatings.hockey.ts";
import pos from "./pos.ts";
import { bySport } from "../../../common/sportFunctions.ts";
import { syncExpandedToCompat } from "./expandedRatings.ts";

const genRatings = (
	season: number,
	scoutingLevel: number,
	_hgtOverride?: undefined,
	// Basketball: where he is from (prospect variety's regional tilts)
	origin?: { country?: string },
) => {
	const { heightInInches, ratings, apeIndex, build, genVar } = bySport<{
		heightInInches: number;
		ratings: MinimalPlayerRatings;
		// Basketball: his ape index (inches) and the player type his ratings were drawn for
		apeIndex?: number;
		build?: string;
		// Basketball: prospect variety seed (common/prospectVariety.ts)
		genVar?: unknown;
	}>({
		baseball: genRatingsBaseball(season, scoutingLevel),
		basketball: genRatingsBasketball(season, scoutingLevel, undefined, origin),
		football: genRatingsFootball(season, scoutingLevel),
		hockey: genRatingsHockey(season, scoutingLevel),
	});

	// Should correspond to defaultGameAttributes.draftAges[0], but maybe they will diverge in the future..
	const DEFAULT_AGE = bySport({
		baseball: 18,
		basketball: 19,
		football: 21,
		hockey: 18,
	});

	// Apply bonus/penalty based on age, to simulate extra/fewer years of development that a player should have gotten. For older players, this is bounded by an upper limit, because players stop developing eventually. You might think player.develop should be used here, at least for old players, but that would result in old players all being horrible, which is no fun.
	const age = helpers.bound(g.get("draftAges")[0], -Infinity, 30);
	const ageDiff = age - DEFAULT_AGE;
	if (ageDiff !== 0) {
		const exponent = bySport({
			baseball: 0.75,
			basketball: 0.8,
			football: 1,
			hockey: 0.75,
		});

		const scale = Math.round(
			3 * Math.sign(ageDiff) * Math.abs(ageDiff) ** exponent,
		);

		const rtgs = bySport({
			baseball: [
				"hpw",
				"con",
				"eye",
				"gnd",
				"fly",
				"thr",
				"cat",
				"ppw",
				"ctl",
				"mov",
				"endu",
			],
			basketball: [
				"stre",
				"endu",
				"ins",
				"dnk",
				"ft",
				"fg",
				"tp",
				"oiq",
				"diq",
			],
			football: [
				"stre",
				"endu",
				"thv",
				"thp",
				"tha",
				"bsc",
				"elu",
				"rtr",
				"hnd",
				"rbk",
				"pbk",
				"pcv",
				"tck",
				"prs",
				"rns",
				"kpw",
				"kac",
				"ppw",
				"pac",
			],
			hockey: [
				"stre",
				"endu",
				"pss",
				"wst",
				"sst",
				"stk",
				"oiq",
				"chk",
				"blk",
				"fcf",
				"diq",
				"glk",
			],
		});

		const rtgsDevelopSlow = bySport({
			baseball: ["spd"],
			basketball: ["spd", "jmp", "drb", "pss", "reb"],
			football: ["spd"],
			hockey: ["spd"],
		});

		for (const rtg of rtgs) {
			(ratings as any)[rtg] = helpers.bound(
				(ratings as any)[rtg] + scale,
				0,
				100,
			);
		}

		// Expanded ratings: perimeter and interior defense move with diq, ball security with the skills; the other pairs re-split
		// around their compat values (reb, fg + tp) in syncExpandedToCompat
		if (__SPORT === "basketball" && typeof (ratings as any).pdef === "number") {
			for (const rtg of ["pdef", "idef", "bsc"]) {
				(ratings as any)[rtg] = helpers.bound(
					(ratings as any)[rtg] + scale,
					0,
					100,
				);
			}
		}

		for (const rtg of rtgsDevelopSlow) {
			(ratings as any)[rtg] = helpers.bound(
				(ratings as any)[rtg] + Math.round(scale / 2),
				0,
				100,
			);
		}

		// (after the slow ones, reb is one of them)
		if (__SPORT === "basketball" && typeof (ratings as any).pdef === "number") {
			syncExpandedToCompat(ratings);
		}
	}

	// Higher fuzz for draft prospects
	let factor = 1;
	if (g.get("phase") >= PHASE.RESIGN_PLAYERS) {
		if (season === g.get("season") + 2) {
			factor = Math.sqrt(2);
		} else if (season >= g.get("season") + 3) {
			factor = 2;
		}
	} else {
		if (season === g.get("season") + 1) {
			factor = Math.sqrt(2);
		} else if (season >= g.get("season") + 2) {
			factor = 2;
		}
	}
	ratings.fuzz *= factor;

	// (posaudit: his listed height for the position's height gates)
	ratings.pos = pos(ratings, undefined, { listedInches: heightInInches });

	return {
		heightInInches,
		ratings,
		apeIndex,
		build,
		genVar,
		// genPos,
	};
};

export default genRatings;
