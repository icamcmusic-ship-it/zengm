// Fork Manual: a player-facing guide to everything this fork adds or changes compared to upstream Basketball GM.
// League independent, static content from ./content.ts, loaded on demand so it stays out of the main bundle.
import { useEffect, useState, type MouseEvent } from "react";
import { Modal } from "../../components/Modal.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import type { ManualEntry, ManualImage, ManualSection } from "./content.ts";

const slug = (text: string) =>
	text
		.toLowerCase()
		.replace(/[^\da-z]+/g, "-")
		.replace(/^-|-$/g, "");

const summaryText = (entry: ManualEntry) =>
	[
		entry.title,
		entry.where,
		entry.toggle,
		...entry.body,
		...(entry.images ?? []).flatMap((image) => [image.alt, image.caption]),
	]
		.join(" ")
		.toLowerCase();

const detailText = (entry: ManualEntry) =>
	[
		...(entry.how ?? []),
		...(entry.steps ?? []),
		...(entry.examples ?? []).flatMap((example) => [
			example.title,
			...example.text,
		]),
		...(entry.tips ?? []),
		...(entry.caveats ?? []),
	]
		.join(" ")
		.toLowerCase();

const hasDetails = (entry: ManualEntry) =>
	!!(
		entry.how?.length ||
		entry.steps?.length ||
		entry.examples?.length ||
		entry.tips?.length ||
		entry.caveats?.length
	);

// Scroll in the page instead of letting the router handle the hash link
const scrollTo = (id: string) => (event: MouseEvent) => {
	event.preventDefault();
	document.getElementById(id)?.scrollIntoView();
};

const List = ({
	title,
	items,
	ordered,
}: {
	title: string;
	items: string[] | undefined;
	ordered?: boolean;
}) => {
	if (!items || items.length === 0) {
		return null;
	}
	const Tag = ordered ? "ol" : "ul";
	return (
		<>
			<h4 className="h6 mt-3 mb-1">{title}</h4>
			<Tag className="mb-2 ps-4">
				{items.map((item, i) => (
					<li key={i} className="mb-1">
						{item}
					</li>
				))}
			</Tag>
		</>
	);
};

const Figures = ({
	images,
	onOpen,
}: {
	images: ManualImage[];
	onOpen: (image: ManualImage) => void;
}) => (
	<div className="d-flex flex-wrap gap-3 my-2">
		{images.map((image) => {
			// Narrow images (side menu, trade summary) stay narrow, wide ones are shown at most 420 px wide
			const maxWidth = Math.min(image.width, image.width < 400 ? 160 : 420);
			return (
				<figure
					key={image.src}
					className="figure mb-0"
					style={{ maxWidth, width: "100%" }}
				>
					<button
						type="button"
						className="btn p-0 border-0 d-block w-100"
						title="Click to view larger"
						onClick={() => {
							onOpen(image);
						}}
					>
						<img
							src={image.src}
							alt={image.alt}
							width={image.width}
							height={image.height}
							loading="lazy"
							decoding="async"
							className="figure-img img-fluid rounded border mb-1"
							style={{
								width: "100%",
								height: "auto",
								maxHeight: 320,
								objectFit: "cover",
								objectPosition: "top",
							}}
						/>
					</button>
					{image.caption ? (
						<figcaption className="figure-caption small">
							{image.caption}
						</figcaption>
					) : null}
				</figure>
			);
		})}
	</div>
);

const Entry = ({
	entry,
	id,
	open,
	onOpenImage,
}: {
	entry: ManualEntry;
	id: string;
	open: boolean;
	onOpenImage: (image: ManualImage) => void;
}) => (
	<div id={id} className="mb-4">
		<h3 className="h5">{entry.title}</h3>
		{entry.where || entry.toggle ? (
			<ul className="list-unstyled small text-body-secondary mb-2">
				{entry.where ? (
					<li>
						<b>Where:</b> {entry.where}
					</li>
				) : null}
				{entry.toggle ? (
					<li>
						<b>Setting:</b> {entry.toggle}
					</li>
				) : null}
			</ul>
		) : null}
		{entry.body.map((paragraph, i) => (
			<p key={i} className="mb-2">
				{paragraph}
			</p>
		))}
		{entry.images && entry.images.length > 0 ? (
			<Figures images={entry.images} onOpen={onOpenImage} />
		) : null}
		{hasDetails(entry) ? (
			<details open={open} className="border rounded px-3 py-2 mt-2">
				<summary className="text-primary" style={{ cursor: "pointer" }}>
					More:{" "}
					{[
						entry.how?.length ? "how it works" : undefined,
						entry.steps?.length ? "how to use it" : undefined,
						entry.examples?.length
							? entry.examples.length === 1
								? "example"
								: "examples"
							: undefined,
						entry.tips?.length ? "tips" : undefined,
						entry.caveats?.length ? "caveats" : undefined,
					]
						.filter(Boolean)
						.join(", ")}
				</summary>
				<List title="How it works" items={entry.how} />
				<List title="How to use it" items={entry.steps} ordered />
				{entry.examples?.map((example, i) => (
					<div key={i} className="card bg-body-tertiary my-2">
						<div className="card-body py-2 px-3">
							<div className="small text-body-secondary text-uppercase fw-bold">
								Example
							</div>
							<div className="fw-bold mb-1">{example.title}</div>
							{example.text.map((paragraph, j) => (
								<p key={j} className="mb-1">
									{paragraph}
								</p>
							))}
						</div>
					</div>
				))}
				<List title="Tips" items={entry.tips} />
				<List title="Caveats" items={entry.caveats} />
			</details>
		) : null}
	</div>
);

