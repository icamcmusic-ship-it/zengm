// Face style gallery: every option of a face feature drawn side by side on a few sample faces (different skin and hair colours),
// to check how parts overlap. Includes the fork's own parts (common/faceParts.ts) and the setting that turns them on.
import { useState } from "react";
import { generate, type FaceConfig } from "facesjs";
import { Face } from "facesjs/react";
import useTitleBar from "../hooks/useTitleBar.tsx";
import {
	builtinFacePartIds,
	FORK_FACE_PARTS,
	registerForkFaceParts,
	type FacePartFeature,
} from "../../common/faceParts.ts";
import { DEFAULT_JERSEY } from "../../common/constants.ts";
import { prepareFaceForDisplay } from "../../common/faceRender.ts";
import {
	buildIds,
	EXPRESSIONS,
	HAIRLINE_SHAPES,
	type Expression,
} from "../../common/faceExtras.ts";
import { SKIN_DETAIL_IDS } from "../../common/faceSkin.ts";
import type { ForkFaceExtra } from "../../common/faceAging.ts";
import { useFeatureOn } from "../util/nativeFeatures.ts";

// The face ideas' extras (face.fork, common/faceExtras.ts): each option is a change to the sample faces
type ExtraOption = {
	id: string;
	fork?: ForkFaceExtra;
	hair?: string;
	expression?: Expression;
};
const EXTRAS: Record<string, ExtraOption[]> = {
	"skin layer": SKIN_DETAIL_IDS.map((id) => ({ id, fork: { skin: [id] } })),
	hairline: HAIRLINE_SHAPES.flatMap((hl) =>
		[0, 1, 2, 3].map((hr) => ({
			id: `${hl}${hr > 0 ? `, receding ${hr}` : ""}`,
			fork: { hl, hr },
			hair: "short",
		})),
	),
	"grey pattern": (["temples", "salt"] as const).flatMap((gp) =>
		[0.3, 0.6, 0.9].map((gt) => ({
			id: `${gp} ${gt}`,
			fork: { gp, gt },
			hair: "short",
		})),
	),
	"face shape": [
		{ id: "narrow cheeks, narrow jaw", fork: { shape: [0.94, 0.94] } },
		{ id: "wide cheeks, wide jaw", fork: { shape: [1.06, 1.06] } },
		{ id: "high cheekbones, narrow jaw", fork: { shape: [1.06, 0.94] } },
		{ id: "narrow cheeks, wide jaw", fork: { shape: [0.94, 1.06] } },
		{ id: "eyes wide-set", fork: { eyes: 5 } },
		{ id: "eyes close-set", fork: { eyes: -5 } },
		{ id: "ears set low", fork: { ear: 10 } },
		{ id: "old age 1", fork: { ag: 1 } },
		{ id: "old age 3, ear hair", fork: { ag: 3, eh: 1 } },
		{ id: "grey chin stripe", fork: { cs: 1 } },
	],
	build: [
		{ id: "thin neck", fork: { build: [0.88, 0, 0] } },
		{ id: "thick neck", fork: { build: [1.22, 0, 0] } },
		{ id: "sloping shoulders", fork: { build: [1, 12, 0] } },
		{ id: "square shoulders", fork: { build: [1, -6, 0] } },
		{ id: "long neck", fork: { build: [0.94, 4, 12] } },
	],
	expression: EXPRESSIONS.map((expression) => ({ id: expression, expression })),
};
type Tab = FacePartFeature | keyof typeof EXTRAS;

const FEATURES: FacePartFeature[] = [
	"hair",
	"hairBg",
	"head",
	"ear",
	"eye",
	"eyebrow",
	"nose",
	"mouth",
	"facialHair",
	"glasses",
	"accessories",
	"body",
	"eyeLine",
	"smileLine",
	"miscLine",
];

// Skin and hair colours of the sample faces (light to dark skin; black, brown, blond and red hair)
const SAMPLES: { skin: string; hair: string }[] = [
	{ skin: "#f2d6cb", hair: "#e9c67b" },
	{ skin: "#ddb7a0", hair: "#B55239" },
	{ skin: "#bb876f", hair: "#3D2314" },
	{ skin: "#7a4d3a", hair: "#272421" },
];

const makeSamples = (): FaceConfig[] =>
	SAMPLES.map(({ skin, hair }) => {
		const face = generate(
			{ jersey: { id: DEFAULT_JERSEY } },
			{ gender: "male" },
		);
		face.body.color = skin;
		face.hair.color = hair;
		face.accessories.id = "none";
		face.glasses.id = "none";
		return face;
	});

