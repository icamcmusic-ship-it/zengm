// Perimeter Defense (League extras, basketball, see docs/native-features.md): how the default DPOY and All-Defensive awards score
// and fill their teams with the setting on. Awards whose formula was edited are left alone.
import {
	DEF_FORMULA,
	DEF_FORMULA_V1,
	MVP_FORMULA,
	MVP_FORMULA_V1,
	defaultAwardsBasketball,
} from "../../../common/defaultGameAttributes.ts";
import {
	nativeFeatureEnabled,
	nativeFeatureOption,
} from "../../../common/nativeFeatures.ts";
import g from "../../util/g.ts";
import { TRACKING_FORMULA_TERMS } from "./trackingAwards.ts";
import {
	isAllDefensiveAward,
	type TeamSelection,
} from "../../../common/types.ts";

// The default formula is dws/3.1 + seasonFraction*winp + gp/82*(blk/4.1 + stl/1.8). Defensive win shares come mostly from
// defensive rebounds and blocks, so bigs dominate it: a starting C averages about 2.4x the DWS of a starting PG. With the setting
// on, DWS counts a quarter less, steals (which the setting's sim change leans to on-ball defenders) 1.75x, and blocks double with a
// small defensive rebounding term, so rim protectors still win most DPOYs while perimeter stoppers reach the All-Defensive teams.
// Calibrated over 30 simulated seasons per expanded-ratings mode (docs/native-features.md, Perimeter defense).
// Awards audit: like the default formula (DEF_FORMULA), no team win% term and a defensive box plus/minus term. PERIMETER_DEFENSE_FORMULA_V1
// was the formula before it
export const PERIMETER_DEFENSE_FORMULA_V1 =
	"0.75 * dws/3.1 + seasonFraction * winp + gp / 82 * (2 * blk / 4.1 + 1.75 * stl / 1.8 + 0.15 * drb)";
export const PERIMETER_DEFENSE_FORMULA =
	"0.75 * dws/3.1 + gp / 82 * (2 * blk / 4.1 + 1.75 * stl / 1.8 + 0.15 * drb) + min(1, gp * min / 1500) * dbpm / 2.5";

type AwardLike = {
	formula: string;
	formulaByPos?: unknown;
	numTeams?: number;
	statRange?: unknown;
	shortName?: string;
	showStats?: string;
	teamSelection?: TeamSelection;
};

// The default formula and the one before the awards audit (DEF_FORMULA_V1, scored with the current one)
const STOCK_FORMULAS = new Set([
	defaultAwardsBasketball.dpoy.formula,
	defaultAwardsBasketball.def.formula,
	DEF_FORMULA_V1,
]);

const STOCK_ALL_LEAGUE_FORMULAS = new Set([MVP_FORMULA, MVP_FORMULA_V1]);

const enabled = () =>
	__SPORT === "basketball" &&
	nativeFeatureEnabled("perimeterDefense", (key) => g.get(key as any));

// The formula the award's score is computed with, if the setting replaces it
export const perimeterDefenseFormula = (award: AwardLike) =>
	award.statRange === undefined &&
	STOCK_FORMULAS.has(award.formula) &&
	award.formulaByPos === undefined &&
	enabled()
		? PERIMETER_DEFENSE_FORMULA
		: undefined;

// Advanced Tracking Stats: with that setting on, the default defense formula (or the Perimeter Defense one) also counts the tracking
// defense score (trkDef in trackingAwards.ts, -1 to 1: defended FG% vs expected, rim protection, shots deterred, contests, defensive
// on/off): at most ±TRACKING_WEIGHTS.def on a score of about 3-4 for a DPOY candidate. (It replaced a smaller advDef term; advDef stays
// as a variable for custom formulas.)

// The formula the default defense awards are scored with, if a League extra replaces it
export const defenseAwardFormula = (award: AwardLike) => {
	const base = perimeterDefenseFormula(award);
	if (
		__SPORT === "basketball" &&
		award.statRange === undefined &&
		STOCK_FORMULAS.has(award.formula) &&
		award.formulaByPos === undefined &&
		nativeFeatureEnabled("advStats", (key) => g.get(key as any))
	) {
		return `${base ?? DEF_FORMULA} + ${TRACKING_FORMULA_TERMS.def}`;
	}
	if (
		base === undefined &&
		__SPORT === "basketball" &&
		award.statRange === undefined &&
		award.formulaByPos === undefined &&
		award.formula === DEF_FORMULA_V1
	) {
		return DEF_FORMULA;
	}
	return base;
};

// advDef: (league defended FG% − his) / 4 points, weighted by how many shots he defended, and the same for rim protection (/ 8 points),
// averaged and capped at ±1
export const advDefScore = (
	p: { dfga?: number; dfgp?: number; rimDfga?: number; rimDfgp?: number },
	league: { dfgp: number | undefined; rimDfgp: number | undefined },
) => {
	let score = 0;
	if (p.dfga && p.dfgp !== undefined && league.dfgp !== undefined) {
		score += (0.5 * ((league.dfgp - p.dfgp) / 4) * p.dfga) / (p.dfga + 200);
	}
	if (p.rimDfga && p.rimDfgp !== undefined && league.rimDfgp !== undefined) {
		score +=
			(0.5 * ((league.rimDfgp - p.rimDfgp) / 8) * p.rimDfga) /
			(p.rimDfga + 150);
	}
	return Math.max(-1, Math.min(1, score));
};

