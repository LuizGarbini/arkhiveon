import art from "@/components/vtt-v2/catalog-art/vulcao-hd.webp";
import { sceneAmbience } from "@/components/vtt-v2/scene-presets";
import type { SceneInteractive } from "./scene-interactives";
import type { VTTScene } from "./types";

export const obsidianScene = {
	name: "Ponte de Obsidiana",
	mapImageUrl: art,
	width: 1536,
	height: 1024,
	gridSize: 51,
} satisfies Partial<VTTScene>;

export const obsidianLava = sceneAmbience
	.volcano()
	.filter(({ kind }) => kind === "lava");

export function createObsidianInteractives(
	scene: Pick<VTTScene, "width" | "height"> = obsidianScene,
): SceneInteractive[] {
	const at = (x: number, y: number) => ({
		id: crypto.randomUUID(),
		x: Math.round(scene.width * x),
		y: Math.round(scene.height * y),
	});
	return [
		{
			...at(0.23, 0.3),
			type: "clue",
			radius: 2,
			skill: "investigation",
			dc: 14,
			reveal:
				"Carta dos vigias\n\nO mecanismo da ponte enfraqueceu. Só cruze pela faixa de pedra junto ao corrimão norte.",
			failureScope: "character",
		},
		{
			...at(0.21, 0.65),
			type: "chest",
			radius: 2,
			loot: [
				{ name: "Fragmento de obsidiana", quantity: 2 },
				{ name: "Poção de cura", quantity: 1 },
			],
		},
		{
			...at(0.76, 0.73),
			type: "drop",
			radius: 1,
			loot: [{ name: "Brasão dos vigias", quantity: 1 }],
		},
		{
			...at(0.5, 0.52),
			type: "trap",
			radius: 1.5,
			damage: 4,
			reveal: "A placa de pedra afunda. Uma rajada de calor atravessa a ponte.",
		},
	];
}
