export const HARBOR_WIDTH = 42;
export const HARBOR_DEPTH = 30;
export const CHANNEL_WIDTHS = [6, 10, 14] as const;
export const CROSSINGS = { north: -6, center: 0, south: 6 } as const;

export type HarborSketch = {
	width: (typeof CHANNEL_WIDTHS)[number];
	crossing: keyof typeof CROSSINGS;
	variant: number;
};

export const initialHarbor: HarborSketch = {
	width: 10,
	crossing: "center",
	variant: 0,
};

export function harborRandom(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (Math.imul(1664525, state) + 1013904223) >>> 0;
		return state / 4294967296;
	};
}

export function buildHarbor({ width, crossing, variant }: HarborSketch) {
	const edge = width / 2;
	const z = CROSSINGS[crossing];
	const bridge = { left: -edge - 1, right: edge + 1, z, depth: 4.2 };
	const banks = [
		{ left: -HARBOR_WIDTH / 2, right: -edge },
		{ left: edge, right: HARBOR_WIDTH / 2 },
	] as const;
	const random = harborRandom(43529 + variant * 2917);
	const houses = [-1, 1].flatMap((side) =>
		[-11, -5.5, 5.5, 11].flatMap((row, index) => {
			const depth = 3.6 + random() * 1.5;
			const houseZ = row + (random() - 0.5) * 0.9;
			if (Math.abs(houseZ - z) <= (depth + bridge.depth) / 2 + 0.45) return [];
			return [
				{
					x: side * (edge + 5.3 + random() * 1.2),
					z: houseZ,
					width: 3.5 + random() * 1.6,
					depth,
					height: 2.4 + random() * 1.4,
					side,
					facade: index % 3,
				},
			];
		}),
	);
	const boats = [-1, 1].flatMap((side) =>
		[-10, -4.8, 5.2, 10.4].flatMap((row) => {
			const boatZ = row + (random() - 0.5) * 0.5;
			if (Math.abs(boatZ - z) <= 3.9) return [];
			return [
				{
					x: side * (edge - 1.05),
					z: boatZ,
					rotation: (random() - 0.5) * 0.18,
				},
			];
		}),
	);
	return { bridge, banks, houses, boats, canalWidth: width };
}

export type HarborLayout = ReturnType<typeof buildHarbor>;
