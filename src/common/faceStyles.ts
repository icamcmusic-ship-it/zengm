// Generation rules for the fork's face styles (League Extras "New Face Styles", key featureForkFaces): after facesjs picks a male
// face, its hair, facial hair and hair colour are re-picked from a catalogue that fits his hair texture (from his skin colour,
// facesjs' race palette), his age and a rarity tier, and the fork's other parts (eyes, noses, ears, lines, ...) are mixed in.
//
// Seeded from the face facesjs made (itself random), so this draws no random numbers of its own: no Math.random, no game
// randomness. Style frequency doesn't depend on the league's season. User choices are never touched: this runs only when a
// face is generated.
import type { FaceConfig } from "facesjs";
import {
	seededRandom,
	type FaceWithExtra,
	type ForkFaceExtra,
} from "./faceAging.ts";
import { addRandomForkParts, type FacePart } from "./faceParts.ts";
import { greyHair } from "./faceParts.suits.ts";

export type Rarity = "common" | "uncommon" | "rare";
export type Texture = "coily" | "curly" | "straight";
// young: mostly players under 27; mature: more likely after 30
type AgeFit = "young" | "mature" | "any";

type HairStyle = {
	id: string;
	textures: readonly Texture[];
	rarity: Rarity;
	age?: AgeFit;
	// Drawn behind the head with it (long locs, braids, long hair)
	hairBg?: string;
};

// Era curves (docs/face-ideas.md "Era appropriateness"): seasons a style peaked in. Within one it is ERA_PEAK times as likely,
// and it fades to ERA_FLOOR over ERA_FADE_SEASONS seasons away from it, so every style stays possible in every era. A style not
// listed has no era.
export const ERA_PEAK = 2.5;
export const ERA_FLOOR = 0.3;
export const ERA_FADE_SEASONS = 15;
export const HAIR_ERAS: Record<string, readonly (readonly [number, number])[]> =
	{
		afro: [[1966, 1980]],
		afro2: [[1966, 1980]],
		"fork-afro-pick": [[1968, 1979]],
		"fork-shag": [[1970, 1982]],
		"fork-shag-back": [[1970, 1982]],
		"fork-jheri-curl": [[1980, 1990]],
		high: [[1984, 1995]],
		"fork-high-top-slanted": [[1985, 1995]],
		"fork-flat-top": [[1984, 1995]],
		"fork-caesar": [[1990, 2002]],
		"fork-caesar-fade": [[1992, 2004]],
		cornrows: [[1998, 2008]],
		"fork-cornrows-zigzag": [[1999, 2008]],
		"fork-cornrows-ponytail": [[1999, 2008]],
		"fork-gelled-spikes": [[1998, 2008]],
		"fork-frosted-tips": [[1998, 2006]],
		spike: [[1996, 2008]],
		spike2: [[1996, 2008]],
		"fork-top-knot": [[2012, 2018]],
		"fork-half-up-bun": [[2012, 2018]],
		"fork-slick-part": [[1950, 1968]],
		"fork-ivy-league": [[1952, 1968]],
		"fork-crew-part": [[1950, 1972]],
		parted: [[1950, 1975]],
		"fork-pompadour": [
			[1952, 1964],
			[2010, 2016],
		],
		"fork-two-strand-twists": [[2016, 2035]],
		"fork-twists": [[2016, 2035]],
		"fork-twists-fade": [[2016, 2035]],
		"fork-sponge-twists": [[2012, 2030]],
		"fork-curtain-bangs": [[2018, 2035]],
		"fork-curtains": [[2018, 2035]],
		"fork-two-block": [[2016, 2035]],
		"fork-wolf-cut": [[2020, 2035]],
		"fork-textured-crop": [[2015, 2035]],
		"fork-locs-budding": [[2010, 2035]],
		"fork-starter-locs": [[2010, 2035]],
		"fork-locs-bun": [[2012, 2035]],
		"fork-waves-part": [[2000, 2035]],
		// Fades and line-ups: the modern barbershop (rarer before the late 80s, when afros and longer cuts were the norm)
		"fork-low-fade": [[1988, 2035]],
		"fork-high-fade": [[1988, 2035]],
		"fork-burst-fade": [[2005, 2035]],
		"fork-skin-fade-part": [[2008, 2035]],
		"fork-line-up": [[1988, 2035]],
		"fork-waves-fade": [[1995, 2035]],
		"fork-afro-taper": [[2014, 2035]],
		"crop-fade": [[2008, 2035]],
		"crop-fade2": [[2008, 2035]],
		"fauxhawk-fade": [[2008, 2020]],
		"tall-fade": [[1986, 1996]],
		curlyFade1: [[1995, 2035]],
		curlyFade2: [[1995, 2035]],
		blowoutFade: [[2010, 2035]],
	};

export const eraWeight = (id: string, season: number | undefined) => {
	const eras = HAIR_ERAS[id];
	if (season === undefined || !eras) {
		return 1;
	}
	let best = ERA_FLOOR;
	for (const [from, to] of eras) {
		const away = season < from ? from - season : season > to ? season - to : 0;
		best = Math.max(
			best,
			away === 0 ? ERA_PEAK : Math.max(ERA_FLOOR, 1 - away / ERA_FADE_SEASONS),
		);
	}
	return best;
};

