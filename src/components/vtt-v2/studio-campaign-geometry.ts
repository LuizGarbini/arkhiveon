import {
	findSconceMount,
	MAX_ZONES_PER_SCENE,
	SCONCE_WALL_OFFSET,
	type VTTLightSource,
} from "@/lib/vtt/light-zones";
import type { LightLevel } from "@/lib/vtt/vision";
import type { VTTWall } from "@/lib/vtt/walls";
import {
	type SceneEffect,
	studioLanternLevel,
	studioLanternRadiusInCells,
} from "./scene-preview";
import {
	type StudioMap,
	studioOpeningIsHorizontal,
	studioWallNeighbors,
} from "./studio-model";

type Segment = Pick<VTTWall, "x1" | "y1" | "x2" | "y2" | "kind" | "isOpen">;

export function studioMapAmbientLight(
	map: Pick<StudioMap, "ambientLight" | "background">,
	lanternCount: number,
): LightLevel {
	return (
		map.ambientLight ?? (lanternCount > 0 && !map.background ? "dim" : "bright")
	);
}

/** Converte células em segmentos no mesmo sistema de coordenadas da imagem. */
export function studioMapWalls(
	map: Pick<
		StudioMap,
		"tiles" | "width" | "height" | "layers" | "initialOpenings"
	>,
	width: number,
	height: number,
): Segment[] {
	if (!map.layers.ground) return [];
	const sx = width / map.width;
	const sy = height / map.height;
	const segments: Segment[] = [];
	for (const [key, tile] of Object.entries(map.tiles)) {
		if (tile !== "wall" && tile !== "door" && tile !== "window") continue;
		const [col, row] = key.split(",").map(Number);
		const neighbors = studioWallNeighbors(map.tiles, col, row);
		const x = col + 0.5;
		const y = row + 0.5;
		const kind = tile;
		const isOpen = kind !== "wall" && map.initialOpenings?.[key] === kind;
		function line(dx1: number, dy1: number, dx2: number, dy2: number) {
			segments.push({
				x1: (x + dx1) * sx,
				y1: (y + dy1) * sy,
				x2: (x + dx2) * sx,
				y2: (y + dy2) * sy,
				kind,
				...(isOpen && { isOpen }),
			});
		}
		if (tile !== "wall" || !neighbors.length) {
			if (studioOpeningIsHorizontal(neighbors)) line(-0.5, 0, 0.5, 0);
			else line(0, -0.5, 0, 0.5);
		} else {
			for (const [dx, dy] of neighbors) line(0, 0, dx / 2, dy / 2);
			if (neighbors.length === 1) {
				const [dx, dy] = neighbors[0];
				line(-dx / 2, -dy / 2, 0, 0);
			}
		}
	}
	const openings = segments.filter(({ kind }) => kind !== "wall");
	const wallLines = new Map<number, Segment[]>();
	const horizontal = (segment: Segment) => segment.y1 === segment.y2;
	for (const segment of segments) {
		if (segment.kind !== "wall") continue;
		const alongRow = horizontal(segment);
		const line = (alongRow ? segment.y1 : segment.x1) * (alongRow ? 1 : -1);
		const batch = wallLines.get(line) ?? [];
		batch.push(segment);
		wallLines.set(line, batch);
	}
	const walls = [...wallLines.values()].flatMap((batch) => {
		const alongRow = horizontal(batch[0]);
		const intervals = batch
			.map(({ x1, x2, y1, y2 }) => {
				const from = alongRow ? x1 : y1;
				const to = alongRow ? x2 : y2;
				return { from: Math.min(from, to), to: Math.max(from, to) };
			})
			.sort((a, b) => a.from - b.from);
		const merged: typeof intervals = [];
		for (const interval of intervals) {
			const previous = merged.at(-1);
			if (previous && interval.from <= previous.to)
				previous.to = Math.max(previous.to, interval.to);
			else merged.push(interval);
		}
		const fixed = alongRow ? batch[0].y1 : batch[0].x1;
		return merged.map(
			({ from, to }): Segment =>
				alongRow
					? { x1: from, x2: to, y1: fixed, y2: fixed, kind: "wall" }
					: { x1: fixed, x2: fixed, y1: from, y2: to, kind: "wall" },
		);
	});
	return [...walls, ...openings];
}

export function studioSceneGrid(
	width: number,
	height: number,
	columns: number,
	rows: number,
) {
	const size = width / columns;
	return {
		size: Math.min(400, Math.max(10, size)),
		visible:
			Math.abs(height - rows * size) <= size * 0.25 &&
			size >= 10 &&
			size <= 400,
	};
}

export function exportableLanterns(map: StudioMap) {
	return map.effects
		.filter((effect) => {
			const { kind, layer, visible, audience, points, intensity } = effect;
			const point = points[0];
			return (
				kind === "lantern" &&
				visible &&
				audience === "everyone" &&
				map.layers[layer] &&
				Number.isFinite(intensity) &&
				(intensity > 0 || studioLanternLevel(effect) === "dark") &&
				point &&
				point.x >= 0 &&
				point.x <= 1 &&
				point.y >= 0 &&
				point.y <= 1
			);
		})
		.slice(0, MAX_ZONES_PER_SCENE);
}

export function studioMapLights(
	lanterns: readonly SceneEffect[],
	walls: readonly Segment[],
	width: number,
	height: number,
	cell: number,
): Omit<VTTLightSource, "id" | "sceneId">[] {
	return lanterns.map((effect) => {
		const { points } = effect;
		const point = { x: points[0].x * width, y: points[0].y * height };
		const mount = findSconceMount(walls, point, {
			maxDistance: cell * 0.65,
			offset: Math.min(SCONCE_WALL_OFFSET, cell * 0.25),
		});
		const onMap =
			mount &&
			mount.x >= 0 &&
			mount.x <= width &&
			mount.y >= 0 &&
			mount.y <= height;
		return {
			shape: "circle",
			level: studioLanternLevel(effect),
			...(effect.playerToggle === true && { playerToggle: true as const }),
			radius: cell * studioLanternRadiusInCells(effect),
			...(onMap
				? { x: mount.x, y: mount.y, source: "sconce", mountAngle: mount.angle }
				: { ...point, source: "torch" }),
		};
	});
}
