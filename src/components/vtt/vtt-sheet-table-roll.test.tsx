// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import { useRollStore } from "@/lib/vtt/roll-store";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";

const feed = vi.hoisted(() => ({
	rollOnTable: vi.fn(),
}));
vi.mock("@/lib/vtt/feed-sync", () => ({ rollOnTable: feed.rollOnTable }));
// O dado 3D "termina" mostrando a face recebida (a do servidor, se houver).
vi.mock("@/components/dice-roll-overlay", () => ({
	DiceRollOverlay: ({
		open,
		onComplete,
	}: {
		open: boolean;
		onComplete: (n: number) => void;
	}) =>
		open ? (
			<button type="button" onClick={() => onComplete(12)}>
				terminar rolagem
			</button>
		) : null,
}));

import { VTTSheetDrawer } from "./vtt-sheet-drawer";

const token = {
	id: "t1",
	sceneId: "scene-1",
	name: "Thorin",
	characterId: "c-thorin",
	layer: "token",
	x: 0,
	y: 0,
	sizeCells: 1,
	rotation: 0,
	elevation: 0,
	hpCurrent: 30,
	hpMax: 40,
	conditions: [],
	auras: [],
	visionRange: 0,
	isLocked: false,
	isHidden: false,
	controlledBy: [],
} as VTTToken;

const thorin = {
	id: "c-thorin",
	system: "dnd5e",
	characterName: "Thorin",
	race: "Anão",
	class: "Guerreiro",
	level: 5,
	strength: 16,
	dexterity: 12,
	constitution: 16,
	intelligence: 8,
	wisdom: 13,
	charisma: 10,
	speed: 9,
	health: 30,
	healthMax: 40,
} as unknown as Character;

beforeEach(() => {
	feed.rollOnTable.mockReset();
	localStorage.clear();
	Object.assign(window, { innerWidth: 1440, innerHeight: 900 });
	window.matchMedia = ((q: string) => ({
		matches: false,
		media: q,
		addEventListener: () => {},
		removeEventListener: () => {},
	})) as unknown as typeof window.matchMedia;
	useRPGStore.setState({
		characters: [thorin],
		campaignLoadStatus: "ready",
		activeCampaignId: "camp-1",
	});
	useVTTStore.setState({
		isGM: false,
		activeSceneId: "scene-1",
		tokens: [token],
		showCharacterSheetId: null,
		openSheetIds: [],
	});
	useVTTStore.getState().setShowCharacterSheetId("t1");
});

afterEach(() => {
	cleanup();
	useRollStore.getState().reset();
});

describe("rolagem da ficha no chat da mesa", () => {
	it("com o feed no ar, o servidor rola com rótulo e só a bandeja da mesa mostra o dado", async () => {
		useRollStore.setState({ status: "ready" });
		feed.rollOnTable.mockResolvedValue({ ok: true, total: 17 });
		render(<VTTSheetDrawer onUpdateToken={async () => {}} />);

		fireEvent.click(screen.getByRole("button", { name: "Rolar Força (+3)" }));
		expect(feed.rollOnTable).toHaveBeenCalledWith({
			campaignId: "camp-1",
			sceneId: "scene-1",
			formula: "1d20+3",
			secret: false,
			characterId: "c-thorin",
			label: "Força",
		});
		expect(await screen.findByText("FOR: 14 + 3 = 17")).toBeTruthy();
		expect(screen.queryByText("terminar rolagem")).toBeNull();
		expect(screen.getByText("no chat da mesa")).toBeTruthy();
	});

	it("enquanto o servidor rola, os botões de rolar ficam desabilitados", async () => {
		useRollStore.setState({ status: "ready" });
		let finish: (value: unknown) => void = () => {};
		feed.rollOnTable.mockReturnValue(
			new Promise((resolve) => {
				finish = resolve;
			}),
		);
		render(<VTTSheetDrawer onUpdateToken={async () => {}} />);
		const forca = screen.getByRole("button", { name: "Rolar Força (+3)" });
		fireEvent.click(forca);
		fireEvent.click(forca);
		expect(feed.rollOnTable).toHaveBeenCalledTimes(1);
		expect((forca as HTMLButtonElement).disabled).toBe(true);
		finish({ ok: true, total: 9 });
		expect(await screen.findByText("FOR: 6 + 3 = 9")).toBeTruthy();
		expect((forca as HTMLButtonElement).disabled).toBe(false);
	});

	it("sem feed (ou se o servidor falhar), rola só nesta tela como antes", async () => {
		render(<VTTSheetDrawer onUpdateToken={async () => {}} />);
		fireEvent.click(screen.getByRole("button", { name: "Rolar Força (+3)" }));
		expect(feed.rollOnTable).not.toHaveBeenCalled();
		fireEvent.click(screen.getByText("terminar rolagem"));
		expect(screen.getByText("FOR: 12 + 3 = 15")).toBeTruthy();
		expect(screen.queryByText("no chat da mesa")).toBeNull();

		cleanup();
		useRollStore.setState({ status: "ready" });
		feed.rollOnTable.mockResolvedValue({ ok: false, message: "falhou" });
		render(<VTTSheetDrawer onUpdateToken={async () => {}} />);
		fireEvent.click(screen.getByRole("button", { name: "Rolar Força (+3)" }));
		expect(await screen.findByText("terminar rolagem")).toBeTruthy();
	});
});

