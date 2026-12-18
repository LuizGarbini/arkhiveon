import {
	hasStudioFurnitureModel,
	type StudioFurnitureKind,
} from "@/lib/vtt/studio-furniture";
import { studioFurnitureObstacles } from "@/lib/vtt/studio-furniture-obstacles";
import { pointInPolygon } from "@/lib/vtt/vision";
import { harborRandom } from "./harbor-layout";
import { ASSETS, type AssetId } from "./studio-assets";
import {
	closedFurnishingSlots,
	furnishingSlotId,
	isInStudioRoom,
} from "./studio-furnishing-slots";
import {
	type Cell,
	isStudioRoomFloor,
	type MapProp,
	type StudioMap,
	tileAt,
} from "./studio-model";
import {
	directions,
	FLAT_ASSETS,
	type FloorPoint,
	keyOf,
	type StudioRoom,
	shift,
	walk,
} from "./studio-room-space";

/**
 * Onde a peça procura lugar:
 * - focal: no meio da parede de frente para a entrada;
 * - pair: duas peças espelhadas, ao lado do foco ou da entrada;
 * - row: em fila no eixo da sala, virada para o foco;
 * - wall: encostada numa parede;
 * - nook: no recanto mais fechado e longe da entrada;
 * - heart: no ponto mais aberto;
 * - near: ao redor da peça indicada;
 * - shore: na margem da água ou da lava.
 */
type Spot =
	| "focal"
	| "pair"
	| "row"
	| "wall"
	| "nook"
	| "heart"
	| "near"
	| "shore";

type Slot = {
	asset: AssetId;
	size: number;
	spot: Spot;
	/** A partir de qual densidade a peça aparece: 0 pouca, 1 normal, 2 rica. */
	from?: 0 | 1 | 2;
	near?: AssetId;
	/** Par no começo da sala, e não ao lado do foco. */
	byEntrance?: true;
	/** Pedra e planta: giram livres e podem encostar na rocha. */
	natural?: true;
};

type ThemedRoom = {
	label: string;
	setting: "temple" | "cave" | "forge" | "fort";
	slots: readonly Slot[];
};

const stone = (
	asset: AssetId,
	size: number,
	spot: Spot,
	from?: 1 | 2,
): Slot => ({
	asset,
	size,
	spot,
	natural: true,
	...(from && { from }),
});

