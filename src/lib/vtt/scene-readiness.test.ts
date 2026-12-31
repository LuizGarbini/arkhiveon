import { describe, expect, it } from "vitest";
import { countByScene, sceneChecks, sceneReadiness } from "./scene-readiness";

const scene = {
	mapImageUrl: "https://mapas.exemplo.test/cais.webp",
	gridType: "square" as const,
	lightLevel: "dim" as const,
	fogEnabled: false,
	isActive: false,
};

describe("prontidão da cena", () => {
	it("a cena na frente dos jogadores está em jogo", () => {
		expect(
			sceneReadiness({ ...scene, isActive: true }, { walls: 0, tokens: 0 }),
		).toBe("live");
	});

	it("sem mapa é rascunho, mesmo com peças", () => {
		expect(
			sceneReadiness({ ...scene, mapImageUrl: null }, { walls: 3, tokens: 2 }),
		).toBe("draft");
	});

	it("com mapa e sem peças falta pouco; com peças está pronta", () => {
		expect(sceneReadiness(scene, { walls: 0, tokens: 0 })).toBe("almost");
		expect(sceneReadiness(scene, { walls: 0, tokens: 1 })).toBe("ready");
	});

	it("paredes não travam a cena", () => {
		const walls = sceneChecks(scene, { walls: 0, tokens: 1 }).find(
			(check) => check.id === "walls",
		);
		expect(walls).toMatchObject({ done: false, required: false });
	});

	it("a luz aparece com o nome que o mestre escolheu", () => {
		const light = sceneChecks(
			{ ...scene, fogEnabled: true },
			{ walls: 0, tokens: 0 },
		).find((check) => check.id === "light");
		expect(light?.label).toBe("Penumbra, com névoa");
	});

	it("conta linhas por cena", () => {
		const counts = countByScene([
			{ scene_id: "a" },
			{ scene_id: "b" },
			{ scene_id: "a" },
		]);
		expect(counts.get("a")).toBe(2);
		expect(counts.get("c")).toBeUndefined();
	});
});
