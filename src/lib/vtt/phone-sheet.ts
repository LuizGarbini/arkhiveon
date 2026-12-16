import { cameraCenteredOn } from "./camera-pull";
import { clampPlanZoom } from "./viewport";
import { useVTTStore } from "./vtt-store";

/**
 * Atalhos da mesa no telefone que atravessam a ficha: abrir direto na aba das
 * magias e devolver o mapa já enquadrado para marcar a área.
 */
const FRESH_MS = 1000;
let askedAt = Number.NEGATIVE_INFINITY;

/** A ficha abre na aba de ataques e magias, com o cabeçalho recolhido. */
export function openSheetAtSpells(tokenId: string) {
	askedAt = performance.now();
	useVTTStore.getState().setShowCharacterSheetId(tokenId);
}
export const spellsAsked = () => performance.now() - askedAt < FRESH_MS;

/** Casas que cabem no lado menor da tela ao mirar, com folga para a área inteira. */
const AIM_CELLS = 14;

/** Aproxima o bastante para acertar a casa com o dedo, com quem lança no centro. */
export function frameCaster(tokenId: string | undefined) {
	const board = useVTTStore.getState();
	const token = board.tokens.find(({ id }) => id === tokenId);
	const scene = board.scenes.find(({ id }) => id === token?.sceneId);
	if (!token || !scene || !(scene.gridSize > 0)) return;
	const screen = { width: window.innerWidth, height: window.innerHeight };
	const { scale } = board.viewport;
	const near =
		Math.min(screen.width, screen.height) / (AIM_CELLS * scene.gridSize);
	if (scale >= near) return;
	board.setViewport(cameraCenteredOn(token, clampPlanZoom(near), screen));
}
