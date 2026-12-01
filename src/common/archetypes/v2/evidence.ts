// audit L1 2061 (the user): the evidence behind each word of a label: the 2-3 ratings that word reads, with the rating's
// league percentile where the league has a table for it ("Pull-Up: OTD 3 96, Pull-Up 92"; "Finishing: Dunk 78 (91st
// pct)"). Read from the ratings the user sees (scouting fuzz applied by the caller) and the visible traits only, so
// nothing hidden is revealed. Shown in the label's popover and recorded with a "Doesn't fit" pick.
import type { ArchetypeRatings } from "../types.ts";
import { percentileIn, type RatingQuantiles } from "./gateScale.ts";
import { GATE_REF } from "./gateScale.data.ts";
import { SUB_INDEX } from "../../subRatings.ts";

type Src = {
	label: string;
	get: (r: ArchetypeRatings) => number | undefined;
	table?: string;
};
const base = (label: string, k: keyof ArchetypeRatings & string): Src => ({
	label,
	get: (r) => (typeof r[k] === "number" ? (r[k] as number) : undefined),
	table: k,
});
const subR = (label: string, k: string): Src => ({
	label,
	get: (r) => {
		const i = SUB_INDEX[k];
		const v = i === undefined ? undefined : r.sub?.[i];
		return typeof v === "number" && v > 0 ? v : undefined;
	},
});