export const THEMED_FURNISHINGS = {
	templeNave: {
		label: "Nave do templo",
		setting: "temple",
		slots: [
			{ asset: "temple-mosaic", size: 4.4, spot: "focal" },
			{ asset: "holy-basin", size: 1.5, spot: "pair", byEntrance: true },
			{ asset: "pillar", size: 1.25, spot: "pair", from: 1 },
			{ asset: "spell-lectern", size: 1.2, spot: "wall", from: 2 },
			{ asset: "chest", size: 1.1, spot: "nook", from: 2 },
		],
	},
	templeApse: {
		label: "Santuário do templo",
		setting: "temple",
		slots: [
			{ asset: "marble-shrine", size: 2.8, spot: "focal" },
			{ asset: "holy-basin", size: 1.4, spot: "pair" },
			{ asset: "pew", size: 1.9, spot: "row", from: 1 },
			{ asset: "pillar", size: 1.2, spot: "pair", byEntrance: true, from: 1 },
			{ asset: "spell-lectern", size: 1.3, spot: "wall", from: 2 },
			{ asset: "chest", size: 1.1, spot: "nook", from: 2 },
		],
	},
	templeChapel: {
		label: "Capela de oração",
		setting: "temple",
		slots: [
			{ asset: "altar", size: 1.9, spot: "focal" },
			{ asset: "pew", size: 1.8, spot: "row" },
			{ asset: "holy-basin", size: 1.2, spot: "nook", from: 1 },
			{ asset: "spell-lectern", size: 1.2, spot: "wall", from: 1 },
			{ asset: "pew", size: 1.8, spot: "row", from: 2 },
			{ asset: "pillar", size: 1.1, spot: "pair", from: 2 },
		],
	},
	templeTomb: {
		label: "Capela funerária",
		setting: "temple",
		slots: [
			{ asset: "sarcophagus", size: 2.1, spot: "focal" },
			{ asset: "holy-basin", size: 1.2, spot: "nook" },
			{ asset: "pillar", size: 1.1, spot: "pair", from: 1 },
			{ asset: "pew", size: 1.7, spot: "row", from: 1 },
			{ asset: "sarcophagus", size: 1.8, spot: "wall", from: 2 },
			{ asset: "chest", size: 1, spot: "nook", from: 2 },
		],
	},
	templeSacristy: {
		label: "Sacristia",
		setting: "temple",
		slots: [
			{ asset: "table", size: 1.6, spot: "heart" },
			{ asset: "chest", size: 1.3, spot: "nook" },
			{ asset: "bookcase", size: 1.7, spot: "wall", from: 1 },
			{ asset: "workbench", size: 1.6, spot: "wall", from: 1 },
			{ asset: "barrels", size: 1.2, spot: "nook", from: 2 },
			{ asset: "spell-lectern", size: 1.2, spot: "wall", from: 2 },
		],
	},
	caveMouth: {
		label: "Boca da gruta",
		setting: "cave",
		slots: [
			stone("rocks", 1.8, "nook"),
			stone("forest-mushrooms", 1.3, "nook"),
			{ asset: "woodpile", size: 1.4, spot: "wall", from: 1 },
			stone("rocks", 1.3, "wall", 1),
			{ asset: "barrels", size: 1.3, spot: "nook", from: 2 },
			stone("stone-cairn", 1.4, "wall", 2),
			stone("forest-mushrooms", 1.1, "wall", 2),
		],
	},
	caveGrotto: {
		label: "Gruta natural",
		setting: "cave",
		slots: [
			stone("rocks", 1.9, "nook"),
			stone("forest-mushrooms", 1.4, "shore"),
			stone("forest-mushrooms", 1.2, "nook", 1),
			stone("rocks", 1.4, "shore", 1),
			stone("stone-cairn", 1.4, "wall", 1),
			stone("rocks", 1.5, "wall", 2),
			stone("forest-mushrooms", 1.1, "wall", 2),
			stone("ice-crystals", 1.3, "nook", 2),
		],
	},
	caveCamp: {
		label: "Acampamento na gruta",
		setting: "cave",
		slots: [
			{ asset: "campfire", size: 1.4, spot: "heart" },
			{ asset: "straw-cot", size: 1.8, spot: "near", near: "campfire" },
			{
				asset: "straw-cot",
				size: 1.8,
				spot: "near",
				near: "campfire",
				from: 1,
			},
			{ asset: "woodpile", size: 1.3, spot: "nook", from: 1 },
			{ asset: "chest", size: 1.2, spot: "nook", from: 1 },
			{ asset: "barrels", size: 1.4, spot: "wall", from: 2 },
			stone("rocks", 1.4, "nook", 2),
			{ asset: "weapon-rack", size: 1.5, spot: "wall", from: 2 },
		],
	},
	caveShore: {
		label: "Margem do lago",
		setting: "cave",
		slots: [
			stone("rocks", 1.5, "shore"),
			{ asset: "fishing-net", size: 1.7, spot: "shore" },
			{ asset: "fish-crates", size: 1.5, spot: "wall", from: 1 },
			stone("forest-mushrooms", 1.3, "shore", 1),
			stone("rocks", 1.3, "nook", 1),
			{ asset: "barrels", size: 1.4, spot: "wall", from: 2 },
			stone("rocks", 1.2, "shore", 2),
			{ asset: "chest", size: 1.1, spot: "nook", from: 2 },
		],
	},
	caveCrystal: {
		label: "Câmara de cristais",
		setting: "cave",
		slots: [
			stone("ice-crystals", 2, "nook"),
			stone("ice-crystals", 1.4, "wall"),
			{ asset: "scrying-orb", size: 1.5, spot: "heart", from: 1 },
			stone("ice-crystals", 1.2, "shore", 1),
			stone("rocks", 1.4, "nook", 1),
			stone("ice-crystals", 1.5, "wall", 2),
			stone("ice-crystals", 1.1, "nook", 2),
			stone("rocks", 1.2, "wall", 2),
		],
	},
	caveShrine: {
		label: "Santuário nas rochas",
		setting: "cave",
		slots: [
			{ asset: "altar", size: 2, spot: "focal" },
			{ asset: "holy-basin", size: 1.2, spot: "nook" },
			{ asset: "stone-cairn", size: 1.3, spot: "pair", from: 1 },
			stone("forest-mushrooms", 1.3, "nook", 1),
			stone("rocks", 1.5, "wall", 1),
			{ asset: "pillar", size: 1.2, spot: "pair", byEntrance: true, from: 2 },
			stone("ice-crystals", 1.2, "nook", 2),
		],
	},
	caveHoard: {
		label: "Esconderijo",
		setting: "cave",
		slots: [
			{ asset: "chest", size: 1.5, spot: "nook" },
			{ asset: "barrels", size: 1.6, spot: "nook" },
			{ asset: "fish-crates", size: 1.5, spot: "wall", from: 1 },
			stone("rocks", 1.5, "nook", 1),
			{ asset: "table", size: 1.6, spot: "heart", from: 1 },
			{ asset: "weapon-rack", size: 1.6, spot: "wall", from: 2 },
			{ asset: "chest", size: 1.1, spot: "nook", from: 2 },
			stone("rocks", 1.3, "wall", 2),
		],
	},
	fortYard: {
		label: "Pátio",
		setting: "fort",
		slots: [
			{ asset: "weapon-rack", size: 2, spot: "wall" },
			{ asset: "barrels", size: 1.7, spot: "nook" },
			{ asset: "stall", size: 2.3, spot: "wall", from: 1 },
			{ asset: "woodpile", size: 1.5, spot: "wall", from: 1 },
			{ asset: "fish-crates", size: 1.6, spot: "nook", from: 1 },
			{ asset: "workbench", size: 1.8, spot: "wall", from: 2 },
			{ asset: "stall", size: 2.3, spot: "wall", from: 2 },
			{ asset: "grindstone", size: 1.4, spot: "wall", from: 2 },
			{ asset: "barrels", size: 1.5, spot: "wall", from: 2 },
		],
	},
	forgeGate: {
		label: "Entrada da forja",
		setting: "forge",
		slots: [
			stone("rocks", 1.7, "nook"),
			{ asset: "coal-bucket", size: 1.1, spot: "wall" },
			{ asset: "barrels", size: 1.4, spot: "nook", from: 1 },
			stone("pumice-pile", 1.4, "wall", 1),
			{ asset: "weapon-rack", size: 1.6, spot: "wall", from: 2 },
			stone("rocks", 1.2, "wall", 2),
		],
	},
	forgeHall: {
		label: "Salão da lava",
		setting: "forge",
		slots: [
			stone("hot-basalt", 1.5, "shore"),
			stone("rocks", 1.7, "nook"),
			stone("hot-basalt", 1.3, "shore"),
			stone("pumice-pile", 1.5, "wall", 1),
			stone("rocks", 1.4, "wall", 1),
			stone("cold-embers", 1.4, "shore", 1),
			{ asset: "pillar", size: 1.3, spot: "wall", from: 1 },
			stone("pumice-pile", 1.3, "nook", 2),
			stone("hot-basalt", 1.2, "shore", 2),
			{ asset: "iron-ingots", size: 1.2, spot: "wall", from: 2 },
			stone("rocks", 1.8, "wall", 2),
		],
	},
	forgeWorks: {
		label: "Ferraria da forja",
		setting: "forge",
		slots: [
			{ asset: "blacksmith-forge", size: 2.2, spot: "focal" },
			{ asset: "anvil", size: 1.3, spot: "near", near: "blacksmith-forge" },
			{ asset: "workbench", size: 1.6, spot: "wall", from: 1 },
			{
				asset: "coal-bucket",
				size: 1,
				spot: "near",
				near: "blacksmith-forge",
				from: 1,
			},
			{ asset: "iron-ingots", size: 1.1, spot: "wall", from: 2 },
			{ asset: "weapon-rack", size: 1.5, spot: "wall", from: 2 },
		],
	},
	forgeQuarters: {
		label: "Alojamento dos ferreiros",
		setting: "forge",
		slots: [
			{ asset: "bed", size: 1.8, spot: "wall" },
			{ asset: "chest", size: 1, spot: "nook" },
			{ asset: "bed", size: 1.8, spot: "wall", from: 1 },
			{ asset: "weapon-rack", size: 1.5, spot: "wall", from: 1 },
			{ asset: "table", size: 1.3, spot: "heart", from: 2 },
			{ asset: "barrels", size: 1.2, spot: "nook", from: 2 },
		],
	},
	forgeArmory: {
		label: "Arsenal",
		setting: "forge",
		slots: [
			{ asset: "weapon-rack", size: 2, spot: "focal" },
			{ asset: "workbench", size: 1.6, spot: "wall" },
			{ asset: "chest", size: 1.3, spot: "nook", from: 1 },
			{ asset: "weapon-rack", size: 1.6, spot: "wall", from: 1 },
			{ asset: "barrels", size: 1.3, spot: "nook", from: 2 },
			{ asset: "iron-ingots", size: 1.1, spot: "wall", from: 2 },
		],
	},
	forgeStore: {
		label: "Depósito de minério",
		setting: "forge",
		slots: [
			{ asset: "barrels", size: 1.7, spot: "nook" },
			{ asset: "iron-ingots", size: 1.3, spot: "wall" },
			stone("rocks", 1.5, "nook", 1),
			{ asset: "coal-bucket", size: 1.1, spot: "wall", from: 1 },
			{ asset: "fish-crates", size: 1.5, spot: "wall", from: 2 },
			stone("pumice-pile", 1.3, "nook", 2),
		],
	},
	forgeShrine: {
		label: "Altar do fogo",
		setting: "forge",
		slots: [
			{ asset: "altar", size: 2.2, spot: "focal" },
			{ asset: "iron-brazier", size: 1.3, spot: "pair" },
			{ asset: "chest", size: 1.3, spot: "nook", from: 1 },
			stone("hot-basalt", 1.2, "nook", 1),
			{ asset: "pillar", size: 1.2, spot: "pair", byEntrance: true, from: 2 },
			stone("cold-embers", 1.1, "wall", 2),
		],
	},
	forgeTomb: {
		label: "Tumba de cinzas",
		setting: "forge",
		slots: [
			{ asset: "sarcophagus", size: 2.1, spot: "focal" },
			stone("cold-embers", 1.4, "nook"),
			{ asset: "pillar", size: 1.2, spot: "pair", from: 1 },
			stone("rocks", 1.4, "nook", 1),
			{ asset: "iron-brazier", size: 1.1, spot: "wall", from: 2 },
			{ asset: "chest", size: 1, spot: "nook", from: 2 },
		],
	},
} as const satisfies Record<string, ThemedRoom>;

