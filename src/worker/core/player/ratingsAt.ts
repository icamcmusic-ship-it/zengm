// A player can have more than one ratings row in a season: an injury that takes ratings adds a row mid-season (writePlayerStats.ts,
// injuryRecovery.ts), and a pot/ovr refresh can too. ratings.find(r => r.season === season) returns the first one, from before the injury.
// Use this to get the row that was in effect at the end of the season (the last one), or the first one for where the season started.

export const ratingsAt = <Row extends { season: number }>(
	p: { ratings: readonly Row[] },
	season: number,
	which: "last" | "first" = "last",
): Row | undefined =>
	which === "last"
		? p.ratings.findLast((r) => r.season === season)
		: p.ratings.find((r) => r.season === season);
