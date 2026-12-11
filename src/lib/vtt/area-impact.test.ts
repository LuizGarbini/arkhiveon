import { expect, it } from "vitest";
import { readAreaImpact } from "./area-impact";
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
