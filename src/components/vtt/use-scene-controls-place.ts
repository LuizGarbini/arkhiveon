import { useCombatStore } from "@/lib/vtt/combat-store";
import { useMoveStore } from "@/lib/vtt/move-store";
import { useNotesStore } from "@/lib/vtt/notes-store";
import { useRollStore } from "@/lib/vtt/roll-store";

/**
 * Onde ficam os comandos flutuantes da cena. Com um painel lateral
 * aberto, eles vão para o lado dele: no canto cobririam os dados, as notas e o
 * botão Rolar. A largura acompanha a de cada painel: rolagens em
 * vtt-feed-panel.tsx; combate, notas e movimentos têm 20rem.
 */
export function useSceneControlsPlace(): string {
	const feedOpen = useRollStore((state) => state.panelOpen);
	const combatOpen = useCombatStore((state) => state.panelOpen);
	const notesOpen = useNotesStore((state) => state.panelOpen);
	const movesOpen = useMoveStore((state) => state.panelOpen);
	if (combatOpen || notesOpen || movesOpen)
		return "right-3 max-w-[calc(100%-1.5rem)] md:right-[21.5rem] md:max-w-[calc(100%-26.5rem)]";
	return feedOpen
		? "right-3 max-w-[calc(100%-1.5rem)] md:right-[calc(min(28rem,100vw-6.5rem)+1.5rem)] md:max-w-[calc(100%-34.5rem)]"
		: "right-3 max-w-[calc(100%-1.5rem)]";
}

/** As salvaguardas saem do lado dos painéis da direita para nunca cobri-los. */
export function useSavesPlace(): string {
	const feedOpen = useRollStore((state) => state.panelOpen);
	const combatOpen = useCombatStore((state) => state.panelOpen);
	if (feedOpen)
		return "right-3 md:right-[calc(min(28rem,100vw-6.5rem)+1.5rem)] md:max-w-[calc(100%-34.5rem)]";
	return combatOpen ? "right-3 md:right-[21.5rem]" : "right-3";
}
