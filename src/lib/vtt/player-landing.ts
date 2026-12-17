import { useRPGStore } from "@/lib/store";
import { worldPointOnScreen } from "./camera-pull";
import { playerLandingOptions } from "./passage-formation";
import { studioEntrance } from "./studio-environment";
import type { VTTScene } from "./types";
import { useVTTStore } from "./vtt-store";
import type { WallPoint } from "./walls";

/** Onde a cena recebe quem chega. Mapa sem entrada marcada não tem. */
export function sceneArrival(scene: VTTScene): WallPoint | undefined {
	return (
		scene.publicationArrival ??
		scene.studioEntryPoint ??
		studioEntrance(scene) ??
		undefined
	);
}

/**
 * Casas livres perto do ponto de chegada, na ordem de preferência. `undefined`
 * quando a cena não tem chegada marcada.
 */
export function arrivalLanding(scene: VTTScene): WallPoint[] | undefined {
	const arrival = sceneArrival(scene);
	if (!arrival) return undefined;
	const { tokens, walls, wallsStatus } = useVTTStore.getState();
	if (wallsStatus !== "ready")
		throw new Error(
			"Aguardando as paredes da cena. Tente colocar a miniatura novamente.",
		);
	return playerLandingOptions(
		scene,
		arrival,
		tokens.filter(
			({ sceneId, layer }) => sceneId === scene.id && layer === "token",
		),
		walls.filter(({ sceneId }) => sceneId === scene.id),
	);
}

export const NO_LANDING_SPACE =
	"Não há espaço perto da chegada. Peça ao mestre para liberar uma casa.";

/**
 * O mestre que coloca a ficha de um jogador com a chegada à vista põe a peça
 * nela. Olhando para outro canto do mapa, ela cai onde ele está olhando.
 */
export function staffLanding(
	scene: VTTScene,
	characterId: string | null | undefined,
	staffId: string | undefined,
): WallPoint | undefined {
	const arrival = sceneArrival(scene);
	const owner = useRPGStore
		.getState()
		.characters.find(({ id }) => id === characterId)?.createdBy;
	const { viewport, wallsStatus } = useVTTStore.getState();
	if (!arrival || !owner || owner === staffId || wallsStatus !== "ready")
		return undefined;
	const point = {
		x: arrival.x * scene.width * scene.mapScale,
		y: arrival.y * scene.height * scene.mapScale,
	};
	const screen = { width: window.innerWidth, height: window.innerHeight };
	if (!worldPointOnScreen(point, viewport, screen)) return undefined;
	return arrivalLanding(scene)?.[0];
}