const ForkManual = () => {
	useTitleBar({ title: "Fork Manual" });

	const [allSections, setAllSections] = useState<ManualSection[] | undefined>();
	const [search, setSearch] = useState("");
	// Expand all / collapse all: bumping the version remounts the details elements with the new default
	const [expandAll, setExpandAll] = useState(false);
	const [version, setVersion] = useState(0);
	const [bigImage, setBigImage] = useState<ManualImage | undefined>();

	useEffect(() => {
		let cancelled = false;
		void import("./content.ts").then(({ MANUAL_SECTIONS }) => {
			if (!cancelled) {
				setAllSections(MANUAL_SECTIONS);
			}
		});
		return () => {
			cancelled = true;
		};
	}, []);

	// A link to an entry (#section-entry) only has a target once the content is loaded
	useEffect(() => {
		if (allSections && location.hash.length > 1) {
			document.getElementById(location.hash.slice(1))?.scrollIntoView();
		}
	}, [allSections]);

	const words = search.toLowerCase().split(/\s+/).filter(Boolean);

	const sections = (allSections ?? [])
		.map((section) => ({
			...section,
			entries: section.entries.flatMap((entry) => {
				if (words.length === 0) {
					return [{ entry, inDetails: false }];
				}
				const summary = `${section.title.toLowerCase()} ${summaryText(entry)}`;
				const details = detailText(entry);
				const text = `${summary} ${details}`;
				if (!words.every((word) => text.includes(word))) {
					return [];
				}
				// Open the details when part of the match is only in there
				const inDetails = !words.every((word) => summary.includes(word));
				return [{ entry, inDetails }];
			}),
		}))
		.filter((section) => section.entries.length > 0);

	const numEntries = (allSections ?? []).reduce(
		(sum, section) => sum + section.entries.length,
		0,
	);

	return (
		<>
			<p id="fork-manual-top">
				Everything this version of the game adds or changes compared to the
				original Basketball GM: what each feature is, where to find it, how it
				works and how to use it, and which <b>League Extras</b> switch (Tools →
				League Settings → League Extras) controls it. Settings are given with
				their defaults for <i>new leagues</i> and for <i>existing leagues</i>{" "}
				(leagues made before the switch existed). Open <b>More</b> under an
				entry for the details, examples and tips; click a screenshot to see it
				larger.
			</p>

			<div className="d-flex flex-wrap align-items-center gap-2 mb-3">
				<input
					type="search"
					className="form-control"
					style={{ maxWidth: 400 }}
					placeholder="Search the manual"
					aria-label="Search the manual"
					value={search}
					onChange={(event) => {
						setSearch(event.target.value);
					}}
				/>
				<div className="btn-group btn-group-sm">
					<button
						type="button"
						className="btn btn-outline-secondary"
						onClick={() => {
							setExpandAll(true);
							setVersion((v) => v + 1);
						}}
					>
						Expand all
					</button>
					<button
						type="button"
						className="btn btn-outline-secondary"
						onClick={() => {
							setExpandAll(false);
							setVersion((v) => v + 1);
						}}
					>
						Collapse all
					</button>
				</div>
			</div>

			{allSections === undefined ? (
				<p className="text-body-secondary">Loading the manual...</p>
			) : (
				<nav className="card mb-4" aria-label="Table of contents">
					<div className="card-body">
						<h2 className="h5 card-title">
							Contents{" "}
							<span className="small text-body-secondary fw-normal">
								(
								{words.length > 0
									? `${sections.reduce((sum, section) => sum + section.entries.length, 0)} of ${numEntries} entries match`
									: `${numEntries} entries`}
								)
							</span>
						</h2>
						<ol className="mb-0">
							{sections.map((section) => (
								<li key={section.id}>
									<a href={`#${section.id}`} onClick={scrollTo(section.id)}>
										{section.title}
									</a>{" "}
									<span className="text-body-secondary">
										({section.entries.length})
									</span>
								</li>
							))}
						</ol>
						{sections.length === 0 ? (
							<p className="mb-0">Nothing matches your search.</p>
						) : null}
					</div>
				</nav>
			)}

			{sections.map((section) => (
				<section key={section.id} className="mb-5">
					<h2 id={section.id} className="border-bottom pb-1">
						{section.title}
					</h2>
					{section.intro ? <p>{section.intro}</p> : null}
					{section.entries.map(({ entry, inDetails }) => {
						const id = `${section.id}-${slug(entry.title)}`;
						return (
							<Entry
								key={`${id}-${version}-${inDetails}`}
								entry={entry}
								id={id}
								open={expandAll || inDetails}
								onOpenImage={setBigImage}
							/>
						);
					})}
					<a
						href="#fork-manual-top"
						className="small"
						onClick={scrollTo("fork-manual-top")}
					>
						Back to top
					</a>
				</section>
			))}

			<Modal
				size="xl"
				show={bigImage !== undefined}
				onHide={() => {
					setBigImage(undefined);
				}}
			>
				<Modal.Header closeButton>
					<Modal.Title className="h6">
						{bigImage?.caption ?? bigImage?.alt}
					</Modal.Title>
				</Modal.Header>
				<Modal.Body className="text-center">
					{bigImage ? (
						<img
							src={bigImage.src}
							alt={bigImage.alt}
							width={bigImage.width}
							height={bigImage.height}
							className="img-fluid"
							style={{ height: "auto" }}
						/>
					) : null}
				</Modal.Body>
			</Modal>
		</>
	);
};

export default ForkManual;