export type ThemedFurnishing = keyof typeof THEMED_FURNISHINGS;

/** Os lugares numerados da função: cada par ocupa dois. */
export function themedSlots(theme: ThemedFurnishing): ListedSlot[] {
	const { slots }: ThemedRoom = THEMED_FURNISHINGS[theme];
	return slots.flatMap((slot) =>
		slot.spot === "pair" ? [slot, slot] : [slot],
	);
}

export function isThemedFurnishing(theme: string): theme is ThemedFurnishing {
	return Object.hasOwn(THEMED_FURNISHINGS, theme);
}

type Placement = { point: FloorPoint; angle: number };
type ListedSlot = Slot & {
	/** Distância até a entrada, para as fileiras de bancos da nave. */
	along?: number;
	/** Distância até o eixo, nos pares de lugar fixo. */
	across?: number;
};

const facing = (side: number) => ((side + 1) * 90) % 360;

/** As casas que a peça toma, pelo mesmo contorno que a vista 3D usa. */
export function coverOf(
	asset: AssetId,
	{ point, angle }: Placement,
	size: number,
) {
	const boxes = hasStudioFurnitureModel(asset)
		? studioFurnitureObstacles([
				{ kind: asset satisfies StudioFurnitureKind, point, size, angle },
			])
		: [];
	const radians = (angle * Math.PI) / 180;
	const half =
		size * 0.4 * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)));
	const areas = boxes.length
		? boxes
		: [{ ...point, horizontalReach: half, verticalReach: half }];
	// Fora dos ângulos retos, a quina da peça atrapalha quem passa na diagonal.
	const margin = angle % 90 === 0 ? 0 : 0.21;
	const cells = new Set<string>();
	for (const { x, y, horizontalReach, verticalReach } of areas) {
		const right = x + horizontalReach + margin;
		const bottom = y + verticalReach + margin;
		for (let row = Math.floor(y - verticalReach - margin); row < bottom; row++)
			for (
				let col = Math.floor(x - horizontalReach - margin);
				col < right;
				col++
			)
				cells.add(keyOf({ col, row }));
	}
	return [...cells];
}

