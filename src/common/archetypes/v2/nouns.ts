// archnouns (the user's design): a name is built from NOUNS. Each noun is one thing a player is good at (3PT, Shot
// Creator, Rim Protection, ...), scored by where he stands among the league's players (a percentile, so every noun is on
// the same scale: 10 points over the 3PT bar and 10 points over the shot-blocking bar are not the same thing). The nouns
// he qualifies for, best first, make his name:
//
// - a special name (a build: "2-Way Iso Sniper") when every noun it is made of is among his three best, and it has his
//   best one (a special name never hides his best skill);
// - else his two best nouns in front of his position: "2-Way 3PT Wing", "Glass-Cleaning Rim-Protecting Big";
// - else (one noun at low ovr, or none) an honest name (honest.ts), or a trait name (Closer, Screen-and-Roll Big, ...).
//
// The position is not a noun (it ends the name, it never takes a skill's place). Each noun has a front form (the word in
// front of the position) and, for the elite, an elite form (ovr ELITE_OVR+ and a top ELITE_PCT standing). Names are at most
// two nouns and the position, or a special name of at most three nouns. archstick: last season's whole label is kept
// while it still passes every rule and is about as good as this season's pick (pickNouns, STICK_MARGIN), and a near
// tie between two nouns goes to the one it named (STICK_TIE).
import { ARCHETYPES } from "../classify.ts";
import { nameAt } from "../posNames.ts";
import { CONCEPTS, conceptsOf } from "../twoK/concepts.ts";
import type { ArchetypeRatings, Pos } from "../types.ts";
import { SUB_INDEX } from "../../subRatings.ts";
import { GATE_REF } from "./gateScale.data.ts";
import { NOUN_GROUP_REF } from "./nounGroups.data.ts";
import {
	blockingValue,
	percentileIn,
	rimDValue,
	RQ_POINTS,
	type RatingQuantiles,
} from "./gateScale.ts";
import { ELITE_RE, hasUpside } from "./honest.ts";
import {
	composeName,
	GROUP_OF,
	isComposedId,
	parseComposedId,
	ROLE_BY_KEY,
	SKILL_NOUN_ROLES,
	type PosGroup,
} from "./grammar.ts";

export type NounKey =
	| "three"
	| "mid"
	| "post"
	| "finish"
	| "rimD"
	| "perimD"
	| "steal"
	| "handle"
	| "creator"
	| "pass"
	| "reb"
	| "speed"
	| "jump"
	| "strength"
	| "crafty"
	// archskill (reading 29): the new skills, from ratings, sub-ratings and visible traits
	| "foulDraw"
	| "cut"
	| "helpD"
	| "postD"
	| "oreb"
	| "length"
	| "secure"
	| "switchD"
	| "rimRun"
	| "roll"
	| "transition"
	| "motor"
	// archetype review 2082: a skill of its own (touch: floaters and close shots, the small finisher's game), the sub-skills
	// that only choose a noun or test a catalog name (SUB_SKILLS: never a family, never counted as a skill), and the tools
	// (TOOL_KEYS, with speed, leaping, strength, length and motor: never a skill, at most one word)
	| "touch"
	| "pullUpJ"
	| "spotUpJ"
	| "range"
	| "vision"
	| "accuracy"
	| "dreb"
	| "blocks"
	| "interiorD"
	| "freeThrow"
	| "veteran"
	| "burst"
	| "lateral"
	| "leap"
	| "reach"
	| "size";

// A noun clears when he is in the league's top 30% at it (the user's audit: "the skill must be in the league's top 30%
// and one of the player's three best skills")
export const NOUN_CLEAR = 0.7;
// Elite words: ovr 58+ (the user's audit: the top 15% of a league) and a top 8% standing at the noun
export const NOUN_ELITE_OVR = 58;
// (with a league table of ovr: his league's top ELITE_OVR_PCT, never below ELITE_OVR_FLOOR; the user)
export const ELITE_OVR_PCT = 0.9;
export const ELITE_OVR_FLOOR = 55;
// The league's top 40% (a bar some special names and trait words read; archskill, reading 29: no longer a generic
// no-skill name's bar, as there is no such name)
export const GENERIC_PCT = 0.6;
// A trait adds one word to a one-noun name at this score (the user: "one trait word per name when the trait is 70+")
// (audit L1 2061: trait adjectives need 75+ in the trait)
export const TRAIT_WORD_MIN = 75;
// Sub-ratings decide a noun's word when one leads another by this much (archcov: 10, past a sub-rating's usual change
// from one season to the next, so the variant word doesn't flip on noise)
// (archetype review 2082: 10 -> 6, and at every tier: "a weak shooter still has a style"; 110 labels were the plain noun
// with one sub leading by 10+)
export const SUB_LEAN = 6;
// audit L1 2061: elite is a tier of the skill itself (rating ELITE_VALUE+ and the 95th percentile against both the league
// and his position group); ovr plays no part
export const ELITE_PCT = 0.95;
export const ELITE_VALUE = 85;
// Below this ovr a player with one real skill is named by that skill's noun ("Rebounder"; archskill, reading 29: it was an
// honest specialist name), not "<noun> <Position>"
export const ONE_NOUN_OVR = 50;
// 2-Way: defense (perimeter or interior) 60+ and in the league's top 40%
const TWO_WAY_MIN = 60;
const TWO_WAY_PCT = 0.6;
// Crafty: offensive IQ in the top 15%
const CRAFTY_PCT = 0.85;
// Lockdown needs mobility: lateral quickness (or speed) at least at the league's median
const MOBILE_PCT = 0.5;
// Last season's nouns stay while each is within this much (in percentile) of his current pick
export const HYST = 0.02;
// archstick: a near tie between two of his nouns (within this much standing) goes to the one last season's label named
export const STICK_TIE = HYST;

// The words of each noun: its front form, the elite front form, and by size where it differs
export type NounWords = {
	desc: string;
	elite?: string;
	byGroup?: Partial<Record<PosGroup, string>>;
	eliteByGroup?: Partial<Record<PosGroup, string>>;
};
// (descriptor keys of grammar.ts DESCRIPTORS)
export const NOUN_DESC: Record<NounKey, NounWords> = {
	three: {
		desc: "threePt",
		byGroup: { big: "stretchy" },
		elite: "sharpshooting",
		eliteByGroup: { big: "stretchy" },
	},
	mid: { desc: "midRange" },
	post: { desc: "postAny" },
	finish: { desc: "rimFinishing" },
	rimD: { desc: "rimProtecting", elite: "shotErasing" },
	perimD: { desc: "defensive", elite: "lockdownD" },
	steal: { desc: "ballHawking" },
	handle: { desc: "ballHandling" },
	creator: { desc: "iso", elite: "shotCreating" },
	pass: { desc: "playmaking" },
	reb: { desc: "glass" },
	speed: { desc: "speedy" },
	jump: { desc: "highFlying" },
	strength: { desc: "physical" },
	crafty: { desc: "crafty" },
	foulDraw: { desc: "foulDrawing" },
	cut: { desc: "backdoor" },
	helpD: { desc: "helpSide" },
	postD: { desc: "postDefending" },
	oreb: { desc: "boardHunting" },
	length: { desc: "long" },
	secure: { desc: "mistakeFree" },
	switchD: { desc: "switchable" },
	rimRun: { desc: "lobCatching" },
	roll: { desc: "screenRolling" },
	transition: { desc: "transitionWord" },
	motor: { desc: "highMotor" },
	// archetype review 2082 (a sub-skill or tool says the word of the skill or tool it belongs to; DESC_NOUN keeps the first)
	touch: { desc: "softTouch" },
	pullUpJ: { desc: "pullUp" },
	spotUpJ: { desc: "spotUp" },
	range: { desc: "deepRange" },
	vision: { desc: "playmaking" },
	accuracy: { desc: "playmaking" },
	dreb: { desc: "glass" },
	blocks: { desc: "shotBlocking" },
	interiorD: { desc: "postDefending" },
	freeThrow: { desc: "foulDrawing" },
	veteran: { desc: "veteranD" },
	burst: { desc: "speedy" },
	lateral: { desc: "quickFooted" },
	leap: { desc: "highFlying" },
	reach: { desc: "long" },
	size: { desc: "physical" },
};
// The noun a descriptor says (for last season's name)
const DESC_NOUN: Record<string, NounKey> = {};
for (const [k, w] of Object.entries(NOUN_DESC) as [NounKey, NounWords][]) {
	for (const d of [
		w.desc,
		w.elite,
		...Object.values(w.byGroup ?? {}),
		...Object.values(w.eliteByGroup ?? {}),
	]) {
		if (d) {
			DESC_NOUN[d] ??= k;
		}
	}
}
DESC_NOUN.twoWay = "perimD";
export const nounOfDesc = (d: string): NounKey | undefined => DESC_NOUN[d];

// The position word that ends the name
export type PosWord =
	| `e${string}`
	| "posGuard"
	| "posWing"
	| "posForward"
	| "posBig"
	| "bruiser"
	| "enigma";
export const POS_WORD: Record<Pos, PosWord> = {
	PG: "posGuard",
	G: "posGuard",
	SG: "posGuard",
	GF: "posWing",
	SF: "posWing",
	F: "posForward",
	PF: "posForward",
	FC: "posBig",
	C: "posBig",
};

// ---- the scores ----
// (archcov: a sub-rating of 0 is missing, not a rating: an export without the athletic sub-ratings has 0s there)
export const sub = (r: ArchetypeRatings, key: string): number | undefined => {
	const i = SUB_INDEX[key];
	const v = i === undefined ? undefined : r.sub?.[i];
	return typeof v === "number" && v > 0 ? v : undefined;
};
const mean = (xs: (number | undefined)[]) => {
	const v = xs.filter((x): x is number => typeof x === "number");
	return v.length > 0 ? v.reduce((a, b) => a + b, 0) / v.length : 0;
};
// Each noun: its value (0-100, the ratings it is about, with the sub-ratings that say it when he has them) and the
// league table that says where that value stands
// archskill: a visible trait (the playerTraits setting, as the user's scouts see it) moves a skill's value by this much per
// point from 50 (a nudge: the league's tables are read from ratings alone); the traits the skills read, all of them visible
// traits (classify.ts VISIBLE_TRAITS: a hidden trait never names a player)
export const TRAIT_NUDGE = 0.15;
export const SKILL_TRAITS = [
	"offBall",
	"handle",
	"defensiveVersatility",
	"screen",
	"motor",
	"hustle",
] as const;
type SkillTrait = (typeof SKILL_TRAITS)[number];
type Traits = Partial<Record<string, number>> | undefined;
const trait = (t: Traits, k: SkillTrait): number | undefined => {
	const v = t?.[k];
	return typeof v === "number" && Number.isFinite(v) ? v : undefined;
};
const nudge = (t: Traits, k: SkillTrait) => {
	const v = trait(t, k);
	return v === undefined ? 0 : TRAIT_NUDGE * (v - 50);
};
const clamp100 = (v: number) => Math.max(0, Math.min(100, v));
// (any trait, visible or not, as the reading was given it: the veteran sub-skill's savvy)
const numTrait = (t: Traits, k: string): number | undefined => {
	const v = t?.[k];
	return typeof v === "number" && Number.isFinite(v) ? v : undefined;
};
const NOUN_VALUE: Record<
	NounKey,
	{
		// (undefined: he has no value for it, e.g. length without the wingspan rating, motor without traits)
		value: (r: ArchetypeRatings, t?: Traits) => number | undefined;
		table: (r: ArchetypeRatings) => string;
	}
> = {
	three: { value: (r) => r.tp, table: () => "tp" },
	mid: { value: (r) => r.fg, table: () => "fg" },
	post: { value: (r) => r.ins, table: () => "ins" },
	// (archetype review 2082: skill ratings only, mean(dnk', Contact, Finesse), dnk' = dnk; the at-rim make composite read height
	// too, so a tall player stood high in finishing he doesn't have. Tools never make a skill)
	finish: {
		value: (r) => mean([r.dnk, sub(r, "con") ?? r.dnk, sub(r, "fns") ?? r.dnk]),
		table: () => "dnk",
	},
	rimD: {
		// (archetype review 2082: skill ratings only, mean(Blocks, Interior D, idef); jumping and height made leapers into rim
		// protectors who then failed the rim word's test. Read against its own table: gateScale.ts rimDValue)
		value: rimDValue,
		table: () => "rimD",
	},
	// (archetype review 2082: mean(pdef, Perimeter D sub); lateral quickness is a tool (lateral): lateral and pdef are almost
	// uncorrelated, r .05, and the average made speedsters into stoppers)
	perimD: {
		value: (r) => mean([r.pdef ?? r.diq, sub(r, "pdf")]),
		table: (r) => (r.pdef !== undefined ? "pdef" : "diq"),
	},
	steal: {
		// (archetype review 2082: the steals sub alone; speed is a tool. Without the sub-rating: defensive IQ)
		value: (r) => sub(r, "stl") ?? r.diq,
		table: () => "diq",
	},
	handle: { value: (r) => r.drb, table: () => "drb" },
	creator: {
		// (audit L1 2061, production check: shots and assists created follow offensive IQ too)
		value: (r) => mean([sub(r, "crt") ?? r.drb, r.drb, r.oiq]),
		table: () => "drb",
	},
	// (audit L1 2061, production check: assists per 36 follow passing with the handle and offensive IQ, r .87 for
	// guards; passing counts twice)
	pass: {
		value: (r) => mean([r.pss, r.pss, r.drb, r.oiq]),
		table: () => "pss",
	},
	reb: { value: (r) => r.reb, table: () => "reb" },
	speed: { value: (r) => r.spd, table: () => "spd" },
	jump: { value: (r) => r.jmp, table: () => "jmp" },
	strength: { value: (r) => r.stre, table: () => "stre" },
	crafty: { value: (r) => r.oiq, table: () => "oiq" },
	// archskill (reading 29): the new skills
	// Foul drawing: free throws, contact finishing and attacking the rim
	foulDraw: {
		value: (r) =>
			// (audit L1 2061, production check: free throws drawn follow contact finishing, dunking and the handle;
			// free-throw shooting only a third as much)
			mean([sub(r, "con") ?? r.dnk, r.dnk, r.drb, mean([r.ft, r.dnk, r.drb])]),
		table: () => "ft",
	},
	// Off-ball movement and cutting: spot-up jumper, finishing, speed, and the off-ball trait
	cut: {
		value: (r, t) =>
			clamp100(
				mean([sub(r, "spu") ?? r.fg, r.dnk, r.spd]) + nudge(t, "offBall"),
			),
		table: () => "dnk",
	},
	// Help defense: defensive IQ (twice) and interior D (or his size)
	helpD: {
		value: (r) => mean([r.diq, r.diq, r.idef ?? r.hgt]),
		table: () => "diq",
	},
	// Post defense: interior D's own part (not the blocks), strength and size
	postD: {
		value: (r) => mean([sub(r, "idf") ?? r.idef ?? r.diq, r.stre, r.hgt]),
		table: (r) => (r.idef !== undefined ? "idef" : "diq"),
	},
	// Offensive rebounding: the offensive-rebounding sub-rating (or the expanded rating)
	oreb: {
		value: (r) => sub(r, "orb") ?? r.oreb ?? r.reb,
		table: () => "reb",
	},
	// Length: wingspan, and wingspan over height (only with the wingspan rating)
	length: {
		value: (r) =>
			typeof r.wng === "number"
				? clamp100(mean([r.wng, 50 + 4 * (r.wng - r.hgt)]))
				: undefined,
		table: () => "wng",
	},
	// Ball security: the ball-security sub-rating (or his handle) and the handle-under-pressure trait
	secure: {
		value: (r, t) => clamp100((sub(r, "sec") ?? r.drb) + nudge(t, "handle")),
		table: () => "drb",
	},
	// Switchability: lateral quickness, perimeter and interior D, a size in the middle, and the versatility trait
	switchD: {
		value: (r, t) =>
			clamp100(
				mean([
					sub(r, "lat") ?? r.spd,
					r.pdef ?? r.diq,
					r.idef ?? r.diq,
					100 - 2 * Math.abs(r.hgt - 48),
				]) + nudge(t, "defensiveVersatility"),
			),
		table: (r) => (r.pdef !== undefined ? "pdef" : "diq"),
	},
	// Rim running / lob threat: max vertical (or leaping), size, finishing, speed
	rimRun: {
		value: (r) => mean([sub(r, "mxv") ?? r.jmp, r.hgt, r.dnk, r.dnk, r.spd]),
		table: () => "dnk",
	},
	// Screening / roll man: strength, size, offensive rebounding, contact finishing, and the screen trait
	roll: {
		value: (r, t) =>
			clamp100(
				mean([
					r.stre,
					r.hgt,
					sub(r, "orb") ?? r.oreb ?? r.reb,
					sub(r, "con") ?? r.dnk,
				]) + nudge(t, "screen"),
			),
		table: () => "stre",
	},
	// Transition: speed, finishing, the floater (or close-range touch)
	transition: {
		value: (r) => mean([r.spd, r.dnk, sub(r, "flt") ?? r.ins]),
		table: () => "spd",
	},
	// archetype review 2082: touch (floaters and close shots: the small finisher's game, which read as "post" and was vetoed on
	// a guard); without sub-ratings, the inside rating
	touch: {
		value: (r) => {
			const f = sub(r, "flt");
			const c = sub(r, "cls");
			return f === undefined && c === undefined ? r.ins : mean([f, c]);
		},
		table: () => "ins",
	},
	// The sub-skills (SUB_SKILLS): they choose a noun and test a catalog name, never a family of their own
	pullUpJ: {
		value: (r) => mean([sub(r, "tod"), sub(r, "pul"), r.dsh]) || undefined,
		table: () => "fg",
	},
	spotUpJ: {
		value: (r) => mean([sub(r, "tcs"), sub(r, "spu"), r.csh]) || undefined,
		table: () => "tp",
	},
	range: { value: (r) => sub(r, "rng"), table: () => "tp" },
	vision: { value: (r) => sub(r, "vis"), table: () => "pss" },
	accuracy: { value: (r) => sub(r, "acc"), table: () => "pss" },
	dreb: { value: (r) => sub(r, "drd") ?? r.dreb, table: () => "reb" },
	blocks: { value: (r) => sub(r, "blk"), table: () => "idef" },
	interiorD: {
		value: (r) => sub(r, "idf") ?? r.idef,
		table: (r) => (r.idef !== undefined ? "idef" : "diq"),
	},
	freeThrow: { value: (r) => r.ft, table: () => "ft" },
	// (veteran: what he knows, oiq, diq and the veteran-savvy trait; only read from age 30, cover.ts)
	veteran: {
		value: (r, t) => mean([r.oiq, r.diq, numTrait(t, "veteranSavvy")]),
		table: () => "oiq",
	},
	// The tools (TOOL_KEYS): read against the same norms, never a skill
	burst: { value: (r) => sub(r, "sls") ?? r.spd, table: () => "spd" },
	lateral: { value: (r) => sub(r, "lat") ?? r.spd, table: () => "spd" },
	leap: {
		value: (r) => Math.max(r.jmp, sub(r, "mxv") ?? 0),
		table: () => "jmp",
	},
	reach: {
		value: (r) => sub(r, "stj") ?? (typeof r.wng === "number" ? r.wng : r.hgt),
		table: () => "hgt",
	},
	size: { value: (r) => r.hgt, table: () => "hgt" },
	// Motor: the motor and hustle traits and endurance (only with traits: never read without them)
	motor: {
		value: (r, t) => {
			const m = trait(t, "motor");
			const h = trait(t, "hustle");
			return m === undefined && h === undefined
				? undefined
				: mean([r.endu, m ?? h, h ?? m]);
		},
		table: () => "endu",
	},
};
export const NOUNS = Object.keys(NOUN_VALUE) as NounKey[];
// archcov: each noun's value among the players of one position group (guards, wings, bigs): the quantiles of the
// values themselves (RQ_POINTS points, 0%..100%)
export type NounGroupQuantiles = Partial<
	Record<PosGroup | "all", Partial<Record<NounKey, number[]>>>
>;
export const nounValue = (
	k: NounKey,
	r: ArchetypeRatings,
	t?: Partial<Record<string, number>>,
) => NOUN_VALUE[k].value(r, t);
export const nounGroupQuantiles = (
	rows: readonly { ratings: ArchetypeRatings; pos?: string }[],
): NounGroupQuantiles => {
	const out: NounGroupQuantiles = {};
	// ("all": the league's own table of each noun's value, so a blended noun is read against its own blend)
	for (const g of ["all", "guard", "wing", "big"] as const) {
		const mine = rows.filter(
			(x) => g === "all" || (x.pos !== undefined && GROUP_OF_POS[x.pos] === g),
		);
		if (mine.length < 40) {
			continue;
		}
		const t: Partial<Record<NounKey, number[]>> = {};
		for (const k of NOUNS) {
			const v = mine
				.map((x) => NOUN_VALUE[k].value(x.ratings))
				.filter((x): x is number => x !== undefined && Number.isFinite(x))
				.sort((a, b) => a - b);
			// (archskill: a skill few players have a value for, length without wingspans or motor without traits: no table)
			if (v.length < 40) {
				continue;
			}
			t[k] = Array.from({ length: RQ_POINTS }, (_, i) => {
				const p = (i / (RQ_POINTS - 1)) * (v.length - 1);
				const lo = Math.floor(p);
				const hi = Math.min(v.length - 1, lo + 1);
				return Math.round((v[lo]! + (v[hi]! - v[lo]!) * (p - lo)) * 10) / 10;
			});
		}
		out[g] = t;
	}
	return out;
};
const GROUP_OF_POS: Record<string, PosGroup> = {
	PG: "guard",
	G: "guard",
	SG: "guard",
	GF: "wing",
	SF: "wing",
	F: "wing",
	PF: "big",
	FC: "big",
	C: "big",
};
// The base rating the regenerator raises for a noun (it sets base ratings only)
export const NOUN_RATING: Record<NounKey, keyof ArchetypeRatings> = {
	three: "tp",
	mid: "fg",
	post: "ins",
	finish: "dnk",
	rimD: "diq",
	perimD: "diq",
	steal: "diq",
	handle: "drb",
	creator: "drb",
	pass: "pss",
	reb: "reb",
	speed: "spd",
	jump: "jmp",
	strength: "stre",
	crafty: "oiq",
	foulDraw: "ft",
	cut: "dnk",
	helpD: "diq",
	postD: "diq",
	oreb: "reb",
	length: "hgt",
	secure: "drb",
	switchD: "diq",
	rimRun: "dnk",
	roll: "stre",
	transition: "spd",
	motor: "endu",
	touch: "ins",
	pullUpJ: "fg",
	spotUpJ: "tp",
	range: "tp",
	vision: "pss",
	accuracy: "pss",
	dreb: "reb",
	blocks: "diq",
	interiorD: "diq",
	freeThrow: "ft",
	veteran: "oiq",
	burst: "spd",
	lateral: "spd",
	leap: "jmp",
	reach: "hgt",
	size: "hgt",
};
// The rating at a standing among the league's players
export const ratingAtPct = (k: string, p: number, rq?: RatingQuantiles) => {
	const t = tableOf(k, rq);
	if (!t) {
		return 50;
	}
	const pos = p * (t.length - 1);
	const lo = Math.floor(pos);
	const hi = Math.min(t.length - 1, lo + 1);
	return t[lo]! + (t[hi]! - t[lo]!) * (pos - lo);
};

export type NounScore = {
	key: NounKey;
	value: number;
	pct: number;
	// how far above the league's 90th percentile, in units of its top spread (breaks ties at the very top)
	above: number;
	// archskill: no value for it (length without wingspans, motor without traits): standing 0
	missing?: true;
};

const tableOf = (k: string, rq?: RatingQuantiles) =>
	(rq as Record<string, number[] | undefined> | undefined)?.[k] ??
	(GATE_REF as Record<string, number[] | undefined>)[k] ??
	// (rim protection's reference table: its values among the reference leagues' players, nounGroups.data.ts)
	(k === "rimD" ? NOUN_GROUP_REF.all?.rimD : undefined) ??
	(k === "rimMake" ? NOUN_GROUP_REF.all?.finish : undefined);

export const pctOf = (k: string, v: number, rq?: RatingQuantiles): number => {
	const t = tableOf(k, rq);
	return t ? percentileIn(t, v) : 0.5;
};

// archstick: best standing first; a tie (the same standing and the same height over the league's top) goes the same
// way every time, by the nouns' order in NOUNS, so a label never turns on which way a sort fell
const byStanding =
	(at: (s: NounScore) => number) => (a: NounScore, b: NounScore) =>
		at(b) - at(a) ||
		b.above - a.above ||
		NOUNS.indexOf(a.key) - NOUNS.indexOf(b.key);
