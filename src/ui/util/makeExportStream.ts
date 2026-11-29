import { openDB } from "@dumbmatter/idb";
import { LEAGUE_DATABASE_VERSION } from "../../common/constants.ts";
import {
	gameAttributesCache,
	gameAttributesKeysOtherSports,
} from "../../common/defaultGameAttributes.ts";
import { local } from "./local.ts";
import { toWorker } from "./toWorker.ts";
import type {
	LeagueDB,
	LeagueDBStoreNames,
} from "../../worker/db/connectLeague.ts";
import { gameAttributesArrayToObject } from "../../common/gameAttributesArrayToObject.ts";
import { getAllChunked } from "../../common/getAll.ts";
import { isValidSubArray, labeledSubs } from "../../common/subRatings.ts";

// Otherwise it often pulls just one batch per transaction, as it's hitting up against the high water mark
const TWENTY_MEGABYTES_IN_BYTES = 20 * 1024 * 1024;

// If we just let the normal highWaterMark mechanism work, it might pull only one batch at a time, which is not ideal given the cost of starting a transaction. Make it too high, and the progress bar becomes unrealistic (especially when uploading to Dropbox which is slower than writing to disk) because it is measured from reading the database, not the end of the stream.
const highWaterMark = TWENTY_MEGABYTES_IN_BYTES;
const minSizePerPull = TWENTY_MEGABYTES_IN_BYTES;

// Records are read from the database in batches with getAll rather than one at a time with a cursor (one round trip and a few promises per record, which is most of the time of an export). Start small, then size batches to about BATCH_TARGET_SIZE of JSON - records range from tiny (schedule) to huge (players with long careers, box scores). That stays far below Chrome's "Maximum IPC message size", while per-request overhead becomes negligible.
const INITIAL_BATCH_COUNT = 100;
const MIN_BATCH_COUNT = 10;
const MAX_BATCH_COUNT = 5000;
const BATCH_TARGET_SIZE = 4 * 1024 * 1024;

// Size of a chunk, for the stream's backpressure. This used to be the exact UTF-8 size, but counting that is a loop over every character in JS, done twice for every chunk. The number of UTF-16 code units is the same for ASCII (almost all of a league file) and close enough otherwise, since it's only used to decide when to pause reading.
const chunkSize = (str: string | undefined) => {
	if (!str) {
		return 0;
	}

	return str.length;
};

const NUM_SPACES_IN_TAB = 2;

type IDBKey = Parameters<typeof IDBKeyRange.lowerBound>[0];

type ProcessStores<ReturnType> = Partial<{
	[K in LeagueDBStoreNames]?: (a: LeagueDB[K]["value"]) => ReturnType;
}>;

