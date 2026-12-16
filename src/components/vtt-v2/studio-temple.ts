import { harborRandom } from "./harbor-layout";
import { EFFECTS } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { DungeonRoomCount } from "./studio-dungeon";
import { encloseDungeon } from "./studio-dungeon-layout";
import {
	furnishPlannedRooms,
	type PlannedRoom,
	type StudioDensity,
	type StudioGeneratorOptions,
} from "./studio-generator-options";
import { defaultLayers, type StudioMap, type Tiles } from "./studio-model";

export function createTempleDraft(
	count: DungeonRoomCount,
	seed: number,
	{ density, architecture }: StudioGeneratorOptions = {},
): StudioMap {
	if (architecture) return createGrandTemple(count, seed, density ?? "normal");
	const random = harborRandom(seed);
	const range = (limit: number) => Math.floor(random() * limit);
	const wing = 5 + range(3);
	const aisle = 11 + range(2) * 2;
	const leftWall = wing + 2;
	const rightWall = leftWall + aisle + 1;
	const axis = (leftWall + rightWall) / 2;
	const naveTop = 9;
	const chapelPairs = (count - 2) / 2;
	const chapelDepth = 6;
	const naveBottom = naveTop + chapelPairs * chapelDepth + 5;
	const width = rightWall + wing + 3;
	const height = naveBottom + 3;
	const tiles: Tiles = {};
	const apseHalfWidth = 4 + range(2);

	function room(left: number, top: number, right: number, bottom: number) {
		for (let row = top; row <= bottom; row++)
			for (let col = left; col <= right; col++)
				tiles[`${col},${row}`] =
					col === left || col === right || row === top || row === bottom
						? "wall"
						: "floor";
	}
	const point = (col: number, row: number) => ({
		x: (col + 0.5) / width,
		y: (row + 0.5) / height,
	});
	const map: StudioMap = {
		id: "temple-preview",
		name: "Templo da Primeira Luz",
		width,
		height,
		tiles,
		props: [],
		effects: [],
		finish: { style: "harbor", seed },
		layers: defaultLayers,
		grid: true,
		token: point(axis, naveBottom - 2),
	};

	function place(
		id: AssetId,
		col: number,
		row: number,
		size: number,
		angle = 0,
	) {
		const asset = ASSETS.find((item) => item.id === id);
		if (!asset) return;
		map.props.push({
			id: `temple-object-${map.props.length}`,
			asset: id,
			name: asset.name,
			point: point(col, row),
			size,
			angle,
			layer: "objects",
			audience: "everyone",
			visible: true,
		});
	}
	function lamp(col: number, row: number, intensity: number) {
		map.effects.push({
			id: `temple-light-${map.effects.length}`,
			name: EFFECTS.lantern.label,
			kind: "lantern",
			points: [point(col, row)],
			layer: EFFECTS.lantern.layer,
			audience: "everyone",
			visible: true,
			intensity,
			speed: 39,
		});
	}

	room(leftWall, naveTop, rightWall, naveBottom);
	room(axis - apseHalfWidth, 2, axis + apseHalfWidth, naveTop);
	tiles[`${axis},${naveTop}`] = "door";
	tiles[`${axis},${naveBottom}`] = "door";
	const planned: PlannedRoom[] = [
		{
			center: { col: axis, row: naveBottom - 2 },
			theme: "templeNave",
			intensity: 51,
		},
		{ center: { col: axis, row: 5 }, theme: "templeApse", intensity: 67 },
	];
	const fixed = density === undefined;
	if (fixed) {
		place("temple-mosaic", axis, naveTop + 3, 4.8);
		place("marble-shrine", axis, 4.5, 3.7);
		place("holy-basin", axis - 2.5, naveBottom - 2.2, 1.65, 180);
	}
	for (const side of [-1, 1]) {
		if (fixed) {
			lamp(axis + side * (apseHalfWidth - 1.55), 2.48, 67);
			place("pillar", axis + side * 3.25, naveTop + 2, 1.4);
			lamp(axis + side * 3, naveBottom - 0.48, 51);
			for (let row = naveTop + 6; row <= naveBottom - 4; row += 2)
				place("pew", axis + side * 3.15, row, 3.2);
		}

		for (let index = 0; index < chapelPairs; index++) {
			const top = naveTop + 1 + index * chapelDepth;
			const bottom = top + chapelDepth;
			const outside = side === -1 ? 2 : width - 3;
			const inside = side === -1 ? leftWall : rightWall;
			room(Math.min(outside, inside), top, Math.max(outside, inside), bottom);
			tiles[`${inside},${top + 2 + range(2)}`] = "door";
			const shrine = (index + (side === -1 ? 0 : 1)) % 3;
			const prop = (["sarcophagus", "altar", "table"] as const)[shrine];
			const chapelCenter = (inside + outside) / 2;
			if (!fixed) {
				planned.push({
					center: { col: Math.round(chapelCenter), row: top + 3 },
					theme: chapelThemes[shrine],
				});
				continue;
			}
			place(prop, chapelCenter, top + 1.7, 2.2, shrine === 0 ? 90 : 0);
			place(
				shrine === 2 ? "chest" : "holy-basin",
				outside - side * 1.3,
				bottom - 1.4,
				1.5,
			);
			lamp(outside - side * 0.48, top + 3, 54);
			lamp(inside - side * 0.48, top + 4, 50);
		}
	}
	if (density) furnishPlannedRooms(map, planned, seed, density);
	return map;
}

