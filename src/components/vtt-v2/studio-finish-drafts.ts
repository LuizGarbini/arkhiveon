import { makeEffect } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import { createDungeonDraft } from "./studio-dungeon";
import type { FinishStyle } from "./studio-finish";
import { makeMap, makeProp, paintTiles } from "./studio-model";

export function createFinishDraft(style: FinishStyle) {
	if (style === "crypt")
		return { ...createDungeonDraft("crypt", 4, 159), id: crypto.randomUUID() };

	const harbor = style === "harbor";
	const map = makeMap(
		harbor ? "Porto da Lua Baixa" : "Gruta do Espelho",
		32,
		22,
	);
	const point = (col: number, row: number) => ({
		x: (col + 0.5) / map.width,
		y: (row + 0.5) / map.height,
	});
	const place = (
		id: AssetId,
		col: number,
		row: number,
		angle = 0,
		size?: number,
	) => {
		const asset = ASSETS.find((entry) => entry.id === id);
		if (!asset) return;
		const prop = makeProp(asset, point(col, row));
		map.props.push({ ...prop, angle, size: size ?? prop.size });
	};
	const light = (col: number, row: number, intensity: number) => {
		map.effects.push({
			...makeEffect("lantern", [point(col, row)]),
			intensity,
		});
	};
	for (let row = 0; row < map.height; row++) {
		const bank = 12 + Math.round(Math.sin(row * 0.35) * (harbor ? 1 : 2));
		for (let col = 0; col < map.width; col++) {
			let surface: "water" | "wood" | "floor" | "dirt" | "grass" | "wall";
			if (harbor) {
				const canal = col >= bank && col < bank + 8;
				const quay = col >= bank - 3 && col < bank + 11;
				surface = canal ? "water" : quay ? "floor" : "grass";
				if (row >= 10 && row <= 12) {
					surface = canal ? "wood" : quay ? "floor" : "dirt";
				}
			} else {
				const left = Math.hypot((col - 9) / 9, (row - 11) / 9);
				const right = Math.hypot((col - 23) / 8, (row - 10) / 9);
				const edge =
					Math.min(left, right) + Math.sin(col * 1.6 + row * 0.9) * 0.08;
				const pool = Math.hypot((col - 16) / 7, (row - 12) / 7) < 1;
				if (pool) surface = row === 12 || row === 13 ? "wood" : "water";
				else if (edge < 0.83) surface = "floor";
				else if (edge < 1.03) surface = "wall";
				else continue;
			}
			map.tiles[`${col},${row}`] = surface;
		}
	}

	if (harbor) {
		map.tiles = paintTiles(
			map.tiles,
			{ col: 3, row: 3 },
			{ col: 9, row: 8 },
			"room",
			map,
		);
		map.tiles = paintTiles(
			map.tiles,
			{ col: 23, row: 12 },
			{ col: 29, row: 18 },
			"room",
			map,
		);
		place("table", 6, 5, -15);
		place("bookcase", 8, 4, 0, 1.55);
		place("barrels", 4, 7);
		place("boat", 19, 5, 8);
		place("boat", 13, 16, 187);
		place("fishing-net", 22, 7, -17, 2);
		place("fish-crates", 27, 15, 0, 2.1);
		place("lobster-traps", 21, 17, -15, 2);
		place("tree", 3, 18, 15);
		place("tree", 29, 4, 30);
		light(6, 7, 53);
		light(10, 11, 65);
		light(23, 11, 62);
		light(26, 17, 43);
		map.token = point(6, 11);
	} else {
		place("rocks", 5, 8, -12);
		place("rocks", 23, 15, 65);
		place("forest-mushrooms", 7, 16, 22, 1.6);
		place("forest-mushrooms", 24, 6, 66, 1.8);
		place("ice-crystals", 26, 10, 0, 2.1);
		place("altar", 9, 7, 0, 2);
		light(8, 7, 45);
		light(12, 12, 44);
		light(23, 12, 40);
		map.token = point(6, 12);
	}
	return map;
}