// Every noun's score, best standing first
export const nounScores = (
	r: ArchetypeRatings,
	rq?: RatingQuantiles,
	// archskill: his traits (only the visible ones are read: SKILL_TRAITS)
	traits?: Partial<Record<string, number>>,
	// archskill: which skills (by default the reading-28 ones, as the callers outside the coverage reading read them:
	// the draft class's skill mix, the aim targets, the user's verdicts; the coverage reading asks for all of them)
	keys: readonly NounKey[] = OLD_NOUNS,
): NounScore[] =>
	keys
		.map((key): NounScore => {
			const v = NOUN_VALUE[key].value(r, traits);
			if (v === undefined || !Number.isFinite(v)) {
				return { key, value: 0, pct: 0, above: -1, missing: true };
			}
			const value = v;
			const tk = NOUN_VALUE[key].table(r);
			const t = tableOf(tk, rq);
			const q90 = t ? t[Math.round(0.9 * (t.length - 1))]! : 70;
			const top = t ? t.at(-1)! : 100;
			return {
				key,
				value,
				pct: pctOf(tk, value, rq),
				above: (value - q90) / Math.max(1, top - q90),
			};
		})
		.sort(byStanding((s) => s.pct));

// archnouns4 (the user: "a lot of high flyer builds, maybe too many"): leaping names him only from the league's top
// 10%, and ranks ATH_DISCOUNT below a skill at the same standing, so a skill that is close wins (speed and strength
// stay as they were: the user's audit names his top strength and speed, "Interior Force", "Track Star")
export const ATH_NOUNS: ReadonlySet<NounKey> = new Set(["jump"]);
export const ATH_CLEAR: Partial<Record<NounKey, number>> = { jump: 0.9 };
export const ATH_DISCOUNT = 0.04;
// A defensive skill in his defensive label from this standing (or among his three best)
export const DEF_LABEL_PCT = 0.85;
const clearAt = (k: NounKey) =>
	k === "crafty" ? CRAFTY_PCT : (ATH_CLEAR[k] ?? NOUN_CLEAR);
const rankPct = (s: NounScore) =>
	s.pct - (ATH_NOUNS.has(s.key) ? ATH_DISCOUNT : 0);
// The nouns he qualifies for (Crafty only from the top 15%), best first (athletic nouns discounted). archstick: a near
// tie (within HYST) goes to the nouns last season's label named (`favored`), so "his three best" and "his best" do not
// swap between two skills at about the same standing from one season to the next; the bars themselves never move.
export const clearedNouns = (
	scores: readonly NounScore[],
	favored?: ReadonlySet<NounKey>,
): NounScore[] =>
	scores
		.filter((s) => s.pct >= clearAt(s.key))
		.sort(
			byStanding((s) => rankPct(s) + (favored?.has(s.key) ? STICK_TIE : 0)),
		);

export const twoWayOk = (r: ArchetypeRatings, rq?: RatingQuantiles) => {
	const perim = NOUN_VALUE.perimD.value(r) ?? 0;
	const rim = NOUN_VALUE.rimD.value(r) ?? 0;
	const d = Math.max(perim, rim);
	const pct = Math.max(
		pctOf(NOUN_VALUE.perimD.table(r), perim, rq),
		pctOf(NOUN_VALUE.rimD.table(r), rim, rq),
	);
	return d >= TWO_WAY_MIN && pct >= TWO_WAY_PCT;
};
export const mobile = (r: ArchetypeRatings, rq?: RatingQuantiles) =>
	Math.max(pctOf("spd", sub(r, "lat") ?? r.spd, rq), pctOf("spd", r.spd, rq)) >=
	MOBILE_PCT;

export const OFFENSE: ReadonlySet<NounKey> = new Set([
	"three",
	"mid",
	"post",
	"finish",
	"handle",
	"creator",
	"pass",
	// archskill (reading 29)
	"foulDraw",
	"cut",
	"secure",
	"rimRun",
	"roll",
]);

// ---- special names (builds) ----
// The nouns a concept of a build's name says (a concept that is no noun makes the build no special name)
const CONCEPT_NOUNS: Record<string, NounKey[] | "twoWay" | null> = {
	twoWay: "twoWay",
	lockdown: ["perimD"],
	switchD: ["perimD"],
	steal: ["steal"],
	pressure: ["steal"],
	rimD: ["rimD"],
	reb: ["reb"],
	oreb: ["reb"],
	outlet: ["reb", "pass"],
	threeLevel: ["three", "mid"],
	insideOut: ["three", "finish"],
	catchShoot: ["three"],
	shotHunt: ["three"],
	midPaint: ["mid", "post"],
	midPost: ["mid", "post"],
	mid: ["mid"],
	pullUp: ["mid", "creator"],
	post: ["post"],
	paint: ["post"],
	slash: ["finish", "handle"],
	finish: ["finish"],
	dunk: ["finish"],
	hammer: ["finish"],
	air: ["jump"],
	lob: ["jump"],
	riser: ["jump"],
	run: ["speed"],
	burner: ["speed"],
	tempo: ["speed", "pass"],
	creator: ["creator"],
	pass: ["pass"],
	wizard: ["pass", "handle"],
	tripleDouble: ["pass", "reb"],
	strength: ["strength"],
	skill: ["crafty"],
};
// The nickname builds, by hand (their words are no concepts)
const NICKNAMES: Record<string, NounKey[]> = {
	"Footwork Pharaoh": ["post", "crafty"],
	"From The Logo": ["three"],
	"Shifty King": ["handle", "creator"],
	"Big Glide": ["handle", "speed"],
	"Ankle Taker": ["creator", "handle"],
	"Yamming Force of Nature": ["jump", "finish"],
	"Point-Fading Wizard": ["mid", "pass"],
};
export type Special = {
	id: string;
	name: string;
	nouns: NounKey[];
	twoWay: boolean;
	elite: boolean;
};
// The nouns a build's name is made of, when it can be a special name at all (every word a noun, one to three nouns)
export const specialNounsOf = (
	name: string,
): { nouns: NounKey[]; twoWay: boolean } | undefined => {
	let nouns: NounKey[] | undefined = NICKNAMES[name];
	let twoWay = false;
	if (!nouns) {
		const cs = conceptsOf(name);
		if (cs.length === 0) {
			return undefined;
		}
		const set = new Set<NounKey>();
		for (const c of cs) {
			const m = CONCEPT_NOUNS[c.key];
			if (m === "twoWay") {
				twoWay = true;
			} else if (m) {
				for (const n of m) {
					set.add(n);
				}
			} else {
				return undefined;
			}
		}
		nouns = [...set];
	}
	return nouns.length === 0 || nouns.length > 3 ? undefined : { nouns, twoWay };
};
const specialCache = new Map<Pos, Special[]>();
export const specialsAt = (pos: Pos): Special[] => {
	const hit = specialCache.get(pos);
	if (hit) {
		return hit;
	}
	const out: Special[] = [];
	for (const a of ARCHETYPES) {
		if (!a.positions.includes(pos) || a.expanded || a.trait) {
			continue;
		}
		const name = nameAt(a, pos);
		const sn = specialNounsOf(name);
		if (!sn) {
			continue;
		}
		out.push({
			id: a.id,
			name,
			nouns: sn.nouns,
			twoWay: sn.twoWay,
			elite: ELITE_RE.test(name),
		});
	}
	specialCache.set(pos, out);
	return out;
};
// Words a special name may only have at some positions, or with a trait
export const BIG_POS: ReadonlySet<Pos> = new Set(["PF", "FC", "C"]);
const TRAIT_WORDS: [RegExp, string, number][] = [
	[/Hustle|Hustling|Energy|Junkyard|Gritty|Grinder|Spark Plug/, "hustle", 75],
	[
		/Screen|Rolling|Roll Man|Roll-Man|Pick-and-Pop|Popper|Popping/,
		"screen",
		50,
	],
	[/Off-Ball|Cutting/, "offBall", 55],
	[/Motor|Demon|Relentless/, "motor", 75],
	[/Clutch|Ice-Cold|Closer/, "clutch", 75],
	[/Ruthless/, "competitiveness", 55],
	[/Savvy|Veteran|Old Head/, "veteranSavvy", 55],
	[/Iron|Durable/, "durability", 55],
	[/Versatile|Switchable/, "defensiveVersatility", 55],
];
// archaudit: words a position (his size band) rules out, whatever his ratings say: rim protection on a guard, post
// scoring on a point or combo guard, and on a center (FC/C) the primary ball handler's words unless his handle stands
// at BIG_HANDLE_PCT or more (a center with no handle is no "Playmaker" or "Floor General", however well he passes)
const SMALL_GUARD_POS: ReadonlySet<Pos> = new Set(["PG", "G"]);
const CENTER_POS: ReadonlySet<Pos> = new Set(["FC", "C"]);
export const RIM_WORDS_RE =
	/Rim-Protect|Rim Protector|Paint Protector|Paint-Protecting|Shot-Eras|Shot Eraser|Shot-Blocking|Shot Blocker|Backline/;
export const POST_WORDS_RE = /\bPost\b|\bPost-|-Post\b/;
export const HANDLER_WORDS_RE =
	/Ball-Handling|Ball Handler|\bHandler\b|Floor General|\bPoint\b|Point Guard|Playmak|Dimer|Diming|Distributor/;
export const BIG_HANDLE_PCT = 0.4;
// The same gates for a skill (the noun his plain skill name would say)
export const nounFitsPos = (k: NounKey, pos: Pos, handle?: number) =>
	!(
		(k === "rimD" && GUARD_POS.has(pos)) ||
		(k === "post" && SMALL_GUARD_POS.has(pos)) ||
		(k === "handle" &&
			CENTER_POS.has(pos) &&
			handle !== undefined &&
			handle < BIG_HANDLE_PCT)
	);
export const wordsFit = (
	name: string,
	pos: Pos,
	traits?: Record<string, number>,
	// his ball handling's standing (0..1); undefined: not checked (the regenerator's aim)
	handle?: number,
): boolean => {
	if (RIM_WORDS_RE.test(name) && GUARD_POS.has(pos)) {
		return false;
	}
	if (POST_WORDS_RE.test(name) && SMALL_GUARD_POS.has(pos)) {
		return false;
	}
	if (
		handle !== undefined &&
		handle < BIG_HANDLE_PCT &&
		CENTER_POS.has(pos) &&
		HANDLER_WORDS_RE.test(name)
	) {
		return false;
	}
	// (archetype review 2082: Stretch on wings and bigs, never on a guard: the review's Stretch Help Defender and Stretch Glass
	// Cleaner are wings)
	if (/Stretch/.test(name) && GUARD_POS.has(pos)) {
		return false;
	}
	if (/\bFour\b/.test(name) && pos !== "F" && pos !== "PF") {
		return false;
	}
	if (/\bFive\b/.test(name) && pos !== "FC" && pos !== "C") {
		return false;
	}
	// (review 2050: a position word in a name agrees with his position: no "Do-It-All Wing" on a big, no "Two Guard" on a PG)
	if (
		(/\bWing\b/.test(name) && BIG_POS.has(pos)) ||
		(/\bTwo Guard\b/.test(name) && pos === "PG")
	) {
		return false;
	}
	for (const [re, key, min] of TRAIT_WORDS) {
		if (re.test(name) && (traits?.[key] ?? 0) < min) {
			return false;
		}
	}
	return true;
};

// archnouns: whether a build can be the label the Ratings Regenerator aims at: a special name whose words are all
// nouns, with no 2-Way and no defensive noun next to an offensive one (a two-way player has a main name and a
// defensive label), no trait word (the regenerator sets no traits) and, at a position, no big's word on a non-big
export const aimReachable = (name: string, pos?: Pos): boolean => {
	const sn = specialNounsOf(name);
	if (!sn || sn.twoWay) {
		return false;
	}
	const def = sn.nouns.filter((n) => DEF_NOUN_KEYS.has(n));
	if (def.length > 0 && def.length < sn.nouns.length) {
		return false;
	}
	if (TRAIT_WORDS.some(([re]) => re.test(name))) {
		return false;
	}
	// (archnouns4: and every promise its words make is one of its nouns: a word that needs another skill, a trait or a
	// sub-rating the regenerator doesn't set makes the name unreachable)
	const has = (n: NounKey) =>
		sn.nouns.includes(n) || (n === "handle" && sn.nouns.includes("creator"));
	for (const w of WORD_REQ) {
		if (!w.re.test(name)) {
			continue;
		}
		if ("nouns" in w ? !w.nouns.every(has) : "trait" in w) {
			return false;
		}
		if (
			"check" in w &&
			/slasher|shot-creation|mobility|high flyer/.test(w.why)
		) {
			return false;
		}
	}
	return pos === undefined || wordsFit(name, pos, {});
};
const DEF_NOUN_KEYS: ReadonlySet<NounKey> = new Set([
	"rimD",
	"perimD",
	"steal",
]);

// (for tests)
export const allConceptKeys = () => CONCEPTS.map((c) => c.key);

// ---- trait keywords (the user's list): each has front words (in front of a skill: "Clutch 3PT Wing") and end words
// (the name itself when the trait is what he is: "Closer"), and the test the trait has to pass ----
export type TraitKeyword = {
	key: string;
	// descriptor keys of the front words, and the role whose names are the end words (grammar.ts)
	desc: string;
	role: string;
	// how far over its bar he is (positive: he has it)
	over: (x: NounInput, pct: Record<NounKey, number>, group: PosGroup) => number;
	// variant index of the front / end word that fits him (default 0)
	variant?: (x: NounInput) => number;
};
const tr = (x: NounInput, k: string) => x.traits?.[k] ?? -Infinity;
export const TRAIT_KEYWORDS: TraitKeyword[] = [
	{
		key: "clutch",
		desc: "tClutchD",
		role: "tCloser",
		over: (x) => ((x.ovr ?? 0) >= ONE_NOUN_OVR ? tr(x, "clutch") - 75 : -1),
	},
	{
		key: "savvy",
		desc: "tSavvyD",
		role: "tOldHead",
		over: (x) => ((x.age ?? 0) >= 30 ? tr(x, "veteranSavvy") - 75 : -1),
		variant: (x) => ((x.age ?? 0) >= 32 ? 1 : 0),
	},
	{
		key: "ironMan",
		desc: "tIronD",
		role: "tIronMan",
		over: (x) => ((x.r.endu ?? 0) >= 70 ? tr(x, "durability") - 75 : -1),
	},
	{
		key: "versatile",
		desc: "tVersatileD",
		role: "tVersatile",
		over: (x) => tr(x, "defensiveVersatility") - TRAIT_WORD_MIN,
	},
	{
		key: "rolling",
		desc: "tRollingD",
		role: "tRollMan",
		over: (x, pct, group) =>
			group === "big" && pct.finish >= GENERIC_PCT
				? tr(x, "screen") - TRAIT_WORD_MIN
				: -1,
	},
	{
		key: "pop",
		desc: "tPopD",
		role: "tPopper",
		over: (x, pct, group) =>
			group === "big" && pct.three >= NOUN_CLEAR ? tr(x, "screen") - 60 : -1,
	},
	{
		key: "demon",
		desc: "tDemonD",
		role: "tDemon",
		over: (x) => Math.max(tr(x, "motor"), tr(x, "hustle")) - 80,
	},
	{
		key: "offBall",
		desc: "tOffBallD",
		role: "tOffBall",
		over: (x, _pct, group) =>
			group !== "big" ? tr(x, "offBall") - TRAIT_WORD_MIN : -1,
	},
	{
		key: "hustle",
		desc: "tHustleD",
		role: "tHustler",
		over: (x) => tr(x, "hustle") - TRAIT_WORD_MIN,
	},
];
// His strongest trait keyword, if any
export const traitKeywordOf = (
	x: NounInput,
	pct: Record<NounKey, number>,
	group: PosGroup,
): TraitKeyword | undefined => {
	let best: TraitKeyword | undefined;
	let bestOver = -Infinity;
	for (const t of TRAIT_KEYWORDS) {
		const o = t.over(x, pct, group);
		if (o >= 0 && o > bestOver) {
			best = t;
			bestOver = o;
		}
	}
	return best;
};
// (Connector: an end word with no trait: good passing and IQ, no standout skill)
export const connector = (pct: Record<NounKey, number>) =>
	pct.pass >= 0.55 && pct.crafty >= 0.55;

// ---- the pick ----
export type NounInput = {
	r: ArchetypeRatings;
	pos: Pos;
	ovr?: number;
	pot?: number;
	age?: number;
	prospect?: boolean;
	traits?: Record<string, number>;
	rq?: RatingQuantiles;
	// archcov: each noun's values among the players of his position group in his league (absent: the reference
	// league's, nounGroups.data.ts)
	ng?: NounGroupQuantiles;
	// last season's pick, to keep its order when it is still about as good (archstick: and his whole label, `id` his
	// main name's id, kept while every rule still holds and it is about as good)
	prev?: {
		special?: string;
		nouns?: NounKey[];
		trait?: string;
		id?: string;
	};
	// archstick: false for the plain order of his nouns (no near tie given to last season's)
	tie?: false;
	// archcov: every standing moved by this much (re-checking last season's label with slack)
	slack?: number;
	// the user's "Doesn't fit" verdicts with no pick
	rejected?: readonly Rejection[];
	// how common each label is in the league (share, by id): a near-tie goes to the rarer name
	common?: Record<string, number>;
};
// (a name held by 10% of the league pays SPREAD_PEN * 0.1 in a tie: enough to settle a near-tie, never to beat a better fit)
export const SPREAD_PEN = 3;
export type NounPick = (
	| {
			kind: "special";
			id: string;
			name: string;
			nouns: NounKey[];
			conf: number;
	  }
	| {
			kind: "composed";
			// descriptor keys, in noun order, and the position word
			descs: string[];
			role: PosWord;
			nouns: NounKey[];
			conf: number;
			// display variants of its words (grammar.ts WordPick)
			pick?: Record<string, string>;
			// archstick: last season's id, kept as it was
			keepId?: string;
	  }
	| { kind: "trait"; key: string; name: string; conf: number }
	// no name of his own from his nouns: an honest name, about this noun (or about nothing)
	| { kind: "honest"; noun?: NounKey; conf: number }
) & {
	// archcov: the skills (and modifiers) the main name names, and why the name was chosen
	main?: NounKey[];
	explain?: CoverExplain;
	// archstick: read in the plain order of his nouns (NounInput.tie)
	tie?: false;
	// archcov: read with this slack (last season's label re-checked: NounInput.slack)
	slack?: number;
	// archfam: whether the main name covers his top two skills (families): last season's label is kept only while it does
	coversTop2?: boolean;
};

// How sure the name is (0..1): how clearly his named nouns clear the bar and stand above the next one he isn't named for
export const confOf = (
	cleared: readonly NounScore[],
	named: readonly NounKey[],
) => {
	const pcts = named
		.map((n) => cleared.find((c) => c.key === n)?.pct)
		.filter((p): p is number => p !== undefined);
	if (pcts.length === 0) {
		return 0.5;
	}
	const low = Math.min(...pcts);
	const next =
		cleared.find((c) => !named.includes(c.key))?.pct ?? NOUN_CLEAR - 0.1;
	const clear = Math.min(1, (low - NOUN_CLEAR) / 0.2);
	const gap = Math.min(1, Math.max(0, (low - next) / 0.1));
	return Math.round((0.4 + 0.35 * clear + 0.25 * gap) * 100) / 100;
};

export const groupOfPos = (pos: Pos): PosGroup =>
	pos === "PG" || pos === "G" || pos === "SG"
		? "guard"
		: pos === "GF" || pos === "SF" || pos === "F"
			? "wing"
			: "big";

// The sub-rating that leads (by SUB_LEAN or more) among some, or undefined
export const leadSub = (
	r: ArchetypeRatings,
	keys: string[],
): string | undefined => {
	const v = keys
		.map((k) => ({ k, v: sub(r, k) }))
		.filter((x): x is { k: string; v: number } => x.v !== undefined)
		.sort((a, b) => b.v - a.v || keys.indexOf(a.k) - keys.indexOf(b.k));
	return v.length >= 2 && v[0]!.v - v[1]!.v >= SUB_LEAN ? v[0]!.k : undefined;
};
// (the user: "split common labels using sub-ratings": the plain word of a noun says which kind of it he is)
export const SUB_WORD: Partial<
	Record<
		NounKey,
		{ keys: string[]; words: Record<string, string>; groups?: PosGroup[] }
	>
> = {
	three: {
		keys: ["tcs", "tod"],
		words: { tcs: "spotUp", tod: "pullUp" },
		groups: ["guard", "wing"],
	},
	finish: {
		keys: ["con", "fns"],
		words: { con: "powerFinishing", fns: "finesse" },
	},
	post: {
		keys: ["pst", "cls", "flt"],
		words: { cls: "closeRange", flt: "floater" },
		groups: ["guard", "wing"],
	},
	handle: { keys: ["hnd", "sec"], words: { hnd: "shifty", sec: "steady" } },
	// (archskill: a post defender's word is his own skill's now, post defense)
	rimD: {
		keys: ["blk", "idf"],
		words: { blk: "shotBlocking" },
	},
	speed: { keys: ["sls", "lat"], words: { lat: "twitchy" } },
};
export const nounWord = (
	n: NounKey,
	elite: boolean,
	group: PosGroup,
	r?: ArchetypeRatings,
): string => {
	const w = NOUN_DESC[n];
	if (elite) {
		return w.eliteByGroup?.[group] ?? w.elite ?? w.byGroup?.[group] ?? w.desc;
	}
	const sw = SUB_WORD[n];
	if (r && sw && (!sw.groups || sw.groups.includes(group))) {
		const k = leadSub(r, sw.keys);
		const d = k ? sw.words[k] : undefined;
		if (d) {
			return d;
		}
	}
	return w.byGroup?.[group] ?? w.desc;
};
for (const [n, sw] of Object.entries(SUB_WORD)) {
	for (const d of Object.values(sw!.words)) {
		DESC_NOUN[d] ??= n as NounKey;
	}
}

// ---- the name checker (the user: no name that repeats a word or an idea, stacks more than three descriptors or
// pairs opposite ideas) ----
const STOP_WORDS: ReadonlySet<string> = new Set(["the", "and", "of", "way"]);
const OPPOSITES: [RegExp, RegExp][] = [
	[
		/Backline|Shot-Eras|Rim-Protect|Paint-Protect|Rim-Reap/,
		/Mid-Range|Middy|Pull-Up|Sniper|Sharpshoot|Shot Hunter/,
	],
	[/Lockdown|Defensive/, /Empty-Calorie|Offensive-Minded/],
	[/Earthbound|Slow-Motion/, /High-Flying|Speedy|Bouncy|Burner/],
];
export const nameProblem = (name: string): string | undefined => {
	const toks = name
		.split(/[\s-]+/)
		.map((t) => t.toLowerCase())
		.filter((t) => t.length > 2 && !STOP_WORDS.has(t));
	if (
		new Set(toks).size !== toks.length ||
		// (archfam: "Post-Scoring Scorer")
		/Scoring\b.*\bScorer\b/.test(name)
	) {
		return "repeats a word";
	}
	const cs = conceptsOf(name);
	if (cs.length > 4) {
		return "more than three descriptors";
	}
	const single = cs
		.map((c) => CONCEPT_NOUNS[c.key])
		.filter((m): m is NounKey[] => Array.isArray(m) && m.length === 1)
		.map((m) => m[0]!);
	if (new Set(single).size !== single.length) {
		return "repeats an idea";
	}
	for (const [a, b] of OPPOSITES) {
		if (a.test(name) && b.test(name)) {
			return "opposite ideas";
		}
	}
	return undefined;
};

// archskill (reading 29): a skill-noun name never says one stem twice ("Defensive Help Defender", "Rebounding
// Rebounder"): two words that start with the same five letters
export const stemRepeat = (name: string): boolean => {
	const stems = name
		.split(/[\s-]+/)
		.filter((t) => t.length >= 5)
		.map((t) => t.slice(0, 5).toLowerCase());
	return new Set(stems).size !== stems.length;
};

// ---- the words' promises (archnouns4, the user's 2053 audit): every word of a name is checked against what it
// promises, the same way for every kind of name (special names, the user's own names, noun names, end words, honest
// names, defensive labels). A skill word needs its noun in the league's top 30% AND among his three best; a trait word
// needs the trait at its bar; an elite word an elite ovr. (The user's audit reads each word on its own: "Wing-Running"
// is his motor, "Hammer" his strength, "Defensive" his perimeter D, "Step Back" his handle and shot creation.)
export type NameCtx = {
	// his nouns in the league's top 30% (crafty apart), and his three best of them
	cleared: ReadonlySet<NounKey>;
	top3: ReadonlySet<NounKey>;
	// his standing at a noun (0..1)
	pct: (k: NounKey) => number;
	// his shot-creation sub-rating's standing (undefined without sub-ratings)
	crtPct?: number;
	traits?: Record<string, number>;
	eliteOvr: boolean;
	mobile: boolean;
	ovr: number;
	// a young player with upside (honest.ts hasUpside)
	upside: boolean;
	age?: number;
	// archetype review 2082: whether a skill is at the elite tier (an elite word checks the skill it names)
	eliteOf?: (k: NounKey) => boolean;
	// the name's own skills
	list?: readonly NounKey[];
	// the name itself (the elite words read it)
	name?: string;
};
type WordReq =
	// each of these nouns: top 30% and among his three best
	| { re: RegExp; nouns: NounKey[]; why: string }
	// one of these nouns in the top 30%
	| { re: RegExp; any: NounKey[]; why: string }
	// a trait at its bar (no traits: never)
	| { re: RegExp; trait: string; min: number; why: string }
	| { re: RegExp; check: (c: NameCtx) => boolean; why: string };
