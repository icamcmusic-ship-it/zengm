// The All-Star vote (the allStarVote setting, basketball). Three electorates rank the candidates:
//  - fans (50% of the starter vote): scoring, fame (earlier All-Star selections), the team's buzz (hype) and market (population),
//    and a little of how well he's actually played;
//  - players and media (25% each): how well he's played (win shares and EWA, the same value BBGM picked All-Stars by), with
//    a nod to scoring (players) or the team's record (media).
// Starters: the best weighted rank at each court slot (2 backcourt, 3 frontcourt per conference with 5 on the court). Reserves
// (the coaches' picks): by players' and media's rank, with minimums at each slot and the rest wild cards. Pure and seeded.
import { orderBy } from "../../../common/utils.ts";
import type { AllStarVoteRow } from "../../../common/types.ts";

export type VoteCandidate = {
	pid: number;
	tid: number;
	name: string;
	cid: number;
	court: "backcourt" | "frontcourt";
	// Value: 2.5 * EWA + WS this season
	value: number;
	ppg: number;
	teamWinp: number;
	teamHype: number;
	teamPop: number;
	prevAllStars: number;
};

const sd = (xs: number[]) => {
	if (xs.length < 2) {
		return 1;
	}
	const m = xs.reduce((a, b) => a + b, 0) / xs.length;
	const v = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
	return Math.sqrt(v) || 1;
};

const zs = (xs: number[]) => {
	const m = xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
	const s = sd(xs);
	return xs.map((x) => (x - m) / s);
};

