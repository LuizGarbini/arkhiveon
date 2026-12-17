import { expect, it } from "vitest";
import {
	AREA_EFFECTS,
	areaWave,
	readAreaFootprint,
	readAreaImpact,
	suggestAreaEffect,
} from "./area-impact";
import { useVTTStore } from "./vtt-store";

it("recusa cargas inválidas e limita a quantidade de miniaturas", () => {
	const base = { id: "batch", sceneId: "scene", tokenIds: ["a", "a"] };
	expect(readAreaImpact(base)?.tokenIds).toEqual(["a"]);
	expect(readAreaImpact({ ...base, tokenIds: Array(51).fill("a") })).toBeNull();
	expect(readAreaImpact({ ...base, tokenIds: [0] })).toBeNull();
});

it("reproduz o mesmo lote uma vez por cena e limpa o efeito ao sair dela", () => {
	useVTTStore.getState().setActiveSceneId("a");
	const event = { id: "batch", sceneId: "a", tokenIds: ["target"] };
	useVTTStore.getState().showAreaImpact({ ...event, sceneId: "other" });
	expect(useVTTStore.getState().areaImpact).toBeNull();
	useVTTStore.getState().showAreaImpact(event);
	const first = useVTTStore.getState().areaImpact;
	expect(first?.tokenIds).toEqual(["target"]);
	useVTTStore.getState().showAreaImpact(event);
	expect(useVTTStore.getState().areaImpact).toBe(first);
	useVTTStore.getState().setActiveSceneId("other");
	expect(useVTTStore.getState().areaImpact).toBeNull();
});

it("aceita o contorno original sem expor uma geometria malformada ao renderer", () => {
	const area = {
		origin: { x: 0, y: 0 },
		points: [
			{ x: 0, y: 0 },
			{ x: 40, y: 0 },
			{ x: 0, y: 40 },
		],
	};
	expect(readAreaFootprint(area)).toEqual(area);
	const base = { id: "batch", sceneId: "scene", tokenIds: ["alvo"] };
	expect(readAreaImpact({ ...base, footprint: area })).toEqual({
		...base,
		footprint: area,
	});
	expect(
		readAreaImpact({
			...base,
			footprint: { ...area, origin: { x: Infinity, y: 0 } },
		}),
	).toEqual(base);
	expect(
		readAreaFootprint({ ...area, points: Array(65).fill({ x: 0, y: 0 }) }),
	).toBeNull();
});

it("sugere efeitos conhecidos e aceita apenas identificadores válidos da sala", () => {
	expect(suggestAreaEffect(" MÃOS FLAMEJANTES ")).toBe("fire");
	expect(suggestAreaEffect("Cone of Cold")).toBe("frost");
	expect(suggestAreaEffect("Relâmpago")).toBe("lightning");
	expect(suggestAreaEffect("Proteção contra fogo")).toBe("arcane");
	const base = { id: "onda", sceneId: "sala", tokenIds: ["guard"] };
	for (const effect of Object.keys(AREA_EFFECTS))
		expect(readAreaImpact({ ...base, effect })).toEqual({ ...base, effect });
	for (const effect of [
		"__proto__",
		"constructor",
		"roxo",
		{ color: "injetado" },
	])
		expect(readAreaImpact({ ...base, effect })).toEqual(base);
});

it("sincroniza a chegada com a frente de onda e limita o atraso para alvos que se moveram", () => {
	const origin = { x: 20, y: 30 };
	const edge = { x: 80, y: 110 };
	const area = { origin, points: [origin, { x: 80, y: 30 }, edge] };
	const wave = areaWave(area, "frost");
	const arrival = AREA_EFFECTS.frost.duration / AREA_EFFECTS.frost.speed;
	expect(wave.delayAt(origin)).toBe(0);
	expect(wave.delayAt({ x: 50, y: 70 })).toBeCloseTo(arrival / 2);
	expect(wave.delayAt(edge)).toBeCloseTo(arrival);
	expect(wave.delayAt({ x: 300, y: 900 })).toBeCloseTo(arrival);
	expect(areaWave(area, "lightning").delayAt(edge)).toBeLessThan(arrival);
	expect(areaWave().delayAt(edge)).toBe(0);
	expect(
		areaWave({ origin, points: [origin, origin, origin] }).delayAt(edge),
	).toBe(0);
});
