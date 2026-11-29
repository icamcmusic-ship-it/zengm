// Retired fork face parts. A retired part is no longer registered (so not in svgsIndex, the Face Style Gallery or Customize
// Player), never generated and never picked by style events or hair loss, and every stored face that names one is drawn and
// aged with its replacement: migrateRetiredFaceParts runs when a face is displayed (faceRender.prepareFaceForDisplay) and
// replacementFacePartId when aging fields are read or written (faceAging), so stored faces, aging bases (p.faceAging.b / g)
// and history snapshots all pick up the replacement without a database upgrade. Retired ids are never reused.
//
// Kept in its own module (no SVG imports) so face aging can use it without pulling in the part catalogue.
import type { FaceConfig } from "facesjs";

type Feature = "hair" | "hairBg" | "facialHair";

export const RETIRED_FACE_PARTS: Readonly<
	Record<Feature, Readonly<Record<string, string>>>
> = {
	// "fork-buzz": a half-transparent hair-coloured cap whose lower edge read as a single dark band from temple to temple
	// across an otherwise bald scalp, not as a buzz cut. facesjs' "short-fade" is an opaque buzz with a faded edge.
	hair: { "fork-buzz": "short-fade" },
	hairBg: {},
	facialHair: {},
};

export const isRetiredFacePart = (feature: Feature, id: string) =>
	Object.hasOwn(RETIRED_FACE_PARTS[feature], id);

export const replacementFacePartId = (feature: Feature, id: string) =>
	isRetiredFacePart(feature, id) ? RETIRED_FACE_PARTS[feature][id]! : id;

// The face with every retired part swapped for its replacement (the same object when nothing changes)
export const migrateRetiredFaceParts = <T extends FaceConfig>(face: T): T => {
	let out = face;
	for (const feature of Object.keys(RETIRED_FACE_PARTS) as Feature[]) {
		const part = face[feature] as { id: string } | undefined;
		if (part && isRetiredFacePart(feature, part.id)) {
			if (out === face) {
				out = { ...face };
			}
			(out as any)[feature] = {
				...part,
				id: replacementFacePartId(feature, part.id),
			};
		}
	}
	return out;
};
