import {
	getContractSummary,
	getContractSummaryOrThrow,
} from "../contract/index.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { getRightsTid } from "../draftStash/index.ts";
import { player } from "../index.ts";
import { idb } from "../../db/index.ts";
import {
	g,
	helpers,
	logEvent,
	toUI,
	updatePlayMenu,
} from "../../util/index.ts";
import {
	type DraftPick,
	type EventBBGMWithoutKey,
	type DraftPickProtection,
	type Player,
	type Team,
	type TeamSeason,
	type TradeEventTeams,
	type TradeTeams,
} from "../../../common/types.ts";
import {
	getTradePickConditions,
	protectionText,
} from "../../../common/draftPickConditions.ts";
import { getTeammateJerseyNumbers } from "../player/genJerseyNumber.ts";
import { recomputeLocalUITeamOvrs } from "../../util/recomputeLocalUITeamOvrs.ts";
import {
	getUnusedDisabledPlayerExceptions,
	pickTradeDisabledPlayerException,
	recordTradeDisabledPlayerException,
} from "../contract/capExceptions.ts";
import getPayroll from "../team/getPayroll.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import {
	grantTradeException,
	pickTradeException,
	tradeExceptionAmount,
	tradeExceptionsEnabled,
	spendTradeException,
} from "./tradeExceptions.ts";
import { getMatchingSalaryOut } from "./summary.ts";
import { DEADLINE_WEEK, getDaysToDeadline } from "./deadline.ts";

export const assertOwnership = async (
	tids: readonly [number, number],
	pids: readonly [number[], number[]],
	dpids: readonly [number[], number[]],
) => {
	const seenPids = new Set<number>();
	const seenDpids = new Set<number>();
	for (const j of [0, 1] as const) {
		for (const pid of pids[j]) {
			if (seenPids.has(pid)) {
				throw new Error(`Player ${pid} is in the trade twice`);
			}
			seenPids.add(pid);
			const p = await idb.cache.players.get(pid);
			if (!p || getRightsTid(p) !== tids[j]) {
				throw new Error(
					`Player ${pid} does not belong to team ${tids[j]}, so it can't trade him`,
				);
			}
		}
		for (const dpid of dpids[j]) {
			if (seenDpids.has(dpid)) {
				throw new Error(`Draft pick ${dpid} is in the trade twice`);
			}
			seenDpids.add(dpid);
			const dp = await idb.cache.draftPicks.get(dpid);
			if (!dp || dp.tid !== tids[j]) {
				throw new Error(
					`Draft pick ${dpid} does not belong to team ${tids[j]}, so it can't trade it`,
				);
			}
		}
	}
};

// Each side's share of the trade value, by the AI's math from each team's point of view, averaged: 0.5 each for a trade both teams
// see as even. Before the assets move
export const getExpectedShare = async (
	teams: TradeTeams,
): Promise<[number, number] | undefined> => {
	const vcc = new ValueChangeCalculator({ quick: true });
	const shares: number[] = [];
	for (const j of [0, 1] as const) {
		const k = j === 0 ? 1 : 0;
		const conditions = getTradePickConditions(teams);
		const got = await vcc.evaluate({
			tid: teams[j].tid,
			pidsAdd: teams[k].pids,
			pidsRemove: [],
			dpidsAdd: teams[k].dpids,
			dpidsRemove: [],
			tradingPartnerTid: teams[k].tid,
			pickConditions: conditions,
		});
		const gave = -(await vcc.evaluate({
			tid: teams[j].tid,
			pidsAdd: [],
			pidsRemove: teams[j].pids,
			dpidsAdd: [],
			dpidsRemove: teams[j].dpids,
			tradingPartnerTid: teams[k].tid,
			pickConditions: conditions,
		}));
		const total = Math.max(0, got) + Math.max(0, gave);
		if (total <= 0) {
			return;
		}
		shares.push(Math.max(0, got) / total);
	}
	const share0 = (shares[0]! + (1 - shares[1]!)) / 2;
	return [
		Math.round(share0 * 1000) / 1000,
		Math.round((1 - share0) * 1000) / 1000,
	];
};

// Trade Restrictions (League Extras): games a player traded during the season can't be traded again. In the offseason the
// lock is the rest of the phase instead (isUntradable)
export const getTradedPlayerLockGames = () =>
	Math.max(1, Math.round(0.07 * g.get("numGames")));