const makeExportStream = async (
	storesInput: LeagueDBStoreNames[],
	{
		abortSignal,
		compressed = false,
		filter = {},
		forEach = {},
		map = {},
		name,
		onPercentDone,
		onProcessingStore,
		signal,
	}: {
		abortSignal?: AbortSignal;
		compressed?: boolean;
		filter?: ProcessStores<boolean>;
		forEach?: ProcessStores<void>;
		map?: ProcessStores<any>;
		name?: string;
		onPercentDone?: (percentDone: number) => void;
		onProcessingStore?: (processingStore: string) => void;
		signal?: AbortSignal;
	},
) => {
	const lid = local.getState().lid;
	if (lid === undefined) {
		throw new Error("Missing lid");
	}

	// Don't worry about upgrades or anything, because this function will only be called if the league database already exists
	const leagueDB = await openDB<LeagueDB>(
		`league${lid}`,
		LEAGUE_DATABASE_VERSION,
		{
			blocking() {
				leagueDB.close();
			},
		},
	);

	// Always flush before export, so export is current!
	await toWorker("main", "idbCacheFlush", undefined);

	const space = compressed ? "" : " ";
	const tab = compressed ? "" : " ".repeat(NUM_SPACES_IN_TAB);
	const newline = compressed ? "" : "\n";

	const jsonStringify = (object: unknown, indentationLevels: number) => {
		if (compressed) {
			return JSON.stringify(object);
		}

		const json = JSON.stringify(object, null, NUM_SPACES_IN_TAB);

		return json.replaceAll("\n", `\n${tab.repeat(indentationLevels)}`);
	};

	const stores = storesInput.filter(
		(store) => store !== "teamSeasons" && store !== "teamStats",
	);
	const includeTeamSeasonsAndStats = stores.length !== storesInput.length;

	const writeRootObject = (
		controller: ReadableStreamController<string>,
		name: string,
		object: unknown,
	) =>
		controller.enqueue(
			// @ts-expect-error Typescript 4.9 bug I think
			`,${newline}${tab}"${name}":${space}${jsonStringify(object, 1)}`,
		);

	// A batch of records after primary key "after". getAllKeys with the same range and count returns the primary keys of the same records in the same order, so we know where to resume.
	const readBatch = async (
		store: Exclude<LeagueDBStoreNames, "gameAttributes">,
		after: IDBKey | undefined,
		count: number,
	) => {
		const objectStore = leagueDB.transaction(store).store;
		const range =
			after !== undefined ? IDBKeyRange.lowerBound(after, true) : undefined;
		const [keys, values] = await Promise.all([
			objectStore.getAllKeys(range, count),
			objectStore.getAll(range, count),
		]);
		return {
			count,
			keys,
			values,
		};
	};

	let prefetched:
		| {
				store: LeagueDBStoreNames;
				promise: ReturnType<typeof readBatch>;
		  }
		| undefined;

	let storeIndex = 0;
	let batchCount = INITIAL_BATCH_COUNT;
	let prevKey: IDBKey | undefined;
	let prevStore: string | undefined;
	let cancelCallback: (() => void) | undefined;
	const enqueuedFirstRecord = new Set();

	let numRecordsSeen = 0;
	let numRecordsTotal = 0;
	let prevPercentDone = 0;
	const incrementNumRecordsSeen = (count: number = 1) => {
		numRecordsSeen += count;
		if (onPercentDone) {
			const percentDone = Math.round((numRecordsSeen / numRecordsTotal) * 100);
			if (percentDone !== prevPercentDone) {
				onPercentDone(percentDone);
				prevPercentDone = percentDone;
			}
		}
	};

	return new ReadableStream<string>(
		{
			async start(controller) {
				signal?.addEventListener("abort", () => {
					controller.error(new DOMException("Aborted", "AbortError"));
				});

				const tx = leagueDB.transaction(storesInput);
				const counts = await Promise.all(
					storesInput.map((store) =>
						store === "gameAttributes" ? 1 : tx.objectStore(store).count(),
					),
				);
				for (const count of counts) {
					numRecordsTotal += count;
				}

				await controller.enqueue(
					`{${newline}${tab}"version":${space}${LEAGUE_DATABASE_VERSION}`,
				);

				// If name is specified, include it in meta object. Currently this is only used when importing leagues, to set the name
				if (name) {
					await writeRootObject(controller, "meta", { name });
				}
			},

			async pull(controller) {
				// console.log("PULL", controller.desiredSize / 1024 / 1024);
				const done = () => {
					if (cancelCallback) {
						cancelCallback();
					}

					controller.close();

					leagueDB.close();
				};

				if (cancelCallback || abortSignal?.aborted) {
					done();
					return;
				}

				let size = 0;

				const enqueue = (string: string) => {
					size += chunkSize(string);
					controller.enqueue(string);
				};

				const store = stores[storeIndex]!;
				if (onProcessingStore && store !== prevStore) {
					onProcessingStore(store);
				}
				prevStore = store;

				// gameAttributes is always done in one pull. Other stores are done when a read comes back with fewer records than requested
				let storeDone = store === "gameAttributes";

				if (store === "gameAttributes") {
					// gameAttributes is special because we need to convert it into an object
					let rows = (await leagueDB.getAll(store)).filter(
						(row) => !gameAttributesCache.includes(row.key),
					);

					if (filter[store]) {
						rows = rows.filter(filter[store]);
					}

					// No need to include settings that don't apply to this sport

					rows = rows.filter(
						(row) => !gameAttributesKeysOtherSports.has(row.key),
					);

					if (forEach[store]) {
						for (const row of rows) {
							forEach[store](row);
						}
					}

					if (map[store]) {
						rows = rows.map(map[store]);
					}

					const gameAttributesObject = gameAttributesArrayToObject(rows);

					await writeRootObject(
						controller,
						"gameAttributes",
						gameAttributesObject,
					);

					incrementNumRecordsSeen();
				} else {
					while (true) {
						let batchPromise;
						if (prefetched && prefetched.store === store) {
							batchPromise = prefetched.promise;
						} else {
							batchPromise = readBatch(store, prevKey, batchCount);
						}
						prefetched = undefined;
						const { keys, values, count } = await batchPromise;

						if (values.length === count) {
							// Start reading the next batch now, so the database works on it while this one is processed below. If this pull stops after this batch, it's used in the next pull.
							const promise = readBatch(store, keys.at(-1), batchCount);
							// Avoid an unhandled rejection if it's never used, like if the export is cancelled. If it is used, the error is still thrown there.
							promise.catch(() => {});
							prefetched = {
								store,
								promise,
							};
						}

						// Team seasons and stats are read in their own transaction, since the batch of teams was read in another one, maybe in a previous pull
						const teamTransaction =
							store === "teams" && includeTeamSeasonsAndStats
								? leagueDB.transaction(["teamSeasons", "teamStats"])
								: undefined;

						// One string per batch rather than one chunk per record, since every chunk has overhead in each stream it goes through (text encoding, gzip, writing the file)
						const parts: string[] = [];
						let batchLength = 0;

						for (let value of values as any[]) {
							if (!filter[store] || filter[store](value)) {
								const enqueuedFirst = enqueuedFirstRecord.has(store);
								const comma = enqueuedFirst ? "," : "";

								if (!enqueuedFirst) {
									parts.push(`,${newline}${tab}"${store}": [`);
									enqueuedFirstRecord.add(store);
								}

								if (forEach[store]) {
									forEach[store](value);
								}
								if (store === "players") {
									if (value.imgURL) {
										delete value.face;
									}

									// Sub-ratings by name next to the compact array, so the file is readable (import reads either)
									if (Array.isArray(value.ratings)) {
										for (const r of value.ratings) {
											if (isValidSubArray(r.sub)) {
												r.subRatings = labeledSubs(r.sub);
											}
										}
									}
								}

								if (map[store]) {
									value = map[store](value);
								}

								if (teamTransaction) {
									// This is a bit dangerous, since it will possibly read all teamStats/teamSeasons rows of a team into memory, but that will very rarely be a problem.

									const tid = value.tid;

									type Info<Store extends "teamSeasons" | "teamStats"> = {
										key: string;
										store: Store;
										index: keyof LeagueDB[Store]["indexes"];
										keyRange: IDBKeyRange;
									};
									const infos: (Info<"teamSeasons"> | Info<"teamStats">)[] = [
										{
											key: "seasons",
											store: "teamSeasons",
											index: "tid, season",
											keyRange: IDBKeyRange.bound([tid], [tid, ""]),
										},
										{
											key: "stats",
											store: "teamStats",
											index: "tid",
											keyRange: IDBKeyRange.only(tid),
										},
									];

									for (const info of infos) {
										const index = teamTransaction
											.objectStore(info.store)
											.index(info.index as any);
										value[info.key] = await getAllChunked(
											index as any,
											info.keyRange,
										);
										incrementNumRecordsSeen(value[info.key].length);
									}
								}

								const json = `${comma}${newline}${tab.repeat(2)}${jsonStringify(value, 2)}`;
								batchLength += json.length;
								parts.push(json);
							}

							incrementNumRecordsSeen();
						}

						if (parts.length > 0) {
							enqueue(parts.join(""));
						}

						if (values.length < count) {
							storeDone = true;
							break;
						}

						prevKey = keys.at(-1);

						if (batchLength > 0) {
							batchCount = Math.round(
								Math.min(
									MAX_BATCH_COUNT,
									Math.max(
										MIN_BATCH_COUNT,
										(BATCH_TARGET_SIZE * values.length) / batchLength,
									),
								),
							);
						} else {
							// Everything was filtered out, so the size is unknown
							batchCount = Math.min(MAX_BATCH_COUNT, batchCount * 2);
						}

						const desiredSize = controller.desiredSize;
						if (
							desiredSize === null ||
							!(desiredSize > 0 || size < minSizePerPull) ||
							cancelCallback ||
							abortSignal?.aborted
						) {
							// Stop here, and continue from prevKey in the next pull
							break;
						}
					}
				}

				// console.log("PULLED", size / 1024 / 1024);
				if (storeDone) {
					// Actually done with this store - we didn't just stop due to desiredSize
					storeIndex += 1;
					prevKey = undefined;
					batchCount = INITIAL_BATCH_COUNT;
					if (enqueuedFirstRecord.has(store)) {
						enqueue(`${newline}${tab}]`);
					} else {
						// Ensure we don't ever enqueue nothing, in which case the stream can get stuck
						enqueue("");
					}

					if (storeIndex >= stores.length) {
						// Done whole export!
						await controller.enqueue(`${newline}}${newline}`);

						done();
					}
				} else if (size === 0) {
					// Ensure we don't ever enqueue nothing, in which case the stream can get stuck (if a whole batch was filtered out)
					enqueue("");
				}
			},
			cancel() {
				return new Promise((resolve) => {
					cancelCallback = resolve;
				});
			},
		},
		{
			highWaterMark,
			size: chunkSize,
		},
	);
};

export default makeExportStream;
