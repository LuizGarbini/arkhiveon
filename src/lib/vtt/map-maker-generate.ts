import {
	cellAt,
	inGrid,
	isBlocking,
	isConnected,
	isWalkable,
	type MapCell,
	type MapGrid,
	newGrid,
	seededRandom,
	setCell,
	walkableRegions,
} from "./map-maker-grid";
import { gridSegments, type MapSegment } from "./map-maker-walls";

export type MapMakerKind = "dungeon" | "cave" | "forest" | "building";

export const MAP_MAKER_KINDS: readonly {
	id: MapMakerKind;
	label: string;
	/** Nome sugerido para a cena. */
	sceneName: string;
	hint: string;
}[] = [
	{
		id: "dungeon",
		label: "Masmorra",
		sceneName: "Masmorra",
		hint: "Salas ligadas por corredores, com portas.",
	},
	{
		id: "cave",
		label: "Caverna",
		sceneName: "Caverna",
		hint: "Galerias irregulares de pedra, às vezes com água.",
	},
	{
		id: "forest",
		label: "Clareira na floresta",
		sceneName: "Clareira na floresta",
		hint: "Chão aberto, moitas de árvores e uma trilha.",
	},
	{
		id: "building",
		label: "Taverna / construção",
		sceneName: "Taverna",
		hint: "Uma construção com cômodos e portas, e o terreno em volta.",
	},
];

export type MapMakerSizeId = "small" | "medium" | "large";

export const MAP_MAKER_SIZES: readonly {
	id: MapMakerSizeId;
	label: string;
	columns: number;
	rows: number;
}[] = [
	{ id: "small", label: "Pequeno", columns: 20, rows: 15 },
	{ id: "medium", label: "Médio", columns: 30, rows: 20 },
	{ id: "large", label: "Grande", columns: 40, rows: 30 },
];

export type MapGround = "stone" | "grass" | "sand" | "wood" | "water" | "snow";

export const MAP_GROUNDS: readonly {
	id: MapGround;
	label: string;
	cell: MapCell;
}[] = [
	{ id: "stone", label: "Pedra", cell: "floor" },
	{ id: "grass", label: "Grama", cell: "grass" },
	{ id: "sand", label: "Areia", cell: "sand" },
	{ id: "wood", label: "Madeira", cell: "wood" },
	{ id: "water", label: "Água", cell: "water" },
	{ id: "snow", label: "Neve", cell: "snow" },
];

/** Um chão liso, de um material só (a cena "Em branco" com piso). */
export function groundGrid(
	ground: MapGround,
	columns: number,
	rows: number,
): MapGrid {
	const cell = MAP_GROUNDS.find((item) => item.id === ground)?.cell ?? "floor";
	return newGrid(columns, rows, cell);
}

export interface MapMakerRequest {
	kind: MapMakerKind;
	columns: number;
	rows: number;
	seed: number;
}

export interface GeneratedMap extends MapGrid {
	kind: MapMakerKind;
	seed: number;
	/** Paredes e portas, em casas. */
	segments: MapSegment[];
}

type Random = () => number;

function int(rand: Random, min: number, max: number): number {
	return min + Math.floor(rand() * (max - min + 1));
}

/** Uma mancha arredondada e irregular de casas. */
function blob(
	grid: MapGrid,
	rand: Random,
	cx: number,
	cy: number,
	radius: number,
	paint: (x: number, y: number) => void,
) {
	const reach = Math.ceil(radius);
	for (let y = cy - reach; y <= cy + reach; y++) {
		for (let x = cx - reach; x <= cx + reach; x++) {
			if (!inGrid(grid, x, y)) continue;
			if (Math.hypot(x - cx, y - cy) <= radius - rand() * 0.9) paint(x, y);
		}
	}
}

/**
 * Porta só vale com batente dos dois lados e passagem nos outros dois. A que
 * não cumpre isso volta a ser chão.
 */
function dropLooseDoors(grid: MapGrid, floor: MapCell) {
	for (let y = 0; y < grid.rows; y++) {
		for (let x = 0; x < grid.columns; x++) {
			if (cellAt(grid, x, y) !== "door") continue;
			const left = cellAt(grid, x - 1, y);
			const right = cellAt(grid, x + 1, y);
			const up = cellAt(grid, x, y - 1);
			const down = cellAt(grid, x, y + 1);
			const sideways =
				isBlocking(left) &&
				isBlocking(right) &&
				isWalkable(up) &&
				isWalkable(down);
			const upright =
				isBlocking(up) &&
				isBlocking(down) &&
				isWalkable(left) &&
				isWalkable(right);
			if (!sideways && !upright) setCell(grid, x, y, floor);
		}
	}
}

