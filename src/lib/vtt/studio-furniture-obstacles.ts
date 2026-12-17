import type { StudioFurniture, StudioFurnitureKind } from "./studio-furniture";
import type { WallPoint } from "./walls";

type Footprint = readonly [
	width: number,
	depth: number,
	height: number,
	offsetX?: number,
	offsetY?: number,
];

// Fractions of the placed asset width, matching the models which occupy floor space.
const footprints: Partial<Record<StudioFurnitureKind, readonly Footprint[]>> = {
	altar: [[0.98, 0.64, 0.56]],
	anvil: [[0.72, 0.64, 0.56]],
	"arcane-machine": [[0.95, 0.77, 0.96]],
	barrels: [[0.93, 0.82, 0.43]],
	bed: [[0.63, 0.99, 0.56]],
	"blacksmith-forge": [[0.99, 0.84, 0.88]],
	bookcase: [[0.99, 0.37, 0.95]],
	chest: [[0.99, 0.66, 0.48]],
	"crypt-bell": [
		[0.17, 0.2, 1.16, -0.41, -0.13],
		[0.17, 0.2, 1.16, 0.41, -0.13],
	],
	dining: [[0.99, 0.73, 0.54]],
	"fish-crates": [[0.93, 0.7, 0.36]],
	"double-bed": [[0.87, 0.99, 0.56]],
	hearth: [[0.99, 0.67, 0.7, 0, 0.05]],
	"holy-basin": [[0.61, 0.61, 0.71]],
	"marble-shrine": [[0.98, 0.7, 0.72]],
	pew: [[0.99, 0.46, 0.56]],
	pillar: [[0.79, 0.79, 0.66]],
	rocks: [[0.89, 0.77, 0.54]],
	sarcophagus: [[0.52, 1, 0.46]],
	"spell-lectern": [[0.8, 0.55, 0.69]],
	stall: [
		[0.94, 0.46, 0.56, 0, -0.05],
		[0.09, 0.1, 0.94, -0.44, 0.29],
		[0.09, 0.1, 0.94, 0.44, 0.29],
	],
	table: [[0.92, 0.74, 0.61]],
	"weapon-rack": [[0.97, 0.39, 0.79]],
	workbench: [[0.98, 0.63, 0.75]],
};

export type StudioFurnitureObstacle = {
	x: number;
	y: number;
	cos: number;
	sin: number;
	halfWidth: number;
	halfDepth: number;
	horizontalReach: number;
	verticalReach: number;
};

export function hasStudioFurnitureObstacles(
	items: readonly StudioFurniture[] = [],
) {
	return items.some(({ kind }) => footprints[kind] !== undefined);
}

/** Coordinates follow the same projected pixels and clockwise angles as the 2D plan. */
export function studioFurnitureObstacles(
	items: readonly StudioFurniture[],
	elevation = 0,
): StudioFurnitureObstacle[] {
	return items.flatMap(({ kind, point, size, angle }) => {
		const radians = (angle * Math.PI) / 180;
		const cos = Math.cos(radians);
		const sin = Math.sin(radians);
		return (footprints[kind] ?? []).flatMap(
			([width, depth, height, offsetX = 0, offsetY = 0]) => {
				if (elevation >= height * size) return [];
				const halfWidth = (width * size) / 2;
				const halfDepth = (depth * size) / 2;
				return [
					{
						x: point.x + (cos * offsetX - sin * offsetY) * size,
						y: point.y + (sin * offsetX + cos * offsetY) * size,
						cos,
						sin,
						halfWidth,
						halfDepth,
						horizontalReach:
							Math.abs(cos) * halfWidth + Math.abs(sin) * halfDepth,
						verticalReach:
							Math.abs(sin) * halfWidth + Math.abs(cos) * halfDepth,
					},
				];
			},
		);
	});
}

export function studioFurnitureOccupiesSquare(
	obstacles: readonly StudioFurnitureObstacle[],
	point: WallPoint,
	half: number,
) {
	return obstacles.some((obstacle) => {
		const { cos, sin, halfWidth, halfDepth, horizontalReach, verticalReach } =
			obstacle;
		const dx = point.x - obstacle.x;
		const dy = point.y - obstacle.y;
		if (
			Math.abs(dx) >= horizontalReach + half ||
			Math.abs(dy) >= verticalReach + half
		)
			return false;

		// Teste também nos dois eixos do móvel para usar seu contorno rotacionado.
		const projectedHalf = half * (Math.abs(cos) + Math.abs(sin));
		return (
			Math.abs(cos * dx + sin * dy) < halfWidth + projectedHalf &&
			Math.abs(-sin * dx + cos * dy) < halfDepth + projectedHalf
		);
	});
}

function interval(
	start: number,
	end: number,
	reach: number,
): [number, number] | null {
	const delta = end - start;
	if (delta === 0) return Math.abs(start) < reach ? [0, 1] : null;
	const near = (-reach - start) / delta;
	const far = (reach - start) / delta;
	return [Math.min(near, far), Math.max(near, far)];
}

export function studioFurnitureBlocksStep(
	obstacles: readonly StudioFurnitureObstacle[],
	from: WallPoint,
	to: WallPoint,
	padding: number,
) {
	const minX = Math.min(from.x, to.x) - padding * Math.SQRT2;
	const maxX = Math.max(from.x, to.x) + padding * Math.SQRT2;
	const minY = Math.min(from.y, to.y) - padding * Math.SQRT2;
	const maxY = Math.max(from.y, to.y) + padding * Math.SQRT2;
	return obstacles.some((obstacle) => {
		const { x, y, horizontalReach, verticalReach, cos, sin } = obstacle;
		if (
			x + horizontalReach <= minX ||
			x - horizontalReach >= maxX ||
			y + verticalReach <= minY ||
			y - verticalReach >= maxY
		)
			return false;
		const width = obstacle.halfWidth + padding;
		const depth = obstacle.halfDepth + padding;
		const ax = cos * (from.x - x) + sin * (from.y - y);
		const ay = -sin * (from.x - x) + cos * (from.y - y);
		const bx = cos * (to.x - x) + sin * (to.y - y);
		const by = -sin * (to.x - x) + cos * (to.y - y);
		const startDepth = Math.min(width - Math.abs(ax), depth - Math.abs(ay));
		if (startDepth > 0) {
			// Tokens already on a newly placed prop can step toward open floor.
			const endDepth = Math.min(width - Math.abs(bx), depth - Math.abs(by));
			return endDepth >= startDepth;
		}
		const horizontal = interval(ax, bx, width);
		const vertical = interval(ay, by, depth);
		return Boolean(
			horizontal &&
				vertical &&
				Math.max(0, horizontal[0], vertical[0]) <
					Math.min(1, horizontal[1], vertical[1]),
		);
	});
}
