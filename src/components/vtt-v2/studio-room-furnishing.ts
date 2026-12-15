import { harborRandom } from "./harbor-layout";
import { EFFECTS } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { FloorChoice } from "./studio-floor-inlays";
import {
	type Cell,
	isStudioRoomFloor,
	type StudioMap,
	type Tiles,
	tileAt,
} from "./studio-model";

export const ROOM_FURNISHINGS = {
	crypt: {
		label: "Cripta",
		assets: ["sarcophagus", "altar", "pillar", "rocks"],
	},
	cryptVestibule: {
		label: "Vestíbulo da cripta",
		assets: ["pillar", "holy-basin", "rocks", "pillar"],
	},
	cryptSanctum: {
		label: "Santuário funerário",
		assets: ["altar", "crypt-bell", "marble-shrine", "pillar"],
	},
	ossuary: {
		label: "Ossuário",
		assets: ["sarcophagus", "sarcophagus", "pillar", "rocks"],
	},
	guard: {
		label: "Sala da guarda",
		assets: ["weapon-rack", "workbench", "barrels", "chest"],
	},
	barracks: {
		label: "Alojamento da guarda",
		assets: ["bed", "chest", "bed", "weapon-rack"],
	},
	command: {
		label: "Sala de estratégia",
		assets: ["table", "bookcase", "chest", "workbench"],
	},
	vault: {
		label: "Tesouraria",
		assets: ["chest", "barrels", "pillar", "chest"],
	},
	homeParlor: {
		label: "Sala de estar e jantar",
		assets: ["hearth", "dining", "bookcase", "chest"],
	},
	homeBedroom: {
		label: "Quarto principal",
		assets: ["double-bed", "chest", "rug"],
	},
	homeKitchen: {
		label: "Cozinha",
		assets: ["workbench", "barrels", "table", "chest"],
	},
	innHall: {
		label: "Salão de estalagem",
		assets: [
			"hearth",
			"table",
			"dining",
			"workbench",
			"table",
			"table",
			"barrels",
			"bookcase",
			"barrels",
			"dining",
			"table",
			"table",
			"table",
		],
	},
	innBedroom: {
		label: "Quarto de hóspedes",
		assets: ["bed", "chest", "bookcase"],
	},
	innPantry: {
		label: "Despensa",
		assets: ["barrels", "workbench", "barrels", "chest"],
	},
	library: {
		label: "Biblioteca",
		assets: ["bookcase", "bookcase", "table", "bookcase", "chest"],
	},
	arcaneLab: {
		label: "Laboratório arcano",
		assets: [
			"arcane-machine",
			"spell-lectern",
			"scrying-orb",
			"potion-jars",
			"star-compass",
		],
	},
	chapel: {
		label: "Capela",
		assets: ["marble-shrine", "pew", "holy-basin", "pew"],
	},
	smithy: {
		label: "Ferraria",
		assets: [
			"blacksmith-forge",
			"anvil",
			"workbench",
			"weapon-rack",
			"barrels",
		],
	},
} as const satisfies Record<
	string,
	{ label: string; assets: readonly AssetId[] }
>;
export type RoomFurnishing = keyof typeof ROOM_FURNISHINGS;
export type RoomFurnishingDensity = "essential" | "full";

const generatedFurnishing =
	/^furnished-\d+-\d+-\d+-\d+-(object|light)-\d+(?:-replacement)?$/;

export function keepStudioFurnishing<
	T extends { id: string; preserveFurnishing?: true },
>(item: T): T {
	return generatedFurnishing.test(item.id) && !item.preserveFurnishing
		? { ...item, preserveFurnishing: true }
		: item;
}

const directions = [
	{ col: 1, row: 0 },
	{ col: 0, row: 1 },
	{ col: -1, row: 0 },
	{ col: 0, row: -1 },
] as const;
const keyOf = ({ col, row }: Cell) => `${col},${row}`;
const shift = (cell: Cell, toward: Cell) => ({
	col: cell.col + toward.col,
	row: cell.row + toward.row,
});

