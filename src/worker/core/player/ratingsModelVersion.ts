// Versioned changes to how ovr (Sim-Calibrated Ovr's weights) and the stored skill labels are computed from ratings. A league whose
// ratingsModelVersion game attribute is older (undefined in every league from before the first one) gets every non-retired player's
// ovr, pot, skills and value recomputed once when it is loaded (worker/util/beforeView.ts), the same conversion as turning Sim-Calibrated
// Ovr on (updateExpandedRatingsForLeague). Without it, ovrs would only move at each player's next development.
//
// Versions:
// 1: the ratings audit's re-fit of Sim-Calibrated Ovr on the whole current game sim (docs/ratings-audit.md, recommendation 1) and the
//    V label reading the sim's usage (recommendation 10)
// 2: ratings audit 2 (docs/ratings-audit-2.md): ovr re-fit on the sim with its at-rim, jumper style and mid-range changes and the sim
//    audit's changes, from the whole-game study (traits and badges on, fg/tp moved with csh/dsh)
import { g } from "../../util/index.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import updateExpandedRatingsForLeague from "./updateExpandedRatingsForLeague.ts";

export const RATINGS_MODEL_VERSION = 2;

// Returns true when it recomputed (the caller flushes)
export const ensureRatingsModel = async () => {
	if (__SPORT !== "basketball") {
		return false;
	}
	const version = g.get("ratingsModelVersion") ?? 0;
	if (version >= RATINGS_MODEL_VERSION) {
		return false;
	}
	await updateExpandedRatingsForLeague();
	await setGameAttributes({ ratingsModelVersion: RATINGS_MODEL_VERSION });
	return true;
};