/** O que ficou isolado da maior área andável vira `fill`. */
function closePockets(grid: MapGrid, fill: MapCell) {
	const [, ...pockets] = walkableRegions(grid);
	for (const pocket of pockets)
		for (const index of pocket) grid.cells[index] = fill;
}

/** Poça que não corta o caminho: se cortar, é desfeita. */
function pond(
	grid: MapGrid,
	rand: Random,
	radius: number,
	over: MapCell,
): boolean {
	const cx = int(rand, 2, grid.columns - 3);
	const cy = int(rand, 2, grid.rows - 3);
	const changed: number[] = [];
	blob(grid, rand, cx, cy, radius, (x, y) => {
		if (cellAt(grid, x, y) !== over) return;
		setCell(grid, x, y, "water");
		changed.push(y * grid.columns + x);
	});
	if (isConnected(grid)) return changed.length > 0;
	for (const index of changed) grid.cells[index] = over;
	return false;
}

interface Room {
	x: number;
	y: number;
	w: number;
	h: number;
}

function dungeon(columns: number, rows: number, rand: Random): MapGrid {
	const grid = newGrid(columns, rows, "wall");
	const rooms: Room[] = [];
	const target = Math.max(3, Math.round((columns * rows) / 75));
	for (let attempt = 0; attempt < target * 40; attempt++) {
		if (rooms.length >= target) break;
		const w = int(rand, 3, 7);
		const h = int(rand, 3, 6);
		const x = int(rand, 1, columns - w - 1);
		const y = int(rand, 1, rows - h - 1);
		const crowded = rooms.some(
			(room) =>
				x < room.x + room.w + 2 &&
				room.x < x + w + 2 &&
				y < room.y + room.h + 2 &&
				room.y < y + h + 2,
		);
		if (crowded) continue;
		rooms.push({ x, y, w, h });
		for (let ry = y; ry < y + h; ry++)
			for (let rx = x; rx < x + w; rx++) setCell(grid, rx, ry, "floor");
	}
	rooms.sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2));

	const centre = (room: Room) => ({
		x: room.x + Math.floor(room.w / 2),
		y: room.y + Math.floor(room.h / 2),
	});
	const corridor = (from: Room, to: Room) => {
		const a = centre(from);
		const b = centre(to);
		const horizontalFirst = rand() < 0.5;
		const corner = horizontalFirst ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
		for (const [p, q] of [
			[a, corner],
			[corner, b],
		]) {
			const dx = Math.sign(q.x - p.x);
			const dy = Math.sign(q.y - p.y);
			let { x, y } = p;
			setCell(grid, x, y, "floor");
			while (x !== q.x || y !== q.y) {
				x += dx;
				y += dy;
				setCell(grid, x, y, "floor");
			}
		}
	};
	for (let i = 1; i < rooms.length; i++) corridor(rooms[i - 1], rooms[i]);
	// Um caminho a mais fecha um circuito: a masmorra não fica um corredor só.
	if (rooms.length > 3)
		corridor(rooms[0], rooms[int(rand, 2, rooms.length - 1)]);

	const inRoom = (x: number, y: number) =>
		rooms.some(
			(room) =>
				x >= room.x &&
				x < room.x + room.w &&
				y >= room.y &&
				y < room.y + room.h,
		);
	const tryDoor = (x: number, y: number) => {
		if (cellAt(grid, x, y) !== "floor" || inRoom(x, y)) return;
		if (rand() < 0.75) setCell(grid, x, y, "door");
	};
	for (const room of rooms) {
		for (let x = room.x; x < room.x + room.w; x++) {
			tryDoor(x, room.y - 1);
			tryDoor(x, room.y + room.h);
		}
		for (let y = room.y; y < room.y + room.h; y++) {
			tryDoor(room.x - 1, y);
			tryDoor(room.x + room.w, y);
		}
	}
	dropLooseDoors(grid, "floor");
	return grid;
}

