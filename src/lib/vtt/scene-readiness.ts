/**
 * O que falta para uma cena ir a jogo, do jeito que o mestre pergunta:
 * tem mapa? tem peça? está na frente dos jogadores? Paredes e luz aparecem
 * na tabela, mas não travam a cena: mapa aberto de floresta não tem parede.
 */
import type { VTTScene } from "./types";

export type SceneCounts = { walls: number; tokens: number };

export type SceneReadinessState = "live" | "ready" | "almost" | "draft";

export type SceneCheck = {
	id: "map" | "grid" | "walls" | "tokens" | "light";
	label: string;
	done: boolean;
	/** Só mapa e peças decidem se a cena está pronta. */
	required: boolean;
	detail: string;
};

export const SCENE_STATE_LABEL: Record<SceneReadinessState, string> = {
	live: "Em jogo",
	ready: "Pronta",
	almost: "Falta pouco",
	draft: "Rascunho",
};

export const LIGHT_LABEL: Record<
	NonNullable<VTTScene["lightLevel"]>,
	string
> = {
	bright: "Dia claro",
	dim: "Penumbra",
	dark: "Escuridão",
};

type ReadinessScene = Pick<
	VTTScene,
	"mapImageUrl" | "gridType" | "lightLevel" | "fogEnabled" | "isActive"
>;

export function sceneChecks(
	scene: ReadinessScene,
	counts: SceneCounts,
): SceneCheck[] {
	const light = LIGHT_LABEL[scene.lightLevel ?? "bright"];
	return [
		{
			id: "map",
			label: "Mapa escolhido",
			done: Boolean(scene.mapImageUrl),
			required: true,
			detail: scene.mapImageUrl ? "Pronto" : "Sem mapa",
		},
		{
			id: "grid",
			label: scene.gridType === "none" ? "Sem grade" : "Grade ligada",
			done: true,
			required: false,
			detail:
				scene.gridType === "none"
					? "Desligada"
					: scene.gridType === "square"
						? "Quadrados"
						: "Hexágonos",
		},
		{
			id: "walls",
			label: "Paredes e portas",
			done: counts.walls > 0,
			required: false,
			detail: counts.walls > 0 ? String(counts.walls) : "Nenhuma",
		},
		{
			id: "tokens",
			label: "Peças na cena",
			done: counts.tokens > 0,
			required: true,
			detail: String(counts.tokens),
		},
		{
			id: "light",
			label: scene.fogEnabled ? `${light}, com névoa` : light,
			done: true,
			required: false,
			detail: light,
		},
	];
}

export function sceneReadiness(
	scene: ReadinessScene,
	counts: SceneCounts,
): SceneReadinessState {
	if (scene.isActive) return "live";
	if (!scene.mapImageUrl) return "draft";
	return counts.tokens > 0 ? "ready" : "almost";
}

/** Conta as linhas por cena a partir de uma lista de `scene_id`. */
export function countByScene(
	rows: readonly { scene_id: string }[],
): Map<string, number> {
	const counts = new Map<string, number>();
	for (const row of rows)
		counts.set(row.scene_id, (counts.get(row.scene_id) ?? 0) + 1);
	return counts;
}
