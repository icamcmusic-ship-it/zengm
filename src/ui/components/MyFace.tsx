import type { FaceConfig } from "facesjs";
import { Face } from "facesjs/react";
import { useMemo } from "react";
import { prepareFaceForDisplay } from "../../common/faceRender.ts";
import { buildIds, type Expression } from "../../common/faceExtras.ts";
import { DEFAULT_JERSEY, DEFAULT_TEAM_COLORS } from "../../common/constants.ts";
import { useFeatureOn } from "../util/nativeFeatures.ts";

const isChristmas = () => {
	const now = new Date();
	return now.getMonth() === 11 && now.getDate() === 25;
};

export const MyFace = ({
	age,
	colors = DEFAULT_TEAM_COLORS,
	expression,
	face,
	jersey = DEFAULT_JERSEY,
	lazy,
}: {
	// His age, when known (a beard shadow isn't drawn on young faces from before that rule)
	age?: number;
	colors?: [string, string, string];
	// A display-only expression (common/faceExtras.ts)
	expression?: Expression;
	face: FaceConfig;
	jersey?: string;
	lazy?: boolean;
}) => {
	let overrides;
	if (__SPORT === "baseball") {
		const [jerseyId, accessoryId] = jersey.split(":");
		overrides = {
			teamColors: colors,
			jersey: {
				id: jerseyId!,
			},
			accessories: {
				id: accessoryId!,
			},
		};
	} else {
		overrides = {
			teamColors: colors,
			jersey: {
				id: jersey,
			},
		};
	}

	if (isChristmas()) {
		overrides.accessories = { id: "santa-hat" };
	}

	// Facial hair fitted to the head's jaw (common/faceFit.ts) with League Extras "New Face Styles" or "Face Aging" on
	const forkFacesOn = useFeatureOn("forkFaces");
	const faceAgingOn = useFeatureOn("faceAging");
	const fitFacialHair = forkFacesOn || faceAgingOn;
	const displayFace = useMemo(
		() => prepareFaceForDisplay(face, { fitFacialHair, expression, age }),
		[face, fitFacialHair, expression, age],
	);

	// His build (neck, shoulders: face.fork.build) warps the body and the jersey alike, so every jersey fits
	const ids = useMemo(
		() => buildIds(displayFace, overrides.jersey.id),
		[displayFace, overrides.jersey.id],
	);
	if (ids.jersey !== overrides.jersey.id) {
		overrides.jersey = { id: ids.jersey };
	}
	const drawnFace =
		ids.body === displayFace.body.id
			? displayFace
			: { ...displayFace, body: { ...displayFace.body, id: ids.body } };

	return (
		<Face
			face={drawnFace}
			ignoreDisplayErrors
			lazy={lazy}
			overrides={overrides}
			style={{
				aspectRatio: "2/3",
			}}
		/>
	);
};
