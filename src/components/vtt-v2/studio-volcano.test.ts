import { expect, it } from "vitest";
import { pointInPolygon } from "@/lib/vtt/vision";
import { createDungeonDraft, DUNGEON_ROOM_COUNTS } from "./studio-dungeon";
import { dungeonDirections } from "./studio-dungeon-layout";
import {
	type Cell,
	isStudioRoomFloor,
	type StudioMap,
	tileAt,
} from "./studio-model";
import { studioSurfaceEffectLayout } from "./studio-surface-effect-layout";

function dryRoute(
	map: StudioMap,
	goal: Cell,
	blocked: (cell: Cell) => boolean,
) {
	const entry = tileAt(map.token, map);
	const queue = [entry];
	const visited = new Set([`${entry.col},${entry.row}`]);
	for (const { col, row } of queue) {
		if (col === goal.col && row === goal.row) return true;
		for (const [dx, dy] of dungeonDirections) {
			const next = { col: col + dx, row: row + dy };
			const key = `${next.col},${next.row}`;
			if (
				visited.has(key) ||
				!isStudioRoomFloor(map.tiles[key]) ||
				blocked(next)
			)
				continue;
			visited.add(key);
			queue.push(next);
		}
	}
	return false;
}

it("gera uma forja reproduzível e acessível sem atravessar a lava pelas duas margens", () => {
	for (const count of DUNGEON_ROOM_COUNTS) {
		for (let seed = 0; seed < 20; seed++) {
			const map = createDungeonDraft("volcano", count, seed);
			const chest = map.props.find(({ asset }) => asset === "chest");
			const lava = map.effects.find(({ kind }) => kind === "lava");
			if (!chest || !lava) throw new Error("Sala final ou lava ausente");
			expect(map.rockWalls).toBe(true);
			expect(map.props.some(({ asset }) => asset === "blacksmith-forge")).toBe(
				true,
			);
			const goal = tileAt(chest.point, map);
			const axis = Math.floor(map.width / 2);
			const middle = Math.floor(map.height / 2);
			for (const side of [-1, 1]) {
				expect(
					dryRoute(
						map,
						goal,
						({ col, row }) =>
							(col === axis && (row - middle) * side <= 0) ||
							pointInPolygon(
								{ x: (col + 0.5) / map.width, y: (row + 0.5) / map.height },
								lava.points,
							),
					),
					`${count}/${seed}/${side}`,
				).toBe(true);
			}
			expect(
				studioSurfaceEffectLayout(map).effects?.map(({ kind }) => kind),
			).toEqual(["lava", "embers", "mist"]);
			for (const point of map.props.map(({ point }) => point)) {
				expect(pointInPolygon(point, lava.points)).toBe(false);
				const { col, row } = tileAt(point, map);
				expect(isStudioRoomFloor(map.tiles[`${col},${row}`])).toBe(true);
			}
		}
	}
	expect(createDungeonDraft("volcano", 6, 349)).toEqual(
		createDungeonDraft("volcano", 6, 349),
	);
	expect(createDungeonDraft("volcano", 6, 349).tiles).not.toEqual(
		createDungeonDraft("volcano", 6, 888).tiles,
	);
});