export const WORD_REQ: WordReq[] = [
	// shooting
	{
		re: /\b3PT\b|\bThree\b(?!-Level)|Sniper|Sharpshoot|Shooter|Shooting|Spacer|Spacing|Marksman|Deadeye|Splash|Logo|\bArc\b|Deep\b|Bomber|Stretch|Pick & Pop|Pick-and-Pop|Popp|Catch & Shoot|Catch-and-Shoot|Corner|Trey/,
		nouns: ["three"],
		why: "3PT",
	},
	{
		re: /Gunner|Shot Hunter|Shotmaker|Shot-Maker|Jumper\b/,
		any: ["three", "mid"],
		why: "a jumper (3PT or mid-range)",
	},
	{
		re: /Three-Level|3-Level/,
		nouns: ["three", "mid", "finish"],
		why: "three levels",
	},
	// (archfam: 3-Level: 3PT, mid-range and finishing all at the 78th percentile)
	{
		re: /Three-Level|3-Level/,
		check: (c) =>
			c.pct("three") >= THREE_LEVEL_PCT &&
			c.pct("mid") >= THREE_LEVEL_PCT &&
			c.pct("finish") >= THREE_LEVEL_PCT,
		why: "3PT, mid-range and finishing in the top 22%",
	},
	{
		re: /Scorer|Bucket|\bScoring\b/,
		any: ["three", "mid", "post", "finish"],
		why: "a scoring skill",
	},
	{
		re: /Mid-Range|Middy|Mid-Post|Pull-Up|Fadeaway|Fading|\bFade\b|Maestro|Elbow/,
		nouns: ["mid"],
		why: "mid-range",
	},
	{
		re: /\bPost(?![ -]Defend)|Footwork|Pharaoh|Step-Through|Back-to-Basket|Bully|\bPaint\b(?![ -]Finish)/,
		nouns: ["post"],
		why: "post scoring",
	},
	{
		re: /Finish|Dunk|Rim Wrecker|Rim-Wreck|Hammer|Slam|Layup|Acrobat|Attacker|Rim-Rocking|Rim-Running|Rim Runner|Cutter|Lob\b/,
		nouns: ["finish"],
		why: "finishing",
	},
	{
		re: /\bArtist\b/,
		check: (c) =>
			(c.cleared.has("finish") && c.top3.has("finish")) ||
			(c.cleared.has("mid") && c.top3.has("mid")),
		why: "finishing or mid-range touch",
	},
	// handle and creation
	{
		re: /Ball-Handling|Handle|Shifty|\bIso\b|Step Back|Step-Back|Shot-Creat|Shot Creator|Creator|Ankle|Live-Dribble|Dribbl|Driver/,
		nouns: ["handle"],
		why: "ball handling",
	},
	{
		re: /Step Back|Step-Back|Live-Dribble|Shot-Creat|Shot Creator|Ankle/,
		check: (c) => c.crtPct === undefined || c.crtPct >= NOUN_CLEAR,
		why: "the shot-creation sub-rating",
	},
	{
		re: /Slash|Open-Lane/,
		check: (c) => c.pct("handle") >= 0.5 && c.pct("speed") >= NOUN_CLEAR,
		why: "a slasher's handle (top 50%) and speed",
	},
	// passing, rebounding
	{
		re: /Playmak|\bDime|Diming|Dimming|Engine|Facilitat|\bPoint\b(?!-of)|Wizard|Table-Setting|Connector|\bHub\b|Catalyst|Passing(?!-Lane)|Architect|General|Triple-Double|Distribut|Outlet/,
		nouns: ["pass"],
		why: "passing",
	},
	{
		re: /Glass|Rebound|Board|Cleaner|Putback|Crash/,
		nouns: ["reb"],
		why: "rebounding",
	},
	// athleticism
	{
		re: /Speedy|Glider|\bGlide\b|Burner|Track Star|\bJet\b|Open-Lane|Twitchy|Quick|\bFast\b|Speed/,
		nouns: ["speed"],
		why: "speed",
	},
	{
		re: /High-Flying|Flyer|Flier|Pogo|Bouncy|Aerial|Highlight|Hops|Leap|Springy|Yamming|Riser|Above-the-Rim|\bAir\b/,
		nouns: ["jump"],
		why: "leaping",
	},
	// (archnouns4, the user: "a lot of high flyer builds": a high flyer also uses it, at the rim)
	{
		re: /High-Flying|Flyer|Flier|Highlight|Above-the-Rim|Aerial/,
		check: (c) =>
			c.pct("finish") >= HIGH_FLYER_FINISH || c.pct("jump") >= HIGH_FLYER_ALONE,
		why: "finishing in the top 40%, or leaping in the top 5% (a high flyer uses his leaping at the rim)",
	},
	{
		re: /Physical|Bulldozer|Bruiser|Hammer|Strong|Bully|Space Eater|\bWall\b|Brute|Muscle/,
		nouns: ["strength"],
		why: "strength",
	},
	// defense
	{
		re: /Defensive|Lockdown|Stopper|Glove|3 & D|3-and-D|Perimeter Defender|Clamp|\bLock\b|Stalker/,
		nouns: ["perimD"],
		why: "perimeter D",
	},
	{
		re: /Two-Way|2-Way/,
		// (archetype review 2082: perimeter D or rim protection, and a core offensive family, at TWO_WAY_PCT2; by position,
		// with the value floor and the ovr bar: baseWordProblems)
		check: (c) =>
			Math.max(c.pct("perimD"), c.pct("rimD")) >= TWO_WAY_PCT2 &&
			Math.max(...TWO_WAY_OFFENSE.map((n) => c.pct(n))) >= TWO_WAY_PCT2,
		why: "two ways (perimeter or rim D and an offensive skill at the 88th)",
	},
	{
		re: /Rim-Protect|Rim Protector|Shot-Block|Shot Blocker|Eras|Anchor|Swat|Post-Defend|Post Defender|Protector/,
		nouns: ["rimD"],
		why: "rim protection",
	},
	{
		re: /Ball-Hawk|Ball Hawk|Interceptor|Pickpocket|Pick-Pocket|Pick Pocket|Thief|Passing-Lane|Menace/,
		nouns: ["steal"],
		why: "steals",
	},
	{
		re: /Lockdown|\bLock\b|Clamp/,
		check: (c) => c.mobile,
		why: "mobility",
	},
	// versatility: four skills in the top 30%
	{
		re: /Jack|Swiss|Do-It-All|All-Around/,
		check: (c) => c.cleared.size >= JACK_CLEARED,
		why: `${4} skills in the top 30%`,
	},
	// traits
	{
		re: /Wing-Running|Rim-Running|Demon|Motor|Workhorse|Relentless/,
		trait: "motor",
		min: 75,
		why: "motor",
	},
	{
		re: /Hustl|\bPest\b|Chaos|Junkyard|Pressure|Gritty|Grinder/,
		trait: "hustle",
		min: 75,
		why: "hustle",
	},
	// (archaudit 2059: Energy: hustle or motor with traits; without them, his athleticism, the Energy Wing's own test)
	{
		re: /Energy/,
		check: (c) =>
			c.traits
				? Math.max(c.traits.hustle ?? -Infinity, c.traits.motor ?? -Infinity) >=
					55
				: (c.pct("speed") + c.pct("jump") + c.pct("strength")) / 3 >= 0.55,
		why: "hustle or motor",
	},
	// (archskill: with traits, the trait; without them, the skill read from his ratings)
	{
		re: /Switch/,
		check: (c) =>
			c.traits
				? (c.traits.defensiveVersatility ?? -Infinity) >= 55
				: c.pct("switchD") >= NEW_STRONG_BAR,
		why: "defensive versatility",
	},
	{
		re: /By-the-Book|By-The-Book|Caretaker|Steady/,
		trait: "consistency",
		min: 55,
		why: "consistency",
	},
	{
		re: /Caretaker/,
		trait: "shotDiscipline",
		min: 50,
		why: "shot discipline",
	},
	{ re: /Clutch|Closer|Ice-Cold/, trait: "clutch", min: 75, why: "clutch" },
	{
		re: /Off-Ball|Cutter|Mover/,
		check: (c) =>
			c.traits
				? (c.traits.offBall ?? -Infinity) >= 55
				: c.pct("cut") >= NEW_STRONG_BAR,
		why: "off-ball",
	},
	{
		re: /Roll Man|Roll-Man|Rolling|Screen/,
		check: (c) =>
			c.traits
				? (c.traits.screen ?? -Infinity) >= 50
				: c.pct("roll") >= NEW_STRONG_BAR,
		why: "screen setting",
	},
	// (archaudit 2059: with traits, the trait; without them, his age)
	{
		re: /Savvy|Veteran|Old Head/,
		check: (c) =>
			c.traits
				? (c.traits.veteranSavvy ?? -Infinity) >= 55
				: (c.age ?? 0) >= 28,
		why: "veteran savvy",
	},
	{ re: /Ruthless/, trait: "competitiveness", min: 55, why: "competitiveness" },
	{ re: /Iron\b|Durable/, trait: "durability", min: 55, why: "durability" },
	// archskill (reading 29): the new skills' words (for reports: a name's skill list says them)
	{
		re: /Foul|And-One|Free-Throw/,
		nouns: ["foulDraw"],
		why: "foul drawing",
	},
	{ re: /Backdoor|Cutter|Movement|Relocation/, nouns: ["cut"], why: "cutting" },
	{
		re: /Help-Side|Help Defender|Quarterback/,
		nouns: ["helpD"],
		why: "help defense",
	},
	{
		re: /Post-Defend|Post Stopper|Low-Post Wall/,
		nouns: ["postD"],
		why: "post defense",
	},
	{
		re: /Board-Hunting|Glass Crasher/,
		nouns: ["oreb"],
		why: "offensive rebounding",
	},
	{ re: /\bLong\b|Length|Pterodactyl/, nouns: ["length"], why: "length" },
	{ re: /Mistake-Free/, nouns: ["secure"], why: "ball security" },
	{ re: /Switchable|1-through-4/, nouns: ["switchD"], why: "switchability" },
	{
		re: /Lob-Catching|Lob Threat|Rim Runner|Vertical Spacer/,
		nouns: ["rimRun"],
		why: "rim running",
	},
	{
		re: /Screen-and-Roll|Roll Man|Short-Roll/,
		nouns: ["roll"],
		why: "screen and roll",
	},
	{ re: /Transition|Open-Court/, nouns: ["transition"], why: "transition" },
	{ re: /High-Motor|Motor Wing|Energy Big/, nouns: ["motor"], why: "motor" },
	// elite words (archskill, reading 29: and the development words of the older readings' names, never given now)
	// (audit L1 2061: an elite skill, not an elite ovr; the Great shooting tier's plain "Sharpshooter" is no elite word)
	// (archetype review 2082: per word: an elite word checks the elite tier of the skill it names, not any elite skill; the
	// Great tier's Sharpshooter and the Deep-Range flavor are no elite words)
	{
		re: ELITE_RE,
		check: (c) => eliteWordsOk(c),
		why: "the elite tier of the skill an elite word names",
	},
	// (archetype review 2082: the age words: Old-School on a slow player 29+)
	{
		re: /Old-School/,
		check: (c) =>
			(c.age ?? 0) >= 29 && c.pct("speed") < 0.5 && c.pct("leap") < 0.5,
		why: "an old-school game (29+, speed and leaping under the 50th)",
	},
	// (archcov, the user's 2064 audit: "athlete with no game" with steals in the top 1%)
	{
		re: /No Game|Raw Athlete|Big Body|Toolsy/,
		check: (c) => c.cleared.size === 0,
		why: "no basketball skill in the top 30%",
	},
	{
		re: /Developing|Project|Late Bloomer|Lottery/,
		check: (c) => c.ovr <= 30 || c.cleared.size === 0,
		why: "ovr 30 or below, or no skill",
	},
	// (archetype review 2082: Raw: 23 and under, his best skill under the Good tier)
	{
		re: /\bRaw\b/,
		check: (c) => (c.age ?? 99) <= 23 && c.cleared.size === 0,
		why: "23 or under, with no skill at the Good tier",
	},
];
// archfam: a 3-Level name needs 3PT, mid-range and finishing at this standing (cover.ts THREE_LEVEL_BAR)
export const THREE_LEVEL_PCT = 0.78;
// Four skills in the top 30% for a versatility name (the user's audit says three; the coordinator's ask: more breadth)
export const JACK_CLEARED = 4;
// A High-Flying name also needs his finishing at this standing
export const HIGH_FLYER_FINISH = 0.6;
// (or his leaping alone at this standing)
export const HIGH_FLYER_ALONE = 0.95;
// archetype review 2082: 2-Way by the numbers, by position: guards and wings perimeter D at TWO_WAY_PCT2 with a value of
// TWO_WAY_VALUE+, bigs rim protection the same; everyone a core offensive family at TWO_WAY_PCT2 and an ovr above the league's
// TWO_WAY_OVR_PCT
export const TWO_WAY_PCT2 = 0.88;
export const TWO_WAY_LAT_PCT = 0.5;
export const TWO_WAY_VALUE = 65;
export const TWO_WAY_OVR_PCT = 0.6;
export const TWO_WAY_RATING = 70;
export const TWO_WAY_OFFENSE: readonly NounKey[] = [
	"three",
	"mid",
	"post",
	"finish",
	"handle",
	"creator",
	"pass",
	"touch",
];
export const twoWayBy = (
	pct: (k: NounKey) => number,
	r: ArchetypeRatings,
	group: PosGroup,
	ovrPct: number | undefined,
): boolean => {
	const d: NounKey = group === "big" ? "rimD" : "perimD";
	return (
		pct(d) >= TWO_WAY_PCT2 &&
		(nounValue(d, r) ?? 0) >= TWO_WAY_VALUE &&
		// (review 2050: and the rating itself, pdef 70+ on a guard or wing, idef 70+ on a big: the standings alone gave 2-Way on
		// pdef 66-68)
		(group === "big" ? (r.idef ?? r.diq) : (r.pdef ?? r.diq)) >=
			TWO_WAY_RATING &&
		Math.max(...TWO_WAY_OFFENSE.map((n) => pct(n))) >= TWO_WAY_PCT2 &&
		(ovrPct === undefined || ovrPct > TWO_WAY_OVR_PCT)
	);
};
// archetype review 2082: the skills an elite word names (a word not listed: any of the name's own skills, else any skill)
const ELITE_WORD_NOUNS: [RegExp, NounKey[]][] = [
	[/Sniper|Sharpshoot|Logo|Splash|Laser|Big Range|Deadeye/, ["three"]],
	[/Lockdown|\bLock\b|Clamp|Eliminator/, ["perimD", "steal"]],
	[/Eras|Obliterat|Rim Reaper|Rim-Reaping|Fortress/, ["rimD"]],
	[
		/Shot Creator|Shot-Creating|Ankle|Walking Bucket|Walking-Bucket|\bAce\b|\bGlide\b/,
		["creator", "handle"],
	],
	[/Wizard|Architect|\bGeneral\b|Engine/, ["pass", "creator", "handle"]],
	[/Maestro/, ["mid"]],
	[/Pharaoh/, ["post"]],
	[/Titan|Juggernaut/, ["reb", "rimD", "post"]],
	[/Triple-Double/, ["pass", "reb"]],
	[/Yamming|Force of Nature/, ["finish"]],
];
// (the Great tier's words: Sharpshooter as a noun, Deep-Range as a flavor; no elite word)
const GREAT_WORDS_RE = /\b(Pull-Up |Spot-Up )?Sharpshooter$|Deep-Range/g;
const eliteWordsOk = (c: NameCtx & { name?: string }): boolean => {
	const name = (c.name ?? "").replace(GREAT_WORDS_RE, "");
	if (!ELITE_RE.test(name)) {
		return true;
	}
	if (!c.eliteOf) {
		return c.eliteOvr;
	}
	const eliteOf = c.eliteOf;
	let named = false;
	for (const [re, ks] of ELITE_WORD_NOUNS) {
		if (re.test(name)) {
			named = true;
			if (!ks.some((k) => eliteOf(k))) {
				return false;
			}
		}
	}
	if (named) {
		return true;
	}
	const list = (c.list ?? []).filter((k) => !ATH_KEYS.has(k));
	return list.length > 0 ? list.some((k) => eliteOf(k)) : c.eliteOvr;
};
// What a name promises that he doesn't have (empty: every word fits)
export const namePromises = (name: string, c0: NameCtx): string[] => {
	const c: NameCtx = { ...c0, name };
	const out: string[] = [];
	for (const w of WORD_REQ) {
		if (!w.re.test(name)) {
			continue;
		}
		if ("nouns" in w) {
			for (const n of w.nouns) {
				if (!c.cleared.has(n)) {
					out.push(`${w.why}: not in the top 30%`);
				} else if (!c.top3.has(n)) {
					out.push(`${w.why}: not one of his three best`);
				}
			}
		} else if ("any" in w) {
			if (!w.any.some((n) => c.cleared.has(n))) {
				out.push(`${w.why}: none in the top 30%`);
			}
		} else if ("trait" in w) {
			if ((c.traits?.[w.trait] ?? -Infinity) < w.min) {
				out.push(`${w.why}: trait below ${w.min}`);
			}
		} else if (!w.check(c)) {
			out.push(`needs ${w.why}`);
		}
	}
	return out;
};

// ---- the user's "Doesn't fit" verdicts ----
// A rejected name is never his again, and never a player's whose standings are within REJECT_NEAR of his (mean over the
// nouns)
export const REJECT_NEAR = 0.08;
export type Rejection = {
	name: string;
	own: boolean;
	pct?: Partial<Record<NounKey, number>>;
};
export const normName = (n: string) =>
	n
		.toLowerCase()
		.replace(/[\s-]+/g, " ")
		.trim();

// ---- length (Expanded Ratings: wingspan well above his height) ----
// (audit L1 2061: Long only at wingspan 10+ over height)
export const LONG_MIN = 10;
export const isLong = (r: ArchetypeRatings) =>
	typeof r.wng === "number" && r.wng - r.hgt >= LONG_MIN;

// ---- the user's own special names (tested on his nouns, sub-ratings and traits; checked before anything else) ----
export type SpecialCtx = {
	pos: Pos;
	// his ovr's standing in the league (0..1)
	ovrPct?: number;
	pct: Record<NounKey, number>;
	r: ArchetypeRatings;
	traits?: Record<string, number>;
	eliteOvr: boolean;
	ovr: number;
	age?: number;
	best: NounKey | undefined;
	// archetype review 2082: his two best families (a one-skill gap name needs its skill among them)
	top2?: readonly NounKey[];
};
const subGe = (r: ArchetypeRatings, a: string, ...others: string[]) =>
	others.every((o) => (sub(r, a) ?? 0) >= (sub(r, o) ?? 0));
const traitOk = (
	t: Record<string, number> | undefined,
	k: string,
	min: number,
) => t === undefined || (t[k] ?? 0) >= min;
export const JACK_NAME = "Jack-Of-All-Trades";
export type CustomSpecial = (typeof CUSTOM_SPECIALS)[number];
export const CUSTOM_SPECIALS: {
	key: string;
	positions: readonly Pos[];
	nouns: NounKey[];
	// a name about many skills: it need not have his best one
	anyBest?: true;
	// archaudit 2059: a gap name (GAP_SPECIALS), read more loosely (cover.ts GAP_EDGE)
	gap?: true;
	// archetype review 2082: a star name (no cap on his elite skills; cover.ts), a name whose shooting word is the
	// family's own (3PT or mid-range, whichever names his shooting), and a catalog name that should win its close calls
	star?: true;
	shootAny?: true;
	edge?: number;
	test: (c: SpecialCtx) => boolean;
}[] = [
	{
		key: "sSwimStopper",
		positions: ["PG", "G", "SG", "GF", "SF", "F"],
		nouns: ["perimD", "mid"],
		test: ({ pct, r }) =>
			pct.perimD >= 0.85 &&
			subGe(r, "pdf", "stl") &&
			pctOf("spd", sub(r, "lat") ?? r.spd) >= 0.7 &&
			pct.mid >= 0.7,
	},
	{
		key: "sPaintSniper",
		positions: ["PG", "G", "SG", "GF", "SF", "F"],
		nouns: ["three", "post"],
		test: ({ pct, r, eliteOvr }) =>
			eliteOvr &&
			pct.three >= ELITE_PCT &&
			pct.post >= 0.7 &&
			((sub(r, "cls") ?? 0) > (sub(r, "pst") ?? 0) ||
				(sub(r, "flt") ?? 0) > (sub(r, "pst") ?? 0)),
	},
	{
		key: "sRuthlessBully",
		positions: ["PF", "FC", "C"],
		nouns: ["strength", "post"],
		test: ({ pct, r, traits }) =>
			pct.strength >= 0.9 &&
			pct.post >= 0.8 &&
			subGe(r, "pst", "cls", "flt") &&
			subGe(r, "con", "fns") &&
			// (Ruthless: the competitiveness trait, the user's choice)
			traits !== undefined &&
			(traits.competitiveness ?? 0) >= TRAIT_WORD_MIN,
	},
	{
		key: "sPickPocket",
		positions: ["PG", "G", "SG", "GF", "SF"],
		nouns: ["steal", "finish"],
		test: ({ pct }) =>
			pct.steal >= 0.85 &&
			pct.finish >= 0.7 &&
			pct.handle >= 0.6 &&
			pct.speed >= 0.6,
	},
	{
		key: "sShowtimer",
		positions: ["PG", "G", "SG", "GF", "SF", "F"],
		nouns: ["finish", "jump", "speed"],
		test: ({ pct, r }) =>
			pct.finish >= 0.85 &&
			subGe(r, "con", "fns") &&
			pct.jump >= 0.8 &&
			pct.speed >= 0.8 &&
			subGe(r, "sls", "lat"),
	},
	{
		key: "sByTheBook",
		positions: ["PG", "G"],
		nouns: ["pass", "crafty"],
		test: ({ pct, r, traits }) =>
			subGe(r, "sec", "hnd", "crt") &&
			pct.pass >= 0.6 &&
			pct.crafty >= 0.7 &&
			traitOk(traits, "shotDiscipline", 55),
	},
	{
		key: "sPostPilot",
		positions: ["FC", "C"],
		nouns: ["rimD", "post", "pass"],
		test: ({ pct, eliteOvr }) =>
			eliteOvr && pct.rimD >= ELITE_PCT && pct.post >= 0.85 && pct.pass >= 0.7,
	},
	...USER_SPECIALS_2(),
	...USER_SPECIALS_3(),
	...SKILL_SPECIALS(),
	...GAP_SPECIALS(),
	{
		key: "sSlashMiddyF",
		positions: ["SF", "F", "PF"],
		nouns: ["finish", "handle", "mid"],
		test: ({ pct }) => pct.finish >= 0.7 && pct.handle >= 0.6 && pct.mid >= 0.7,
	},
];
// archaudit 2059 (new_archetypes.csv): names for the gaps the audit found: veterans whose skills outlasted their legs,
// bigs the catalog had no plain name for, role names for several modest skills, non-elite words for real skills, and
// trait-driven names

const athAvg = (pct: Record<NounKey, number>) =>
	(pct.speed + pct.jump + pct.strength) / 3;
const trOf = (c: SpecialCtx, k: string) => c.traits?.[k] ?? 0;
// (a trait gate: with player traits off, the name is read from the ratings alone)
const traitGate = (c: SpecialCtx, k: string, min: number) =>
	c.traits === undefined || trOf(c, k) >= min;
