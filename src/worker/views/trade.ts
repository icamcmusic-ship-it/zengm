import { PLAYER } from "../../common/constants.ts";
import { bySport } from "../../common/sportFunctions.ts";
import { player, team, trade } from "../core/index.ts";
import { idb } from "../db/index.ts";
import { g, helpers } from "../util/index.ts";
import type { TradeSummary, TradeTeams } from "../../common/types.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { orderBy } from "../../common/utils.ts";
import { defineView } from "../util/defineView.ts";
import { getStashedPlayers } from "../core/draftStash/index.ts";
import { needsByPid } from "../core/player/archetypeNeeds.ts";
import type { Need } from "../../common/archetypeFit.ts";
import { featureOn } from "../util/nativeFeatures.ts";
import { getUntouchables } from "../../common/untouchables.ts";
import { getPatience, negotiationOn } from "../core/trade/negotiation.ts";
import { ValueChangeCalculator } from "../core/team/ValueChangeCalculator.ts";

const getSummaryTeam = (summary: TradeSummary, i: 0 | 1) => {
	return {
		name: summary.teams[i].name,
		ovrAfter: summary.teams[i].ovrAfter,
		ovrBefore: summary.teams[i].ovrBefore,
		payrollAfterTrade: summary.teams[i].payrollAfterTrade,
		total: summary.teams[i].total,
		trade: summary.teams[i].trade,
		picks: summary.teams[i]
			.picks as (TradeSummary["teams"][0]["picks"][number] & {
			// Protection builder: the AI's value of this pick with its new condition, as a share of its value without it
			aiValueShare?: number;
		})[],
		notes: summary.teams[i].notes,
		other: i === 0 ? (1 as const) : (0 as const), // Index of other team
	};
};

// Protection builder: how much each of the user's picks with a new protection or swap is worth to the AI team, compared to the
// same pick without it, so the user sees the price of a protection while building it
const addPickConditionValues = async (
	summaryTeam: ReturnType<typeof getSummaryTeam>,
	teams: TradeTeams,
) => {
	const conditions = teams[0].pickConditions ?? [];
	if (conditions.length === 0 || g.get("userTids").includes(teams[1].tid)) {
		return;
	}
	const valueChangeCalculator = new ValueChangeCalculator();
	for (const pick of summaryTeam.picks) {
		const condition = conditions.find((c) => c.dpid === pick.dpid);
		if (!condition) {
			continue;
		}
		const evaluate = (withCondition: boolean) =>
			valueChangeCalculator.evaluate({
				tid: teams[1].tid,
				pidsAdd: [],
				pidsRemove: [],
				dpidsAdd: [pick.dpid],
				dpidsRemove: [],
				tradingPartnerTid: teams[0].tid,
				pickConditions: withCondition ? [condition] : [],
			});
		const without = await evaluate(false);
		if (without > 0) {
			pick.aiValueShare = Math.max(0, (await evaluate(true)) / without);
		}
	}
};

// This relies on vars being populated, so it can't be called in parallel with updateTrade
export const getSummary = async (teams: TradeTeams) => {
	const summary = await trade.summary(teams);
	const summary2 = {
		enablePropose:
			!summary.warning &&
			(teams[0].pids.length > 0 ||
				teams[0].dpids.length > 0 ||
				teams[1].pids.length > 0 ||
				teams[1].dpids.length > 0),
		warning: summary.warning,
		warningAmount: summary.warningAmount,
		teams: [getSummaryTeam(summary, 0), getSummaryTeam(summary, 1)] as const,
	};
	await addPickConditionValues(summary2.teams[0], teams);
	return summary2;
};

// Validate that the stored player IDs correspond with the active team ID
const validateTeams = async () => {
	const { teams } = helpers.deepCopy(await trade.get());

	if (teams[0].tid !== g.get("userTid")) {
		teams[0] = {
			tid: g.get("userTid"),
			pids: [],
			pidsExcluded: [],
			dpids: [],
			dpidsExcluded: [],
		};
	}

	const allTeams = await idb.cache.teams.getAll();
	const t1 = allTeams.find((t) => t.tid === teams[1].tid);
	if (!t1 || teams[1].tid === g.get("userTid") || t1.disabled) {
		// Invalid trading partner
		const newT1 = allTeams.find(
			(t) => t.tid !== g.get("userTid") && !t.disabled,
		);
		if (newT1) {
			teams[1] = {
				tid: newT1.tid,
				pids: [],
				pidsExcluded: [],
				dpids: [],
				dpidsExcluded: [],
			};
		}
	}

	return trade.updatePlayers(teams);
};