export function findStudioRoom(map: StudioMap, start: Cell) {
	if (!isStudioRoomFloor(map.tiles[keyOf(start)])) return null;

	const cells = [start];
	const inside = new Set([keyOf(start)]);
	const entrances = new Set<string>();
	const edges: { cell: Cell; wall: Cell; side: number }[] = [];
	let left = start.col;
	let right = start.col;
	let top = start.row;
	let bottom = start.row;
	for (let index = 0; index < cells.length; index++) {
		const cell = cells[index];
		left = Math.min(left, cell.col);
		right = Math.max(right, cell.col);
		top = Math.min(top, cell.row);
		bottom = Math.max(bottom, cell.row);
		for (const [side, direction] of directions.entries()) {
			const neighbor = shift(cell, direction);
			const neighborKey = keyOf(neighbor);
			if (inside.has(neighborKey)) continue;
			if (
				neighbor.col < 0 ||
				neighbor.col >= map.width ||
				neighbor.row < 0 ||
				neighbor.row >= map.height
			)
				return null;
			const tile = map.tiles[neighborKey];
			if (tile === "wall") edges.push({ cell, wall: neighbor, side });
			else if (tile === "door") entrances.add(keyOf(cell));
			else if (tile === "window") continue;
			else if (isStudioRoomFloor(tile)) {
				cells.push(neighbor);
				inside.add(neighborKey);
			} else return null;
		}
	}
	if (cells.length < 9 || right - left < 2 || bottom - top < 2) return null;
	return { cells, inside, entrances, edges, left, right, top, bottom };
}

type Room = NonNullable<ReturnType<typeof findStudioRoom>>;
type FloorPoint = { x: number; y: number };

function footprint(point: FloorPoint, radius: number) {
	const cells: string[] = [];
	for (
		let row = Math.floor(point.y - radius);
		row <= Math.floor(point.y + radius);
		row++
	) {
		for (
			let col = Math.floor(point.x - radius);
			col <= Math.floor(point.x + radius);
			col++
		)
			cells.push(keyOf({ col, row }));
	}
	return cells;
}

function walk(room: Room, blocked: ReadonlySet<string>, start: Cell) {
	if (blocked.has(keyOf(start))) return new Set<string>();
	const seen = new Set([keyOf(start)]);
	const queue = [start];
	for (let index = 0; index < queue.length; index++) {
		for (const direction of directions) {
			const cell = shift(queue[index], direction);
			const key = keyOf(cell);
			if (seen.has(key) || blocked.has(key) || !room.inside.has(key)) continue;
			seen.add(key);
			queue.push(cell);
		}
	}
	return seen;
}

function sanctumEntrance(map: StudioMap, room: Room) {
	const approaches = new Map(
		room.cells
			.filter((cell) => room.entrances.has(keyOf(cell)))
			.flatMap((cell) =>
				directions.flatMap((direction, side) => {
					const door = keyOf(shift(cell, direction));
					return map.tiles[door] === "door"
						? [[door, { cell, side }] as const]
						: [];
				}),
			),
	);
	// Find the first approach from the arrival point via connected corridors.
	const arrival = tileAt(map.token, map);
	const queue = [arrival];
	const seen = new Set([keyOf(arrival)]);
	for (let index = 0; approaches.size > 1 && index < queue.length; index++) {
		for (const direction of directions) {
			const next = shift(queue[index], direction);
			const key = keyOf(next);
			const approach = approaches.get(key);
			if (approach) return approach;
			const tile = map.tiles[key];
			if (
				seen.has(key) ||
				room.inside.has(key) ||
				(!isStudioRoomFloor(tile) && tile !== "door")
			)
				continue;
			seen.add(key);
			queue.push(next);
		}
	}
	return [...approaches.values()].sort(
		(a, b) =>
			Math.abs(a.cell.col - arrival.col) +
			Math.abs(a.cell.row - arrival.row) -
			Math.abs(b.cell.col - arrival.col) -
			Math.abs(b.cell.row - arrival.row),
	)[0];
}

const furnishingPrefix = (room: Room) =>
	`furnished-${room.left}-${room.top}-${room.right}-${room.bottom}`;

