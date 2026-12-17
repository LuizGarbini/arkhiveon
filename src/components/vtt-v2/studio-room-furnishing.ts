import { harborRandom } from "./harbor-layout";
import { EFFECTS } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { FloorChoice } from "./studio-floor-inlays";
import {
	closedFurnishingSlots,
	furnishingPrefix,
	furnishingSlot,
	furnishingSlotId,
	isGeneratedFurnishing,
	isInStudioRoom,
	linkedFurnishingIds,
} from "./studio-furnishing-slots";
import {
	type Cell,
	isStudioRoomFloor,
	type StudioMap,
	type Tiles,
	tileAt,
} from "./studio-model";
import {
	directions,
	type FloorPoint,
	footprint,
	keyOf,
	propReach,
	type StudioRoom as Room,
	shift,
	walk,
} from "./studio-room-space";
import {
	coverOf,
	furnishThemedRoom,
	isThemedFurnishing,
	lavaCells,
	THEMED_FURNISHINGS,
	type ThemedFurnishing,
	themedSlots,
	wallOffset,
} from "./studio-themed-furnishing";

export { findStudioRoom, findStudioSpace } from "./studio-room-space";

export const CLASSIC_FURNISHINGS = {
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
export type ClassicFurnishing = keyof typeof CLASSIC_FURNISHINGS;
export type RoomFurnishing = ClassicFurnishing | ThemedFurnishing;
export type RoomFurnishingDensity = "essential" | "full" | "rich";

export const ROOM_FURNISHINGS: Readonly<
	Record<
		RoomFurnishing,
		{ label: string; setting?: "temple" | "cave" | "forge" | "fort" }
	>
> = { ...CLASSIC_FURNISHINGS, ...THEMED_FURNISHINGS };

/** O que entra depois da lista da sala quando a mobília é rica. */
const RICH_FURNISHINGS: Record<ClassicFurnishing, readonly AssetId[]> = {
	crypt: ["sarcophagus", "holy-basin", "rocks"],
	cryptVestibule: ["rocks", "chest"],
	cryptSanctum: ["pillar", "holy-basin", "chest"],
	ossuary: ["sarcophagus", "rocks", "chest"],
	guard: ["table", "weapon-rack", "barrels"],
	barracks: ["bed", "barrels", "table"],
	command: ["bookcase", "weapon-rack", "barrels"],
	vault: ["chest", "weapon-rack", "chest"],
	homeParlor: ["table", "bookcase", "barrels"],
	homeBedroom: ["bookcase", "workbench"],
	homeKitchen: ["bookcase", "barrels"],
	innHall: ["barrels", "bookcase", "chest", "workbench"],
	innBedroom: ["workbench", "barrels"],
	innPantry: ["barrels", "bookcase", "chest"],
	library: ["bookcase", "spell-lectern", "bookcase"],
	arcaneLab: ["bookcase", "workbench", "chest"],
	chapel: ["pew", "spell-lectern", "pillar"],
	smithy: ["chest", "barrels", "weapon-rack"],
};

function furnishingAssets(theme: RoomFurnishing): readonly AssetId[] {
	return isThemedFurnishing(theme)
		? themedSlots(theme).map(({ asset }) => asset)
		: CLASSIC_FURNISHINGS[theme].assets;
}

/** A função guardada no nome da sala, seja de sala comum ou de câmara. */
export function labelFurnishing(
	label: NonNullable<StudioMap["roomLabels"]>[number] | undefined,
): RoomFurnishing | undefined {
	const theme = label?.chamber ?? label?.purpose;
	return theme && Object.hasOwn(ROOM_FURNISHINGS, theme) ? theme : undefined;
}

function labelPurpose(theme: RoomFurnishing | undefined) {
	if (!theme) return {};
	return isThemedFurnishing(theme) ? { chamber: theme } : { purpose: theme };
}

export function keepStudioFurnishing<
	T extends { id: string; preserveFurnishing?: true },
>(item: T): T {
	return isGeneratedFurnishing(item.id) && !item.preserveFurnishing
		? { ...item, preserveFurnishing: true }
		: item;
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

function wallLightPoint(cell: Cell, wall: Cell): FloorPoint {
	return {
		x: (cell.col + wall.col) / 2 + 0.5,
		y: (cell.row + wall.row) / 2 + 0.5,
	};
}

// `makeProp` e `makeEffect` dão um UUID ao que a pessoa coloca. As peças fixas
// das plantas, como a escada e o tapete da entrada, têm ids com nome.
const placedByHand = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function furnishingOrigin({
	id,
	preserveFurnishing,
}: {
	id: string;
	preserveFurnishing?: true;
}) {
	if (preserveFurnishing || placedByHand.test(id)) return "manual";
	return isGeneratedFurnishing(id) ? "generated" : "fixed";
}

/** Separa os móveis e as arandelas da sala entre os que o gerador criou e os
 * que a pessoa colocou ou ajustou. Peças fixas da planta e objetos ligados a
 * pistas ou passagens ficam fora das duas listas, porque nunca são trocados. */
export function studioRoomFurnishings(map: StudioMap, room: Room) {
	const linkedObjects = linkedFurnishingIds(map);
	const lightAnchors = new Set(
		room.edges.map(({ cell, wall }) => {
			const { x, y } = wallLightPoint(cell, wall);
			return keyOf({ col: x * 2, row: y * 2 });
		}),
	);
	const onWall = ({ x, y }: FloorPoint) =>
		lightAnchors.has(
			keyOf({
				col: Number((x * map.width * 2).toFixed(8)),
				row: Number((y * map.height * 2).toFixed(8)),
			}),
		);
	const props = map.props.filter(
		({ id, layer, point }) =>
			layer === "objects" &&
			!linkedObjects.has(id) &&
			isInStudioRoom(map, room, point),
	);
	const effects = map.effects.filter(
		({ kind, layer, points }) =>
			kind === "lantern" &&
			layer === "objects" &&
			points.length === 1 &&
			(isInStudioRoom(map, room, points[0]) || onWall(points[0])),
	);
	const from = (origin: ReturnType<typeof furnishingOrigin>) => ({
		props: props.filter((item) => furnishingOrigin(item) === origin),
		effects: effects.filter((item) => furnishingOrigin(item) === origin),
	});
	return { generated: from("generated"), manual: from("manual") };
}

export function withoutStudioRoomFurnishing(
	map: StudioMap,
	room: Room,
	replaceManual = false,
) {
	const { generated, manual } = studioRoomFurnishings(map, room);
	const props = new Set(generated.props);
	const effects = new Set(generated.effects);
	if (replaceManual) {
		for (const item of manual.props) props.add(item);
		for (const item of manual.effects) effects.add(item);
	}
	return props.size + effects.size === 0
		? map
		: {
				...map,
				props: map.props.filter((item) => !props.has(item)),
				effects: map.effects.filter((item) => !effects.has(item)),
			};
}

export function studioRoomLabel(
	map: Pick<StudioMap, "width" | "height">,
	{ col, row }: Cell,
	theme: RoomFurnishing,
	name: string = ROOM_FURNISHINGS[theme].label,
) {
	return {
		name,
		...labelPurpose(theme),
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
		(!purpose || labelFurnishing(labels[0]) === purpose)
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
			...labelPurpose(purpose ?? labelFurnishing(labels[0])),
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

// Cabe inteira em uma casa.
const REQUIRED_COMPACT_SIZE = 0.95;

export function furnishStudioRoom(
	map: StudioMap,
	room: Room,
	theme: RoomFurnishing,
	seed: number,
	density: RoomFurnishingDensity = "full",
	rearranging?: { keepFree: readonly Cell[] },
	required?: AssetId,
) {
	const random = harborRandom(seed);
	const prefix = furnishingPrefix(room);
	const spacious = room.cells.length >= 25 && density !== "essential";
	const lava = lavaCells(map, room);
	const props: StudioMap["props"] = [];
	const effects: StudioMap["effects"] = [];
	const occupied = new Set(lava);
	for (const key of map.props
		.filter(
			({ layer, point, size }) =>
				layer === "objects" &&
				Number.isFinite(point.x) &&
				Number.isFinite(point.y) &&
				Number.isFinite(size) &&
				size > 0,
		)
		.flatMap((prop) =>
			footprint(
				{ x: prop.point.x * map.width, y: prop.point.y * map.height },
				Math.min(propReach(prop), Math.max(map.width, map.height)),
			),
		))
		occupied.add(key);
	const reserved = new Set([
		...room.entrances,
		keyOf(tileAt(map.token, map)),
		...(rearranging?.keepFree ?? []).map(keyOf),
	]);
	for (const door of map.doors ?? [])
		reserved.add(keyOf(tileAt(door.point, map)));
	for (const point of map.generatedEncounter?.enemyPoints ?? [])
		reserved.add(keyOf(tileAt(point, map)));
	const anchor =
		room.cells.find(
			(cell) => room.entrances.has(keyOf(cell)) && !occupied.has(keyOf(cell)),
		) ?? room.cells.find((cell) => !occupied.has(keyOf(cell)));
	if (anchor) reserved.add(keyOf(anchor));
	// Peças mantidas podem dividir a sala. Cada trecho livre continua inteiro.
	const areas: Set<string>[] = [];
	for (const cell of room.cells) {
		const key = keyOf(cell);
		if (!occupied.has(key) && !areas.some((area) => area.has(key)))
			areas.push(walk(room, occupied, cell));
	}
	const splitsFloor = (blocked: ReadonlySet<string>) =>
		areas.some((area) => {
			const free = room.cells.filter((cell) => {
				const key = keyOf(cell);
				return area.has(key) && !blocked.has(key);
			});
			return free.length > 0 && walk(room, blocked, free[0]).size < free.length;
		});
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
	// O santuário tem um lugar ideal para o altar e o sino. Ao rearrumar, os
	// outros bons lugares também entram, ou a sala sairia sempre igual.
	function byScore(
		score: (edge: (typeof edges)[number]) => number,
		looseness: number,
	) {
		if (!rearranging) return [...edges].sort((a, b) => score(a) - score(b));
		return edges
			.map((edge) => ({ edge, order: score(edge) + random() * looseness }))
			.sort((a, b) => a.order - b.order)
			.map(({ edge }) => edge);
	}

	const classic: readonly AssetId[] = isThemedFurnishing(theme)
		? []
		: CLASSIC_FURNISHINGS[theme].assets;
	const extras =
		isThemedFurnishing(theme) || density !== "rich" || !spacious
			? []
			: RICH_FURNISHINGS[theme];
	const listed = [...classic, ...extras];
	const inUse = (index: number) =>
		index >= classic.length ||
		(index < furnishingLimit && (index < 2 || spacious));
	const closed = closedFurnishingSlots(map, room, "object", listed, inUse);
	if (isThemedFurnishing(theme))
		props.push(
			...furnishThemedRoom(map, room, theme, {
				seed,
				density,
				reserved,
				wet: lava,
				rearranging: rearranging !== undefined,
			}),
		);
	for (const [index, kind] of listed.entries()) {
		const id = furnishingSlotId(map, room, index, kind);
		if (!anchor || !id || !inUse(index) || closed.has(index)) continue;
		const asset = ASSETS.find(({ id: candidate }) => candidate === kind);
		if (!asset) continue;
		const standardSize =
			room.cells.length < 16 ? 1.2 : index === 0 ? 1.8 : 1.55;
		// Os extras da sala rica são menores e tomam só as casas do contorno.
		const extra = index >= classic.length;
		const size = Math.min(
			asset.size,
			extra ? 1.35 : broadHall ? hallObjectSize(kind) : standardSize,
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
					? byScore(altarEdgeScore, 4)
					: sanctum && kind === "altar" && entrance
						? byScore(altarPositionScore, 12)
						: edges;

		if (freestanding) seat++;
		for (const { cell, side } of candidates) {
			const direction = directions[side];
			const offset = freestanding
				? 0
				: extra
					? wallOffset(kind, size, side)
					: Math.max(0, size / 2 - 0.48);
			const point = {
				x: cell.col + 0.5 - direction.col * offset,
				y: cell.row + 0.5 - direction.row * offset,
			};
			const angle = ((side + 1) * 90) % 360;
			const cover = extra
				? coverOf(kind, { point, angle }, size)
				: footprint(point, size / 2);
			if (
				cover.some(
					(key) =>
						!room.inside.has(key) || reserved.has(key) || occupied.has(key),
				)
			)
				continue;
			const blocked = new Set([...occupied, ...cover]);
			if (splitsFloor(blocked)) continue;
			for (const key of cover) occupied.add(key);
			props.push({
				id,
				name: asset.name,
				asset: kind,
				point: pointOf(point),
				size,
				angle,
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
	const lampCount =
		broadHall || (isThemedFurnishing(theme) && room.cells.length > 70)
			? Math.min(8, Math.ceil(room.cells.length / 48))
			: spacious
				? 2
				: 1;
	let firstLamp: (typeof lightCandidates)[number] | undefined;
	const unlit = closedFurnishingSlots(
		map,
		room,
		"light",
		Array.from({ length: lampCount }, () => "lantern" as const),
	);
	for (let index = 0; index < lampCount; index++) {
		const id = `${prefix}-light-${index}`;
		const existing = map.effects.find((effect) => effect.id === id);
		if (existing) {
			// Uma arandela mantida conta como a deste lugar; as outras seguem dela.
			firstLamp ??= lightCandidates.find(
				({ position }) =>
					Math.hypot(
						existing.points[0].x * map.width - position.x,
						existing.points[0].y * map.height - position.y,
					) < 0.01,
			);
			continue;
		}
		if (unlit.has(index)) continue;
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

	// A peça que guarda uma pista não pode faltar. Sem lugar para o tamanho
	// normal, ela entra menor e depois das luzes:
	// o resto da sala fica como estava.
	const missing = ASSETS.find(
		({ id }) =>
			id === required && !props.some(({ asset }) => asset === required),
	);
	if (missing) {
		const spot = edges.find(({ cell }) => {
			const key = keyOf(cell);
			return (
				!reserved.has(key) &&
				!occupied.has(key) &&
				!splitsFloor(new Set([...occupied, key]))
			);
		});
		const id = furnishingSlotId(
			map,
			room,
			listed.indexOf(missing.id),
			missing.id,
		);
		if (spot && id) {
			occupied.add(keyOf(spot.cell));
			props.push({
				id,
				name: missing.name,
				asset: missing.id,
				point: pointOf({ x: spot.cell.col + 0.5, y: spot.cell.row + 0.5 }),
				size: REQUIRED_COMPACT_SIZE,
				angle: ((spot.side + 1) * 90) % 360,
				layer: "objects",
				audience: "everyone",
				visible: true,
			});
		}
	}

	return { props, effects };
}

export type RoomArrangement = {
	theme: RoomFurnishing;
	variation: number;
	density?: RoomFurnishingDensity;
	/** Troca também o que a pessoa colocou ou ajustou na sala. */
	replaceManual?: boolean;
};

function arrangementSeed(map: StudioMap, room: Room, variation: number) {
	const place = [room.left, room.top, room.right, room.bottom].reduce(
		(seed, value) => Math.imul(seed ^ value, 0x01000193),
		(map.finish?.seed ?? 0) ^ 0x811c9dc5,
	);
	return (place + Math.imul(variation, 0x9e3779b9)) >>> 0;
}

/** Os dois lados de cada escada e a chegada marcada pela pessoa. */
function arrivalCells(map: StudioMap) {
	const cells = map.entryPoint ? [tileAt(map.entryPoint, map)] : [];
	for (const { asset, point, size, angle } of map.props) {
		if (asset !== "stone-stair") continue;
		const radians = (angle * Math.PI) / 180;
		for (const end of [-1, 1])
			for (const side of [-0.25, 0.25]) {
				const along = end * (size / 2 + 0.5);
				const across = side * size;
				cells.push({
					col: Math.floor(
						point.x * map.width +
							across * Math.cos(radians) -
							along * Math.sin(radians),
					),
					row: Math.floor(
						point.y * map.height +
							across * Math.sin(radians) +
							along * Math.cos(radians),
					),
				});
			}
	}
	return cells;
}

/** Os itens novos entram onde estava o primeiro trocado, para não mudar a
 * ordem de desenho do resto do mapa. */
function swapItems<T>(
	before: readonly T[],
	kept: readonly T[],
	added: readonly T[],
) {
	const first = before.findIndex((item, index) => item !== kept[index]);
	const at = first < 0 ? kept.length : first;
	return [...kept.slice(0, at), ...added, ...kept.slice(at)];
}

/** Refaz a arrumação de uma sala. O mesmo mapa, a mesma variação e as mesmas
 * opções dão sempre o mesmo resultado. Nada fora da sala muda. */
export function rearrangeStudioRoom(
	map: StudioMap,
	room: Room,
	{
		theme,
		variation,
		density = "full",
		replaceManual = false,
	}: RoomArrangement,
): StudioMap {
	const base = withoutStudioRoomFurnishing(map, room, replaceManual);
	const { props, effects } = furnishStudioRoom(
		base,
		room,
		theme,
		arrangementSeed(map, room, variation),
		density,
		{ keepFree: arrivalCells(base) },
	);
	// O gerador regula a luz de cada sala; a arrumação nova mantém esse ajuste.
	const lamp = studioRoomFurnishings(map, room).generated.effects[0];
	return {
		...map,
		props: swapItems(map.props, base.props, props),
		effects: swapItems(
			map.effects,
			base.effects,
			effects.map((effect) => ({
				...effect,
				intensity: lamp?.intensity ?? effect.intensity,
				speed: lamp?.speed ?? effect.speed,
			})),
		),
		layers: map.layers.objects ? map.layers : { ...map.layers, objects: true },
	};
}

const ARRANGEMENT_ATTEMPTS = 12;

const arrangementShape = ({ props }: StudioMap) =>
	JSON.stringify(
		props.map(({ asset, point, size, angle }) => [asset, point, size, angle]),
	);

/** Procura a próxima variação que muda os móveis de verdade em relação ao mapa
 * e à arrumação já mostrada. Entre as tentativas, prefere a que não perde
 * móveis. Devolve `null` quando nenhuma serve. */
export function nextStudioRoomVariation(
	map: StudioMap,
	room: Room,
	options: Omit<RoomArrangement, "variation">,
	after = 0,
) {
	const seen = new Set([arrangementShape(map)]);
	if (after > 0)
		seen.add(
			arrangementShape(
				rearrangeStudioRoom(map, room, { ...options, variation: after }),
			),
		);
	const emptied = withoutStudioRoomFurnishing(map, room, options.replaceManual)
		.props.length;
	let best: { variation: number; objects: number } | null = null;
	for (let step = 1; step <= ARRANGEMENT_ATTEMPTS; step++) {
		const variation = after + step;
		const next = rearrangeStudioRoom(map, room, { ...options, variation });
		const objects = next.props.length - emptied;
		if (objects === 0 || seen.has(arrangementShape(next))) continue;
		if (next.props.length >= map.props.length) return variation;
		if (!best || objects > best.objects) best = { variation, objects };
	}
	return best?.variation ?? null;
}

/** Reconhece a função e a quantidade de móveis pelos ids gerados. Serve aos
 * mapas sem nome de sala e aos que foram mobiliados só com o essencial. */
export function detectRoomFurnishing(map: StudioMap, room: Room) {
	const { generated, manual } = studioRoomFurnishings(map, room);
	const found = [...generated.props, ...manual.props].filter(({ id }) =>
		isGeneratedFurnishing(id),
	);
	const lights = [...generated.effects, ...manual.effects].filter(({ id }) =>
		isGeneratedFurnishing(id),
	);
	const slots = found.map(({ id, asset }) => ({
		index: furnishingSlot(id, "object"),
		asset,
	}));
	// Peças de ids antigos não dizem o lugar: vale quantas a lista explica.
	const unnumbered = slots.some(({ index }) => index === undefined);
	const old = [...found, ...lights].find(({ id }) =>
		/^(temple|cavern|volcano)-/.test(id),
	)?.id;
	const setting = old?.startsWith("temple")
		? "temple"
		: old?.startsWith("cavern")
			? "cave"
			: old
				? "forge"
				: undefined;
	// O nome dado pelo gerador ou pela pessoa vale mais do que o palpite.
	const named = labelFurnishing(labelsForStudioRoom(map, room)[0]);
	let theme = named;
	let matches = named ? Number.POSITIVE_INFINITY : 0;
	for (const key of Object.keys(ROOM_FURNISHINGS) as RoomFurnishing[]) {
		if (setting && ROOM_FURNISHINGS[key].setting !== setting) continue;
		const assets = furnishingAssets(key);
		const left = [...assets];
		let score = 0;
		for (const { index, asset } of slots) {
			const at = unnumbered ? left.indexOf(asset) : (index ?? -1);
			if (at < 0 || left[at] !== asset) continue;
			// O primeiro móvel da lista é o que dá nome à sala.
			score += unnumbered && at === 0 ? 1.5 : 1;
			if (unnumbered) left.splice(at, 1);
		}
		// No empate, vale a função que pede menos móveis além dos que estão lá.
		const simpler = theme && assets.length < furnishingAssets(theme).length;
		if (score > matches || (score > 0 && score === matches && simpler)) {
			theme = key;
			matches = score;
		}
	}
	if (!theme && setting)
		theme =
			setting === "temple"
				? "templeChapel"
				: setting === "cave"
					? "caveGrotto"
					: room.cells.length > 120
						? "forgeHall"
						: "forgeGate";
	const numbered = slots.flatMap(({ index }) =>
		index === undefined ? [] : [index],
	);
	// Uma sala completa e apertada também pode ter só dois móveis, mas recebe
	// a segunda arandela.
	const secondLamp = lights.some(
		({ id }) => (furnishingSlot(id, "light") ?? 0) > 0,
	);
	let density: RoomFurnishingDensity = "full";
	if (theme && numbered.length > 0) {
		if (isThemedFurnishing(theme)) {
			const listed = themedSlots(theme);
			const level = Math.max(
				...numbered.map((index) => listed[index]?.from ?? 0),
			);
			density = level === 2 ? "rich" : level === 1 ? "full" : "essential";
		} else if (
			numbered.some((index) => index >= furnishingAssets(theme).length)
		)
			density = "rich";
		else if (!secondLamp && numbered.every((index) => index < 2))
			density = "essential";
	}
	return { generated: found.length + lights.length > 0, theme, density };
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