/** Quanto o centro da peça se afasta do centro da casa para as costas dela
 * encostarem na parede daquele lado. */
export function wallOffset(asset: AssetId, size: number, side: number) {
	const [box] = hasStudioFurnitureModel(asset)
		? studioFurnitureObstacles([
				{ kind: asset, point: { x: 0, y: 0 }, size, angle: facing(side) },
			])
		: [];
	const reach = box
		? directions[side].col === 0
			? box.verticalReach
			: box.horizontalReach
		: size * 0.4;
	return Math.max(0, reach - 0.46);
}

/** A entrada mais próxima de quem chega e o sentido para dentro da sala. */
function mainEntrance(map: StudioMap, room: StudioRoom) {
	const arrival = tileAt(map.token, map);
	const seen = new Set([keyOf(arrival)]);
	const queue = [arrival];
	let entrance = room.entrances.has(keyOf(arrival)) ? arrival : undefined;
	for (const cell of queue) {
		if (entrance) break;
		for (const direction of directions) {
			const next = shift(cell, direction);
			const key = keyOf(next);
			const tile = map.tiles[key];
			if (seen.has(key) || (tile !== "door" && !isStudioRoomFloor(tile)))
				continue;
			seen.add(key);
			queue.push(next);
			if (room.entrances.has(key)) {
				entrance = next;
				break;
			}
		}
	}
	const center = {
		x: (room.left + room.right + 1) / 2,
		y: (room.top + room.bottom + 1) / 2,
	};
	if (!entrance)
		return { inward: 3, cell: { col: Math.floor(center.x), row: room.bottom } };
	const outward = directions.findIndex((direction) => {
		const key = keyOf(shift(entrance, direction));
		return (
			!room.inside.has(key) &&
			(map.tiles[key] === "door" || isStudioRoomFloor(map.tiles[key]))
		);
	});
	return { inward: (Math.max(0, outward) + 2) % 4, cell: entrance };
}

