import { showToast } from "@/components/ui/toast";
import type { VTTToken } from "./types";

const QUIET_MS = 20_000;
const told = new Map<string, number>();

/**
 * Explica por que a peça não obedece. Só para personagens do grupo: num inimigo,
 * não poder mover é o esperado. Uma vez por peça a cada pouco tempo.
 */
export function explainRefusedToken(
	token: Pick<
		VTTToken,
		"id" | "name" | "characterId" | "hasIndependentSheet" | "isLocked"
	>,
	now = Date.now(),
): void {
	if (!token.characterId || token.hasIndependentSheet) return;
	if (now - (told.get(token.id) ?? Number.NEGATIVE_INFINITY) < QUIET_MS) return;
	told.set(token.id, now);
	showToast(
		"info",
		token.isLocked
			? {
					title: `${token.name} está travado`,
					description: "Peça ao mestre para destravar.",
				}
			: {
					title: `Você não joga com ${token.name}`,
					description:
						"O mestre pode entregar o personagem a você em Quem joga, na ficha dele.",
				},
	);
}
