// (Intl.NumberFormat is slow to create, and this is in every row of some tables)
const numberFormats = new Map<number, Intl.NumberFormat>();
const format = (value: number, decimalPlaces: number) => {
	let numberFormat = numberFormats.get(decimalPlaces);
	if (!numberFormat) {
		numberFormat = new Intl.NumberFormat("en-US", {
			maximumFractionDigits: decimalPlaces,
			minimumFractionDigits: decimalPlaces,
		});
		numberFormats.set(decimalPlaces, numberFormat);
	}
	return numberFormat.format(value);
};

export const PlusMinus = ({
	children,
	decimalPlaces = 1,
}: {
	children: number | null | undefined;
	decimalPlaces?: number;
}) => {
	if (children === null || children === undefined) {
		return null;
	}

	const formattedNumber = format(children, decimalPlaces);

	return (
		<>
			{children !== 0 ? (
				<span
					className={
						children < 0
							? "text-danger"
							: children > 0
								? "text-success"
								: undefined
					}
				>
					{children > 0 ? "+" : null}
					{formattedNumber}
				</span>
			) : (
				(0).toFixed(decimalPlaces)
			)}
		</>
	);
};