function wallLightPoint(cell: Cell, wall: Cell): FloorPoint {
	return {
		x: (cell.col + wall.col) / 2 + 0.5,
		y: (cell.row + wall.row) / 2 + 0.5,
	};
}

function linkedFurnishingIds(map: StudioMap) {
	return new Set([
		...(map.doors ?? []).map(({ anchor }) => anchor?.propId),
		map.generatedClue?.propId,
		...Object.keys(map.objectDiscoveries ?? {}),
		map.generatedEncounter?.cluePropId,
	]);
}

export function withoutStudioRoomFurnishing(map: StudioMap, room: Room) {
	const linkedObjects = linkedFurnishingIds(map);
	const inside = ({ x, y }: FloorPoint) =>
		room.inside.has(keyOf({ col: Math.floor(x), row: Math.floor(y) }));
	const lightAnchors = new Set(
		room.edges.map(({ cell, wall }) => {
			const { x, y } = wallLightPoint(cell, wall);
			return keyOf({ col: x * 2, row: y * 2 });
		}),
	);
	const props = map.props.filter(({ id, point, layer, preserveFurnishing }) => {
		if (
			layer !== "objects" ||
			preserveFurnishing ||
			linkedObjects.has(id) ||
			!generatedFurnishing.test(id)
		)
			return true;
		return !inside({ x: point.x * map.width, y: point.y * map.height });
	});
	const effects = map.effects.filter(
		({ id, kind, points, layer, preserveFurnishing }) => {
			if (
				kind !== "lantern" ||
				layer !== "objects" ||
				preserveFurnishing ||
				!generatedFurnishing.test(id) ||
				points.length !== 1
			)
				return true;
			const x = points[0].x * map.width;
			const y = points[0].y * map.height;
			return (
				!inside({ x, y }) &&
				!lightAnchors.has(
					keyOf({
						col: Number((x * 2).toFixed(8)),
						row: Number((y * 2).toFixed(8)),
					}),
				)
			);
		},
	);
	return props.length === map.props.length &&
		effects.length === map.effects.length
		? map
		: { ...map, props, effects };
}

export function studioRoomLabel(
	map: Pick<StudioMap, "width" | "height">,
	{ col, row }: Cell,
	theme: RoomFurnishing,
	name: string = ROOM_FURNISHINGS[theme].label,
) {
	return {
		name,
		purpose: theme,
		point: { x: (col + 0.5) / map.width, y: (row + 0.5) / map.height },
	};
}

export function labelsForStudioRoom(map: StudioMap, room: Room) {
	return (map.roomLabels ?? []).filter(({ point }) =>
		room.inside.has(keyOf(tileAt(point, map))),
	);
}

export function nameStudioRoom(
	map: StudioMap,
	room: Room,
	name: string,
	purpose?: RoomFurnishing,
	choice?: FloorChoice,
) {
	const labels = labelsForStudioRoom(map, room);
	const value = name.trim();
	const motif = choice === "auto" ? undefined : (choice ?? labels[0]?.motif);
	if (
		labels.length === 1 &&
		labels[0].name === value &&
		labels[0].motif === motif &&
		(!purpose || labels[0].purpose === purpose)
	)
		return map;
	if (!value && labels.length === 0) return map;
	const roomLabels = (map.roomLabels ?? []).filter(
		(label) => !labels.includes(label),
	);
	if (value) {
		const center = {
			col: (room.left + room.right) / 2,
			row: (room.top + room.bottom) / 2,
		};
		const distance = (cell: Cell) =>
			Math.abs(cell.col - center.col) + Math.abs(cell.row - center.row);
		const cell = room.cells.reduce((best, item) =>
			distance(item) < distance(best) ? item : best,
		);
		// Um novo nome não deve trocar a prioridade dos pisos que dividem lajes.
		const index = labels.length
			? (map.roomLabels?.indexOf(labels[0]) ?? roomLabels.length)
			: roomLabels.length;
		roomLabels.splice(index, 0, {
			name: value,
			...(motif && { motif }),
			purpose: purpose ?? labels[0]?.purpose,
			point: labels[0]?.point ?? {
				x: (cell.col + 0.5) / map.width,
				y: (cell.row + 0.5) / map.height,
			},
		});
	}
	return { ...map, roomLabels };
}