const GAP_VET_AGE = 28;
function GAP_SPECIALS(): {
	key: string;
	positions: readonly Pos[];
	nouns: NounKey[];
	anyBest?: true;
	gap?: true;
	test: (c: SpecialCtx) => boolean;
}[] {
	// (gap: cover.ts reads these more loosely than other special names, GAP_EDGE: one of the skills it names among his best
	// is enough, since the name is about the combination its own test checks)
	return [
		// Veterans whose athleticism is gone but whose skills are not
		{
			key: "sSavvyGeneral", // "Savvy Floor General"
			positions: ["PG", "G", "SG"],
			nouns: ["pass", "crafty"],
			gap: true,
			test: (c: SpecialCtx) =>
				(c.age ?? 0) >= GAP_VET_AGE &&
				c.pct.pass >= 0.6 &&
				c.pct.crafty >= 0.55 &&
				athAvg(c.pct) <= 0.55 &&
				traitGate(c, "veteranSavvy", 55),
		},
		{
			key: "sOldSchoolPost", // "Old-School Post Technician"
			positions: ["PF", "FC", "C"],
			nouns: ["post", "crafty"],
			gap: true,
			// (archetype review 2082: "Post Technician needs Post Moves to lead": the post-moves sub leads, 29+, slow)
			test: (c: SpecialCtx) =>
				(c.age ?? 0) >= 29 &&
				c.pct.post >= 0.65 &&
				c.pct.crafty >= 0.45 &&
				leadSub(c.r, ["pst", "cls", "flt"]) === "pst" &&
				c.pct.speed < 0.5 &&
				c.pct.leap < 0.5,
		},
		{
			key: "sBelowRimShotmaker", // "Below-the-Rim Shotmaker"
			positions: ["PG", "G", "SG", "GF", "SF", "F", "PF"],
			nouns: ["mid", "three"],
			gap: true,
			test: (c: SpecialCtx) =>
				Math.max(c.pct.mid, c.pct.three) >= 0.65 &&
				Math.min(c.pct.mid, c.pct.three) >= 0.5 &&
				c.pct.crafty >= 0.5 &&
				athAvg(c.pct) <= 0.5,
		},
		{
			key: "sVeteranStopper", // "Veteran Stopper"
			positions: ["PG", "G", "SG", "GF", "SF", "F", "PF", "FC", "C"],
			nouns: ["perimD"],
			gap: true,
			test: (c: SpecialCtx) =>
				(c.age ?? 0) >= 30 &&
				traitGate(c, "veteranSavvy", 55) &&
				Math.max(c.pct.perimD, c.pct.rimD, c.pct.helpD) >= 0.78 &&
				c.r.diq >= 60 &&
				athAvg(c.pct) <= 0.5,
		},
		// Bigs the catalog has no plain name for
		{
			key: "sHubCenter", // "Hub Center"
			positions: ["FC", "C"],
			nouns: ["pass", "post"],
			gap: true,
			test: (c: SpecialCtx) =>
				c.pct.pass >= 0.7 && Math.max(c.pct.post, c.pct.reb) >= 0.5,
		},
		{
			key: "sFaceUpBig", // "Face-Up Big"
			positions: ["PF", "FC", "C"],
			nouns: ["handle", "mid"],
			gap: true,
			test: (c: SpecialCtx) =>
				c.pct.handle >= 0.65 &&
				Math.max(c.pct.mid, c.pct.three) >= 0.5 &&
				c.pct.jump <= 0.6,
		},
		{
			key: "sThreeDFour", // "3 & D Four"
			positions: ["SF", "F", "PF", "FC"],
			nouns: ["three", "perimD"],
			gap: true,
			test: (c: SpecialCtx) =>
				c.pct.three >= 0.65 && Math.max(c.pct.perimD, c.pct.rimD) >= 0.65,
		},
		// Role names (no standout, several modest skills): the non-elite, non-insulting middle
		{
			key: "sGlueForward", // "Glue Forward"
			positions: ["SF", "F", "PF"],
			nouns: ["perimD", "reb"],
			anyBest: true,
			gap: true,
			test: (c: SpecialCtx) =>
				c.pct.perimD >= 0.45 &&
				c.pct.reb >= 0.45 &&
				(c.ovrPct ?? 0) <= 0.85 &&
				OLD_NOUNS.filter((n) => c.pct[n] >= 0.85).length <= 1,
		},
		{
			key: "sGlueBig", // "Glue Big"
			positions: ["PF", "FC", "C"],
			nouns: ["rimD", "reb"],
			anyBest: true,
			gap: true,
			test: (c: SpecialCtx) =>
				c.pct.rimD >= 0.45 &&
				c.pct.reb >= 0.45 &&
				c.pct.pass >= 0.35 &&
				(c.ovrPct ?? 0) <= 0.85 &&
				OLD_NOUNS.filter((n) => c.pct[n] >= 0.85).length <= 1,
		},
		{
			key: "sConnectorF", // "Connector Forward"
			positions: ["SF", "F", "PF"],
			nouns: ["pass", "crafty"],
			gap: true,
			test: (c: SpecialCtx) => c.pct.pass >= 0.6 && c.pct.crafty >= 0.5,
		},
		// Non-elite words for real skills on lower-ovr players (the elite gate blocks Sniper / Sharpshooter / Lockdown)
		{
			key: "sFloorSpacer", // "Floor Spacer"
			positions: ["PG", "G", "SG", "GF", "SF", "F", "PF"],
			nouns: ["three"],
			gap: true,
			// (audit L1 2061: the Good shooting tier only, tp 56+ at the 70th; Great and Elite shooters get their own names)
			// (archetype review 2082: and 3PT his best or second-best family: 9 of 21 Floor Spacers named a lesser skill)
			test: (c: SpecialCtx) =>
				c.pct.three >= 0.7 &&
				c.r.tp >= GOOD_MIN &&
				!(c.r.tp >= GREAT_MIN && c.pct.three >= GREAT_PCT) &&
				(c.top2 === undefined || c.top2.includes("three")),
		},
		// (archetype review 2082: the Point-of-Attack Stopper gap name is retired: the perimeter-D noun names him, with the
		// skill noun's test, perimeter D his and lateral quickness at the 60th, nouns.ts SKILL_NOUNS)
		{
			key: "sSparkPlug", // "Spark Plug"
			positions: ["PG", "G", "SG"],
			nouns: ["handle", "speed"],
			gap: true,
			test: (c: SpecialCtx) =>
				c.pct.speed >= 0.65 &&
				Math.max(c.pct.handle, c.pct.three, c.pct.mid) >= 0.55 &&
				(c.ovrPct ?? 0) <= 0.7,
		},
		// Trait-driven (traits shape the name, not just block words); with traits off, read from the ratings
		{
			key: "sEnergyWing", // "Energy Wing"
			positions: ["SG", "GF", "SF", "F"],
			nouns: ["reb", "steal"],
			anyBest: true,
			gap: true,
			test: (c: SpecialCtx) =>
				(c.traits === undefined
					? Math.max(c.pct.reb, c.pct.steal) >= 0.6
					: Math.max(trOf(c, "hustle"), trOf(c, "motor")) >= 55) &&
				athAvg(c.pct) >= 0.55,
		},
		{
			key: "sClutchShotmaker", // "Clutch Shotmaker"
			positions: ["PG", "G", "SG", "GF", "SF", "F"],
			nouns: ["mid", "creator"],
			gap: true,
			// (clutch is a trait: no name without traits)
			test: (c: SpecialCtx) =>
				trOf(c, "clutch") >= 60 &&
				trOf(c, "lateGameIq") >= 50 &&
				Math.max(c.pct.mid, c.pct.three) >= 0.6,
		},
	];
}
// The user's second list (archnouns2)
function USER_SPECIALS_2(): {
	key: string;
	positions: readonly Pos[];
	nouns: NounKey[];
	anyBest?: true;
	test: (c: SpecialCtx) => boolean;
}[] {
	const G_F: Pos[] = ["PG", "G", "SG", "GF", "SF", "F"];
	const G_SF: Pos[] = ["PG", "G", "SG", "GF", "SF"];
	const SF_PF: Pos[] = ["SF", "F", "PF"];
	const BIGS: Pos[] = ["PF", "FC", "C"];
	const lead = (r: ArchetypeRatings, a: string, b: string) =>
		(sub(r, a) ?? 0) > (sub(r, b) ?? 0);
	const tr = (c: SpecialCtx, k: string) => c.traits?.[k] ?? 0;
	const count = (c: SpecialCtx, min: number) =>
		OLD_NOUNS.filter((n) => n !== "crafty" && c.pct[n] >= min).length;
	return [
		{
			key: "sMidnightHash",
			positions: G_F,
			nouns: ["mid", "three"],
			test: (c) =>
				c.eliteOvr &&
				c.pct.mid >= ELITE_PCT &&
				c.pct.three >= ELITE_PCT &&
				tr(c, "clutch") >= 75,
		},
		{
			key: "sSwissArmy",
			positions: ["PG", "G", "SG", "GF", "SF", "F", "PF", "FC", "C"],
			nouns: [],
			anyBest: true,
			test: (c) =>
				count(c, NOUN_CLEAR) >= 8 &&
				OLD_NOUNS.some((n) => n !== "crafty" && c.pct[n] >= 0.85),
		},
		{
			key: "sSwitchblade",
			positions: G_SF,
			nouns: ["creator", "handle", "perimD"],
			test: (c) =>
				c.pct.creator >= 0.85 &&
				c.pct.handle >= 0.8 &&
				c.pct.perimD >= 0.7 &&
				pctOf("spd", sub(c.r, "lat") ?? c.r.spd) >= 0.7,
		},
		{
			key: "sFadeawayTech",
			positions: ["SF", "F", "PF"],
			nouns: ["mid", "post"],
			test: (c) =>
				c.pct.mid >= 0.85 &&
				lead(c.r, "pul", "spu") &&
				c.pct.post >= 0.7 &&
				Math.max(c.pct.perimD, c.pct.rimD) >= 0.7 &&
				c.pct.crafty >= 0.7,
		},
		{
			key: "sVelvetStepBack",
			positions: ["GF", "SF"],
			nouns: ["three", "handle"],
			test: (c) =>
				c.pct.three >= 0.85 &&
				lead(c.r, "tod", "tcs") &&
				c.pct.handle >= 0.7 &&
				!lead(c.r, "con", "fns"),
		},
		{
			key: "sClampCreate",
			positions: ["SG", "GF", "SF"],
			nouns: ["perimD", "creator"],
			test: (c) => c.eliteOvr && c.pct.perimD >= 0.85 && c.pct.creator >= 0.8,
		},
		{
			key: "sArcCatalyst",
			positions: G_SF,
			nouns: ["three", "pass", "perimD"],
			test: (c) =>
				c.pct.three >= 0.8 && c.pct.pass >= 0.7 && c.pct.perimD >= 0.7,
		},
		{
			key: "sWingMarksman",
			positions: ["GF", "SF"],
			nouns: ["three", "mid"],
			test: (c) =>
				c.pct.three >= 0.85 && c.pct.mid >= 0.8 && c.pct.speed >= 0.6,
		},
		{
			key: "sSwitchProof",
			positions: G_F,
			nouns: ["creator"],
			test: (c) =>
				c.eliteOvr &&
				c.pct.creator >= 0.85 &&
				c.pct.strength >= 0.6 &&
				tallForPos(c.r, c.pos),
		},
		{
			key: "sBackcourtWing",
			positions: ["SG", "GF"],
			nouns: ["three", "mid"],
			test: (c) => c.pct.three >= 0.8 && c.pct.mid >= 0.8,
		},
		{
			key: "sTrailThree",
			positions: BIGS,
			nouns: ["rimD", "three"],
			test: (c) =>
				c.eliteOvr &&
				c.pct.rimD >= ELITE_PCT &&
				c.pct.three >= 0.7 &&
				c.pct.speed >= 0.6,
		},
		{
			key: "sHighPostStretch",
			positions: BIGS,
			nouns: ["three", "mid"],
			test: (c) => c.pct.three >= 0.8 && c.pct.mid >= 0.8 && c.pct.pass >= 0.6,
		},
		{
			key: "sTripleStretch",
			positions: BIGS,
			nouns: ["reb", "pass", "three"],
			test: (c) =>
				c.eliteOvr &&
				c.pct.reb >= 0.85 &&
				c.pct.pass >= 0.8 &&
				c.pct.three >= 0.7 &&
				c.pct.rimD >= 0.7,
		},
		{
			key: "sUnicornBig",
			positions: ["FC", "C"],
			nouns: [],
			anyBest: true,
			test: (c) =>
				c.eliteOvr &&
				count(c, NOUN_CLEAR) >= 5 &&
				c.pct.three >= NOUN_CLEAR &&
				Math.max(c.pct.handle, c.pct.pass) >= NOUN_CLEAR,
		},
		{
			key: "sPaintWarden",
			positions: BIGS,
			nouns: ["rimD", "perimD"],
			test: (c) =>
				c.pct.rimD >= 0.85 &&
				c.pct.perimD >= 0.7 &&
				pctOf("spd", sub(c.r, "lat") ?? c.r.spd) >= 0.6 &&
				tr(c, "defensiveVersatility") >= 70,
		},
		{
			key: "sHybridFive",
			positions: ["C"],
			nouns: ["three"],
			test: (c) =>
				c.pct.three >= 0.7 &&
				Math.max(c.pct.handle, c.pct.pass) >= 0.7 &&
				c.pct.speed >= 0.6,
		},
		{
			key: "sPutbackJuggernaut",
			positions: BIGS,
			nouns: ["reb", "strength"],
			test: (c) =>
				c.eliteOvr &&
				c.pct.reb >= 0.9 &&
				lead(c.r, "orb", "drd") &&
				c.pct.strength >= 0.8 &&
				tr(c, "motor") >= 70,
		},
		{
			key: "sGlassTitan",
			positions: BIGS,
			nouns: ["post", "reb", "strength"],
			test: (c) =>
				c.eliteOvr &&
				c.pct.post >= 0.85 &&
				subGe(c.r, "pst", "cls", "flt") &&
				c.pct.reb >= 0.85 &&
				c.pct.strength >= 0.8,
		},
		{
			key: "sMismatchIso",
			positions: SF_PF,
			nouns: ["creator", "pass"],
			test: (c) =>
				c.pct.creator >= 0.8 && c.pct.pass >= 0.8 && tallForPos(c.r, c.pos),
		},
		{
			key: "sForwardHub",
			positions: ["F", "PF"],
			nouns: ["pass", "mid"],
			test: (c) => c.pct.pass >= 0.8 && c.pct.mid >= 0.7 && c.pct.crafty >= 0.7,
		},
		{
			key: "sHelpDisruptor",
			positions: ["GF", "SF", "F", "PF"],
			nouns: ["steal", "rimD"],
			test: (c) => c.pct.steal >= 0.85 && c.pct.rimD >= 0.7,
		},
		{
			key: "sBaselineCutter",
			positions: ["GF", "SF", "F"],
			nouns: ["finish"],
			test: (c) =>
				c.pct.finish >= 0.8 && tr(c, "offBall") >= 65 && c.pct.speed >= 0.6,
		},
		{
			key: "sOpenCourtSlasher",
			positions: G_SF,
			nouns: ["speed", "finish"],
			test: (c) =>
				c.pct.speed >= 0.85 &&
				lead(c.r, "sls", "lat") &&
				c.pct.finish >= 0.8 &&
				c.pct.handle >= 0.6 &&
				tr(c, "motor") >= 70,
		},
		{
			key: "sCornerCombo",
			positions: SF_PF,
			nouns: ["three"],
			test: (c) =>
				c.pct.three >= 0.8 &&
				lead(c.r, "tcs", "tod") &&
				Math.max(c.pct.perimD, c.pct.reb) >= 0.7,
		},
		{
			key: "sPositionless",
			positions: SF_PF,
			nouns: [],
			anyBest: true,
			test: (c) =>
				count(c, NOUN_CLEAR) >= 5 &&
				Math.max(c.pct.three, c.pct.mid, c.pct.finish, c.pct.post) >=
					GENERIC_PCT &&
				Math.max(c.pct.pass, c.pct.handle) >= GENERIC_PCT &&
				Math.max(c.pct.perimD, c.pct.rimD, c.pct.steal) >= GENERIC_PCT,
		},
		{
			key: "sFourOut",
			positions: ["F", "PF"],
			nouns: ["three", "pass"],
			test: (c) =>
				c.pct.three >= 0.7 && c.pct.pass >= 0.6 && shortForPos(c.r, c.pos),
		},
	];
}

// The user's third list (archnouns3)
// archskill (reading 29): catalog names of the new skills (each needs its skills among his best, like any special name)
// audit L1 2061: skill tiers by the skill itself: Good (rating GOOD_MIN+, the 70th percentile), Great (GREAT_MIN+, the
// 85th), Elite (ELITE_VALUE+, the 95th), standings against the league and his position
export const GOOD_MIN = 56;
export const GREAT_MIN = 72;
export const GREAT_PCT = 0.85;
// archetype review 2082: every named skill has a tier, from that skill alone: Elite (value ELITE_VALUE+ at the ELITE_PCT
// standing), Great (GREAT_MIN+ at GREAT_PCT), Good (the STRONG_BAR standing), Role (ROLE_PCT), Raw (below). The tier chooses
// the noun (Elite and Great change it: Sniper > Sharpshooter > Shooter) and the confidence; it never gates the name.
export const ROLE_PCT = 0.45;
export type SkillTier = "elite" | "great" | "good" | "role" | "raw";
export const skillTier = (
	k: NounKey,
	p: number,
	r: ArchetypeRatings,
	t?: Record<string, number>,
): SkillTier => {
	const v = nounValue(k, r, t) ?? 0;
	return p >= ELITE_PCT && v >= ELITE_VALUE
		? "elite"
		: p >= GREAT_PCT && v >= GREAT_MIN
			? "great"
			: p >= STRONG_BAR
				? "good"
				: p >= ROLE_PCT
					? "role"
					: "raw";
};
const great = (c: SpecialCtx, k: NounKey) =>
	c.pct[k] >= GREAT_PCT && (nounValue(k, c.r, c.traits) ?? 0) >= GREAT_MIN;
const elite = (c: SpecialCtx, k: NounKey) =>
	eliteSkillOk(k, c.pct[k], c.r, c.traits);
const s0 = (c: SpecialCtx, k: string) => sub(c.r, k) ?? 0;
// (the finishing base test of every finishing word: dnk, not the at-rim make)
const dunks = (c: SpecialCtx) =>
	c.r.dnk >= FINISH_BASE_MIN && c.pct.finish >= 0.7;
