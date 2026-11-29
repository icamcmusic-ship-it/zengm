// Check all properties of an object for NaN
const checkObject = (
	obj: any,
	foundNaN?: boolean,
	replace?: boolean,
): boolean => {
	foundNaN = foundNaN ?? false;
	replace = replace ?? false;

	if (obj === null || obj === undefined) {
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
		if (typeof obj[prop] === "object" && obj[prop] !== null) {
			foundNaN = checkObject(obj[prop], foundNaN, replace);
		} else if (Number.isNaN(obj[prop])) {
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
		/*if (checkObject(obj)) {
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
			checkObject(obj, false, true); // This will update obj
		}*/
		checkObject(obj, false, true); // This will update obj

		// @ts-expect-error because annotating this seems to cause runtime errors
		return _super.call(this, obj, ...args);
	};
};

export const checkNaNs = () => {
	wrap(IDBObjectStore.prototype, "add", wrapperNaNChecker);
	wrap(IDBObjectStore.prototype, "put", wrapperNaNChecker);
	wrap(IDBCursor.prototype, "update", wrapperNaNChecker);
};
