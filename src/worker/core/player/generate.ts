import genRatings from "./genRatings.ts";
import { g } from "../../util/index.ts";
import type {
	MinimalPlayerRatings,
	NonEmptyArray,
	PlayerWithoutKey,
	Race,
} from "../../../common/types.ts";
import genWeight from "./genWeight.ts";
import genMoodTraits from "./genMoodTraits.ts";
import { generateFace } from "../../util/face.ts";
import { markGenerated } from "./subRatings.ts";
import type { GenVariety } from "../../../common/prospectVariety.ts";

const generate = (
	tid: number,
	age: number,
	draftYear: number,
	newLeague: boolean,
	scoutingLevel: number,
	{
		college,
		country,
		firstName,
		lastName,
		race,
	}: {
		college: string;
		country: string;
		firstName: string;
		lastName: string;
		race: Race;
	} = {
		college: "College",
		country: "Country",
		firstName: "FirstName",
		lastName: "LastName",
		race: "asian",
	},
): PlayerWithoutKey => {
	const generated = genRatings(
		newLeague ? g.get("startingSeason") : draftYear,
		scoutingLevel,
		undefined,
		{ country },
	);
	const { heightInInches, ratings, build } = generated;
	// Basketball prospect variety (common/prospectVariety.ts): his seed, for his development rates
	const genVar = (generated as { genVar?: GenVariety }).genVar;
	// lastName += `-${genPos}`;

	const weight = genWeight(
		ratings.hgt,
		(ratings as any).stre,
		undefined,
		__SPORT === "basketball" ? { heightInInches, build } : undefined,
	);

	let actualHeightInInches = g.get("heightFactor") * heightInInches;
	if (g.get("gender") === "female") {
		// Ratio comes from average USA stats
		actualHeightInInches *= 0.92;
	}
	actualHeightInInches = Math.round(actualHeightInInches);

	const ratingsArray: NonEmptyArray<MinimalPlayerRatings> = [ratings];

	const p = {
		awards: [],
		born: {
			year: g.get("season") - age,
			loc: country,
		},
		college,
		contractDemand: {
			amount: g.get("minContract"),
			exp: g.get("season") + 1,
		},
		contracts: [],
		draft: {
			round: 0,
			pick: 0,
			tid: -1,
			originalTid: -1,
			year: draftYear,
			pot: 0,
			ovr: 0,
			skills: [],
		},
		face: generateFace({
			race,
			age,
			country,
			height: actualHeightInInches,
			weight,
		}),
		firstName,
		gamesUntilTradable: 0,
		hgt: actualHeightInInches,
		imgURL: "",
		injury: {
			type: "Healthy",
			gamesRemaining: 0,
		},
		injuries: [],
		lastName,
		moodTraits: genMoodTraits(),
		numDaysFreeAgent: 0,
		ptModifier: 1,
		relatives: [],
		ratings: ratingsArray,
		retiredYear: Infinity,
		rosterOrder: 666, // Will be set later
		stats: [],
		statsTids: [],
		tid,
		transactions: [],
		weight,
		yearsFreeAgent: 0,

		// These should be set by updateValues after player is completely done (automatic in develop)
		value: 0,
		valueNoPot: 0,
		valueFuzz: 0,
		valueNoPotFuzz: 0,
		...(genVar ? { genVar } : {}),
	};

	// Sub-ratings: his seed (from what was drawn above, so no random number is drawn); his shape is made at his first development
	if (__SPORT === "basketball") {
		markGenerated(p);
	}

	return p;
};

export default generate;
