import useTitleBar from "../hooks/useTitleBar.tsx";
import { useLocal } from "../util/local.ts";
import { helpers } from "../util/helpers.ts";
import { toWorker } from "../util/toWorker.ts";
import { showNotification } from "../util/showNotification.ts";
import type { View } from "../../common/types.ts";
import { HelpPopover } from "../components/HelpPopover.tsx";
import {
	useNegotiaionModal,
	NegotiationModal,
} from "../components/NegotiationModal.tsx";

const money = (x: number) => helpers.formatCurrency(x, "M", 2);

type Offer = View<"freeAgentOffers">["market"][number]["offers"][number];

const OfferList = ({ offers }: { offers: Offer[] }) => {
	if (offers.length === 0) {
		return <span className="text-body-secondary">No offers</span>;
	}
	return (
		<>
			{offers.map((offer, i) => (
				<span key={offer.tid} className="text-nowrap">
					{i > 0 ? ", " : ""}
					<a
						href={helpers.leagueUrl(["roster", `${offer.abbrev}_${offer.tid}`])}
						title={`${offer.region} ${offer.name}`}
					>
						{offer.abbrev}
					</a>{" "}
					{money(offer.amount)} thru {offer.exp}
				</span>
			))}
		</>
	);
};

const FreeAgentOffers = ({
	market,
	offerSheets,
	offerSheetDays,
	offersOn,
	yours,
}: View<"freeAgentOffers">) => {
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	useTitleBar({ title: "Free Agent Offers" });
	const negotiationModal = useNegotiaionModal();

	const decide = async (pid: number, match: boolean) => {
		const error = await toWorker("main", "decideOfferSheet", { pid, match });
		if (error) {
			showNotification({ type: "error", text: error });
		}
	};

	return (
		<>
			<p>
				Every day of free agency, AI teams make offers to the free agents they
				want, and a free agent takes the best one (money first, then how he
				feels about the team) once it's close enough to what he asks. A free
				agent with a better offer elsewhere wants you to beat it.{" "}
				<HelpPopover title="Free Agent Offers">
					Offers are from the last day of free agency (or of the regular season)
					and are replaced every day. Restricted free agents: when one of yours
					signs an offer sheet, you have {offerSheetDays} days to match it (his
					Bird rights let you go over the cap). Renouncing a player ends his cap
					hold, your Bird rights and your right to match.
				</HelpPopover>
			</p>

			<h2>Offer sheets to match</h2>
			{offerSheets.length === 0 ? (
				<p className="text-body-secondary">None.</p>
			) : (
				<table className="table table-sm">
					<thead>
						<tr>
							<th>Player</th>
							<th>Age</th>
							{challengeNoRatings ? null : <th>Ovr</th>}
							<th>Offer sheet</th>
							<th>Days left</th>
							<th />
						</tr>
					</thead>
					<tbody>
						{offerSheets.map((p) => (
							<tr key={p.pid}>
								<td>
									<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
								</td>
								<td>{p.age}</td>
								{challengeNoRatings ? null : <td>{p.ovr}</td>}
								<td>
									{p.sheet.region} {p.sheet.name}: {money(p.sheet.amount)}/yr
									thru {p.sheet.exp}
								</td>
								<td>{p.sheet.daysLeft}</td>
								<td className="text-nowrap">
									<button
										className="btn btn-sm btn-primary me-2"
										onClick={() => decide(p.pid, true)}
									>
										Match
									</button>
									<button
										className="btn btn-sm btn-light-bordered"
										onClick={() => decide(p.pid, false)}
									>
										Let him go
									</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}

			<h2>Your free agents</h2>
			{yours.length === 0 ? (
				<p className="text-body-secondary">
					None. Your unsigned players show up here during re-signing and free
					agency, with their cap holds and qualifying offers.
				</p>
			) : (
				<table className="table table-sm">
					<thead>
						<tr>
							<th>Player</th>
							<th>Age</th>
							{challengeNoRatings ? null : <th>Ovr</th>}
							<th>Asking</th>
							<th>Rights</th>
							{offersOn ? <th>Competing offers</th> : null}
							<th />
						</tr>
					</thead>
					<tbody>
						{yours.map((p) => (
							<tr key={p.pid}>
								<td>
									<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
								</td>
								<td>{p.age}</td>
								{challengeNoRatings ? null : <td>{p.ovr}</td>}
								<td>
									{money(p.ask)} thru {p.exp}
								</td>
								<td>
									{p.bird ? `${p.bird}, hold ${money(p.hold ?? 0)}` : null}
									{p.qo !== undefined
										? `${p.bird ? "; " : ""}QO ${money(p.qo)} (restricted)`
										: null}
								</td>
								{offersOn ? (
									<td>
										<OfferList offers={p.offers} />
									</td>
								) : null}
								<td className="text-nowrap">
									<button
										className="btn btn-sm btn-primary me-2"
										onClick={() => negotiationModal.negotiate(p.pid)}
									>
										Negotiate
									</button>
									<button
										className="btn btn-sm btn-light-bordered"
										onClick={async () => {
											const error = await toWorker(
												"main",
												"renounceRights",
												p.pid,
											);
											if (error) {
												showNotification({ type: "error", text: error });
											}
										}}
									>
										Renounce
									</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}

			{offersOn ? (
				<>
					<h2>Market</h2>
					{market.length === 0 ? (
						<p className="text-body-secondary">
							No offers out right now. They are made each day of free agency and
							the regular season.
						</p>
					) : (
						<table className="table table-sm table-striped">
							<thead>
								<tr>
									<th>Player</th>
									<th>Age</th>
									{challengeNoRatings ? null : <th>Ovr</th>}
									<th>Asking</th>
									<th>Days</th>
									<th>Agent</th>
									<th>Offers</th>
								</tr>
							</thead>
							<tbody>
								{market.map((p) => (
									<tr key={p.pid}>
										<td>
											<a href={helpers.leagueUrl(["player", p.pid])}>
												{p.name}
											</a>
										</td>
										<td>{p.age}</td>
										{challengeNoRatings ? null : <td>{p.ovr}</td>}
										<td className="text-nowrap">
											{money(p.ask)} thru {p.exp}
										</td>
										<td>{p.daysOnMarket}</td>
										<td>{p.agent ?? ""}</td>
										<td>
											<OfferList offers={p.offers} />
										</td>
									</tr>
								))}
							</tbody>
						</table>
					)}
				</>
			) : null}
			<NegotiationModal {...negotiationModal.props} />
		</>
	);
};

export default FreeAgentOffers;