export default defineView({
	id: "trade",
	load: async ({ updateEvents }) => {
		const teams = await validateTeams();
		// Draft-and-stash: rights to players abroad are listed with the roster
		const userRosterAll = [
			...(await idb.cache.players.indexGetAll(
				"playersByTid",
				g.get("userTid"),
			)),
			...(await getStashedPlayers(g.get("userTid"))),
		];
		const userPicks = await idb.merged.draftPicks.getAll({
			tid: g.get("userTid"),
		});
		const attrs = [
			"pid",
			"firstName",
			"lastName",
			"age",
			"contract",
			"draft",
			"injury",
			"watch",
			"untradable",
			"jerseyNumber",
		] as const;
		const ratings = ["ovr", "pot", "skills", "badges", "pos"] as const;
		const stats = bySport({
			baseball: ["gp", "keyStats", "war"],
			basketball: ["gp", "min", "pts", "trb", "ast", "per"],
			football: ["gp", "keyStats", "av"],
			hockey: ["gp", "keyStats", "ops", "dps", "ps"],
		} as const);
		const userRoster = addFirstNameShort(
			await player.formatAll(userRosterAll, {
				attrs,
				ratings,
				stats,
				season: g.get("season"),
				tid: g.get("userTid"),
				showNoStats: true,
				showRookies: true,
				fuzz: true,
			}),
		);

		const isStashed = (rosterAll: typeof userRosterAll, pid: number) =>
			rosterAll.some((p) => p.pid === pid && p.tid === PLAYER.STASHED);

		const userRosterWithIncluded = userRoster.map((p) => ({
			...p,
			stashed: isStashed(userRosterAll, p.pid),
			included: teams[0].pids.includes(p.pid),
			excluded: teams[0].pidsExcluded.includes(p.pid),
			fillsNeeds: undefined as Need[] | undefined,
		}));

		const userPicks2 = await Promise.all(
			userPicks.map(async (dp) => {
				return {
					...dp,
					desc: await helpers.pickDesc(dp, "short"),
					included: teams[0].dpids.includes(dp.dpid),
					excluded: teams[0].dpidsExcluded.includes(dp.dpid),
				};
			}),
		);

		const otherTid = teams[1].tid;
		const otherRosterAll = [
			...(await idb.cache.players.indexGetAll("playersByTid", otherTid)),
			...(await getStashedPlayers(otherTid)),
		];
		const otherPicks = await idb.merged.draftPicks.getAll({ tid: otherTid });
		const t = await team.getFormatted({
			tid: otherTid,
			season: g.get("season"),
			attrs: ["strategy"],
			seasonAttrs: ["won", "lost", "tied", "otl"],
			addDummySeason: true,
		});

		if (t === undefined) {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = {
				errorMessage: `Invalid team ID "${otherTid}".`,
			};
			return returnValue;
		}

		const otherRoster = addFirstNameShort(
			await player.formatAll(otherRosterAll, {
				attrs,
				ratings,
				stats,
				season: g.get("season"),
				tid: otherTid,
				showNoStats: true,
				showRookies: true,
				fuzz: true,
			}),
		);

		// Archetypes: the user's roster needs each of his players fills ("Fills a need")
		const needs = await needsByPid(otherRosterAll);
		// AI Untouchables: the franchise players this team only trades when overwhelmed
		const untouchables = featureOn("aiUntouchables")
			? getUntouchables(
					otherRosterAll
						.filter((p) => p.tid === otherTid)
						.map((p) => ({
							pid: p.pid,
							value: p.value,
							age: g.get("season") - p.born.year,
						})),
					t.strategy,
				)
			: undefined;
		const otherRosterWithIncluded = otherRoster.map((p) => ({
			...p,
			...(untouchables?.has(p.pid)
				? { untouchable: untouchables.get(p.pid) }
				: {}),
			stashed: isStashed(otherRosterAll, p.pid),
			included: teams[1].pids.includes(p.pid),
			excluded: teams[1].pidsExcluded.includes(p.pid),
			fillsNeeds: needs[p.pid] as Need[] | undefined,
		}));

		const otherPicks2 = await Promise.all(
			otherPicks.map(async (dp) => {
				return {
					...dp,
					desc: await helpers.pickDesc(dp, "short"),
					included: teams[1].dpids.includes(dp.dpid),
					excluded: teams[1].dpidsExcluded.includes(dp.dpid),
				};
			}),
		);

		const summary = await getSummary(teams); // Always run this, for multi team mode

		let teams2: {
			name: string;
			region: string;
			tid: number;
		}[] = (await idb.cache.teams.getAll())
			.filter((t) => !t.disabled && t.tid !== g.get("userTid"))
			.map((t) => ({
				name: t.name,
				region: t.region,
				tid: t.tid,
			}));

		teams2 = orderBy(teams2, ["region", "name", "tid"]);

		const userTeamName = `${
			g.get("teamInfoCache")[g.get("userTid")]?.region
		} ${g.get("teamInfoCache")[g.get("userTid")]?.name}`;

		return {
			userDpids: teams[0].dpids,
			userDpidsExcluded: teams[0].dpidsExcluded,
			userPicks: userPicks2,
			userPids: teams[0].pids,
			userPidsExcluded: teams[0].pidsExcluded,
			userRoster: userRosterWithIncluded,
			otherDpids: teams[1].dpids,
			otherDpidsExcluded: teams[1].dpidsExcluded,
			otherPicks: otherPicks2,
			otherPids: teams[1].pids,
			otherPidsExcluded: teams[1].pidsExcluded,
			otherRoster: otherRosterWithIncluded,
			otherTid,
			stats,
			strategy: t.strategy,
			summary,
			won: t.seasonAttrs.won,
			lost: t.seasonAttrs.lost,
			teams: teams2,
			tied: t.seasonAttrs.tied,
			otl: t.seasonAttrs.otl,
			userTeamName,
			otherTeamsWantToHire: g.get("otherTeamsWantToHire"),
			forceTrade: false,
			numDraftRounds: g.get("numDraftRounds"),
			multiTeamMode: g.get("userTids").length > 1,
			resetMessage: updateEvents.has("undoTrade"),
			// Trade Negotiation: the GM's patience with the user's offers
			patience: negotiationOn() ? await getPatience(otherTid) : undefined,
		};
	},
});
