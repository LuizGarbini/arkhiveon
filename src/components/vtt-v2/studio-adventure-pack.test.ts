import { describe, expect, it } from "vitest";
import { FAROL_ADVENTURE } from "./studio-adventure-farol";
import { FORJA_ADVENTURE } from "./studio-adventure-forja";
import {
	adventureContents,
	adventureFileOf,
	copyAdventureMaps,
	readAdventureFile,
} from "./studio-adventure-pack";
import {
	isStudioEnemySpace,
	studioGeneratedEnemies,
	studioMapCast,
	studioMapDiscoveries,
} from "./studio-generated-play";
import {
	isStudioRoomFloor,
	type StudioMap,
	tileAt,
	validStudioEntry,
} from "./studio-model";

const packs = [FAROL_ADVENTURE, FORJA_ADVENTURE];

/** Casas a que se chega andando, com as portas abertas e sem entrar na água. */
function walkable(map: StudioMap) {
	const key = ({ col, row }: { col: number; row: number }) => `${col},${row}`;
	const start = tileAt(map.token, map);
	const seen = new Set([key(start)]);
	const queue = [start];
	for (const { col, row } of queue)
		for (const [dx, dy] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1],
		]) {
			const next = { col: col + dx, row: row + dy };
			const tile = map.tiles[key(next)];
			if (seen.has(key(next)) || !(isStudioRoomFloor(tile) || tile === "door"))
				continue;
			seen.add(key(next));
			queue.push(next);
		}
	return (point: StudioMap["token"], reach = 0) =>
		[...seen].some((cell) => {
			const [col, row] = cell.split(",").map(Number);
			return (
				Math.hypot(
					(col + 0.5) / map.width - point.x,
					((row + 0.5) / map.height - point.y) * (map.height / map.width),
				) *
					map.width <=
				Math.max(reach, 0.71)
			);
		});
}

describe.each(packs)("$title", (pack) => {
	const maps = pack.maps();

	it.each(maps)("$name pode ser jogada do começo ao fim", (map) => {
		const reaches = walkable(map);
		expect(validStudioEntry(map, map.token)).toBe(true);
		for (const door of map.doors ?? []) {
			expect(validStudioEntry(map, door.point), door.label).toBe(true);
			expect(reaches(door.point), door.label).toBe(true);
		}
		for (const member of map.cast ?? []) {
			expect(isStudioEnemySpace(map, member.point), member.name).toBe(true);
			expect(reaches(member.point), member.name).toBe(true);
		}
		const clues = studioMapDiscoveries(map);
		// Nenhuma pista escrita pode sumir por estar em lugar inválido.
		expect(clues).toHaveLength(
			Object.keys(map.objectDiscoveries ?? {}).length +
				studioMapCast(map, "npc").filter(({ talk }) => talk).length,
		);
		for (const { fields, point } of clues)
			expect(reaches(point, fields.radius_cells), fields.label).toBe(true);
		expect(studioGeneratedEnemies(map)).toHaveLength(
			(map.cast ?? []).filter(({ side }) => side === "enemy").length,
		);
	});

	it("liga todas as cenas, com volta", () => {
		const ids = new Set(maps.map(({ id }) => id));
		for (const { id, doors } of maps)
			for (const { target } of doors ?? []) {
				if (!("mapId" in target)) throw new Error("Passagem sem cena pronta");
				expect(ids.has(target.mapId)).toBe(true);
				const back = maps.find((map) => map.id === target.mapId)?.doors;
				expect(
					back?.some(
						(door) => "mapId" in door.target && door.target.mapId === id,
					),
				).toBe(true);
			}
	});

	it("volta igual depois de salvar em arquivo e abrir", () => {
		const file = adventureFileOf(pack);
		const reading = readAdventureFile(file);
		if (!reading.ok) throw new Error(reading.issues.join("\n"));
		expect(JSON.parse(JSON.stringify(reading.adventure.maps))).toEqual(
			JSON.parse(file).maps,
		);
		expect(adventureContents(reading.adventure.maps)).toEqual(
			adventureContents(maps),
		);
	});

	it("cria cópias independentes", () => {
		const first = copyAdventureMaps(maps);
		const second = copyAdventureMaps(maps);
		const ids = [...maps, ...first, ...second].map(({ id }) => id);
		expect(new Set(ids).size).toBe(maps.length * 3);
		for (const copy of [first, second])
			for (const { doors, locationGroup } of copy) {
				expect(copy.some(({ id }) => id === locationGroup)).toBe(true);
				for (const { target } of doors ?? [])
					expect(
						"mapId" in target && copy.some(({ id }) => id === target.mapId),
					).toBe(true);
			}
	});
});

it("o farol começa apagado e pode ser aceso na mesa", () => {
	const tower = FAROL_ADVENTURE.maps().at(-1);
	expect(tower?.effects.filter(({ playerToggle }) => playerToggle)).toEqual([
		expect.objectContaining({ name: "Luz do farol", lightLevel: "dark" }),
	]);
});

describe("leitura de arquivo", () => {
	const source = () => JSON.parse(adventureFileOf(FORJA_ADVENTURE));
	const issuesOf = (value: unknown) => {
		const reading = readAdventureFile(
			typeof value === "string" ? value : JSON.stringify(value),
		);
		return reading.ok ? [] : reading.issues;
	};

	it("recusa arquivo cortado, de outro tipo ou de outra versão", () => {
		const whole = adventureFileOf(FORJA_ADVENTURE);
		expect(issuesOf(whole.slice(0, whole.length / 2))).toEqual([
			"O arquivo está incompleto ou não é uma aventura.",
		]);
		expect(issuesOf({ ...source(), format: "outro" })).toContain(
			"Este arquivo não é uma aventura.",
		);
		expect(issuesOf({ ...source(), version: 2 })).toContain(
			"A aventura foi feita para outra versão do Arkhiveon.",
		);
	});

	it("recusa passagem para cena ausente", () => {
		const file = source();
		file.maps.pop();
		expect(issuesOf(file)[0]).toMatch(/leva a uma cena que não veio/);
	});

	it("recusa imagem de endereço externo", () => {
		const file = source();
		file.maps[0].background = "https://example.com/rastreio.png";
		expect(issuesOf(file)).toEqual(["Dado inválido em maps › 0 › background."]);
	});

	it("descarta vínculos com a campanha de origem", () => {
		const file = source();
		const [clue] = Object.values(file.maps[0].objectDiscoveries) as Record<
			string,
			unknown
		>[];
		clue.lore_id = "da-outra-campanha";
		clue.item_id = "da-outra-campanha";
		const reading = readAdventureFile(JSON.stringify(file));
		expect(reading.ok).toBe(true);
		expect(JSON.stringify(reading)).not.toContain("da-outra-campanha");
	});
});
