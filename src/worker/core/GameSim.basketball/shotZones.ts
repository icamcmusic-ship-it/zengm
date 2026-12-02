// Shot Zones (League extras, see docs/native-features.md): each shot's sub-zone (dunk / layup / cut at the rim, short mid-range and
// floaters vs long twos, corner vs above-the-break threes), a small make shift by sub-zone (centered on the league so totals stay put)
// and an expected FG% (xFG) for shot quality. With the setting off none of this runs and the sim draws no extra random number.
import { SHOT_ZONE_INDEX } from "../../../common/advStats.ts";

export const SZ = {
	// Corner threes: share of a three that is from the corner (catch-and-shoot role players who don't handle the ball much go there)
	cornerBase: 0.11,
	cornerAssisted: 0.17,
	cornerLowDrb: 0.14,
	cornerMin: 0.02,
	cornerMax: 0.65,
	// (offense audit S4: by his usage rank in the five, from the top (-cornerRole/2) to the lowest (+cornerRole/2): spot-up role players
	// stand in the corners, the lead handler above the break)
	cornerRole: 0.26,
	// Make bonus of a corner three (shorter shot), minus the league's corner share times it on every three, so 3P% stays put
	// (sim audit 3 #1: 0.04 -> 0.025, corner 3P% was 41.9 vs the NBA's ~39)
	// (second pass: 0.025 -> 0.015, corner 3P% 40.3)
	cornerMake: 0.015,
	cornerRef: 0.24,
	// Mid-range: share that is a short (4-14 ft) shot or floater, more for small, quick players with a floater/touch
	shortBase: 0.38,
	shortSmall: 0.18,
	shortFloater: 0.22,
	shortMin: 0.15,
	shortMax: 0.8,
	// (offense audit S3: a big's non-rim twos are mostly short: hooks and push shots, + shortBig × his size from 6'7" to 7'2")
	shortBig: 0.3,
	shortAssisted: -0.06,
	shortSelf: 0.06,
	// Make of a short mid-range shot: his floater/touch vs the league's (on short shots), so the league's mid-range FG% stays put
	shortMake: 0.12,
	floaterRef: 0.5,
	// At the rim: dunk share (dunk rating, size, explosiveness), cut share of assisted finishes (movers) and the make shifts (relative to
	// a layup), centered by rimRef
	dunkBase: -0.05,
	dunkSlope: 0.6,
	dunkMax: 0.6,
	// (offense audit S6: an assisted rim finish by a big (lobs, rolls) is a dunk more often: + dunkAssistedBig × his size)
	// (sim audit 3 #7: 0.25 -> 0.35, centers' dunks were 18.5% of their shots vs rim-runners' 25-40%)
	dunkAssistedBig: 0.35,
	cutAssisted: 0.22,
	cutMover: 0.18,
	cutSelf: 0.03,
	// (sim audit rec 4/A4: 0.14 -> 0.30, so a dunk is a better shot, ~90% as in the NBA, not a relabeled layup; rimRef re-centered)
	dunkMake: 0.3,
	// (sim audit 3, second pass: cutMake 0.06 -> 0.13, cut PPP 1.23 vs the NBA's 1.25-1.32; rimRef re-centered)
	cutMake: 0.13,
	rimRef: 0.09,
	// Expected FG% by sub-zone (league average on an average defense, unassisted), and its adjustments: team and on-ball defense, an
	// assist, spacing, a rushed shot
	// (sim audit 3 #8: the rim sub-zones +0.04, so the protectors' rim FG% vs xFG averages about zero; it was 1-9 points above xFG
	// in every idef and height quintile)
	xfgBase: [0.75, 0.62, 0.67, 0.7, 0.39, 0.413, 0.413, 0.368, 0.333],
	xfgTeamDef: 0.25,
	xfgDefRef: 0.47,
	xfgDefender: 0.06,
	xfgDefenderRef: 0.47,
	xfgAssist: 0.03,
	xfgSpacing: 0.03,
};

const clamp = (x: number, lo: number, hi: number) =>
	x < lo ? lo : x > hi ? hi : x;

type Ratings = Record<string, number | undefined> | undefined;

// A player's zone tendencies, computed once per game from his raw ratings (the floater sub-rating when there is one)
export type ShotZoneProfile = {
	corner: number;
	cornerAssisted: number;
	short: number;
	floater: number;
	dunk: number;
	mover: number;
	// 0 (6'7" and below) to 1 (7'2"), from the height rating
	big: number;
};