// audit L1 2061: the hardcoded names that fill the gaps the composed names filled wrongly (grammar.ts registers them)
function AUDIT_L1_SPECIALS(): {
	key: string;
	positions: readonly Pos[];
	nouns: NounKey[];
	edge?: number;
	test: (c: SpecialCtx) => boolean;
}[] {
	const ALL: Pos[] = ["PG", "G", "SG", "GF", "SF", "F", "PF", "FC", "C"];
	const GUARDS: Pos[] = ["PG", "G", "SG"];
	const WINGS: Pos[] = ["GF", "SF", "F"];
	const BIGS: Pos[] = ["PF", "FC", "C"];
	const csLead = (c: SpecialCtx) => s0(c, "tcs") >= s0(c, "tod");
	return [
		// Shooters (the Floor Spacer gap): the elite tier split by the shooting sub-ratings
		{
			key: "s5LimitlessSniper",
			positions: ALL,
			nouns: ["three"],
			test: (c) =>
				elite(c, "three") &&
				s0(c, "rng") >= 88 &&
				s0(c, "tcs") >= 88 &&
				s0(c, "tod") >= 88,
		},
		{
			key: "s5PullUpSniper",
			positions: ALL,
			nouns: ["three"],
			test: (c) => elite(c, "three") && s0(c, "tod") - s0(c, "tcs") >= 8,
		},
		{
			key: "s5MovementSniper",
			positions: ALL,
			nouns: ["three"],
			test: (c) =>
				elite(c, "three") &&
				csLead(c) &&
				((c.traits?.offBall ?? 0) >= 60 || c.pct.speed >= 0.7),
		},
		{
			key: "s5CatchShootSniper",
			positions: ALL,
			nouns: ["three"],
			test: (c) => elite(c, "three") && csLead(c),
		},
		{
			key: "s5CompleteShooter",
			positions: ALL,
			nouns: ["three", "mid"],
			// (archetype review 2082: the catalog's name should win over a lesser shooting name)
			edge: 0.15,
			test: (c) => c.r.tp >= 85 && c.r.fg >= 85 && c.pct.three >= 0.85,
		},
		{
			key: "s5ThreeAndDSniper",
			positions: [...GUARDS, ...WINGS],
			nouns: ["three", "perimD"],
			test: (c) => elite(c, "three") && great(c, "perimD"),
		},
		{
			key: "s5ShotMakingGuard",
			positions: GUARDS,
			nouns: ["three", "creator"],
			test: (c) => great(c, "three") && great(c, "creator"),
		},
		{
			key: "s5ShotMakingWing",
			positions: WINGS,
			nouns: ["three", "creator"],
			test: (c) => great(c, "three") && great(c, "creator"),
		},
		{
			key: "s5StretchAnchor",
			positions: BIGS,
			nouns: ["three", "rimD"],
			test: (c) => great(c, "three") && great(c, "rimD"),
		},
		{
			key: "s5ShootingConnector",
			positions: [...GUARDS, ...WINGS],
			nouns: ["three", "pass"],
			test: (c) =>
				great(c, "three") && c.pct.pass >= 0.7 && c.r.pss >= GOOD_MIN,
		},
		// Scorers and finishers
		{
			key: "s5ThreeLevelScorer",
			positions: [...GUARDS, ...WINGS],
			nouns: ["three", "finish"],
			test: (c) =>
				great(c, "three") &&
				dunks(c) &&
				c.pct.finish >= GREAT_PCT &&
				(great(c, "creator") || c.r.fg >= 75),
		},
		{
			key: "s5IsoEngine",
			positions: [...GUARDS, ...WINGS],
			nouns: ["creator", "handle"],
			test: (c) => elite(c, "creator") && elite(c, "handle"),
		},
		{
			key: "s5FaceUpDriver",
			positions: BIGS,
			nouns: ["finish", "handle"],
			test: (c) => dunks(c) && c.pct.handle >= 0.8 && c.r.drb >= GOOD_MIN,
		},
		// Bigs, passers and defenders
		{
			key: "s5BoardEater",
			positions: ALL,
			nouns: ["reb"],
			test: (c) => elite(c, "reb"),
		},
		{
			key: "s5TwoWayPostAnchor",
			positions: BIGS,
			nouns: ["post", "rimD"],
			edge: 0.15,
			test: (c) => great(c, "post") && great(c, "rimD"),
		},
		{
			key: "s5TableSetter",
			positions: ALL,
			nouns: ["pass"],
			// (archetype review 2082: "Table Setter at Great with Ball Security 80+"; accuracy 80+ or leading vision)
			edge: 0.1,
			test: (c) =>
				great(c, "pass") &&
				(s0(c, "acc") >= 80 || s0(c, "acc") >= s0(c, "vis")) &&
				Math.max(s0(c, "sec"), c.r.bsc ?? 0) >= 80,
		},
	];
}
// archetype review 2082: the names that fill the gaps the review found (grammar.ts registers them). Standings are the averaged
// league/position standings; "Great" and "Elite" the skill tiers; every word's premise is still re-tested (baseWordProblems).
function REVIEW_2082_SPECIALS(): {
	key: string;
	positions: readonly Pos[];
	nouns: NounKey[];
	gap?: true;
	anyBest?: true;
	star?: true;
	shootAny?: true;
	test: (c: SpecialCtx) => boolean;
}[] {
	const ALL: Pos[] = ["PG", "G", "SG", "GF", "SF", "F", "PF", "FC", "C"];
	const GUARDS: Pos[] = ["PG", "G", "SG"];
	const WINGS: Pos[] = ["GF", "SF", "F"];
	const BIGS: Pos[] = ["PF", "FC", "C"];
	const G_W: Pos[] = [...GUARDS, ...WINGS];
	const creation = (c: SpecialCtx) => Math.max(c.pct.handle, c.pct.creator);
	// (the age words' veteran: 31+, speed and leaping both under the 35th)
	const vet = (c: SpecialCtx) => slowVet(c);
	const core = (c: SpecialCtx) =>
		Math.max(
			...(
				["three", "mid", "post", "finish", "handle", "creator", "pass"] as const
			).map((k) => c.pct[k]),
		);
	const offFams = (c: SpecialCtx, min: number) =>
		[
			Math.max(c.pct.three, c.pct.mid),
			c.pct.post,
			c.pct.finish,
			creation(c),
			c.pct.pass,
		].filter((p) => p >= min).length;
	return [
		// Athletes with no skill to name (the tools name them; each still needs the skill its words say)
		{
			key: "s6JetSlasher",
			positions: G_W,
			nouns: ["finish", "speed"],
			gap: true,
			test: (c) =>
				c.pct.speed >= ATH_WORD_BAR &&
				c.pct.burst >= 0.9 &&
				c.r.spd >= ATH_FLOOR &&
				c.pct.finish >= 0.6 &&
				c.r.dnk >= FINISH_BASE_MIN &&
				c.pct.handle >= 0.5,
		},
		{
			key: "s6JetPullUp",
			positions: G_W,
			nouns: ["mid", "speed"],
			gap: true,
			test: (c) =>
				c.pct.speed >= ATH_WORD_BAR &&
				c.r.spd >= ATH_FLOOR &&
				c.pct.pullUpJ >= 0.75 &&
				c.pct.mid >= 0.5,
		},
		{
			key: "s6HighFlyingFinisher",
			positions: ALL,
			nouns: ["finish", "leap"],
			gap: true,
			test: (c) =>
				c.pct.leap >= ATH_WORD_BAR &&
				Math.max(c.r.jmp, s0(c, "mxv")) >= ATH_FLOOR &&
				c.pct.finish >= 0.7 &&
				c.r.dnk >= FINISH_BASE_MIN,
		},
		{
			key: "s6RawAthlete",
			positions: ALL,
			nouns: ["speed", "leap"],
			gap: true,
			test: (c) =>
				(c.age ?? 99) <= 23 &&
				Math.max(c.pct.speed, c.pct.leap) >= 0.9 &&
				core(c) < 0.6,
		},
		{
			key: "s6PogoRimProtector",
			positions: ["GF", "SF", "F", ...BIGS],
			nouns: ["rimD", "leap"],
			gap: true,
			test: (c) =>
				c.pct.leap >= 0.85 &&
				c.pct.reach >= 0.85 &&
				c.pct.blocks >= 0.7 &&
				c.pct.rimD >= 0.7,
		},
		// Two-skill combinations with no name before
		{
			key: "s6PullUpPlaymaker",
			positions: G_W,
			nouns: ["three", "pass"],
			shootAny: true,
			test: (c) => c.pct.pullUpJ >= 0.8 && c.pct.pass >= 0.8,
		},
		{
			key: "s6TwoWayLeadGuard",
			positions: GUARDS,
			nouns: ["handle", "perimD"],
			test: (c) =>
				creation(c) >= 0.85 &&
				c.pct.perimD >= 0.85 &&
				(nounValue("perimD", c.r) ?? 0) >= TWO_WAY_VALUE,
		},
		{
			key: "s6ShiftyLeadGuard",
			positions: GUARDS,
			nouns: ["handle", "pass"],
			test: (c) =>
				c.pct.handle >= 0.8 &&
				c.pct.vision >= 0.8 &&
				s0(c, "hnd") >= s0(c, "crt"),
		},
		{
			key: "s6AthleticPointGuard",
			positions: ["PG", "G"],
			nouns: ["perimD", "speed", "leap"],
			gap: true,
			test: (c) =>
				c.pct.perimD >= 0.85 &&
				c.pct.speed >= 0.85 &&
				c.pct.leap >= 0.85 &&
				c.pct.pass >= 0.6,
		},
		{
			key: "s6StretchHelpDefender",
			positions: ["SF", "F", "PF"],
			nouns: ["three", "rimD"],
			test: (c) =>
				great(c, "three") && Math.max(c.pct.interiorD, c.pct.blocks) >= 0.8,
		},
		{
			key: "s6StretchGlassCleaner",
			positions: ["SF", "F", ...BIGS],
			nouns: ["three", "reb"],
			test: (c) => c.pct.three >= 0.8 && c.pct.reb >= 0.8,
		},
		{
			key: "s6SwitchableShotBlocker",
			positions: ["GF", "SF", "F", ...BIGS],
			nouns: ["rimD", "perimD"],
			test: (c) =>
				c.pct.blocks >= 0.85 && c.pct.perimD >= 0.85 && c.pct.lateral >= 0.5,
		},
		{
			key: "s6ElbowBig",
			positions: BIGS,
			nouns: ["mid"],
			test: (c) => c.pct.mid >= 0.75 && s0(c, "spu") >= s0(c, "pul"),
		},
		{
			key: "s6SpotUpMidShooter",
			positions: G_W,
			nouns: ["mid"],
			test: (c) => c.pct.mid >= 0.8 && s0(c, "spu") >= 85,
		},
		{
			key: "s6BoardCrasher",
			positions: G_W,
			nouns: ["reb"],
			test: (c) => c.pct.reb >= 0.75,
		},
		{
			key: "s6GrabAndGo",
			positions: G_W,
			nouns: ["reb", "handle"],
			test: (c) => c.pct.reb >= 0.8 && creation(c) >= 0.8,
		},
		// Veterans (31+, speed and leaping under the 35th unless noted)
		{
			key: "s6OldSchoolStretchBig",
			positions: BIGS,
			nouns: ["three", "post"],
			gap: true,
			test: (c) => vet(c) && great(c, "three") && c.pct.post >= 0.8,
		},
		{
			key: "s6OldSchoolPostScorer",
			positions: BIGS,
			nouns: ["post"],
			gap: true,
			test: (c) =>
				vet(c) &&
				c.pct.post >= 0.75 &&
				leadSub(c.r, ["pst", "cls", "flt"]) === "pst",
		},
		{
			key: "s6VeteranPaintAnchor",
			positions: BIGS,
			nouns: ["rimD", "reb"],
			gap: true,
			test: (c) => vet(c) && c.pct.rimD >= 0.8 && c.pct.reb >= 0.8,
		},
		{
			key: "s6VeteranFloorGeneral",
			positions: G_W,
			nouns: ["pass"],
			gap: true,
			// (no tool test)
			test: (c) =>
				(c.age ?? 0) >= VET_AGE &&
				c.pct.pass >= 0.8 &&
				c.r.oiq >= 75 &&
				trOf(c, "veteranSavvy") >= 65,
		},
		{
			key: "s6VeteranPointForward",
			positions: ["GF", "SF", "F", "PF"],
			nouns: ["pass", "handle"],
			gap: true,
			// (no tool test)
			test: (c) =>
				(c.age ?? 0) >= VET_AGE &&
				c.pct.pass >= 0.75 &&
				creation(c) >= 0.75 &&
				trOf(c, "veteranSavvy") >= 55,
		},
		{
			key: "s6ProfessionalShooter",
			positions: G_W,
			nouns: ["three"],
			gap: true,
			test: (c) =>
				(c.age ?? 0) >= VET_AGE &&
				c.pct.three >= 0.75 &&
				trOf(c, "shotDiscipline") >= 65 &&
				trOf(c, "consistency") >= 60,
		},
		// Star names: a top-5% player with 4+ offensive families at the 90th
		{
			key: "s6OffensiveEngine",
			positions: [...GUARDS, "FC", "C"],
			nouns: ["pass", "creator"],
			anyBest: true,
			star: true,
			test: (c) =>
				(c.ovrPct ?? 0) >= STAR_OVR_PCT &&
				offFams(c, 0.9) >= 4 &&
				c.pct.pass >= 0.85,
		},
		{
			key: "s6DoItAllWing",
			// (review 2050: a wing only; a big star is a Do-It-All Big, REVIEW_2050_SPECIALS)
			positions: ["GF", "SF", "F"],
			nouns: ["three", "finish", "handle"],
			anyBest: true,
			star: true,
			test: (c) => (c.ovrPct ?? 0) >= STAR_OVR_PCT && offFams(c, 0.9) >= 4,
		},
	];
}
// review 2050 (ExportPlayers2): the names the review's best fits needed that the catalog had no name for (grammar.ts registers
// them). Standings are the averaged league/position standings; every word's premise is still re-tested (baseWordProblems:
// "Two-Way" is the 2-Way test, "Jet" the speed word, "Anchor" the rim word, "Four" the position).
function REVIEW_2050_SPECIALS(): {
	key: string;
	positions: readonly Pos[];
	nouns: NounKey[];
	gap?: true;
	anyBest?: true;
	star?: true;
	test: (c: SpecialCtx) => boolean;
}[] {
	const GUARDS: Pos[] = ["PG", "G", "SG"];
	const BIGS: Pos[] = ["PF", "FC", "C"];
	const G_W: Pos[] = [...GUARDS, "GF", "SF", "F"];
	const offFams = (c: SpecialCtx, min: number) =>
		[
			Math.max(c.pct.three, c.pct.mid),
			c.pct.post,
			c.pct.finish,
			Math.max(c.pct.handle, c.pct.creator),
			c.pct.pass,
		].filter((p) => p >= min).length;
	return [
		// (the star name for a big: "Do-It-All Big", not "Wing", for a 6'10" PF)
		{
			key: "s7DoItAllBig",
			positions: BIGS,
			nouns: ["three", "post", "finish"],
			anyBest: true,
			star: true,
			test: (c) => (c.ovrPct ?? 0) >= STAR_OVR_PCT && offFams(c, 0.9) >= 4,
		},
		// (Shot Creation and Handle at the 80th, speed at the 85th: the Jet word's own test reads speed 80+ at the 92nd)
		{
			key: "s7JetShotCreator",
			positions: G_W,
			nouns: ["creator", "speed"],
			gap: true,
			test: (c) =>
				c.pct.creator >= 0.8 && c.pct.handle >= 0.8 && c.pct.speed >= 0.85,
		},
		// (a guard 6'6"+ who passes and handles at the 80th)
		{
			key: "s7JumboPlaymaker",
			positions: GUARDS,
			nouns: ["pass", "handle"],
			gap: true,
			test: (c) =>
				c.r.hgt >= JUMBO_GUARD_HGT && c.pct.pass >= 0.8 && c.pct.handle >= 0.8,
		},
		{
			key: "s7TwoWayPostPlaymaker",
			positions: BIGS,
			nouns: ["post", "pass"],
			gap: true,
			test: (c) =>
				c.pct.post >= 0.8 &&
				c.pct.pass >= 0.8 &&
				Math.max(c.pct.steal, c.pct.rimD) >= 0.8,
		},
		// (Contact leads Finesse, dnk 70+, and a three: tp 70+ or the catch-and-shoot three 80+)
		{
			key: "s7PowerStretchFour",
			positions: ["F", "PF"],
			nouns: ["three", "finish"],
			gap: true,
			test: (c) =>
				leadSub(c.r, ["con", "fns"]) === "con" &&
				c.r.dnk >= 70 &&
				(c.r.tp >= 70 || s0(c, "tcs") >= 80) &&
				c.pct.three >= 0.7,
		},
		{
			key: "s7TwoWayStretchAnchor",
			positions: BIGS,
			nouns: ["three", "rimD"],
			gap: true,
			test: (c) => great(c, "three") && c.pct.rimD >= 0.85,
		},
		// (elite rebounding and rim protection, and no offensive family at the 85th)
		{
			key: "s7GlassRimAnchor",
			positions: BIGS,
			nouns: ["reb", "rimD"],
			gap: true,
			test: (c) =>
				c.pct.reb >= 0.9 && c.pct.rimD >= 0.9 && offFams(c, 0.85) === 0,
		},
	];
}
// review 2050: a jumbo guard: 6'6"+ (the hgt rating's inches, hgtToInches)
export const JUMBO_GUARD_HGT = 44;
// archetype review 2082: a star: ovr in the league's top 5%
export const STAR_OVR_PCT = 0.95;
function SKILL_SPECIALS(): {
	key: string;
	positions: readonly Pos[];
	nouns: NounKey[];
	test: (c: SpecialCtx) => boolean;
}[] {
	const G_F: Pos[] = ["PG", "G", "SG", "GF", "SF", "F"];
	const BIGS: Pos[] = ["PF", "FC", "C"];
	const tv = (c: SpecialCtx, k: string) => c.traits?.[k] ?? -Infinity;
	return [
		...AUDIT_L1_SPECIALS(),
		...REVIEW_2082_SPECIALS(),
		...REVIEW_2050_SPECIALS(),
		{
			key: "s4Pterodactyl",
			positions: ["GF", "SF", "F", "PF", "FC", "C"],
			nouns: ["length", "rimD"],
			test: ({ pct }) => pct.length >= 0.95 && pct.rimD >= 0.8,
		},
		{
			key: "s4TransitionWeapon",
			positions: G_F,
			nouns: ["transition", "finish"],
			test: ({ pct }) => pct.transition >= 0.9 && pct.finish >= 0.8,
		},
		{
			key: "s4OpenCourtBlur",
			positions: ["PG", "G", "SG"],
			nouns: ["transition", "handle"],
			test: ({ pct }) =>
				pct.transition >= 0.9 && pct.speed >= 0.9 && pct.handle >= 0.75,
		},
		{
			key: "s4EnergyBig",
			positions: BIGS,
			nouns: ["motor", "reb"],
			test: (c) =>
				c.pct.motor >= 0.85 && c.pct.reb >= 0.75 && tv(c, "hustle") >= 55,
		},
		{
			key: "s4MotorWing",
			positions: ["SG", "GF", "SF", "F"],
			nouns: ["motor", "perimD"],
			test: (c) =>
				c.pct.motor >= 0.85 && c.pct.perimD >= 0.75 && tv(c, "motor") >= 50,
		},
		{
			key: "s4RelocationSniper",
			positions: G_F,
			nouns: ["cut", "three"],
			// (archetype review 2082: Sniper names his three, not any elite skill)
			test: (c) => elite(c, "three") && c.pct.cut >= 0.85,
		},
		{
			key: "s4OneThroughFour",
			positions: ["GF", "SF", "F", "PF"],
			nouns: ["switchD"],
			test: ({ pct }) => pct.switchD >= 0.9 && pct.perimD >= 0.75,
		},
		{
			key: "s4VerticalSpacer",
			positions: BIGS,
			nouns: ["rimRun", "jump"],
			test: ({ pct }) => pct.rimRun >= 0.85 && pct.jump >= 0.9,
		},
	];
}
function USER_SPECIALS_3(): {
	key: string;
	positions: readonly Pos[];
	nouns: NounKey[];
	anyBest?: true;
	test: (c: SpecialCtx) => boolean;
}[] {
	const ALL_POS: Pos[] = ["PG", "G", "SG", "GF", "SF", "F", "PF", "FC", "C"];
	const GUARDS: Pos[] = ["PG", "G", "SG"];
	const PGG: Pos[] = ["PG", "G"];
	const G_F: Pos[] = ["PG", "G", "SG", "GF", "SF", "F"];
	const G_SF: Pos[] = ["PG", "G", "SG", "GF", "SF"];
	const WINGS: Pos[] = ["GF", "SF"];
	const SG_SF: Pos[] = ["SG", "GF", "SF"];
	const GF_F: Pos[] = ["GF", "SF", "F"];
	const GF_PF: Pos[] = ["GF", "SF", "F", "PF"];
	const SF_PF: Pos[] = ["SF", "F", "PF"];
	const SF_C: Pos[] = ["SF", "F", "PF", "FC", "C"];
	const SF_FC: Pos[] = ["SF", "F", "PF", "FC"];
	const F_C: Pos[] = ["F", "PF", "FC", "C"];
	const BIGS: Pos[] = ["PF", "FC", "C"];
	const lead = (r: ArchetypeRatings, a: string, b: string, by = 0) =>
		(sub(r, a) ?? 0) - (sub(r, b) ?? 0) > by;
	const tr = (c: SpecialCtx, k: string) => c.traits?.[k] ?? 0;
	const count = (c: SpecialCtx, min: number) =>
		OLD_NOUNS.filter((n) => n !== "crafty" && c.pct[n] >= min).length;
	const lat = (c: SpecialCtx) => pctOf("spd", sub(c.r, "lat") ?? c.r.spd);
	const elite = (c: SpecialCtx) => c.eliteOvr;
	const scoring = (c: SpecialCtx) =>
		Math.max(c.pct.three, c.pct.mid, c.pct.finish, c.pct.post);
	const S = (
		key: string,
		positions: Pos[],
		nouns: NounKey[],
		test: (c: SpecialCtx) => boolean,
		anyBest?: true,
	) => ({ key, positions, nouns, test, ...(anyBest ? { anyBest } : {}) });
	return [
		// Creators and playmakers
		S(
			"s3OffEngine",
			G_F,
			["pass", "creator", "crafty"],
			(c) =>
				elite(c) &&
				c.pct.pass >= 0.9 &&
				c.pct.creator >= 0.85 &&
				c.pct.crafty >= 0.9,
		),
		S(
			"s3OffCatalyst",
			G_F,
			["pass", "crafty"],
			(c) => c.pct.pass >= 0.75 && c.pct.crafty >= 0.9,
		),
		S(
			"s3DimeWizard",
			PGG,
			["pass", "handle"],
			(c) => elite(c) && c.pct.pass >= ELITE_PCT && c.pct.handle >= 0.85,
		),
		S(
			"s3DimeMaestro",
			PGG,
			["pass", "mid"],
			(c) =>
				elite(c) &&
				c.pct.pass >= ELITE_PCT &&
				c.pct.mid >= 0.8 &&
				lead(c.r, "pul", "spu"),
		),
		S(
			"s3PaintPlaymaker",
			GUARDS,
			["pass", "handle"],
			(c) =>
				c.pct.pass >= 0.8 &&
				c.pct.handle >= 0.75 &&
				Math.max(c.pct.finish, c.pct.post) >= 0.7,
		),
		S(
			"s3TempoConductor",
			PGG,
			["pass", "speed"],
			(c) => c.pct.pass >= 0.8 && c.pct.speed >= 0.75 && c.pct.perimD >= 0.7,
		),
		S(
			"s3PaceSetter",
			["PG"],
			["pass"],
			(c) =>
				c.pct.pass >= 0.7 &&
				subGe(c.r, "sec", "hnd", "crt") &&
				c.pct.speed < 0.5,
		),
		S(
			"s3LiveDribble",
			G_F,
			["pass", "handle"],
			(c) =>
				c.pct.pass >= 0.7 &&
				c.pct.handle >= 0.7 &&
				lead(c.r, "vis", "acc") &&
				OLD_NOUNS.every((n) => n === "crafty" || c.pct[n] < 0.9),
		),
		S(
			"s3SecondaryFacilitator",
			["SG", "GF", "SF", "F", "PF", "FC", "C"],
			["pass"],
			(c) => c.pct.pass >= 0.75 && c.pct.creator < 0.5,
		),
		S(
			"s3ShortRollHub",
			BIGS,
			["pass"],
			(c) =>
				c.pct.pass >= 0.8 &&
				Math.max(c.pct.mid, c.pct.finish) >= 0.7 &&
				tr(c, "screen") >= 60,
		),
		S(
			"s3PointWing",
			WINGS,
			["pass", "creator", "perimD"],
			(c) => c.pct.pass >= 0.8 && c.pct.creator >= 0.75 && c.pct.perimD >= 0.75,
		),
		S(
			"s3SecondarySwing",
			SG_SF,
			["creator", "pass"],
			(c) =>
				c.pct.creator >= 0.7 &&
				c.pct.pass >= 0.6 &&
				c.best !== "creator" &&
				c.best !== "handle",
		),
		// Scorers
		S(
			"s3IsoShotmaker",
			G_F,
			["three", "mid", "finish", "creator"],
			(c) =>
				elite(c) &&
				c.pct.three >= 0.75 &&
				c.pct.mid >= 0.75 &&
				c.pct.finish >= 0.75 &&
				c.pct.creator >= 0.85,
			true,
		),
		S(
			"s3IsoThreat",
			G_F,
			["three", "mid", "finish", "creator"],
			(c) =>
				c.pct.three >= 0.65 &&
				c.pct.mid >= 0.65 &&
				c.pct.finish >= 0.65 &&
				c.pct.creator >= 0.75,
			true,
		),
		S(
			"s3TripleThreatWing",
			WINGS,
			["three", "mid", "finish"],
			(c) => c.pct.three >= 0.7 && c.pct.mid >= 0.7 && c.pct.finish >= 0.7,
		),
		S(
			"s3OffBounce",
			G_F,
			["creator", "three"],
			(c) =>
				c.pct.creator >= 0.8 &&
				((c.pct.three >= 0.8 && lead(c.r, "tod", "tcs")) ||
					(c.pct.mid >= 0.8 && lead(c.r, "pul", "spu"))),
		),
		S(
			"s3PullUpCreator",
			G_F,
			["mid", "creator", "perimD"],
			(c) =>
				c.pct.mid >= 0.8 &&
				lead(c.r, "pul", "spu") &&
				c.pct.creator >= 0.75 &&
				c.pct.perimD >= 0.75,
		),
		S(
			"s3DeepBag",
			G_F,
			["creator", "mid", "crafty"],
			(c) =>
				c.pct.creator >= 0.8 &&
				c.pct.mid >= 0.8 &&
				c.pct.crafty >= 0.8 &&
				athletic(c.pct) < 0.5,
		),
		S(
			"s3FadeawayArtist",
			ALL_POS,
			["mid"],
			(c) =>
				c.pct.mid >= 0.85 && lead(c.r, "pul", "spu") && lead(c.r, "fns", "con"),
		),
		S(
			"s3PostFadeWing",
			WINGS,
			["mid", "post"],
			(c) => c.pct.mid >= 0.85 && lead(c.r, "pul", "spu") && c.pct.post >= 0.7,
		),
		S(
			"s3StepThrough",
			SF_C,
			["post", "mid"],
			(c) =>
				c.pct.post >= 0.75 &&
				(lead(c.r, "cls", "pst") || lead(c.r, "flt", "pst")) &&
				c.pct.mid >= 0.75 &&
				c.pct.crafty >= 0.7,
		),
		S(
			"s3ClutchCloser",
			ALL_POS,
			["three"],
			(c) => elite(c) && tr(c, "clutch") >= 80 && scoring(c) >= 0.85,
			true,
		),
		// Shooters
		S(
			"s3StepBackSniper",
			G_F,
			["three"],
			(c) =>
				elite(c) &&
				c.pct.three >= 0.95 &&
				lead(c.r, "tod", "tcs") &&
				subGe(c.r, "rng", "tcs"),
		),
		S(
			"s3StepBackGunner",
			G_F,
			["three"],
			(c) =>
				c.pct.three >= 0.85 &&
				lead(c.r, "tod", "tcs") &&
				c.traits !== undefined &&
				(c.traits.shotDiscipline ?? 100) <= 50,
		),
		S(
			"s3HighArcGunner",
			G_F,
			["three"],
			(c) =>
				c.pct.three >= 0.75 &&
				subGe(c.r, "rng", "tcs", "tod") &&
				c.traits !== undefined &&
				(c.traits.shotDiscipline ?? 100) <= 50,
		),
		S(
			"s3VolumeSpacer",
			G_F,
			["three"],
			(c) =>
				c.pct.three >= 0.8 &&
				OLD_NOUNS.every(
					(n) =>
						n === "three" || n === "crafty" || c.pct[n] <= c.pct.three - 0.12,
				),
		),
		S(
			"s3OffBallSniper",
			G_F,
			["three"],
			(c) => elite(c) && c.pct.three >= 0.9 && tr(c, "offBall") >= 70,
		),
		S(
			"s3OffScreenSniper",
			G_F,
			["three", "speed"],
			(c) =>
				elite(c) &&
				c.pct.three >= 0.9 &&
				lead(c.r, "tcs", "tod") &&
				c.pct.speed >= 0.6,
		),
		S(
			"s3FloorSpacer",
			ALL_POS,
			["three"],
			(c) =>
				c.pct.three >= 0.75 &&
				lead(c.r, "tcs", "tod", 5) &&
				OLD_NOUNS.filter(
					(n) => n !== "three" && n !== "crafty" && c.pct[n] >= 0.7,
				).length <= 1,
		),
		S(
			"s3CornerPocket",
			["GF", "SF", "F", "PF"],
			["three"],
			(c) =>
				c.pct.three >= 0.75 && lead(c.r, "tcs", "tod") && c.pct.handle < 0.5,
		),
		// Wings, two-way and all-around
		S(
			"s3CompleteTwoWayWing",
			WINGS,
			["perimD"],
			(c) =>
				(
					["three", "mid", "finish", "pass", "handle", "creator"] as const
				).filter((n) => c.pct[n] >= 0.7).length >= 3 && c.pct.perimD >= 0.8,
			true,
		),
		S(
			"s3PlaymakingTwoWayWing",
			WINGS,
			["pass", "perimD"],
			(c) => c.pct.pass >= 0.75 && c.pct.perimD >= 0.75,
		),
		S(
			"s3GlueGuyWing",
			WINGS,
			["perimD"],
			(c) =>
				count(c, GENERIC_PCT) >= 3 &&
				OLD_NOUNS.every((n) => n === "crafty" || c.pct[n] < 0.85) &&
				c.pct.perimD >= 0.7 &&
				(c.traits === undefined || (c.traits.ego ?? 0) >= 60),
			true,
		),
		S(
			"s3CornerLockdown",
			WINGS,
			["perimD", "three"],
			(c) =>
				elite(c) &&
				c.pct.perimD >= ELITE_PCT &&
				c.pct.three >= 0.7 &&
				lead(c.r, "tcs", "tod"),
		),
		S(
			"s3LockdownAce",
			G_F,
			["three", "mid", "finish", "perimD"],
			(c) =>
				elite(c) &&
				(c.ovrPct ?? 0) >= 0.95 &&
				c.pct.three >= 0.75 &&
				c.pct.mid >= 0.75 &&
				c.pct.finish >= 0.75 &&
				c.pct.perimD >= 0.9,
			true,
		),
		S(
			"s3UnicornSwingman",
			SG_SF,
			["perimD", "rimD"],
			(c) =>
				elite(c) &&
				count(c, NOUN_CLEAR) >= 5 &&
				c.pct.perimD >= NOUN_CLEAR &&
				c.pct.rimD >= NOUN_CLEAR,
			true,
		),
		S("s3SmallBallRimWing", GF_F, ["rimD"], (c) => c.pct.rimD >= 0.8),
		S(
			"s3GlassCrashingWing",
			WINGS,
			["reb"],
			(c) =>
				c.pct.reb >= 0.8 &&
				lead(c.r, "orb", "drd") &&
				Math.max(c.pct.three, c.pct.perimD) >= 0.6,
		),
		S(
			"s3HustleWing",
			WINGS,
			["reb", "perimD"],
			(c) =>
				tr(c, "motor") >= 70 &&
				tr(c, "hustle") >= 70 &&
				Math.max(c.pct.reb, c.pct.perimD) >= 0.6,
		),
		S(
			"s3HustleSpark",
			G_F,
			["speed"],
			(c) =>
				tr(c, "motor") >= 70 &&
				tr(c, "hustle") >= 70 &&
				c.pct.speed >= 0.7 &&
				(c.ovrPct ?? 1) < 0.6,
		),
		S(
			"s3SwitchProofHybrid",
			SF_PF,
			["perimD", "rimD"],
			(c) => c.pct.perimD >= 0.75 && c.pct.rimD >= 0.75 && scoring(c) >= 0.7,
		),
		S(
			"s3SwissArmyThreat",
			ALL_POS,
			["perimD"],
			(c) =>
				count(c, NOUN_CLEAR) >= 8 &&
				Math.max(c.pct.perimD, c.pct.rimD, c.pct.steal) >= 0.85,
			true,
		),
		S(
			"s3AllCourtPrototype",
			ALL_POS,
			[],
			(c) => elite(c) && (c.ovrPct ?? 0) >= 0.95 && count(c, NOUN_CLEAR) >= 7,
			true,
		),
		S(
			"s3TwoWayAnomaly",
			["FC", "C"],
			["three", "rimD"],
			(c) =>
				elite(c) &&
				c.pct.three >= 0.8 &&
				c.pct.rimD >= 0.9 &&
				Math.max(c.pct.handle, c.pct.pass) >= 0.7,
		),
		// Athletes and finishers
		S(
			"s3TurboGuard",
			GUARDS,
			["speed", "finish"],
			(c) =>
				c.pct.speed >= 0.9 &&
				lead(c.r, "sls", "lat") &&
				c.pct.finish >= 0.75 &&
				c.pct.handle >= 0.7,
		),
		S(
			"s3LayupArtist",
			G_F,
			["finish", "jump"],
			(c) =>
				c.pct.finish >= 0.85 &&
				lead(c.r, "fns", "con") &&
				c.pct.jump >= 0.75 &&
				subGe(c.r, "flt", "pst"),
		),
		S(
			"s3TransitionSlasher",
			G_SF,
			["speed", "finish"],
			(c) =>
				c.pct.speed >= 0.85 && c.pct.finish >= 0.8 && lead(c.r, "con", "fns"),
		),
		S(
			"s3BaselineFinisher",
			SF_FC,
			["finish"],
			(c) => c.pct.finish >= 0.8 && tr(c, "offBall") >= 65,
		),
		S(
			"s3LobRunner",
			BIGS,
			["jump", "speed", "finish"],
			(c) =>
				c.pct.jump >= 0.85 &&
				lead(c.r, "mxv", "stj") &&
				c.pct.speed >= 0.7 &&
				c.pct.finish >= 0.75,
		),
		S(
			"s3PopFinisher",
			BIGS,
			["three", "finish"],
			(c) => c.pct.three >= 0.7 && c.pct.finish >= 0.7 && tr(c, "screen") >= 60,
		),
		// Defenders and rebounders
		S(
			"s3PressPest",
			GUARDS,
			["steal", "speed"],
			(c) =>
				c.pct.steal >= 0.85 &&
				c.pct.speed >= 0.75 &&
				Math.max(tr(c, "motor"), tr(c, "hustle")) >= 65,
		),
		S(
			"s3ClampLock",
			G_SF,
			["perimD"],
			(c) => elite(c) && c.pct.perimD >= 0.95 && lat(c) >= 0.8,
		),
		S(
			"s3SwitchAllStopper",
			G_F,
			["perimD"],
			(c) => c.pct.perimD >= 0.85 && tr(c, "defensiveVersatility") >= 70,
		),
		S(
			"s3InterceptorLock",
			G_F,
			["steal", "perimD"],
			(c) => elite(c) && c.pct.steal >= ELITE_PCT && c.pct.perimD >= 0.85,
		),
		S(
			"s3BallHawkMenace",
			G_F,
			["steal"],
			(c) =>
				c.pct.steal >= 0.85 &&
				scoring(c) >= 0.7 &&
				Math.max(tr(c, "motor"), tr(c, "competitiveness")) >= 70,
		),
		S(
			"s3WeakSideEraser",
			GF_PF,
			["rimD"],
			(c) => elite(c) && c.pct.rimD >= ELITE_PCT && lead(c.r, "blk", "idf"),
		),
		S(
			"s3IroncladAnchor",
			BIGS,
			["rimD", "strength"],
			(c) =>
				elite(c) &&
				c.pct.rimD >= ELITE_PCT &&
				lead(c.r, "idf", "blk") &&
				c.pct.strength >= 0.75 &&
				tr(c, "durability") >= 70,
		),
		S(
			"s3RelentlessCleaner",
			F_C,
			["reb"],
			(c) => c.pct.reb >= 0.9 && tr(c, "motor") >= 70,
		),
	];
}

