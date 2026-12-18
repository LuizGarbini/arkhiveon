import { harborRandom } from "./harbor-layout";
import { EFFECTS } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { DungeonRoomCount } from "./studio-dungeon";
import {
	dungeonDirections,
	dungeonLayout,
	encloseDungeon,
	farthestRoom,
} from "./studio-dungeon-layout";
import {
	furnishPlannedRooms,
	type PlannedRoom,
	type StudioGeneratorOptions,
} from "./studio-generator-options";
import {
	type Cell,
	defaultLayers,
	type StudioMap,
	type Tiles,
} from "./studio-model";

function reachableFloor(tiles: Tiles, entry: Cell, expectedSize: number) {
	const queue = [entry];
	const seen = new Set([`${entry.col},${entry.row}`]);
	for (let index = 0; index < queue.length; index++) {
		const cell = queue[index];
		for (const [dx, dy] of dungeonDirections) {
			const col = cell.col + dx;
			const row = cell.row + dy;
			const key = `${col},${row}`;
			if (seen.has(key) || tiles[key] !== "floor") continue;
			seen.add(key);
			queue.push({ col, row });
		}
	}
	return seen.size === expectedSize;
}

const gorgeBrush = [
	[0, 0],
	[1, 0],
	[0, 1],
] as const;
const chamberThemes = [
	"caveCamp",
	"caveCrystal",
	"caveShrine",
	"caveGrotto",
] as const;

