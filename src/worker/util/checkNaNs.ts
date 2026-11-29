// Check all properties of an object for NaN, optionally replacing them with 0. This runs on every object written to IndexedDB (like
// every row of an imported league file, hundreds of MB for a big one), so it's written to be fast: arrays are looped over by index
// rather than by Object.keys (which makes a string for every index), and each value is read once.
const checkObject = (obj: any, replace: boolean): boolean => {
	let foundNaN = false;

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

		// (named properties on an array, which league data doesn't have, are not checked)
		return foundNaN;
	}

	// Speed (every record written to IndexedDB goes through this): arrays by index and plain objects with for...in, no key array
	// per object, each value read once. The same values are found and replaced as with Object.keys: a plain object has no inherited
	// enumerable keys, and an array's holes read as undefined (the stored arrays carry no extra named properties)
	if (Array.isArray(obj)) {
		for (let i = 0; i < obj.length; i++) {
			const value = obj[i];
			if (typeof value === "object" && value !== null) {
				foundNaN = checkObject(value, foundNaN, replace);
			} else if (Number.isNaN(value)) {
				foundNaN = true;
				if (replace) {
					obj[i] = 0;
				}
			}
		}
		return foundNaN;
	}
	const proto = Object.getPrototypeOf(obj);
	if (proto === Object.prototype || proto === null) {
		for (const prop in obj) {
			const value = obj[prop];
			if (typeof value === "object" && value !== null) {
				foundNaN = checkObject(value, foundNaN, replace);
			} else if (Number.isNaN(value)) {
				foundNaN = true;
				if (replace) {
					obj[prop] = 0;
				}
			}
		}
		return foundNaN;
	}

	for (const prop of Object.keys(obj)) {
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