function cave(columns: number, rows: number, seed: number): MapGrid {
	for (let attempt = 0; attempt < 8; attempt++) {
		const rand = seededRandom(seed + attempt * 7919);
		let grid = newGrid(columns, rows, "wall");
		for (let y = 1; y < rows - 1; y++)
			for (let x = 1; x < columns - 1; x++)
				if (rand() > 0.42) setCell(grid, x, y, "floor");
		for (let step = 0; step < 5; step++) {
			const next = newGrid(columns, rows, "wall");
			for (let y = 1; y < rows - 1; y++) {
				for (let x = 1; x < columns - 1; x++) {
					let near = 0;
					let around = 0;
					for (let dy = -2; dy <= 2; dy++) {
						for (let dx = -2; dx <= 2; dx++) {
							if (cellAt(grid, x + dx, y + dy) === "floor") continue;
							around++;
							if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) near++;
						}
					}
					// Nas primeiras voltas, vão grande demais ganha um pilar no meio.
					const wall = near >= 5 || (step < 3 && around <= 2);
					setCell(next, x, y, wall ? "wall" : "floor");
				}
			}
			grid = next;
		}
		const [largest] = walkableRegions(grid);
		if (!largest || largest.length < columns * rows * 0.3) continue;
		closePockets(grid, "wall");
		const ponds = int(rand, 0, 2);
		for (let i = 0; i < ponds; i++)
			pond(grid, rand, 1.5 + rand() * 1.5, "floor");
		return grid;
	}
	// Semente azarada oito vezes seguidas: um salão simples, ainda jogável.
	const grid = newGrid(columns, rows, "wall");
	for (let y = 2; y < rows - 2; y++)
		for (let x = 2; x < columns - 2; x++) setCell(grid, x, y, "floor");
	return grid;
}

function forest(columns: number, rows: number, rand: Random): MapGrid {
	const grid = newGrid(columns, rows, "grass");
	const clumps = Math.round((columns * rows) / 36);
	for (let i = 0; i < clumps; i++) {
		blob(
			grid,
			rand,
			int(rand, 0, columns - 1),
			int(rand, 0, rows - 1),
			1 + rand() * 1.8,
			(x, y) => setCell(grid, x, y, "tree"),
		);
	}
	closePockets(grid, "tree");
	if (rand() < 0.7) pond(grid, rand, 2 + rand() * 1.5, "grass");

	const centreX = Math.floor(columns / 2) + int(rand, -2, 2);
	const centreY = Math.floor(rows / 2) + int(rand, -2, 2);
	const clearing = Math.min(columns, rows) / 4.5;
	blob(grid, rand, centreX, centreY, clearing, (x, y) => {
		if (cellAt(grid, x, y) === "tree") setCell(grid, x, y, "grass");
	});

	// A trilha cruza o mapa da esquerda para a direita, passando pela clareira.
	let y = int(rand, 2, rows - 3);
	const exitY = int(rand, 2, rows - 3);
	const lay = (x: number, py: number) => {
		setCell(grid, x, py, "path");
		for (const [dx, dy] of [
			[0, -1],
			[0, 1],
			[-1, 0],
			[1, 0],
		])
			if (cellAt(grid, x + dx, py + dy) === "tree")
				setCell(grid, x + dx, py + dy, "grass");
	};
	for (let x = 0; x < columns; x++) {
		const goal = x < centreX ? centreY : exitY;
		const left = Math.max(1, (x < centreX ? centreX : columns) - x);
		const pull = Math.abs(goal - y) >= left ? 1 : rand() < 0.45 ? 1 : 0;
		lay(x, y);
		if (pull && goal !== y) {
			y += Math.sign(goal - y);
			lay(x, y);
		}
	}
	closePockets(grid, "tree");
	return grid;
}

function doorsHold(grid: MapGrid): boolean {
	const before = grid.cells.filter((cell) => cell === "door").length;
	const copy = { ...grid, cells: [...grid.cells] };
	dropLooseDoors(copy, "wood");
	return copy.cells.filter((cell) => cell === "door").length === before;
}