const gauss = (rand: () => number) => {
	const u = Math.max(1e-12, rand());
	const v = rand();
	return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

export const VOTE_WEIGHTS = {
	fan: {
		ppg: 0.45,
		value: 0.25,
		fame: 0.2,
		hype: 0.15,
		market: 0.1,
		noise: 0.3,
	},
	player: { value: 0.8, ppg: 0.2, noise: 0.25 },
	media: { value: 0.75, winp: 0.25, noise: 0.25 },
	// The coaches (reserves): the players' and media's view, plus the team's record (allStarTeamSuccess) and a little noise
	coach: { noise: 0.15 },
	// Shares of the starters' weighted rank
	share: { fan: 0.5, player: 0.25, media: 0.25 },
	// allStarVoteFormat "merit": no fans
	shareMerit: { fan: 0, player: 0.5, media: 0.5 },
};

// Fan ballots for a ballot's leader: about 4.5 million for a conference of 15 NBA-sized markets, more for bigger markets
// and a hyped leader, with noise so two conferences' leaders don't tie
const FAN_TOTAL_BASE = 4_500_000;
const FAN_TOTAL_REF_POP = 15 * 3.5;

export type VoteOptions = {
	format?: "fans" | "merit";
	// Weight of the team's record on the coaches' ballot (0 = none)
	teamSuccess?: number;
};

// A starter must be in the top STARTER_FLOOR_FACTOR x (starters on the ballot) of the players' or the media's ranks, else he's
// left to the coaches. The NBA's player and media halves keep fan-only starters out the same way
export const STARTER_FLOOR_FACTOR = 2;

// Coaches' rank gap at which a court minimum gives way to a clearly better player at the other court (wild card logic)
export const WILDCARD_MARGIN = 10;

// Ranks (1 = best) of each candidate in each electorate, plus fan vote totals. The candidates are one ballot (a conference, or
// the whole league)
export const castVotes = (
	candidates: VoteCandidate[],
	rand: () => number,
	options: VoteOptions = {},
): AllStarVoteRow[] => {
	const W = VOTE_WEIGHTS;
	const share = options.format === "merit" ? W.shareMerit : W.share;
	const teamSuccess = options.teamSuccess ?? 0;
	const zValue = zs(candidates.map((c) => c.value));
	const zPpg = zs(candidates.map((c) => c.ppg));
	const zFame = zs(candidates.map((c) => Math.min(c.prevAllStars, 6)));
	const zHype = zs(candidates.map((c) => c.teamHype));
	const zMarket = zs(candidates.map((c) => Math.log(Math.max(0.1, c.teamPop))));
	const zWinp = zs(candidates.map((c) => c.teamWinp));

	const fan: number[] = [];
	const player: number[] = [];
	const media: number[] = [];
	const coach: number[] = [];
	for (let i = 0; i < candidates.length; i++) {
		fan.push(
			W.fan.ppg * zPpg[i]! +
				W.fan.value * zValue[i]! +
				W.fan.fame * zFame[i]! +
				W.fan.hype * zHype[i]! +
				W.fan.market * zMarket[i]! +
				W.fan.noise * gauss(rand),
		);
		player.push(
			W.player.value * zValue[i]! +
				W.player.ppg * zPpg[i]! +
				W.player.noise * gauss(rand),
		);
		media.push(
			W.media.value * zValue[i]! +
				W.media.winp * zWinp[i]! +
				W.media.noise * gauss(rand),
		);
	}
	// Drawn after everything above, so the fan, player and media ranks are what they were before the coaches' ballot existed
	for (let i = 0; i < candidates.length; i++) {
		coach.push(
			0.5 * player[i]! +
				0.5 * media[i]! +
				teamSuccess * zWinp[i]! +
				W.coach.noise * gauss(rand),
		);
	}

	const rankOf = (scores: number[]) => {
		const order = orderBy(
			scores.map((score, i) => ({ score, i, pid: candidates[i]!.pid })),
			["score", "pid"],
			["desc", "asc"],
		);
		const ranks: number[] = [];
		for (const [rank, { i }] of order.entries()) {
			ranks[i] = rank + 1;
		}
		return ranks;
	};
	const fanRanks = rankOf(fan);
	const playerRanks = rankOf(player);
	const mediaRanks = rankOf(media);
	const coachRanks = rankOf(coach);

	// Fan ballots: a few million for the leader (by the ballot's markets, his team's buzz, and noise), falling off fast, each
	// with a little noise of his own
	const maxFan = Math.max(...fan);
	const leaderI = fan.indexOf(maxFan);
	const tidsSeen = new Set<number>();
	let ballotPop = 0;
	for (const c of candidates) {
		if (!tidsSeen.has(c.tid)) {
			tidsSeen.add(c.tid);
			ballotPop += Math.max(0.1, c.teamPop);
		}
	}
	const popScale = Math.min(
		2,
		Math.max(0.3, Math.sqrt(ballotPop / FAN_TOTAL_REF_POP)),
	);
	const leaderBuzz =
		leaderI >= 0
			? Math.min(
					1.3,
					Math.max(0.8, 1 + 0.08 * (zHype[leaderI]! + zMarket[leaderI]!)),
				)
			: 1;
	const leaderTotal =
		FAN_TOTAL_BASE * popScale * leaderBuzz * (0.85 + 0.3 * rand());
	return candidates.map((c, i) => ({
		pid: c.pid,
		tid: c.tid,
		name: c.name,
		cid: c.cid,
		court: c.court,
		fanVotes: Math.round(
			leaderTotal *
				Math.exp(1.6 * (fan[i]! - maxFan)) *
				(i === leaderI ? 1 : Math.min(0.995, 1 + 0.03 * gauss(rand))),
		),
		fanRank: fanRanks[i]!,
		playerRank: playerRanks[i]!,
		mediaRank: mediaRanks[i]!,
		coachRank: coachRanks[i]!,
		score:
			share.fan * fanRanks[i]! +
			share.player * playerRanks[i]! +
			share.media * mediaRanks[i]!,
	}));
};

// Slots for one team of numPlayers with numStarters starters: starters split 2:3 backcourt:frontcourt, reserves with minimums
// in the same 2:3 ratio of 5 of the 7 spots (the rest wild cards)
export const slotsFor = (numPlayers: number, numStarters: number) => {
	const starters = Math.min(numStarters, numPlayers);
	const startersBack = Math.round((starters * 2) / 5);
	const reserves = numPlayers - starters;
	const reservesBack = Math.round((reserves * 2) / 7);
	const reservesFront = Math.round((reserves * 3) / 7);
	return {
		startersBack,
		startersFront: starters - startersBack,
		reservesBack,
		reservesFront,
		reservesWild: reserves - reservesBack - reservesFront,
	};
};

// The coaches' order: their own rank when there is one (missing in old stored votes: the players' and media's ranks)
export const coachKey = (r: AllStarVoteRow) =>
	r.coachRank ?? (r.playerRank + r.mediaRank) / 2;

// Picks one team from one ballot: the starters by weighted rank in their court slots (among players the players or the media
// rank near the top, STARTER_FLOOR_FACTOR), then the reserves by the coaches' rank with the slot minimums, a minimum giving way
// to a clearly better player at the other court, and wild cards. Returns the rows in pick order with selected set
export const selectFromVotes = (
	rows: AllStarVoteRow[],
	numPlayers: number,
	numStarters: number,
) => {
	const slots = slotsFor(numPlayers, numStarters);
	const picked: AllStarVoteRow[] = [];
	const used = new Set<number>();
	const take = (
		list: AllStarVoteRow[],
		n: number,
		selected: AllStarVoteRow["selected"],
	) => {
		let count = 0;
		for (const row of list) {
			if (count >= n) {
				break;
			}
			if (!used.has(row.pid)) {
				used.add(row.pid);
				row.selected = selected;
				picked.push(row);
				count += 1;
			}
		}
	};

	const floor = STARTER_FLOOR_FACTOR * Math.max(1, numStarters);
	const byStarter = orderBy(
		rows,
		[
			(r) => (Math.min(r.playerRank, r.mediaRank) <= floor ? 0 : 1),
			"score",
			"fanRank",
			"pid",
		],
		["asc", "asc", "asc", "asc"],
	);
	take(
		byStarter.filter((r) => r.court === "backcourt"),
		slots.startersBack,
		"starter",
	);
	take(
		byStarter.filter((r) => r.court === "frontcourt"),
		slots.startersFront,
		"starter",
	);

	const byCoach = orderBy(
		rows,
		[coachKey, "fanRank", "pid"],
		["asc", "asc", "asc"],
	);
	const minimumPicks: AllStarVoteRow[] = [];
	for (const [court, n] of [
		["backcourt", slots.reservesBack],
		["frontcourt", slots.reservesFront],
	] as const) {
		const before = picked.length;
		take(
			byCoach.filter((r) => r.court === court),
			n,
			"reserve",
		);
		minimumPicks.push(...picked.slice(before));
	}

	// Wild card logic: a court minimum gives way (one player a court at most) when the best player left at the other court is
	// clearly better by the coaches' rank
	const relaxed = new Set<string>();
	for (const pick of orderBy(
		minimumPicks,
		[coachKey, "pid"],
		["desc", "asc"],
	)) {
		if (relaxed.has(pick.court)) {
			continue;
		}
		const other = byCoach.find(
			(r) => !used.has(r.pid) && r.court !== pick.court,
		);
		if (other && coachKey(pick) - coachKey(other) > WILDCARD_MARGIN) {
			relaxed.add(pick.court);
			used.delete(pick.pid);
			delete pick.selected;
			picked.splice(picked.indexOf(pick), 1);
			used.add(other.pid);
			other.selected = "reserve";
			picked.push(other);
		}
	}

	// Wild cards, then anyone if a court ran short of candidates
	take(byCoach, numPlayers - picked.length, "reserve");

	return picked;
};
