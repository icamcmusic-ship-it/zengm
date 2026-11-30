// Career Endings: why a player retired, the news line for it, and what he does after playing. Pure, so the worker (player/retire.ts,
// player/careerEndings.ts) and tests share it.

export type RetireReason =
	// Old enough, and the game said so (the probabilistic rule)
	| "age"
	// Still playing, but far below his peak (the second chance at 34+)
	| "decline"
	// A major injury this season, or still far from healthy
	| "injury"
	// Medical retirement: out for next season too after an injury that took a lot out of him
	| "medical"
	// Retiring on top after a title
	| "title"
	// He announced this would be his last season (a farewell season)
	| "farewell"
	// Unsigned: no team wanted him (a free agent for too long, or nobody called after his contract ran out)
	| "unsigned"
	// A young free agent nobody signed: left for a league overseas, the G League or a life outside basketball
	| "overseas"
	// League settings (max age, max seasons) or a real player's real retirement
	| "forced";

export const RETIRE_REASON_TEXT: Record<RetireReason, string> = {
	age: "age",
	decline: "declining play",
	injury: "injuries",
	medical: "medical retirement",
	title: "going out on top after a title",
	farewell: "a farewell season he announced",
	unsigned: "no contract offers",
	overseas: "went overseas",
	forced: "league rules",
};

export type CareerSummary = {
	name: string;
	age: number;
	seasons: number;
	allStars: number;
	titles: number;
	mvps: number;
	hof: boolean;
	// Money left on his contract when he retired (thousands), and the seasons it covered
	moneyLeft?: { amount: number; seasons: number };
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// "after 15 seasons (age 37): 3x All-Star, 1 title"
export const careerSummaryText = (c: CareerSummary) => {
	const honors: string[] = [];
	if (c.mvps > 0) {
		honors.push(`${c.mvps > 1 ? `${c.mvps}x ` : ""}MVP`);
	}
	if (c.allStars > 0) {
		honors.push(`${c.allStars > 1 ? `${c.allStars}x ` : ""}All-Star`);
	}
	if (c.titles > 0) {
		honors.push(plural(c.titles, "title"));
	}
	return `after ${plural(c.seasons, "season")} (age ${c.age})${honors.length > 0 ? `: ${honors.join(", ")}` : ""}`;
};

// The tail of a retirement news line, by reason
export const reasonPhrase = (
	reason: RetireReason | undefined,
	he: string,
	his: string,
) => {
	switch (reason) {
		case "medical":
			return `${he} is out for next season too, and doctors advised ${his} retirement.`;
		case "injury":
			return `Injuries took their toll.`;
		case "title":
			return `${he} goes out on top, as a champion.`;
		case "farewell":
			return `${he} had announced this would be ${his} final season.`;
		case "unsigned":
			return `No team offered ${his} a contract.`;
		case "overseas":
			return `${he} is leaving to play overseas.`;
		case "decline":
			return `${his} game had slipped well below ${his} peak.`;
		default:
			return "";
	}
};

// A notable retirement gets the full news line, a higher news score and, if it's a big one, a pop-up
export const isNotableRetirement = (
	c: Pick<CareerSummary, "seasons" | "allStars" | "titles" | "mvps" | "hof">,
) => c.hof || c.mvps > 0 || c.allStars > 0 || c.seasons >= 10;
export const isMajorRetirement = (
	c: Pick<CareerSummary, "seasons" | "allStars" | "mvps" | "hof">,
) => c.hof || c.mvps > 0 || c.allStars >= 3;

// ---- Post-career paths -------------------------------------------------------

export type PostCareerPath = "media" | "ambassador" | "scout";

export type PostCareer = {
	path: PostCareerPath;
	// The team for an ambassador or scout
	tid?: number;
	// First season in the job
	start: number;
};

export const POST_CAREER_TEXT: Record<PostCareerPath, string> = {
	media: "TV analyst",
	ambassador: "Team ambassador",
	scout: "Scout",
};

export type PostCareerInput = {
	retiredYear: number;
	ageAtRetire: number;
	proSeasons: number;
	allStars: number;
	titles: number;
	hof: boolean;
	oiq: number;
	diq: number;
	// His team with the most productive seasons, and how many
	homeTid?: number;
	homeSeasons: number;
	loyal: boolean;
	fame: boolean;
};

const clamp = (x: number, lo: number, hi: number) =>
	Math.max(lo, Math.min(hi, x));

// Each chance is for one retiree, decided once with three uniform draws (u1 picks the path, u2 the delay). Coaching and front office jobs
// are separate (common/exPlayerCareer.ts) and can come later on top of these.
export const postCareerChances = (c: PostCareerInput) => {
	if (c.proSeasons < 4 || c.ageAtRetire > 44) {
		return { media: 0, ambassador: 0, scout: 0 };
	}
	const iq = (c.oiq + c.diq) / 2;
	const media = clamp(
		0.03 +
			0.03 * Math.min(5, c.allStars) +
			(c.hof ? 0.12 : 0) +
			(c.fame ? 0.05 : 0) +
			0.01 * Math.min(3, c.titles),
		0,
		0.4,
	);
	const ambassador =
		c.homeTid !== undefined && c.homeSeasons >= 8
			? clamp(0.08 + 0.02 * (c.homeSeasons - 8) + (c.loyal ? 0.1 : 0), 0, 0.35)
			: 0;
	const scout = clamp(
		0.04 + 0.004 * (iq - 55) + 0.004 * Math.max(0, c.proSeasons - 8),
		0,
		0.15,
	);
	return { media, ambassador, scout };
};

export const pickPostCareer = (
	c: PostCareerInput,
	u1: number,
	u2: number,
): PostCareer | undefined => {
	const chances = postCareerChances(c);
	let x = u1;
	for (const path of ["media", "ambassador", "scout"] as const) {
		x -= chances[path];
		if (x < 0) {
			const start = c.retiredYear + 1 + (u2 < 0.6 ? 0 : u2 < 0.9 ? 1 : 2);
			return {
				path,
				tid: path === "media" ? undefined : c.homeTid,
				start,
			};
		}
	}
	return undefined;
};

// ---- Farewell seasons ---------------------------------------------------------

// Chance a rostered veteran in the last season of his contract announces in the preseason that it will be his last
export const farewellAnnounceChance = ({
	age,
	ovr,
	maxOvr,
	allStars,
}: {
	age: number;
	ovr: number;
	maxOvr: number;
	allStars: number;
}) => {
	if (age < 35) {
		return 0;
	}
	const fraction = maxOvr > 0 ? ovr / maxOvr : 1;
	let p = 0.06 + 0.05 * (age - 35);
	if (fraction < 0.85) {
		p += 0.08;
	}
	if (fraction < 0.75) {
		p += 0.08;
	}
	// Stars tend to make a season of it
	if (allStars >= 3) {
		p += 0.08;
	}
	return clamp(p, 0, 0.5);
};

// "Last dance": a veteran in his announced final season cares about winning, a lot (mood, -2 to 2 like team performance) and will take less
// from a contender
export const lastDanceMood = (teamPerformance: number) =>
	clamp(teamPerformance >= 0.5 ? 1.5 : teamPerformance <= -0.5 ? -1 : 0, -2, 2);
export const lastDanceContractMult = (teamPerformance: number) =>
	teamPerformance >= 0.5 ? 0.85 : 1;