const chapelThemes = ["templeTomb", "templeChapel", "templeSacristy"] as const;

/** Nave com colunatas, abside redonda e capelas de formas diferentes. */
function createGrandTemple(
	count: DungeonRoomCount,
	seed: number,
	density: StudioDensity,
): StudioMap {
	const random = harborRandom(seed ^ 0x5f3759df);
	const range = (limit: number) => Math.floor(random() * limit);
	const half = 6 + range(2);
	const apseHalf = half - 3;
	// Duas salas podem ladear a abside, com porta no fim das naves laterais.
	const flanks = count === 8 || (count === 6 && range(2) === 0);
	const chapelPairs = (count - 2) / 2 - (flanks ? 1 : 0);
	const axis = half + 11;
	const naveTop = 11;
	const naveBottom = naveTop + Math.max(13, chapelPairs * 7 + 5);
	const width = axis * 2 + 1;
	const height = naveBottom + 4;
	const tiles: Tiles = {};
	const floor = (col: number, row: number) => {
		tiles[`${col},${row}`] = "floor";
	};

	for (let row = naveTop; row <= naveBottom; row++)
		for (let across = -half; across <= half; across++)
			floor(axis + across, row);
	for (let depth = 0; depth <= 6; depth++)
		for (let across = -apseHalf; across <= apseHalf; across++)
			if (
				depth <= 2 ||
				Math.hypot(across / (apseHalf + 0.4), (depth - 2) / 4.4) <= 1
			)
				floor(axis + across, naveTop - 2 - depth);

	const rooms: PlannedRoom[] = [
		{
			center: { col: axis, row: naveBottom - 2 },
			theme: "templeNave",
			intensity: 51,
		},
		{
			center: { col: axis, row: naveTop - 4 },
			theme: "templeApse",
			intensity: 67,
		},
	];
	const doors: string[] = [
		`${axis},${naveTop - 1}`,
		`${axis},${naveBottom + 1}`,
	];
	const offset = range(3);
	for (const side of [-1, 1]) {
		const themeOf = () =>
			chapelThemes[(offset + rooms.length) % chapelThemes.length];
		for (let index = 0; index < chapelPairs; index++) {
			const wing = 5 + range(4);
			const shape = range(3);
			const middle = naveTop + 4 + index * 7 + range(2);
			for (let out = 0; out < wing; out++)
				for (let across = -2; across <= 2; across++) {
					const round =
						shape === 1 &&
						Math.hypot(Math.max(0, out - wing + 3), across) > 2.5;
					const cut = shape === 2 && out === wing - 1 && Math.abs(across) === 2;
					if (!round && !cut)
						floor(axis + side * (half + 2 + out), middle + across);
				}
			doors.push(`${axis + side * (half + 1)},${middle - 1 + range(3)}`);
			rooms.push({
				center: {
					col: axis + side * (half + 2 + Math.floor(wing / 2)),
					row: middle,
				},
				theme: themeOf(),
			});
		}
		if (flanks) {
			const depth = 4 + range(3);
			for (let row = naveTop - 1 - depth; row <= naveTop - 2; row++)
				for (let out = 0; out < 5; out++)
					floor(axis + side * (apseHalf + 2 + out), row);
			doors.push(`${axis + side * (apseHalf + 2 + range(2))},${naveTop - 1}`);
			rooms.push({
				center: {
					col: axis + side * (apseHalf + 4),
					row: naveTop - 1 - Math.ceil(depth / 2),
				},
				theme: themeOf(),
			});
		}
	}
	encloseDungeon(tiles);
	for (const key of doors) tiles[key] = "door";
	const spacing = 3 + range(2);
	for (let row = naveTop + 3; row <= naveBottom - 3; row += spacing)
		for (const side of [-1, 1])
			tiles[`${axis + side * (half - 2)},${row}`] = "wall";

	const map: StudioMap = {
		id: "temple-preview",
		name: "Templo da Primeira Luz",
		width,
		height,
		tiles,
		props: [],
		effects: [],
		finish: { style: "harbor", seed },
		layers: defaultLayers,
		grid: true,
		token: {
			x: (axis + 0.5) / width,
			y: (naveBottom - 0.5) / height,
		},
	};
	furnishPlannedRooms(map, rooms, seed, density);
	return map;
}