const PEW_SIZE = 1.96;

/** A lista completa da sala. A ordem não depende da densidade, porque o número
 * do lugar faz parte do id da peça. */
function listedSlots(
	theme: ThemedFurnishing,
	room: StudioRoom,
	depth: number,
	random: () => number,
): ListedSlot[] {
	const listed = themedSlots(theme);
	if (theme === "templeNave") {
		// Bancos dos dois lados do corredor central, do mosaico até a porta.
		const start = depth - 6 - Math.floor(random() * 2);
		const pillars = 1 + Math.floor(random() * 2);
		for (let row = 0; row < 12 && start - row * 2 >= 3; row++) {
			const along = start - row * 2;
			const pew: ListedSlot = {
				asset: "pew",
				size: PEW_SIZE,
				spot: "pair",
				along,
				across: 2.5,
				...(row % 2 === 1 && { from: 1 as const }),
			};
			const pillar: ListedSlot = {
				asset: "pillar",
				size: 1.2,
				spot: "pair",
				along: along - 1,
				across: 4,
				from: row % (pillars + 1) === 0 ? 1 : 2,
			};
			listed.push(pew, pew, pillar, pillar);
		}
	}
	// Um salão grande repete as pedras, em vez de deixar o meio vazio.
	const repeats = Math.min(3, Math.floor(room.cells.length / 120));
	for (let turn = 0; turn < repeats; turn++)
		listed.push(
			...THEMED_FURNISHINGS[theme].slots
				.filter(({ natural }: Slot) => natural)
				.map((slot) => ({ ...slot })),
		);
	return listed;
}

const LEVEL = { essential: 0, full: 1, rich: 2 } as const;
const CROWDED = { essential: 0.28, full: 0.4, rich: 0.52 } as const;
// Numa salinha, uma peça grande já passa do limite. Duas sempre podem entrar.
const FEWEST_PIECES = 2;
const SMALLER = [1, 0.8, 0.65];

