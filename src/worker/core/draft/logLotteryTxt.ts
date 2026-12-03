import { g, helpers } from "../../util/index.ts";

const logLotteryTxt = (
	tid: number,
	type: "chance" | "moveddown" | "movedup" | "normal",
	number: number,
	// The team the pick came from, when another team owns it: without it, a team holding two lottery picks with tied odds got two
	// identical news lines
	originalTid?: number,
) => {
	let txt = `The <a href="${helpers.leagueUrl([
		"roster",
		`${helpers.getAbbrev(tid)}_${tid}`,
		g.get("season"),
	])}">${g.get("teamInfoCache")[tid]?.name}</a>`;

	if (type === "chance") {
		txt += ` have a ${number.toFixed(
			2,
		)}% chance of getting the top overall pick of the ${g.get(
			"season",
		)} draft.`;
	} else if (type === "movedup") {
		txt += ` moved up in the lottery and will select ${helpers.ordinal(
			number,
		)} overall in the ${g.get("season")} draft.`;
	} else if (type === "moveddown") {
		txt += ` moved down in the lottery and will select ${helpers.ordinal(
			number,
		)} overall in the ${g.get("season")} draft.`;
	} else if (type === "normal") {
		txt += ` will select ${helpers.ordinal(number)} overall in the ${g.get(
			"season",
		)} draft.`;
	}

	if (originalTid !== undefined && originalTid !== tid) {
		const original = g.get("teamInfoCache")[originalTid];
		if (original) {
			txt = `${txt.slice(0, -1)} with the ${original.region} ${original.name}' pick.`;
		}
	}

	return txt;
};

export default logLotteryTxt;