const hallSeats = [
	[0.25, 0.42],
	[0.75, 0.58],
	[0.75, 0.25],
	[0.25, 0.75],
	[0.25, 0.18],
	[0.75, 0.8],
	[0.25, 0.58],
	[0.75, 0.42],
] as const;

function hallObjectLimit(cells: number) {
	if (cells >= 275) return 13;
	if (cells >= 200) return 11;
	if (cells >= 92) return 9;
	return 5;
}

function hallObjectSize(kind: AssetId) {
	if (kind === "hearth") return 2.6;
	if (kind === "dining") return 2.35;
	return 1.95;
}

/** A distância orienta a escolha das mesas. Toda posição ainda precisa
 * passar pela verificação de área livre e de acesso às portas. */
function hallDistance(room: Room, cell: Cell, index: number) {
	const [across, along] = hallSeats[index % hallSeats.length];
	return Math.hypot(
		cell.col - room.left - (room.right - room.left) * across,
		cell.row - room.top - (room.bottom - room.top) * along,
	);
}

export function furnishStudioRoom(
	map: StudioMap,
	room: Room,
	theme: RoomFurnishing,
	seed: number,
	density: RoomFurnishingDensity = "full",
) {
	const random = harborRandom(seed);
	const prefix = furnishingPrefix(room);
	const spacious = room.cells.length >= 25 && density === "full";
	const props: StudioMap["props"] = [];
	const effects: StudioMap["effects"] = [];
	const occupied = new Set(
		map.props
			.filter(
				({ layer, point, size }) =>
					layer === "objects" &&
					Number.isFinite(point.x) &&
					Number.isFinite(point.y) &&
					Number.isFinite(size) &&
					size > 0,
			)
			.flatMap(({ point, size }) =>
				footprint(
					{ x: point.x * map.width, y: point.y * map.height },
					Math.min(size * 0.5, Math.max(map.width, map.height)),
				),
			),
	);
	const reserved = new Set([...room.entrances, keyOf(tileAt(map.token, map))]);
	for (const door of map.doors ?? [])
		reserved.add(keyOf(tileAt(door.point, map)));
	for (const point of map.generatedEncounter?.enemyPoints ?? [])
		reserved.add(keyOf(tileAt(point, map)));
	const anchor =
		room.cells.find(
			(cell) => room.entrances.has(keyOf(cell)) && !occupied.has(keyOf(cell)),
		) ?? room.cells.find((cell) => !occupied.has(keyOf(cell)));
	if (anchor) reserved.add(keyOf(anchor));
	const open = anchor ? walk(room, occupied, anchor) : new Set<string>();
	const edges = [...room.edges]
		.sort(
			(a, b) =>
				a.cell.row - b.cell.row || a.cell.col - b.cell.col || a.side - b.side,
		)
		.map((edge) => ({ ...edge, score: random() }))
		.sort((a, b) => a.score - b.score);
	const pointOf = ({ x, y }: FloorPoint) => ({
		x: x / map.width,
		y: y / map.height,
	});

	const furnishingLimit =
		theme === "innHall" ? hallObjectLimit(room.cells.length) : Infinity;
	const broadHall = theme === "innHall" && spacious && furnishingLimit > 5;
	const hearthScore = ({ cell }: (typeof edges)[number]) =>
		cell.row + Math.abs(cell.col - (room.right + room.left) / 2);
	let seat = 0;
	const sanctum = theme === "cryptSanctum";
	const entrance = sanctum ? sanctumEntrance(map, room) : undefined;
	function altarPositionScore({ cell, side }: (typeof edges)[number]) {
		if (!entrance) return 0;
		const outward = directions[entrance.side];
		const dx = cell.col - entrance.cell.col;
		const dy = cell.row - entrance.cell.row;
		const across = -dx * outward.col - dy * outward.row;
		const lateral = Math.abs(dx * outward.row - dy * outward.col);
		return lateral * 2 - across - (side === (entrance.side + 2) % 4 ? 8 : 0);
	}

	const linkedObjects = linkedFurnishingIds(map);
	const propsById = new Map(map.props.map((prop) => [prop.id, prop]));
	for (const [index, kind] of ROOM_FURNISHINGS[theme].assets.entries()) {
		const slotId = `${prefix}-object-${index}`;
		const existing = propsById.get(slotId);
		const id =
			existing && existing.asset !== kind && linkedObjects.has(slotId)
				? `${slotId}-replacement`
				: slotId;
		if (!anchor || propsById.has(id)) continue;
		if (index >= furnishingLimit || (index >= 2 && !spacious)) break;
		const asset = ASSETS.find(({ id: candidate }) => candidate === kind);
		if (!asset) continue;
		const standardSize =
			room.cells.length < 16 ? 1.2 : index === 0 ? 1.8 : 1.55;
		const size = Math.min(
			asset.size,
			broadHall ? hallObjectSize(kind) : standardSize,
		);
		const freestanding =
			kind === "table" || kind === "anvil" || kind === "dining";
		const altar =
			kind === "crypt-bell" &&
			[...props, ...map.props].find(
				({ asset, point }) =>
					asset === "altar" && room.inside.has(keyOf(tileAt(point, map))),
			);
		const altarEdgeScore = ({ cell, side }: (typeof edges)[number]) =>
			altar
				? Math.hypot(
						cell.col + 0.5 - altar.point.x * map.width,
						cell.row + 0.5 - altar.point.y * map.height,
					) + (((side + 1) * 90) % 360 === altar.angle ? 0 : 2)
				: 0;
		const candidates = freestanding
			? room.cells
					.filter((cell) =>
						directions.every((direction) =>
							room.inside.has(keyOf(shift(cell, direction))),
						),
					)
					.map((cell) => ({
						cell,
						side: Math.floor(random() * directions.length),
						order:
							random() +
							(broadHall ? hallDistance(room, cell, seat) * 0.95 : 0),
					}))
					.sort((first, second) => first.order - second.order)
			: broadHall && kind === "hearth"
				? [...edges].sort((a, b) => hearthScore(a) - hearthScore(b))
				: altar
					? [...edges].sort((a, b) => altarEdgeScore(a) - altarEdgeScore(b))
					: sanctum && kind === "altar" && entrance
						? [...edges].sort(
								(a, b) => altarPositionScore(a) - altarPositionScore(b),
							)
						: edges;

		if (freestanding) seat++;
		for (const { cell, side } of candidates) {
			const direction = directions[side];
			const offset = freestanding ? 0 : Math.max(0, size / 2 - 0.48);
			const point = {
				x: cell.col + 0.5 - direction.col * offset,
				y: cell.row + 0.5 - direction.row * offset,
			};
			const cover = footprint(point, size / 2);
			if (
				cover.some(
					(key) =>
						!room.inside.has(key) || reserved.has(key) || occupied.has(key),
				)
			)
				continue;
			const blocked = new Set([...occupied, ...cover]);
			const accessible = walk(room, blocked, anchor);
			if ([...open].some((key) => !blocked.has(key) && !accessible.has(key)))
				continue;
			for (const key of cover) occupied.add(key);
			props.push({
				id,
				name: asset.name,
				asset: kind,
				point: pointOf(point),
				size,
				angle: ((side + 1) * 90) % 360,
				layer: "objects",
				audience: "everyone",
				visible: true,
			});
			break;
		}
	}

	const lamps = map.effects
		.filter(({ kind }) => kind === "lantern")
		.flatMap(({ points }) => points);
	const lightCandidates = edges
		.filter(({ cell }) => !room.entrances.has(keyOf(cell)))
		.map((edge) => ({
			...edge,
			position: wallLightPoint(edge.cell, edge.wall),
		}));
	const entrances = room.cells.filter((cell) =>
		room.entrances.has(keyOf(cell)),
	);
	const preferredEntrances = entrance ? [entrance.cell] : entrances;
	const reference = preferredEntrances.length
		? preferredEntrances.map(({ col, row }) => ({ x: col + 0.5, y: row + 0.5 }))
		: [
				{
					x: (room.left + room.right + 1) / 2,
					y: (room.top + room.bottom + 1) / 2,
				},
			];
	const focalAltar = sanctum
		? [...props, ...map.props].find(
				({ asset, point }) =>
					asset === "altar" && room.inside.has(keyOf(tileAt(point, map))),
			)
		: undefined;
	const lampCount = broadHall
		? Math.min(8, Math.ceil(room.cells.length / 48))
		: spacious
			? 2
			: 1;
	let firstLamp: (typeof lightCandidates)[number] | undefined;
	for (let index = 0; index < lampCount; index++) {
		const id = `${prefix}-light-${index}`;
		if (map.effects.some((effect) => effect.id === id)) break;
		let best: (typeof lightCandidates)[number] | undefined;
		let bestScore = -Infinity;
		for (const candidate of lightCandidates) {
			const { position, side, cell } = candidate;
			if (index < 2 && side === firstLamp?.side) continue;
			if (
				lamps.some(
					(lamp) =>
						Math.hypot(
							lamp.x * map.width - position.x,
							lamp.y * map.height - position.y,
						) < 2.6,
				)
			)
				continue;
			const distance = ({ x, y }: FloorPoint) =>
				Math.hypot(x - position.x, y - position.y);
			let score: number;
			if (index >= 2) {
				// Preencha o trecho menos iluminado entre as arandelas já colocadas.
				score = Math.min(
					...lamps.map((lamp) =>
						distance({ x: lamp.x * map.width, y: lamp.y * map.height }),
					),
				);
			} else if ((firstLamp || !spacious) && focalAltar) {
				score = -distance({
					x: focalAltar.point.x * map.width,
					y: focalAltar.point.y * map.height,
				});
			} else if (firstLamp) {
				score =
					distance(firstLamp.position) +
					((side + 2) % 4 === firstLamp.side ? 1 : 0);
			} else score = -Math.min(...reference.map(distance));
			if (occupied.has(keyOf(cell))) score -= 0.75;
			if (score > bestScore) {
				best = candidate;
				bestScore = score;
			}
		}
		if (!best) break;
		const point = pointOf(best.position);
		effects.push({
			id,
			kind: "lantern",
			name: EFFECTS.lantern.label,
			points: [point],
			layer: "objects",
			audience: "everyone",
			visible: true,
			intensity: 54,
			speed: 42,
		});
		lamps.push(point);
		firstLamp ??= best;
	}

	return { props, effects };
}

