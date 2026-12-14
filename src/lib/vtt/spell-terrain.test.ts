import { describe, expect, it } from "vitest";
import { spellTerrain } from "./spell-terrain";
import {
	pointInPolygon,
	spellAreaPolygon,
	spellTemplateIdAtPoint,
	tokensInSpellTemplate,
	type VTTSpellTemplate,
	type VTTTemplateKind,
} from "./template-math";
import type { VTTWall } from "./walls";

const scene = { id: "cripta", width: 500, height: 400, mapScale: 2 };
const door: VTTWall = {
	id: "porta",
	sceneId: scene.id,
	x1: 500,
	y1: 0,
	x2: 500,
	y2: 800,
	kind: "door",
};
const spell: VTTSpellTemplate = {
	id: "luz",
	kind: "sphere",
	originX: 400,
	originY: 350,
	targetX: 700,
	targetY: 350,
	sizeCells: 6,
	color: "white",
	respectWalls: true,
};
const terrain = (walls: VTTWall[]) => spellTerrain(scene, walls, true);
const near = { x: 450, y: 351, layer: "token" as const, sizeCells: 1 };
const far = { ...near, x: 580 };
const kinds: VTTTemplateKind[] = ["line", "sphere", "cone15", "cone60", "cube"];

describe("Propagação de magias a partir da origem", () => {
	it.each(kinds)(
		"usa o mesmo contorno para a área, o clique 2D e a lista de alvos de %s",
		(kind) => {
			const mold = { ...spell, kind };
			const closed = terrain([door]);
			const open = terrain([{ ...door, isOpen: true }]);
			const result = spellAreaPolygon(mold, 50, closed);
			expect(Math.max(...result.map(({ x }) => x))).toBeCloseTo(500);
			expect(spellTemplateIdAtPoint([mold], far, 50, closed)).toBeNull();
			expect(spellTemplateIdAtPoint([mold], near, 50, closed)).toBe(mold.id);
			expect(tokensInSpellTemplate(mold, 50, [near, far], closed)).toEqual([
				near,
			]);
			expect(tokensInSpellTemplate(mold, 50, [near, far], open)).toEqual([
				near,
				far,
			]);
			expect(spellTemplateIdAtPoint([mold], far, 50, open)).toBe(mold.id);
		},
	);
	it("mantém a sombra dos dois batentes mesmo em uma abertura estreita fora do eixo", () => {
		const slit = terrain([
			{ ...door, kind: "wall", y2: 352 },
			{ ...door, id: "sul", kind: "wall", y1: 354 },
		]);
		const points = spellAreaPolygon(spell, 50, slit);
		expect(pointInPolygon({ x: 600, y: 356 }, points)).toBe(true);
		expect(pointInPolygon({ x: 600, y: 353 }, points)).toBe(false);
		expect(pointInPolygon({ x: 600, y: 359 }, points)).toBe(false);
		expect(
			tokensInSpellTemplate(spell, 50, [{ ...far, x: 600, y: 354 }], slit),
		).toHaveLength(0);
	});
	it("protege o centro de uma miniatura grande mesmo quando o círculo passa pela parede", () => {
		const giant = { ...far, x: 510, sizeCells: 4 };
		expect(tokensInSpellTemplate(spell, 50, [giant], terrain([door]))).toEqual(
			[],
		);
		expect(tokensInSpellTemplate(spell, 50, [giant], terrain([]))).toEqual([
			giant,
		]);
	});
	it("considera janelas fechadas, ignora segmentos nulos e outras cenas", () => {
		const window: VTTWall = { ...door, kind: "window" };
		const opened = terrain([
			{ ...window, isOpen: true },
			{ ...door, sceneId: "outra" },
			{ ...door, x1: 400, x2: 400, y1: 350, y2: 350 },
		]);
		expect(spellAreaPolygon(spell, 50, opened)).toHaveLength(32);
		expect(tokensInSpellTemplate(spell, 50, [far], terrain([window]))).toEqual(
			[],
		);
	});
	it("aguarda paredes e recusa a origem na parede sem alterar os moldes livres", () => {
		const blocked = terrain([{ ...door, x1: 400, x2: 400 }]);
		expect(spellAreaPolygon(spell, 50, blocked)).toEqual([]);
		expect(spellAreaPolygon(spell, 50, spellTerrain(scene, [], false))).toEqual(
			[],
		);
		expect(tokensInSpellTemplate(spell, 50, [near])).toEqual([]);
		const legacy = { ...spell, respectWalls: undefined };
		expect(tokensInSpellTemplate(legacy, 50, [near, far], blocked)).toEqual([
			near,
			far,
		]);
		expect(
			spellTemplateIdAtPoint([legacy, spell], far, 50, terrain([door])),
		).toBe(legacy.id);
	});
	it("limita o molde à escala da cena sem fechar os cantos do mapa", () => {
		const points = spellAreaPolygon(
			{ ...spell, originX: 920, originY: 760 },
			50,
			terrain([]),
		);
		expect(points.every((p) => p.x <= 1000 && p.y <= 800)).toBe(true);
		expect(pointInPolygon({ x: 999, y: 799 }, points)).toBe(true);
		expect(pointInPolygon({ x: 1001, y: 799 }, points)).toBe(false);
	});
	it("preserva a interseção interna de duas paredes que se cruzam", () => {
		const barriers = terrain([
			{ ...door, kind: "wall", x1: 450, y1: 300, x2: 550, y2: 400 },
			{ ...door, id: "b", kind: "wall", x1: 550, y1: 300, x2: 450, y2: 400 },
		]);
		const points = spellAreaPolygon({ ...spell, kind: "line" }, 50, barriers);
		expect(pointInPolygon({ x: 499, y: 350 }, points)).toBe(true);
		expect(pointInPolygon({ x: 501, y: 350 }, points)).toBe(false);
	});
});