// Jack-Of-All-Trades: JACK_MIN or more nouns in the top 40%, none in the top 10%
export const JACK_MIN = 5;
// A name about many skills gives way to a standout skill: one in the league's top 7%
export const STANDOUT_PCT = 0.93;

// ---- height for his position (the user's "tall for his position", "small for a four") ----
// The usual height rating at each position (generated leagues), and how far from it counts as tall or short
const HGT_AT_POS: Record<Pos, number> = {
	PG: 30,
	G: 34,
	SG: 38,
	GF: 44,
	SF: 48,
	F: 52,
	PF: 56,
	FC: 61,
	C: 65,
};
const HGT_SPREAD = 5;
export const tallForPos = (r: ArchetypeRatings, pos: Pos) =>
	r.hgt >= HGT_AT_POS[pos] + HGT_SPREAD;
export const shortForPos = (r: ArchetypeRatings, pos: Pos) =>
	r.hgt <= HGT_AT_POS[pos] - HGT_SPREAD;

// ---- end words (the user's nouns): in place of his position at the end of the name. One that says a noun (Maestro: his
// mid-range) needs that noun among his two shown, and the noun is then said by the end word alone ----
export type EndCtx = {
	pct: Record<NounKey, number>;
	r: ArchetypeRatings;
	traits?: Record<string, number>;
	pos: Pos;
	group: PosGroup;
	elite: (k: NounKey) => boolean;
	shown: readonly NounKey[];
	ovr: number;
	// his ovr's standing in the league (0..1)
	ovrPct: number;
};
export const GUARD_POS: ReadonlySet<Pos> = new Set(["PG", "G", "SG"]);
const lead2 = (r: ArchetypeRatings, a: string, b: string) =>
	(sub(r, a) ?? 0) > (sub(r, b) ?? 0);
const athletic = (pct: Record<NounKey, number>) =>
	Math.max(pct.speed, pct.jump);
export const END_WORDS: {
	key: string;
	covers?: NounKey;
	ok: (c: EndCtx) => boolean;
}[] = [
	// (archnouns3: the user's third list)
	{
		key: "eWalkingBucket",
		covers: "three",
		ok: (c) =>
			c.elite("three") ||
			(c.ovr >= ELITE_OVR_FLOOR &&
				c.pct.three >= 0.85 &&
				c.pct.mid >= 0.85 &&
				c.pct.finish >= 0.85 &&
				c.ovrPct >= 0.85),
	},
	{
		key: "eEngine",
		covers: "pass",
		ok: (c) =>
			c.ovr >= ELITE_OVR_FLOOR &&
			c.ovrPct >= 0.85 &&
			c.pct.pass >= 0.85 &&
			c.pct.creator >= 0.85 &&
			Math.max(c.pct.three, c.pct.mid, c.pct.finish) >= 0.85,
	},
	{
		key: "eDeadeye",
		covers: "three",
		ok: (c) =>
			c.ovr >= ELITE_OVR_FLOOR && c.ovrPct >= 0.85 && c.pct.three >= 0.95,
	},
	{
		key: "eGeneral",
		covers: "pass",
		ok: (c) =>
			c.pos === "PG" &&
			c.pct.pass >= 0.85 &&
			c.pct.crafty >= 0.8 &&
			c.elite("pass") &&
			(c.traits?.leadership ?? 0) >= 70,
	},
	{
		key: "eArchitect",
		covers: "pass",
		ok: (c) => c.elite("pass") && c.pct.crafty >= 0.85,
	},
	{
		key: "eWizard",
		covers: "pass",
		ok: (c) => c.elite("pass") && c.pct.handle >= 0.85,
	},
	{ key: "eMaestro", covers: "mid", ok: (c) => c.elite("mid") },
	{
		key: "eTechnician",
		covers: "crafty",
		ok: (c) =>
			c.pct.crafty >= 0.85 &&
			athletic(c.pct) < 0.5 &&
			(leadSub(c.r, ["pst", "cls", "flt"]) === "pst" ||
				leadSub(c.r, ["pul", "spu"]) === "pul"),
	},
	{
		key: "eArtist",
		covers: "finish",
		ok: (c) =>
			Math.max(c.pct.finish, c.pct.post) >= 0.8 &&
			(sub(c.r, "fns") ?? 0) > (sub(c.r, "con") ?? 0) &&
			(sub(c.r, "flt") ?? 0) >= (sub(c.r, "pst") ?? 0),
	},
	{
		key: "eGlider",
		covers: "speed",
		ok: (c) =>
			c.pct.speed >= 0.8 &&
			leadSub(c.r, ["sls", "lat"]) !== "lat" &&
			Math.max(c.pct.finish, c.pct.handle) >= 0.7,
	},
	{
		key: "eAttacker",
		covers: "finish",
		ok: (c) => c.pct.handle >= 0.7 && c.pct.finish >= 0.7 && c.pct.speed >= 0.6,
	},
	{
		key: "eInterceptor",
		covers: "steal",
		ok: (c) =>
			c.pct.steal >= 0.85 && (sub(c.r, "stl") ?? 0) > (sub(c.r, "pdf") ?? 0),
	},
	{
		key: "eProtector",
		covers: "rimD",
		ok: (c) => c.shown[0] === "rimD" && c.pct.rimD >= 0.8,
	},
	{
		key: "eFacilitator",
		covers: "pass",
		ok: (c) => c.shown[0] === "pass" && c.pct.pass >= 0.8 && c.pos !== "PG",
	},
	{
		key: "eCutter",
		covers: "finish",
		ok: (c) =>
			(c.traits?.offBall ?? 0) >= 60 &&
			c.pct.finish >= 0.7 &&
			c.pct.handle < 0.5,
	},
	{
		key: "eGunner",
		ok: (c) =>
			Math.max(c.pct.three, c.pct.mid) >= 0.7 &&
			c.traits !== undefined &&
			(c.traits.shotDiscipline ?? 100) <= 40,
	},
	{
		key: "eMover",
		ok: (c) => !BIG_POS.has(c.pos) && (c.traits?.offBall ?? 0) >= 70,
	},
	{
		key: "eConnector",
		ok: (c) =>
			c.pct.pass >= 0.55 &&
			c.pct.crafty >= 0.55 &&
			c.shown.every((n) => c.pct[n] < 0.85),
	},
	{
		key: "eSwingman",
		ok: (c) =>
			(c.pos === "SG" || c.pos === "GF" || c.pos === "SF") &&
			(["three", "finish", "handle", "perimD"] as const).filter(
				(n) => c.pct[n] >= 0.7,
			).length >= 2,
	},
	{
		key: "eAcrobat",
		covers: "finish",
		ok: (c) =>
			c.pct.finish >= 0.8 &&
			(sub(c.r, "fns") ?? 0) > (sub(c.r, "con") ?? 0) &&
			c.pct.jump >= 0.7,
	},
	{
		key: "eDriver",
		covers: "handle",
		ok: (c) =>
			c.pct.speed >= 0.7 &&
			c.pct.handle >= 0.7 &&
			leadSub(c.r, ["sls", "lat"]) !== "lat",
	},
	{
		key: "ePoint",
		covers: "pass",
		ok: (c) =>
			(c.pos === "PG" || c.pos === "G") &&
			c.pct.pass >= 0.7 &&
			c.pct.handle >= 0.7,
	},
	{
		key: "eDimer",
		covers: "pass",
		ok: (c) =>
			GUARD_POS.has(c.pos) && c.shown[0] === "pass" && c.pct.pass >= 0.8,
	},
	{
		key: "eSpacer",
		covers: "three",
		ok: (c) =>
			c.pct.three >= 0.8 &&
			!lead2(c.r, "tod", "tcs") &&
			OLD_NOUNS.every(
				(n) => n === "three" || n === "crafty" || c.pct[n] < 0.85,
			),
	},
	{
		key: "eCloser",
		ok: (c) =>
			(c.traits?.clutch ?? 0) >= 75 &&
			c.ovr >= 50 &&
			c.shown.some(
				(n) => n === "three" || n === "mid" || n === "finish" || n === "post",
			),
	},
	{
		key: "eWorkhorse",
		ok: (c) =>
			(c.r.endu ?? 0) >= 75 &&
			Math.max(c.traits?.durability ?? 0, c.traits?.motor ?? 0) >= 70,
	},
	{
		key: "eSpark",
		ok: (c) =>
			Math.max(c.traits?.motor ?? 0, c.traits?.hustle ?? 0) >= 70 &&
			c.pct.speed >= 0.7 &&
			c.ovrPct < 0.6,
	},
	{
		key: "eAce",
		ok: (c) =>
			c.ovr >= ELITE_OVR_FLOOR &&
			c.ovrPct >= 0.98 &&
			OLD_NOUNS.filter((n) => n !== "crafty" && c.pct[n] >= 0.9).length >= 2,
	},
	{
		key: "eScorer",
		ok: (c) =>
			(["three", "mid", "finish", "post"] as const).filter(
				(n) => c.pct[n] >= 0.7,
			).length >= 2 &&
			c.pct.pass < 0.7 &&
			Math.max(c.pct.perimD, c.pct.rimD) < 0.7,
	},
	{ key: "eFour", ok: (c) => c.pos === "PF" },
	// (archfam: "Five" names only a center: C or FC)
	{ key: "eFive", ok: (c) => c.pos === "C" || c.pos === "FC" },
];

// ---- archskill (reading 29): the plain noun of each skill ----
// A one-skill player's name is the noun of his skill ("Rebounder"); two skills, the front word of one and the noun of
// the other ("Glass-Cleaning Contact Finisher"). Each skill's nouns are tried in order, the first that fits him naming
// it: an elite standing, a sub-rating lean (SUB_LEAN), a modifier at the word bar; the last always fits. Crafty and the
// modifiers have no noun (they are words next to a skill).
export type SkillNounCtx = {
	pct: Record<NounKey, number>;
	r: ArchetypeRatings;
	group: PosGroup;
	elite: (k: NounKey) => boolean;
	rq?: RatingQuantiles;
	traits?: Record<string, number>;
	// archetype review 2082: his age and position (the age words, and the words a position rules out)
	age?: number;
	pos?: Pos;
};
type SkillNoun = { key: string; ok?: (c: SkillNounCtx) => boolean };
const leadOver = (a: number, b: number) => a - b >= SUB_LEAN;
// archetype review 2082: a veteran whose legs are gone: 31+ with speed and leaping both under VET_SLOW_PCT (the age words:
// a post name turns Old-School, a finishing name Crafty, a stopper name Positional)
export const VET_AGE = 31;
export const VET_SLOW_PCT = 0.35;
export const slowVet = (c: {
	age?: number;
	pct: Record<NounKey, number> | ((k: NounKey) => number);
}) => {
	const p = (k: NounKey) =>
		typeof c.pct === "function" ? c.pct(k) : (c.pct[k] ?? 0);
	return (
		(c.age ?? 0) >= VET_AGE &&
		p("speed") < VET_SLOW_PCT &&
		p("leap") < VET_SLOW_PCT
	);
};
// A stopper's feet: lateral quickness at this standing (Point-of-Attack Stopper, Wing Stopper); under it, a Positional
// Defender
export const STOPPER_LAT_PCT = 0.6;
// review 2050: "Ball Handler" names a handle or shot creation at the Good tier (BALL_HANDLER_PCT)
export const BALL_HANDLER_PCT = 0.7;
const ballHandlerOk = (c: SkillNounCtx) =>
	Math.max(c.pct.handle, c.pct.creator) >= BALL_HANDLER_PCT;
const greatSkill = (c: SkillNounCtx, k: NounKey) =>
	c.pct[k] >= GREAT_PCT && (nounValue(k, c.r, c.traits) ?? 0) >= GREAT_MIN;
const lead = (c: SkillNounCtx, keys: string[]) => leadSub(c.r, keys);
const subOf = (c: SkillNounCtx, k: string) => sub(c.r, k) ?? 0;
// archetype review 2082: the noun of each skill, chosen at every tier by its tier (Elite and Great change the noun: Sniper >
// Sharpshooter > Shooter), its sub-ratings (one sub leading its sibling by SUB_LEAN), his tools and his age. The first that
// fits is his; the last is the plain noun.
export const SKILL_NOUNS: Partial<Record<NounKey, SkillNoun[]>> = {
	three: [
		// (bigs: Pick-and-Pop Big -> Stretch Big -> Stretch Five Sniper by tier)
		{
			key: "kStretchFiveSniper",
			ok: (c) =>
				c.group === "big" &&
				(c.pos === "FC" || c.pos === "C") &&
				c.elite("three"),
		},
		{
			key: "kStretchBig",
			ok: (c) => c.group === "big" && greatSkill(c, "three"),
		},
		{
			key: "kPickPopBig",
			ok: (c) => c.group === "big" && (c.traits?.screen ?? 0) >= 50,
		},
		{ key: "kShootingBig", ok: (c) => c.group === "big" },
		{ key: "kSniper", ok: (c) => c.elite("three") },
		{
			key: "kPullUpSharpshooter",
			ok: (c) => greatSkill(c, "three") && lead(c, ["tcs", "tod"]) === "tod",
		},
		{
			key: "kSpotUpSharpshooter",
			ok: (c) => greatSkill(c, "three") && lead(c, ["tcs", "tod"]) === "tcs",
		},
		// (audit L1 2061: the Great tier, tp 72+ at the 85th; the elite shooters have their own names)
		{
			key: "kSharpshooter",
			ok: (c) => greatSkill(c, "three"),
		},
		// (the range sub over his 3PT by SUB_LEAN: a deep shooter)
		{
			key: "kDeepRangeShooter",
			ok: (c) => subOf(c, "rng") - c.r.tp >= SUB_LEAN,
		},
		// (a catch-and-shoot shooter who moves without the ball: the off-ball trait 65+, and the legs, speed at the 50th)
		{
			key: "kMovementShooter",
			ok: (c) =>
				lead(c, ["tcs", "tod"]) === "tcs" &&
				(c.traits?.offBall ?? 0) >= 65 &&
				c.pct.speed >= 0.5,
		},
		{
			key: "kSpotUpShooter",
			ok: (c) => lead(c, ["tcs", "tod"]) === "tcs",
		},
		{
			key: "kPullUpShooter",
			ok: (c) => lead(c, ["tcs", "tod"]) === "tod",
		},
		{ key: "kShooter" },
	],
	mid: [
		{
			key: "kPullUpArtist",
			ok: (c) => lead(c, ["pul", "spu"]) === "pul",
		},
		{
			key: "kElbowShooter",
			ok: (c) => lead(c, ["pul", "spu"]) === "spu",
		},
		{ key: "kMidShooter" },
	],
	post: [
		{
			key: "kPostBully",
			ok: (c) =>
				lead(c, ["pst", "cls", "flt"]) === "pst" && c.pct.strength >= 0.85,
		},
		{ key: "kOldSchoolPost", ok: (c) => slowVet(c) },
		{
			key: "kBackToBasket",
			ok: (c) => lead(c, ["pst", "cls", "flt"]) === "pst",
		},
		{
			key: "kHookShot",
			ok: (c) => c.group === "big" && lead(c, ["pst", "cls", "flt"]) === "flt",
		},
		{ key: "kPostScorer" },
	],
	touch: [
		{
			key: "kFloaterSpecialist",
			ok: (c) => c.group !== "big" && subOf(c, "flt") >= subOf(c, "cls"),
		},
		{
			key: "kCloseScorer",
			ok: (c) => lead(c, ["cls", "flt"]) === "cls",
		},
		{ key: "kTouchScorer" },
	],
	finish: [
		{
			key: "kLobThreat",
			ok: (c) =>
				c.group === "big" && subOf(c, "mxv") >= 70 && c.pct.speed >= 0.5,
		},
		{
			key: "kCraftyFinisher",
			ok: (c) =>
				slowVet(c) ||
				(lead(c, ["con", "fns"]) === "fns" &&
					(c.group === "big" || (c.age ?? 0) >= VET_AGE)),
		},
		{
			key: "kBruisingFinisher",
			ok: (c) =>
				c.group === "big" &&
				lead(c, ["con", "fns"]) === "con" &&
				c.pct.strength >= ATH_WORD_BAR &&
				c.r.stre >= ATH_FLOOR,
		},
		{
			key: "kBulldozer",
			ok: (c) =>
				c.group !== "big" &&
				lead(c, ["con", "fns", "flt"]) === "con" &&
				c.pct.strength >= ATH_WORD_BAR,
		},
		{
			key: "kPowerFinisher",
			ok: (c) => lead(c, ["con", "fns"]) === "con",
		},
		{
			key: "kFinesseFinisher",
			ok: (c) => lead(c, ["con", "fns"]) === "fns",
		},
		{
			key: "kTouchFinisher",
			ok: (c) => lead(c, ["con", "fns", "flt"]) === "flt",
		},
		{ key: "kFinisher" },
	],
	rimRun: [
		{ key: "kLobThreat", ok: (c) => c.pct.leap >= ATH_WORD_BAR },
		{ key: "kRimRunner" },
	],
	foulDraw: [
		{
			key: "kAndOne",
			ok: (c) =>
				leadOver(sub(c.r, "con") ?? c.r.dnk, c.r.ft) &&
				c.pct.finish >= STRONG_BAR,
		},
		{
			key: "kFtMerchant",
			ok: (c) => leadOver(c.r.ft, sub(c.r, "con") ?? c.r.dnk),
		},
		{ key: "kFoulMagnet" },
	],
	cut: [{ key: "kBackdoorCutter" }],
	rimD: [
		{
			key: "kShotBlocker",
			ok: (c) => lead(c, ["blk", "idf"]) === "blk",
		},
		{
			key: "kPostDefender",
			ok: (c) => c.group === "big" && lead(c, ["blk", "idf"]) === "idf",
		},
		{
			key: "kInteriorHelper",
			ok: (c) => c.group !== "big" && lead(c, ["blk", "idf"]) === "idf",
		},
		{ key: "kRimProtector" },
	],
	postD: [
		{ key: "kLowPostWall", ok: (c) => c.pct.strength >= ATH_WORD_BAR },
		{ key: "kPostStopper" },
	],
	helpD: [
		{ key: "kDefQB", ok: (c) => c.elite("helpD") },
		{ key: "kHelpAnchor", ok: (c) => c.group === "big" },
		{ key: "kHelpDefender" },
	],
	perimD: [
		{ key: "kLockdownDefender", ok: (c) => c.elite("perimD") },
		// (archetype review 2082: the stopper words test the feet: lateral quickness at STOPPER_LAT_PCT; a slow veteran or a
		// defender without the feet is a Positional Defender)
		{
			key: "kPositionalDefender",
			ok: (c) =>
				c.group !== "big" && (slowVet(c) || c.pct.lateral < STOPPER_LAT_PCT),
		},
		// (archetype review 2082: "Point-of-Attack: perimeter D at the 70th and Lateral at the 60th"; under the Good tier, the
		// plain Perimeter Defender)
		{
			key: "kPoaStopper",
			ok: (c) => c.group === "guard" && c.pct.perimD >= STRONG_BAR,
		},
		{
			key: "kWingStopper",
			ok: (c) => c.group === "wing" && c.pct.perimD >= STRONG_BAR,
		},
		{ key: "kLengthDefender", ok: (c) => c.pct.length >= ATH_WORD_BAR },
		{ key: "kPerimDefender" },
	],
	steal: [{ key: "kBallHawk" }],
	switchD: [{ key: "kSwitchDefender" }],
	handle: [
		{ key: "kShiftyHandler", ok: (c) => lead(c, ["hnd", "sec"]) === "hnd" },
		{ key: "kSteadyHandler", ok: (c) => lead(c, ["hnd", "sec"]) === "sec" },
		// (review 2050: 17 of 18 Ball Handlers stood under the 70th in both handle and shot creation: the plain noun names a handle
		// at the Good tier)
		{ key: "kBallHandler", ok: (c) => ballHandlerOk(c) },
	],
	creator: [
		{
			key: "kShotCreator",
			ok: (c) => {
				const crt = sub(c.r, "crt");
				return (
					crt === undefined ||
					(pctOf("drb", crt, c.rq) >= NOUN_CLEAR &&
						crt >= (sub(c.r, "hnd") ?? 0))
				);
			},
		},
		{ key: "kShiftyHandler", ok: (c) => lead(c, ["hnd", "sec"]) === "hnd" },
		{ key: "kSteadyHandler", ok: (c) => lead(c, ["hnd", "sec"]) === "sec" },
		{ key: "kBallHandler", ok: (c) => ballHandlerOk(c) },
	],
	secure: [{ key: "kMistakeFree" }],
	pass: [
		{
			key: "kVisionaryPlaymaker",
			ok: (c) => lead(c, ["vis", "acc"]) === "vis",
		},
		{
			key: "kPrecisionPasser",
			ok: (c) => lead(c, ["vis", "acc"]) === "acc",
		},
		{ key: "kPasser" },
	],
	reb: [
		{ key: "kGlassCrasher", ok: (c) => lead(c, ["orb", "drd"]) === "orb" },
		{
			key: "kBoxoutBig",
			ok: (c) => c.group === "big" && lead(c, ["orb", "drd"]) === "drd",
		},
		{
			key: "kBoxoutRebounder",
			ok: (c) => lead(c, ["orb", "drd"]) === "drd",
		},
		{ key: "kRebounder" },
	],
	oreb: [{ key: "kGlassCrasher" }],
	roll: [
		{ key: "kShortRoll", ok: (c) => c.pct.pass >= STRONG_BAR },
		{ key: "kRollMan" },
	],
};
// The skill each noun says (its first skill: Ball Handler is handling's, also shot creation's last noun)
export const SKILL_ROLE_NOUN: ReadonlyMap<string, NounKey> = (() => {
	const m = new Map<string, NounKey>();
	for (const [n, vs] of Object.entries(SKILL_NOUNS) as [
		NounKey,
		SkillNoun[],
	][]) {
		for (const v of vs) {
			if (!m.has(v.key)) {
				m.set(v.key, n);
			}
		}
	}
	return m;
})();
// The noun his skill takes now (undefined for a skill with no noun: offensive IQ, the modifiers)
export const skillNounOf = (n: NounKey, c: SkillNounCtx): string | undefined =>
	SKILL_NOUNS[n]?.find((v) => v.ok?.(c) ?? true)?.key;

