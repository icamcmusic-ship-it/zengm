// Text encoding and gzip compression of a stream of text, like an exported league file. Compressing is a big part of the time of an export, so when possible it's done in a separate worker, at the same time as the UI thread reads the database and makes JSON. The output is the same either way.

// Tells the page it's ready before receiving the stream, so if the worker can't be started, the stream is still usable to compress it here instead
const WORKER_CODE = `
onmessage = (event) => {
	const output = event.data
		.pipeThrough(new TextEncoderStream())
		.pipeThrough(new CompressionStream("gzip"));
	postMessage(output, [output]);
};
postMessage("ready");
`;

let streamsAreTransferable: boolean | undefined;
const canTransferStreams = () => {
	if (streamsAreTransferable === undefined) {
		try {
			const stream = new ReadableStream();
			structuredClone(stream, { transfer: [stream] });
			streamsAreTransferable = true;
		} catch {
			streamsAreTransferable = false;
		}
	}

	return streamsAreTransferable;
};

const gzipHere = (input: ReadableStream<string>) =>
	input
		.pipeThrough(new TextEncoderStream())
		.pipeThrough(new CompressionStream("gzip"));

const gzipInWorker = async (input: ReadableStream<string>) => {
	const url = URL.createObjectURL(
		new Blob([WORKER_CODE], { type: "text/javascript" }),
	);
	let worker: Worker | undefined;

	const cleanup = () => {
		worker?.terminate();
		URL.revokeObjectURL(url);
	};

	try {
		worker = new Worker(url);
		const worker2 = worker;

		await new Promise<void>((resolve, reject) => {
			worker2.onmessage = (event) => {
				if (event.data === "ready") {
					resolve();
				} else {
					reject(new Error("Unexpected message from gzip worker"));
				}
			};
			worker2.onerror = (event) => {
				event.preventDefault();
				reject(new Error("Error in gzip worker"));
			};

			// Just in case it never starts, compress here instead
			setTimeout(() => {
				reject(new Error("Timeout starting gzip worker"));
			}, 5000);
		});
	} catch {
		cleanup();
		return undefined;
	}

	const worker2 = worker;
	try {
		// After this, input belongs to the worker, so there's no going back
		const stream = await new Promise<ReadableStream<Uint8Array<ArrayBuffer>>>(
			(resolve, reject) => {
				worker2.onmessage = (event) => {
					resolve(event.data);
				};
				worker2.onerror = (event) => {
					event.preventDefault();
					reject(new Error("Error in gzip worker"));
				};
				worker2.postMessage(input, [input]);
			},
		);

		return { stream, cleanup };
	} catch (error) {
		cleanup();
		throw error;
	}
};

export const gzipTextStream = async (
	input: ReadableStream<string>,
): Promise<{
	stream: ReadableStream<Uint8Array<ArrayBuffer>>;

	// Call when done with stream
	cleanup: () => void;
}> => {
	if (canTransferStreams() && typeof Worker !== "undefined") {
		const result = await gzipInWorker(input);
		if (result) {
			return result;
		}
	}

	return {
		stream: gzipHere(input),
		cleanup: () => {},
	};
};
