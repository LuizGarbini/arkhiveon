import { expect, it } from "vitest";
import {
	planPassageFormation,
	playerLandingOptions,
} from "./passage-formation";
import type { VTTScene } from "./types";

const room = {
	width: 300,
	height: 300,
	mapScale: 1,
	gridType: "square" as const,
	gridSize: 50,
	gridOffsetX: 0,
	gridOffsetY: 0,
};

it("encaixa um token grande perto da borda e evita os espaços ocupados", () => {
	const positions = planPassageFormation(
		room,
		{ x: 0.05, y: 0.05 },
		[
			{ id: "small", sizeCells: 1 },
			{ id: "large", sizeCells: 2 },
		],
		[{ id: "guard", sizeCells: 1, x: 25, y: 25 }],
		[],
	);
	expect(positions).toEqual([
		{ id: "large", x: 50, y: 100 },
		{ id: "small", x: 75, y: 25 },
	]);
});

it("não põe um segundo token do outro lado de uma parede fechada", () => {
	const wall = {
		id: "wall",
		sceneId: "room",
		x1: 50,
		y1: 0,
		x2: 50,
		y2: 50,
		kind: "door" as const,
		isOpen: false,
	};
	const narrowRoom = { ...room, width: 100, height: 50 };
	const members = [
		{ id: "first", sizeCells: 1 },
		{ id: "second", sizeCells: 1 },
	];
	const arrival = { x: 0.25, y: 0.5 };
	expect(
		planPassageFormation(narrowRoom, arrival, members, [], [wall]),
	).toBeNull();
	expect(
		planPassageFormation(
			narrowRoom,
			arrival,
			members,
			[],
			[{ ...wall, isOpen: true }],
		),
	).toHaveLength(2);
});

it("reutiliza a mobília do mapa escalado ao posicionar todos os participantes", () => {
	const base = { ...room, width: 75, height: 50, mapScale: 2 };
	const arrival = { x: 0.5, y: 0.25 };
	const furniture: VTTScene["studioFurniture"] = [
		{ kind: "table", point: arrival, size: 1 / 3, angle: 45 },
	];
	const furnished = { ...base, studioFurniture: furniture };
	const token = { id: "scout", sizeCells: 1 };
	expect(planPassageFormation(base, arrival, [token], [], [])).toEqual([
		{ id: "scout", x: 75, y: 25 },
	]);
	const formation = planPassageFormation(furnished, arrival, [token], [], []);
	expect(formation).toEqual([{ id: "scout", x: 25, y: 75 }]);
	expect(playerLandingOptions(furnished, arrival, [], [])[0]).toEqual({
		x: 25,
		y: 75,
	});
	expect(
		planPassageFormation(
			furnished,
			arrival,
			[{ id: "large", sizeCells: 2 }],
			[],
			[],
		),
	).toBeNull();
});

it("permite um token maior ao lado da mobília quando cabe em uma área livre", () => {
	const furnished = {
		...room,
		studioFurniture: [
			{ kind: "bed" as const, point: { x: 0.5, y: 0.5 }, size: 0.2, angle: 90 },
		],
	};
	const arrival = { x: 0.5, y: 0.5 };
	const position = planPassageFormation(
		furnished,
		arrival,
		[{ id: "large", sizeCells: 2 }],
		[],
		[],
	)?.[0];
	expect(position).toBeDefined();
	expect(
		Math.max(
			Math.abs((position?.x ?? 0) - 150),
			Math.abs((position?.y ?? 0) - 150),
		),
	).toBeGreaterThanOrEqual(100);
});
