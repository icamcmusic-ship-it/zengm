import type { ContractTerms } from "../../common/types.ts";
import {
	describeContractTerms,
	getContractTermsFactor,
	GUARANTEE_LEVELS,
	normalizeContractTerms,
} from "../../common/contractTerms.ts";
import { Modal } from "./Modal.tsx";
import clsx from "clsx";
import { OverlayTrigger, Tooltip } from "react-bootstrap";
import { helpers } from "../util/helpers.ts";
import { showNotification } from "../util/showNotification.ts";
import { toWorker } from "../util/toWorker.ts";
import { useLocal } from "../util/local.ts";
import { HelpPopover } from "../components/HelpPopover.tsx";
import { RatingsStatsPopover } from "../components/RatingsStatsPopover/index.tsx";
import { Mood } from "../components/Mood.tsx";
import { PlayerPicture } from "../components/PlayerPicture.tsx";
import { useRef, useState } from "react";
import type api from "../../worker/api/index.ts";
import { showSignUndo } from "./NegotiateButtons.tsx";
import { CapExceptions } from "./CapExceptions.tsx";
import { describeCapException } from "../../common/capExceptions.ts";

type NegotaitionModalProps = Exclude<
	Awaited<ReturnType<typeof api.main.getNegotiationProps>>,
	string
>;

const SignButton = ({
	p,
	amount,
	exp,
	disabledReason,
	onSuccess,
	terms,
}: {
	p: { name: string; pid: number };
	amount: number;
	exp: number;
	disabledReason: string | undefined;
	onSuccess: () => void;
	terms?: ContractTerms;
}) => {
	const button = (
		<button
			className={`btn ${disabledReason !== undefined ? "btn-secondary" : "btn-success"}`}
			disabled={disabledReason !== undefined}
			onClick={async () => {
				const response = await toWorker("main", "acceptContractNegotiation", {
					pid: p.pid,
					amount: Math.round(amount * 1000),
					exp,
					terms,
				});
				if (typeof response === "string") {
					showNotification({
						type: "error",
						text: response,
					});
				} else {
					onSuccess();
					showSignUndo({
						name: p.name,
						undoKey: response,
					});
				}
			}}
		>
			Sign
			<span className="d-none d-sm-inline"> contract</span>
		</button>
	);

	if (disabledReason === undefined) {
		return button;
	}

	// CSS/HTML hacks!
	// position-fixed is for https://stackoverflow.com/a/75264190/786644 https://github.com/react-bootstrap/react-bootstrap/issues/6563 otherwise the scrollback flicker appears/disappears on desktop when the react-bootstrap Tooltip is shown. However this breaks if you scroll, but this page doesn't need to scroll.
	// Wrapper div around button is because otherwise there is no hover over the disabled button and no tooltip is shown.
	return (
		<OverlayTrigger
			overlay={<Tooltip className="position-fixed">{disabledReason}</Tooltip>}
		>
			<div>{button}</div>
		</OverlayTrigger>
	);
};

const widthStyle = { maxWidth: 575 };

