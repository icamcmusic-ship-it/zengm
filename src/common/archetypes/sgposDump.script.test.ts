// @ts-nocheck
/* eslint-disable */
// sgpos: dumps every real player-season from 2000 (as a real-players league reads him at the preseason: ratings, the position
// the game gives him, his listed position and height, his playmaking stats of the seasons before and of that season) for the
// offline fits of the guards' roles (lead playmaking) against real listings, alongside posAudit's POS_AUDIT_DUMP of generated
// leagues. Not part of the normal run:
//   SGPOS_DUMP=real.json npx vitest --run --project basketball src/common/archetypes/sgposDump.script.test.ts
import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { positionAxes, positionRaw, positionStats } from "./position.ts";
import { realData, realPlayer } from "./real.testutil.ts";
const OUT = process.env.SGPOS_DUMP;
test.skipIf(!OUT)(
	"dump",
	() => {
		const data = realData();
		const out = [];
		for (const row of data.d.ratings) {
			if (row.season < 2000) continue;
			const p = realPlayer(data, row);
			const rows = data.st.stats[row.slug] ?? [];
			const st = positionStats(
				rows.filter((x) => x.season < row.season),
				row.season,
			);
			const cur = positionStats(
				rows.filter((x) => x.season === row.season),
				row.season,
			);
			const curRows = rows.filter(
				(x) => x.season === row.season && !x.playoffs,
			);
			out.push({
				slug: row.slug,
				season: row.season,
				listed: data.d.bios[row.slug]?.pos,
				height: data.d.bios[row.slug]?.height,
				r: p.ratings,
				pos: p.pos,
				raw: positionRaw(p.ratings),
				// realpg: the axes the game reads him on (playmaking and lead as percentiles, from his ratings and these stats)
				axes: positionAxes(
					p.ratings,
					st,
					undefined,
					data.d.bios[row.slug]?.height,
				),
				st,
				cur,
				curRow: curRows[0],
			});
		}
		writeFileSync(OUT, JSON.stringify(out));
	},
	600000,
);
