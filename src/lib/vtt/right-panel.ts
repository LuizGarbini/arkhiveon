import { useCombatStore } from "./combat-store";
import { useMoveStore } from "./move-store";
import { useNotesStore } from "./notes-store";
import { flushAllNotes } from "./notes-sync";
import { useRollStore } from "./roll-store";
import { useVTTStore } from "./vtt-store";

/**
 * A Biblioteca abre no mesmo canto de combate, chat, movimentos e notas, e fica
 * na frente deles: abri-la fecha o painel que estiver aberto.
 */
export function clearRightPanelForLibrary() {
	void flushAllNotes();
	for (const store of [useCombatStore, useRollStore, useNotesStore])
		if (store.getState().panelOpen) store.getState().setPanelOpen(false);
	const moves = useMoveStore.getState();
	if (moves.panelOpen) moves.setPanelOpen(false);
	moves.focusMove(null);
}

// Vale para qualquer caminho que abra um dos dois lados (atalho, aviso, ficha
// chegando pela URL), não só para os botões da barra.
useVTTStore.subscribe((state, previous) => {
	if (state.showRosterDrawer && !previous.showRosterDrawer)
		clearRightPanelForLibrary();
});
for (const store of [useCombatStore, useRollStore, useMoveStore, useNotesStore])
	store.subscribe((state, previous) => {
		if (!state.panelOpen || previous.panelOpen) return;
		const table = useVTTStore.getState();
		if (table.showRosterDrawer) table.setShowRosterDrawer(false);
	});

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