const processTrade = async (
	rawTeams: TradeTeams,
	initialHash: string | undefined,
	options: {
		note?: string;
		draftNightMoves?: Extract<
			EventBBGMWithoutKey,
			{ type: "trade" }
		>["draftNightMoves"];
		// Links the legs of one multi-team trade (Transactions and Trade Grader show them together)
		multiId?: number;
		// Called with the trade event's id
		onEid?: (eid: number) => void;
	} = {},
) => {
	const tids: [number, number] = [rawTeams[0].tid, rawTeams[1].tid];
	const pids: [number[], number[]] = [rawTeams[0].pids, rawTeams[1].pids];
	const dpids: [number[], number[]] = [rawTeams[0].dpids, rawTeams[1].dpids];

	// The single choke point for every trade, so it checks ownership itself rather than trusting its caller: a stale or
	// mis-built trade must not move a third team's player or pick, or the same asset twice
	await assertOwnership(tids, pids, dpids);

	// Trade Grader: each side's share of the trade value at the time, for its "expected" grade
	let expectedShare: [number, number] | undefined;
	if (__SPORT === "basketball" && featureOn("tradeGrader")) {
		try {
			expectedShare = await getExpectedShare(rawTeams);
		} catch (error) {
			console.error(error);
		}
	}

	// Picks traded with a new condition. For a swap, the pick itself stays put and only the swap right moves
	const conditions = new Map(
		getTradePickConditions(rawTeams).map((c) => [c.dpid, c]),
	);
	const swapDpids = new Set<number>();
	const conditionedDpids: number[] = [];
	// Picks whose existing protection was changed in this trade, with the protection before
	const amendedProtections = new Map<number, DraftPickProtection>();
	// Picks in the trade that carry a protection or swap afterwards, new or not. Once the draft order resolves those, the trade can't be undone
	const dpidsWithConditions = new Set<number>();

	const teams: TradeEventTeams = [
		{
			assets: [],
		},
		{
			assets: [],
		},
	];

	const playerTransactionInfo = new Map<Player, { fromTid: number }>();
	const playersToSaveAll: Player[] = [];

	const undoInfoPlayers = new Map<
		number,
		{
			jerseyNumber: string | undefined;
			ptModifier: number;
			rosterOrder: number;
			loadManagement?: true;
			gamesUntilTradable: number;
			signAndTrade?: Player["signAndTrade"];
		}
	>();
	type UndoInfoTeams = {
		depth?: Team["depth"];
		numPlayersTradedAway?: TeamSeason["numPlayersTradedAway"];
	};
	const undoInfoTeams: [UndoInfoTeams, UndoInfoTeams] = [{}, {}];

	// Salary cap exceptions: a team over the cap taking in an expiring contract with its disabled player exception (the same rule as
	// trade/summary.ts), worked out before the players move and recorded after
	const disabledPlayerUses: {
		tid: number;
		pid: number;
		amount: number;
		previous: Team["capExceptions"];
	}[] = [];
	for (const j of [0, 1] as const) {
		const k = j === 0 ? 1 : 0;
		const t = await idb.cache.teams.get(tids[j]);
		if (!t || getUnusedDisabledPlayerExceptions(t).length === 0) {
			continue;
		}
		const salaries = async (pidList: number[]) =>
			(await idb.merged.players.getAll({ pids: pidList })).map((p) => {
				const contract = getContractSummary(p);
				return {
					pid: p.pid,
					amount: contract?.amount ?? 0,
					exp: contract?.exp ?? g.get("season"),
				};
			});
		const received = await salaries(pids[k]);
		const sentTotal = (await salaries(pids[j])).reduce(
			(sum, p) => sum + p.amount,
			0,
		);
		const receivedTotal = received.reduce((sum, p) => sum + p.amount, 0);
		const payrollBefore = await getPayroll(tids[j]);
		// Fits without it
		if (
			payrollBefore + receivedTotal - sentTotal <= g.get("salaryCap") ||
			(sentTotal > 0 &&
				Math.floor((100 * receivedTotal) / sentTotal) <=
					g.get("softCapTradeSalaryMatch"))
		) {
			continue;
		}
		const pid = pickTradeDisabledPlayerException(
			t,
			payrollBefore,
			received,
			sentTotal,
		);
		const amount = received.find((p) => p.pid === pid)?.amount;
		if (pid !== undefined && amount !== undefined) {
			disabledPlayerUses.push({
				tid: tids[j],
				pid,
				amount,
				previous: helpers.deepCopy(t.capExceptions),
			});
		}
	}

	// Trade Exceptions (League Extras): an exception used to take in a player without matching salary, and a new one for salary
	// sent out and not taken back, worked out before the players move and recorded after. Undo restores both teams' exceptions
	const tradeExceptionChanges: {
		tid: number;
		use?: { id: number; amount: number };
		grant: number;
	}[] = [];
	const capExceptionsBefore = new Map<number, Team["capExceptions"]>();
	if (tradeExceptionsEnabled()) {
		for (const j of [0, 1] as const) {
			const k = j === 0 ? 1 : 0;
			const t = await idb.cache.teams.get(tids[j]);
			if (!t) {
				continue;
			}
			capExceptionsBefore.set(tids[j], helpers.deepCopy(t.capExceptions));
			const amountOf = (p: Player) => getContractSummary(p)?.amount ?? 0;
			const out = await idb.merged.players.getAll({ pids: pids[j] });
			const received = (await idb.merged.players.getAll({ pids: pids[k] }))
				.filter((p) => p.tid !== PLAYER.STASHED)
				.map((p) => ({ pid: p.pid, amount: amountOf(p) }));
			const sentTotal = out
				.filter((p) => p.tid !== PLAYER.STASHED)
				.reduce((sum, p) => sum + amountOf(p), 0);
			const sentMatching = out
				.filter((p) => p.tid !== PLAYER.STASHED)
				.reduce((sum, p) => sum + getMatchingSalaryOut(p, amountOf(p)), 0);
			const receivedTotal = received.reduce((sum, p) => sum + p.amount, 0);
			const payrollBefore = await getPayroll(tids[j]);
			const payrollAfter = payrollBefore + receivedTotal - sentTotal;
			let use;
			if (
				payrollAfter > g.get("salaryCap") &&
				!(
					sentMatching > 0 &&
					Math.floor((100 * receivedTotal) / sentMatching) <=
						g.get("softCapTradeSalaryMatch")
				) &&
				!disabledPlayerUses.some((x) => x.tid === tids[j])
			) {
				const picked = pickTradeException(
					t,
					payrollBefore,
					received,
					sentMatching,
				);
				if (picked) {
					use = { id: picked.id, amount: picked.amount };
				}
			}
			const grant = tradeExceptionAmount({
				payrollAfter,
				sentTotal,
				receivedTotal,
				salaryCap: g.get("salaryCap"),
				minContract: g.get("minContract"),
			});
			if (use || grant > 0) {
				tradeExceptionChanges.push({ tid: tids[j], use, grant });
			}
		}
	}

	for (const j of [0, 1] as const) {
		const k = j === 0 ? 1 : 0;

		let teamSeason;
		if (pids[j].length > 0) {
			teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsBySeasonTid",
				[g.get("season"), tids[j]],
			);
		}

		undoInfoTeams[j].depth = (await idb.cache.teams.get(tids[j]))?.depth;
		if (teamSeason) {
			undoInfoTeams[j].numPlayersTradedAway = teamSeason.numPlayersTradedAway;
		}

		const players = await idb.merged.players.getAll({ pids: pids[j] });
		if (players.length !== pids[j].length) {
			throw new Error("Invalid pid");
		}

		const duringSeason = g.get("phase") <= PHASE.PLAYOFFS;

		const playersToSave = [];
		for (const p of players) {
			// Draft-and-stash: his rights change hands, he stays abroad
			const stashed = p.tid === PLAYER.STASHED && p.stash !== undefined;
			if (stashed) {
				p.stash!.tid = tids[k];
			} else {
				p.tid = tids[k];
			}

			// Saved for undo before the resets below (before, ptModifier was saved after it was reset, so undo always gave "normal")
			undoInfoPlayers.set(p.pid, {
				jerseyNumber: p.jerseyNumber,
				ptModifier: p.ptModifier,
				rosterOrder: p.rosterOrder,
				...(p.loadManagement ? { loadManagement: true as const } : {}),
				gamesUntilTradable: p.gamesUntilTradable,
				...(p.signAndTrade ? { signAndTrade: p.signAndTrade } : {}),
			});

			// Trade Restrictions (League Extras): a player traded in season can't be flipped right away (the offseason lock is in
			// isUntradable). Stock BBGM doesn't make traded players untradable
			if (featureOn("tradeRestrictions") && duringSeason && !stashed) {
				p.gamesUntilTradable = Math.max(
					p.gamesUntilTradable ?? 0,
					getTradedPlayerLockGames(),
				);
			}
			p.ptModifier = 1; // Reset
			delete p.shotPlan;
			delete p.shotProfile;
			// Injury Depth: the old team's load management flag doesn't follow him
			delete p.loadManagement;

			if (duringSeason && !stashed) {
				// If two players being traded for each other have the same jersey number, that shouldn't be treated as conflict and they should be able to keep their jersey numbers - that's what the pids[k] part does.
				// Recompute this for every player, otherwise two incoming players could pick the same jersey number.
				const teamJerseyNumbers = await getTeammateJerseyNumbers(p.tid, [
					p.pid,
					...pids[k],
				]);

				// Also add other traded players coming along with this one, if they haven't been processed yet, so their current number doesn't get stolen before they get processed
				for (const p2 of players) {
					if (p2.pid !== p.pid && p2.tid !== tids[k]) {
						const currentNumber = helpers.getJerseyNumber(p2);
						if (currentNumber !== undefined) {
							teamJerseyNumbers.push(currentNumber);
						}
					}
				}

				player.setJerseyNumber(
					p,
					await player.genJerseyNumber(p, teamJerseyNumbers),
				);
			}

			playerTransactionInfo.set(p, { fromTid: tids[j] });

			playersToSave.push(p);

			const contract = stashed
				? (getContractSummary(p) ?? { amount: 0, exp: g.get("season") })
				: getContractSummaryOrThrow(p);
			teams[k].assets.push({
				pid: p.pid,
				name: `${p.firstName} ${p.lastName}`,
				contract,
				ratingsIndex: p.ratings.length - 1,
				statsIndex: p.stats.length - (duringSeason ? 0 : 1), // Used to always have 1 subtracted from it until addStatsRow was removed. This is kind of weird - statsIndex references the first stats row for the new team for trades before the playoffs end, and the last stats row for the old team for trades after the playoffs. This logic is kept just to maintain backwards compatibility, it's handled in tradeSummary.ts too.
			});

			// Players who were just drafted were never really part of the team, so they don't count either
			if (
				teamSeason &&
				!stashed &&
				!helpers.justDrafted(
					{ draft: p.draft, contract },
					g.get("phase"),
					g.get("season"),
				)
			) {
				// Bad players do not actually count as a "player traded away"
				teamSeason.numPlayersTradedAway += helpers.sigmoid(
					p.valueNoPot / 100,
					30,
					0.47,
				);
			}
		}
		await idb.cache.players.putAll(playersToSave);
		playersToSaveAll.push(...playersToSave);

		if (teamSeason) {
			await idb.cache.teamSeasons.put(teamSeason);
		}

		const draftPicksToSave = [];
		for (const dpid of dpids[j]) {
			const dp = await idb.cache.draftPicks.get(dpid);
			if (!dp) {
				throw new Error("Invalid dpid");
			}
			const condition = conditions.get(dpid);
			let conditionText;
			if (
				condition?.type === "protection" &&
				condition.amend &&
				dp.protection
			) {
				// Change the protection already on the pick, agreed with the team holding it
				amendedProtections.set(dpid, { ...dp.protection });
				if (condition.top > 0) {
					dp.protection = {
						tid: dp.protection.tid,
						top: condition.top,
						rollover: [...condition.rollover],
						then: condition.then,
					};
					conditionText = `protection changed to ${protectionText(dp.protection)}`;
				} else {
					delete dp.protection;
					conditionText = "protection removed";
				}
			} else if (
				condition &&
				!(condition.type === "protection" && condition.amend) &&
				!dp.protection &&
				!dp.swap
			) {
				conditionedDpids.push(dpid);
				if (condition.type === "protection") {
					dp.protection = {
						tid: tids[j],
						top: condition.top,
						rollover: [...condition.rollover],
						then: condition.then,
					};
					conditionText = protectionText(dp.protection);
				} else {
					dp.swap = { tid: tids[k] };
					swapDpids.add(dpid);
					conditionText = "swap rights";
				}
			}
			if (!swapDpids.has(dpid)) {
				dp.tid = tids[k];
			}
			if (dp.protection || dp.swap) {
				dpidsWithConditions.add(dpid);
			}
			draftPicksToSave.push(dp);

			teams[k].assets.push({
				dpid: dp.dpid,
				season: dp.season,
				round: dp.round,
				originalTid: dp.originalTid,
				...(conditionText !== undefined ? { condition: conditionText } : {}),
				...(swapDpids.has(dpid) ? { swap: true as const } : {}),
			});
		}
		await idb.cache.draftPicks.putAll(draftPicksToSave);
	}

	// Need to reset roserOrder for other players on roster on undo
	const undoInfoOtherPlayers = new Map<number, { rosterOrder: number }>();
	for (const j of [0, 1] as const) {
		const otherPlayers = (
			await idb.cache.players.indexGetAll("playersByTid", tids[j])
		).filter((p) => !undoInfoPlayers.has(p.pid));
		for (const p of otherPlayers) {
			undoInfoOtherPlayers.set(p.pid, { rosterOrder: p.rosterOrder });
		}
	}

	let pidsEvent = [...pids[0], ...pids[1]];
	const dpidsEvent = [...dpids[0], ...dpids[1]];

	let maxPlayerValue = -Infinity;
	let maxPid: number | undefined;
	for (const j of [0, 1] as const) {
		for (const pid of pids[j]) {
			const p = await idb.cache.players.get(pid);
			if (p && p.valueFuzz > maxPlayerValue) {
				maxPlayerValue = p.valueFuzz;
				maxPid = p.pid;
			}
		}
	}

	// Make sure to show best player first, so his picture is shown in news feed
	if (maxPid !== undefined) {
		pidsEvent = [maxPid, ...pidsEvent.filter((pid) => pid !== maxPid)];
	}

	// Trade Deadline Day: deadline week's trades are recapped when the deadline passes
	const daysToDeadline =
		featureOn("tradeDeadlineDay") && g.get("phase") === PHASE.REGULAR_SEASON
			? await getDaysToDeadline()
			: undefined;

	const eid = await logEvent({
		type: "trade",
		showNotification: false,
		pids: pidsEvent,
		dpids: dpidsEvent,
		tids,
		score: Math.round(helpers.bound(maxPlayerValue - 40, 0, Infinity)),
		teams,
		phase: g.get("phase"),
		...(options.note ? { note: options.note } : {}),
		...(options.draftNightMoves
			? { draftNightMoves: options.draftNightMoves }
			: {}),
		...(options.multiId !== undefined ? { multiId: options.multiId } : {}),
		...(expectedShare ? { expectedShare } : {}),
		...(daysToDeadline !== undefined && daysToDeadline <= DEADLINE_WEEK
			? { deadlineWeek: true as const }
			: {}),
	});
	options.onEid?.(eid);

	// Can only do this now, after we know the eid
	for (const [p, info] of playerTransactionInfo) {
		if (!p.transactions) {
			p.transactions = [];
		}
		p.transactions.push({
			season: g.get("season"),
			phase: g.get("phase"),
			tid: getRightsTid(p),
			type: "trade",
			fromTid: info.fromTid,
			eid,
		});
	}

	for (const use of disabledPlayerUses) {
		await recordTradeDisabledPlayerException(use.tid, use.pid, use.amount);
	}

	for (const change of tradeExceptionChanges) {
		if (change.use) {
			await spendTradeException(change.tid, change.use.id, change.use.amount);
		}
		if (change.grant > 0) {
			await grantTradeException(change.tid, change.grant, eid);
		}
	}

	// Sign-and-trade: the base year compensation rule was for this trade only
	for (const p of playersToSaveAll) {
		if (p.signAndTrade) {
			delete p.signAndTrade;
			await idb.cache.players.put(p);
		}
	}

	await toUI("realtimeUpdate", [["playerMovement"]]);
	await recomputeLocalUITeamOvrs();

	// If draft pick was changed...
	if (g.get("phase") === PHASE.DRAFT) {
		await updatePlayMenu();
	}

	const savedTrade =
		initialHash !== undefined
			? await idb.cache.savedTrades.get(initialHash)
			: undefined;

	// dryRun: only check whether it can be undone (true, false, or a reason), changing nothing
	const undo = async ({ dryRun = false }: { dryRun?: boolean } = {}): Promise<
		boolean | string
	> => {
		for (const dpid of amendedProtections.keys()) {
			const dp = await idb.cache.draftPicks.get(dpid);
			if (dp && dp.pick > 0) {
				return "This trade can't be undone, because the draft order is already set for a pick whose protection it changed.";
			}
		}
		for (const dpid of dpidsWithConditions) {
			const dp = await idb.cache.draftPicks.get(dpid);
			if (dp && !dp.protection && !dp.swap) {
				return "This trade can't be undone, because the draft order already settled the protection or swap on a pick in it.";
			}
		}

		// Collect assets
		const players: [Player[], Player[]] = [[], []];
		const draftPicks: [DraftPick[], DraftPick[]] = [[], []];
		for (const i of [0, 1] as const) {
			const j = i === 0 ? 1 : 0;
			players[i] = await idb.merged.players.getAll({ pids: pids[i] });
			if (players[i].length !== pids[i].length) {
				return false;
			}
			for (const p of players[i]) {
				if (getRightsTid(p) !== tids[j]) {
					return false;
				}
			}

			for (const dpid of dpids[i]) {
				const dp = await idb.cache.draftPicks.get(dpid);
				if (!dp) {
					return false;
				}
				draftPicks[i].push(dp);
			}
			for (const dp of draftPicks[i]) {
				if (dp.tid !== (swapDpids.has(dp.dpid) ? tids[i] : tids[j])) {
					return false;
				}
			}
		}

		if (dryRun) {
			return true;
		}

		// Revert trade
		for (const i of [0, 1] as const) {
			for (const p of players[i]) {
				if (p.tid === PLAYER.STASHED && p.stash) {
					p.stash.tid = tids[i];
				} else {
					p.tid = tids[i];
				}

				p.transactions = p.transactions?.filter(
					(row) => row.type !== "trade" || row.eid !== eid,
				);

				const info = undoInfoPlayers.get(p.pid);
				if (info) {
					Object.assign(p, info);
				}
			}
			await idb.cache.players.putAll(players[i]);

			for (const dp of draftPicks[i]) {
				dp.tid = tids[i];
				if (conditionedDpids.includes(dp.dpid)) {
					delete dp.protection;
					delete dp.swap;
				}
				const before = amendedProtections.get(dp.dpid);
				if (before) {
					dp.protection = { ...before, rollover: [...before.rollover] };
				}
			}
			await idb.cache.draftPicks.putAll(draftPicks[i]);
		}

		// Restore other various state

		for (const [pid, info] of undoInfoOtherPlayers) {
			const p = await idb.cache.players.get(pid);
			if (p) {
				Object.assign(p, info);
				await idb.cache.players.put(p);
			}
		}

		await idb.cache.trade.put({
			rid: 0,
			teams: rawTeams,
		});

		if (savedTrade !== undefined) {
			await idb.cache.savedTrades.put(savedTrade);
		}

		for (const i of [0, 1] as const) {
			const undoInfoTeam = undoInfoTeams[i];
			if (undoInfoTeam.depth) {
				const t = await idb.cache.teams.get(tids[i]);
				if (t) {
					t.depth = undoInfoTeam.depth;
					await idb.cache.teams.put(t);
				}
			}
			if (undoInfoTeam.numPlayersTradedAway !== undefined) {
				const teamSeason = await idb.cache.teamSeasons.indexGet(
					"teamSeasonsBySeasonTid",
					[g.get("season"), tids[i]],
				);
				if (teamSeason) {
					teamSeason.numPlayersTradedAway = undoInfoTeam.numPlayersTradedAway;
					await idb.cache.teamSeasons.put(teamSeason);
				}
			}
		}

		// Give back trade exceptions used or created in it
		for (const [tid, before] of capExceptionsBefore) {
			const t = await idb.cache.teams.get(tid);
			if (t) {
				if (before) {
					t.capExceptions = before;
				} else {
					delete t.capExceptions;
				}
				await idb.cache.teams.put(t);
			}
		}

		// Give back a disabled player exception used in it
		for (const use of disabledPlayerUses) {
			const t = await idb.cache.teams.get(use.tid);
			if (t) {
				if (use.previous) {
					t.capExceptions = use.previous;
				} else {
					delete t.capExceptions;
				}
				await idb.cache.teams.put(t);
			}
		}

		await idb.cache.events.delete(eid);

		void toUI("realtimeUpdate", [["playerMovement", "undoTrade"]]);
		void recomputeLocalUITeamOvrs();

		return true;
	};

	return undo;
};

export default processTrade;
