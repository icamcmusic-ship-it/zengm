import type {
	IDBPObjectStore,
	IDBPIndex,
	StoreNames,
	StoreValue,
	IndexNames,
} from "@dumbmatter/idb";
import type { LeagueDB } from "../worker/db/connectLeague.ts";

/**
 * This is used for two separate purposes.
 *
 * First use case: When fetching objects from IndexedDB without using an index, sometimes it is tempting to do IDBObjectStore.getAll and then use Array.filter to filter the objects. This reads the entire object store (or index) into memory, which can be bad if it's large. Instead, it is better to iterate over the objects and only save the ones in memory that match your criteria. This is what this function does, if you pass the "cb" function. "cb" is the same as Array.filter - return true to keep, false to skip.
 *
 * Second use case: Sometimes you really do want to read all of an object store (or index) into memory. In that case, IDBObjectStore.getAll is appropriate, even if it's slow and uses a lot of memory. However Chrome will error with "Maximum IPC message size exceeded" if the requested data is too large. This happens even when the data is easily small enough to fit in memory. To work around that, you can't use getAll, instead you need to iterate over records and build the array yourself. This is how this function works if you leave off the "cb" argument.
 **/
const getAll = async <StoreName extends StoreNames<LeagueDB>>(
	store:
		| IDBPObjectStore<LeagueDB, ArrayLike<StoreNames<LeagueDB>>, StoreName>
		| IDBPIndex<
				LeagueDB,
				ArrayLike<StoreNames<LeagueDB>>,
				StoreName,
				IndexNames<LeagueDB, StoreName>
		  >,
	key?: any,
	cb?: (a: StoreValue<LeagueDB, StoreName>) => boolean,
) => {
	const objs: StoreValue<LeagueDB, StoreName>[] = [];

	for await (const { value } of store.iterate(key)) {
		if (cb === undefined || cb(value)) {
			objs.push(value);
		}
	}

	return objs;
};

export default getAll;

/**
 * Like getAll(index, key) with no "cb" (reading everything, without the "Maximum IPC message size exceeded" error), but much faster: a
 * cursor is one round trip per record, which for thousands of big records (like a season of box scores) takes seconds. Instead, this
 * reads the matching primary keys (small), then the records in chunks of consecutive primary keys with getAll. Records in a chunk's
 * range that don't match (another index key in between) are skipped. Same records in the same order as getAll(index, key).
 */
export const getAllChunked = async <StoreName extends StoreNames<LeagueDB>>(
	index: IDBPIndex<
		LeagueDB,
		ArrayLike<StoreNames<LeagueDB>>,
		StoreName,
		IndexNames<LeagueDB, StoreName>
	>,
	key: any,
	chunkSize: number = 100,
) => {
	const store = index.objectStore;
	const keyPath = store.keyPath;
	if (typeof keyPath !== "string") {
		return getAll(index, key);
	}

	const primaryKeys = await index.getAllKeys(key);
	const objs: StoreValue<LeagueDB, StoreName>[] = [];
	if (primaryKeys.length === 0) {
		return objs;
	}

	// For each index key, IndexedDB returns records ordered by primary key. A key range can span several index keys, so sort to
	// make chunks of consecutive primary keys, then put the records back in index order at the end.
	const sorted = [...primaryKeys].sort((a, b) => indexedDB.cmp(a, b));
	const byPrimaryKey = new Map<unknown, StoreValue<LeagueDB, StoreName>>();
	const wanted = new Set<unknown>(primaryKeys);
	for (let i = 0; i < sorted.length; i += chunkSize) {
		const chunk = sorted.slice(i, i + chunkSize);
		const range = IDBKeyRange.bound(chunk[0], chunk.at(-1));
		// (a limit, so a range with many other records in it can't be too big to read at once: any of this chunk's not read then are
		// read one by one below)
		for (const value of await store.getAll(range, chunk.length + 100)) {
			const primaryKey = (value as any)[keyPath];
			if (wanted.has(primaryKey)) {
				byPrimaryKey.set(primaryKey, value);
			}
		}
		for (const primaryKey of chunk) {
			if (!byPrimaryKey.has(primaryKey)) {
				const value = await store.get(primaryKey as any);
				if (value !== undefined) {
					byPrimaryKey.set(primaryKey, value);
				}
			}
		}
	}

	for (const primaryKey of primaryKeys) {
		const value = byPrimaryKey.get(primaryKey);
		if (value !== undefined) {
			objs.push(value);
		}
	}

	return objs;
};
