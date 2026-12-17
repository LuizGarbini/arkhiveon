import { useCombatStore } from "./combat-store";
import { useMoveStore } from "./move-store";
import { useNotesStore } from "./notes-store";
import { flushAllNotes } from "./notes-sync";
import { useRollStore } from "./roll-store";

/** No celular os painéis são folhas na frente de tudo: a Biblioteca os fecha. */
export function clearRightPanelForLibrary() {
	if (!window.matchMedia?.("(max-width: 639px)").matches) return;
	void flushAllNotes();
	for (const store of [useCombatStore, useRollStore, useNotesStore])
		store.getState().setPanelOpen(false);
	const moves = useMoveStore.getState();
	moves.setPanelOpen(false);
	moves.focusMove(null);
}

/** Combate, chat, movimentos e notas ocupam o mesmo lado: abrir um fecha os outros. */
export function openRightPanel(panel: "combat" | "feed" | "moves" | "notes") {
	const combat = useCombatStore.getState();
	const feed = useRollStore.getState();
	const moves = useMoveStore.getState();
	const notes = useNotesStore.getState();
	const open = {
		combat: combat.panelOpen,
		feed: feed.panelOpen,
		moves: moves.panelOpen,
		notes: notes.panelOpen,
	}[panel];
	// Trocar de painel não pode perder o que acabou de ser digitado numa nota.
	void flushAllNotes();
	combat.setPanelOpen(panel === "combat" && !open);
	feed.setPanelOpen(panel === "feed" && !open);
	moves.setPanelOpen(panel === "moves" && !open);
	notes.setPanelOpen(panel === "notes" && !open);
	if (panel !== "moves" || open) moves.focusMove(null);
}
