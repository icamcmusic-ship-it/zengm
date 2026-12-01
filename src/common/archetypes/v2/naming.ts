// archnaming: three render-time fixes for composed names (v2:<role>+<desc>...:<group> ids).
//
//  1. dedupeDescs: no two words that say the same thing ("Ball-Handling Point", "Defensive Post-Defending Five").
//  2. describeDynamic: a description built from every word of the name, with modifiers that attach to the clause
//     they qualify ("A center who sets up teammates without turning the ball over.").
//  3. compactName: a name of 3+ words that carries two skill ideas collapses to one hardcoded noun for that pair
//     ("2-Way Glass-Cleaning Screen-and-Roll Five" -> "2-Way Roll-and-Rebound Big"); anything still past 3 words
//     drops its style word, then its second skill word (the description keeps both).
//
// All three are pure functions of (role, descs, group), so they apply to every label already stored: the id does not
// change, only how it reads. compatible() can also call ideaClash() so new readings stop proposing the pairs at all.
import type { DescDef, PosGroup, RoleDef } from "./grammar.ts";

// ---- ideas: what each word claims ----
// A word claims one idea. Two words with the same idea in one name say it twice. ("score" words are not deduped:
// "3-Level Scorer" is a set phrase.)
export const IDEA: Record<string, string> = {
	// descriptors
	defensive: "perD",
	lockdownD: "perD",
	switchable: "switchD",
	tVersatileD: "switchD",
	shotErasing: "rimD",
	rimProtecting: "rimD",
	shotBlocking: "rimD",
	postDefending: "rimD",
	helpSide: "rimD",
	ballHawking: "steal",
	powerFinishing: "finish",
	finesse: "finish",
	rimFinishing: "finish",
	rimRocking: "finish",
	foulDrawing: "foul",
	lobCatching: "lob",
	rimRunning: "run",
	transitionWord: "run",
	slashing: "attack",
	postScoring: "post",
	postAny: "post",
	closeRange: "post",
	floater: "post",
	ballHandling: "handle",
	shifty: "handle",
	steady: "secure",
	mistakeFree: "secure",
	iso: "create",
	shotCreating: "create",
	pullUp: "create",
	playmaking: "pass",
	threePt: "three",
	sharpshooting: "three",
	stretchy: "three",
	spotUp: "three",
	middy: "mid",
	midRange: "mid",
	midPaint: "midPaint",
	midPost: "midPost",
	threeLevel: "score3",
	insideOut: "insideOut",
	glass: "reb",
	boardHunting: "reb",
	screenRolling: "roll",
	tRollingD: "roll",
	tPopD: "pop",
	backdoor: "cut",
	tOffBallD: "cut",
	physical: "strength",
	crafty: "skill",
	long: "length",
	highFlying: "air",
	highlightReel: "air",
	speedy: "speed",
	quickFooted: "speed",
	twitchy: "speed",
	// roles (a role that names a skill claims it too)
	ePoint: "handle+pass",
	eWizard: "handle+pass",
	eDimer: "pass",
	eConnector: "pass",
	eFacilitator: "pass",
	kPasser: "pass",
	kVisionary: "pass",
	kPrecisionPasser: "pass",
	kBallHandler: "handle",
	kMistakeFree: "secure",
	kShotCreator: "create",
	kFinisher: "finish",
	kContactFinisher: "finish",
	kAcroFinisher: "finish",
	kTouchFinisher: "finish",
	kBulldozer: "finish+strength",
	bruiser: "strength",
	eWorkhorse: "strength",
	kFoulMagnet: "foul",
	kFtMerchant: "foul",
	kAndOne: "foul",
	kLobThreat: "lob",
	kRimRunner: "run",
	kPostScorer: "post",
	kCloseScorer: "touch",
	kTouchScorer: "touch",
	kShooter: "three",
	kSpotUpShooter: "three",
	kPullUpShooter: "three",
	kSharpshooter: "three",
	eSpacer: "three",
	eDeadeye: "three",
	kMidShooter: "mid",
	kPullUpArtist: "mid",
	eMaestro: "mid",
	kRebounder: "reb",
	kGlassCrasher: "reb",
	kRimProtector: "rimD",
	kShotBlocker: "rimD",
	kHelpAnchor: "rimD",
	kHelpDefender: "rimD",
	eProtector: "rimD",
	kPostStopper: "rimD",
	kLowPostWall: "rimD",
	kPerimDefender: "perD",
	kLockdownDefender: "perD",
	kLengthDefender: "perD+length",
	kSwitchDefender: "switchD",
	kBallHawk: "steal",
	eInterceptor: "steal",
	kRollMan: "roll",
	kBackdoorCutter: "cut",
	eCutter: "cut",
	eMover: "cut",
	eTechnician: "skill",
	eDriver: "attack",
	eAttacker: "attack",
	// archetype review 2082: the new descriptors and nouns
	deepRange: "three",
	softTouch: "touch",
	kStretchFiveSniper: "three",
	kStretchBig: "three",
	kPickPopBig: "three",
	kShootingBig: "three",
	kSniper: "three",
	kPullUpSharpshooter: "three",
	kSpotUpSharpshooter: "three",
	kDeepRangeShooter: "three",
	kElbowShooter: "mid",
	kPostBully: "post+strength",
	kOldSchoolPost: "post",
	kBackToBasket: "post",
	kHookShot: "post",
	kFloaterSpecialist: "touch",
	kCraftyFinisher: "finish",
	kBruisingFinisher: "finish+strength",
	kPowerFinisher: "finish",
	kFinesseFinisher: "finish",
	kPostDefender: "rimD",
	kInteriorHelper: "rimD",
	kPositionalDefender: "perD",
	kPoaStopper: "perD",
	kWingStopper: "perD",
	kShiftyHandler: "handle",
	kSteadyHandler: "handle",
	kVisionaryPlaymaker: "pass",
	kBoxoutBig: "reb",
	kBoxoutRebounder: "reb",
};
const ideasOf = (key: string): string[] =>
	(IDEA[key] ?? "").split("+").filter(Boolean);

