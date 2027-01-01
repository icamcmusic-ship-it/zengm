import { g } from "../../util/index.ts";

// A player's height (p.hgt) includes the league's height factor and the one for women (generate.ts). This is the height without them, for
// rules in men's inches
export const rawHeight = (hgt: number) =>
	Math.round(
		hgt /
			((g.get("heightFactor") ?? 1) *
				(g.get("gender") === "female" ? 0.92 : 1)),
	);
