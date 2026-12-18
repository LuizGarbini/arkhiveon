import { harborRandom } from "./harbor-layout";
import { EFFECTS, type EffectKind, type Point } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { DungeonRoomCount } from "./studio-dungeon";
import { encloseDungeon } from "./studio-dungeon-layout";
import {
	furnishPlannedRooms,
	type PlannedRoom,
	type StudioGeneratorOptions,
} from "./studio-generator-options";
import {
	defaultLayers,
	isStudioRoomFloor,
	type StudioMap,
	type Tiles,
} from "./studio-model";

type Site = {
	dx: number;
	side: 1 | -1;
	asset: AssetId;
	extra: AssetId;
	theme: PlannedRoom["theme"];
};

export function createVolcanoDraft(
	count: DungeonRoomCount,
	seed: number,
	{ density }: StudioGeneratorOptions = {},
): StudioMap {
	const random = harborRandom(seed);
	const width = 43 + 2 * Math.floor(random() * 4);
	const height = 37 + 2 * Math.floor(random() * 3);
	const axis = Math.floor(width / 2);
	const middle = Math.floor(height / 2);
	const phase = random() * Math.PI * 2;
	const tiles: Tiles = {};
	const props: StudioMap["props"] = [];
	const effects: StudioMap["effects"] = [];
	const point = (x: number, y: number): Point => ({
		x: (x + 0.5) / width,
		y: (y + 0.5) / height,
	});

	function chamber(
		x: number,
		y: number,
		rx: number,
		ry: number,
		paved = false,
	) {
		for (let row = y - Math.ceil(ry + 1); row <= y + Math.ceil(ry + 1); row++) {
			for (
				let col = x - Math.ceil(rx + 1);
				col <= x + Math.ceil(rx + 1);
				col++
			) {
				const dx = (col - x) / rx;
				const dy = (row - y) / ry;
				const variance = 0.09 * Math.sin(Math.atan2(dy, dx) * 4 + phase);
				if (Math.hypot(dx, dy) <= 1 + variance)
					tiles[`${col},${row}`] = paved ? "pavers" : "floor";
			}
		}
	}
	function prop(
		assetId: AssetId,
		x: number,
		y: number,
		size: number,
		angle = 0,
	) {
		const asset = ASSETS.find(({ id }) => id === assetId);
		if (density || !asset || !isStudioRoomFloor(tiles[`${x},${y}`])) return;
		props.push({
			id: `volcano-prop-${props.length}`,
			asset: assetId,
			name: asset.name,
			point: point(x, y),
			size,
			angle,
			layer: "objects",
			audience: "everyone",
			visible: true,
		});
	}
	function effect(
		kind: EffectKind,
		points: Point[],
		intensity: number,
		speed: number,
	) {
		// A mobília nova traz as próprias arandelas, presas na rocha.
		if (density && kind === "lantern") return;
		effects.push({
			id: `volcano-effect-${effects.length}`,
			kind,
			points,
			intensity,
			speed,
			name: EFFECTS[kind].label,
			layer: EFFECTS[kind].layer,
			audience: "everyone",
			visible: true,
		});
	}
	function oval(x: number, y: number, rx: number, ry: number) {
		return Array.from({ length: 32 }, (_, index) => {
			const angle = (index / 32) * Math.PI * 2;
			const edge =
				1 +
				0.11 * Math.sin(angle * 3 + phase) +
				0.065 * Math.cos(angle * 5 - phase);
			return point(
				x + Math.cos(angle) * rx * edge,
				y + Math.sin(angle) * ry * edge,
			);
		});
	}

	chamber(axis, middle, 13, 9);
	chamber(6, middle, 4.1, 4.3);
	chamber(width - 7, middle, 4.4, 5.2, true);
	for (let col = 6; col <= width - 7; col++)
		for (let row = middle - 1; row <= middle + 1; row++)
			tiles[`${col},${row}`] ??= "floor";

	const sites: readonly Site[] = [
		{
			dx: -9,
			side: -1,
			asset: "blacksmith-forge",
			extra: "anvil",
			theme: "forgeWorks",
		},
		{
			dx: 8,
			side: 1,
			asset: "sarcophagus",
			extra: "cold-embers",
			theme: "forgeTomb",
		},
		{
			dx: 9,
			side: -1,
			asset: "weapon-rack",
			extra: "workbench",
			theme: "forgeArmory",
		},
		{ dx: -9, side: 1, asset: "barrels", extra: "rocks", theme: "forgeStore" },
		{
			dx: 0,
			side: -1,
			asset: "marble-shrine",
			extra: "hot-basalt",
			theme: "forgeQuarters",
		},
		{ dx: 0, side: 1, asset: "chest", extra: "pillar", theme: "vault" },
	];
	const planned: PlannedRoom[] = [
		{ center: { col: 6, row: middle }, theme: "forgeGate" },
		{ center: { col: axis, row: middle }, theme: "forgeHall" },
		{
			center: { col: width - 7, row: middle },
			theme: "forgeShrine",
			intensity: 67,
		},
	];
	const reflected = random() < 0.5 ? 1 : -1;
	for (const { dx, side, asset, extra, theme } of sites.slice(0, count - 3)) {
		const x = axis + dx * reflected;
		const y = middle + side * (13 + Math.floor(random() * 2));
		chamber(x, y, 3.0 + random() * 0.65, 3.1 + random() * 0.55);
		for (
			let row = Math.min(y, middle + side * 4);
			row <= Math.max(y, middle + side * 4);
			row++
		) {
			for (let col = x - 1; col <= x + 1; col++) {
				if (Math.abs(row - middle) > 5) tiles[`${col},${row}`] ??= "floor";
			}
		}
		planned.push({ center: { col: x, row: y }, theme });
		prop(asset, x - 1, y + side, 1.95, side === 1 ? 180 : 0);
		prop(extra, x + 1, y - side, 1.35);
		effect("lantern", [point(x + 2, y)], 54, 42);
	}

	encloseDungeon(tiles);
	const lakeWidth = 6.2 + random() * 1.45;
	const lakeDepth = 3.2 + random() * 0.6;
	effect("lava", oval(axis, middle, lakeWidth, lakeDepth), 94, 52);
	effect(
		"embers",
		oval(axis - 0.7, middle, lakeWidth * 0.84, lakeDepth * 0.8),
		57,
		36,
	);
	effect("mist", oval(axis + 2, middle - 1, 7, 4.6), 30, 28);
	for (const side of [-1, 1]) {
		prop("rocks", axis - 5, middle + side * 5, 1.35, 18 * side);
		prop("hot-basalt", axis + 5, middle + side * 5, 1.3, -22 * side);
		effect("lantern", [point(axis + side * 8, middle + side * 4)], 50, 39);
	}
	prop("altar", width - 7, middle - 2, 2.45, 90);
	prop("chest", width - 6, middle + 2, 1.45, -90);
	effect("lantern", [point(width - 8, middle - 3)], 67, 39);
	effect("lantern", [point(6, middle + 2)], 53, 41);

	const map: StudioMap = {
		id: "volcano-preview",
		name: "Forja do Coração Rubro",
		width,
		height,
		tiles,
		props,
		effects,
		rockWalls: true,
		finish: { style: "cavern", seed },
		layers: defaultLayers,
		grid: true,
		token: point(6, middle),
	};
	if (density) furnishPlannedRooms(map, planned, seed, density);
	return map;
}
