import { harborRandom } from "./harbor-layout";
import type { DungeonRoomCount } from "./studio-dungeon";
import {
	furnishingDensity,
	type StudioDensity,
} from "./studio-generator-options";
import {
	type Cell,
	defaultLayers,
	type StudioMap,
	type Surface,
	type Tiles,
} from "./studio-model";
import {
	findStudioRoom,
	furnishStudioRoom,
	type RoomFurnishing,
	studioRoomLabel,
} from "./studio-room-furnishing";

export type HouseRoomPlan = {
	front: RoomFurnishing;
	service: RoomFurnishing;
	rearLeft: RoomFurnishing;
	rearRight: RoomFurnishing;
	frontSurface?: "pavers" | "floor";
};

const familyHouse: HouseRoomPlan = {
	front: "homeParlor",
	service: "homeKitchen",
	rearLeft: "homeBedroom",
	rearRight: "innBedroom",
};

export function createHouseDraft(
	count: DungeonRoomCount,
	seed: number,
	plan = familyHouse,
	density?: StudioDensity,
): StudioMap {
	const random = harborRandom(seed);
	const range = (size: number) => Math.floor(random() * size);
	const left = 2;
	const hallLeft = left + 6 + range(3);
	const hallRight = hallLeft + 4;
	const right = hallRight + 6 + range(3);
	const width = right + 3;
	const frontTop = 2;
	const frontBottom = 7 + range(3);
	const rearTop = frontBottom + 2;
	const rows = (count - 2) / 2;
	const roomDepth = 5 + range(2);
	const rearBottom = rearTop + rows * (roomDepth + 1) - 2;
	const height = rearBottom + 3;
	const hallCenter = (hallLeft + hallRight) / 2;
	const frontDivider = hallLeft + 2 + range(3);
	const entry = left + 2 + range(frontDivider - left - 4);
	const mirrored = range(2) === 1;
	const tiles: Tiles = {};
	const rooms: { center: Cell; preset: RoomFurnishing }[] = [];
	const key = (col: number, row: number) =>
		`${mirrored ? width - 1 - col : col},${row}`;

	function tile(col: number, row: number, surface: Surface) {
		tiles[key(col, row)] = surface;
	}

	function room(
		firstCol: number,
		firstRow: number,
		lastCol: number,
		lastRow: number,
		preset?: RoomFurnishing,
		surface: Surface = "wood",
	) {
		for (let row = firstRow - 1; row <= lastRow + 1; row++) {
			for (let col = firstCol - 1; col <= lastCol + 1; col++) {
				const border =
					col < firstCol || col > lastCol || row < firstRow || row > lastRow;
				tile(col, row, border ? "wall" : surface);
			}
		}
		if (!preset) return;
		const col = Math.floor((firstCol + lastCol) / 2);
		rooms.push({
			center: {
				col: mirrored ? width - 1 - col : col,
				row: Math.floor((firstRow + lastRow) / 2),
			},
			preset,
		});
	}

	room(
		left,
		frontTop,
		frontDivider - 1,
		frontBottom,
		plan.front,
		plan.frontSurface,
	);
	room(frontDivider + 1, frontTop, right, frontBottom, plan.service, "pavers");
	room(hallLeft + 1, rearTop, hallRight - 1, rearBottom);
	const rearDoors: Cell[] = [];
	const rearWindows: Cell[] = [];
	for (let index = 0; index < rows; index++) {
		const top = rearTop + index * (roomDepth + 1);
		const end = top + roomDepth - 1;
		room(
			left,
			top,
			hallLeft - 1,
			end,
			index === 0 ? plan.rearLeft : "innBedroom",
		);
		room(
			hallRight + 1,
			top,
			right,
			end,
			index === 2 ? "innPantry" : index === 1 ? "library" : plan.rearRight,
		);
		rearDoors.push(
			{ col: hallLeft, row: top + 1 + range(roomDepth - 2) },
			{ col: hallRight, row: top + 1 + range(roomDepth - 2) },
		);
		rearWindows.push(
			{ col: left - 1, row: top + 2 },
			{ col: right + 1, row: end - 2 },
		);
	}
	for (const { col, row } of rearDoors) tile(col, row, "door");
	for (const { col, row } of rearWindows) tile(col, row, "window");
	tile(entry, frontTop - 1, "door");
	tile(frontDivider - 2, frontTop - 1, "window");
	tile(frontDivider + 2, frontTop - 1, "window");
	tile(frontDivider, frontTop + 2 + range(2), "door");
	tile(hallLeft + 1, frontBottom + 1, "door");
	tile(hallCenter, rearBottom + 1, "door");

	const entrance = mirrored ? width - 1 - entry : entry;
	const map: StudioMap = {
		id: "house-preview",
		name: "Casa de família",
		width,
		height,
		tiles,
		props: [],
		effects: [],
		finish: { style: "harbor", seed },
		grid: true,
		layers: defaultLayers,
		token: { x: (entrance + 0.5) / width, y: (frontTop + 0.5) / height },
	};
	map.roomLabels = [];
	for (const [index, { center, preset }] of rooms.entries()) {
		const enclosed = findStudioRoom(map, center);
		if (!enclosed) continue;
		map.roomLabels.push(
			studioRoomLabel(
				map,
				center,
				preset,
				preset === "innBedroom" ? "Quarto" : undefined,
			),
		);
		const furnished = furnishStudioRoom(
			map,
			enclosed,
			preset,
			seed + index * 977,
			furnishingDensity(density),
		);
		map.props.push(...furnished.props);
		map.effects.push(...furnished.effects);
	}
	return map;
}
