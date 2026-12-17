export const HARBOR_WIDTH = 42;
export const HARBOR_DEPTH = 30;
export const CHANNEL_WIDTHS = [6, 10, 14] as const;
export const CROSSINGS = { north: -6, center: 0, south: 6 } as const;
export const MAX_CANAL_OFFSET = 6;

export type HarborPoint = { x: number; z: number };
export type HarborSketch = {
	width: (typeof CHANNEL_WIDTHS)[number];
	crossing: keyof typeof CROSSINGS | number;
	variant: number;
	trace?: HarborPoint[];
	housePositions?: Record<string, HarborPoint>;
};

export const initialHarbor: HarborSketch = {
	width: 10,
	crossing: "center",
	variant: 0,
	trace: [
		{ x: -3.5, z: -15 },
		{ x: 1.5, z: -4 },
		{ x: 3.5, z: 4 },
		{ x: -1, z: 15 },
	],
};

type HarborHouse = HarborPoint & {
	id: string;
	width: number;
	depth: number;
	height: number;
	side: number;
	facade: number;
};

const halfWidth = HARBOR_WIDTH / 2;
const halfDepth = HARBOR_DEPTH / 2;
const clamp = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value));

export function harborRandom(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (Math.imul(1664525, state) + 1013904223) >>> 0;
		return state / 4294967296;
	};
}

export function sampleHarborTrace(trace: readonly HarborPoint[]) {
	const rows = new Map<number, number>();
	for (const point of trace) {
		if (Number.isFinite(point.x) && Number.isFinite(point.z)) {
			rows.set(
				clamp(Math.round(point.z), -halfDepth, halfDepth),
				clamp(point.x, -MAX_CANAL_OFFSET, MAX_CANAL_OFFSET),
			);
		}
	}
	const knots = [...rows.entries()].sort(([a], [b]) => a - b);
	return Array.from({ length: 2 * HARBOR_DEPTH + 1 }, (_, index) => {
		const z = index / 2 - halfDepth;
		const upper = knots.findIndex(([row]) => row >= z);
		if (upper === 0) return { x: knots[0][1], z };
		if (upper === -1) return { x: knots.at(-1)?.[1] ?? 0, z };
		const [start, from] = knots[upper - 1];
		const [end, to] = knots[upper];
		const ratio = (z - start) / (end - start);
		return { x: from + (to - from) * ratio, z };
	});
}

function fitsHouse(
	house: HarborHouse,
	bankEdge: (z: number) => number,
	bridgeZ: number,
	bridgeDepth: number,
) {
	const minZ = house.z - house.depth / 2;
	const maxZ = house.z + house.depth / 2;
	if (
		Math.abs(house.x) + house.width / 2 > halfWidth - 0.24 ||
		minZ < -halfDepth + 0.24 ||
		maxZ > halfDepth - 0.24 ||
		Math.abs(house.z - bridgeZ) < (house.depth + bridgeDepth) / 2 + 0.45
	)
		return false;
	const nearestQuay = Math.max(
		...Array.from(
			{ length: Math.ceil(house.depth * 2) + 1 },
			(_, index) => house.side * bankEdge(Math.min(maxZ, minZ + index / 2)),
		),
	);
	return house.side * house.x - house.width / 2 >= nearestQuay + 1.45;
}

export function buildHarbor({
	width,
	crossing,
	variant,
	trace = [],
	housePositions = {},
}: HarborSketch) {
	const edge = width / 2;
	const crossingZ =
		typeof crossing === "number" ? crossing : CROSSINGS[crossing];
	const z = clamp(Number.isFinite(crossingZ) ? crossingZ : 0, -10, 10);
	const centerline = sampleHarborTrace(trace);
	const centerAt = (row: number) => {
		const position = clamp((row + halfDepth) * 2, 0, centerline.length - 1);
		const a = centerline[Math.floor(position)];
		const b = centerline[Math.ceil(position)];
		return a.x + (b.x - a.x) * (position % 1);
	};
	const channel = centerline.map(({ x, z }) => ({
		z,
		left: x - edge,
		right: x + edge,
	}));
	const depth = 4.2;
	const crossingCenters = [
		centerAt(z - depth / 2),
		centerAt(z + depth / 2),
		...centerline
			.filter((point) => Math.abs(point.z - z) <= depth / 2)
			.map(({ x }) => x),
	];
	const bridge = {
		center: centerAt(z),
		left: Math.min(...crossingCenters) - edge - 1,
		right: Math.max(...crossingCenters) + edge + 1,
		z,
		depth,
	};
	const banks = [
		{ left: -halfWidth, right: bridge.center - edge },
		{ left: bridge.center + edge, right: halfWidth },
	] as const;
	const random = harborRandom(43529 + variant * 2917);
	const houses: HarborHouse[] = [-1, 1].flatMap((side) =>
		[-11, -5.5, 5.5, 11].flatMap((row, index) => {
			const depth = 3.6 + random() * 1.5;
			const houseZ = row + (random() - 0.5) * 0.9;
			const width = 3.5 + random() * 1.6;
			const height = 2.4 + random() * 1.4;
			const bankEdge = (row: number) => centerAt(row) + side * edge;
			const outerBank = Math.max(
				...[-2.25, -1.5, -0.75, 0, 0.75, 1.5, 2.25].map(
					(offset) => side * bankEdge(houseZ + offset),
				),
			);
			const x =
				side * Math.min(halfWidth - width / 2 - 0.4, outerBank + width / 2 + 2);
			const house = {
				id: `${side}:${index}`,
				x,
				z: houseZ,
				width,
				depth,
				height,
				side,
				facade: index % 3,
			};
			return fitsHouse(house, bankEdge, z, bridge.depth) ? [house] : [];
		}),
	);

	const placed = [...houses];
	houses.forEach((house, index) => {
		const point = housePositions[house.id];
		if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z))
			return;
		const edited = { ...house, ...point };
		if (
			!fitsHouse(
				edited,
				(row) => centerAt(row) + house.side * edge,
				z,
				bridge.depth,
			)
		)
			return;
		const overlaps = placed.some(
			(other) =>
				other.id !== house.id &&
				Math.abs(other.x - edited.x) <
					(other.width + edited.width) / 2 + 0.45 &&
				Math.abs(other.z - edited.z) < (other.depth + edited.depth) / 2 + 0.45,
		);
		if (!overlaps) placed[index] = edited;
	});

	const boats = [-1, 1].flatMap((side) =>
		[-10, -4.8, 5.2, 10.4].flatMap((row) => {
			const boatZ = row + (random() - 0.5) * 0.5;
			if (Math.abs(boatZ - z) <= 3.9) return [];
			const tangent = (centerAt(boatZ + 1) - centerAt(boatZ - 1)) / 2;
			return [
				{
					x: centerAt(boatZ) + side * (edge - 1.13),
					z: boatZ,
					rotation: Math.atan(tangent) + (random() - 0.5) * 0.12,
				},
			];
		}),
	);
	return { bridge, banks, channel, houses: placed, boats };
}

export type HarborLayout = ReturnType<typeof buildHarbor>;