// Ideas that read as the same claim even under different keys (defense said twice in one name)
const SAME_CLAIM: [string, string][] = [
	["perD", "rimD"], // "Defensive Post-Defending Five": two defense words -> one "Switchable" word
	["perD", "switchD"],
	["rimD", "switchD"],
];
const sameClaim = (a: string, b: string) =>
	a === b ||
	SAME_CLAIM.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

// Whether two of the name's words say the same thing (for compatible(): stop proposing the pair)
export const ideaClash = (
	role: RoleDef,
	descs: readonly DescDef[],
): boolean => {
	const words = [...descs.map((d) => d.key), role.key];
	for (let i = 0; i < words.length; i++) {
		for (let j = i + 1; j < words.length; j++) {
			for (const a of ideasOf(words[i]!)) {
				for (const b of ideasOf(words[j]!)) {
					if (sameClaim(a, b)) return true;
				}
			}
		}
	}
	return false;
};

// Render-time dedupe: drop a descriptor whose idea the role (or an earlier descriptor) already says. Two defense
// descriptors (perimeter + rim) merge into the one word that means both: Switchable.
export const dedupeDescs = (
	role: RoleDef,
	descs: readonly DescDef[],
): { descs: DescDef[]; defPair: boolean } => {
	const roleIdeas = ideasOf(role.key);
	const isDef = (x: string) => x === "perD" || x === "rimD";
	let defPair = false;
	const out: DescDef[] = [];
	for (const d of descs) {
		const di = ideasOf(d.key);
		// perimeter + rim defense in one name is two skills, not one said twice: the pair noun says both
		const defOther = (xs: string[]) =>
			di.some((a) => isDef(a) && xs.some((b) => isDef(b) && b !== a));
		if (defOther(roleIdeas) || out.some((p) => defOther(ideasOf(p.key)))) {
			defPair = true;
			out.push(d);
			continue;
		}
		if (di.some((a) => roleIdeas.some((b) => sameClaim(a, b)))) continue;
		if (
			out.some((p) =>
				ideasOf(p.key).some((a) => di.some((b) => sameClaim(a, b))),
			)
		)
			continue;
		out.push(d);
	}
	return { descs: out, defPair };
};

// ---- word count: "3 & D" and "Pick & Roll" read as one unit ----
export const wordCount = (name: string): number =>
	name
		.replace(/\b(\w+) & (\w+)\b/g, "$1&$2")
		.split(/\s+/)
		.filter(Boolean).length;