// ---- the defensive label ----
export const DEF_NOUNS: ReadonlySet<NounKey> = new Set([
	"rimD",
	"perimD",
	"steal",
	// archskill (reading 29)
	"helpD",
	"postD",
	"switchD",
]);

// Whether his ovr is elite: the league's top ELITE_OVR_PCT, never below ELITE_OVR_FLOOR (no league table: NOUN_ELITE_OVR)
export const eliteOvrOf = (ovr: number | undefined, rq?: RatingQuantiles) => {
	const ovrTable = tableOf("ovr", rq);
	return (
		ovr !== undefined &&
		(ovrTable
			? ovr >= ELITE_OVR_FLOOR && percentileIn(ovrTable, ovr) >= ELITE_OVR_PCT
			: ovr >= NOUN_ELITE_OVR)
	);
};
// archstick: last season's main name, read back from its id: a special name (a build), the user's own name,
// Jack-Of-All-Trades, a trait name with no noun, or a noun name (front words and an end word, or a skill noun).
// Undefined for a name of an older reading (an honest name), an id of another size group, or a name the nouns never give.
export type PrevMain = { id: string } & (
	| { kind: "special"; sp: Special }
	| { kind: "custom"; c: CustomSpecial; twoWay?: true }
	| { kind: "jack" }
	| { kind: "keyword"; role: string; name: string }
	| {
			kind: "composed";
			role: string;
			descs: string[];
			name: string;
			pick: Record<string, string>;
	  }
);
// (the nouns a near tie goes to, unless the plain order was asked for)
export const tieFavored = (x: NounInput) =>
	x.tie === false ? undefined : favoredNouns(x);
// archstick: the nouns last season's label named (its main name and its defensive label), which win a near tie
const favoredNouns = (x: NounInput): ReadonlySet<NounKey> | undefined => {
	if (!x.prev) {
		return undefined;
	}
	const out = new Set<NounKey>(x.prev.nouns ?? []);
	const pm = prevMainOf(x, x.pos);
	if (pm?.kind === "special") {
		for (const n of pm.sp.nouns) {
			out.add(n);
		}
	} else if (pm?.kind === "custom") {
		for (const n of pm.c.nouns) {
			out.add(n === "creator" ? "handle" : n);
		}
	} else if (pm?.kind === "composed") {
		for (const d of pm.descs) {
			if (d === "highlightReel") {
				out.add("jump");
				out.add("finish");
			}
			const n = nounOfDesc(d);
			if (n) {
				out.add(n);
			}
		}
		const e = END_WORDS.find((w) => w.key === pm.role);
		if (e?.covers) {
			out.add(e.covers);
		}
		// (archskill: a skill noun's skill)
		const k = SKILL_ROLE_NOUN.get(pm.role);
		if (k) {
			out.add(k);
		}
	}
	return out.size > 0 ? out : undefined;
};
// (the nouns a defensive label says: labels stored before reading 28, read by the audit scripts only)
export const defLabelNouns = (label: string | undefined): NounKey[] => {
	if (!label) {
		return [];
	}
	const base = label.replace(/^(Long|Switchable) /, "");
	if (/Roamer/.test(base)) {
		return ["rimD", "steal"];
	}
	if (/Switch Defender/.test(base)) {
		return ["rimD", "perimD"];
	}
	if (/Pest/.test(base)) {
		return ["perimD", "steal"];
	}
	if (/Swatting|Eraser|Blocker|Post Defender|Protector/.test(base)) {
		return ["rimD"];
	}
	if (/Stalker|Lockdown|Cerebral|Stopper|Perimeter Defender/.test(base)) {
		return ["perimD"];
	}
	return /Hawk|Menace|Interceptor/.test(base) ? ["steal"] : [];
};
// archetype review 2082: stickiness is on the family: the family last season's label led with (its first named skill)
export const prevLeadFamily = (x: NounInput): NounKey | undefined => {
	const pm = prevMainOf(x, x.pos);
	if (!pm) {
		return undefined;
	}
	const first = (ns: readonly NounKey[]) => {
		const n = ns.find((k) => !ATH_KEYS.has(k) && k !== "crafty");
		return n === undefined ? undefined : familyOf(n);
	};
	switch (pm.kind) {
		case "special":
			return first(pm.sp.nouns);
		case "custom":
			return pm.c.anyBest ? undefined : first(pm.c.nouns);
		case "composed": {
			const k = SKILL_ROLE_NOUN.get(pm.role);
			if (k) {
				return familyOf(k);
			}
			const e = END_WORDS.find((w) => w.key === pm.role);
			const ns = pm.descs
				.filter((d) => d !== "twoWay")
				.map((d) => nounOfDesc(d))
				.filter((n): n is NounKey => n !== undefined);
			return first(e?.covers ? [...ns, e.covers] : ns);
		}
		default:
			return undefined;
	}
};
export const prevMainOf = (x: NounInput, pos: Pos): PrevMain | undefined => {
	const id = x.prev?.id;
	if (!id) {
		return undefined;
	}
	if (!isComposedId(id)) {
		const sp = specialsAt(pos).find((s) => s.id === id);
		return sp ? { id, kind: "special", sp } : undefined;
	}
	const pc = parseComposedId(id);
	if (!pc || pc.group !== GROUP_OF[pos]) {
		return undefined;
	}
	const key = pc.role.key;
	const name = composeName(pc.role, pc.descs, pc.group, pc.pick);
	// (archfam: the user's own name with a 2-Way prefix)
	if (pc.descs.length === 1 && pc.descs[0]!.key === "twoWay") {
		const c = CUSTOM_SPECIALS.find((cs) => cs.key === key);
		if (c) {
			return { id, kind: "custom", c, twoWay: true };
		}
	}
	if (pc.descs.length === 0) {
		const c = CUSTOM_SPECIALS.find((cs) => cs.key === key);
		if (c) {
			return { id, kind: "custom", c };
		}
		if (key === "sJack") {
			return { id, kind: "jack" };
		}
		if (key === "tConnector" || TRAIT_KEYWORDS.some((t) => t.role === key)) {
			return { id, kind: "keyword", role: key, name };
		}
	}
	if (
		key.startsWith("pos") ||
		key === "bruiser" ||
		key === "enigma" ||
		END_WORDS.some((e) => e.key === key) ||
		SKILL_ROLE_NOUN.has(key)
	) {
		const pick: Record<string, string> = {};
		for (const [k, v] of Object.entries(pc.pick)) {
			if (v !== undefined) {
				pick[k] = v;
			}
		}
		return {
			id,
			kind: "composed",
			role: key,
			descs: pc.descs.map((d) => d.key),
			name,
			pick,
		};
	}
	return undefined;
};

// archcov: why a name was chosen (stored with the label: types.ts ArchetypeReason)
export type CoverExplain = {
	skills: NounKey[];
	pct: number[];
	weights: number[];
	gate: string;
	variant: string;
	score: number;
	fit: number;
	runnerUp?: { name: string; score: number };
};
// ---- archcov: the coverage reading (the user's 2064 audit) ----
// Each noun is read against the league AND against his position group (guards, wings, bigs): its standing is the lower
// of the two, so a skill counts only when it is good outright and good for his position (a big's rebounding at the
// league's 78th percentile is only par among bigs). Speed, leaping and strength are modifiers, not skills: they lead a
// name only when no basketball skill clears its bar, and else may only add a word next to one.
// A basketball skill may be named from this standing (league and position): its weight in a name's score ramps from
// nothing here (cover.ts skillWeight), so a skill just over it is named only when nothing better is there
export const SKILL_BAR = 0.65;
// ... and is one of his real skills from this one (an honest name below it, a specialist's with one at low ovr)
export const STRONG_BAR = 0.7;
// Offensive IQ (Crafty, a style) clears higher
export const CRAFTY_BAR = 0.75;
export const CRAFTY_STRONG = 0.8;
// The athletic nouns: modifiers
export const ATH_KEYS: ReadonlySet<NounKey> = new Set([
	"speed",
	"jump",
	"strength",
	// archskill (reading 29): length, transition and motor are modifiers too (a word next to a skill, or a catalog name)
	"length",
	"transition",
	"motor",
	// archetype review 2082: the tools table (never a skill; a word at most): burst, lateral quickness, leaping (jmp or max
	// vertical), reach and size
	"burst",
	"lateral",
	"leap",
	"reach",
	"size",
	// (and the sub-skills: they choose a noun or test a catalog name, never a skill of their own: SUB_SKILLS)
	"pullUpJ",
	"spotUpJ",
	"range",
	"vision",
	"accuracy",
	"dreb",
	"blocks",
	"interiorD",
	"freeThrow",
	"veteran",
]);
// archetype review 2082: the sub-skills (in ATH_KEYS so nothing counts them as a skill; never a word of their own)
export const SUB_SKILLS: ReadonlySet<NounKey> = new Set([
	"pullUpJ",
	"spotUpJ",
	"range",
	"vision",
	"accuracy",
	"dreb",
	"blocks",
	"interiorD",
	"freeThrow",
	"veteran",
]);
// The tools of the review (the reading-29 modifiers and the new ones)
export const TOOL_KEYS: ReadonlySet<NounKey> = new Set([
	"speed",
	"jump",
	"strength",
	"length",
	"motor",
	"burst",
	"lateral",
	"leap",
	"reach",
	"size",
]);
// An athletic noun leads a name (no basketball skill clears) from this standing
export const ATH_LEAD_BAR = 0.7;
// ... and is a word next to a skill from this one
// (audit L1 2061: one athletic adjective, only when distinctive: the 92nd percentile, plus an absolute floor, ATH_FLOOR)
export const ATH_WORD_BAR = 0.92;
// archcov: hysteresis: last season's label is re-checked with every standing this much higher (and an honest name, or no
// defensive tag, this much lower), so a label is lost only to a real change, not to a point of noise in the ratings
export const STICK_BOOST = 0.02;
// A defensive skill outside the main name gives a defensive tag from this standing (or as his second-best skill)
export const DEF_TAG_PCT = 0.85;
// A name's skills must be among his best TOP_N (and include his best one)
export const TOP_N = 4;
// archskill (reading 29): the new skills (not the modifiers) clear higher, as offensive IQ does: each reads ratings an old
// skill also reads, so it names a player only when it stands out (NEW_SKILL_BAR may be named, NEW_STRONG_BAR real)
export const NEW_SKILL_BAR = 0.8;
export const NEW_STRONG_BAR = 0.85;
export const coverBar = (k: NounKey) =>
	k === "crafty"
		? CRAFTY_BAR
		: ATH_KEYS.has(k)
			? ATH_LEAD_BAR
			: NEW_NOUNS.has(k)
				? NEW_SKILL_BAR
				: SKILL_BAR;
export const strongBar = (k: NounKey) =>
	k === "crafty"
		? CRAFTY_STRONG
		: NEW_NOUNS.has(k) && !ATH_KEYS.has(k)
			? NEW_STRONG_BAR
			: STRONG_BAR;

export type CoverScore = NounScore & {
	// his standing in the league and among his position group (pct: the lower of the two)
	league: number;
	group: number;
};
const groupTable = (
	group: PosGroup,
	k: NounKey,
	ng?: NounGroupQuantiles,
): number[] | undefined => ng?.[group]?.[k] ?? NOUN_GROUP_REF[group]?.[k];
const byCover = (
	at: (s: CoverScore) => number = (s) => s.pct,
): ((a: CoverScore, b: CoverScore) => number) => {
	return (a, b) =>
		at(b) - at(a) ||
		b.league + b.group - (a.league + a.group) ||
		b.above - a.above ||
		NOUNS.indexOf(a.key) - NOUNS.indexOf(b.key);
};
// Every noun's standing (league, position group, and the lower of the two), best first
// archskill: a reading asks for the same standings several times (the pick, its context, last season's label re-checked
// with slack): the last few answers per ratings object are kept, with a print of its values in case it was changed
const scoreMemo = new WeakMap<
	object,
	{ args: readonly unknown[]; out: CoverScore[] }[]
>();
const printOf = (r: ArchetypeRatings) =>
	Object.values(r)
		.map((v) => (Array.isArray(v) ? v.join(",") : String(v)))
		.join("|");
export const coverScores = (
	r: ArchetypeRatings,
	pos: Pos,
	rq?: RatingQuantiles,
	ng?: NounGroupQuantiles,
	// archcov: every standing moved by this much (the slack a last-season label is re-checked with: nouns.ts STICK_BOOST)
	shift = 0,
	// archskill: his traits (the trait-read skills read the visible ones: SKILL_TRAITS)
	traits?: Partial<Record<string, number>>,
): CoverScore[] => {
	const args = [pos, rq, ng, shift, traits, printOf(r)] as const;
	const memo = scoreMemo.get(r) ?? [];
	const hit = memo.find((m) => m.args.every((a, i) => a === args[i]));
	if (hit) {
		return hit.out;
	}
	const out = coverScoresOf(r, pos, rq, ng, shift, traits);
	memo.push({ args, out });
	if (memo.length > 6) {
		memo.shift();
	}
	scoreMemo.set(r, memo);
	return out;
};
const coverScoresOf = (
	r: ArchetypeRatings,
	pos: Pos,
	rq: RatingQuantiles | undefined,
	ng: NounGroupQuantiles | undefined,
	shift: number,
	traits: Partial<Record<string, number>> | undefined,
): CoverScore[] => {
	const group = groupOfPos(pos);
	// (reports only: standings given outright, as an audit quotes them)
	const given = (r as { __standings?: Partial<Record<NounKey, number>> })
		.__standings;
	// (archcov: the league standing against the league's own table of the noun's value; without the league's tables, a
	// league's rating tables when given, else the reference league's values)
	return nounScores(r, rq, traits, NOUNS)
		.map((s) => {
			if (s.missing) {
				return { ...s, league: 0, group: 0, pct: 0 };
			}
			const lt =
				ng?.all?.[s.key] ?? (rq ? undefined : NOUN_GROUP_REF.all?.[s.key]);
			const gv = given?.[s.key];
			const l = gv ?? (lt ? percentileIn(lt, s.value) : s.pct);
			const t = groupTable(group, s.key, ng);
			const g0 = gv ?? (t ? percentileIn(t, s.value) : l);
			const league = Math.max(0, Math.min(1, l + shift));
			const g = Math.max(0, Math.min(1, g0 + shift));
			// (archetype review 2082: the standing is the average of the two, not the lower: the minimum made a skill count only
			// when it beat both tables, and sent most players to the fallback. The rim hold of ratings audit 2 is gone with the
			// tools out of the rim-protection value)
			return { ...s, league, group: g, pct: (league + g) / 2 };
		})
		.sort(byCover());
};
// archfam (reading 28, the user's 2070 audit): skills that say much the same thing count once, as a family: shooting
// (3PT and mid-range, correlated 0.67), creation (ball handling and shot creation) and perimeter D (perimeter D and
// steals). A family stands where its best member stands, and is named by one word: shooting by 3PT unless mid-range
// leads it by MID_EDGE (or 3PT doesn't clear its bar), creation and perimeter D by the higher member. No name spends two
// words on one family.
export const FAMILY_HEAD: Partial<Record<NounKey, NounKey>> = {
	mid: "three",
	creator: "handle",
	steal: "perimD",
	// archskill (reading 29): ball security with creation, switchability with perimeter D, post defense and help defense
	// with rim protection (interior D), offensive rebounding with rebounding, rim running, cutting and the roll man with
	// finishing (each reads much what its family's head reads: as a family it counts once)
	secure: "handle",
	switchD: "perimD",
	postD: "rimD",
	oreb: "reb",
	rimRun: "finish",
	cut: "finish",
	roll: "finish",
	helpD: "rimD",
};
export const familyOf = (k: NounKey): NounKey => FAMILY_HEAD[k] ?? k;
export const familyMembers = (head: NounKey): NounKey[] =>
	[head, ...(Object.keys(FAMILY_HEAD) as NounKey[])].filter(
		(k) => familyOf(k) === head,
	);
// Mid-range names the shooting family only with this lead over 3PT
export const MID_EDGE = 0.06;
// archfam: mid-range and offensive IQ lead his skills only with this edge (a mid-range lead within a few points of his
// 3PT is the same jumper; offensive IQ is mostly a flavor word)
export const LEAD_EDGE = 0.03;
// The word that names a family, from each member's standing
export const familyRep = (
	head: NounKey,
	pct: (k: NounKey) => number,
): NounKey => {
	if (head === "three") {
		return pct("mid") >= pct("three") + MID_EDGE ||
			pct("three") < coverBar("three")
			? "mid"
			: "three";
	}
	let rep: NounKey =
		head === "handle"
			? pct("creator") > pct("handle")
				? "creator"
				: "handle"
			: head === "perimD"
				? // (archetype review 2082: Ball Hawk only when steals lead perimeter D by STEAL_LEAD)
					pct("steal") >= pct("perimD") + STEAL_LEAD
					? "steal"
					: "perimD"
				: head;
	// (archskill: a reading-29 member names its family only with MID_EDGE over the word above, or when that word doesn't
	// clear its bar and the member does: "Glass Crasher" only for a player whose offensive rebounding clearly leads)
	for (const m of NEW_MEMBERS[head] ?? []) {
		if (
			pct(m) >= coverBar(m) &&
			(pct(m) >= pct(rep) + NEW_MEMBER_EDGE || pct(rep) < coverBar(rep))
		) {
			rep = m;
		}
	}
	return rep;
};
// archetype review 2082: steals name the perimeter-D family only with this lead over perimeter D
export const STEAL_LEAD = 0.1;
// archskill (reading 29): the new skills in an old family (they name it only with a clear lead, NEW_MEMBER_EDGE: familyRep)
export const NEW_MEMBER_EDGE = 0.15;
const NEW_MEMBERS: Partial<Record<NounKey, NounKey[]>> = {
	handle: ["secure"],
	perimD: ["switchD"],
	rimD: ["postD", "helpD"],
	reb: ["oreb"],
	finish: ["rimRun", "cut", "roll"],
};
// archskill: a new skill with a family of its own (foul drawing) leads his skills only with this edge (as mid-range and
// offensive IQ need LEAD_EDGE), so a skill read from ratings an old one also reads (foul drawing from finishing and free
// throws) doesn't crowd out the old one on a near tie
export const NEW_EDGE = 0.08;
// (every reading-29 skill)
export const NEW_NOUNS: ReadonlySet<NounKey> = new Set([
	"foulDraw",
	"cut",
	"helpD",
	"postD",
	"oreb",
	"length",
	"secure",
	"switchD",
	"rimRun",
	"roll",
	"transition",
	"motor",
	// archetype review 2082: touch reads ratings post scoring also reads
	"touch",
]);
// (the skills of reading 28: what the catalog's and the user's names count, "8 skills in the top 30%", read on)
// (archetype review 2082: never a tool or sub-skill)
export const OLD_NOUNS: readonly NounKey[] = NOUNS.filter(
	(n) =>
		!NEW_NOUNS.has(n) &&
		!(ATH_KEYS.has(n) && !["speed", "jump", "strength"].includes(n)),
);
export const NEW_OWN: ReadonlySet<NounKey> = new Set(["foulDraw", "touch"]);
export const leadEdgeOf = (k: NounKey) =>
	k === "mid" || k === "crafty" ? LEAD_EDGE : NEW_OWN.has(k) ? NEW_EDGE : 0;
// His basketball skills that clear their bar, best first, one per family (its naming word, at the family's standing);
// a near tie (STICK_TIE) goes to the families last season's label named
export const coverSkills = (
	scores: readonly CoverScore[],
	favored?: ReadonlySet<NounKey>,
): CoverScore[] => {
	const at = new Map(scores.map((s) => [s.key, s]));
	const pctOf = (k: NounKey) => at.get(k)?.pct ?? 0;
	const out: CoverScore[] = [];
	const seen = new Set<NounKey>();
	for (const s of scores) {
		if (ATH_KEYS.has(s.key) || s.pct < coverBar(s.key)) {
			continue;
		}
		const head = familyOf(s.key);
		if (seen.has(head)) {
			continue;
		}
		seen.add(head);
		const members = familyMembers(head)
			.map((k) => at.get(k))
			.filter((m): m is CoverScore => m !== undefined);
		const rep = at.get(familyRep(head, pctOf)) ?? s;
		out.push({
			...rep,
			pct: Math.max(...members.map((m) => m.pct)),
			league: Math.max(...members.map((m) => m.league)),
			group: Math.max(...members.map((m) => m.group)),
		});
	}
	const fav = (k: NounKey) =>
		familyMembers(familyOf(k)).some((m) => favored?.has(m));
	const sorted = out.sort(
		byCover(
			(s) =>
				s.pct -
				leadEdgeOf(s.key) +
				(fav(s.key) ? STICK_TIE : 0) +
				(SIM_FIRST.has(familyOf(s.key)) ? SIM_TIE : 0),
		),
	);
	// (archetype review 2082: foul drawing, the sim's weakest lever, never leads a name)
	if (sorted.length > 1 && sorted[0]!.key === "foulDraw") {
		sorted.splice(1, 0, sorted.shift()!);
	}
	return sorted;
};
// archetype review 2082: a small tie-break toward the skills the sim values most (3PT, finishing, perimeter and rim D)
export const SIM_TIE = 0.01;
export const SIM_FIRST: ReadonlySet<NounKey> = new Set([
	"three",
	"finish",
	"perimD",
	"rimD",
]);