function building(columns: number, rows: number, rand: Random): MapGrid | null {
	const grid = newGrid(columns, rows, "grass");
	const x0 = 3;
	const y0 = 2;
	const x1 = columns - 4;
	const y1 = rows - 4;
	for (let y = y0; y <= y1; y++) {
		for (let x = x0; x <= x1; x++) {
			const shell = x === x0 || x === x1 || y === y0 || y === y1;
			setCell(grid, x, y, shell ? "wall" : "wood");
		}
	}

	const MIN_ROOM = 3;
	const split = (x: number, y: number, w: number, h: number, depth: number) => {
		if (depth > 3) return;
		if (depth > 0 && w * h <= 36 && rand() < 0.5) return;
		const upright = w === h ? rand() < 0.5 : w > h;
		const length = upright ? w : h;
		if (length < MIN_ROOM * 2 + 1) return;
		const options: number[] = [];
		for (let at = MIN_ROOM; at <= length - MIN_ROOM - 1; at++) {
			// A parede nova não pode acabar em cima de uma porta já aberta.
			const a = upright
				? cellAt(grid, x + at, y - 1)
				: cellAt(grid, x - 1, y + at);
			const b = upright
				? cellAt(grid, x + at, y + h)
				: cellAt(grid, x + w, y + at);
			if (a !== "door" && b !== "door") options.push(at);
		}
		if (!options.length) return;
		const at = options[int(rand, 0, options.length - 1)];
		const span = upright ? h : w;
		const door = int(rand, 0, span - 1);
		for (let i = 0; i < span; i++) {
			const cell = i === door ? "door" : "wall";
			if (upright) setCell(grid, x + at, y + i, cell);
			else setCell(grid, x + i, y + at, cell);
		}
		if (upright) {
			split(x, y, at, h, depth + 1);
			split(x + at + 1, y, w - at - 1, h, depth + 1);
		} else {
			split(x, y, w, at, depth + 1);
			split(x, y + at + 1, w, h - at - 1, depth + 1);
		}
	};
	split(x0 + 1, y0 + 1, x1 - x0 - 1, y1 - y0 - 1, 0);

	// A entrada fica na parede de baixo, em frente a um trecho de chão.
	const entrances: number[] = [];
	for (let x = x0 + 1; x < x1; x++)
		if (cellAt(grid, x, y1 - 1) === "wood") entrances.push(x);
	const entrance = entrances[int(rand, 0, entrances.length - 1)];
	setCell(grid, entrance, y1, "door");
	for (let y = y1 + 1; y < rows; y++) setCell(grid, entrance, y, "path");
	if (!isConnected(grid) || !doorsHold(grid)) return null;

	// As árvores do terreno nunca podem ilhar a construção: se ilharem, saem.
	const bare = [...grid.cells];
	const trees = Math.round((columns * rows) / 120);
	for (let i = 0; i < trees; i++) {
		blob(
			grid,
			rand,
			int(rand, 0, columns - 1),
			int(rand, 0, rows - 1),
			1 + rand(),
			(x, y) => {
				const near = x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1;
				if (!near && cellAt(grid, x, y) === "grass")
					setCell(grid, x, y, "tree");
			},
		);
	}
	if (!isConnected(grid)) grid.cells = bare;
	return grid;
}

/** Só a casca da construção, sem cômodos: o plano B que nunca falha. */
function plainBuilding(columns: number, rows: number): MapGrid {
	const grid = newGrid(columns, rows, "grass");
	for (let y = 2; y <= rows - 4; y++) {
		for (let x = 3; x <= columns - 4; x++) {
			const shell = x === 3 || x === columns - 4 || y === 2 || y === rows - 4;
			setCell(grid, x, y, shell ? "wall" : "wood");
		}
	}
	const entrance = Math.floor(columns / 2);
	setCell(grid, entrance, rows - 4, "door");
	for (let y = rows - 3; y < rows; y++) setCell(grid, entrance, y, "path");
	return grid;
}

function buildingWithRooms(
	columns: number,
	rows: number,
	seed: number,
): MapGrid {
	for (let attempt = 0; attempt < 12; attempt++) {
		const grid = building(columns, rows, seededRandom(seed + attempt * 104729));
		if (grid) return grid;
	}
	return plainBuilding(columns, rows);
}

/**
 * Gera um mapa de `columns` × `rows` casas. Mesma entrada, mesmo mapa. Toda
 * casa andável alcança todas as outras (as portas contam como passagem).
 */
export function generateMap(request: MapMakerRequest): GeneratedMap {
	const columns = Math.max(12, Math.round(request.columns));
	const rows = Math.max(10, Math.round(request.rows));
	const seed = request.seed >>> 0;
	const rand = seededRandom(seed);
	const grid =
		request.kind === "dungeon"
			? dungeon(columns, rows, rand)
			: request.kind === "cave"
				? cave(columns, rows, seed)
				: request.kind === "forest"
					? forest(columns, rows, rand)
					: buildingWithRooms(columns, rows, seed);
	return { ...grid, kind: request.kind, seed, segments: gridSegments(grid) };
}

/** Semente nova para "Gerar outro". */
export function randomMapSeed(): number {
	return Math.floor(Math.random() * 0x7fffffff);
}
