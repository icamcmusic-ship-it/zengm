import type { FaceConfig } from "facesjs";
import { MyFace } from "./MyFace.tsx";
import type { Expression } from "../../common/faceExtras.ts";

const imgStyle = {
	maxHeight: "100%",
	maxWidth: "100%",
};

export const PlayerPicture = ({
	age,
	colors,
	expression,
	face,
	imgURL,
	jersey,
	lazy,
}: {
	age?: number;
	colors?: [string, string, string];
	expression?: Expression;
	face?: FaceConfig;
	imgURL?: string;
	jersey?: string;
	lazy?: boolean;
}) => {
	if (imgURL) {
		return <img alt="Player" src={imgURL} style={imgStyle} />;
	}

	if (face) {
		return (
			<MyFace
				age={age}
				colors={colors}
				expression={expression}
				face={face}
				jersey={jersey}
				lazy={lazy}
			/>
		);
	}

	return null;
};