const withPart = (
	face: FaceConfig,
	feature: FacePartFeature,
	id: string,
): FaceConfig => ({
	...face,
	[feature]: { ...face[feature], id },
	// Show hair over a hairBg option, and no hat hiding a hair option
	...(feature === "hairBg" ? { hair: { ...face.hair, id: "short" } } : {}),
});

const FaceStyleGallery = () => {
	useTitleBar({ title: "Face Style Gallery" });

	// The gallery always shows the fork's parts, so they are registered while it is open (append-only, existing faces unchanged)
	useState(() => {
		registerForkFaceParts();
	});

	// In a league with "New Face Styles" or "Face Aging", facial hair is drawn fitted to each head, as on the player pages
	const forkFacesOn = useFeatureOn("forkFaces");
	const faceAgingOn = useFeatureOn("faceAging");
	const fitFacialHair = forkFacesOn || faceAgingOn;

	const [feature, setFeature] = useState<Tab>("hair");
	const extras = EXTRAS[feature];
	const [samples, setSamples] = useState(makeSamples);

	const builtin = extras ? [] : builtinFacePartIds(feature as FacePartFeature);
	const fork = extras
		? extras.map((option) => option.id)
		: FORK_FACE_PARTS.filter((part) => part.feature === feature).map(
				(part) => part.id,
			);

	// A sample face with one option: a part (feature tabs) or an extra (the face ideas' tabs)
	const sampleFace = (face: FaceConfig, id: string) => {
		const option = extras?.find((o) => o.id === id);
		if (!option) {
			return {
				face: prepareFaceForDisplay(
					withPart(face, feature as FacePartFeature, id),
					{ fitFacialHair },
				),
				jersey: DEFAULT_JERSEY,
			};
		}
		let f: FaceConfig = {
			...face,
			...(option.hair ? { hair: { ...face.hair, id: option.hair } } : {}),
			...(option.fork?.cs
				? { facialHair: { ...face.facialHair, id: "beard2" } }
				: {}),
		};
		f = { ...f, fork: { ...option.fork } } as FaceConfig;
		const shown = prepareFaceForDisplay(f, {
			fitFacialHair,
			expression: option.expression,
		});
		const ids = buildIds(shown, DEFAULT_JERSEY);
		return {
			face: { ...shown, body: { ...shown.body, id: ids.body } },
			jersey: ids.jersey,
		};
	};

	const renderOption = (id: string, isFork: boolean) => (
		<div key={id} className="border rounded p-1" style={{ width: 4 * 64 + 16 }}>
			<div className="text-center small">
				{id}
				{isFork ? <span className="badge bg-info ms-1">fork</span> : null}
			</div>
			<div className="d-flex">
				{samples.map((face, i) => {
					const shown = sampleFace(face, id);
					return (
						<div key={i} style={{ width: 64 }}>
							<Face
								face={shown.face}
								ignoreDisplayErrors
								lazy
								overrides={{ jersey: { id: shown.jersey } }}
								style={{ aspectRatio: "2/3" }}
							/>
						</div>
					);
				})}
			</div>
		</div>
	);

	return (
		<>
			<p>
				Every option of a face feature on {SAMPLES.length} sample faces, to
				check how parts overlap. Parts marked <i>fork</i> are this fork's own
				additions; they are only added after facesjs' own options and never
				replace one. New male players get them, picked to fit their hair texture
				and age, when League Extras → New Face Styles is on (on for new
				leagues). In a player's face editor (Customize Player), the More styles
				menu sets them by hand.
			</p>
			<div className="d-flex flex-wrap gap-2 mb-3">
				<div className="btn-group flex-wrap">
					{[...FEATURES, ...Object.keys(EXTRAS)].map((f) => (
						<button
							key={f}
							type="button"
							className={`btn btn-sm ${f === feature ? "btn-primary" : "btn-light-bordered"}`}
							onClick={() => setFeature(f)}
						>
							{f}
						</button>
					))}
				</div>
				<button
					type="button"
					className="btn btn-sm btn-secondary"
					onClick={() => setSamples(makeSamples())}
				>
					New sample faces
				</button>
			</div>
			<p className="text-body-secondary">
				{builtin.length} facesjs options
				{fork.length > 0 ? `, ${fork.length} fork options` : ""}
			</p>
			<div className="d-flex flex-wrap gap-2">
				{fork.map((id) => renderOption(id, true))}
				{builtin.map((id) => renderOption(id, false))}
			</div>
		</>
	);
};

export default FaceStyleGallery;