// Facial hair by era: mustaches peaked in the 70s and early 80s, goatees and chin straps around 2000, full beards since the
// 2010s (same curve as hair)
const facialHairEra = (
	id: string,
): readonly (readonly [number, number])[] | undefined =>
	/^(mustache|fork-mustache|fork-walrus|fork-handlebar|fork-horseshoe|mutton|fork-mutton)/.test(
		id,
	)
		? [[1968, 1986]]
		: /^(goatee|fullgoatee|soul|chin-strap|fork-goatee|fork-chin)/.test(id)
			? [[1994, 2010]]
			: /^(beard|fork-full-beard|fork-beard|fork-boxed|fork-lineup-beard|fork-huge-beard)/.test(
						id,
				  )
				? [[2011, 2035]]
				: undefined;

const facialEraWeight = (id: string, season: number | undefined) => {
	const eras = facialHairEra(id);
	if (season === undefined || !eras) {
		return 1;
	}
	const [from, to] = eras[0]!;
	const away = season < from ? from - season : season > to ? season - to : 0;
	return away === 0 ? 1.6 : Math.max(0.6, 1 - away / 30);
};

export const RARITY_WEIGHT: Record<Rarity, number> = {
	common: 6,
	uncommon: 2,
	rare: 0.45,
};

const C: Texture[] = ["coily"];
const CU: Texture[] = ["curly"];
const S: Texture[] = ["straight"];
const SC: Texture[] = ["straight", "curly"];
const ALL: Texture[] = ["coily", "curly", "straight"];