export const shotZoneProfile = (r: Ratings): ShotZoneProfile => {
	const v = (key: string, def = 50) => r?.[key] ?? def;
	const drbN = clamp((v("drb") - 30) / 50, 0, 1);
	const small = clamp((60 - v("hgt")) / 35, 0, 1);
	const spdN = clamp((v("spd") - 35) / 50, 0, 1);
	// floater/touch sub-rating if present, otherwise a blend of shooting and inside touch
	const floater = clamp((r?.flt ?? (v("fg") + v("ins")) / 2) / 100, 0, 1);
	const big = clamp((v("hgt") - 55) / 20, 0, 1);
	const corner = SZ.cornerBase + SZ.cornerLowDrb * (1 - drbN);
	const dunk = clamp(
		SZ.dunkBase +
			(SZ.dunkSlope *
				(v("dnk") / 100) *
				(0.5 * v("hgt") + 0.25 * v("jmp") + 0.25 * v("stre"))) /
				60,
		0,
		SZ.dunkMax,
	);
	return {
		corner,
		cornerAssisted: corner + SZ.cornerAssisted,
		short: clamp(
			SZ.shortBase +
				SZ.shortSmall * small * (0.5 + 0.5 * spdN) +
				SZ.shortFloater * (floater - 0.5) +
				SZ.shortBig * big,
			SZ.shortMin,
			SZ.shortMax,
		),
		floater,
		dunk,
		mover: spdN,
		big,
	};
};

// The sub-zone of a shot (u: one random number) and its make shift
export const pickShotZone = (
	type: "threePointer" | "midRange" | "atRim",
	prof: ShotZoneProfile,
	assisted: boolean,
	u: number,
	// his usage rank in the five, 0 (the top) to 1 (the lowest); 0.5 when unknown
	role = 0.5,
) => {
	if (type === "threePointer") {
		const pCorner = clamp(
			(assisted ? prof.cornerAssisted : prof.corner) +
				SZ.cornerRole * (role - 0.5),
			SZ.cornerMin,
			SZ.cornerMax,
		);
		const corner = u < pCorner;
		return {
			zone: corner ? SHOT_ZONE_INDEX.corner3 : SHOT_ZONE_INDEX.ab3,
			make: SZ.cornerMake * ((corner ? 1 : 0) - SZ.cornerRef),
		};
	}
	if (type === "midRange") {
		// (sim audit 3, second pass: an assisted mid-range shot is more often a catch-and-shoot long two, an unassisted one a floater or a
		// short pull-up; short mid-range makes were 68% assisted vs the NBA's ~45-55%)
		const short =
			u <
			clamp(
				prof.short + (assisted ? SZ.shortAssisted : SZ.shortSelf),
				SZ.shortMin,
				SZ.shortMax,
			);
		return {
			zone: short ? SHOT_ZONE_INDEX.short : SHOT_ZONE_INDEX.long,
			make: short ? SZ.shortMake * (prof.floater - SZ.floaterRef) : 0,
		};
	}
	const pCut = assisted
		? SZ.cutAssisted + SZ.cutMover * prof.mover
		: SZ.cutSelf;
	const dunk = assisted
		? Math.min(SZ.dunkMax, prof.dunk + SZ.dunkAssistedBig * prof.big)
		: prof.dunk;
	if (u < dunk) {
		return { zone: SHOT_ZONE_INDEX.dunk, make: SZ.dunkMake - SZ.rimRef };
	}
	if (u < dunk + pCut) {
		return { zone: SHOT_ZONE_INDEX.cut, make: SZ.cutMake - SZ.rimRef };
	}
	return { zone: SHOT_ZONE_INDEX.layup, make: -SZ.rimRef };
};

// Expected FG% of a shot: from where it is, the defense (team and his man), an assist, spacing (and a rushed shot), not who shoots it
export const expectedFg = (
	zone: number,
	teamDefense: number,
	defenderDefense: number | undefined,
	assisted: boolean,
	spacing: number,
	rushFactor: number,
) => {
	let x =
		SZ.xfgBase[zone]! -
		SZ.xfgTeamDef * (teamDefense - SZ.xfgDefRef) +
		(assisted ? SZ.xfgAssist : 0) +
		SZ.xfgSpacing * spacing;
	if (defenderDefense !== undefined) {
		x -= SZ.xfgDefender * (defenderDefense - SZ.xfgDefenderRef);
	}
	return clamp(x * rushFactor, 0.01, 0.99);
};
