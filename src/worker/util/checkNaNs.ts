// Check all properties of an object for NaN, optionally replacing them with 0. This runs on every object written to IndexedDB (like
// every row of an imported league file, hundreds of MB for a big one), so it's written to be fast: arrays are looped over by index
// rather than by Object.keys (which makes a string for every index), and each value is read once.
const checkObject = (obj: any, replace: boolean): boolean => {
	let foundNaN = false;

	// (named properties on an array, which league data doesn't have, are not checked)
	if (Array.isArray(obj)) {
		for (let i = 0; i < obj.length; i++) {
			const value = obj[i];
			if (typeof value === "object") {
				if (value !== null && checkObject(value, replace)) {
					foundNaN = true;
				}
			} else if (typeof value === "number" && Number.isNaN(value)) {
				foundNaN = true;
				if (replace) {
					obj[i] = 0;
				}
			}
		}
		return foundNaN;
	}

	// A plain object has no inherited enumerable keys, so for...in visits the same keys as Object.keys without making the key array
	const proto = Object.getPrototypeOf(obj);
	const plain = proto === Object.prototype || proto === null;
	const visit = (prop: string) => {
		const value = obj[prop];
		if (typeof value === "object") {
			if (value !== null && checkObject(value, replace)) {
				foundNaN = true;
			}
		} else if (typeof value === "number" && Number.isNaN(value)) {
			foundNaN = true;
			if (replace) {
				obj[prop] = 0;
			}
		}
	};
	if (plain) {
		for (const prop in obj) {
			visit(prop);
		}
	} else {
		for (const prop of Object.keys(obj)) {
			visit(prop);
		}
	}

	return foundNaN;
};

const wrap = (parent: any, name: any, wrapper: (x: unknown) => unknown) => {
	const original = parent[name];
	parent[name] = wrapper(original);
};

const wrapperNaNChecker = (_super: unknown) => {
	return function (obj: unknown, ...args: unknown[]) {
		/*if (checkObject(obj, false)) {
			const error = new Error("NaN found before writing to IndexedDB");
			void toUI("bugsnagNotify", [
				error,
				JSON.stringify(obj, (key, value) => {
					if (Number.isNaN(value)) {
						return "FUCKING NaN RIGHT HERE";
					}
					return value;
				}),
			]);

			// Try to recover gracefully
			checkObject(obj, true); // This will update obj
		}*/
		if (typeof obj === "object" && obj !== null) {
			checkObject(obj, true); // This will update obj
		}

		// @ts-expect-error because annotating this seems to cause runtime errors
		return _super.call(this, obj, ...args);
	};
};

export const checkNaNs = () => {
	wrap(IDBObjectStore.prototype, "add", wrapperNaNChecker);
	wrap(IDBObjectStore.prototype, "put", wrapperNaNChecker);
	wrap(IDBCursor.prototype, "update", wrapperNaNChecker);
};
