import { assert, beforeEach, test } from "vitest";
import { resetG } from "../../../test/helpers.ts";
import { g } from "../../util/index.ts";
import logLotteryTxt from "./logLotteryTxt.ts";

beforeEach(() => {
	resetG();
});

// Bug sweep: a team holding two lottery picks with tied odds got two identical "have a N% chance" news lines
test("a pick owned by another team names the team it came from", () => {
	const own = logLotteryTxt(1, "chance", 8.11, 1);
	const via = logLotteryTxt(1, "chance", 8.11, 2);
	assert.notStrictEqual(own, via);
	assert.match(own, /draft\.$/);
	assert.notInclude(own, " pick.");
	const t2 = g.get("teamInfoCache")[2]!;
	assert.include(via, `draft with the ${t2.region} ${t2.name}' pick.`);
	assert.include(
		logLotteryTxt(1, "movedup", 3, 2),
		`with the ${t2.region} ${t2.name}' pick.`,
	);
	assert.notInclude(logLotteryTxt(1, "normal", 3), "' pick");
});