export function createCavernDraft(
	count: DungeonRoomCount,
	seed: number,
	{ architecture, ...options }: StudioGeneratorOptions = {},
): StudioMap {
	const density = options.density ?? (architecture && "normal");
	// Uma câmara grande precisa de mais rocha em volta.
	const pitch = architecture ? 21 : 18;
	const middle = architecture ? 10 : 8;
	const random = harborRandom(seed);
	const range = (limit: number) => Math.floor(random() * limit);
	const { slots, connections } = dungeonLayout(count, range);
	const left = Math.min(...slots.map(({ col }) => col));
	const top = Math.min(...slots.map(({ row }) => row));
	const width = (Math.max(...slots.map(({ col }) => col)) - left + 1) * pitch;
	const height = (Math.max(...slots.map(({ row }) => row)) - top + 1) * pitch;
	const rooms = slots.map(({ col, row }) => ({
		col: (col - left) * pitch + middle,
		row: (row - top) * pitch + middle,
		radiusX: 4.6 + random() * 1.5,
		radiusY: 4.4 + random() * 1.55,
		phase: random() * Math.PI * 2,
	}));
	if (architecture) {
		// Um salão, algumas câmaras médias e grutas apertadas.
		const great = 1 + range(rooms.length - 1);
		for (const [index, room] of rooms.entries()) {
			const small = index !== great && random() < 0.45;
			const base = index === great ? 6.6 : small ? 3.3 : 4.5;
			const spread = index === great ? 1.1 : small ? 0.7 : 1.3;
			room.radiusX = base + random() * spread;
			room.radiusY = base - 0.2 + random() * spread;
		}
	}

	const tiles: Tiles = {};
	for (const { col, row, radiusX, radiusY, phase } of rooms) {
		const reach = architecture ? 9 : 7;
		for (let y = -reach; y <= reach; y++)
			for (let x = -reach; x <= reach; x++) {
				const angle = Math.atan2(y, x);
				const edge =
					1 +
					0.13 * Math.sin(angle * 3 + phase) +
					0.08 * Math.sin(angle * 5 - phase);
				if (Math.hypot(x / radiusX, y / radiusY) <= edge)
					tiles[`${col + x},${row + y}`] = "floor";
			}
	}

	const trails = new Set<string>();
	for (const [a, b] of connections) {
		const from = rooms[a];
		const to = rooms[b];
		const bend = 2.4 + random() * 1.8;
		const turn = random() < 0.5 ? -1 : 1;
		const gorge = architecture !== undefined && random() < 0.4;
		for (let step = 0; step <= 48; step++) {
			const t = step / 48;
			const curve = 4 * t * (1 - t) * bend * turn;
			const col = Math.round(
				from.col + (to.col - from.col) * t + (from.col === to.col ? curve : 0),
			);
			const row = Math.round(
				from.row + (to.row - from.row) * t + (from.row === to.row ? curve : 0),
			);
			// Na garganta passa uma pessoa por vez.
			for (const [dx, dy] of gorge
				? gorgeBrush
				: [[0, 0], ...dungeonDirections]) {
				const key = `${col + dx},${row + dy}`;
				tiles[key] = "floor";
				trails.add(key);
			}
		}
	}

	const entry = rooms[0];
	const destination = farthestRoom(rooms.length, connections);
	if (architecture)
		for (const room of rooms) {
			const columns = Math.floor(Math.min(room.radiusX, room.radiusY) - 3.6);
			for (let index = 0; index < columns; index++) {
				const angle = room.phase + index * 2.4 + random();
				const distance = 2.6 + random() * 1.2;
				const col = Math.round(room.col + Math.cos(angle) * distance);
				const row = Math.round(room.row + Math.sin(angle) * distance);
				const column = (
					range(2)
						? [[0, 0]]
						: [
								[0, 0],
								[1, 0],
								[0, 1],
							]
				).map(([dx, dy]) => `${col + dx},${row + dy}`);
				// Em volta da coluna sobra piso, ou ela se funde com a parede.
				const loose = column.every((key) => {
					const [x, y] = key.split(",").map(Number);
					return (
						!trails.has(key) &&
						[-1, 0, 1].every((dy) =>
							[-1, 0, 1].every((dx) => tiles[`${x + dx},${y + dy}`]),
						)
					);
				});
				if (loose) for (const key of column) delete tiles[key];
			}
		}
	let floorCount = Object.keys(tiles).length;
	for (const [index, room] of rooms.entries()) {
		if (index === 0 || (index !== destination && index % 2 === 0)) continue;
		const offset = range(dungeonDirections.length);
		for (let attempt = 0; attempt < dungeonDirections.length; attempt++) {
			const [dx, dy] =
				dungeonDirections[(offset + attempt) % dungeonDirections.length];
			const cx = room.col + dx * 3;
			const cy = room.row + dy * 3;
			const pool = [];
			for (let row = cy - 3; row <= cy + 3; row++)
				for (let col = cx - 3; col <= cx + 3; col++) {
					const key = `${col},${row}`;
					if (
						tiles[key] === "floor" &&
						!trails.has(key) &&
						Math.hypot(col - room.col, row - room.row) > 2 &&
						Math.hypot((col - cx) / 3.2, (row - cy) / 2.7) <= 1
					)
						pool.push(key);
				}
			if (pool.length < 4) continue;
			for (const key of pool) tiles[key] = "water";
			if (reachableFloor(tiles, entry, floorCount - pool.length)) {
				floorCount -= pool.length;
				break;
			}
			for (const key of pool) tiles[key] = "floor";
		}
	}
	encloseDungeon(tiles);

	const point = (col: number, row: number) => ({
		x: (col + 0.5) / width,
		y: (row + 0.5) / height,
	});
	const map: StudioMap = {
		id: "cavern-preview",
		name: "Gruta das Águas Quietas",
		width,
		height,
		tiles,
		props: [],
		effects: [],
		finish: { style: "cavern", seed },
		rockWalls: true,
		layers: defaultLayers,
		grid: true,
		token: point(entry.col, entry.row),
	};

	if (density) {
		const wet = (room: Cell) => {
			for (let dy = -6; dy <= 6; dy++)
				for (let dx = -6; dx <= 6; dx++)
					if (tiles[`${room.col + dx},${room.row + dy}`] === "water")
						return true;
			return false;
		};
		const turn = range(chamberThemes.length);
		let shores = 0;
		let others = 0;
		const planned = rooms.map(({ col, row }, index): PlannedRoom => {
			const center = { col, row };
			if (index === 0) return { center, theme: "caveMouth" };
			if (index === destination)
				return { center, theme: "caveHoard", intensity: 67 };
			if (wet(center) && shores++ % 2 === 0)
				return { center, theme: "caveShore" };
			return {
				center,
				theme: chamberThemes[(turn + others++) % chamberThemes.length],
			};
		});
		furnishPlannedRooms(map, planned, seed, density);
		return map;
	}

	function place(id: AssetId, cell: Cell, size: number) {
		const asset = ASSETS.find((candidate) => candidate.id === id);
		if (!asset) return;
		map.props.push({
			id: `cavern-object-${map.props.length}`,
			asset: id,
			name: asset.name,
			point: point(cell.col, cell.row),
			size,
			angle: range(360),
			layer: "objects",
			audience: "everyone",
			visible: true,
		});
	}
	const accents = ["rocks", "ice-crystals", "forest-mushrooms"] as const;
	for (const [index, room] of rooms.entries()) {
		const banks = [];
		for (let y = -4; y <= 4; y++)
			for (let x = -4; x <= 4; x++) {
				const col = room.col + x;
				const row = room.row + y;
				const key = `${col},${row}`;
				if (
					tiles[key] === "floor" &&
					!trails.has(key) &&
					Math.hypot(x, y) > 2.2
				)
					banks.push({ col, row });
			}
		const corner = banks.splice(range(banks.length), 1)[0];
		const feature = banks.splice(range(banks.length), 1)[0];
		if (corner)
			place(index === destination ? "chest" : accents[range(3)], corner, 1.7);
		if (feature)
			place(index % 2 === 0 ? "rocks" : "forest-mushrooms", feature, 1.24);

		const edge =
			banks.find(({ col, row }) =>
				dungeonDirections.some(
					([dx, dy]) => tiles[`${col + dx},${row + dy}`] === "wall",
				),
			) ?? room;
		map.effects.push({
			id: `cavern-light-${index}`,
			name: EFFECTS.lantern.label,
			kind: "lantern",
			layer: EFFECTS.lantern.layer,
			points: [point(edge.col, edge.row)],
			intensity: index === destination ? 67 : 48 + range(11),
			speed: 39,
			visible: true,
			audience: "everyone",
		});
	}
	return map;
}
