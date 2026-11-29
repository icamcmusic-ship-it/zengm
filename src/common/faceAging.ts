// Face aging (League Extras "Face Aging"): generated faces change with a player's age, once a season at the preseason.
//
// Everything here is a pure function of the player's "base" face fields (the face as generated, which stands for how he looks as
// a young adult), a per-player seed (pid) and his age, so it is deterministic and never touches Math.random or the game's random
// stream. Per-year draws are keyed by (pid, season), so the same player looks the same in every replay of a league.
//
// Only a few face fields change with age (see FaceAgingFields). The player keeps p.faceAging:
// - b: those fields as generated (or as the user last edited them), the input of every aging step
// - ba: his age when b was set by an edit (then aging only adds what happens after that age, and never restyles his beard)
// - h: per-season snapshots of the fields that changed that preseason, first entry complete, so a past season's face can be
//   rebuilt (faceForSeason) without storing whole faces
// - s: last season aged; e: face edited by the user (locked from aging unless a: "allow aging" ticked)
// - g: the generated fields once an edit has replaced b (Customize Player's "Reset to generated face")
// - gs: family seed (relatives share hair loss and greying genes)
import type { FaceConfig } from "facesjs";
import {
	facialHairTier,
	hairlineApplies,
	LIGHT_STUBBLE,
	SKIN_LIGHT,
	STYLE_CHANGES,
	styleEventsAt,
	type HairTexture,
	type StyleEventResult,
} from "./faceEvents.ts";
import { seededRandom, seededUniform } from "./faceSeed.ts";
import { replacementFacePartId } from "./faceRetired.ts";

export type FaceAgingFields = {
	// hair id, hair colour
	hi: string;
	hc: string;
	// hair behind the head (long hair, locs), cut once the hairline goes
	hb?: string;
	// facial hair id, facial hair colour (undefined: same as the hair)
	fh: string;
	bc?: string;
	// eye line, smile line (+ size), misc line (forehead)
	el: string;
	sl: string;
	ss: number;
	ml: string;
	// fatness, head shave (stubble shadow on a shaved head)
	ft: number;
	sh: string;
	// Accessories (headbands) and glasses (goggles, everyday glasses): style and life events. Undefined in faces aged before
	// they existed (filled in from the face at the next aging)
	ac?: string;
	gl?: string;
	// The face ideas (face.fork, common/faceExtras.ts), undefined in faces aged before them: skin details (space separated),
	// hairline recession stage, grey pattern amount, no beard shadow yet (1), old-age stage, ear hair (1), grey chin stripe (1)
	sk?: string;
	hr?: number;
	gt?: number;
	nf?: number;
	ag?: number;
	eh?: number;
	cs?: number;
};

export type FaceAging = {
	b: FaceAgingFields;
	ba?: number;
	h: Record<number, Partial<FaceAgingFields>>;
	s?: number;
	e?: 1;
	a?: 1;
	// The generated fields, kept when a user edit replaces b (for "Reset to generated face")
	g?: FaceAgingFields;
	// Sent by Customize Player's "Reset to generated face" (never stored)
	r?: 1;
	// Family seed (a father's or brother's seed): hair loss and greying run in the family (familyFaceGenes)
	gs?: number | string;
	// Style events from outside, by season (a style key): a star teammate's look after a title, or a change when too many
	// teammates share his style (worker/util/faceAging.ts)
	x?: Record<number, string>;
};

export type FaceAgingOptions = {
	speed: "subtle" | "normal" | "strong";
	hairLoss: boolean;
	graying: boolean;
	// Style and life events (common/faceEvents.ts): hairstyle and beard changes, headbands, goggles, glasses
	styleEvents?: boolean;
};

export const DEFAULT_FACE_AGING_OPTIONS: FaceAgingOptions = {
	speed: "normal",
	hairLoss: true,
	graying: true,
	styleEvents: true,
};

// The fork's extension of a stored face: a facial hair colour of its own (beards grey on their own schedule). Drawn by
// common/faceRender.ts; facesjs ignores the extra key.
export type ForkFaceExtra = {
	beard?: string;
	// Dyed / bleached hair: the hair (and hair behind the head) only, not the brows or beard
	hair?: string;
	// The face ideas (docs/face-ideas.md), drawn by common/faceExtras.ts. All optional; faces from before have none.
	// Second skin-detail layer: common/faceSkin.ts ids ("fork-skin-..."), drawn over the head
	skin?: string[];
	// Cheekbone and jaw width factors (about 0.93-1.07): the head outline warped
	shape?: [number, number];
	// Hairline shape, drawn over any style that shows a hairline, and its recession stage (1-3, face aging)
	hl?: "peak" | "round" | "straight" | "m" | "high";
	hr?: number;
	// Grey pattern and how far it has gone (0-1, face aging): temples first, or salt and pepper
	gp?: "temples" | "salt";
	gt?: number;
	// No beard shadow on the lower face (young players: facesjs' head shave without its lower-face part)
	nf?: 1;
	// Old age (1-3): ears and nose a little larger, brows thinning at the outer end, lobe creases; eh: ear hair (staff)
	ag?: number;
	eh?: 1;
	// Eyes set wider (+) or closer (-), px; one eye lower (px: + the right one, - the left one); ears set lower, px
	eyes?: number;
	ea?: number;
	ear?: number;
	// Neck width factor, shoulder slope (px), neck length (px): body and jersey warped alike
	build?: [number, number, number];
	// A grey stripe down the chin of the beard (face aging)
	cs?: 1;
};
export type FaceWithExtra = FaceConfig & { fork?: ForkFaceExtra };

// ---------------------------------------------------------------------------------------------------------------------
// Seeded random numbers (never Math.random): common/faceSeed.ts

export { facialHairTier, seededRandom, seededUniform };

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const round2 = (x: number) => Math.round(x * 100) / 100;