// Hair (facesjs ids and the fork's). Receding / thinning hair is left to face aging.
export const HAIR_STYLES: readonly HairStyle[] = [
	// Short and faded, every texture
	{ id: "short-fade", textures: ALL, rarity: "common" },
	{ id: "short-fade-2", textures: ALL, rarity: "common" },
	{ id: "fork-low-fade", textures: ALL, rarity: "common" },
	{ id: "fork-high-fade", textures: ALL, rarity: "common" },
	{
		id: "fork-skin-fade-part",
		textures: ALL,
		rarity: "uncommon",
		age: "young",
	},
	{ id: "fork-high-tight", textures: ALL, rarity: "uncommon" },
	{ id: "fork-caesar", textures: ALL, rarity: "uncommon", age: "mature" },
	{ id: "fork-line-up", textures: C, rarity: "common" },
	{ id: "fork-line-up", textures: SC, rarity: "uncommon" },
	{ id: "bald", textures: ALL, rarity: "uncommon", age: "mature" },
	{ id: "fork-shaved-part", textures: C, rarity: "uncommon", age: "young" },
	{ id: "fork-shaved-part", textures: SC, rarity: "rare", age: "young" },
	{ id: "fork-side-design", textures: ALL, rarity: "rare", age: "young" },
	{ id: "fork-dyed-top", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-grey-streak", textures: ALL, rarity: "rare" },
	// Coily
	{ id: "fork-waves-fade", textures: C, rarity: "common" },
	{ id: "fork-waves", textures: C, rarity: "uncommon" },
	{ id: "curlyFade1", textures: C, rarity: "common" },
	{ id: "curlyFade2", textures: C, rarity: "common" },
	{ id: "tall-fade", textures: C, rarity: "uncommon" },
	{ id: "high", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-flat-top", textures: C, rarity: "rare" },
	{ id: "blowoutFade", textures: C, rarity: "uncommon", age: "young" },
	{ id: "fork-afro-small", textures: C, rarity: "uncommon" },
	{ id: "fork-coils-short", textures: C, rarity: "common", age: "young" },
	{ id: "afro", textures: C, rarity: "uncommon" },
	{ id: "afro2", textures: C, rarity: "rare" },
	{ id: "fork-twists", textures: C, rarity: "uncommon", age: "young" },
	{ id: "fork-twists-fade", textures: C, rarity: "common", age: "young" },
	{ id: "fork-twists-medium", textures: C, rarity: "uncommon", age: "young" },
	{ id: "fork-starter-locs", textures: C, rarity: "common", age: "young" },
	{ id: "fork-locs-dyed", textures: C, rarity: "rare", age: "young" },
	{
		id: "fork-locs-top",
		textures: C,
		rarity: "uncommon",
		hairBg: "fork-locs-long",
	},
	{
		id: "fork-locs-top",
		textures: C,
		rarity: "rare",
		hairBg: "fork-locs-long-dyed",
		age: "young",
	},
	{
		id: "fork-locs-back",
		textures: C,
		rarity: "uncommon",
		hairBg: "fork-locs-long",
	},
	{
		id: "fork-locs-back",
		textures: C,
		rarity: "rare",
		hairBg: "fork-low-ponytail",
	},
	{ id: "dreads", textures: C, rarity: "uncommon" },
	{ id: "cornrows", textures: C, rarity: "uncommon" },
	{ id: "fork-cornrows-zigzag", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-box-braids", textures: C, rarity: "uncommon", age: "young" },
	{
		id: "fork-box-braids",
		textures: C,
		rarity: "uncommon",
		age: "young",
		hairBg: "fork-box-braids-long",
	},
	{ id: "fork-braids-bun", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-bantu-knots", textures: C, rarity: "rare", age: "young" },
	// Curly
	{ id: "curly", textures: CU, rarity: "common" },
	{ id: "curly2", textures: CU, rarity: "common" },
	{ id: "curly3", textures: CU, rarity: "common" },
	{ id: "curlyFade1", textures: CU, rarity: "common" },
	{ id: "curlyFade2", textures: CU, rarity: "uncommon" },
	{ id: "fork-afro-small", textures: CU, rarity: "uncommon" },
	{ id: "fork-curly-mop", textures: CU, rarity: "uncommon", age: "young" },
	{
		id: "fork-curly-mop",
		textures: CU,
		rarity: "rare",
		age: "young",
		hairBg: "fork-curls-long",
	},
	// Straight / wavy
	{ id: "short", textures: S, rarity: "common" },
	{ id: "short2", textures: S, rarity: "common" },
	{ id: "short3", textures: SC, rarity: "common" },
	{ id: "crop", textures: S, rarity: "common" },
	{ id: "fork-french-crop", textures: SC, rarity: "common" },
	{ id: "fork-curtains", textures: S, rarity: "uncommon", age: "young" },
	{ id: "crop-fade", textures: SC, rarity: "common" },
	{ id: "crop-fade2", textures: SC, rarity: "common" },
	{ id: "fork-edgar", textures: SC, rarity: "uncommon", age: "young" },
	{ id: "parted", textures: S, rarity: "common", age: "mature" },
	{ id: "fork-side-part", textures: S, rarity: "uncommon", age: "mature" },
	{ id: "hair", textures: S, rarity: "common" },
	{ id: "messy-short", textures: SC, rarity: "common" },
	{ id: "messy", textures: SC, rarity: "uncommon" },
	{ id: "juice", textures: S, rarity: "uncommon" },
	{ id: "faux-hawk", textures: S, rarity: "uncommon", age: "young" },
	{ id: "fauxhawk-fade", textures: SC, rarity: "uncommon", age: "young" },
	{ id: "fork-undercut", textures: S, rarity: "uncommon", age: "young" },
	{ id: "spike", textures: S, rarity: "uncommon", age: "young" },
	{ id: "spike2", textures: S, rarity: "uncommon", age: "young" },
	{ id: "spike3", textures: SC, rarity: "rare", age: "young" },
	{ id: "spike4", textures: S, rarity: "rare", age: "young" },
	{ id: "middle-part", textures: S, rarity: "uncommon" },
	{ id: "shaggy1", textures: S, rarity: "uncommon", age: "young" },
	{ id: "shaggy2", textures: S, rarity: "rare", age: "young" },
	{ id: "emo", textures: S, rarity: "rare", age: "young" },
	{ id: "fork-frosted-tips", textures: S, rarity: "rare", age: "young" },
	{ id: "fork-top-knot", textures: S, rarity: "rare", age: "young" },
	{ id: "fork-mohawk", textures: S, rarity: "rare", age: "young" },
	{ id: "fork-slick-back", textures: S, rarity: "uncommon", age: "mature" },
	{ id: "fork-pompadour", textures: S, rarity: "uncommon" },
	{ id: "fork-wolf-cut", textures: SC, rarity: "rare", age: "young" },
	{
		id: "fork-half-up-bun",
		textures: S,
		rarity: "rare",
		age: "young",
		hairBg: "fork-shoulder-length",
	},
	{
		id: "fork-middle-part-long",
		textures: SC,
		rarity: "rare",
		hairBg: "fork-long-wavy",
	},
	{
		id: "fork-slick-back",
		textures: S,
		rarity: "rare",
		hairBg: "fork-slick-back-long",
	},
	{ id: "short3", textures: SC, rarity: "rare", hairBg: "fork-mullet" },
	{ id: "longHair", textures: S, rarity: "rare", hairBg: "longHair" },
	{ id: "shaggy1", textures: S, rarity: "rare", hairBg: "shaggy" },
	{
		id: "middle-part",
		textures: S,
		rarity: "rare",
		hairBg: "fork-shoulder-length",
	},
	// Batch D (common/faceParts.batchd.ts)
	{ id: "fork-burst-fade", textures: ALL, rarity: "uncommon" },
	{ id: "fork-buzz-leopard", textures: ALL, rarity: "rare", age: "young" },
	{ id: "fork-frohawk", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-frohawk", textures: CU, rarity: "rare", age: "young" },
	{ id: "fork-afro-puff", textures: C, rarity: "uncommon", age: "young" },
	{ id: "fork-afro-puff", textures: CU, rarity: "rare", age: "young" },
	{ id: "fork-high-top-slanted", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-jheri-curl", textures: C, rarity: "rare" },
	{
		id: "fork-jheri-curl",
		textures: C,
		rarity: "rare",
		hairBg: "fork-curls-long",
	},
	{ id: "fork-bowl-cut", textures: S, rarity: "rare", age: "young" },
	{
		id: "fork-viking-braids",
		textures: S,
		rarity: "rare",
		age: "young",
		hairBg: "fork-viking-braids-long",
	},
	// Batch E (common/faceParts.batche.ts): no common tier, so the existing styles keep most of their share
	{ id: "fork-cornrows-curved", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-feed-in-braids", textures: C, rarity: "uncommon", age: "young" },
	{ id: "fork-braided-mohawk", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-locs-fringe", textures: C, rarity: "uncommon", age: "young" },
	{
		id: "fork-locs-high-ponytail",
		textures: C,
		rarity: "rare",
		age: "young",
	},
	{ id: "fork-afro-taper", textures: C, rarity: "uncommon" },
	{ id: "fork-afro-taper", textures: CU, rarity: "rare" },
	{ id: "fork-curly-fringe", textures: CU, rarity: "uncommon", age: "young" },
	{ id: "fork-curly-fringe", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-curly-top-knot", textures: CU, rarity: "rare", age: "young" },
	{ id: "fork-flow", textures: S, rarity: "uncommon" },
	{ id: "fork-side-swoop", textures: S, rarity: "uncommon", age: "young" },
	{ id: "fork-two-block", textures: S, rarity: "uncommon", age: "young" },
	{ id: "fork-split-dye", textures: ALL, rarity: "rare", age: "young" },
	// Batch F (common/faceParts.batchf.ts): none common either; era curves above
	{ id: "fork-waves-part", textures: C, rarity: "uncommon" },
	{ id: "fork-sponge-twists", textures: C, rarity: "uncommon", age: "young" },
	{
		id: "fork-two-strand-twists",
		textures: C,
		rarity: "uncommon",
		age: "young",
	},
	{ id: "fork-locs-budding", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-locs-bun", textures: C, rarity: "rare" },
	{ id: "fork-cornrows-ponytail", textures: C, rarity: "rare", age: "young" },
	{ id: "fork-afro-pick", textures: C, rarity: "rare" },
	{ id: "fork-afro-pick", textures: CU, rarity: "rare" },
	{ id: "fork-curly-undercut", textures: CU, rarity: "uncommon", age: "young" },
	{ id: "fork-curtain-bangs", textures: S, rarity: "uncommon", age: "young" },
	{ id: "fork-buzz-lineup", textures: S, rarity: "uncommon" },
	{ id: "fork-buzz-lineup", textures: CU, rarity: "rare" },
	{ id: "fork-crew-part", textures: S, rarity: "uncommon" },
	{ id: "fork-ivy-league", textures: S, rarity: "uncommon", age: "mature" },
	{ id: "fork-slick-part", textures: S, rarity: "rare", age: "mature" },
	{ id: "fork-gelled-spikes", textures: S, rarity: "uncommon", age: "young" },
	{ id: "fork-shag", textures: S, rarity: "rare", hairBg: "fork-shag-back" },
	{ id: "fork-caesar-fade", textures: SC, rarity: "uncommon" },
	{ id: "fork-textured-crop", textures: SC, rarity: "uncommon", age: "young" },
];

// Facial hair rarity (ids not listed are uncommon; "none" is left to facesjs' own 50/50)
const FACIAL_COMMON = [
	"beard1",
	"beard2",
	"goatee1",
	"goatee1-stache",
	"goatee4-stache",
	"chin-strap",
	"chin-strapStache",
	"fullgoatee",
	"fullgoatee2",
	"mustache1",
	"soul-stache",
	"loganGoatee2Stache",
	"fork-stubble",
	"fork-heavy-stubble",
	"fork-boxed-beard",
	"fork-lineup-beard",
	"fork-full-beard",
	"fork-goatee-stubble",
	"fork-goatee-extended",
	"fork-beard-coily",
	"fork-stache-scruff",
	"fork-boxed-hard",
];
const FACIAL_RARE = [
	"fork-chin-curtain",
	"fork-mutton-friendly",
	"fork-neckbeard-stubble",
	"fork-braided-beard",
	"fork-beard-forked",
	"fork-imperial",
	"fork-braided-chin",
	"fork-fu-manchu",
	"fork-huge-beard",
	"fork-handlebar",
	"fork-walrus",
	"fork-horseshoe",
	"neckbeard",
	"neckbeard2",
	"neckbeard2SB1",
	"neckbeard2SB2",
	"neckbeardSB1",
	"neckbeardSB2",
	"honest-abe",
	"honest-abe-stache",
	"beard5",
	"beard6",
	"wilt",
	"wilt-sideburns-long",
	"wilt-sideburns-short",
	"mustache-thin",
	"harly3",
	"harly3-sb-1",
	"harly3-sb-2",
];
// Beards and stubble that are the fork's own; facesjs' facial hair ids come from its index
const FORK_FACIAL = [
	"fork-stubble",
	"fork-heavy-stubble",
	"fork-patchy-stubble",
	"fork-chin-stubble",
	"fork-boxed-beard",
	"fork-lineup-beard",
	"fork-beard-line",
	"fork-full-beard",
	"fork-huge-beard",
	"fork-anchor",
	"fork-handlebar",
	"fork-walrus",
	"fork-mustache",
	"fork-horseshoe",
	"fork-chin-patch",
	"fork-goatee-stubble",
	"fork-fu-manchu",
	"fork-goatee-extended",
	"fork-braided-chin",
	"fork-pencil-beard",
	// Batch E
	"fork-beard-faded",
	"fork-beard-coily",
	"fork-beard-forked",
	"fork-beard-spade",
	"fork-stache-scruff",
	"fork-imperial",
	// Batch F (the teen mustache is only handed out by face aging, for 17-21)
	"fork-chin-curtain",
	"fork-balbo",
	"fork-mutton-friendly",
	"fork-neckbeard-stubble",
	"fork-braided-beard",
	"fork-boxed-hard",
];

// Beard shadows (stubble over the jaw, chin and upper lip): a grown-in, late-20s look, rarely a young player's own
export const SHADOW_FACIAL_HAIR = new Set([
	"fork-stubble",
	"fork-heavy-stubble",
	"fork-stache-scruff",
]);
// Before this age a beard shadow is unlikely as his own style (and face aging draws a lighter one, common/faceAging.ts)
export const SHADOW_AGE = 26;

export const facialHairRarity = (id: string): Rarity =>
	FACIAL_COMMON.includes(id)
		? "common"
		: FACIAL_RARE.includes(id)
			? "rare"
			: "uncommon";

// facesjs' race palettes (skin colours), to tell a face's hair texture
const SKIN_BLACK = ["#ad6453", "#74453d", "#5c3937"];
const SKIN_BROWN = ["#bb876f", "#aa816f", "#a67358"];
const SKIN_ASIAN = ["#fedac7", "#f0c5a3", "#eab687"];
export const SKIN_WHITE = ["#f2d6cb", "#ddb7a0"];

// Texture shares (coily, curly, straight) by skin palette. Never certain: every face can get every texture.
const TEXTURE_SHARES: [string[] | undefined, [number, number, number]][] = [
	[SKIN_BLACK, [0.9, 0.08, 0.02]],
	[SKIN_ASIAN, [0.01, 0.05, 0.94]],
	[SKIN_BROWN, [0.05, 0.25, 0.7]],
	[undefined, [0.02, 0.15, 0.83]],
];

// Regional tilts (docs/face-ideas.md "Ethnic/regional realism"): multipliers on the coily, curly and straight shares by
// country, applied on top of the skin palette's shares and renormalised. Probabilistic only: they move the odds, they
// never decide a texture.
const REGION_TILTS: [readonly string[], [number, number, number]][] = [
	// Latin America and the Caribbean: more curls (and coils)
	[
		[
			"Argentina",
			"Brazil",
			"Colombia",
			"Cuba",
			"Dominican Republic",
			"Mexico",
			"Panama",
			"Puerto Rico",
			"Uruguay",
			"Venezuela",
		],
		[1.5, 1.6, 0.85],
	],
	// The Mediterranean: more curls
	[
		[
			"Croatia",
			"Greece",
			"Israel",
			"Italy",
			"Lebanon",
			"Montenegro",
			"Portugal",
			"Spain",
			"Turkey",
		],
		[1, 1.6, 0.9],
	],
	// East Asia: straighter
	[
		["China", "Japan", "Korea", "Philippines", "South Korea", "Taiwan"],
		[0.6, 0.6, 1.3],
	],
	// West and Central Africa: more coils
	[
		[
			"Cameroon",
			"Congo",
			"DR Congo",
			"Ghana",
			"Ivory Coast",
			"Mali",
			"Nigeria",
			"Senegal",
		],
		[1.4, 0.8, 0.6],
	],
];

const regionTilt = (country: string | undefined) => {
	if (country === undefined) {
		return undefined;
	}
	const name = country.split(",").at(-1)!.trim();
	return REGION_TILTS.find(([countries]) => countries.includes(name))?.[1];
};

export const textureShares = (
	skin: string,
	country?: string,
): [number, number, number] => {
	const base = TEXTURE_SHARES.find(
		([palette]) => palette === undefined || palette.includes(skin),
	)![1];
	const tilt = regionTilt(country);
	const raw = tilt ? base.map((x, i) => x * tilt[i]!) : [...base];
	const total = raw[0]! + raw[1]! + raw[2]!;
	return raw.map((x) => x / total) as [number, number, number];
};

export const hairTexture = (
	face: FaceConfig,
	u: number,
	country?: string,
): Texture => {
	const [coily, curly] = textureShares(face.body.color, country);
	return u < coily ? "coily" : u < coily + curly ? "curly" : "straight";
};

const ageWeight = (fit: AgeFit | undefined, age: number | undefined) => {
	if (age === undefined || fit === undefined || fit === "any") {
		return 1;
	}
	if (fit === "young") {
		return age <= 26 ? 1.3 : age <= 31 ? 0.6 : 0.15;
	}
	return age >= 30 ? 1.8 : age <= 24 ? 0.5 : 1;
};

export const hairStylesFor = (texture: Texture) =>
	HAIR_STYLES.filter((style) => style.textures.includes(texture));

const GLASSES = [
	"glasses1-primary",
	"glasses2-black",
	"fork-glasses-round",
	"fork-glasses-rect",
];

// Staff only (coaches and GMs 40 and over): looks of their own, made of existing parts, so players never get them as a set
export const STAFF_LOOKS = [
	"side-swept-grey",
	"bald-beard-glasses",
	"bald-heavy-brows",
] as const;
export type StaffLook = (typeof STAFF_LOOKS)[number];
// Share of staff 40 and over with one of the looks (split evenly)
export const STAFF_LOOK_CHANCE = 0.3;
const STAFF_BEARDS = [
	"beard1",
	"beard2",
	"fullgoatee",
	"fork-full-beard",
	"fork-boxed-beard",
];
const HEAVY_BROWS = ["fork-brow-bushy", "fork-brow-thick-straight"];
const EVERYDAY_GLASSES = [
	"glasses2-black",
	"fork-glasses-round",
	"fork-glasses-rect",
];
const pickOne = <T>(items: readonly T[], u: number) =>
	items[Math.min(items.length - 1, Math.floor(u * items.length))]!;

export const applyStaffLook = (
	face: FaceConfig,
	look: StaffLook,
	random: () => number,
) => {
	face.hairBg.id = "none";
	if (look === "side-swept-grey") {
		face.hair.id = random() < 0.5 ? "fork-side-part" : "parted";
		face.hair.color = greyHair(face.hair.color, 0.45 + 0.4 * random());
		delete (face as FaceWithExtra).fork?.hair;
	} else if (look === "bald-beard-glasses") {
		face.hair.id = "bald";
		face.facialHair.id = pickOne(STAFF_BEARDS, random());
		face.glasses.id = pickOne(EVERYDAY_GLASSES, random());
	} else {
		face.hair.id = "bald";
		face.facialHair.id = "none";
		face.eyebrow.id = pickOne(HEAVY_BROWS, random());
	}
};

// Natural hair colours stay facesjs'; a small share is bleached or dyed (younger players)
const DYED = ["#e9d9a6", "#d8c38a", "#b5452f", "#f2efe6"];

export type StyleOptions = {
	age?: number;
	// facesjs' facial hair ids (the index), to pick from with the fork's
	facialHairIds: readonly string[];
	// A coach or GM (staff-only looks from 40)
	staff?: boolean;
	// The season he's made in (era curves); his country (regional hair textures); height (inches) and weight (pounds) for
	// a weak link to his build
	season?: number;
	country?: string;
	height?: number;
	weight?: number;
};

// His hair and facial hair (and what's behind the head), from his texture, age and the era
const pickHairAndBeard = (
	face: FaceConfig,
	random: () => number,
	{ age, facialHairIds, season, country }: StyleOptions,
) => {
	const texture = hairTexture(face, random(), country);

	// Hair (and what's drawn behind the head with it)
	const table = hairTable(texture, age, season);
	const style = pickWeightedTable(table.styles, table.weights, random());
	if (style) {
		face.hair.id = style.id;
		face.hairBg.id = style.hairBg ?? "none";
	}

	// Facial hair: whether he has any stays facesjs' call; which one is by rarity (and era). A beard shadow is a grown-in
	// look, so a young player rarely has one as his own style (face aging draws his youth look either way)
	if (face.facialHair.id !== "none") {
		const young = age !== undefined && age < SHADOW_AGE;
		const { ids, weights } = facialHairTable(facialHairIds, season, young);
		const id = pickWeightedTable(ids, weights, random());
		if (id !== undefined) {
			face.facialHair.id = id;
		}
	}
	return texture;
};

// Hair styles of a texture and their weights (rarity, age fit, era), made once per (texture, age, season)
const hairTables = new Map<
	string,
	{ styles: readonly HairStyle[]; weights: number[] }
>();
const hairTable = (
	texture: Texture,
	age: number | undefined,
	season: number | undefined,
) => {
	const key = `${texture}|${age}|${season}`;
	let out = hairTables.get(key);
	if (!out) {
		const styles = hairStylesFor(texture);
		out = {
			styles,
			weights: styles.map(
				(s) =>
					RARITY_WEIGHT[s.rarity] *
					ageWeight(s.age, age) *
					eraWeight(s.id, season),
			),
		};
		hairTables.set(key, out);
	}
	return out;
};

// Facial hair ids and their weights (rarity, era, young), made once per (index, season, young): face generation runs for
// every new player, so the per-id rarity lookups and era patterns aren't redone for each face
const facialHairTables = new Map<
	string,
	{ ids: string[]; weights: number[] }
>();
let facialHairIndex: readonly string[] | undefined;
const facialHairTable = (
	facialHairIds: readonly string[],
	season: number | undefined,
	young: boolean,
) => {
	if (facialHairIndex !== facialHairIds) {
		facialHairIndex = facialHairIds;
		facialHairTables.clear();
	}
	const key = `${season}|${young}`;
	let out = facialHairTables.get(key);
	if (!out) {
		const ids = [
			...facialHairIds.filter((id) => id !== "none"),
			...FORK_FACIAL,
		];
		out = {
			ids,
			weights: ids.map(
				(id) =>
					RARITY_WEIGHT[facialHairRarity(id)] *
					facialEraWeight(id, season) *
					(young && SHADOW_FACIAL_HAIR.has(id) ? 0.25 : 1),
			),
		};
		facialHairTables.set(key, out);
	}
	return out;
};

const pickWeightedTable = <T>(
	items: readonly T[],
	weights: readonly number[],
	u: number,
) => {
	let total = 0;
	for (const w of weights) {
		total += w;
	}
	let x = u * total;
	for (const [i, item] of items.entries()) {
		x -= weights[i]!;
		if (x < 0) {
			return item;
		}
	}
	return items.at(-1);
};

// The beard shadow (facesjs' head shave over the lower face) shows from a per-face age (the scalp part of it, a buzzed head,
// always shows)
export const beardShadowAge = (u: number) => 24 + Math.floor(u * 5);

const hasShave = (face: FaceConfig) =>
	!!face.head?.shave && !/,\s*0\)$/.test(face.head.shave);

// The face ideas' extras (common/faceExtras.ts) for a new face: skin details, face shape, hairline, grey pattern, eye and
// ear placement, build. Drawn after every older pick so those are as before.
const pickExtras = (
	face: FaceConfig,
	random: () => number,
	{ age, height, weight }: StyleOptions,
) => {
	const extra = face as FaceWithExtra;
	const fork: ForkFaceExtra = { ...extra.fork };
	const skin: string[] = [];
	const light = SKIN_WHITE.includes(face.body.color);

	const redOrBlond = /^#(b[0-9a-f]|[c-f][0-9a-f])/i.test(face.hair.color);

	// Freckles: light skin, likelier with red or blond hair; three densities
	const u1 = random();
	if (light && u1 < (redOrBlond ? 0.4 : 0.14)) {
		const d = random();
		skin.push(
			d < 0.55
				? "fork-skin-freckles-light"
				: d < 0.88
					? "fork-skin-freckles-medium"
					: "fork-skin-freckles-heavy",
		);
	}
	// A mole somewhere
	const u2 = random();
	if (u2 < 0.09) {
		skin.push(
			[
				"fork-skin-mole-cheek",
				"fork-skin-mole-lip",
				"fork-skin-mole-chin",
				"fork-skin-mole-temple",
			][Math.floor((u2 / 0.09) * 4)]!,
		);
	}
	// Vitiligo: rare, any skin
	if (random() < 0.006) {
		skin.push(
			random() < 0.6 ? "fork-skin-vitiligo-eyes" : "fork-skin-vitiligo-mouth",
		);
	}
	// Face shape details: lean faces show cheekbones or hollow cheeks; a heavy brow ridge (more for tall players); a cleft
	// chin; a double chin only on heavy, older faces
	const u3 = random();
	if (face.fatness < 0.3 && u3 < 0.3) {
		skin.push(u3 < 0.12 ? "fork-skin-hollow-cheeks" : "fork-skin-cheekbones");
	}
	if (random() < 0.06 + (height !== undefined && height >= 82 ? 0.06 : 0)) {
		skin.push("fork-skin-brow-ridge");
	}
	if (random() < 0.05 && face.head.id !== "fork-head-cleft") {
		skin.push("fork-skin-cleft-chin");
	}
	if (
		face.fatness > 0.75 &&
		age !== undefined &&
		age >= 28 &&
		random() < 0.35
	) {
		skin.push("fork-skin-double-chin");
	}
	if (skin.length > 0) {
		fork.skin = skin;
	}

	// Cheekbone and jaw width (heavier builds a touch wider in the jaw)
	const heavy =
		weight === undefined
			? 0
			: Math.max(-0.02, Math.min(0.03, (weight - 215) / 2500));
	// In steps of 0.02 (the warped heads are made once per shape, so few shapes keep drawing cheap)
	const step = (x: number) => Math.round(x * 50) / 50;
	const cheek = step(1 + (random() + random() - 1) * 0.06);
	const jaw = step(1 + (random() + random() - 1) * 0.06 + heavy);
	if (cheek !== 1 || jaw !== 1) {
		fork.shape = [cheek, jaw];
	}

	// Hairline shape (any style that shows a hairline); grey pattern for later
	const u4 = random();
	fork.hl =
		u4 < 0.45
			? "straight"
			: u4 < 0.68
				? "round"
				: u4 < 0.84
					? "m"
					: u4 < 0.95
						? "peak"
						: "high";
	const u5 = random();
	fork.gp = u5 < 0.6 ? "temples" : "salt";

	// Eyes a little wider or closer set; ears set a little lower
	const u6 = random();
	if (u6 < 0.3) {
		fork.eyes = (u6 < 0.15 ? 1 : -1) * (2 + Math.floor(random() * 4));
	}
	if (random() < 0.12) {
		fork.ear = 4 + Math.floor(random() * 7);
	}
	// One eye a little lower than the other (a few faces)
	const u7 = random();
	if (u7 < 0.06) {
		fork.ea = (u7 < 0.03 ? 1 : -1) * (2 + Math.floor(random() * 3));
	}

	// Build: neck width from his weight, shoulder slope, a longer neck for tall thin players (weak links: mostly his own)
	const bmi =
		height !== undefined && weight !== undefined
			? (703 * weight) / (height * height)
			: 25;
	const neck = round2(
		Math.max(
			0.88,
			Math.min(1.22, 1 + (bmi - 25) * 0.025 + (random() - 0.5) * 0.08),
		),
	);
	const slope = Math.round((random() - 0.35) * 14);
	const long =
		height !== undefined && height >= 81 && bmi < 24.5
			? Math.round(4 + random() * 8)
			: 0;
	if (neck !== 1 || slope !== 0 || long !== 0) {
		fork.build = [neck, slope, long];
	}
	// Shoulder width (facesjs' body size): a little wider for heavier builds
	if (weight !== undefined && face.body.size !== undefined) {
		face.body.size = round2(
			Math.max(0.93, Math.min(1.08, face.body.size + (weight - 215) / 1500)),
		);
	}
	// Faces a little fuller for heavier players, leaner for light ones (weak: most of it stays facesjs' draw)
	if (weight !== undefined) {
		face.fatness = round2(
			Math.max(0, Math.min(1, face.fatness + (weight - 215) / 400)),
		);
	}

	// A beard shadow on a young face waits for his late 20s (face aging lifts this at beardShadowAge)
	if (hasShave(face) && age !== undefined && age < beardShadowAge(random())) {
		fork.nf = 1;
	}
	extra.fork = fork;
};

const round2 = (x: number) => Math.round(x * 100) / 100;

export const styleFace = (
	face: FaceConfig,
	options: StyleOptions,
	exclude: (part: FacePart) => boolean = () => false,
) => {
	const { age, staff } = options;
	const random = seededRandom("faceStyle", JSON.stringify(face));
	pickHairAndBeard(face, random, options);

	// A few dyed or bleached heads, mostly young
	const dyeChance = age === undefined || age <= 27 ? 0.035 : 0.01;
	if (
		random() < dyeChance &&
		!["bald", "short-fade", "short-fade-2"].includes(face.hair.id)
	) {
		// Hair only (drawn by faceRender.ts), the brows keep his natural colour
		const extra = face as FaceWithExtra;
		extra.fork = {
			...extra.fork,
			hair: DYED[Math.floor(random() * DYED.length)]!,
		};
	}

	// Skin: some young players have a little acne (face aging takes it away in their 20s along with their teen look)
	if (
		age !== undefined &&
		age <= 21 &&
		face.miscLine.id === "none" &&
		random() < 0.12
	) {
		face.miscLine.id = "fork-acne";
	}

	// Staff only: a few coaches and GMs 40 and over get a look of their own (drawn only for staff, so players' faces are
	// unchanged by it)
	let look: StaffLook | undefined;
	if (staff && age !== undefined && age >= 40) {
		const u = random();
		if (u < STAFF_LOOK_CHANCE) {
			look = pickOne(STAFF_LOOKS, u / STAFF_LOOK_CHANCE);
			applyStaffLook(face, look, random);
		}
	}

	// Glasses: rare on players (goggles), common enough on older coaches and GMs
	if (
		age !== undefined &&
		age >= 40 &&
		face.glasses.id === "none" &&
		random() < 0.3
	) {
		face.glasses.id = GLASSES[Math.floor(random() * GLASSES.length)]!;
	}

	// The fork's other parts (heads, eyes, brows, noses, mouths, ears, lines, glasses, accessories), as before
	addRandomForkParts(
		face,
		random,
		(part) =>
			exclude(part) ||
			part.feature === "hair" ||
			part.feature === "hairBg" ||
			part.feature === "facialHair" ||
			// A staff look keeps its brows and glasses
			(look !== undefined &&
				(part.feature === "eyebrow" || part.feature === "glasses")),
	);

	pickExtras(face, random, options);
	return face;
};

// ---------------------------------------------------------------------------------------------------------------------
// Family resemblance (docs/face-ideas.md "Generation rules"): a son or brother made from a relative's face (facesjs keeps
// about 75% of the relative's features and always redraws hair and facial hair). The fork's extras are inherited about 60%
// of the time each (else his own, drawn as for any new face); skin details that aren't inherited (moles, scars, ...) are
// dropped, freckles run in the family; his hair and beard are picked like any new face's, keeping the family's hair
// texture most of the time. Twins (brothers born the same year): the relative's face exactly, apart from hair and beard.
export const FAMILY_FACE_INHERIT = 0.6;

const INHERITED_SKIN =
	/^fork-skin-(freckles|cleft-chin|brow-ridge|cheekbones|vitiligo)/;

export const familyFace = (
	face: FaceConfig,
	relative: FaceConfig,
	options: StyleOptions & { twin?: boolean },
) => {
	const random = seededRandom("faceFamily", JSON.stringify(face));
	const rel: ForkFaceExtra = (relative as FaceWithExtra).fork ?? {};
	let out: FaceConfig = face;
	if (options.twin) {
		out = structuredClone(relative);
		out.hair = { ...out.hair };
		out.facialHair = { ...out.facialHair };
	}
	// Facial hair: facesjs' own 50/50 for whether he has any
	out.facialHair.id = random() < 0.5 ? "none" : "beard1";
	// Same hair texture as the relative most of the time: his style from the relative's palette
	const textureOf = {
		...out,
		body: { ...out.body, color: relative.body.color },
	};
	pickHairAndBeard(textureOf, random, options);
	out.hair.id = textureOf.hair.id;
	out.hairBg = { ...out.hairBg, id: textureOf.hairBg.id };
	out.facialHair.id = textureOf.facialHair.id;

	// His own extras, then each of the relative's kept with FAMILY_FACE_INHERIT
	const own = structuredClone(out) as FaceWithExtra;
	delete own.fork;
	pickExtras(own, seededRandom("faceFamilyOwn", JSON.stringify(face)), options);
	const mine: ForkFaceExtra = own.fork ?? {};
	const fork: ForkFaceExtra = {};
	const take = <K extends keyof ForkFaceExtra>(key: K) => {
		const value =
			options.twin || random() < FAMILY_FACE_INHERIT ? rel[key] : mine[key];
		if (value !== undefined) {
			fork[key] = value;
		}
	};
	for (const key of [
		"shape",
		"hl",
		"gp",
		"eyes",
		"ea",
		"ear",
		"build",
	] as const) {
		take(key);
	}
	const skin = [
		...(rel.skin ?? []).filter(
			(id) =>
				INHERITED_SKIN.test(id) &&
				(options.twin || random() < FAMILY_FACE_INHERIT),
		),
		...(mine.skin ?? []).filter((id) => !INHERITED_SKIN.test(id)),
	];
	if (skin.length > 0) {
		fork.skin = [...new Set(skin)];
	}
	if (mine.nf !== undefined) {
		fork.nf = mine.nf;
	}
	const result = out as FaceWithExtra;
	if (Object.keys(fork).length > 0) {
		result.fork = fork;
	} else {
		delete result.fork;
	}
	if (result !== face) {
		Object.assign(face, result);
		(face as FaceWithExtra).fork = result.fork;
		if (!result.fork) {
			delete (face as FaceWithExtra).fork;
		}
	}
	return face;
};