export type CoverCtx = {
	// standing (lower of league and position) and league standing
	pct: (k: NounKey) => number;
	league: (k: NounKey) => number;
	// his basketball skills that may be named, best first, and how many of them are real skills (strongBar)
	skills: NounKey[];
	strong: NounKey[];
	// his athletic nouns at the lead bar, best first
	ath: NounKey[];
	traits?: Record<string, number>;
	eliteOvr: boolean;
	mobile: boolean;
	ovr: number;
	upside: boolean;
	// his age (archaudit 2059: the veteran words read it when traits are off)
	age?: number;
	crtPct?: number;
	// audit L1 2061: the base ratings, position and league tables the word tests read (baseWordProblems)
	r?: ArchetypeRatings;
	pos?: Pos;
	rq?: RatingQuantiles;
	// archetype review 2082: his ovr's league standing (2-Way's ovr bar), and the elite tier of each skill
	ovrPct?: number;
	eliteOf?: (k: NounKey) => boolean;
};
export const coverCtxOf = (x: NounInput): CoverCtx => {
	const scores = coverScores(x.r, x.pos, x.rq, x.ng, x.slack, x.traits);
	const pct = Object.fromEntries(scores.map((s) => [s.key, s.pct])) as Record<
		NounKey,
		number
	>;
	const league = Object.fromEntries(
		scores.map((s) => [s.key, s.league]),
	) as Record<NounKey, number>;
	const crt = sub(x.r, "crt");
	return {
		pct: (k) => pct[k],
		league: (k) => league[k],
		skills: coverSkills(scores, tieFavored(x)).map((s) => s.key),
		strong: coverSkills(scores, tieFavored(x))
			.filter((s) => s.pct >= strongBar(s.key))
			.map((s) => s.key),
		ath: scores
			.filter((s) => ATH_KEYS.has(s.key) && s.pct >= ATH_LEAD_BAR)
			.map((s) => s.key),
		...(x.traits ? { traits: x.traits } : {}),
		// (audit L1 2061: "elite" is an elite skill, not an elite ovr)
		eliteOvr: hasEliteSkill(pct, x.r, x.traits),
		mobile: mobile(x.r, x.rq),
		r: x.r,
		pos: x.pos,
		rq: x.rq,
		ovr: x.ovr ?? 99,
		upside: hasUpside(x),
		age: x.age,
		...(crt === undefined ? {} : { crtPct: pctOf("drb", crt, x.rq) }),
		...(x.ovr === undefined ? {} : { ovrPct: pctOf("ovr", x.ovr, x.rq) }),
		eliteOf: (k: NounKey) =>
			eliteSkillOk(k, pct[k] ?? 0, x.r, x.traits) &&
			(k !== "perimD" || mobile(x.r, x.rq)),
	};
};
// The rank of a skill among his best (Infinity when it doesn't clear): its family's rank (archfam), when the skill itself
// clears its bar
export const skillRank = (c: CoverCtx, n: NounKey): number => {
	const i = c.skills.indexOf(n);
	if (i >= 0) {
		return i;
	}
	if (ATH_KEYS.has(n) || c.pct(n) < coverBar(n)) {
		return Infinity;
	}
	const j = c.skills.findIndex((k) => familyOf(k) === familyOf(n));
	return j < 0 ? Infinity : j;
};
const WHY_NOUN: Record<NounKey, string> = {
	three: "3PT",
	mid: "mid-range",
	post: "post scoring",
	finish: "finishing",
	rimD: "rim protection",
	perimD: "perimeter D",
	steal: "steals",
	handle: "ball handling",
	creator: "shot creation",
	pass: "passing",
	reb: "rebounding",
	speed: "speed",
	jump: "leaping",
	strength: "strength",
	crafty: "offensive IQ",
	foulDraw: "foul drawing",
	cut: "off-ball cutting",
	helpD: "help defense",
	postD: "post defense",
	oreb: "offensive rebounding",
	length: "length",
	secure: "ball security",
	switchD: "switchability",
	rimRun: "rim running",
	roll: "screen and roll",
	transition: "transition",
	motor: "motor",
	touch: "touch (floaters, close shots)",
	pullUpJ: "the pull-up jumper",
	spotUpJ: "the catch-and-shoot jumper",
	range: "range",
	vision: "vision",
	accuracy: "passing accuracy",
	dreb: "defensive rebounding",
	blocks: "shot blocking",
	interiorD: "interior D",
	freeThrow: "free throws",
	veteran: "veteran know-how",
	burst: "straight-line speed",
	lateral: "lateral quickness",
	leap: "leaping",
	reach: "reach",
	size: "size",
};
// archcov: what a name promises, from its own skill list (every kind of name has one: a special name's skills, a noun
// name's front and end words, an honest name's skill, a defensive label's), so a name's promises never drift from what
// it is about: each skill clears (league and position) and is among his best TOP_N; an athletic noun is a modifier (the
// lead bar with no skill, else the word bar, and never alone next to a skill). Then the words that are no skill: trait
// words, elite words, development words, and the checks (a Gunner's jumper among the name's skills, 2-Way, Lockdown's
// mobility, a high flyer's finishing, Jack's breadth).
export const coverPromises = (
	name: string,
	list: readonly NounKey[],
	c: CoverCtx,
	// (archskill: a skill name given for his best skills against the league, cover.ts skillPick: only the words that are
	// no skill are checked)
	wordsOnly = false,
): string[] => {
	const out: string[] = [];
	const skillN = wordsOnly ? [] : list.filter((n) => !ATH_KEYS.has(n));
	const athN = wordsOnly ? [] : list.filter((n) => ATH_KEYS.has(n));
	for (const n of skillN) {
		const rank = skillRank(c, n);
		if (rank === Infinity) {
			out.push(
				`${WHY_NOUN[n]}: not in the top ${Math.round(100 * (1 - coverBar(n)))}% (league and position)`,
			);
		} else if (rank >= TOP_N) {
			out.push(`${WHY_NOUN[n]}: not one of his ${TOP_N} best`);
		}
	}
	const athBar = c.strong.length === 0 ? ATH_LEAD_BAR : ATH_WORD_BAR;
	for (const n of athN) {
		if (c.pct(n) < athBar) {
			out.push(
				`${WHY_NOUN[n]} (a modifier): not in the top ${Math.round(100 * (1 - athBar))}%`,
			);
		}
	}
	if (athN.length > 0 && skillN.length === 0 && c.strong.length > 0) {
		out.push(
			`names his athleticism only (his best: ${WHY_NOUN[c.strong[0]!]})`,
		);
	}
	const nctx: NameCtx = {
		cleared: new Set(c.strong),
		top3: new Set(c.skills.slice(0, 3)),
		pct: c.pct,
		...(c.crtPct === undefined ? {} : { crtPct: c.crtPct }),
		...(c.traits ? { traits: c.traits } : {}),
		eliteOvr: c.eliteOvr,
		mobile: c.mobile,
		ovr: c.ovr,
		upside: c.upside,
		age: c.age,
		...(c.eliteOf ? { eliteOf: c.eliteOf } : {}),
		list,
		name,
	};
	out.push(...baseWordProblems(name, c));
	for (const w of WORD_REQ) {
		if (!w.re.test(name) || "nouns" in w) {
			continue;
		}
		if ("any" in w) {
			if (!w.any.some((n) => list.includes(n))) {
				out.push(`${w.why}: none among the name's skills`);
			}
		} else if ("trait" in w) {
			if ((c.traits?.[w.trait] ?? -Infinity) < w.min) {
				out.push(`${w.why}: trait below ${w.min}`);
			}
		} else if (!w.check(nctx)) {
			out.push(`needs ${w.why}`);
		}
	}
	return out;
};
// The promises of a name with no list of its own, for reports: its skill words read as its list
export const wordNouns = (name: string): NounKey[] => {
	const out = new Set<NounKey>();
	for (const w of WORD_REQ) {
		if ("nouns" in w && w.re.test(name)) {
			for (const n of w.nouns) {
				out.add(n);
			}
		}
	}
	return [...out];
};
// The promises (in words) a name with this skill list makes, for the names CSV
export const listPromiseText = (
	name: string,
	list: readonly NounKey[],
): string[] => {
	const out: string[] = [];
	for (const n of list) {
		out.push(
			ATH_KEYS.has(n)
				? `${WHY_NOUN[n]} (a modifier) top ${Math.round(100 * (1 - ATH_WORD_BAR))}%, or top ${Math.round(100 * (1 - ATH_LEAD_BAR))}% with no skill`
				: `${WHY_NOUN[n]} top ${Math.round(100 * (1 - coverBar(n)))}% (league and position) and one of his ${TOP_N} best`,
		);
	}
	for (const w of WORD_REQ) {
		if (!w.re.test(name) || "nouns" in w) {
			continue;
		}
		out.push(
			"any" in w
				? `${w.why}: one of ${w.any.map((n) => WHY_NOUN[n]).join(", ")} among the name's skills`
				: "trait" in w
					? `trait ${w.trait} ${w.min}+`
					: w.why,
		);
	}
	return out;
};

// The nouns a name says (a build's, a composed name's), for reports: undefined when a word of it is no noun
const WORD_NOUNS: [RegExp, NounKey][] = [
	[/Speedy/, "speed"],
	[/Ball-Handling/, "handle"],
	[/Rim-Protecting/, "rimD"],
	[/Paint-Finishing/, "finish"],
	[/Mid-Range/, "mid"],
	[/Post-Scoring/, "post"],
	[/Shot-Creating/, "creator"],
	[/Lockdown/, "perimD"],
	[/Spot-Up/, "three"],
	[/Power-Finishing|Finesse/, "finish"],
	[/Close-Range|Floater/, "post"],
	[/Shifty|Steady/, "handle"],
	[/Shot-Blocking/, "rimD"],
	// (archskill, reading 29: the new skills' front words)
	[/Post-Defending/, "postD"],
	[/Foul-Drawing/, "foulDraw"],
	[/Backdoor/, "cut"],
	[/Help-Side/, "helpD"],
	[/Mistake-Free/, "secure"],
	[/Lob-Catching/, "rimRun"],
	[/Screen-and-Roll/, "roll"],
	[/\bTransition\b/, "transition"],
	[/High-Motor/, "motor"],
	[/Quick-Footed|Twitchy/, "speed"],
	[/\b(Driver|Glider)$/, "speed"],
	[/\bDriver$/, "handle"],
	[/\b(Point|Dimer|Facilitator|Wizard|Architect|Engine|General)$/, "pass"],
	[/\b(Spacer|Deadeye|Walking-Bucket)$/, "three"],
	[/\b(Acrobat|Artist|Attacker|Cutter)$/, "finish"],
	[/\bMaestro$/, "mid"],
	[/\bInterceptor$/, "steal"],
	[/\bProtector$/, "rimD"],
	[/Highlight-Reel/, "jump"],
];
// (trait words name no noun)
const TRAIT_WORD_RE =
	/\b(Clutch|Veteran|Screen-Setting|Off-Ball|Switchable)\b/g;
const DEFENSE_LABEL_NOUNS: [RegExp, NounKey[]][] = [
	[/Switch Defender/, ["perimD", "rimD"]],
	[/Point-of-Attack Pest/, ["perimD", "steal"]],
	[
		/Shot Blocker|Post Defender|Rim Protector|Swatting Guard|Shot Eraser/,
		["rimD"],
	],
	[
		/Perimeter Defender|On-Ball Stopper|Cerebral Defender|Lockdown Defender/,
		["perimD"],
	],
	[/Ball Hawk|Menace/, ["steal"]],
];
const CUSTOM_NAME_NOUNS = (): Record<string, NounKey[]> =>
	Object.fromEntries(
		CUSTOM_SPECIALS.flatMap((c) => {
			const role = ROLE_BY_KEY.get(c.key);
			return role
				? [
						...role.names.map((n) => [n, c.nouns] as const),
						...Object.values(role.byGroup ?? {}).map(
							(n) => [n, c.nouns] as const,
						),
					]
				: [];
		}),
	);
export const nounsOfName = (
	label: string,
): { nouns: NounKey[]; twoWay: boolean } | undefined => {
	const [name0, def] = label.split(" · ");
	const name = name0!;
	if (def) {
		const main = nounsOfName(name);
		const d = DEFENSE_LABEL_NOUNS.find(([re]) => re.test(def))?.[1] ?? [];
		return {
			nouns: [...new Set([...(main?.nouns ?? []), ...d])],
			twoWay: main?.twoWay ?? false,
		};
	}
	const custom = CUSTOM_NAME_NOUNS()[name];
	if (custom) {
		return { nouns: custom, twoWay: false };
	}
	// (archskill: a skill-noun name: its noun says its skill, its front words the others; a catalog build's name is read
	// by its words as before)
	const sn = ARCHETYPES.some((a) => a.name === name)
		? undefined
		: SKILL_NOUN_ROLES.filter(
				(k) => name === k.name || name.endsWith(` ${k.name}`),
			).sort((a, b) => b.name.length - a.name.length)[0];
	const snNoun = sn ? SKILL_ROLE_NOUN.get(sn.key) : undefined;
	if (sn && snNoun) {
		const front = name.slice(0, name.length - sn.name.length).trim();
		const rest = front ? nounsOfName(`${front} Guard`) : undefined;
		return {
			nouns: [...new Set([snNoun, ...(rest?.nouns ?? [])])],
			twoWay: rest?.twoWay ?? false,
		};
	}
	// (archfam: the user's own name with a 2-Way prefix)
	const custom2 = /^2-Way /.test(name)
		? CUSTOM_NAME_NOUNS()[name.slice("2-Way ".length)]
		: undefined;
	if (custom2) {
		return { nouns: custom2, twoWay: true };
	}
	const nick = NICKNAMES[name];
	if (nick) {
		return { nouns: nick, twoWay: false };
	}
	const set = new Set<NounKey>();
	let twoWay = false;
	const composed = /\b(Guard|Wing|Forward|Big|Bruiser|Enigma)$/.test(name);
	if (/Highlight-Reel/.test(name)) {
		set.add("finish");
	}
	let rest = name
		.replace(/\b(Guard|Wing|Forward|Big|Bruiser|Enigma)$/, "")
		.replace(TRAIT_WORD_RE, "")
		.trim();
	// (in a noun name, Pull-Up is his three)
	if (composed && /Pull-Up/.test(rest)) {
		set.add("three");
		rest = rest.replace("Pull-Up", "");
	}
	for (const [re, n] of WORD_NOUNS) {
		if (re.test(rest)) {
			set.add(n);
			rest = rest.replace(re, "");
		}
	}
	for (const c of conceptsOf(rest)) {
		const m = CONCEPT_NOUNS[c.key];
		if (m === "twoWay") {
			twoWay = true;
		} else if (m) {
			for (const n of m) {
				set.add(n);
			}
		}
	}
	return set.size > 0 || twoWay ? { nouns: [...set], twoWay } : undefined;
};

// ---- audit L1 2061: every word passes its own rating test, on the base rating it names ----
// (a skill at an elite tier: rating ELITE_VALUE+ and the ELITE_PCT standing, league and position)
export const eliteSkillOk = (
	k: NounKey,
	p: number,
	r: ArchetypeRatings,
	t?: Record<string, number>,
) => p >= ELITE_PCT && (NOUN_VALUE[k].value(r, t) ?? 0) >= ELITE_VALUE;
export const hasEliteSkill = (
	pct: Record<NounKey, number>,
	r: ArchetypeRatings,
	t?: Record<string, number>,
) =>
	NOUNS.some(
		(k) =>
			!ATH_KEYS.has(k) &&
			k !== "crafty" &&
			!NEW_NOUNS.has(k) &&
			eliteSkillOk(k, pct[k] ?? 0, r, t),
	);
// Finishing words read dunking (the rating they name), not the at-rim make with height in it; the reading-29 composites
// (rim running, roll, cutting) only add a word when this base test passes too
export const FINISH_WORDS_RE =
	/Finish|Finesse|Acrobatic|Dunk|Slash|Rim Runner|Rim-Running|Rim Running|Lob|\bRoll\b|Rolling|Roll-|-Roll|Backdoor|Cutter|Cutting|Rim Rocker|Rim-Rocking|Rim-Wreck|Highlight|High Flyer|And-One|Above-the-Rim|Rim Attacker|Downhill|Drive & Rise|Bulldozer|Vertical Spacer|Transition Weapon|Rim-Attacking/;
export const FINISH_BASE_MIN = 60;
export const FINISH_BASE_PCT = 0.65;
// (review 2050: the words that say he dunks or plays above the rim: they read dnk itself)
export const DUNK_WORDS_RE =
	/Dunk|Rim Rocker|Rim-Rocking|Rim-Wreck|Highlight|High Flyer|High-Flying|Above-the-Rim|\bLob\b|Vertical Spacer|Drive & Rise|Poster|Slam/;
// Scorer and creation end words need a handle and shot creation
export const CREATE_WORDS_RE =
	/Walking-Bucket|Bucket Getter|\bIso\b|Triple-Threat|Shot Creator|Shot-Creating|Shot Hunter|Off-Bounce/;
export const HANDLE_WORDS_RE =
	/Ball-Handling|Ball Handler|\bHandler\b|Shifty|Step-Back|Slash|\bEngine\b|Dribble/;
export const CREATE_PCT = 0.7;
// archetype review 2082: a handle word names his handle at the Role tier or better (the skill pick names a Role-tier
// handle "Ball Handler"), with the dribble rating itself at the league's HANDLE_DRB_PCT: no unchecked "Ball Handler"
export const HANDLE_PCT = 0.45;
export const HANDLE_DRB_PCT = 0.4;
export const RIM_BASE_PCT = 0.7;
// 2-Way by position: guards and wings need on-ball D (perimD: pdef, its sub, lateral quickness) at this standing; bigs rim
// protection or switchability
// (archetype review 2082: replaced by twoWayBy, 0.88 with a value floor; kept for the rim words on a wing)
export const TWO_WAY_POS_PCT = 0.75;
// archetype review 2082: a rim word on a wing names a real rim protector
export const WING_RIM_PCT = 0.8;
// Athletic adjectives: an absolute floor on the rating too
export const ATH_FLOOR = 80;
const ATH_WORDS: [RegExp, (r: ArchetypeRatings) => number, NounKey][] = [
	[/Blur|Speedy|Twitchy|\bJet\b|Burner/, (r) => r.spd, "speed"],
	[
		/High-Flying|High Flyer|Highlight|Aerial|Above-the-Rim/,
		(r) => Math.max(r.jmp, sub(r, "mxv") ?? 0),
		"leap",
	],
	[/Bruising|Bruiser/, (r) => r.stre, "strength"],
];
// review 2050: the words that say he moves (switch, roam, stop, hawk, cut, attack, run the floor)
export const MOBILITY_WORDS_RE =
	/Switch|Roaming|Roamer|Stopper|Attacker|Attacking|Ball Hawk|Ball-Hawk|Cutter|Cutting|Rim Runner|Rim-Running/;
export const MOBILITY_PCT = 0.4;
// review 2050: a steals word names a steals rating (the Steals sub, or diq without sub-ratings) of STEAL_WORD_MIN+, and a
// defensive word on a guard or wing a pdef of DEF_WORD_PDEF+ (the speed in the old values made Ball Hawks of Steals 46-66)
export const STEAL_WORDS_RE =
	/Ball Hawk|Ball-Hawk|Interceptor|Pick-Pocket|Pickpocket|Pest|Havoc|Defensive Playmaker/;
export const STEAL_WORD_MIN = 65;
export const PERIM_DEF_WORDS_RE =
	/Stopper|Lockdown|Perimeter Defender|Positional Defender|3 & D|3-and-D|Point-of-Attack|Defensive|Switchable|Switch-Defending|Switch Defender|1-through-4|Wing Warden|Perimeter Lock|Pest|Ball Hawk|Ball-Hawk|Interceptor/;
export const DEF_WORD_PDEF = 60;
// archetype review 2082: every word carries its premise, checked every season (a kept label too): the tool words test the
// tool, by his league standing in it. Point-of-Attack and Wing Stopper need lateral quickness at the 60th; the words that
// say he gets somewhere fast or high (Downhill, Cutter, Roll, Lob, Rim Runner, Rim Rocker, Vertical, Relocation, Movement)
// speed or leaping at the 50th; Pogo leaping at the 85th
export const TOOL_PREMISES: [RegExp, NounKey[], number, string][] = [
	[/Point-of-Attack|Wing Stopper/, ["lateral"], 0.6, "lateral quickness"],
	[
		/Downhill|Cutter|Cutting|Backdoor|\bRoll\b|Rolling|Roll Man|Screen-and-Roll|Lob|Rim Runner|Rim-Running|Rim Rocker|Rim-Rocking|Vertical|Relocation|Movement|Transition|Open-Court/,
		["speed", "leap"],
		0.5,
		"speed or leaping",
	],
	[/Pogo|Springy/, ["leap"], 0.85, "leaping"],
	// (steals in the sim follow quickness too: a Ball Hawk has the feet to jump a lane)
	[
		/Ball Hawk|Ball-Hawk|Interceptor|Pick-Pocket|Pickpocket/,
		["speed", "lateral"],
		0.4,
		"quickness",
	],
	// (review 2050: every mobility word re-tests its tool each season, mobility = the better of lateral quickness and
	// straight-line speed at the 40th: all four Veteran Stoppers had Lateral 1-31, two Switch Bigs Lateral 17 and 23)
	[MOBILITY_WORDS_RE, ["lateral", "burst"], MOBILITY_PCT, "mobility"],
];
// archetype review 2082: the tool premise of a rim word: shots are blocked in the sim by size and leaping as much as by the
// blocks rating (gateScale.ts blockingValue), so a rim word also needs the blocking composite at this league standing
export const RIM_TOOL_PCT = 0.6;
// (archetype review 2082: the stopper words need the perimeter-D rating itself above the middle, as 2-Way does)
const STOPPER_WORDS_RE =
	/Stopper|Lockdown|Perimeter Defender|Positional Defender|3 & D|3-and-D|Point-of-Attack/;
export const STOPPER_PDEF_PCT = 0.55;
export const baseWordProblems = (name: string, c: CoverCtx): string[] => {
	const r = c.r;
	if (!r) {
		return [];
	}
	const out: string[] = [];
	const lg = (k: string, v: number) => pctOf(k, v, c.rq);
	if (FINISH_WORDS_RE.test(name)) {
		// (review 2050: a finishing word reads the finishing skill, mean(dnk, Contact, Finesse), as the finishing value does;
		// only the dunking and leaping words read dnk itself. On dnk alone, 24 bigs and many guards whose best skill is
		// finishing through contact or with finesse got another family's name, or the unchecked "Ball Handler")
		const fin = DUNK_WORDS_RE.test(name)
			? r.dnk
			: Math.max(r.dnk, nounValue("finish", r) ?? r.dnk);
		if (fin < FINISH_BASE_MIN || lg("dnk", fin) < FINISH_BASE_PCT) {
			out.push(
				"finishing word: finishing (dnk for a dunking word) below 60 or the 65th percentile",
			);
		}
	}
	if (CREATE_WORDS_RE.test(name)) {
		if (c.pct("handle") < CREATE_PCT || c.pct("creator") < CREATE_PCT) {
			out.push("scorer/creation word: handle and shot creation below the 70th");
		}
	} else if (HANDLE_WORDS_RE.test(name)) {
		if (
			Math.max(c.pct("handle"), c.pct("creator")) < HANDLE_PCT ||
			lg("drb", Math.max(r.drb, sub(r, "hnd") ?? 0)) < HANDLE_DRB_PCT
		) {
			out.push("handle word: handle under the Role tier");
		}
	}
	if (RIM_WORDS_RE.test(name) || /\bAnchor\b/.test(name)) {
		const v = Math.max(r.idef ?? r.diq, sub(r, "blk") ?? 0);
		if (lg(r.idef !== undefined ? "idef" : "diq", v) < RIM_BASE_PCT) {
			out.push("rim word: interior D and blocks below the 70th");
		}
		if (lg("blkC", blockingValue(r)) < RIM_TOOL_PCT) {
			out.push(
				"rim word: the blocking tools (size, reach, leaping) below the 60th",
			);
		}
	}
	const group = c.pos ? groupOfPos(c.pos) : undefined;
	const pdefPct = lg(r.pdef !== undefined ? "pdef" : "diq", r.pdef ?? r.diq);
	if (/2-Way|Two-Way/.test(name)) {
		// (archetype review 2082: 2-Way by the numbers, by position; and on a guard or wing the pdef rating above the middle)
		// (and its tool premise: the feet on a guard or wing, lateral quickness at TWO_WAY_LAT_PCT; on a big the blocking tools,
		// the sim's blocking composite at RIM_TOOL_PCT: steals and blocks in the sim follow them)
		if (
			!twoWayBy(c.pct, r, group ?? "wing", c.ovrPct) ||
			(group !== "big" &&
				(pdefPct < 0.6 || c.league("lateral") < TWO_WAY_LAT_PCT)) ||
			(group === "big" && lg("blkC", blockingValue(r)) < RIM_TOOL_PCT)
		) {
			out.push(
				"2-Way: perimeter D (guards, wings) or rim D (bigs) at the 88th with 65+, an offensive skill at the 88th, ovr above the 60th",
			);
		}
	}
	// (a rim or interior word on a wing names a real rim protector: archetype review 2082, no more the 2-Way reading)
	if (
		group === "wing" &&
		(RIM_WORDS_RE.test(name) ||
			/Help-Side|Post-Defend|Post Defender|Post Stopper|Interior|Help Defender/.test(
				name,
			)) &&
		c.pct("rimD") < WING_RIM_PCT
	) {
		out.push("rim word on a wing: rim protection below the 80th");
	}
	if (STOPPER_WORDS_RE.test(name) && pdefPct < STOPPER_PDEF_PCT) {
		out.push("stopper word: the perimeter-D rating below the 55th");
	}
	// (review 2050: the ratings the defensive words name, not the standings speed carried)
	if (STEAL_WORDS_RE.test(name) && (sub(r, "stl") ?? r.diq) < STEAL_WORD_MIN) {
		out.push(`steals word: steals below ${STEAL_WORD_MIN}`);
	}
	if (
		group !== "big" &&
		PERIM_DEF_WORDS_RE.test(name) &&
		(r.pdef ?? r.diq) < DEF_WORD_PDEF
	) {
		out.push(`defensive word on a guard or wing: pdef below ${DEF_WORD_PDEF}`);
	}
	if (
		/Point-of-Attack|Wing Stopper/.test(name) &&
		c.pct("perimD") < STRONG_BAR
	) {
		out.push("stopper word: perimeter D below the 70th");
	}
	for (const [re, v, k] of ATH_WORDS) {
		if (re.test(name) && (v(r) < ATH_FLOOR || c.pct(k) < ATH_WORD_BAR)) {
			out.push(`athletic word: ${k} below ${ATH_FLOOR} or the 92nd`);
		}
	}
	for (const [re, ks, min, why] of TOOL_PREMISES) {
		if (re.test(name) && Math.max(...ks.map((k) => c.league(k))) < min) {
			out.push(`tool word: ${why} below the ${Math.round(100 * min)}th`);
		}
	}
	if (c.pos && !wordsFit(name, c.pos, c.traits)) {
		out.push("a word his position or traits rule out");
	}
	return out;
};