export function roomFurnishingPreview(map: StudioMap, room: Room): StudioMap {
	const left = Math.max(0, room.left - 1);
	const top = Math.max(0, room.top - 1);
	const width = Math.min(map.width - left, room.right - left + 2);
	const height = Math.min(map.height - top, room.bottom - top + 2);
	const tiles: Tiles = {};
	for (let row = 0; row < height; row++) {
		for (let col = 0; col < width; col++) {
			const tile = map.tiles[`${col + left},${row + top}`];
			if (tile) tiles[`${col},${row}`] = tile;
		}
	}
	const project = (point: FloorPoint) => ({
		x: (point.x * map.width - left) / width,
		y: (point.y * map.height - top) / height,
	});
	const inside = (point: FloorPoint) =>
		point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
	return {
		...map,
		width,
		height,
		tiles,
		background: undefined,
		finish:
			!map.background && map.layers.ground && map.finish?.style === "crypt"
				? map.finish
				: undefined,
		roomLabels: labelsForStudioRoom(map, room).map((label) => ({
			...label,
			point: project(label.point),
		})),
		grid: false,
		layers: { ground: true, objects: true, overhead: map.layers.overhead },
		props: map.props
			.map((item) => ({ ...item, point: project(item.point) }))
			.filter(({ point }) => inside(point)),
		effects: map.effects
			.filter(({ kind }) => kind === "lantern")
			.map((item) => ({ ...item, points: item.points.map(project) }))
			.filter(({ points }) => points.length === 1 && inside(points[0])),
	};
}
