import { generate, svgsIndex, type FaceConfig } from "facesjs";
import { idb } from "../db/index.ts";
import type { PlayerWithoutKey, Race } from "../../common/types.ts";
import { DEFAULT_JERSEY } from "../../common/constants.ts";
import g from "./g.ts";
import { defaultGameAttributes } from "../../common/defaultGameAttributes.ts";
import { bySport } from "../../common/sportFunctions.ts";
import { registerGlobal } from "../../common/registerGlobal.ts";
import { familyFace, styleFace } from "../../common/faceStyles.ts";
import { migrateRetiredFaceParts } from "../../common/faceRetired.ts";
import { featureOn } from "./nativeFeatures.ts";

export const generateFace = ({
	age,
	staff,
	country,
	height,
	weight,
	twin,
	...options
}: (
	| { race?: Race; relative?: undefined }
	| { race?: undefined; relative?: FaceConfig }
) & {
	// Age of the person, for age-appropriate styles (League Extras "New Face Styles")
	age?: number;
	// A coach or GM: staff-only looks from 40 (League Extras "New Face Styles")
	staff?: boolean;
	// His country (regional hair textures), height in inches and weight in pounds (a weak link to his build)
	country?: string;
	height?: number;
	weight?: number;
	// A twin of the relative: the same face apart from hair and beard
	twin?: boolean;
} = {}) => {
	let overrides: any;

	if (__SPORT === "baseball") {
		const [jersey, accessory] = DEFAULT_JERSEY.split(":");
		overrides = {
			jersey: {
				id: jersey,
			},
			accessories: {
				id: accessory,
			},
		};
	} else {
		overrides = {
			jersey: {
				id: DEFAULT_JERSEY,
			},
		};
	}

	if (__SPORT !== "basketball") {
		overrides.glasses = {
			id: "none",
		};
	}

	// Careful, because this can be called from the team editor before a league is created
	const gender = Object.hasOwn(g, "gender")
		? g.get("gender")
		: defaultGameAttributes.gender;

	let face = generate(overrides, {
		gender,
		...options,
	});

	const allowEyeBlack = bySport({
		baseball: true, // Doesn't matter, gets replaced by hat
		basketball: false,
		football: true,
		hockey: false,
	});

	while (
		// Baseball hat is only for baseball
		(__SPORT !== "baseball" && face.accessories.id.startsWith("hat")) ||
		(!allowEyeBlack && face.accessories.id === "eye-black") ||
		face.accessories.id === "santa-hat"
	) {
		face = generate(overrides, {
			gender,
			...options,
		});
	}

	// League Extras "New Face Styles": hair, beards and the fork's other parts picked to fit his hair texture, age and a rarity
	// tier. Seeded from the face itself, so no random numbers are drawn (common/faceStyles.ts)
	// The league's season, for era curves (before a league exists: none)
	let season: number | undefined;
	try {
		season = Object.hasOwn(g, "season") ? g.get("season") : undefined;
	} catch {}
	if (gender === "male" && featureOn("forkFaces") && options.relative) {
		// Family resemblance (common/faceStyles.ts familyFace): the fork's extras run in the family, hair and beard are his own
		familyFace(face, options.relative, {
			age,
			facialHairIds: svgsIndex.facialHair,
			season,
			country,
			height,
			weight,
			twin,
		});
	} else if (gender === "male" && featureOn("forkFaces")) {
		styleFace(
			face,
			{
				age,
				facialHairIds: svgsIndex.facialHair,
				staff,
				season,
				country,
				height,
				weight,
			},
			// No headbands with a suit later, no glasses outside basketball
			(part) =>
				__SPORT !== "basketball" &&
				(part.feature === "glasses" || part.feature === "accessories"),
		);
	}

	return face;
};

export const upgradeFace = async (p: PlayerWithoutKey) => {
	// TEMP DISABLE WITH ESLINT 9 UPGRADE eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
	if (!p.face || !p.face.accessories) {
		// @ts-expect-error
		p.face2 = p.face;
		p.face = generateFace();
		await idb.cache.players.put(p);
		return;
	}
	// Retired face parts (common/faceRetired.ts): saved with the replacement the first time his page or editor is opened (they
	// are already drawn and aged with it everywhere else)
	const migrated = migrateRetiredFaceParts(p.face);
	if (migrated !== p.face) {
		p.face = migrated;
		await idb.cache.players.put(p);
	}
};

registerGlobal({
	face: {
		generate: generateFace,
	},
});