// ---- hardcoded names for skill pairs ----
// Key: the two ideas sorted, joined by "+". Value: a name per size group (or one for all). One or two words, so with
// 2-Way in front the name stays at three.
type ByGroup = string | Partial<Record<PosGroup, string>>;
export const PAIR_NAMES: Record<string, ByGroup> = {
	"finish+foul": "And-One Artist",
	"foul+score3": "Bucket Getter",
	"reb+roll": {
		big: "Roll-and-Rebound Big",
		wing: "Screen-and-Crash Forward",
		guard: "Screen-and-Crash Guard",
	},
	"finish+reb": {
		big: "Paint Enforcer",
		wing: "Glass-Crashing Finisher",
		guard: "Glass-Crashing Finisher",
	},
	"post+reb": {
		big: "Interior Force",
		wing: "Post-and-Glass Forward",
		guard: "Post-Up Rebounder",
	},
	"reb+rimD": "Glass Guardian",
	"lob+rimD": {
		big: "Vertical Anchor",
		wing: "Vertical Disruptor",
		guard: "Vertical Disruptor",
	},
	"lob+reb": "Vertical Crasher",
	"lob+mid": {
		guard: "Rise-and-Fire Guard",
		wing: "Rise-and-Fire Wing",
		big: "Rise-and-Fire Big",
	},
	"finish+mid": "Mid-Paint Scorer",
	"mid+post": "Mid-Post Scorer",
	"finish+post": "Paint Scorer",
	"finish+three": "Inside-Out Scorer",
	"mid+three": "Jump Shooter",
	"handle+reb": {
		guard: "Grab-and-Go Guard",
		wing: "Grab-and-Go Wing",
		big: "Grab-and-Go Big",
	},
	"pass+reb": {
		big: "Glass Visionary",
		wing: "Grab-and-Go Playmaker",
		guard: "Grab-and-Go Playmaker",
	},
	"create+reb": "Grab-and-Go Creator",
	"handle+pass": {
		guard: "Lead Guard",
		wing: "Point Forward",
		big: "Point Center",
	},
	"pass+secure": {
		guard: "Table Setter",
		wing: "Table Setter",
		big: "High-Post Hub",
	},
	"handle+secure": "Steady Hand",
	"post+secure": "Post Hub",
	"pass+post": "Post Playmaker",
	"create+post": "Post Creator",
	"handle+post": "Post Creator",
	"handle+mid": "Pull-Up Creator",
	"create+mid": "Pull-Up Creator",
	"create+three": "Shot Hunter",
	"handle+three": "Shot Hunter",
	"pass+three": "Shooting Playmaker",
	"mid+pass": "Mid-Range Playmaker",
	"create+pass": "Playmaking Creator",
	"finish+pass": "Playmaking Finisher",
	"attack+pass": "Slashing Playmaker",
	"finish+handle": { guard: "Slasher", wing: "Slasher", big: "Face-Up Driver" },
	"create+finish": { guard: "Slasher", wing: "Slasher", big: "Face-Up Driver" },
	"cut+three": "Movement Shooter",
	"cut+mid": "Off-Ball Scorer",
	"cut+finish": "Backdoor Finisher",
	"perD+rimD": {
		big: "Switch Big",
		wing: "Switchable Defender",
		guard: "Switchable Defender",
	},
	"rimD+steal": "Havoc Defender",
	"perD+steal": "Perimeter Pest",
	"pass+steal": "Defensive Playmaker",
	"post+rimD": {
		big: "Post Anchor",
		wing: "Post-and-Paint Forward",
		guard: "Post-Defending Guard",
	},
	"finish+rimD": {
		big: "Paint Anchor",
		wing: "Rim-to-Rim Wing",
		guard: "Rim-to-Rim Guard",
	},
	"finish+roll": "Roll Finisher",
	"foul+handle": "Paint Attacker",
	"create+foul": "Paint Attacker",
	"foul+reb": "Glass Bully",
	"foul+post": "Post Bully",
	"foul+mid": "Tough Shotmaker",
	"lob+finish": "Lob Finisher",
	"handle+score3": "Three-Level Creator",
	"reb+score3": "Glass-Cleaning Scorer",
	"secure+score3": "Steady Scorer",
	"cut+handle": "Cutting Guard",
	"mid+reb": {
		guard: "Rebounding Shooter",
		wing: "Rebounding Shooter",
		big: "Glass-and-Jumper Big",
	},
	"mid+rimD": {
		big: "Mid-Range Anchor",
		wing: "Jumper-and-Paint Wing",
		guard: "Jumper-and-Paint Guard",
	},
	"handle+rimD": {
		big: "Face-Up Anchor",
		wing: "Help-Side Handler",
		guard: "Help-Side Handler",
	},
	// (archetype review 2082: a wing's rim pair never says 2-Way: 2-Way is by the numbers, nouns.ts twoWayBy)
	"rimD+three": {
		big: "Stretch Anchor",
		wing: "Stretch Help Defender",
		guard: "Stretch Help Defender",
	},
	"perD+three": { guard: "3 & D Guard", wing: "3 & D Wing", big: "3 & D Big" },
};
const pairName = (
	a: string,
	b: string,
	group: PosGroup,
): string | undefined => {
	const v = PAIR_NAMES[[a, b].sort().join("+")];
	return typeof v === "string" ? v : v?.[group];
};

