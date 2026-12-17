import { harborRandom } from "./harbor-layout";
import type { DungeonRoomCount } from "./studio-dungeon";
import {
	furnishingDensity,
	type StudioDensity,
} from "./studio-generator-options";
import { defaultLayers, type StudioMap, type Tiles } from "./studio-model";
import {
	findStudioRoom,
	furnishStudioRoom,
	type RoomFurnishing,
	studioRoomLabel,
} from "./studio-room-furnishing";

export function createInnDraft(
	count: DungeonRoomCount,
	seed: number,
	density?: StudioDensity,
): StudioMap {
	const random = harborRandom(seed);
	const range = (length: number) => Math.floor(random() * length);
	const wingDepth = 5 + range(3);
	const hallWidth = 10 + range(3);
	const leftWall = 2 + wingDepth + 1;
	const rightWall = leftWall + hallWidth + 1;
	const width = rightWall + wingDepth + 4;
	const roomsPerSide = count / 2;
	const height = roomsPerSide * 7 + 5;
	const bottom = height - 3;
	const entrance = leftWall + Math.floor(hallWidth / 2) + 1;
	const leftFirst = range(2) === 0;
	const tiles: Tiles = {};

	function room(left: number, top: number, right: number, end: number) {
		for (let row = top - 1; row <= end + 1; row++) {
			for (let col = left - 1; col <= right + 1; col++) {
				tiles[`${col},${row}`] =
					col < left || col > right || row < top || row > end ? "wall" : "wood";
			}
		}
	}

	room(leftWall + 1, 2, rightWall - 1, bottom);
	tiles[`${entrance},${bottom + 1}`] = "door";
	tiles[`${leftWall + 3},1`] = "window";
	tiles[`${rightWall - 3},1`] = "window";
	const centers: { col: number; row: number; preset: RoomFurnishing }[] = [
		{ col: entrance, row: Math.floor(bottom / 2), preset: "innHall" },
	];

	for (let index = 0; index < count - 1; index++) {
		const onLeft = (index % 2 === 0) === leftFirst;
		const top = 2 + Math.floor(index / 2) * 7;
		const end = top + 5;
		const left = onLeft ? 2 : rightWall + 1;
		const right = onLeft ? leftWall - 1 : rightWall + wingDepth;
		room(left, top, right, end);
		tiles[`${onLeft ? left - 1 : right + 1},${top + 3}`] = "window";
		const doorway = top + 2 + range(2);
		tiles[`${onLeft ? leftWall : rightWall},${doorway}`] = "door";
		centers.push({
			col: Math.floor((left + right) / 2),
			row: top + 2,
			preset:
				index === 0 || (count === 8 && index === 1)
					? "innPantry"
					: "innBedroom",
		});
	}

	const map: StudioMap = {
		id: "inn-preview",
		name: "Estalagem da Encruzilhada",
		width,
		height,
		tiles,
		props: [],
		effects: [],
		finish: { style: "harbor", seed },
		ambiencePreset: "hearth",
		grid: true,
		layers: defaultLayers,
		token: { x: (entrance + 0.5) / width, y: (bottom - 0.5) / height },
	};
	// Um tapete no caminho da porta ajuda a marcar a entrada sem ocupar a passagem.
	map.props.push({
		id: "inn-entry-rug",
		asset: "rug",
		name: "Tapete bordado",
		point: { x: (entrance + 0.5) / width, y: (bottom - 2.5) / height },
		size: 4.2,
		angle: 0,
		layer: "objects",
		audience: "everyone",
		visible: true,
	});
	map.roomLabels = [];
	for (const [index, { preset, ...center }] of centers.entries()) {
		const enclosed = findStudioRoom(map, center);
		if (!enclosed) continue;
		map.roomLabels.push(studioRoomLabel(map, center, preset));
		const furnishing = furnishStudioRoom(
			map,
			enclosed,
			preset,
			seed + index * 977,
			furnishingDensity(density),
		);
		map.props.push(...furnishing.props);
		map.effects.push(...furnishing.effects);
	}

	return map;
}