export function furnishThemedRoom(
	map: StudioMap,
	room: StudioRoom,
	theme: ThemedFurnishing,
	{
		seed,
		density,
		reserved,
		wet,
		rearranging,
	}: {
		rearranging: boolean;
		seed: number;
		density: keyof typeof LEVEL;
		reserved: ReadonlySet<string>;
		/** Casas cobertas por lava, onde ninguém pisa. */
		wet: ReadonlySet<string>;
	},
) {
	// As variações usam sementes próximas; misturar os bits separa os sorteios.
	const mixed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d);
	const random = harborRandom(mixed ^ (mixed >>> 12));
	// Ao rearrumar, os outros bons lugares também entram, ou a sala sairia igual.
	const looseness = rearranging ? 4 : 1;
	const { cell: door, inward } = mainEntrance(map, room);
	const forward = directions[inward];
	const vertical = forward.col === 0;
	const axis = vertical
		? (room.left + room.right + 1) / 2
		: (room.top + room.bottom + 1) / 2;
	const middle = (cell: Cell): FloorPoint => ({
		x: cell.col + 0.5,
		y: cell.row + 0.5,
	});
	const alongOf = ({ x, y }: FloorPoint) =>
		(x - door.col - 0.5) * forward.col + (y - door.row - 0.5) * forward.row;
	const acrossOf = ({ x, y }: FloorPoint) => (vertical ? x : y) - axis;
	const pointAt = (along: number, across: number): FloorPoint =>
		vertical
			? { x: axis + across, y: door.row + 0.5 + along * forward.row }
			: { x: door.col + 0.5 + along * forward.col, y: axis + across };
	const cells = [...room.cells].sort((a, b) => a.row - b.row || a.col - b.col);
	const depth = Math.max(...cells.map((cell) => alongOf(middle(cell))));
	const edges = [...room.edges].sort(
		(a, b) =>
			a.cell.row - b.cell.row || a.cell.col - b.cell.col || a.side - b.side,
	);
	const doors = cells.filter((cell) => room.entrances.has(keyOf(cell)));
	const fromDoors = ({ col, row }: Cell) =>
		Math.min(
			6,
			...doors.map((other) => Math.hypot(other.col - col, other.row - row)),
		);
	const around = (
		cell: Cell,
		reach: number,
		test: (key: string) => boolean,
	) => {
		let count = 0;
		for (let dy = -reach; dy <= reach; dy++)
			for (let dx = -reach; dx <= reach; dx++)
				if (test(keyOf({ col: cell.col + dx, row: cell.row + dy }))) count++;
		return count;
	};
	const isRock = (key: string) => map.tiles[key] === "wall";
	const isLiquid = (key: string) => map.tiles[key] === "water" || wet.has(key);

	const occupied = new Set(wet);
	for (const { asset, layer, point, size, angle } of map.props) {
		if (
			layer !== "objects" ||
			FLAT_ASSETS.has(asset) ||
			![point.x, point.y, size, angle].every(Number.isFinite) ||
			size <= 0
		)
			continue;
		const limit = Math.min(size, Math.max(map.width, map.height));
		const at = { x: point.x * map.width, y: point.y * map.height };
		for (const key of coverOf(asset, { point: at, angle }, limit))
			occupied.add(key);
	}
	// Peças mantidas podem dividir a sala. Cada trecho livre continua inteiro.
	const areas: Set<string>[] = [];
	for (const cell of cells) {
		const key = keyOf(cell);
		if (!occupied.has(key) && !areas.some((area) => area.has(key)))
			areas.push(walk(room, occupied, cell));
	}

	/** As casas que sobram presas atrás da peça, ou `null` se ela fecha a sala. */
	function trappedBy(
		blocked: ReadonlySet<string>,
		point: FloorPoint,
		size: number,
	) {
		const trapped: string[] = [];
		for (const area of areas) {
			const free = cells.filter((cell) => {
				const key = keyOf(cell);
				return area.has(key) && !blocked.has(key);
			});
			const pieces: Set<string>[] = [];
			for (const cell of free)
				if (!pieces.some((piece) => piece.has(keyOf(cell))))
					pieces.push(walk(room, blocked, cell));
			pieces.sort((a, b) => b.size - a.size);
			for (const piece of pieces.slice(1))
				for (const key of piece) {
					const [col, row] = key.split(",").map(Number);
					if (
						reserved.has(key) ||
						Math.abs(point.x - col - 0.5) >= size / 2 + 0.5 ||
						Math.abs(point.y - row - 0.5) >= size / 2 + 0.5
					)
						return null;
					trapped.push(key);
				}
		}
		return trapped;
	}

	const floor = cells.length;
	const taken = () => cells.filter((cell) => occupied.has(keyOf(cell))).length;
	const lava = cells.filter((cell) => wet.has(keyOf(cell))).length;
	const crowded = lava + (floor - lava) * CROWDED[density];

	const props: MapProp[] = [];
	const standing = (asset: AssetId) =>
		[
			...props,
			...map.props.filter(({ point }) => isInStudioRoom(map, room, point)),
		].find((prop) => prop.asset === asset);
	const gridPoint = ({ point }: MapProp) => ({
		x: point.x * map.width,
		y: point.y * map.height,
	});

	function fits(slot: Slot, placement: Placement) {
		const cover = coverOf(slot.asset, placement, slot.size);
		const centre = keyOf({
			col: Math.floor(placement.point.x),
			row: Math.floor(placement.point.y),
		});
		if (!room.inside.has(centre)) return null;
		if (FLAT_ASSETS.has(slot.asset))
			return cover.every((key) => room.inside.has(key) && !wet.has(key))
				? []
				: null;
		const free = cover.every(
			(key) =>
				!reserved.has(key) &&
				!occupied.has(key) &&
				(room.inside.has(key) || (slot.natural && isRock(key))),
		);
		if (!free) return null;
		const own = cover.filter((key) => room.inside.has(key));
		const trapped = trappedBy(
			new Set([...occupied, ...own]),
			placement.point,
			slot.size,
		);
		return trapped && [...own, ...trapped];
	}

	function againstWall(
		{ cell, side }: StudioRoom["edges"][number],
		slot: Slot,
		centred = false,
	): Placement {
		const direction = directions[side];
		const angle = facing(side);
		const offset = wallOffset(slot.asset, slot.size, side);
		const point = middle(cell);
		point.x -= direction.col * offset;
		point.y -= direction.row * offset;
		if (centred && Math.abs(acrossOf(point)) <= 0.5)
			if (vertical) point.x = axis;
			else point.y = axis;
		return { point, angle };
	}

	type Candidate = Placement & { order: number };
	const turn = (slot: Slot, side = 0) =>
		slot.natural ? Math.floor(random() * 24) * 15 : facing(side);

	function candidatesFor(slot: ListedSlot): Candidate[] {
		const { spot, size } = slot;
		if (spot === "focal")
			return edges.map((edge) => {
				const placement = FLAT_ASSETS.has(slot.asset)
					? {
							point: pointAt(alongOf(middle(edge.cell)) - 2.5, 0),
							angle: 0,
						}
					: againstWall(edge, slot, true);
				return {
					...placement,
					order:
						Math.abs(acrossOf(placement.point)) * 2 -
						alongOf(placement.point) +
						random() * 1.2 * looseness +
						// A parede do fundo é a certa. As outras servem se ela não tem vaga.
						(edge.side === inward ? 0 : rearranging ? 4 : 100),
				};
			});
		if (spot === "row") {
			const rows = props.filter(({ asset }) => asset === slot.asset).length;
			const focus = props[0] ? alongOf(gridPoint(props[0])) : depth;
			return cells.map((cell) => {
				const at = middle(cell);
				const point = pointAt(
					alongOf(at),
					Math.abs(acrossOf(at)) <= 0.5 ? 0 : acrossOf(at),
				);
				return {
					point,
					angle: facing(inward),
					order:
						Math.abs(acrossOf(point)) * 2 +
						Math.abs(focus - 2.4 - rows * 2 - alongOf(point)) +
						random() * 1.2 * looseness,
				};
			});
		}
		if (spot === "heart")
			return cells.map((cell) => ({
				point: middle(cell),
				angle: turn(slot, Math.floor(random() * 4)),
				order:
					around(cell, 2, (key) => !room.inside.has(key)) * 0.5 +
					Math.hypot(
						cell.col - (room.left + room.right) / 2,
						cell.row - (room.top + room.bottom) / 2,
					) *
						0.6 -
					fromDoors(cell) * 0.3 +
					random() * 2.5,
			}));
		// Sem a peça principal, as companheiras vão para as paredes.
		const anchor = slot.near && standing(slot.near);
		if (spot === "near" && anchor) {
			const focus = gridPoint(anchor);
			const distance = (anchor.size + size) / 2 + 0.35;
			return cells.map((cell) => {
				const point = middle(cell);
				const dx = point.x - focus.x;
				const dy = point.y - focus.y;
				const side =
					Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3;
				return {
					point,
					angle: facing(side),
					order: Math.abs(Math.hypot(dx, dy) - distance) * 2 + random() * 1.5,
				};
			});
		}
		if (spot === "shore") {
			const banks = cells.filter(
				(cell) => !wet.has(keyOf(cell)) && around(cell, 2, isLiquid) > 0,
			);
			if (banks.length)
				return banks.map((cell) => ({
					point: middle(cell),
					angle: turn(slot, Math.floor(random() * 4)),
					order:
						random() * 5 -
						Math.min(4, around(cell, 1, isLiquid)) -
						fromDoors(cell) * 0.2,
				}));
		}
		if (slot.natural)
			return cells.map((cell) => ({
				point: middle(cell),
				angle: turn(slot),
				order:
					random() * (spot === "nook" ? 4 : 9) -
					around(cell, 2, isRock) * 0.6 -
					fromDoors(cell) * 0.4,
			}));
		return edges.map((edge) => ({
			...againstWall(edge, slot),
			order:
				random() * (spot === "nook" ? 2.5 : 7) -
				around(edge.cell, 2, isRock) * (spot === "nook" ? 0.6 : 0.1) -
				fromDoors(edge.cell) * 0.5,
		}));
	}

	/** Os dois lados entram juntos: meia dupla desfaz a simetria. */
	function pairFor(slot: ListedSlot) {
		const focus = props.find(({ asset }) => !FLAT_ASSETS.has(asset));
		const options: { order: number; sides: [Placement, Placement] }[] = [];
		const widest =
			(vertical ? room.right - room.left : room.bottom - room.top) / 2;
		const wantAlong =
			slot.along ??
			(slot.byEntrance
				? 1.5
				: focus && THEMED_FURNISHINGS[theme].setting !== "temple"
					? alongOf(gridPoint(focus)) - 0.5
					: depth - 0.4);
		const wantAcross =
			slot.across ??
			(slot.byEntrance ? 2.5 : (focus?.size ?? 4) / 2 + slot.size / 2 + 0.3);
		const centre = axis % 1 === 0 ? 0.5 : 0;
		for (let along = 0; along <= depth; along++)
			for (let cell = centre || 1; cell <= widest; cell++) {
				// Os bancos ocupam duas casas e ficam centrados na divisa delas.
				const across = slot.across ? slot.across : cell;
				if (slot.across && cell !== (centre || 1)) break;
				if (slot.along !== undefined && Math.abs(along - slot.along) > 0.5)
					continue;
				const angle = facing(inward);
				options.push({
					order:
						Math.abs(along - wantAlong) +
						Math.abs(across - wantAcross) +
						random() * (slot.along === undefined ? 1.6 * looseness : 0),
					sides: [
						{ point: pointAt(along, -across), angle },
						{ point: pointAt(along, across), angle },
					],
				});
			}
		return options.sort((a, b) => a.order - b.order);
	}

	function add(
		index: number,
		slot: Slot,
		placement: Placement,
		cover: string[],
	) {
		const id = furnishingSlotId(map, room, index, slot.asset);
		const asset = ASSETS.find(({ id: candidate }) => candidate === slot.asset);
		if (!id || !asset) return;
		for (const key of cover) occupied.add(key);
		props.push({
			id,
			name: asset.name,
			asset: asset.id,
			point: {
				x: placement.point.x / map.width,
				y: placement.point.y / map.height,
			},
			size: slot.size,
			angle: placement.angle,
			layer: "objects",
			audience: "everyone",
			visible: true,
		});
	}

	const slots = listedSlots(theme, room, depth, random);
	const closed = closedFurnishingSlots(
		map,
		room,
		"object",
		slots.map(({ asset }) => asset),
		(index) => (slots[index].from ?? 0) <= LEVEL[density],
	);
	const open = (index: number) =>
		!closed.has(index) &&
		furnishingSlotId(map, room, index, slots[index].asset) !== null;
	const units: { first: number; slot: ListedSlot; order: number }[] = [];
	for (let index = 0; index < slots.length; index++) {
		const slot = slots[index];
		units.push({
			first: index,
			slot,
			// Numa sala apertada, a ordem decide quais peças opcionais cabem.
			order: (slot.from ?? 0) * 2 + (rearranging && slot.from ? random() : 0),
		});
		if (slot.spot === "pair") index++;
	}
	if (rearranging) units.sort((a, b) => a.order - b.order);
	for (const { first, slot } of units) {
		if ((slot.from ?? 0) > LEVEL[density]) continue;
		if (props.length >= FEWEST_PIECES && taken() >= crowded) continue;
		const pair = slot.spot === "pair";
		if (!pair) {
			if (!open(first)) continue;
			// Se a peça não cabe em lugar nenhum, uma menor do mesmo tipo entra.
			for (const scale of SMALLER) {
				const size = Math.max(1, slot.size * scale);
				const sized = scale === 1 ? slot : { ...slot, size };
				const placed = candidatesFor(sized)
					.sort((a, b) => a.order - b.order)
					.some((candidate) => {
						const cover = fits(sized, candidate);
						if (cover) add(first, sized, candidate, cover);
						return cover !== null;
					});
				if (placed) break;
			}
			continue;
		}
		const sides = [open(first), open(first + 1)];
		if (!sides.includes(true)) continue;
		for (const { sides: placements } of pairFor(slot)) {
			const before = new Set(occupied);
			const covers = placements.map((placement, side) => {
				if (!sides[side]) return [];
				const cover = fits(slot, placement);
				for (const key of cover ?? []) occupied.add(key);
				return cover;
			});
			const [left, right] = covers;
			occupied.clear();
			for (const key of before) occupied.add(key);
			if (!left || !right) continue;
			if (sides[0]) add(first, slot, placements[0], left);
			if (sides[1]) add(first + 1, slot, placements[1], right);
			break;
		}
	}
	return props;
}

/** As casas cobertas por lava, inclusive as tocadas só na borda. */
export function lavaCells(map: StudioMap, room: StudioRoom) {
	const pools = map.effects.filter(({ kind }) => kind === "lava");
	const wet = new Set<string>();
	if (!pools.length) return wet;
	for (const { col, row } of room.cells)
		for (const [x, y] of [
			[0.5, 0.5],
			[0.05, 0.05],
			[0.95, 0.05],
			[0.05, 0.95],
			[0.95, 0.95],
		])
			if (
				pools.some(({ points }) =>
					pointInPolygon(
						{ x: (col + x) / map.width, y: (row + y) / map.height },
						points,
					),
				)
			) {
				wet.add(keyOf({ col, row }));
				break;
			}
	return wet;
}
