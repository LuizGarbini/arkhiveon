import { beforeEach, describe, expect, it } from "vitest";
import { useCombatStore } from "./combat-store";
import { useMoveStore } from "./move-store";
import { useNotesStore } from "./notes-store";
import { clearRightPanelForLibrary, openRightPanel } from "./right-panel";
import { useRollStore } from "./roll-store";
import { useVTTStore } from "./vtt-store";

const panels = () => ({
	combat: useCombatStore.getState().panelOpen,
	feed: useRollStore.getState().panelOpen,
	moves: useMoveStore.getState().panelOpen,
	notes: useNotesStore.getState().panelOpen,
});
const closed = { combat: false, feed: false, moves: false, notes: false };

describe("painéis da direita e Biblioteca", () => {
	beforeEach(() => {
		useVTTStore.getState().setShowRosterDrawer(false);
		clearRightPanelForLibrary();
	});

	it("abrir um painel fecha os outros", () => {
		openRightPanel("combat");
		openRightPanel("feed");
		expect(panels()).toEqual({ ...closed, feed: true });
	});

	it("abrir a Biblioteca fecha o painel aberto, em qualquer largura", () => {
		openRightPanel("feed");
		useVTTStore.getState().setShowRosterDrawer(true);
		expect(panels()).toEqual(closed);
		expect(useVTTStore.getState().showRosterDrawer).toBe(true);
	});

	it("abrir um painel fecha a Biblioteca, que ficaria na frente dele", () => {
		useVTTStore.getState().setShowRosterDrawer(true);
		openRightPanel("combat");
		expect(useVTTStore.getState().showRosterDrawer).toBe(false);
		expect(panels()).toEqual({ ...closed, combat: true });
	});

	it("vale também para quem abre o painel sem passar pela barra", () => {
		useVTTStore.getState().setShowRosterDrawer(true);
		useRollStore.getState().setPanelOpen(true);
		expect(useVTTStore.getState().showRosterDrawer).toBe(false);
	});

	it("fechar a Biblioteca não mexe no painel aberto", () => {
		openRightPanel("notes");
		useVTTStore.getState().setShowRosterDrawer(false);
		expect(panels()).toEqual({ ...closed, notes: true });
	});
});