// Realistic Free Agency (setting): his market, agent, rights and max
const FaInfoBox = ({
	faInfo,
}: {
	faInfo: NonNullable<NegotaitionModalProps["faInfo"]>;
}) => {
	const parts = [];
	parts.push(
		<span key="market">
			Market value about {helpers.formatCurrency(faInfo.marketValue, "M")}
		</span>,
	);
	if (faInfo.daysOnMarket !== undefined) {
		parts.push(
			<span key="days">{faInfo.daysOnMarket} days on the market</span>,
		);
	}
	if (faInfo.agent) {
		parts.push(
			<span key="agent" title={faInfo.agent.description}>
				Agent: {faInfo.agent.name}
			</span>,
		);
	}
	if (faInfo.max) {
		parts.push(
			<span key="max">
				Max {helpers.formatCurrency(faInfo.max.amount, "M")} (
				{faInfo.max.service} seasons
				{faInfo.max.supermax ? ", supermax" : ""})
			</span>,
		);
	}
	if (faInfo.bird) {
		parts.push(
			<span key="bird">
				{faInfo.bird.name} rights: up to{" "}
				{helpers.formatCurrency(faInfo.bird.limit, "M")} over the cap
				{faInfo.bird.hold !== undefined
					? `, cap hold ${helpers.formatCurrency(faInfo.bird.hold, "M")}`
					: ""}
			</span>,
		);
	}
	if (faInfo.rfa) {
		parts.push(
			<span key="rfa">
				Restricted free agent (qualifying offer{" "}
				{helpers.formatCurrency(faInfo.rfa.qo, "M")}
				{faInfo.rfa.ownTeam
					? ")"
					: `; ${faInfo.rfa.abbrev} can match your offer)`}
			</span>,
		);
	}
	return (
		<div className="mb-2 small" style={widthStyle}>
			<div className="d-flex flex-wrap column-gap-3">{parts}</div>
			{faInfo.offers && faInfo.offers.length > 0 ? (
				<div className="mt-1">
					Competing offers:{" "}
					{faInfo.offers.map((offer, i) => (
						<span key={offer.tid} className="text-nowrap">
							{i > 0 ? ", " : ""}
							{offer.abbrev} {helpers.formatCurrency(offer.amount, "M")} thru{" "}
							{offer.exp}
						</span>
					))}
					. To sign him, your offer has to beat the best one.
				</div>
			) : null}
		</div>
	);
};

const NegotiationHeader = ({
	capExceptions,
	capSpace,
	challengeNoRatings,
	currentContract,
	extension,
	payroll,
	p,
	resigning,
	salaryCap,
	salaryCapType,
	t,
}: Pick<
	NegotaitionModalProps,
	| "currentContract"
	| "extension"
	| "capExceptions"
	| "capSpace"
	| "challengeNoRatings"
	| "payroll"
	| "p"
	| "resigning"
	| "salaryCap"
	| "salaryCapType"
	| "t"
>) => {
	const { gender } = useLocal(["gender"]);

	let message;
	if (salaryCapType === "soft") {
		if (resigning) {
			message = (
				<>
					You are allowed to go over the salary cap when re-signing players.{" "}
					<b>
						If you do not come to an agreement here, {p.name} will become a free
						agent.
					</b>{" "}
					{helpers.pronoun(gender, "He")} will then be able to sign with any
					team, and you won't be able to go over the salary cap to sign{" "}
					{helpers.pronoun(gender, "him")} unless{" "}
					{helpers.pronoun(gender, "he")}'s asking for a minimum contract.
				</>
			);
		} else {
			message = capExceptions
				? "You are not allowed to go over the salary cap to sign free agents, unless it's for a minimum contract or you use a salary cap exception (mid-level, bi-annual or room), each once a season. An exception is used automatically when a contract doesn't fit under the cap."
				: "You are not allowed to go over the salary cap to sign free agents, unless it's for a minimum contract.";
		}
	} else if (salaryCapType === "hard") {
		message =
			"You are not allowed to go over the salary cap to sign players, unless it's for a minimum contract.";
	}

	return (
		<>
			<div className="d-flex gap-2 mb-3" style={widthStyle}>
				<div
					style={{
						height: 90,
						width: 60,
						marginTop: p.imgURL ? 0 : -10,
					}}
					className="flex-shrink-0 d-flex justify-content-center align-items-center"
				>
					<PlayerPicture
						face={p.face}
						imgURL={p.imgURL}
						colors={t.colors}
						jersey={t.jersey}
						lazy
					/>
				</div>
				<div className="d-flex flex-column justify-content-end">
					<div className="d-flex flex-wrap gap-2">
						<h1 className="mb-0 text-nowrap">
							<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
						</h1>
						<div className="d-flex align-items-center">
							<Mood defaultType="user" p={p} />
							<RatingsStatsPopover pid={p.pid} defaultWatch={p.watch} />
						</div>
					</div>
					<div>
						{p.age} years old
						{!challengeNoRatings
							? `; Overall: ${p.ratings.ovr}; Potential: ${p.ratings.pot}`
							: null}
					</div>
					<div>
						{extension
							? `Extension (current contract: ${currentContract ? `${helpers.formatCurrency(currentContract.amount, "M")} thru ${currentContract.exp}` : "none"})`
							: resigning
								? "Re-signing"
								: "Free Agent"}
						{message ? (
							<HelpPopover className="ms-1">{message}</HelpPopover>
						) : null}
					</div>
				</div>
				<div className="ms-auto d-none d-sm-flex flex-column justify-content-end align-items-end text-nowrap">
					{salaryCapType !== "none" ? (
						<>
							<div>Salary Cap: {helpers.formatCurrency(salaryCap, "M")}</div>
							<div>Payroll: {helpers.formatCurrency(payroll, "M")}</div>
							<div>Cap Space: {helpers.formatCurrency(capSpace, "M")}</div>
						</>
					) : (
						<div>Payroll: {helpers.formatCurrency(payroll, "M")}</div>
					)}
				</div>
			</div>
			{capExceptions ? (
				<div className="mb-2 small" style={widthStyle}>
					<CapExceptions capExceptions={capExceptions} />
				</div>
			) : null}
		</>
	);
};

const ContractTermsControls = ({
	terms,
	setTerms,
}: {
	terms: ContractTerms;
	setTerms: (terms: ContractTerms) => void;
}) => {
	return (
		<div className="d-flex flex-wrap gap-2 mb-2" style={widthStyle}>
			<div className="input-group input-group-sm" style={{ width: "auto" }}>
				<span className="input-group-text">Option</span>
				<select
					className="form-select"
					value={terms.option ?? "none"}
					onChange={(event) => {
						const value = event.target.value;
						setTerms({
							...terms,
							option:
								value === "player" || value === "team" ? value : undefined,
						});
					}}
				>
					<option value="none">None</option>
					<option value="player">Player option (-5%)</option>
					<option value="team">Team option (+10%)</option>
				</select>
			</div>
			<div className="input-group input-group-sm" style={{ width: "auto" }}>
				<span className="input-group-text">Guaranteed after year 1</span>
				<select
					className="form-select"
					value={terms.guaranteed ?? 1}
					onChange={(event) => {
						const value = Number.parseFloat(event.target.value);
						setTerms({
							...terms,
							guaranteed: value < 1 ? value : undefined,
						});
					}}
				>
					{GUARANTEE_LEVELS.map((level) => (
						<option key={level} value={level}>
							{Math.round(level * 100)}%
							{level < 1 ? ` (+${Math.round(20 * (1 - level))}%)` : ""}
						</option>
					))}
				</select>
			</div>
			<HelpPopover>
				An option is on the final season. With a player option, he decides
				whether to stay for that season, so he'll take a bit less. With a team
				option, you decide, so he wants more. If you release a player, you only
				owe the guaranteed part of seasons after the current one. Options and
				guarantees only apply to contracts of at least 2 years.
			</HelpPopover>
		</div>
	);
};

// Coach Decisions: a role promised with the offer. He's more willing (and asks for a little less); the coach honors it, and breaking it
// hurts his mood
const RolePromiseControl = ({
	pid,
	value,
	reload,
}: {
	pid: number;
	value: "none" | "starter" | "rotation";
	reload?: () => void;
}) => {
	return (
		<div className="mb-3" style={widthStyle}>
			<label className="form-label mb-1" htmlFor="negotiation-role-promise">
				Promise a role
			</label>
			<select
				id="negotiation-role-promise"
				className="form-select form-select-sm"
				value={value}
				onChange={async (event) => {
					await toWorker("main", "setNegotiationRolePromise", {
						pid,
						role: event.target.value as "none" | "starter" | "rotation",
					});
					reload?.();
				}}
			>
				<option value="none">No promise</option>
				<option value="rotation">A rotation spot (15+ minutes)</option>
				<option value="starter">A starting job</option>
			</select>
			<div className="form-text">
				A promise makes him more willing to sign. Your head coach honors it if
				he decides the starters and rotation; if it's broken, he'll be unhappy.
			</div>
		</div>
	);
};

const Negotiation = ({
	contractOptions,
	contractTermsEnabled,
	close,
	p,
	reload,
	rolePromise,
}: Pick<
	NegotaitionModalProps,
	"contractOptions" | "contractTermsEnabled" | "p" | "rolePromise"
> & {
	close: () => void;
	reload?: () => void;
}) => {
	const [terms, setTerms] = useState<ContractTerms>({});
	const { minContract } = useLocal(["minContract"]);
	return (
		<>
			{rolePromise !== undefined ? (
				<RolePromiseControl pid={p.pid} value={rolePromise} reload={reload} />
			) : null}
			{contractTermsEnabled ? (
				<ContractTermsControls terms={terms} setTerms={setTerms} />
			) : null}
			<div className="list-group" style={widthStyle}>
				{contractOptions.map((contractRaw, i) => {
					const rowTerms = contractTermsEnabled
						? normalizeContractTerms(terms, contractRaw.years)
						: undefined;
					// Without terms, keep the exact amount, since rounding it could turn a minimum contract (like $1.157M) into slightly more than the minimum, which can't be signed over the cap. With terms, round to the nearest $10k, but never below the minimum.
					const termsFactor = getContractTermsFactor(
						rowTerms,
						contractRaw.years,
					);
					const contract = {
						...contractRaw,
						amount:
							termsFactor === 1
								? contractRaw.amount
								: Math.max(
										minContract / 1000,
										Math.round(contractRaw.amount * termsFactor * 100) / 100,
									),
					};
					return (
						<div
							key={i}
							className={clsx("d-flex align-items-center list-group-item", {
								"list-group-item-success": contract.smallestAmount,
							})}
						>
							<div className="flex-grow-1">
								<b>{helpers.formatCurrency(contract.amount, "M")}</b>/year for{" "}
								{contract.years} {helpers.plural("year", contract.years)}{" "}
								(through {contract.exp})
								{rowTerms ? (
									<div className="small text-body-secondary">
										{describeContractTerms(rowTerms, contract.exp)}
									</div>
								) : null}
								{contract.exception && contract.disabledReason === undefined ? (
									<div
										className="small text-body-secondary"
										data-testid="uses-cap-exception"
									>
										Uses your {describeCapException(contract.exception)}
									</div>
								) : null}
								{contract.exceptionTooLong ? (
									<div
										className="small text-danger"
										data-testid="cap-exception-too-long"
									>
										Too long for your{" "}
										{describeCapException(contract.exceptionTooLong.exception)}{" "}
										(up to {contract.exceptionTooLong.maxYears}{" "}
										{helpers.plural("year", contract.exceptionTooLong.maxYears)}
										)
									</div>
								) : null}
							</div>

							<SignButton
								p={p}
								amount={contract.amount}
								exp={contract.exp}
								disabledReason={contract.disabledReason}
								onSuccess={close}
								terms={rowTerms}
							/>
						</div>
					);
				})}
			</div>
		</>
	);
};

export const NegotiationModal = ({
	close,
	negotiationProps,
	reload,
	show,
}: {
	close: () => void;
	negotiationProps: NegotaitionModalProps | undefined;
	reload?: () => void;
	show: boolean;
}) => {
	return (
		<Modal show={show} onHide={close}>
			<Modal.Body>
				<button
					type="button"
					className="btn-close"
					aria-label="Close"
					onClick={close}
					style={{
						position: "absolute",
						top: 16,
						right: 16,
					}}
				></button>
				{negotiationProps ? (
					<>
						<NegotiationHeader {...negotiationProps} />
						{negotiationProps.faInfo ? (
							<FaInfoBox faInfo={negotiationProps.faInfo} />
						) : null}
						<Negotiation {...negotiationProps} close={close} reload={reload} />
					</>
				) : null}
			</Modal.Body>
		</Modal>
	);
};

export const useNegotiaionModal = () => {
	const [state, setState] = useState<
		| {
				status: "loaded";
				props: NegotaitionModalProps;
				show: boolean;
		  }
		| {
				status: "init";
		  }
	>({
		status: "init",
	});

	const show = state.status === "loaded" && state.show;

	const loadingPid = useRef<number | undefined>(undefined);

	// After a change that moves his asking price (a role promise): the same negotiation, reloaded
	const reload = async () => {
		if (state.status !== "loaded") {
			return;
		}
		const pid = state.props.p.pid;
		const newProps = await toWorker("main", "getNegotiationProps", pid);
		if (typeof newProps !== "string") {
			setState((current) =>
				current.status === "loaded" && current.props.p.pid === pid
					? { ...current, props: newProps }
					: current,
			);
		}
	};

	const props = {
		reload,
		close: () => {
			if (show) {
				setState((state) => {
					if (state.status === "loaded") {
						return { ...state, show: false };
					}

					return state;
				});
			}
		},
		negotiationProps: state.status === "loaded" ? state.props : undefined,
		show,
	};

	return {
		negotiate: async (pid: number) => {
			loadingPid.current = pid;

			const newProps = await toWorker("main", "getNegotiationProps", pid);

			if (loadingPid.current !== pid) {
				// Must have clicked another button
				return;
			}

			if (typeof newProps === "string") {
				showNotification({
					type: "error",
					text: newProps,
				});
			} else {
				setState({
					status: "loaded",
					props: newProps,
					show: true,
				});
			}
		},
		props,
	};
};