// Roles that only say who he is (a position or a body type), so their two skill words can be swapped for a pair noun
const POSITION_ROLES = new Set([
	"posGuard",
	"posWing",
	"posForward",
	"posBig",
	"eFive",
	"eFour",
	"eSwingman",
	"bruiser",
	"eWorkhorse",
	"eGunner",
	"eScorer",
	"eTechnician",
	"eAce",
	"eConnector",
]);

export type Compact = {
	name: string;
	descs: DescDef[];
	how: "pair" | "trim" | "none";
};

// The compact form of a name that would run past three words (or a position role carrying two skill words)
export const compactName = (
	role: RoleDef,
	descs: DescDef[],
	group: PosGroup,
	full: string,
	descWord: (d: DescDef) => string,
	roleWord: string,
	defPair = false,
): Compact => {
	const pre = descs.filter((d) => d.slot === 0); // 2-Way, trait words
	const style = descs.filter((d) => d.slot === 1);
	const skills = descs.filter((d) => d.slot === 2);
	const skillIdeas = skills
		.map((d) => ideasOf(d.key)[0])
		.filter((x): x is string => !!x);
	const roleIdea = ideasOf(role.key)[0];
	const long = wordCount(full) >= 4;
	const posPair = POSITION_ROLES.has(role.key) && skillIdeas.length >= 2;
	if (!long && !posPair && !defPair) return { name: full, descs, how: "none" };
	const tryPair = (a?: string, b?: string) =>
		a && b && a !== b ? pairName(a, b, group) : undefined;
	const hit =
		(POSITION_ROLES.has(role.key) || !roleIdea
			? tryPair(skillIdeas[0], skillIdeas[1])
			: undefined) ??
		tryPair(skillIdeas[0], roleIdea) ??
		tryPair(skillIdeas[1], roleIdea) ??
		tryPair(skillIdeas[0], skillIdeas[1]);
	const lead = pre.slice(0, 1).map(descWord); // 2-Way (or a trait word) stays in front
	if (hit) {
		const name = [...lead, hit].join(" ");
		return { name: wordCount(name) <= 3 ? name : hit, descs, how: "pair" };
	}
	if (!long) return { name: full, descs, how: "none" };
	// No pair noun: drop the style word, then the second skill word, until three words
	let keep = [...pre, ...style, ...skills];
	const render = (ds: DescDef[]) => [...ds.map(descWord), roleWord].join(" ");
	for (const drop of [...style, ...skills.slice(1), ...pre]) {
		if (wordCount(render(keep)) <= 3) break;
		keep = keep.filter((d) => d !== drop);
	}
	return { name: render(keep), descs, how: "trim" };
};

