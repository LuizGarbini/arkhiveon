export const STUDIO_FURNITURE = [
	"anvil",
	"altar",
	"barrels",
	"bed",
	"arcane-machine",
	"blacksmith-forge",
	"bookcase",
	"boat",
	"chest",
	"crypt-bell",
	"dining",
	"fish-crates",
	"double-bed",
	"hearth",
	"holy-basin",
	"marble-shrine",
	"pew",
	"pillar",
	"potion-jars",
	"rocks",
	"rug",
	"sarcophagus",
	"scrying-orb",
	"spell-lectern",
	"star-compass",
	"stall",
	"stone-stair",
	"slate-roof",
	"stone-bridge",
	"table",
	"weapon-rack",
	"workbench",
] as const;

export const MAX_STUDIO_FURNITURE = 320;
export type StudioFurnitureKind = (typeof STUDIO_FURNITURE)[number];

export type StudioFurniture = {
	kind: StudioFurnitureKind;
	point: { x: number; y: number };
	size: number;
	angle: number;
	aspect?: number;
};

export function hasStudioFurnitureModel(
	kind: unknown,
): kind is StudioFurnitureKind {
	return (
		typeof kind === "string" &&
		(STUDIO_FURNITURE as readonly string[]).includes(kind)
	);
}

/** Telhado e ponte só existem em relevo: não têm desenho solto para a planta. */
export function isStudioStructure(kind: unknown) {
	return kind === "slate-roof" || kind === "stone-bridge";
}

function isUnit(value: unknown): value is number {
	return typeof value === "number" && value >= 0 && value <= 1;
}

/** A cena guarda o centro e o tamanho como frações da imagem original. */
export function readStudioFurniture(
	value: unknown,
): StudioFurniture[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const placements: StudioFurniture[] = [];
	for (const item of value.slice(0, MAX_STUDIO_FURNITURE)) {
		const { kind, point, size, angle, aspect } = item ?? {};
		const { x, y } = point ?? {};
		const structure = isStudioStructure(kind);
		if (
			hasStudioFurnitureModel(kind) &&
			isUnit(x) &&
			isUnit(y) &&
			typeof size === "number" &&
			size > 0 &&
			size <= 2 &&
			typeof angle === "number" &&
			Number.isFinite(angle) &&
			(!structure ||
				(typeof aspect === "number" &&
					Number.isFinite(aspect) &&
					aspect >= 0.25 &&
					aspect <= 4))
		) {
			placements.push({
				kind,
				point: { x, y },
				size,
				angle: angle % 360,
				...(structure && { aspect }),
			});
		}
	}
	return placements.length ? placements : undefined;
}

export function projectStudioFurniture(
	items: readonly StudioFurniture[],
	width: number,
	height: number,
): StudioFurniture[] {
	return items.map(({ point, size, ...item }) => ({
		...item,
		point: { x: point.x * width, y: point.y * height },
		size: size * width,
	}));
}
