import { useState } from "react";
import clsx from "clsx";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { useLocal } from "../util/local.ts";
import { helpers } from "../util/helpers.ts";
import { toWorker } from "../util/toWorker.ts";
import { showNotification } from "../util/showNotification.ts";
import type { View } from "../../common/types.ts";
import { HelpPopover } from "../components/HelpPopover.tsx";
import { describeCapException } from "../../common/capExceptions.ts";

type WhatIf = "none" | "release" | "stretch" | "declineOption";

const money = (x: number | null | undefined) =>
	x === null || x === undefined ? "" : helpers.formatCurrency(x, "M", 2);

const CapSheet = ({
	abbrev,
	aprons,
	capExceptions,
	capHolds,
	deadMoney,
	inSeason,
	luxuryPayroll,
	minPayroll,
	name,
	players,
	region,
	rfas,
	salaryCap,
	salaryCapType,
	seasons,
	stretchProvision,
	tid,
	twoWay,
	userTeam,
}: View<"capSheet">) => {
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	useTitleBar({
		title: "Cap Sheet",
		dropdown: {
			fields: [{ key: "team", options: { type: "teams" }, value: tid }],
			view: "capSheet",
		},
	});

	// What-ifs, per player (not saved): release him (guarantees apply), release and stretch, or decline his team option
	const [whatIfs, setWhatIfs] = useState<Record<number, WhatIf>>({});

	const amountsFor = (p: (typeof players)[number]) => {
		const whatIf = whatIfs[p.pid] ?? "none";
		if (whatIf === "release") {
			return p.ifReleased;
		}
		if (whatIf === "stretch" && p.ifStretched) {
			return p.ifStretched;
		}
		if (whatIf === "declineOption" && p.option) {
			return p.amounts.map((amount, i) =>
				seasons[i]! >= p.option!.season ? null : amount,
			);
		}
		return p.amounts;
	};

	const totals = seasons.map((_, i) => {
		let total = 0;
		for (const p of players) {
			if (p.twoWay) {
				continue;
			}
			total += amountsFor(p)[i] ?? 0;
		}
		for (const row of deadMoney) {
			total += row.amounts[i] ?? 0;
		}
		if (i === 0) {
			for (const hold of capHolds) {
				total += hold.amount;
			}
		}
		return total;
	});

	const lineClass = (total: number) =>
		salaryCapType === "none"
			? undefined
			: aprons && total > aprons.second
				? "table-danger"
				: total > luxuryPayroll
					? "table-warning"
					: total > salaryCap
						? undefined
						: "table-success";

	const badges = (p: (typeof players)[number]) => {
		const out: { text: string; title: string }[] = [];
		if (p.rookie) {
			out.push({ text: "R", title: "Rookie contract" });
		}
		if (p.twoWay) {
			out.push({
				text: "2W",
				title: `Two-way contract (${p.twoWayGames ?? 0}${twoWay ? ` of ${twoWay.gameLimit}` : ""} games), doesn't count against the cap`,
			});
		}
		if (p.qualifyingOffer) {
			out.push({
				text: "QO",
				title: "Qualifying offer (restricted free agent)",
			});
		}
		if (p.extended) {
			out.push({ text: "Ext", title: "Extended" });
		}
		if (p.exception) {
			out.push({
				text: "Exc",
				title: `Signed with the ${describeCapException(p.exception)}`,
			});
		}
		if (p.stretched) {
			out.push({ text: "Str", title: "Stretched" });
		}
		return out;
	};

	return (
		<>
			<p>
				{region} {name} ({abbrev}). Salary cap {money(salaryCap)}
				{salaryCapType === "soft"
					? " (soft)"
					: salaryCapType === "hard"
						? " (hard)"
						: " (none)"}
				, luxury tax {money(luxuryPayroll)}
				{aprons
					? `, aprons ${money(aprons.first)} / ${money(aprons.second)}`
					: ""}
				, minimum payroll {money(minPayroll)}.{" "}
				<HelpPopover title="Cap Sheet">
					Every contract by season. Green: under the cap; yellow: over the
					luxury tax; red: over the second apron. Two-way contracts don't count.
					Pick a what-if for a player to see the payroll if you released him
					(what's guaranteed is still owed), stretched what's owed, or declined
					his team option. Nothing changes until you do it on the roster page.
				</HelpPopover>
			</p>

			<div className="table-responsive">
				<table className="table table-sm table-striped table-hover small">
					<thead>
						<tr>
							<th>Player</th>
							<th>Age</th>
							{challengeNoRatings ? null : <th>Ovr</th>}
							{seasons.map((season) => (
								<th key={season} className="text-end">
									{season}
								</th>
							))}
							<th>What if</th>
						</tr>
					</thead>
					<tbody>
						{players.map((p) => {
							const amounts = amountsFor(p);
							const whatIf = whatIfs[p.pid] ?? "none";
							return (
								<tr
									key={p.pid}
									className={clsx(p.twoWay && "text-body-secondary")}
								>
									<td className="text-nowrap">
										<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>{" "}
										{badges(p).map((b) => (
											<span
												key={b.text}
												className="badge bg-secondary me-1"
												title={b.title}
											>
												{b.text}
											</span>
										))}
										{p.bird ? (
											<span
												className="text-body-secondary"
												title={`${p.bird.seasons} season(s) with the team`}
											>
												{p.bird.tier}
											</span>
										) : null}
									</td>
									<td>{p.age}</td>
									{challengeNoRatings ? null : <td>{p.ovr}</td>}
									{seasons.map((season, i) => {
										const amount = amounts[i] ?? null;
										const option =
											p.option && p.option.season === season
												? p.option
												: undefined;
										const guaranteed = p.guaranteed?.[i];
										return (
											<td
												key={season}
												className={clsx(
													"text-end text-nowrap",
													whatIf !== "none" &&
														amount !== p.amounts[i] &&
														"text-info",
												)}
												title={
													guaranteed !== undefined &&
													guaranteed !== null &&
													amount !== null &&
													guaranteed < amount
														? `${money(guaranteed)} guaranteed`
														: undefined
												}
											>
												{money(amount)}
												{option && amount !== null ? (
													<sup
														title={`${option.type} option${option.decision ? `, ${option.decision}` : ""}`}
													>
														{option.type === "player" ? "PO" : "TO"}
													</sup>
												) : null}
												{guaranteed !== undefined &&
												guaranteed !== null &&
												amount !== null &&
												guaranteed < amount ? (
													<sup>G</sup>
												) : null}
											</td>
										);
									})}
									<td>
										{p.twoWay ? (
											userTeam ? (
												<button
													className="btn btn-xs btn-light-bordered"
													onClick={async () => {
														const error = await toWorker(
															"main",
															"convertTwoWayContract",
															p.pid,
														);
														if (error) {
															showNotification({ type: "error", text: error });
														}
													}}
												>
													Convert
												</button>
											) : null
										) : (
											<select
												className="form-select form-select-sm"
												style={{ width: "auto" }}
												value={whatIf}
												onChange={(event) => {
													setWhatIfs({
														...whatIfs,
														[p.pid]: event.target.value as WhatIf,
													});
												}}
											>
												<option value="none">As is</option>
												<option value="release">Release</option>
												{p.ifStretched && stretchProvision ? (
													<option value="stretch">Release and stretch</option>
												) : null}
												{p.option?.type === "team" &&
												p.option.decision === undefined ? (
													<option value="declineOption">
														Decline team option
													</option>
												) : null}
											</select>
										)}
									</td>
								</tr>
							);
						})}
						{deadMoney.map((row) => (
							<tr key={`dead-${row.pid}`} className="text-body-secondary">
								<td>
									Dead money:{" "}
									<a href={helpers.leagueUrl(["player", row.pid])}>
										{row.name}
									</a>
									{row.stretched ? " (stretched)" : ""}
								</td>
								<td />
								<td />
								{seasons.map((season, i) => (
									<td key={season} className="text-end">
										{money(row.amounts[i])}
									</td>
								))}
								<td />
							</tr>
						))}
						{capHolds.map((hold) => (
							<tr key={`hold-${hold.pid}`} className="text-body-secondary">
								<td>
									Cap hold:{" "}
									<a href={helpers.leagueUrl(["player", hold.pid])}>
										{hold.name}
									</a>{" "}
									({hold.bird}
									{hold.rfa !== undefined ? `, QO ${money(hold.rfa)}` : ""})
								</td>
								<td />
								<td />
								{seasons.map((season, i) => (
									<td key={season} className="text-end">
										{i === 0 ? money(hold.amount) : ""}
									</td>
								))}
								<td>
									{userTeam ? (
										<button
											className="btn btn-xs btn-light-bordered"
											onClick={async () => {
												const error = await toWorker(
													"main",
													"renounceRights",
													hold.pid,
												);
												if (error) {
													showNotification({ type: "error", text: error });
												}
											}}
										>
											Renounce
										</button>
									) : null}
								</td>
							</tr>
						))}
					</tbody>
					<tfoot>
						<tr className="fw-bold">
							<td>Total</td>
							<td />
							<td />
							{totals.map((total, i) => (
								<td
									key={seasons[i]}
									className={clsx("text-end", lineClass(total))}
								>
									{money(total)}
								</td>
							))}
							<td />
						</tr>
						{salaryCapType !== "none" ? (
							<tr>
								<td>Cap space</td>
								<td />
								<td />
								{totals.map((total, i) => (
									<td key={seasons[i]} className="text-end">
										{money(salaryCap - total)}
									</td>
								))}
								<td />
							</tr>
						) : null}
						<tr>
							<td>Below the luxury tax</td>
							<td />
							<td />
							{totals.map((total, i) => (
								<td key={seasons[i]} className="text-end">
									{money(luxuryPayroll - total)}
								</td>
							))}
							<td />
						</tr>
						{aprons ? (
							<tr>
								<td>Below the 1st / 2nd apron</td>
								<td />
								<td />
								{totals.map((total, i) => (
									<td key={seasons[i]} className="text-end text-nowrap">
										{money(aprons.first - total)} /{" "}
										{money(aprons.second - total)}
									</td>
								))}
								<td />
							</tr>
						) : null}
					</tfoot>
				</table>
			</div>
			<p className="small text-body-secondary">
				Future seasons use today's cap and tax lines.{" "}
				{inSeason ? "This season's amounts are full-season salaries." : ""}
			</p>

			{rfas.length > 0 ? (
				<>
					<h3>Restricted free agents</h3>
					<ul>
						{rfas.map((row) => (
							<li key={row.pid}>
								<a href={helpers.leagueUrl(["player", row.pid])}>{row.name}</a>:
								qualifying offer {money(row.qo)}
								{row.offerSheet
									? `; offer sheet from ${row.offerSheet.abbrev}, ${money(row.offerSheet.amount)} through ${row.offerSheet.exp}`
									: ""}
							</li>
						))}
					</ul>
					<p>
						Match or decline offer sheets on{" "}
						<a href={helpers.leagueUrl(["free_agent_offers"])}>
							Free Agent Offers
						</a>
						.
					</p>
				</>
			) : null}

			{capExceptions ? (
				<>
					<h3>Salary cap exceptions</h3>
					{capExceptions.available.length > 0 ? (
						<ul>
							{capExceptions.available.map((exception) => (
								<li key={exception.type}>
									{describeCapException(exception.type)}: up to{" "}
									{money(exception.amount)}
									{exception.amount < exception.fullAmount
										? ` (of ${money(exception.fullAmount)}, limited by the apron)`
										: ""}
									, {exception.maxYears} years
								</li>
							))}
						</ul>
					) : (
						<p>None available right now.</p>
					)}
					{capExceptions.used.length > 0 ? (
						<p>
							Used this league year:{" "}
							{capExceptions.used
								.map(
									(use) =>
										`${describeCapException(use.type)} on ${use.name} (${money(use.amount)})`,
								)
								.join(", ")}
						</p>
					) : null}
				</>
			) : null}
			{twoWay ? (
				<p>
					Two-way spots: {players.filter((p) => p.twoWay).length} of{" "}
					{twoWay.slots} used. A two-way player can play in {twoWay.gameLimit}{" "}
					regular season games and no playoff games.
				</p>
			) : null}
		</>
	);
};

export default CapSheet;
