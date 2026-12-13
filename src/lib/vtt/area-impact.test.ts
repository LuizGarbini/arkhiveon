import { expect, it } from "vitest";
import { readAreaFootprint, readAreaImpact } from "./area-impact";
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