// ---- dynamic descriptions ----
type Phrase = { clause?: string; mod?: string; attach?: string[] };
// Every descriptor says something. A modifier ("without turning the ball over") rides on the clause it qualifies,
// or becomes its own clause if that clause is absent.
export const DESC_PHRASE: Record<string, Phrase> = {
	twoWay: { clause: "defends his position" },
	crafty: {
		mod: "with craft and touch",
		attach: ["post", "finish", "mid", "create", "score3", "pass"],
		clause: "wins with craft rather than athleticism",
	},
	long: {
		mod: "using his length",
		attach: ["rimD", "perD", "steal", "reb", "finish"],
		clause: "uses his length",
	},
	speedy: {
		mod: "at speed",
		attach: ["attack", "handle", "finish", "run"],
		clause: "plays fast",
	},
	quickFooted: { clause: "is quick on his feet" },
	twitchy: { clause: "explodes off the floor" },
	physical: { clause: "plays through contact" },
	highFlying: { clause: "plays above the rim" },
	highlightReel: { clause: "plays above the rim" },
	mistakeFree: {
		mod: "without turning the ball over",
		attach: ["pass", "handle", "create", "post"],
		clause: "rarely turns the ball over",
	},
	steady: {
		mod: "without turning the ball over",
		attach: ["pass", "handle"],
		clause: "takes care of the ball",
	},
	ballHandling: { clause: "handles the ball" },
	shifty: { clause: "shakes defenders off the dribble" },
	foulDrawing: { clause: "draws fouls" },
	lobCatching: { clause: "catches lobs above the rim" },
	screenRolling: { clause: "rolls hard to the rim off screens" },
	backdoor: { clause: "cuts backdoor for easy baskets" },
	helpSide: { clause: "rotates over to help at the rim" },
	switchable: { clause: "switches onto every position" },
	powerFinishing: { clause: "finishes through contact" },
	finesse: { clause: "finishes with finesse around the rim" },
	rimFinishing: { clause: "finishes in the paint" },
	floater: { clause: "scores in the lane with floaters" },
	closeRange: { clause: "scores around the basket" },
	postAny: { clause: "scores in the post" },
	postScoring: { clause: "scores in the post" },
	postDefending: { clause: "defends the post" },
	midRange: { clause: "scores from mid-range" },
	middy: { clause: "lives in the mid-range" },
	transitionWord: { clause: "runs the floor in transition" },
	highMotor: { clause: "plays with a nonstop motor" },
	tClutchD: { clause: "delivers in the clutch" },
	tSavvyD: { clause: "plays with a veteran's savvy" },
	tIronD: { clause: "never misses a game" },
	tVersatileD: { clause: "guards several positions" },
	tRollingD: { clause: "rolls hard to the rim" },
	tPopD: { clause: "pops out for jumpers" },
	tDemonD: { clause: "never stops moving" },
	tOffBallD: { clause: "moves well without the ball" },
	tHustleD: { clause: "does the dirty work" },
};
const GROUP_NOUN: Record<PosGroup, string> = {
	guard: "guard",
	wing: "wing",
	big: "big",
};
// Roles whose stored description does not read as "<head> who <clause>"
const ROLE_PARTS: Record<string, [string, string | undefined]> = {
	eScorer: ["A scorer", undefined],
	eGunner: ["A gunner", "shoots often"],
	eTechnician: [
		"A technician",
		"wins with skill and footwork rather than athleticism",
	],
	eMover: ["An off-ball mover", undefined],
	eGlider: ["A glider", "is smooth and fast in the open floor"],
	eAce: ["A star", "is great at more than one thing"],
	eSpark: ["A spark plug", "brings energy off the bench"],
	eWorkhorse: ["A workhorse", "logs heavy minutes"],
	eSwingman: ["A swingman", undefined],
	eConnector: ["A connector", "keeps the ball moving"],
	eArtist: ["A touch scorer", undefined],
	eDriver: ["A driver", "gets into the paint off the dribble"],
	eAttacker: ["An attacker", "attacks the rim off the dribble"],
	eInterceptor: ["An interceptor", "jumps passing lanes"],
	eCloser: ["A closer", "wants the ball with the game on the line"],
	eWizard: ["A wizard with the ball", "passes and handles with flair"],
};
const ROLE_HEAD: Record<string, string> = {
	eFive: "A center",
	eFour: "A power forward",
	eSwingman: "A swingman",
	posGuard: "A guard",
	posWing: "A wing",
	posForward: "A forward",
	posBig: "A big",
};
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const join = (xs: string[]) =>
	xs.length <= 1
		? (xs[0] ?? "")
		: `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;

// head + own clause of a role: "A true point guard: handles and runs the offense." -> ["A true point guard",
// "handles and runs the offense"]; "Finishes at the rim." -> [<group head>, "finishes at the rim"]
const roleParts = (
	role: RoleDef,
	group: PosGroup,
	fallback: (r: RoleDef) => string,
): [string, string | undefined] => {
	if (ROLE_PARTS[role.key]) return ROLE_PARTS[role.key]!;
	if (ROLE_HEAD[role.key]) return [ROLE_HEAD[role.key]!, undefined];
	if (role.key === "bruiser")
		return [`A bruising ${GROUP_NOUN[group]}`, undefined];
	const d = role.desc ?? fallback(role);
	const s = d.replace(/\.$/, "");
	if (/^The [^,]+, /.test(s)) return [`A ${GROUP_NOUN[group]}`, lc(s)];
	const colon = s.match(/^((?:An?|The) [^:]+): (.+)$/);
	if (colon) return [colon[1]!, colon[2]!];
	const who = s.match(/^((?:An?|The) [^,]+?) who (.+)$/);
	if (who) return [who[1]!, who[2]!];
	if (/^(An?|The) /.test(s)) return [s, undefined];
	return [`A ${GROUP_NOUN[group]}`, lc(s)];
};

export const describeDynamic = (
	role: RoleDef,
	descs: readonly DescDef[],
	group: PosGroup,
	conceptPhrase: (d: DescDef) => string | undefined,
	fallback: (r: RoleDef) => string,
	headOverride?: string,
	// The shown name dropped the role word (compactName's pair noun): a role with its own clause ("A workhorse who logs heavy minutes")
	// isn't cited, so the description doesn't say what the name doesn't (ratings audit 2 A3)
	roleDropped = false,
): string => {
	// (a role alone whose own description already has its head, "A shooter, and only a shooter: he spaces the floor ...",
	// keeps it word for word: split at the colon it read "... who he spaces the floor")
	if (
		descs.length === 0 &&
		!headOverride &&
		!roleDropped &&
		!ROLE_PARTS[role.key] &&
		!ROLE_HEAD[role.key] &&
		role.desc &&
		(role.honest || /^(An?|The) [^:]+: /.test(role.desc))
	) {
		return role.desc;
	}
	let [head, own] = roleParts(role, group, fallback);
	if (roleDropped && ROLE_PARTS[role.key]?.[1] !== undefined) {
		head = `A ${GROUP_NOUN[group]}`;
		own = undefined;
	}
	if (headOverride) head = headOverride;
	const clauses: { idea?: string; text: string }[] = [];
	if (own) clauses.push({ idea: ideasOf(role.key)[0], text: own });
	const mods: { mod: string; attach: string[]; clause?: string }[] = [];
	let twoWay: string | undefined;
	for (const d of descs) {
		const p = DESC_PHRASE[d.key];
		if (d.key === "twoWay") {
			twoWay = p!.clause;
			continue;
		}
		if (p?.mod) {
			mods.push({ mod: p.mod, attach: p.attach ?? [], clause: p.clause });
			continue;
		}
		const text = p?.clause ?? conceptPhrase(d);
		if (text && !clauses.some((c) => c.text === text))
			clauses.push({ idea: ideasOf(d.key)[0], text });
	}
	for (const m of mods) {
		const target = clauses.find(
			(c) => c.idea && m.attach.includes(c.idea) && !c.text.includes(m.mod),
		);
		if (target) target.text = `${target.text} ${m.mod}`;
		else if (m.clause) clauses.push({ text: m.clause });
	}
	// "scores from mid-range" + "scores in the post" -> "scores from mid-range and in the post"
	const sc = clauses.filter(
		(c) => c.text.startsWith("scores ") && !c.text.includes(" with "),
	);
	if (sc.length > 1) {
		sc[0]!.text = `scores ${join(sc.map((c) => c.text.slice(7)))}`;
		for (const c of sc.slice(1)) clauses.splice(clauses.indexOf(c), 1);
	}
	if (twoWay) clauses.push({ text: twoWay });
	if (clauses.length === 0) return `${head}.`;
	return `${head} who ${join(clauses.map((c) => c.text))}.`;
};