describe("Ordem Paranormal na mesa", () => {
	function openAgent(agility: number) {
		useRPGStore.setState({
			characters: [
				{
					...thorin,
					system: "ordem",
					strength: 2,
					systemAttributes: { agility, intellect: 1, presence: 1, vigor: 1 },
				} as unknown as Character,
			],
		});
		render(<VTTSheetDrawer onUpdateToken={async () => {}} />);
	}

	it("rola tantos d20 quanto o atributo e vale o maior", async () => {
		useRollStore.setState({ status: "ready" });
		feed.rollOnTable.mockResolvedValue({
			ok: true,
			total: 30,
			rolls: [4, 17, 9],
		});
		openAgent(3);
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar Agilidade (3d20)" }),
		);
		expect(feed.rollOnTable).toHaveBeenCalledWith(
			expect.objectContaining({
				formula: "3d20",
				label: "Agilidade · maior de 3d20",
			}),
		);
		// O dado da bandeja é um só; o que vale entre os três é o 17.
		expect(await screen.findByText("AGI: 17 = 17")).toBeTruthy();
	});

	it("atributo 0 rola 2d20 e vale o menor", async () => {
		useRollStore.setState({ status: "ready" });
		feed.rollOnTable.mockResolvedValue({ ok: true, total: 21, rolls: [17, 4] });
		openAgent(0);
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar Agilidade (2d20 (menor))" }),
		);
		expect(await screen.findByText("AGI: 4 = 4")).toBeTruthy();
	});

	it("sem os dados do servidor, não inventa resultado", async () => {
		useRollStore.setState({ status: "ready" });
		feed.rollOnTable.mockResolvedValue({ ok: true, total: 30 });
		openAgent(3);
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar Agilidade (3d20)" }),
		);
		expect(await screen.findByText(/veja o resultado/)).toBeTruthy();
		expect(screen.queryByText("terminar rolagem")).toBeNull();
	});

	function openFull(extra: Partial<Character> = {}) {
		const updateCharacter = vi.fn().mockResolvedValue(undefined);
		useRPGStore.setState({
			activeCampaignId: "camp-1",
			campaigns: [{ id: "camp-1", myRole: "owner" }] as never,
			updateCharacter,
			characters: [
				{
					...thorin,
					system: "ordem",
					strength: 2,
					systemAttributes: { agility: 3, intellect: 0 },
					customFields: { pericias: { Luta: 10, Iniciativa: 5 } },
					sanity: 20,
					sanityMax: 45,
					systemFields: { pe: "8", peMax: "8", nex: "40" },
					spellsList: [
						{ id: "r1", name: "Cicatrização", level: 1, school: "Sangue" },
					],
					...extra,
				} as unknown as Character,
			],
		});
		render(<VTTSheetDrawer onUpdateToken={async () => {}} />);
		return updateCharacter;
	}

	it("perícia rola os d20 do atributo mais o bônus", async () => {
		useRollStore.setState({ status: "ready" });
		feed.rollOnTable.mockResolvedValue({ ok: true, total: 35, rolls: [8, 17] });
		openFull();
		fireEvent.click(screen.getByRole("tab", { name: "Perícias" }));
		fireEvent.click(screen.getByRole("button", { name: "Rolar Luta (+10)" }));
		expect(feed.rollOnTable).toHaveBeenCalledWith(
			expect.objectContaining({
				formula: "2d20+10",
				label: "Luta · maior de 2d20",
			}),
		);
		expect(await screen.findByText("Luta: 17 + 10 = 27")).toBeTruthy();
	});

	it("mostra a iniciativa, os rituais e só as abas de Ordem", () => {
		openFull();
		expect(screen.getByText("3d20+5")).toBeTruthy();
		expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
			"Resumo",
			"Ataques",
			"Perícias",
			"Rituais",
		]);
		fireEvent.click(screen.getByRole("tab", { name: "Rituais" }));
		expect(screen.getByText("1º círculo")).toBeTruthy();
		expect(screen.getByText("Cicatrização")).toBeTruthy();
	});

	it("gasta Sanidade e PE, sem passar do máximo", () => {
		const updateCharacter = openFull();
		fireEvent.click(
			screen.getByRole("button", { name: "Gastar 1 ponto de Sanidade" }),
		);
		expect(updateCharacter).toHaveBeenLastCalledWith(
			"c-thorin",
			{ sanity: 19 },
			{ quiet: true },
		);
		fireEvent.click(screen.getByRole("button", { name: "Gastar 1 PE" }));
		expect(updateCharacter).toHaveBeenLastCalledWith(
			"c-thorin",
			{ effort: 7, systemFields: { pe: "7", peMax: "8", nex: "40" } },
			{ quiet: true },
		);
		expect(
			screen
				.getByRole("button", { name: "Recuperar 1 PE" })
				.hasAttribute("disabled"),
		).toBe(true);
	});

	it("quem não edita a ficha vê os números sem os botões", () => {
		useRPGStore.setState({ campaigns: [] });
		openFull();
		cleanup();
		useRPGStore.setState({
			campaigns: [{ id: "camp-1", myRole: "viewer" }] as never,
		});
		render(<VTTSheetDrawer onUpdateToken={async () => {}} />);
		expect(screen.getByText("Sanidade")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Gastar 1 PE" })).toBeNull();
	});

	it("ataque rola o teste; dano e crítico rolam a fórmula", async () => {
		useRollStore.setState({ status: "ready" });
		feed.rollOnTable.mockResolvedValue({ ok: true, total: 9 });
		openFull({
			inventoryList: [
				{
					id: "w",
					name: "Katana",
					category: "weapon",
					location: "equipped",
					ordemWeapon: { damage: "1d10", mode: "melee", critRange: 19 },
				},
			],
		} as unknown as Partial<Character>);
		fireEvent.click(screen.getByRole("tab", { name: "Ataques" }));
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar dano crítico de Katana" }),
		);
		expect(feed.rollOnTable).toHaveBeenLastCalledWith(
			expect.objectContaining({ formula: "2d10+2", label: "Katana · Crítico" }),
		);
		expect(
			await screen.findByText("Katana · Crítico: 9 (2d10+2)"),
		).toBeTruthy();
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar ataque com Katana" }),
		);
		expect(feed.rollOnTable).toHaveBeenLastCalledWith(
			expect.objectContaining({
				formula: "2d20+10",
				label: "Katana · Ataque · maior de 2d20",
			}),
		);
	});

	it("com 0 PV conta os turnos morrendo, sem as salvaguardas de D&D", () => {
		useVTTStore.setState({ tokens: [{ ...token, hpCurrent: 0 }] });
		const updateCharacter = openFull({ health: 0, sanity: 0 });
		expect(screen.queryByLabelText("Salvaguardas contra a morte")).toBeNull();
		expect(screen.getByRole("region", { name: "Enlouquecendo" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Morrendo: turno 1" }));
		expect(updateCharacter).toHaveBeenLastCalledWith(
			"c-thorin",
			{
				systemFields: { pe: "8", peMax: "8", nex: "40", turnosMorrendo: "1" },
			},
			{ quiet: true },
		);
	});
});