export type AllDefensiveFormat = TeamSelection;

// "oneGuard" wants a true guard, a GF (a wing) doesn't count
const TRUE_GUARDS = new Set(["PG", "SG", "G"]);
const GUARDS = new Set(["PG", "SG", "G", "GF"]);
const FORWARDS = new Set(["GF", "SF", "F", "PF", "FC"]);
const CENTERS = new Set(["FC", "C"]);

// An All-Defensive award: the default defense formula (as before) or, since an imported or edited All-Defensive award usually has
// its own formula, the default abbrev or a defense team award
const isAllDefensive = (award: AwardLike) =>
	STOCK_FORMULAS.has(award.formula) ||
	isAllDefensiveAward({
		numTeams: award.numTeams,
		shortName: award.shortName ?? "",
		showStats: award.showStats ?? "",
	});

// How a team award's teams are filled by position (basketball only). The award's own teamSelection (Award Settings, kept in award
// settings exports and league files) wins. Without one (leagues and files from before it existed), an All-Defensive award follows
// the league's Perimeter Defense option perimeterDefenseAllDefensive (which used to apply only while the award kept the default
// formula, so an imported custom All-Defensive formula silently lost the rule), and every other team award is positionless.
export const allDefensiveFormat = (award: AwardLike): AllDefensiveFormat => {
	if (__SPORT !== "basketball" || award.numTeams === undefined) {
		return "none";
	}
	if (award.teamSelection !== undefined) {
		return award.teamSelection;
	}
	if (
		award.statRange === undefined &&
		award.formulaByPos === undefined &&
		!isAllDefensive(award) &&
		STOCK_ALL_LEAGUE_FORMULAS.has(award.formula)
	) {
		// Awards audit: an All-League award with the default formula (old leagues too) and no teamSelection of its own is filled 2
		// guards, 2 forwards and a center per team (positionless it went to point guards)
		return "gfc";
	}
	if (award.statRange !== undefined || !isAllDefensive(award) || !enabled()) {
		return "none";
	}
	return legacyAllDefensiveFormat();
};

// The old league-wide option, for All-Defensive awards without their own teamSelection (undefined if it doesn't apply)
export const legacyAllDefensiveSelection = () =>
	enabled() ? legacyAllDefensiveFormat() : undefined;

export const legacyAllDefensiveFormat = (): AllDefensiveFormat => {
	const format = nativeFeatureOption<string>(
		"perimeterDefenseAllDefensive",
		(key) => g.get(key as any),
	);
	return format === "oneGuard" || format === "gfc" ? format : "none";
};

// Fill numTeams teams of 5 from players sorted best first. "oneGuard": every team has at least one guard (the best guard left takes
// the team's last slot if none made it on score). "gfc": 2 guards, 2 forwards and a center per team (a GF can fill a guard or forward
// slot, an FC a forward or center slot, each player the first open one of his slots). Teams are ranked by the order players are taken,
// so the best scores make the 1st team. Returns fewer players when there aren't enough.
export const fillAllDefensive = <T extends { pos: string }>(
	sortedPlayers: T[],
	numTeams: number,
	format: AllDefensiveFormat,
	perTeam = 5,
): T[][] => {
	const teams: T[][] = [];
	const used = new Set<T>();
	for (let i = 0; i < numTeams; i++) {
		const team: T[] = [];
		if (format === "gfc" && perTeam === 5) {
			const open = { g: 2, f: 2, c: 1 };
			for (const p of sortedPlayers) {
				if (team.length >= perTeam) {
					break;
				}
				if (used.has(p)) {
					continue;
				}
				const slot =
					GUARDS.has(p.pos) && open.g > 0
						? "g"
						: FORWARDS.has(p.pos) && open.f > 0
							? "f"
							: CENTERS.has(p.pos) && open.c > 0
								? "c"
								: undefined;
				if (slot) {
					open[slot] -= 1;
					team.push(p);
					used.add(p);
				}
			}
			// Not enough players at some position: the best players left
			for (const p of sortedPlayers) {
				if (team.length >= perTeam) {
					break;
				}
				if (!used.has(p)) {
					team.push(p);
					used.add(p);
				}
			}
		} else {
			for (const p of sortedPlayers) {
				if (team.length >= perTeam) {
					break;
				}
				if (used.has(p)) {
					continue;
				}
				const isLast = team.length === perTeam - 1;
				if (
					format === "oneGuard" &&
					isLast &&
					!team.some((p2) => TRUE_GUARDS.has(p2.pos)) &&
					!TRUE_GUARDS.has(p.pos)
				) {
					// The last slot is for a guard
					const guard = sortedPlayers.find(
						(p2) => !used.has(p2) && TRUE_GUARDS.has(p2.pos),
					);
					if (guard) {
						team.push(guard);
						used.add(guard);
						continue;
					}
				}
				team.push(p);
				used.add(p);
			}
		}
		teams.push(team);
	}
	return teams;
};