// archetype review 2082: the evidence follows the label's skills, not only the words of the shown name: a pair name ("Paint
// Enforcer") reads the words of its full composed name, a catalog name its own skills, and a big's 2-Way cites rim protection.
const TWO_WAY_SRC: Record<"big" | "perim", Src[]> = {
	big: [
		subR("Blocks", "blk"),
		subR("Interior D", "idf"),
		base("Int. D", "idef"),
	],
	perim: [
		base("Per. D", "pdef"),
		subR("Perimeter D", "pdf"),
		subR("Steals", "stl"),
	],
};
// Each word (by pattern), what it is about, and the ratings it reads. The first matching entries win, one line per idea.
const WORDS: [RegExp, string, Src[]][] = [
	// (archetype review 2082: 2-Way by position group, replaced in labelEvidence)
	[/2-Way|Two-Way/, "Two-way", TWO_WAY_SRC.perim],
	[
		/Pull-Up|Off-Dribble|Off-Bounce/,
		"Pull-up shooting",
		[subR("OTD 3", "tod"), subR("Pull-Up", "pul"), base("3PT", "tp")],
	],
	[
		/Catch-and-Shoot|Spot-Up|Movement|Relocation|Catch & Shoot/,
		"Catch-and-shoot",
		[subR("C&S 3", "tcs"), subR("Spot-Up", "spu"), base("3PT", "tp")],
	],
	[/Limitless|Deep|Logo/, "Range", [subR("Range", "rng"), base("3PT", "tp")]],
	[
		/Sniper|Sharpshoot|Shooter|Shooting|Spacer|3PT|Stretch|3 & D|3-and-D|Gunner|Deadeye/,
		"Shooting",
		[base("3PT", "tp"), subR("Range", "rng"), base("Mid", "fg")],
	],
	[
		/Mid-Range|Midrange|Three-Level|3-Level|Complete|Elbow|Jump Shooter/,
		"Mid-range",
		[base("Mid", "fg"), subR("Pull-Up", "pul"), subR("Spot-Up", "spu")],
	],
	[
		/Floater|Touch|Close-Range|Hook-Shot/,
		"Touch",
		[subR("Floater", "flt"), subR("Close Shots", "cls"), base("Inside", "ins")],
	],
	[
		/Finish|Dunk|Slash|Rim Runner|Rim-Running|Lob|Roll|Cutter|Cutting|Backdoor|Rim Rocker|And-One|Above-the-Rim|Driver|Downhill|Bulldozer/,
		"Finishing",
		[base("Dunk", "dnk"), subR("Contact", "con"), subR("Finesse", "fns")],
	],
	[
		/Foul|And-One|Free-Throw/,
		"Foul drawing",
		[subR("Contact", "con"), base("Dunk", "dnk"), base("Free Throw", "ft")],
	],
	[
		/Post(?! Defender)|Back-to-Basket|Interior Force|Paint Scorer/,
		"Post scoring",
		[base("Inside", "ins"), subR("Post Moves", "pst")],
	],
	[
		/Iso|Shot Hunter|Shotmaker|Shot-Maker|Shot-Creat|Shot Creator|Shot-Making|Bucket|Triple-Threat|Ball-Handling|Handler|Shifty|Engine/,
		"Creation",
		[
			base("Dribble", "drb"),
			subR("Shot Creation", "crt"),
			subR("Handle", "hnd"),
		],
	],
	[
		/Pass|Playmak|Floor General|Table Setter|Connector|Hub|Point|Dimer|Visionary|Distributor/,
		"Passing",
		[base("Passing", "pss"), subR("Vision", "vis"), subR("Accuracy", "acc")],
	],
	[
		/Rebound|Glass|Board|Boxout|Paint Enforcer|Crasher/,
		"Rebounding",
		[
			base("Rebounding", "reb"),
			subR("Off. Reb", "orb"),
			subR("Def. Reb", "drd"),
		],
	],
	[
		/Rim-Protect|Rim Protector|Shot-Eras|Shot Eraser|Shot-Blocking|Shot Blocker|Paint Protector|Anchor|Backline|Pterodactyl|Post Defender|Interior Helper|Help Defender|Help-Side/,
		"Rim protection",
		[base("Int. D", "idef"), subR("Blocks", "blk"), subR("Interior D", "idf")],
	],
	[
		/Ball Hawk|Ball-Hawking|Pick-Pocket|Interceptor/,
		"Steals",
		[subR("Steals", "stl"), base("Per. D", "pdef")],
	],
	[
		/Defend|Defensive|Lockdown|Stopper|Point-of-Attack|3 & D|3-and-D|Switch/,
		"Defense",
		[
			base("Per. D", "pdef"),
			subR("Perimeter D", "pdf"),
			subR("Lateral", "lat"),
		],
	],
	[
		/Speedy|Blur|Burner|Jet|Open-Court|Transition|Downhill|Athletic|Raw Athlete/,
		"Speed",
		[base("Speed", "spd"), subR("Straight-Line", "sls")],
	],
	[
		/High-Flying|High Flyer|Aerial|Highlight|Vertical|Pogo|Lob/,
		"Leaping",
		[base("Jumping", "jmp"), subR("Max Vertical", "mxv")],
	],
	[/Bruis|Bully|Power|Strong/, "Strength", [base("Strength", "stre")]],
	[/Long|Length/, "Length", [base("Wingspan", "wng"), base("Height", "hgt")]],
];
const TRAITS: [RegExp, string, string][] = [
	[/Clutch|Closer|Ice-Cold/, "Clutch", "clutch"],
	[/Motor|Relentless|Demon/, "Motor", "motor"],
	[/Hustl|Energy|Spark Plug|Junkyard|Gritty/, "Hustle", "hustle"],
	[/Savvy|Veteran|Old Head/, "Veteran savvy", "veteranSavvy"],
	[/Iron|Durable/, "Durability", "durability"],
	[/Off-Ball/, "Off-ball", "offBall"],
	[/Screen|Rolling/, "Screening", "screen"],
	[/Versatile|Switchable/, "Versatility", "defensiveVersatility"],
];

