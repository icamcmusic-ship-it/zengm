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

// Each word (by pattern), what it is about, and the ratings it reads. The first matching entries win, one line per idea.
const WORDS: [RegExp, string, Src[]][] = [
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
		/Mid-Range|Midrange|Three-Level|3-Level|Complete/,
		"Mid-range",
		[base("Mid", "fg"), subR("Pull-Up", "pul")],
	],
	[
		/Finish|Dunk|Slash|Rim Runner|Rim-Running|Lob|Roll|Cutter|Cutting|Backdoor|Rim Rocker|And-One|Above-the-Rim|Driver|Downhill|Bulldozer/,
		"Finishing",
		[base("Dunk", "dnk"), subR("Contact", "con"), subR("Finesse", "fns")],
	],
	[/Post/, "Post scoring", [base("Inside", "ins"), subR("Post Moves", "pst")]],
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
		/Rebound|Glass|Board/,
		"Rebounding",
		[
			base("Rebounding", "reb"),
			subR("Off. Reb", "orb"),
			subR("Def. Reb", "drd"),
		],
	],
	[
		/Rim-Protect|Rim Protector|Shot-Eras|Shot Eraser|Shot-Blocking|Paint Protector|Anchor|Backline|Pterodactyl/,
		"Rim protection",
		[base("Int. D", "idef"), subR("Blocks", "blk"), base("Height", "hgt")],
	],
	[
		/Ball Hawk|Ball-Hawking|Pick-Pocket|Interceptor/,
		"Steals",
		[subR("Steals", "stl"), base("Per. D", "pdef")],
	],
	[
		/2-Way|Two-Way|Defend|Defensive|Lockdown|Stopper|3 & D|3-and-D|Switch/,
		"Defense",
		[
			base("Per. D", "pdef"),
			subR("Perimeter D", "pdf"),
			subR("Lateral", "lat"),
		],
	],
	[
		/Speedy|Blur|Burner|Jet|Open-Court|Transition/,
		"Speed",
		[base("Speed", "spd")],
	],
	[
		/High-Flying|High Flyer|Aerial|Highlight|Vertical/,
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

export const labelEvidence = (
	name: string,
	r: ArchetypeRatings,
	opts: {
		// the league's rating tables (norms.nq); else the reference league's
		rq?: RatingQuantiles;
		// the traits the user can see (visible or revealed); a trait word with no visible trait gets no line
		traits?: Record<string, number>;
	} = {},
): string[] => {
	const rq = opts.rq ?? GATE_REF;
	const out: string[] = [];
	const seen = new Set<string>();
	for (const [re, idea, srcs] of WORDS) {
		const m = name.match(re);
		if (!m || seen.has(idea)) {
			continue;
		}
		seen.add(idea);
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
			out.push(`${m[0]}: ${parts.join(", ")}`);
		}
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
