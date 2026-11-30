import { assert, test } from "vitest";
import { mergeSameTeamRows } from "./format.ts";

// Defense audit (robustness): a player who left a team and came back in the same season has two rows with that tid
test("rows with the same season, season type and team are summed", () => {
	const rows = [
		{
			season: 2025,
			tid: 3,
			playoffs: false,
			gp: 14,
			min: 300,
			pts: 100,
			per: 15,
		},
		{
			season: 2025,
			tid: 5,
			playoffs: false,
			gp: 10,
			min: 200,
			pts: 50,
			per: 10,
		},
		{
			season: 2025,
			tid: 3,
			playoffs: false,
			gp: 19,
			min: 500,
			pts: 200,
			per: 20,
		},
	];
	const out = mergeSameTeamRows(rows);
	assert.strictEqual(out.length, 2);
	const merged = out.find((row) => row.tid === 3);
	assert.strictEqual(merged.gp, 33);
	assert.strictEqual(merged.pts, 300);
	// (weighted by minutes)
	assert.closeTo(merged.per, (15 * 300 + 20 * 500) / 800, 1e-9);
	assert.strictEqual(mergeSameTeamRows(rows.slice(0, 2)).length, 2);
});