const ordinal = (n: number) => {
	const s =
		n % 100 >= 11 && n % 100 <= 13
			? "th"
			: (({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ??
				"th");
	return `${n}${s}`;
};

// archetype review 2082: the line each skill of the label reads (a catalog name's skills, a pair name's two skills)
const NOUN_IDEA: Record<string, string> = {
	three: "Shooting",
	mid: "Mid-range",
	post: "Post scoring",
	touch: "Touch",
	finish: "Finishing",
	foulDraw: "Foul drawing",
	rimRun: "Finishing",
	cut: "Finishing",
	handle: "Creation",
	creator: "Creation",
	secure: "Creation",
	pass: "Passing",
	reb: "Rebounding",
	oreb: "Rebounding",
	rimD: "Rim protection",
	postD: "Rim protection",
	helpD: "Rim protection",
	steal: "Steals",
	perimD: "Defense",
	switchD: "Defense",
	speed: "Speed",
	jump: "Leaping",
	leap: "Leaping",
	strength: "Strength",
	length: "Length",
};
const IDEA_WORD: Record<string, string> = {
	Shooting: "Shooting",
	"Mid-range": "Mid-Range",
	"Post scoring": "Post",
	Touch: "Touch",
	Finishing: "Finishing",
	"Foul drawing": "Foul drawing",
	Creation: "Handle",
	Passing: "Passing",
	Rebounding: "Rebounding",
	"Rim protection": "Rim protection",
	Steals: "Steals",
	Defense: "Defense",
	Speed: "Speed",
	Leaping: "Leaping",
	Strength: "Strength",
	Length: "Length",
};
export const labelEvidence = (
	name: string,
	r: ArchetypeRatings,
	opts: {
		// the league's rating tables (norms.nq); else the reference league's
		rq?: RatingQuantiles;
		// the traits the user can see (visible or revealed); a trait word with no visible trait gets no line
		traits?: Record<string, number>;
		// archetype review 2082: his position group (a big's 2-Way cites rim protection), the full composed name behind a
		// shown pair name, and the label's own skills (a catalog name's)
		group?: "guard" | "wing" | "big";
		fullName?: string;
		nouns?: readonly string[];
	} = {},
): string[] => {
	const rq = opts.rq ?? GATE_REF;
	const out: string[] = [];
	const seen = new Set<string>();
	const words: [RegExp, string, Src[]][] = WORDS.map(([re, idea, srcs]) => [
		re,
		idea,
		idea === "Two-way"
			? opts.group === "big"
				? TWO_WAY_SRC.big
				: TWO_WAY_SRC.perim
			: srcs,
	]);
	const byIdea = new Map(words.map(([re, idea, srcs]) => [idea, { re, srcs }]));
	const lineOf = (word: string, srcs: Src[]) => {
		const parts: string[] = [];
		for (const s of srcs) {
			const v = s.get(r);
			if (v === undefined) {
				continue;
			}
			const q = s.table ? (rq as any)[s.table] : undefined;
			const pct = Array.isArray(q)
				? Math.round(100 * percentileIn(q, v))
				: undefined;
			parts.push(
				`${s.label} ${Math.round(v)}${pct !== undefined ? ` (${ordinal(Math.min(99, pct))} pct)` : ""}`,
			);
			if (parts.length >= 3) {
				break;
			}
		}
		if (parts.length > 0) {
			out.push(`${word}: ${parts.join(", ")}`);
		}
	};
	// (the shown name's words first, then the full name's, then the label's skills)
	for (const text of [name, opts.fullName]) {
		if (!text) {
			continue;
		}
		for (const [re, idea, srcs] of words) {
			const m = text.match(re);
			if (!m || seen.has(idea)) {
				continue;
			}
			seen.add(idea);
			lineOf(m[0], srcs);
		}
	}
	for (const n of opts.nouns ?? []) {
		const idea = NOUN_IDEA[n];
		const w = idea ? byIdea.get(idea) : undefined;
		if (!idea || !w || seen.has(idea)) {
			continue;
		}
		seen.add(idea);
		lineOf(IDEA_WORD[idea] ?? idea, w.srcs);
	}
	for (const [re, label, k] of TRAITS) {
		const m = name.match(re);
		const v = opts.traits?.[k];
		if (m && typeof v === "number") {
			out.push(`${m[0]}: ${label} trait ${Math.round(v)}`);
		}
	}
	return out;
};
