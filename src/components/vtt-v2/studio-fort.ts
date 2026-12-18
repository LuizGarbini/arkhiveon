import { harborRandom } from "./harbor-layout";
import { EFFECTS } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { DungeonRoomCount } from "./studio-dungeon";
import {
	furnishingDensity,
	furnishPlannedRooms,
	type StudioGeneratorOptions,
} from "./studio-generator-options";
import {
	type Cell,
	defaultLayers,
	type StudioMap,
	type Tiles,
} from "./studio-model";
import {
	findStudioRoom,
	furnishStudioRoom,
	type RoomFurnishing,
	studioRoomLabel,
} from "./studio-room-furnishing";

export function createFortDraft(
	count: DungeonRoomCount,
	seed: number,
	{ density, architecture }: StudioGeneratorOptions = {},
): StudioMap {
	const random = harborRandom(seed);
	const left = 2;
	const wing = 7 + Math.floor(random() * 3);
	const leftCourt = left + wing;
	const rightCourt = leftCourt + 14 + 2 * Math.floor(random() * 3);
	const right = rightCourt + wing;
	const axis = (leftCourt + rightCourt) / 2;
	const north = 3;
	const roomSpan = 6 + Math.floor(random() * 2);
	const roomsPerSide = count / 2;
	const south = north + roomSpan * roomsPerSide;
	const courtMiddle = (north + south) / 2;
	const width = right + 3;
	const height = south + 4;
	const tiles: Tiles = {};
	const point = (col: number, row: number) => ({
		x: (col + 0.5) / width,
		y: (row + 0.5) / height,
	});
	const map: StudioMap = {
		id: "fort-preview",
		name: "Fortim das Duas Portas",
		width,
		height,
		tiles,
		props: [],
		effects: [],
		finish: { style: "harbor", seed },
		layers: defaultLayers,
		grid: true,
		token: point(axis, south + 2),
	};

	for (let row = north; row <= south; row++) {
		for (let col = left; col <= right; col++) {
			const wingRoom = col < leftCourt || col > rightCourt;
			const perimeter =
				col === left || col === right || row === north || row === south;
			const separator = wingRoom && (row - north) % roomSpan === 0;
			const paved =
				!wingRoom &&
				(Math.abs(col - axis) <= 2 || Math.abs(row - courtMiddle) <= 2);
			tiles[`${col},${row}`] =
				perimeter || separator || col === leftCourt || col === rightCourt
					? "wall"
					: paved
						? "pavers"
						: "floor";
		}
	}

	for (const [gate, outward] of [
		[north, -1],
		[south, 1],
	] as const) {
		tiles[`${axis},${gate}`] = "door";
		for (let step = 1; step <= 2; step++)
			for (let col = axis - 2; col <= axis + 2; col++)
				tiles[`${col},${gate + outward * step}`] = "pavers";
	}

	const guardSide = random() < 0.5 ? -1 : 1;
	const rooms: { center: Cell; purpose: RoomFurnishing }[] = [];
	for (const side of [-1, 1]) {
		const inner = side === -1 ? leftCourt : rightCourt;
		const outer = side === -1 ? left : right;
		const column = Math.floor((inner + outer) / 2);
		for (let index = 0; index < roomsPerSide; index++) {
			const top = north + index * roomSpan;
			const row = top + 2 + Math.floor(random() * 2);
			tiles[`${inner},${row}`] = "door";
			tiles[`${outer},${top + roomSpan - 2}`] = "window";
			// As duas últimas salas têm uma saída pelo pátio e outra entre elas.
			if (index === roomsPerSide - 1) tiles[`${column},${top}`] = "door";
			const purpose =
				side === guardSide
					? index === roomsPerSide - 1
						? "guard"
						: index === 0
							? "vault"
							: "innBedroom"
					: index === 0
						? "library"
						: index === roomsPerSide - 1
							? "smithy"
							: "innPantry";
			rooms.push({ center: { col: column, row }, purpose });
		}
	}

	if (architecture) {
		// Cada quina ganha um baluarte de cinco casas, aberto para a sala dela.
		for (const side of [-1, 1])
			for (const end of [-1, 1]) {
				const col = side === -1 ? left + 1 : right - 1;
				const row = end === -1 ? north + 1 : south - 1;
				const bastion: Cell[] = [];
				for (let dy = -2; dy <= 2; dy++)
					for (let dx = -2; dx <= 2; dx++)
						if (dx * side + dy * end < 4)
							bastion.push({ col: col + dx, row: row + dy });
				for (const cell of bastion) tiles[`${cell.col},${cell.row}`] = "floor";
				for (const cell of bastion)
					for (let dy = -1; dy <= 1; dy++)
						for (let dx = -1; dx <= 1; dx++)
							tiles[`${cell.col + dx},${cell.row + dy}`] ??= "wall";
				// A janela ao lado do baluarte daria para a parede dele.
				const window = `${side === -1 ? left : right},${north + roomSpan - 2}`;
				if (end === -1 && tiles[window] === "window") tiles[window] = "wall";
			}
		// Uma arcada acompanha as alas, livre na frente de cada porta.
		for (const side of [-1, 1]) {
			const wall = side === -1 ? leftCourt : rightCourt;
			const col = wall - side * 2;
			for (let row = north + 2; row <= south - 2; row += 3)
				if (
					[-1, 0, 1].every((dy) => tiles[`${wall},${row + dy}`] !== "door") &&
					Math.abs(row - courtMiddle) > 2
				)
					tiles[`${col},${row}`] = "wall";
		}
	}

	map.roomLabels = [];
	for (const [index, { center, purpose }] of rooms.entries()) {
		const room = findStudioRoom(map, center);
		if (!room) continue;
		map.roomLabels.push(studioRoomLabel(map, center, purpose));
		const furnishing = furnishStudioRoom(
			map,
			room,
			purpose,
			seed + index * 977,
			furnishingDensity(density),
		);
		map.props.push(...furnishing.props);
		map.effects.push(...furnishing.effects);
	}

	function place(assetId: AssetId, col: number, row: number, size: number) {
		const asset = ASSETS.find(({ id }) => id === assetId);
		if (!asset) return;
		map.props.push({
			id: `fort-courtyard-${map.props.length}`,
			asset: asset.id,
			name: asset.name,
			point: point(col, row),
			size,
			angle: 0,
			layer: "objects",
			visible: true,
			audience: "everyone",
		});
	}

	place("holy-basin", axis, courtMiddle, 3.15);
	for (const side of [-1, 1]) {
		if (density !== "sparse") {
			place("barrels", axis + side * 3, courtMiddle - 3, 1.8);
			place("pillar", axis + side * 3, courtMiddle + 3, 1.55);
		}
		for (const gate of [north, south]) {
			const towardCourt = gate === north ? 1 : -1;
			map.effects.push({
				id: `fort-gate-${gate}-${side}`,
				kind: "lantern",
				name: EFFECTS.lantern.label,
				layer: "objects",
				points: [point(axis + side * 2, gate + towardCourt * 0.52)],
				visible: true,
				audience: "everyone",
				intensity: 58,
				speed: 42,
			});
		}
	}

	if (density === "rich")
		furnishPlannedRooms(
			map,
			[
				{
					center: { col: axis, row: north + 1 },
					theme: "fortYard",
				},
			],
			seed,
			density,
		);
	return map;
}