// ---------------------------------------------------------------------------------------------------------------------
// Colours

const parseHex = (color: string) => {
	const m = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color.trim());
	if (!m) {
		return undefined;
	}
	let hex = m[1]!;
	if (hex.length === 3) {
		hex = [...hex].map((ch) => ch + ch).join("");
	}
	const n = Number.parseInt(hex, 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const toHex = (rgb: readonly number[]) =>
	`#${rgb
		.map((x) =>
			Math.round(clamp(x, 0, 255))
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;

// Mix a hair colour toward grey/white (t 0 none ... 1 fully grey)
export const greyColor = (color: string, t: number) => {
	const rgb = parseHex(color);
	if (!rgb || t <= 0) {
		return color;
	}
	const grey = [198, 199, 202];
	return toHex(rgb.map((x, i) => x + (grey[i]! - x) * Math.min(1, t)));
};

// ---------------------------------------------------------------------------------------------------------------------
// Style families

// Hair loss stages after the player's own style: 1 light recession (or a widow's peak), 2 receding temples, 3 high hairline,
// 4 thinning crown, 5 horseshoe or a shaved head
export const HAIR_LOSS_IDS = {
	light: "fork-recede-light",
	peak: "fork-widows-peak",
	medium: "fork-recede-medium",
	strong: "fork-receding",
	crown: "fork-thinning-crown",
	horseshoe: "short-bald",
	shaved: "bald",
} as const;

const HAIR_LOSS_STAGE: Record<string, number> = {
	[HAIR_LOSS_IDS.light]: 1,
	[HAIR_LOSS_IDS.peak]: 1,
	[HAIR_LOSS_IDS.medium]: 2,
	[HAIR_LOSS_IDS.strong]: 3,
	[HAIR_LOSS_IDS.crown]: 4,
	[HAIR_LOSS_IDS.horseshoe]: 5,
	"fork-comb-over": 4,
	bald: 5,
};

// Already (almost) shaved: hair loss only shows as the head going bald in the end
const BUZZED = new Set([
	"short-fade",
	"short-fade-2",
	"fork-high-tight",
	"fork-buzz-leopard",
]);

export const hairLossStageOf = (id: string) => HAIR_LOSS_STAGE[id] ?? 0;

const isForeheadLine = (id: string) =>
	id.startsWith("forehead") || id === "fork-forehead-lines";

const EYE_LINES = ["line1", "line2", "line3", "line4", "line5", "line6"];
const SMILE_LINES = ["line1", "line2", "line3", "line4"];

// ---------------------------------------------------------------------------------------------------------------------
// Fields

export const extractAgingFields = (face: FaceConfig): FaceAgingFields => {
	const extra = (face as FaceWithExtra).fork;
	const fields: FaceAgingFields = {
		hi: replacementFacePartId("hair", face.hair.id),
		hc: face.hair.color,
		hb: face.hairBg?.id ?? "none",
		fh: face.facialHair.id,
		el: face.eyeLine.id,
		sl: face.smileLine.id,
		ss: face.smileLine.size,
		ml: face.miscLine.id,
		ac: face.accessories?.id ?? "none",
		gl: face.glasses?.id ?? "none",
		ft: face.fatness,
		sh: face.head.shave,
	};
	if (extra?.beard !== undefined) {
		fields.bc = extra.beard;
	}
	fields.sk = extra?.skin?.join(" ") ?? "";
	fields.hr = extra?.hr ?? 0;
	fields.gt = extra?.gt ?? 0;
	fields.nf = extra?.nf ?? 0;
	fields.ag = extra?.ag ?? 0;
	fields.eh = extra?.eh ?? 0;
	fields.cs = extra?.cs ?? 0;
	return fields;
};

// The face ideas' fields in face.fork: written when set, removed at their default (so a face without them has no keys)
const EXTRA_KEYS = ["hr", "gt", "nf", "ag", "eh", "cs"] as const;

export const applyAgingFields = <T extends FaceConfig>(
	face: T,
	fields: Partial<FaceAgingFields>,
): T => {
	const out = {
		...face,
		hair: { ...face.hair },
		facialHair: { ...face.facialHair },
		eyeLine: { ...face.eyeLine },
		smileLine: { ...face.smileLine },
		miscLine: { ...face.miscLine },
		head: { ...face.head },
	} as T & { fork?: ForkFaceExtra };
	if (fields.hi !== undefined) {
		out.hair.id = replacementFacePartId("hair", fields.hi);
	}
	if (fields.hb !== undefined) {
		out.hairBg = { ...face.hairBg, id: fields.hb };
	}
	if (fields.hc !== undefined) {
		out.hair.color = fields.hc;
	}
	if (fields.fh !== undefined) {
		out.facialHair.id = fields.fh;
	}
	if (fields.el !== undefined) {
		out.eyeLine.id = fields.el;
	}
	if (fields.sl !== undefined) {
		out.smileLine.id = fields.sl;
	}
	if (fields.ss !== undefined) {
		out.smileLine.size = fields.ss;
	}
	if (fields.ml !== undefined) {
		out.miscLine.id = fields.ml;
	}
	if (fields.ft !== undefined) {
		out.fatness = fields.ft;
	}
	if (fields.sh !== undefined) {
		out.head.shave = fields.sh;
	}
	if (fields.ac !== undefined) {
		out.accessories = { ...face.accessories, id: fields.ac };
	}
	if (fields.gl !== undefined) {
		out.glasses = { ...face.glasses, id: fields.gl };
	}
	const touchesFork =
		"bc" in fields ||
		fields.sk !== undefined ||
		EXTRA_KEYS.some((key) => fields[key] !== undefined);
	if (touchesFork) {
		const fork: ForkFaceExtra = { ...out.fork };
		if ("bc" in fields) {
			if (fields.bc === undefined || fields.bc === fields.hc) {
				delete fork.beard;
			} else {
				fork.beard = fields.bc;
			}
		}
		if (fields.sk !== undefined) {
			if (fields.sk === "") {
				delete fork.skin;
			} else {
				fork.skin = fields.sk.split(" ");
			}
		}
		for (const key of EXTRA_KEYS) {
			const value = fields[key];
			if (value === undefined) {
				continue;
			}
			if (value === 0) {
				delete fork[key];
			} else {
				(fork as any)[key] = value;
			}
		}
		if (Object.keys(fork).length > 0) {
			out.fork = fork;
		} else {
			delete out.fork;
		}
	}
	return out;
};

const FIELD_KEYS: (keyof FaceAgingFields)[] = [
	"hi",
	"hc",
	"hb",
	"fh",
	"bc",
	"el",
	"sl",
	"ss",
	"ml",
	"ft",
	"sh",
	"ac",
	"gl",
	"sk",
	"hr",
	"gt",
	"nf",
	"ag",
	"eh",
	"cs",
];

// Defaults of the face ideas' fields, for bases and snapshots stored before them
export const EXTRA_FIELD_DEFAULTS = {
	sk: "",
	hr: 0,
	gt: 0,
	nf: 0,
	ag: 0,
	eh: 0,
	cs: 0,
} as const;

export const diffAgingFields = (
	before: FaceAgingFields,
	after: FaceAgingFields,
): Partial<FaceAgingFields> => {
	const diff: Partial<FaceAgingFields> = {};
	for (const key of FIELD_KEYS) {
		if (before[key] !== after[key]) {
			(diff as any)[key] = after[key];
		}
	}
	// bc undefined means "same as the hair": keep the key so applying the diff clears it
	if (before.bc !== after.bc && after.bc === undefined) {
		diff.bc = undefined;
	}
	return diff;
};

// ---------------------------------------------------------------------------------------------------------------------
// Per-player tendencies, from the seed alone

export type FaceGenes = {
	// Hair loss: tendency (0 keeps his hair), onset age, ends shaved (else horseshoe), widow's peak first, shaves once it thins
	hairLoss: number;
	hairLossOnset: number;
	shaveFinal: boolean;
	widowsPeak: boolean;
	// Greying: start age, years from first grey to mostly grey, beard greys this many years earlier
	greyStart: number;
	greySpan: number;
	beardLead: number;
	// Lines: years added to the usual onsets
	linesShift: number;
	eyeLine: string;
	smileLine: string;
	forehead: string;
	// Facial hair: how much he likes a beard (0..1); fills out (fatness) with age
	beardy: number;
	fatGain: number;
	// Skin with age (the face ideas): draws for sun spots, eye bags, frown lines, jowls, rosacea, acne marks, vitiligo
	// spreading, scars that last, ear hair, the grey chin stripe and the age his beard shadow shows from
	skin: {
		sun: number;
		bags: number;
		frown: number;
		jowls: number;
		rosacea: number;
		acneMarks: number;
		vitiligo: number;
		scar: number;
		earHair: number;
		chinStripe: number;
		shadowAge: number;
	};
};

export const faceGenes = (seed: number | string): FaceGenes => {
	const r = seededRandom("faceGenes", seed);
	const u1 = r();
	// About 40% keep a full head of hair, the rest lose some, a few a lot
	const hairLoss = u1 < 0.4 ? 0 : (u1 - 0.4) / 0.6;
	return {
		hairLoss,
		hairLossOnset: 26 + Math.floor(r() * 10),
		shaveFinal: r() < 0.6,
		widowsPeak: r() < 0.3,
		greyStart: 32 + Math.floor(r() * 12),
		greySpan: 16 + Math.floor(r() * 14),
		beardLead: Math.floor(r() * 5),
		linesShift: Math.floor(r() * 7) - 2,
		eyeLine: EYE_LINES[Math.floor(r() * EYE_LINES.length)]!,
		smileLine: SMILE_LINES[Math.floor(r() * SMILE_LINES.length)]!,
		forehead: ["forehead1", "forehead2", "forehead3", "forehead4"][
			Math.floor(r() * 4)
		]!,
		beardy: r(),
		fatGain: r(),
		skin: skinGenes(seed),
	};
};

// Drawn from their own stream, so the older genes are exactly as before
const skinGenes = (seed: number | string): FaceGenes["skin"] => {
	const r = seededRandom("faceGenesSkin", seed);
	return {
		sun: r(),
		bags: r(),
		frown: r(),
		jowls: r(),
		rosacea: r(),
		acneMarks: r(),
		vitiligo: r(),
		scar: r(),
		earHair: r(),
		chinStripe: r(),
		shadowAge: 24 + Math.floor(r() * 5),
	};
};

// With a family seed (faceAging.gs: a father's or brother's seed, shared down the family), hair loss and greying run in the
// family: 70% of the time each takes after the family's genes (faceGenes of the family seed, so the relative it came from has
// exactly them), within a couple of years of its onsets; the rest of his genes are his own
export const FAMILY_INHERIT = 0.7;
export const familyFaceGenes = (
	seed: number | string,
	family?: number | string,
): FaceGenes => {
	const own = faceGenes(seed);
	if (family === undefined || family === seed) {
		return own;
	}
	const fam = faceGenes(family);
	const r = seededRandom("faceGenesFamily", seed, family);
	const hairDraw = r();
	const hairShift = Math.floor(r() * 5) - 2;
	const greyDraw = r();
	const greyShift = Math.floor(r() * 5) - 2;
	const out = { ...own };
	if (hairDraw < FAMILY_INHERIT) {
		out.hairLoss = fam.hairLoss;
		out.hairLossOnset = clamp(fam.hairLossOnset + hairShift, 26, 35);
		out.widowsPeak = fam.widowsPeak;
	}
	if (greyDraw < FAMILY_INHERIT) {
		out.greyStart = clamp(fam.greyStart + greyShift, 32, 43);
		out.greySpan = fam.greySpan;
	}
	return out;
};

const speedFactor = (speed: FaceAgingOptions["speed"]) =>
	speed === "subtle" ? 0.6 : speed === "strong" ? 1.5 : 1;

// ---------------------------------------------------------------------------------------------------------------------
// The aging step

export type AgeContext = {
	seed: number | string;
	// faceAging.gs: hair loss and greying genes shared with his family
	familySeed?: number | string;
	age: number;
	// Birth year, for the per-season draws (season = born + age)
	born: number;
	// Age when the base was set by a user edit (aging only adds what happens after it, and keeps his beard style)
	baseAge?: number;
	// Career minutes, so heavy-minute players line sooner
	minutes?: number;
	// Weight in pounds, heavier players fill out a little more
	weight?: number;
	// Staff (coaches, GMs): adults with their own styles, no rookie look
	staff?: boolean;
	// Style and life events: his hair texture, the season he retired, seasons with an eye injury
	texture?: HairTexture;
	retiredYear?: number;
	eyeInjurySeasons?: readonly number[];
	// The face ideas: his skin colour (sun spots, rosacea), hairline shape and grey pattern (face.fork, new faces only),
	// seasons with heavy minutes or a long injury (under-eye darkness the
	// season after), facial injuries (scars), outside style events (p.faceAging.x)
	skin?: string;
	hairline?: string;
	greyPattern?: "temples" | "salt";
	heavySeasons?: readonly number[];
	facialInjuries?: readonly { season: number; type: string }[];
	external?: Readonly<Record<number, string>>;
};

// Number of hair loss steps by an age (each year after the onset, a seeded draw)
const hairLossSteps = (
	genes: FaceGenes,
	ctx: AgeContext,
	age: number,
	factor: number,
) => {
	if (genes.hairLoss <= 0) {
		return 0;
	}
	const p = clamp(genes.hairLoss * 0.42 * factor, 0, 0.9);
	let steps = 0;
	for (let a = genes.hairLossOnset; a <= age; a++) {
		if (seededUniform("hairLoss", ctx.seed, ctx.born + a) < p) {
			steps += 1;
		}
	}
	return Math.min(5, steps);
};

// First age his hairline moves (Infinity: it never does)
const firstHairLossAge = (
	genes: FaceGenes,
	ctx: AgeContext,
	factor: number,
) => {
	if (genes.hairLoss <= 0) {
		return Infinity;
	}
	const p = clamp(genes.hairLoss * 0.42 * factor, 0, 0.9);
	for (let a = genes.hairLossOnset; a <= 90; a++) {
		if (seededUniform("hairLoss", ctx.seed, ctx.born + a) < p) {
			return a;
		}
	}
	return Infinity;
};

const greyAt = (genes: FaceGenes, age: number, factor: number, lead = 0) =>
	clamp(((age - (genes.greyStart - lead)) / genes.greySpan) * factor, 0, 0.92);

// How deep a kind of line is at an age: 0 none, 1, 2, 3
const lineLevel = (age: number, onset: number, factor: number) => {
	if (age < onset) {
		return 0;
	}
	const years = (age - onset) * factor;
	return years >= 12 ? 3 : years >= 6 ? 2 : 1;
};

const hairLossId = (
	base: string,
	stage: number,
	genes: FaceGenes,
): { id: string; shaved: boolean } => {
	const baseStage = hairLossStageOf(base);
	if (stage <= baseStage || stage <= 0) {
		return { id: base, shaved: false };
	}
	if (BUZZED.has(base) || base === "bald") {
		return stage >= 3
			? { id: HAIR_LOSS_IDS.shaved, shaved: true }
			: { id: base, shaved: false };
	}
	// Once it's clearly going, some men shave it all off
	if (genes.shaveFinal && stage >= 4) {
		return { id: HAIR_LOSS_IDS.shaved, shaved: true };
	}
	switch (stage) {
		case 1:
			return {
				id: genes.widowsPeak ? HAIR_LOSS_IDS.peak : HAIR_LOSS_IDS.light,
				shaved: false,
			};
		case 2:
			return { id: HAIR_LOSS_IDS.medium, shaved: false };
		case 3:
			return { id: HAIR_LOSS_IDS.strong, shaved: false };
		case 4:
			return { id: HAIR_LOSS_IDS.crown, shaved: false };
		default:
			return genes.shaveFinal
				? { id: HAIR_LOSS_IDS.shaved, shaved: true }
				: { id: HAIR_LOSS_IDS.horseshoe, shaved: false };
	}
};

// His facial hair at an age, from the style he was generated with (his adult preference). Changes are sticky: a style lasts
// until the next change, so a face doesn't flip back and forth from one season to the next.
const facialHairAt = (
	base: string,
	genes: FaceGenes,
	ctx: AgeContext,
	age: number,
) => {
	if (ctx.staff) {
		return base;
	}
	const tier = facialHairTier(base);

	// Youth: clean, a patchy teenage mustache (17-21) or patchy stubble (one look for his teens), until his own style grows in
	// somewhere from 20 to 25. A beard shadow (stubble over the jaw, chin and upper lip) is a grown-in look: not before his
	// late 20s (youthfulBeard, below)
	const growAge = 20 + Math.floor(seededUniform("fhGrowAge", ctx.seed) * 6);
	if (age < growAge) {
		const u = seededUniform("fhYoung", ctx.seed);
		if (age <= 20 || tier === 0) {
			return u < 0.66
				? "none"
				: tier === 0 || age > 21
					? "none"
					: u < 0.84
						? TEEN_MUSTACHE
						: "fork-patchy-stubble";
		}
		// Growing in: a lighter version of his style
		return tier >= 3
			? "fork-patchy-stubble"
			: u < 0.5
				? "none"
				: "fork-chin-stubble";
	}

	// Adult: his own style, now and then a change of about the same fullness, every few years at most
	let style = base;
	let styleTier = tier;
	let vetDone = false;
	for (let a = growAge + 3; a <= age; a += 3) {
		const u = seededUniform("fhChange", ctx.seed, a);
		if (!vetDone && a >= 31) {
			vetDone = true;
			// Veterans: some grow it fuller, some go clean shaven
			const v = seededUniform("fhVet", ctx.seed);
			if (styleTier >= 2 && v < 0.3 * (0.4 + genes.beardy)) {
				const list = STYLE_CHANGES[4]!;
				style =
					list[Math.floor(seededUniform("fhVetPick", ctx.seed) * list.length)]!;
				styleTier = 4;
				continue;
			}
			if (styleTier >= 1 && v > 0.9) {
				style = "none";
				styleTier = 0;
				continue;
			}
		}
		if (u < 0.12) {
			if (styleTier === 0) {
				if (genes.beardy > 0.75) {
					style = LIGHT_STUBBLE;
					styleTier = 1;
				}
				continue;
			}
			const t = clamp(
				styleTier + (seededUniform("fhDir", ctx.seed, a) < 0.6 ? 0 : 1),
				1,
				4,
			);
			const list = STYLE_CHANGES[t]!;
			style =
				list[Math.floor(seededUniform("fhPick", ctx.seed, a) * list.length)]!;
			styleTier = t;
		}
	}
	return style;
};

// A head shave value that draws something (facesjs' rgba(0,0,0,x), x > 0)
const hasShave = (sh: string | undefined) =>
	sh !== undefined && sh !== "" && !/,\s*0\)$/.test(sh);

// A patchy teenage mustache, 17-21 only
export const TEEN_MUSTACHE = "fork-teen-stache";
// Beard shadows (stubble over the jaw, chin and upper lip): grown-in looks
const SHADOWS = new Set([
	"fork-stubble",
	"fork-heavy-stubble",
	"fork-stache-scruff",
]);

// A beard shadow before his own shadow age (24-28) is drawn lighter: patchy stubble, or stubble on the chin only
export const youthfulBeard = (fh: string, age: number, shadowAge: number) =>
	SHADOWS.has(fh) && age < shadowAge
		? age <= 22
			? "fork-patchy-stubble"
			: "fork-chin-stubble"
		: fh === TEEN_MUSTACHE && age > 21
			? "none"
			: fh;

// Skin details face aging hands out and takes back (common/faceSkin.ts); others in his list are his own (freckles, moles,
// face shape, vitiligo) and stay
const AGED_SKIN = new Set(
	[
		"sun-spots",
		"liver-spots",
		"eye-bags",
		"frown-lines",
		"nasolabial",
		"jowls",
		"marionette",
		"rosacea",
		"acne-marks",
		"under-eye-dark",
	].map((id) => `fork-skin-${id}`),
);
// Scars from facial injuries: which one, by injury (a lasting scar about half the time)
const INJURY_SCARS: Record<string, readonly string[]> = {
	"Facial Laceration": ["fork-skin-scar-brow", "fork-skin-scar-cheek"],
	"Fractured Jaw": ["fork-skin-scar-chin"],
	"Lacerated Eyelid": ["fork-skin-scar-brow"],
	"Skate to Face": ["fork-skin-scar-cheek", "fork-skin-scar-chin"],
};
export const SCAR_CHANCE = 0.5;

export const SKIN_STAGE_YEARS = 6;
// -1 before his mid 30s, then 0, 1, 2, ... every SKIN_STAGE_YEARS
export const skinStage = (age: number, genes: FaceGenes, factor: number) => {
	const years =
		(age - (34 + genes.linesShift + Math.floor(genes.skin.bags * 4))) * factor;
	return years < 0 ? -1 : Math.floor(years / SKIN_STAGE_YEARS);
};

// His skin details at an age: his own (as generated) plus what the years, his playing load and his injuries add
const skinAt = (
	base: FaceAgingFields,
	genes: FaceGenes,
	ctx: AgeContext,
	age: number,
	fatness: number,
	factor: number,
) => {
	const own = (base.sk ?? "")
		.split(" ")
		.filter((id) => id !== "" && !AGED_SKIN.has(id));
	const add: string[] = [];
	const g = genes.skin;
	const light = ctx.skin !== undefined && SKIN_LIGHT.includes(ctx.skin);
	// Skin ages in steps of SKIN_STAGE_YEARS from his mid 30s (a few years sooner or later per player, sooner at a stronger
	// speed), so the details of a stage come together (fewer face changes, and fewer snapshots for retired players)
	const stage = skinStage(age, genes, factor);
	if (stage >= 0) {
		add.push("fork-skin-eye-bags");
		if (g.frown < 0.45) {
			add.push("fork-skin-frown-lines");
		}
	}
	// Sun spots on light skin, later liver spots (any skin, about half)
	if (g.sun < 0.55 && stage >= 4) {
		add.push("fork-skin-liver-spots");
	} else if (light && g.sun < 0.55 && stage >= 1) {
		add.push("fork-skin-sun-spots");
	}
	if (stage >= 2) {
		add.push("fork-skin-nasolabial");
		// Rosacea: some light-skinned men
		if (light && g.rosacea < 0.15) {
			add.push("fork-skin-rosacea");
		}
	}
	if (stage >= 3 || (stage >= 2 && fatness > 0.6)) {
		add.push("fork-skin-jowls");
	}
	if (stage >= 4) {
		add.push("fork-skin-marionette");
	}
	// Acne marks once a teenager's acne clears (about 40%)
	if (base.ml === "fork-acne" && g.acneMarks < 0.4 && age >= 22) {
		add.push("fork-skin-acne-marks");
	}
	// Under-eye darkness the season after heavy minutes or a long injury
	if (ctx.heavySeasons?.includes(ctx.born + age - 1)) {
		add.push("fork-skin-under-eye-dark");
	}
	// Vitiligo spreads slowly (from round the eyes to round the mouth)
	if (
		own.includes("fork-skin-vitiligo-eyes") &&
		g.vitiligo < 0.4 &&
		age >= 30 + Math.floor(g.vitiligo * 25)
	) {
		add.push("fork-skin-vitiligo-mouth");
	}
	// Scars from facial injuries, for good, from the season after
	for (const injury of ctx.facialInjuries ?? []) {
		const scars = INJURY_SCARS[injury.type];
		if (!scars || injury.season >= ctx.born + age) {
			continue;
		}
		const u = seededUniform("faceScar", ctx.seed, injury.season, injury.type);
		if (u < SCAR_CHANCE) {
			add.push(scars[Math.floor((u / SCAR_CHANCE) * scars.length)]!);
		}
	}
	// A double chin on a heavy face from the mid 30s
	if (fatness >= 0.8 && stage >= 0 && !own.includes("fork-skin-double-chin")) {
		add.push("fork-skin-double-chin");
	}
	return [...new Set([...own, ...add])].join(" ");
};

/**
 * The aging fields of a face at an age. base: the fields as generated (or as last edited, then ctx.baseAge is set).
 */
export const agedFields = (
	storedBase: FaceAgingFields,
	ctx: AgeContext,
	options: FaceAgingOptions = DEFAULT_FACE_AGING_OPTIONS,
): FaceAgingFields => {
	// A base stored before a part was retired (faceRetired.ts) ages from its replacement
	const base: FaceAgingFields = {
		...storedBase,
		hi: replacementFacePartId("hair", storedBase.hi),
	};
	const genes = familyFaceGenes(ctx.seed, ctx.familySeed);
	const factor = speedFactor(options.speed);
	const age = ctx.age;
	const edited = ctx.baseAge !== undefined;
	const from = ctx.baseAge ?? 0;
	const out: FaceAgingFields = { ...EXTRA_FIELD_DEFAULTS, ...base };
	const shaveShadow = () =>
		`rgba(0,0,0,${round2(0.08 + 0.1 * seededUniform("shave", ctx.seed))})`;

	// 0. Style and life events (a generated face only: an edited face's style is the user's choice). They change the style
	// his hairline then works on, so a thinning player's new style is cut back like his old one.
	let styled: { hi: string; hb?: string } = base;
	let events: StyleEventResult | undefined;
	if (options.styleEvents && !edited) {
		events = styleEventsAt({
			seed: ctx.seed,
			born: ctx.born,
			age,
			hi: base.hi,
			hb: base.hb,
			beardAt: (a) => facialHairAt(base.fh, genes, ctx, a),
			ac: base.ac,
			gl: base.gl,
			texture: ctx.texture ?? "straight",
			thinningAge: options.hairLoss
				? firstHairLossAge(genes, ctx, factor)
				: Infinity,
			retiredYear: ctx.retiredYear,
			staff: ctx.staff,
			eyeInjurySeasons: ctx.eyeInjurySeasons,
			external: ctx.external,
		});
		styled = { hi: events.hi, hb: events.hb };
		out.hi = events.hi;
		if (base.hb !== undefined || events.hb !== "none") {
			out.hb = events.hb;
		}
		if (events.shaved) {
			out.sh = shaveShadow();
		}
		if (events.ac !== undefined) {
			out.ac = events.ac;
		}
		if (events.gl !== undefined) {
			out.gl = events.gl;
		}
	}

	// 1. Hairline: steps since the base (all of them for a generated face)
	if (options.hairLoss) {
		const steps =
			hairLossSteps(genes, ctx, age, factor) -
			(edited ? hairLossSteps(genes, ctx, from, factor) : 0);
		const stage = Math.min(5, hairLossStageOf(styled.hi) + Math.max(0, steps));
		// New faces have a hairline of their own (face.fork.hl): it recedes over his style for the first three stages, so the
		// style stays (common/faceExtras.ts); a thinning crown and after still swap the style. A buzz goes bald at stage 3.
		const layered =
			ctx.hairline !== undefined &&
			hairlineApplies(styled.hi) &&
			hairLossStageOf(styled.hi) === 0 &&
			(stage <= 2 || (stage === 3 && !BUZZED.has(styled.hi)));
		const { id, shaved } = layered
			? { id: styled.hi, shaved: false }
			: hairLossId(styled.hi, stage, genes);
		out.hr = layered ? stage : 0;
		out.hi = id;
		if (id !== styled.hi && out.hb !== undefined) {
			out.hb = "none";
		}
		if (shaved && id !== styled.hi) {
			// A shaved head shows a little stubble shadow
			out.sh = shaveShadow();
		}
	}

	// Retired players: a little greyer and fuller with every year away from the game
	const retiredYears =
		ctx.retiredYear !== undefined && !ctx.staff
			? Math.max(0, ctx.born + age - ctx.retiredYear)
			: 0;

	// 2. Greying, hair and beard on their own schedules
	if (options.graying) {
		const t =
			greyAt(genes, age, factor) - (edited ? greyAt(genes, from, factor) : 0);
		const tb =
			greyAt(genes, age, factor, genes.beardLead) -
			(edited ? greyAt(genes, from, factor, genes.beardLead) : 0);
		const baseBeard = base.bc ?? base.hc;
		const extra = Math.min(0.15, retiredYears * 0.01);
		// New faces grey in a pattern (face.fork.gp): temples first, or salt and pepper, before it all goes grey
		const total = t + extra;
		// The pattern fades out once the rest has caught up (all grey)
		const fadeOut = 1 - clamp((total - 0.6) / 0.3, 0, 1);
		if (ctx.greyPattern === "temples") {
			out.hc = greyColor(base.hc, Math.max(0, (total - 0.3) * 1.45));
			out.gt = round2(clamp(total * 3, 0, 1) * fadeOut);
		} else if (ctx.greyPattern === "salt") {
			out.hc = greyColor(base.hc, Math.max(0, (total - 0.18) * 1.25));
			out.gt = round2(clamp(total * 2.2, 0, 1) * fadeOut);
		} else {
			out.hc = greyColor(base.hc, total);
		}
		// Some beards grey in a stripe down the chin first
		out.cs =
			genes.skin.chinStripe < 0.25 && tb + extra >= 0.06 && tb + extra < 0.55
				? 1
				: 0;
		const beard = greyColor(baseBeard, tb + extra);
		out.bc = beard === out.hc ? undefined : beard;
	}

	// 3. Lines: smile lines, then crow's feet, then the forehead, sooner with heavy minutes
	const wear = clamp((ctx.minutes ?? 0) / 12000, 0, 3);
	const shift = genes.linesShift - wear - (factor - 1) * 4;
	const smile = lineLevel(age, 28 + shift, factor);
	const eye = lineLevel(age, 31 + shift, factor);
	const forehead = lineLevel(age, 33 + shift, factor);
	if (!edited || base.sl === "none") {
		out.sl =
			smile === 0
				? "none"
				: smile === 3
					? "fork-smile-deep"
					: base.sl !== "none" && !base.sl.startsWith("fork-")
						? base.sl
						: genes.smileLine;
		out.ss =
			smile === 0
				? base.ss
				: round2(clamp(0.5 + 0.3 * smile + 0.2 * (base.ss - 1), 0.4, 1.8));
	}
	if (!edited || base.el === "none") {
		out.el =
			eye === 0
				? "none"
				: eye === 3
					? "fork-crows-feet"
					: base.el !== "none" && !base.el.startsWith("fork-")
						? base.el
						: genes.eyeLine;
	}
	// Teen acne (faceStyles.ts) clears up after 21
	const acne = base.ml === "fork-acne";
	if (base.ml === "none" || isForeheadLine(base.ml) || (acne && !edited)) {
		if (!edited || base.ml === "none") {
			out.ml =
				forehead === 0
					? acne && age <= 21
						? "fork-acne"
						: "none"
					: forehead === 3
						? "fork-forehead-lines"
						: forehead === 2
							? "forehead5"
							: genes.forehead;
		}
	}

	// 4. Fullness: a little leaner as a teenager, filling out a little after about 28
	const young = age <= 21 ? -0.06 * (22 - age) * 0.5 : 0;
	const heavy = clamp(((ctx.weight ?? 215) - 200) / 100, 0, 0.6);
	const gain = (a: number) =>
		Math.min(
			0.22,
			Math.max(0, a - 28) * 0.012 * (genes.fatGain + heavy) * factor,
		);
	const retiredGain = Math.min(
		0.12,
		retiredYears * 0.012 * (0.5 + genes.fatGain) * factor,
	);
	out.ft = round2(
		clamp(
			base.ft +
				(edited ? gain(age) - gain(from) : gain(age) + young) +
				retiredGain,
			0,
			1,
		),
	);

	// 5/6. Facial hair over a career (a generated face only; an edited beard is the user's choice)
	if (!edited) {
		out.fh = events ? events.fh : facialHairAt(base.fh, genes, ctx, age);
	}
	if (!edited) {
		out.fh = youthfulBeard(out.fh, age, genes.skin.shadowAge);
	}
	if (out.fh === "none") {
		delete out.bc;
	}
	if (facialHairTier(out.fh) < 3) {
		out.cs = 0;
	}

	// 7. Skin with age (the face ideas): spots, bags, lines, jowls, scars, under-eye darkness
	out.sk = skinAt(base, genes, ctx, age, out.ft, factor);
	// Old age: ears and nose a little larger, brows thinner at the outer end, lobe creases; ear hair for some older staff
	const skinStep = skinStage(age, genes, factor);
	out.ag = skinStep >= 7 ? 3 : skinStep >= 6 ? 2 : skinStep >= 4 ? 1 : 0;
	out.eh = ctx.staff && age >= 58 && genes.skin.earHair < 0.35 ? 1 : 0;
	// The beard shadow (facesjs' head shave over the lower face) shows from his late 20s
	out.nf = hasShave(out.sh) && age < genes.skin.shadowAge ? 1 : 0;

	return out;
};

// ---------------------------------------------------------------------------------------------------------------------
// Player state

export const faceAgingLocked = (aging: FaceAging | undefined) =>
	aging?.e === 1 && aging.a !== 1;

// Sparse histories: the fatness change since the last snapshot that is worth a snapshot of its own
export const SPARSE_FATNESS = 0.05;

/**
 * Age a face to a season. Returns the new face and aging state, or undefined when nothing applies (locked, already done).
 */
export const ageFaceForSeason = (
	face: FaceConfig,
	aging: FaceAging | undefined,
	ctx: Omit<AgeContext, "baseAge" | "age"> & {
		season: number;
		// false: age the face but keep no snapshot (draft prospects: no face from before he was drafted is ever shown)
		record?: boolean;
		// Sparse history (retired players, who age a little every year): a snapshot only for a visible change since the last
		// one (any style, line, accessory or glasses change, or fatness by SPARSE_FATNESS) or when forced (every few seasons,
		// for the slow greying and filling out). A snapshot is then the difference from the face the snapshots so far add up
		// to, not from his current face
		sparse?: { force: boolean };
	},
	options: FaceAgingOptions,
): { face: FaceConfig; aging: FaceAging } | undefined => {
	if (faceAgingLocked(aging) || aging?.s === ctx.season) {
		return undefined;
	}
	const current = extractAgingFields(face);
	const state: FaceAging = aging
		? { ...aging, h: { ...aging.h } }
		: { b: current, h: {} };
	// Faces aged before accessories were tracked: nothing had changed them yet, so his current ones are the generated ones
	if (state.b.ac === undefined || state.b.gl === undefined) {
		state.b = { ...state.b, ac: current.ac, gl: current.gl };
	}
	const extra = (face as FaceWithExtra).fork;
	const fields = agedFields(
		state.b,
		{
			skin: face.body?.color,
			hairline: extra?.hl,
			greyPattern: extra?.gp,
			external: aging?.x,
			...ctx,
			age: ctx.season - ctx.born,
			baseAge: state.ba,
		},
		options,
	);
	const first = Object.keys(state.h).length === 0;
	let before = current;
	// Diff from the snapshots so far, not his current face, when they may not add up to it: a sparse history, or a face not aged
	// since its state was reset (Customize Player's "Reset to generated face" keeps his history)
	if (!first && (ctx.sparse || state.s === undefined)) {
		const seasons = historySeasons(state);
		before = extractAgingFields(
			applyAgingFields(face, snapshotFields(state, seasons, Infinity)),
		);
	}
	const diff = first ? { ...fields } : diffAgingFields(before, fields);
	const visible =
		first ||
		!ctx.sparse ||
		ctx.sparse.force ||
		Object.keys(diff).some(
			(key) => key !== "hc" && key !== "bc" && key !== "ft" && key !== "gt",
		) ||
		Math.abs(fields.ft - before.ft) >= SPARSE_FATNESS;
	if (
		ctx.record !== false &&
		visible &&
		(first || Object.keys(diff).length > 0)
	) {
		state.h[ctx.season] = diff;
	}
	state.s = ctx.season;
	return { face: applyAgingFields(face, fields), aging: state };
};

// After a user edit of the face: lock it (unless allowed) and age on from the edited face. With the season, the edited face
// is recorded as a complete snapshot then: later snapshots are only differences from the face they start from, so without
// it past-season faces after the edit (Then and Now, Compare Players, prime faces) would be rebuilt from the pre-edit face
export const faceAgingAfterEdit = (
	aging: FaceAging | undefined,
	face: FaceConfig,
	age: number,
	allow: boolean,
	season?: number,
): FaceAging => {
	const edited = extractAgingFields(face);
	const h = { ...aging?.h };
	if (season !== undefined && Object.keys(h).length > 0) {
		// bc explicitly, so an older snapshot's beard colour doesn't carry over a beard now the hair's colour
		h[season] = { ...edited, bc: edited.bc };
	}
	const out: FaceAging = {
		b: edited,
		ba: age,
		h,
		e: 1,
	};
	if (aging?.s !== undefined) {
		out.s = aging.s;
	}
	if (allow) {
		out.a = 1;
	}
	const generated = generatedBase(aging);
	if (generated) {
		out.g = generated;
	}
	if (aging?.gs !== undefined) {
		out.gs = aging.gs;
	}
	return out;
};

// His face's aging fields as generated: b until a user edit replaces it, then g (undefined for a face edited before g was
// kept, or never generated)
export const generatedBase = (aging: FaceAging | undefined) =>
	aging?.g ?? (aging && aging.ba === undefined ? aging.b : undefined);

// A face back from the external facesjs editor, which knows nothing of the fork: it can drop the fork's extras (beard and
// dyed hair colours) and the fork's part ids, so they're put back from the face that was sent
export const mergeEditorFace = (
	before: FaceConfig | undefined,
	after: FaceConfig,
): FaceConfig => {
	if (!before) {
		return after;
	}
	const out: any = { ...after };
	const extra = (before as FaceWithExtra).fork;
	if (extra && out.fork === undefined) {
		out.fork = extra;
	}
	for (const [feature, part] of Object.entries(before)) {
		const id = (part as any)?.id;
		if (typeof id === "string" && id.startsWith("fork-")) {
			const back = out[feature];
			if (back === undefined || back === null || !back.id) {
				out[feature] = part;
			}
		}
	}
	return out;
};

const historySeasons = (aging: FaceAging) =>
	Object.keys(aging.h)
		.map(Number)
		.sort((a, b) => a - b);

// His face in a past season, rebuilt from the snapshots (the current face for anything aging doesn't touch)
export const faceForSeason = (
	face: FaceConfig,
	aging: FaceAging | undefined,
	season: number,
): FaceConfig => {
	if (!aging) {
		return face;
	}
	const seasons = historySeasons(aging);
	if (seasons.length === 0 || season >= seasons.at(-1)!) {
		return face;
	}
	return applyAgingFields(face, snapshotFields(aging, seasons, season));
};

// The aging fields the snapshots up to a season add up to
const snapshotFields = (
	aging: FaceAging,
	seasons: number[],
	season: number,
) => {
	// Accessories weren't in the first snapshot of faces aged before they were tracked: start from the generated ones
	// The face ideas' fields weren't in snapshots stored before them: start from his generated ones (or their defaults)
	let fields: Partial<FaceAgingFields> = {
		...EXTRA_FIELD_DEFAULTS,
		...Object.fromEntries(
			Object.keys(EXTRA_FIELD_DEFAULTS)
				.filter((key) => (aging.b as any)[key] !== undefined)
				.map((key) => [key, (aging.b as any)[key]]),
		),
	};
	if (aging.b.ac !== undefined) {
		fields.ac = aging.b.ac;
	}
	if (aging.b.gl !== undefined) {
		fields.gl = aging.b.gl;
	}
	let found = false;
	for (const s of seasons) {
		if (s > season && found) {
			break;
		}
		if (!found && !("bc" in aging.h[s]!)) {
			// The first snapshot is complete: no beard colour there means the beard was the hair's colour
			fields.bc = undefined;
		}
		found = true;
		fields = { ...fields, ...aging.h[s] };
	}
	return fields;
};

// Seasons whose snapshot changed something, with the face then (for the player page)
export const faceHistory = (face: FaceConfig, aging: FaceAging | undefined) => {
	if (!aging) {
		return [];
	}
	return historySeasons(aging).map((season) => ({
		season,
		face: faceForSeason(face, aging, season),
	}));
};
