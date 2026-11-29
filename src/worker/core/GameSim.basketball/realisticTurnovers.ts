// Realistic Turnovers (the realisticTurnovers setting of the League extras, see docs/native-features.md): with the other new-league
// settings the sim had about 16.5 turnovers per team game, against about 14.5 in the modern NBA. With the setting on, the turnover
// chance of every possession (and with it the shot-clock violation tendency of the realistic possession model, which reads it) is
// scaled down, and the share of turnovers that are steals scaled up so steals stay where they were. Only multiplications: with the
// setting off nothing here is used and the same random numbers are drawn.
export const TURNOVERS = {
	// The turnover chance of a possession
	// (sim audit rec 6: 0.875 -> 0.78, TOV% 15.2 -> the NBA's ~12.5-13 with the re-fitted presets; steals × 1.36 so they rise a little,
	// 7.0 -> ~7.5 a game, the NBA's 7.5-8.2)
	tovMult: 0.78,
	// The chance that a turnover is a steal (about 1 / tovMult, so steals per game stay the same)
	stlMult: 1.36,
	// Who commits it (pickTurnoverPlayer): carelessness (the turnovers composite) to this power, times ball-handling responsibility, the
	// usage composite and (with Spacing & Shot Creation) the creation composite to these powers
	carelessPower: 1,
	usagePower: 1.5,
	creationPower: 0.5,
};
