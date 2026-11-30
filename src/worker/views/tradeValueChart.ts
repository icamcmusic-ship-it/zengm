import { featureOffError, featureOn } from "../util/nativeFeatures.ts";
import { idb } from "../db/index.ts";
import { g, helpers } from "../util/index.ts";
import { player } from "../core/index.ts";
import { defineView } from "../util/defineView.ts";
import { validateTeam } from "../util/processInputs.ts";
import type { RouteParams } from "../../ui/router/types.ts";
import { ValueChangeCalculator } from "../core/team/ValueChangeCalculator.ts";
import { explainAsset } from "../core/trade/explain.ts";
import { getUntouchables } from "../../common/untouchables.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { orderBy } from "../../common/utils.ts";

const processInputs = (params: RouteParams<"tradeValueChart">) => {
	return { tid: validateTeam(params.team) };
};

// Trade Value Chart (League Extras): every player and first round pick, ranked by the trade value the chosen team's AI puts on
// it (what it would give up to get him, or what losing its own player costs it), with the terms behind the number
export default defineView({
	id: "tradeValueChart",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		const featureOff = featureOffError("tradeValueChart");
		if (featureOff) {
			return featureOff;
		}
		if (
			!updateEvents.has("firstRun") &&
			!updateEvents.has("playerMovement") &&
			!updateEvents.has("gameSim") &&
			!updateEvents.has("newPhase") &&
			inputs.tid === prevInputs?.tid
		) {
			return;
		}

		const { tid } = inputs;
		const userTid = g.get("userTid");
		const season = g.get("season");
		const t = await idb.cache.teams.get(tid);
		const tradingPartnerTid = tid === userTid ? undefined : userTid;
		const valueChangeCalculator = new ValueChangeCalculator({ quick: true });

		const playersRaw = await idb.cache.players.indexGetAll("playersByTid", [
			0,
			Infinity,
		]);
		const untouchablesByTid = new Map<number, Map<number, string>>();
		if (featureOn("aiUntouchables")) {
			for (const t2 of await idb.cache.teams.getAll()) {
				if (t2.disabled || g.get("userTids").includes(t2.tid)) {
					continue;
				}
				untouchablesByTid.set(
					t2.tid,
					getUntouchables(
						playersRaw
							.filter((p) => p.tid === t2.tid)
							.map((p) => ({
								pid: p.pid,
								value: p.value,
								age: season - p.born.year,
							})),
						t2.strategy,
					),
				);
			}
		}

		const termsOf = (
			detail: Parameters<typeof explainAsset>[0] | undefined,
			give: boolean,
		) =>
			detail
				? explainAsset(
						detail,
						give ? "give" : "receive",
						t?.strategy ?? "rebuilding",
						"",
						Math.max(detail.tradeValue, 1e-9),
						g.get("godMode"),
					)
						.terms.filter((term) => term.key !== "value")
						.map((term) => term.text)
				: [];

		const players = addFirstNameShort(
			await player.formatAll(playersRaw, {
				attrs: [
					"pid",
					"tid",
					"abbrev",
					"firstName",
					"lastName",
					"age",
					"contract",
					"injury",
					"jerseyNumber",
					"draft",
				],
				ratings: ["ovr", "pot", "skills", "badges", "pos"],
				season,
				showNoStats: true,
				showRookies: true,
				fuzz: true,
			}),
		);

		const rows = [];
		for (const p of players) {
			const own = p.tid === tid;
			const result = await valueChangeCalculator.explain({
				tid,
				pidsAdd: own ? [] : [p.pid],
				pidsRemove: own ? [p.pid] : [],
				dpidsAdd: [],
				dpidsRemove: [],
				tradingPartnerTid: own ? tradingPartnerTid : p.tid,
			});
			const detail = own ? result.remove[0] : result.add[0];
			rows.push({
				type: "player" as const,
				key: `p${p.pid}`,
				...p,
				tradeValue: own ? -result.dv : result.dv,
				own,
				untouchable: untouchablesByTid.get(p.tid)?.get(p.pid),
				terms: termsOf(detail, own),
			});
		}

		const picks = (await idb.cache.draftPicks.getAll()).filter(
			(dp) => dp.round === 1 && typeof dp.season === "number",
		);
		const pickRows = [];
		for (const dp of picks) {
			const own = dp.tid === tid;
			const result = await valueChangeCalculator.explain({
				tid,
				pidsAdd: [],
				pidsRemove: [],
				dpidsAdd: own ? [] : [dp.dpid],
				dpidsRemove: own ? [dp.dpid] : [],
				tradingPartnerTid: own ? tradingPartnerTid : dp.tid,
			});
			const detail = own ? result.remove[0] : result.add[0];
			pickRows.push({
				type: "pick" as const,
				key: `dp${dp.dpid}`,
				dpid: dp.dpid,
				tid: dp.tid,
				abbrev: g.get("teamInfoCache")[dp.tid]?.abbrev ?? "",
				desc: await helpers.pickDesc(dp, "short"),
				tradeValue: own ? -result.dv : result.dv,
				own,
				terms: termsOf(detail, own),
			});
		}

		const all = orderBy([...rows, ...pickRows], "tradeValue", "desc");
		const max = Math.max(all[0]?.tradeValue ?? 1, 1e-9);

		return {
			abbrev: g.get("teamInfoCache")[tid]?.abbrev ?? "",
			challengeNoRatings: g.get("challengeNoRatings"),
			strategy: t?.strategy,
			tid,
			userTid,
			// 100 for the most valuable asset
			rows: all.map((row, i) => ({
				...row,
				rank: i + 1,
				index: Math.round((1000 * row.tradeValue) / max) / 10,
			})),
		};
	},
});
