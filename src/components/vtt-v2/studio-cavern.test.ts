import { expect, it } from "vitest";
import { exportableLanterns, studioMapWalls } from "./studio-campaign-geometry";
import { createDungeonDraft, DUNGEON_ROOM_COUNTS } from "./studio-dungeon";
import { dungeonDirections } from "./studio-dungeon-layout";
import { hasStudioInteriorFootprint, tileAt } from "./studio-model";

it("reproduz uma gruta pela semente e gera outro contorno com outra semente", () => {
	const map = createDungeonDraft("cavern", 6, 731);
	expect(createDungeonDraft("cavern", 6, 731)).toEqual(map);
	expect(createDungeonDraft("cavern", 6, 135).tiles).not.toEqual(map.tiles);
	expect(hasStudioInteriorFootprint(map)).toBe(true);
});

it("preserva rotas secas e decoradas entre câmaras em todas as variantes de tamanho", () => {
	for (const count of DUNGEON_ROOM_COUNTS) {
		for (let seed = 0; seed < 40; seed++) {
			const map = createDungeonDraft("cavern", count, seed);
			const entry = tileAt(map.token, map);
			const reached = new Set([`${entry.col},${entry.row}`]);
			const queue = [entry];
			for (let index = 0; index < queue.length; index++) {
				const { col, row } = queue[index];
				for (const [dx, dy] of dungeonDirections) {
					const key = `${col + dx},${row + dy}`;
					if (reached.has(key) || map.tiles[key] !== "floor") continue;
					reached.add(key);
					queue.push({ col: col + dx, row: row + dy });
				}
			}
			expect(reached.size, `${count} salas, semente ${seed}`).toBe(
				Object.values(map.tiles).filter((surface) => surface === "floor")
					.length,
			);
			const water = Object.values(map.tiles).filter(
				(surface) => surface === "water",
			);
			expect(
				water.length,
				`${count} salas, semente ${seed}`,
			).toBeGreaterThanOrEqual(4);
			expect(map.props.some(({ asset }) => asset === "chest")).toBe(true);
			expect(exportableLanterns(map)).toHaveLength(count);
			for (const point of [
				...map.props.map(({ point }) => point),
				...map.effects.flatMap(({ points }) => points),
			]) {
				const { col, row } = tileAt(point, map);
				expect(map.tiles[`${col},${row}`]).toBe("floor");
			}
			const walls = studioMapWalls(map, map.width * 48, map.height * 48);
			expect(walls.length).toBeGreaterThan(count * 4);
			expect(
				walls.every(
					({ x1, y1, x2, y2 }) =>
						Math.min(x1, x2, y1, y2) >= 0 &&
						Math.max(x1, x2) <= map.width * 48 &&
						Math.max(y1, y2) <= map.height * 48,
				),
			).toBe(true);
		}
	}
});
