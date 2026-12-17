// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ rollOnTable: vi.fn(), postChat: vi.fn() }));

vi.mock("@/lib/vtt/feed-sync", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/vtt/feed-sync")>()),
	rollOnTable: h.rollOnTable,
	postChat: h.postChat,
}));
// A espera do dado é conferida em roll-reveal.test.tsx; aqui ele já parou.
vi.mock("@/lib/vtt/roll-reveal", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/vtt/roll-reveal")>()),
	rollStopped: () => Promise.resolve(),
	useRollInAir: () => false,
	useAnyRollInAir: () => false,
}));

vi.mock("@/components/dice-roll-overlay", () => ({
	DiceRollOverlay: ({
		open,
		modifier,
		onComplete,
	}: {
		open: boolean;
		modifier: number;
		onComplete: (n: number) => void;
	}) =>
		open ? (
			<button
				type="button"
				data-modifier={modifier}
				onClick={() => onComplete(12)}
			>
				terminar rolagem
			</button>
		) : null,
}));

import { useRPGStore } from "@/lib/store";
import type { Character, InventoryItem, Item } from "@/lib/store/types";
import { useRollNextStep } from "@/lib/vtt/roll-next-step";
import { useRollStore } from "@/lib/vtt/roll-store";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTTBoardAttacks } from "./vtt-board-attacks";
import { VTTQuickSaves } from "./vtt-quick-saves";
import { VTTSheetDrawer } from "./vtt-sheet-drawer";

const staff = {
	id: "staff",
	createdAt: 0,
	createdBy: "gm",
	worldId: "w1",
	publicationScope: "restricted",
	campaignIds: ["c1"],
	visibility: "public",
	name: "Cajado do Pacto +1",
	type: "Arma",
	weapon: {
		damageDice: "1d6",
		damageType: "bludgeoning",
		magicBonus: 1,
		ability: "charisma",
		weaponCategory: "simple",
		properties: [],
		customProperties: [],
		extraDamage: [],
	},
} as unknown as Item & { weapon: NonNullable<Item["weapon"]> };

const dante = {
	id: "dante",
	system: "dnd5e",
	characterName: "Dante",
	level: 14,
	proficiencyBonus: 5,
	charisma: 20,
	armorClass: 18,
	speed: 12,
	health: 10,
	healthMax: 10,
	inventoryList: [
		{
			id: "e-staff",
			name: staff.name,
			quantity: 1,
			weightLbs: 0,
			location: "equipped",
			campaignItemId: "staff",
			category: "gear",
			proficient: true,
			slot: "mainHand",
		} as InventoryItem,
	],
} as unknown as Character & { inventoryList: InventoryItem[] };

beforeEach(() => {
	h.rollOnTable.mockReset();
	h.postChat.mockReset();
	useRPGStore.setState({
		campaigns: [
			{ id: "c1", name: "T", worldId: "w1", myRole: "owner" },
		] as never,
		activeCampaignId: "c1",
		items: [staff],
		characters: [dante],
		imageAssets: [],
		campaignLoadStatus: "ready" as never,
	});
	useVTTStore.setState({
		isGM: true,
		openSheetIds: ["tok-1"],
		showCharacterSheetId: "tok-1",
		tokens: [
			{
				id: "tok-1",
				name: "Dante",
				characterId: "dante",
				hpCurrent: 10,
				hpMax: 10,
			},
		] as never,
		activeSceneId: "sc1",
		scenes: [
			{ id: "sc1", name: "Cripta", gridScaleUnit: "m", isActive: true },
		] as never,
	});
	useRollStore.setState({ status: "idle", results: {} });
});

afterEach(cleanup);

function openAttacks() {
	render(<VTTSheetDrawer onUpdateToken={async () => {}} />);
	fireEvent.click(screen.getByRole("tab", { name: "Ataques" }));
}
const damage = () =>
	screen.getByRole("button", { name: /Rolar dano de Cajado do Pacto \+1/ });

describe("Ficha da mesa · dano da arma", () => {
	it("sem chat da mesa rola aqui mesmo e mostra na ficha (1d6+6 = 7 a 12)", () => {
		openAttacks();
		fireEvent.click(damage());
		const text = screen.getByText(/Cajado do Pacto \+1 · Dano: \d+ \(1d6\+6\)/)
			.textContent as string;
		const total = Number(/: (\d+) \(/.exec(text)?.[1]);
		expect(total).toBeGreaterThanOrEqual(7);
		expect(total).toBeLessThanOrEqual(12);
		expect(h.rollOnTable).not.toHaveBeenCalled();
		expect(screen.queryByText("no chat da mesa")).toBeNull();
	});

	it("com o chat no ar manda a fórmula certa, com o nome da arma e da ficha", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValue({ ok: true, total: 9 });
		openAttacks();
		await act(async () => {
			fireEvent.click(damage());
		});
		expect(h.rollOnTable).toHaveBeenCalledWith({
			campaignId: "c1",
			sceneId: "sc1",
			formula: "1d6+6",
			secret: false,
			characterId: "dante",
			label: "Cajado do Pacto +1 · Dano",
		});
		expect(
			screen.getByText("Cajado do Pacto +1 · Dano: 9 (1d6+6)"),
		).toBeTruthy();
		expect(screen.getByText("no chat da mesa")).toBeTruthy();
	});

	it("trava os botões de rolar enquanto o servidor responde", async () => {
		useRollStore.setState({ status: "ready" });
		let answer: (v: { ok: true; total: number }) => void = () => {};
		h.rollOnTable.mockReturnValue(
			new Promise((resolve) => {
				answer = resolve;
			}),
		);
		openAttacks();
		fireEvent.click(damage());
		fireEvent.click(damage());
		expect(h.rollOnTable).toHaveBeenCalledTimes(1);
		expect((damage() as HTMLButtonElement).disabled).toBe(true);
		await act(async () => answer({ ok: true, total: 8 }));
		expect((damage() as HTMLButtonElement).disabled).toBe(false);
	});

	it("se o servidor falha, rola aqui mesmo em vez de perder a rolagem", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValue({ ok: false, message: "fora do ar" });
		openAttacks();
		await act(async () => {
			fireEvent.click(damage());
		});
		expect(
			screen.getByText(/Cajado do Pacto \+1 · Dano: \d+ \(1d6\+6\)/),
		).toBeTruthy();
		expect(screen.queryByText("no chat da mesa")).toBeNull();
	});

	it("o acerto rola d20 + 11 pelo chat com o nome da arma", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValue({ ok: true, total: 23 });
		openAttacks();
		await act(async () => {
			fireEvent.click(
				screen.getByRole("button", {
					name: /Rolar acerto de Cajado do Pacto \+1 \(\+11\)/,
				}),
			);
		});
		expect(h.rollOnTable).toHaveBeenCalledWith(
			expect.objectContaining({
				formula: "1d20+11",
				label: "Cajado do Pacto +1 · Ataque",
				characterId: "dante",
			}),
		);
		expect(screen.queryByText("terminar rolagem")).toBeNull();
		expect(
			screen.getByText("Cajado do Pacto +1 · Ataque: 12 + 11 = 23"),
		).toBeTruthy();
	});
});

/** Depois da jogada só o resultado fica na tela; a lista volta por um toque. */
const backToAttacks = () =>
	fireEvent.click(screen.getByRole("button", { name: "Ataques" }));

describe("Ataques no tabuleiro", () => {
	function openBoardAttacks(
		isHidden = false,
		defender?: {
			hidden: boolean;
			visibleOnBoard: boolean;
			onFrameTarget?: (id: string) => void;
			onResolved?: NonNullable<
				React.ComponentProps<typeof VTTBoardAttacks>["targeting"]
			>["onResolved"];
			characterId?: string;
			obstructed?: boolean;
		},
	) {
		const token = {
			...useVTTStore.getState().tokens[0],
			sceneId: "sc1",
			layer: "token" as const,
			isHidden,
			controlledBy: ["gm"],
		};
		const enemy: VTTToken = {
			...token,
			id: "guard",
			name: "Guardião",
			characterId: defender?.characterId ?? token.characterId,
			isHidden: defender?.hidden ?? false,
		};
		useVTTStore.setState({
			tokens: defender ? [token, enemy] : [token],
			selectedTokenIds: [token.id],
			activeTool: "select",
		});
		const panel = (visible = defender?.visibleOnBoard) => (
			<VTTBoardAttacks
				token={token}
				scene={{ id: "sc1", campaignId: "c1" }}
				userId="gm"
				characterOwners={[]}
				targeting={
					defender
						? {
								open: true,
								targetId: enemy.id,
								targetDistance: { distance: 4.5, unit: "m", elevated: false },
								obstructed: defender.obstructed,
								candidates: visible
									? [
											{
												id: enemy.id,
												name: enemy.name,
												point: { x: 1, y: 2 },
												viewerHidden: enemy.isHidden,
											},
										]
									: [],
								onOpenChange: vi.fn(),
								onPickOnBoard: vi.fn(),
								onTargetChange: vi.fn(),
								onFrameTarget: defender.onFrameTarget,
								onResolved: defender.onResolved,
							}
						: undefined
				}
			/>
		);
		const view = render(panel());
		if (!defender)
			fireEvent.click(screen.getByRole("button", { name: "Ataques de Dante" }));
		return () => view.rerender(panel(false));
	}

	function openSpellPanel(
		total: number,
		options: {
			player?: boolean;
			hidden?: boolean;
			blocked?: boolean;
			empty?: boolean;
		} = {},
	) {
		useRPGStore.setState({
			characters: [
				{
					...dante,
					spellAttackBonus: 5,
					inventoryList: options.empty ? [] : dante.inventoryList,
				},
			],
		});
		useVTTStore.setState({ isGM: !options.player, isCoGM: false });
		useRollStore.setState({ status: "ready" });
		h.rollOnTable
			.mockResolvedValueOnce({ ok: true, total, secret: options.hidden })
			.mockResolvedValue({ ok: true, total: 8, rollId: "spell-roll" });
		openBoardAttacks(false, {
			hidden: !!options.hidden,
			visibleOnBoard: true,
			obstructed: options.blocked,
		});
	}

	describe("ataque com o mapa à vista no celular", () => {
		beforeEach(() => {
			vi.stubGlobal("matchMedia", (media: string) => ({
				media,
				matches: media.includes("(max-width: 639px)"),
				addEventListener: () => {},
				removeEventListener: () => {},
			}));
		});
		afterEach(() => vi.unstubAllGlobals());

		const click = (name: string) =>
			fireEvent.click(screen.getByRole("button", { name }));
		const cast = "Ataque de magia à distância +5";
		it("mostra a cena durante o ataque, prepara sem rolar novamente e preserva alvo e fórmula no retorno", async () => {
			openSpellPanel(21, { player: true });
			h.rollOnTable.mockResolvedValue({
				ok: true,
				total: 6,
				rollId: "spell-roll",
			});
			click(cast);
			expect(screen.queryByRole("dialog")).toBeNull();
			await screen.findByText("Ataque 21");
			expect(screen.queryByText(/Acertou pela CA|CA 18/)).toBeNull();
			click("Preparar dano");
			expect(
				screen.getByRole("dialog", { name: "Preparar dano" }),
			).toBeTruthy();
			expect(screen.getByText(/confirmar o acerto com a mesa/)).toBeTruthy();
			click("Adicionar d6");
			click("Voltar ao mapa");
			expect(screen.queryByRole("dialog")).toBeNull();
			click("Preparar dano");
			expect(
				(screen.getByLabelText("Fórmula de dano") as HTMLInputElement).value,
			).toBe("1d6");
			expect(h.rollOnTable).toHaveBeenCalledTimes(1);
			click("Rolar dano da magia");
			await screen.findByText("Dano 6");
			expect(screen.queryByRole("dialog")).toBeNull();
			expect(h.rollOnTable).toHaveBeenCalledTimes(2);
			expect(h.rollOnTable).toHaveBeenLastCalledWith(
				expect.objectContaining({
					formula: "1d6",
					targetedDamage: {
						sceneId: "sc1",
						attackerId: "tok-1",
						targetId: "guard",
					},
				}),
			);
			act(() =>
				useRollStore.getState().setResult({
					rollId: "spell-roll",
					total: 6,
					details: {
						formula: "1d6",
						count: 1,
						faces: 6,
						modifier: 0,
						rolls: [6],
					},
					attackDamage: { targetId: "guard", applied: true },
				}),
			);
			expect(screen.getByText("Dano aplicado")).toBeTruthy();
		});
		it("volta da mira sem fazer jogada e bloqueia dano no erro natural", async () => {
			h.rollOnTable.mockResolvedValue({
				ok: true,
				total: 12,
				rollId: "natural",
			});
			useRollStore.setState({ status: "ready" });
			const frame = vi.fn();
			openBoardAttacks(false, {
				hidden: false,
				visibleOnBoard: true,
				onFrameTarget: frame,
			});
			click("Enquadrar combate");
			expect(frame).toHaveBeenCalledWith("guard");
			expect(screen.queryByRole("dialog")).toBeNull();
			click("Ataques");
			expect(h.rollOnTable).not.toHaveBeenCalled();
			click("Rolar acerto de Cajado do Pacto +1");
			await screen.findByRole("button", { name: "Detalhes" });
			expect(
				screen.queryByRole("button", { name: "Preparar dano" }),
			).toBeNull();
			click("Detalhes");
			expect(screen.getByText("1 natural")).toBeTruthy();
		});
		it("retira a ação e os detalhes do alvo quando sai da visão", async () => {
			useRollStore.setState({ status: "ready" });
			h.rollOnTable.mockResolvedValueOnce({ ok: true, total: 24 });
			const hideTarget = openBoardAttacks(false, {
				hidden: false,
				visibleOnBoard: true,
			});
			click("Rolar acerto de Cajado do Pacto +1");
			await screen.findByText("Acerto 24");
			// Arma já sabe o dano: rola dali mesmo, e a folha fica para os detalhes.
			expect(screen.getByRole("button", { name: "Rolar dano" })).toBeTruthy();
			click("Detalhes");
			expect(screen.getByText(/Alvo: Guardião/)).toBeTruthy();
			hideTarget();
			expect(screen.getByText("Troque de alvo")).toBeTruthy();
			expect(screen.queryByRole("dialog")).toBeNull();
			click("Ataques");
			expect(screen.queryByText(/Guardião/)).toBeNull();
			expect(h.rollOnTable).toHaveBeenCalledTimes(1);
		});
		it("preserva o crítico e a fórmula se a mesa não confirmar o dano", async () => {
			openSpellPanel(25, { empty: true });
			h.rollOnTable.mockResolvedValue({ ok: false });
			click(cast);
			await screen.findByText("Crítico 25");
			click("Preparar dano");
			click("Adicionar d6");
			click("Rolar dano crítico da magia");
			expect((await screen.findByRole("alert")).textContent).toContain(
				"não confirmou",
			);
			expect(
				(screen.getByLabelText("Fórmula de dano") as HTMLInputElement).value,
			).toBe("1d6");
			expect(h.rollOnTable).toHaveBeenLastCalledWith(
				expect.objectContaining({ formula: "2d6" }),
			);
			expect(h.rollOnTable).toHaveBeenCalledTimes(2);
		});
		it("descarta retorno tardio depois de fechar sem repetir o envio", async () => {
			openSpellPanel(21);
			let finish!: () => void;
			h.rollOnTable.mockReset().mockImplementation(
				() =>
					new Promise((resolve) => {
						finish = () => resolve({ ok: true, total: 21 });
					}),
			);
			click(cast);
			expect(screen.getByText("Rolando…")).toBeTruthy();
			click("Fechar ataques");
			await act(async () => finish());
			expect(screen.queryByText(/Ataque de magia à distância: 21/)).toBeNull();
			expect(screen.queryByLabelText("Fórmula de dano")).toBeNull();
			expect(h.rollOnTable).toHaveBeenCalledTimes(1);
		});
	});
	it.each(["Ataque de magia +5", "Ataque de magia à distância +5"])(
		"liga o dano ao mesmo alvo depois de %s",
		async (attack) => {
			openSpellPanel(21, { empty: true });
			fireEvent.click(screen.getByRole("button", { name: attack }));
			const input = await screen.findByRole("textbox", {
				name: "Fórmula de dano",
			});
			expect(
				screen
					.getByRole("button", { name: "Rolar dano da magia" })
					.hasAttribute("disabled"),
			).toBe(true);
			fireEvent.click(screen.getByRole("button", { name: "Adicionar d6" }));
			fireEvent.click(screen.getByRole("button", { name: "Adicionar d6" }));
			expect((input as HTMLInputElement).value).toBe("2d6");
			fireEvent.change(input, { target: { value: "2d6+3" } });
			fireEvent.submit(screen.getByRole("form", { name: "Dano da magia" }));
			await screen.findByText("Magia · Dano: 8");
			expect(h.rollOnTable).toHaveBeenCalledTimes(2);
			expect(h.rollOnTable).toHaveBeenLastCalledWith({
				campaignId: "c1",
				sceneId: "sc1",
				secret: false,
				characterId: "dante",
				formula: "2d6+3",
				label: "Magia → Guardião · Dano",
				targetedDamage: {
					sceneId: "sc1",
					attackerId: "tok-1",
					targetId: "guard",
				},
			});
			expect(
				screen.queryByRole("textbox", { name: "Fórmula de dano" }),
			).toBeNull();
			expect(useVTTStore.getState().tokens[1].hpCurrent).toBe(10);
		},
	);

	it("faz a prévia do crítico com dados mistos, mantém o bônus e não muda o dano dos outros ataques", async () => {
		openSpellPanel(25);
		fireEvent.click(
			screen.getByRole("button", { name: "Ataque de magia à distância +5" }),
		);
		await screen.findByRole("textbox", { name: "Fórmula de dano" });
		backToAttacks();
		expect(
			screen.getByRole("button", { name: "Rolar dano de Cajado do Pacto +1" })
				.textContent,
		).toContain("1d6");
		const input = screen.getByRole("textbox", { name: "Fórmula de dano" });
		const submit = screen.getByRole("button", {
			name: "Rolar dano crítico da magia",
		});
		for (const value of ["2d20kh1", "d0", "51d8", "2d6++2"]) {
			fireEvent.change(input, { target: { value } });
			expect(submit.hasAttribute("disabled")).toBe(true);
		}
		fireEvent.change(input, { target: { value: "1d6 + 2D8 - 2" } });
		expect(screen.getByText(/4d8\+2d6-2/)).toBeTruthy();
		fireEvent.click(submit);
		await screen.findByText("Magia (crítico) · Dano: 8");
		expect(h.rollOnTable).toHaveBeenLastCalledWith(
			expect.objectContaining({
				formula: "4d8+2d6-2",
				label: "Magia → Guardião (crítico) · Dano",
			}),
		);
		backToAttacks();
		expect(
			screen
				.getByRole("button", { name: "Próximo dano crítico" })
				.getAttribute("aria-pressed"),
		).toBe("false");
	});

	it.each([
		[6, false],
		[13, false],
		[23, true],
	] as const)(
		"não oferece dano mágico ao errar ou com a mira obstruída (%d, %s)",
		async (total, blocked) => {
			openSpellPanel(total, { blocked });
			fireEvent.click(
				screen.getByRole("button", { name: "Ataque de magia +5" }),
			);
			await screen.findByText(`Ataque de magia: ${total}`);
			expect(screen.queryByRole("form", { name: "Dano da magia" })).toBeNull();
		},
	);

	it("não deduz a CA para o jogador e zera os dados quando ele faz outro ataque", async () => {
		openSpellPanel(10, { player: true });
		fireEvent.click(screen.getByRole("button", { name: "Ataque de magia +5" }));
		await screen.findByText(
			"Role o dano depois de confirmar o acerto com a mesa.",
		);
		expect(screen.queryByText(/CA 18/)).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Adicionar d10" }));
		backToAttacks();
		fireEvent.click(
			screen.getByRole("button", { name: "Ataque de magia à distância +5" }),
		);
		await screen.findByText("Ataque de magia à distância: 8");
		expect(
			(
				screen.getByRole("textbox", {
					name: "Fórmula de dano",
				}) as HTMLInputElement
			).value,
		).toBe("");
	});

	it("mostra ao jogador quem revisa o dano e recebe a confirmação sem expor os PV", async () => {
		openSpellPanel(21, { player: true });
		fireEvent.click(screen.getByRole("button", { name: "Ataque de magia +5" }));
		fireEvent.click(
			await screen.findByRole("button", { name: "Adicionar d8" }),
		);
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar dano da magia" }),
		);
		await screen.findByText("Magia · Dano: 8");
		const update = (applied: boolean) =>
			act(() => {
				useRollStore.getState().setResult({
					rollId: "spell-roll",
					total: 8,
					details: {
						formula: "1d8",
						count: 1,
						faces: 8,
						modifier: 0,
						rolls: [8],
					},
					attackDamage: { targetId: "guard", applied },
				});
			});
		update(false);
		expect(screen.getByText(/O mestre pode revisar o dano/)).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Revisar dano" })).toBeNull();
		expect(screen.queryByLabelText("Prévia de PV")).toBeNull();
		update(true);
		expect(screen.getAllByText("Dano aplicado")[0]).toBeTruthy();
		expect(screen.queryByText(/O mestre pode revisar o dano/)).toBeNull();
	});

	it("preserva a fórmula e o bônus quando a mesa não confirma o dano", async () => {
		openSpellPanel(21);
		h.rollOnTable.mockRejectedValueOnce(new Error("offline"));
		fireEvent.click(screen.getByRole("button", { name: "Ataque de magia +5" }));
		const input = await screen.findByRole("textbox", {
			name: "Fórmula de dano",
		});
		fireEvent.change(input, { target: { value: "1d6+3" } });
		fireEvent.click(screen.getByRole("button", { name: "Adicionar d6" }));
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar dano da magia" }),
		);
		expect((await screen.findByRole("alert")).textContent).toContain(
			"Confira o histórico",
		);
		expect(
			(
				screen.getByRole("textbox", {
					name: "Fórmula de dano",
				}) as HTMLInputElement
			).value,
		).toBe("2d6+3");
		expect(h.rollOnTable).toHaveBeenCalledTimes(2);
		expect(useVTTStore.getState().tokens[1].hpCurrent).toBe(10);
	});

	it("mantém ocultos o nome do alvo secreto e a ficha de origem no dano da magia", async () => {
		openSpellPanel(22, { hidden: true });
		fireEvent.click(screen.getByRole("button", { name: "Ataque de magia +5" }));
		fireEvent.click(
			await screen.findByRole("button", { name: "Adicionar d8" }),
		);
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar dano da magia" }),
		);
		await screen.findByText("Magia · Dano: 8");
		expect(h.rollOnTable).toHaveBeenLastCalledWith(
			expect.objectContaining({
				secret: true,
				characterId: null,
				label: undefined,
				formula: "1d8",
				targetedDamage: expect.objectContaining({ targetId: "guard" }),
			}),
		);
	});

	it.each([false, true])(
		"registra dado físico sem criar uma rolagem digital, alvo oculto: %s",
		async (hidden) => {
			useRollStore.setState({ status: "ready" });
			h.postChat.mockResolvedValue({ ok: true });
			openBoardAttacks(false, { hidden, visibleOnBoard: true });
			fireEvent.click(screen.getByRole("button", { name: "Usar dado físico" }));
			fireEvent.change(screen.getByLabelText("Total com bônus"), {
				target: { value: "20" },
			});
			fireEvent.click(screen.getByRole("button", { name: "Registrar total" }));
			await screen.findByText("Ataque informado: 20");
			expect(screen.queryByText("20 natural")).toBeNull();
			expect(h.rollOnTable).not.toHaveBeenCalled();
			if (hidden) {
				expect(h.postChat).not.toHaveBeenCalled();
				expect(screen.getByText("Só nesta tela · Alvo: Guardião")).toBeTruthy();
			} else {
				expect(h.postChat).toHaveBeenCalledOnce();
				expect(h.postChat).toHaveBeenCalledWith(
					expect.objectContaining({
						campaignId: "c1",
						sceneId: "sc1",
						message: expect.stringContaining(
							"→ Guardião · Ataque informado 20",
						),
					}),
				);
			}
		},
	);

	it.each([
		{ label: "Acerto", outcome: "hit", hidden: false },
		{ label: "Erro", outcome: "miss", hidden: false },
		{ label: "Crítico", outcome: "critical", hidden: true },
	])(
		"registra o desfecho do dado físico informado pela mesa ($label)",
		async ({ label, outcome, hidden }) => {
			const onResolved = vi.fn();
			useRollStore.setState({ status: "ready" });
			h.postChat.mockResolvedValue({ ok: true });
			openBoardAttacks(false, { hidden, visibleOnBoard: true, onResolved });
			fireEvent.click(screen.getByRole("button", { name: "Usar dado físico" }));
			fireEvent.change(screen.getByLabelText("Total com bônus"), {
				target: { value: "21" },
			});
			const result = screen.getByRole("combobox", {
				name: "Desfecho (opcional)",
			});
			fireEvent.click(result);
			const option = await screen.findByRole("option", { name: label });
			fireEvent.mouseMove(option);
			fireEvent.click(option);
			fireEvent.click(screen.getByRole("button", { name: "Registrar total" }));
			const total = await screen.findByText("Ataque informado: 21");
			expect(total.closest("output")?.textContent).toContain(label);
			expect(onResolved).toHaveBeenCalledExactlyOnceWith("guard", outcome);
			expect(h.rollOnTable).not.toHaveBeenCalled();
			if (hidden) expect(h.postChat).not.toHaveBeenCalled();
			else
				expect(h.postChat).toHaveBeenCalledWith(
					expect.objectContaining({
						message: expect.stringContaining(
							`→ Guardião · Ataque informado 21 · ${label}`,
						),
					}),
				);
		},
	);

	it("rola um ataque contra o alvo mesmo sem arma equipada", async () => {
		useRPGStore.setState({ characters: [{ ...dante, inventoryList: [] }] });
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValue({ ok: true, total: 11 });
		openBoardAttacks(false, { hidden: false, visibleOnBoard: true });
		fireEvent.change(screen.getByLabelText("Bônus de ataque"), {
			target: { value: "-2" },
		});
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar ataque manual" }),
		);
		await screen.findByText(/Ataque manual.*11/);
		expect(h.rollOnTable).toHaveBeenCalledWith(
			expect.objectContaining({
				formula: "1d20-2",
				targetedAttack: {
					sceneId: "sc1",
					attackerId: useVTTStore.getState().tokens[0].id,
					targetId: "guard",
				},
			}),
		);
	});

	it("envia acerto e dano com os valores da arma equipada ao histórico da campanha", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable
			.mockResolvedValueOnce({ ok: true, total: 22 })
			.mockResolvedValueOnce({ ok: true, total: 9 });
		openBoardAttacks();
		fireEvent.click(
			screen.getByRole("button", {
				name: "Rolar acerto de Cajado do Pacto +1",
			}),
		);
		expect(
			await screen.findByText("Cajado do Pacto +1 · Ataque: 22"),
		).toBeTruthy();
		expect(h.rollOnTable).toHaveBeenNthCalledWith(1, {
			campaignId: "c1",
			sceneId: "sc1",
			characterId: "dante",
			formula: "1d20+11",
			secret: false,
			label: "Cajado do Pacto +1 · Ataque",
		});
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar dano de Cajado do Pacto +1" }),
		);
		expect(
			await screen.findByText("Cajado do Pacto +1 · Dano: 9"),
		).toBeTruthy();
		expect(h.rollOnTable).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({ formula: "1d6+6" }),
		);
	});

	it("rola o próximo ataque com vantagem e deixa o dano no fluxo normal", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable
			.mockResolvedValueOnce({ ok: true, total: 31 })
			.mockResolvedValueOnce({ ok: true, total: 13 });
		openBoardAttacks(false, { hidden: false, visibleOnBoard: true });
		fireEvent.click(screen.getByRole("button", { name: "Vantagem" }));
		fireEvent.click(
			screen.getByRole("button", {
				name: "Rolar acerto de Cajado do Pacto +1",
			}),
		);
		expect(await screen.findByText("20 natural")).toBeTruthy();
		expect(h.rollOnTable).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({ formula: "2d20kh1+11" }),
		);
		backToAttacks();
		expect(
			screen
				.getByRole("button", { name: "Normal" })
				.getAttribute("aria-pressed"),
		).toBe("true");
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar dano crítico do ataque" }),
		);
		expect(h.rollOnTable).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				formula: "2d6+6",
				targetedDamage: {
					sceneId: "sc1",
					attackerId: "tok-1",
					targetId: "guard",
				},
			}),
		);
	});

	it("identifica longo alcance cadastrado e permite rolar com desvantagem", async () => {
		useRPGStore.setState({
			items: [{ ...staff, weapon: { ...staff.weapon, range: "10/20 ft" } }],
		});
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValue({ ok: true, total: 19 });
		openBoardAttacks(false, { hidden: false, visibleOnBoard: true });
		expect(screen.getByText(/Alcance 10\/20 ft/)).toBeTruthy();
		expect(screen.getByText("Alvo a longo alcance")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Usar desvantagem" }));
		fireEvent.click(
			screen.getByRole("button", {
				name: "Rolar acerto de Cajado do Pacto +1",
			}),
		);
		expect(
			await screen.findByText("Cajado do Pacto +1 · Ataque: 19"),
		).toBeTruthy();
		expect(h.rollOnTable).toHaveBeenCalledWith(
			expect.objectContaining({ formula: "2d20kl1+11" }),
		);
	});

	it("refaz a indicação se o alcance da arma ligada mudar", () => {
		useRPGStore.setState({
			items: [{ ...staff, weapon: { ...staff.weapon, range: "1,5 m" } }],
		});
		openBoardAttacks(false, { hidden: false, visibleOnBoard: true });
		expect(screen.getByText("Alvo fora do alcance cadastrado")).toBeTruthy();
		act(() =>
			useRPGStore.setState({
				items: [{ ...staff, weapon: { ...staff.weapon, range: "9 m" } }],
			}),
		);
		expect(screen.queryByText("Alvo fora do alcance cadastrado")).toBeNull();
	});

	it("compara a rolagem com a CA equipada e a cobertura só para o mestre", async () => {
		const cloak: Item = {
			...staff,
			id: "cloak",
			name: "Manto de Proteção",
			type: "Manto",
			weapon: undefined,
			bonuses: [{ id: "ac", target: "ac", value: 1 }],
		};
		useRPGStore.setState({
			items: [staff, cloak],
			characters: [
				dante,
				{
					...dante,
					id: "guard-sheet",
					characterName: "Guardião",
					armorClass: 17,
					inventoryList: [
						{
							...dante.inventoryList[0],
							id: "guard-cloak",
							name: cloak.name,
							campaignItemId: cloak.id,
							slot: "cloak",
						} as InventoryItem,
					],
				},
			],
		});
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValue({ ok: true, total: 19 });
		openBoardAttacks(false, {
			hidden: false,
			visibleOnBoard: true,
			characterId: "guard-sheet",
		});
		const attack = () =>
			screen.getByRole("button", {
				name: "Rolar acerto de Cajado do Pacto +1",
			});
		fireEvent.click(attack());
		expect(await screen.findByText("Acertou pela CA · CA 18")).toBeTruthy();
		expect(
			screen.getByRole("button", { name: "Rolar dano do ataque" }),
		).toBeTruthy();

		backToAttacks();
		fireEvent.click(screen.getByRole("button", { name: "Meia (+2)" }));
		fireEvent.click(attack());
		expect(await screen.findByText("Errou pela CA · CA 20")).toBeTruthy();
		expect(
			screen.queryByRole("button", { name: "Rolar dano do ataque" }),
		).toBeNull();
		expect(h.rollOnTable).toHaveBeenLastCalledWith(
			expect.objectContaining({ formula: "1d20+11" }),
		);

		act(() => useVTTStore.setState({ isGM: false, isCoGM: false }));
		expect(
			screen.queryByRole("group", { name: "Cobertura do alvo" }),
		).toBeNull();
		expect(screen.queryByText("Errou pela CA · CA 20")).toBeNull();
		backToAttacks();
		fireEvent.click(attack());
		expect(
			await screen.findByText("Cajado do Pacto +1 · Ataque: 19"),
		).toBeTruthy();
		expect(screen.queryByText(/pela CA/)).toBeNull();
		expect(
			screen.getByText("Role o dano depois de confirmar o acerto com a mesa."),
		).toBeTruthy();
	});

	it("deixa a decisão com o mestre quando uma barreira cruza a mira", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValue({ ok: true, total: 31 });
		openBoardAttacks(false, {
			hidden: false,
			visibleOnBoard: true,
			obstructed: true,
		});
		fireEvent.click(
			screen.getByRole("button", {
				name: "Rolar acerto de Cajado do Pacto +1",
			}),
		);
		expect(await screen.findByText("20 natural")).toBeTruthy();
		backToAttacks();
		expect(
			screen.getByText("Uma barreira fechada cruza a mira no plano."),
		).toBeTruthy();
		expect(screen.queryByText(/Acerto crítico · CA/)).toBeNull();
	});

	it("dobra os dados no próximo dano crítico, mantém o bônus e registra o alvo", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValue({ ok: true, total: 14 });
		openBoardAttacks(false, { hidden: false, visibleOnBoard: true });
		expect(screen.getByText("4,5 m no plano")).toBeTruthy();
		const critical = () =>
			screen.getByRole("button", { name: "Próximo dano crítico" });
		fireEvent.click(critical());
		expect(screen.getByText("Dano 2d6+6")).toBeTruthy();
		await act(async () => fireEvent.click(damage()));
		expect(h.rollOnTable).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				formula: "2d6+6",
				label: "Cajado do Pacto +1 → Guardião (crítico) · Dano",
				targetedDamage: {
					sceneId: "sc1",
					attackerId: "tok-1",
					targetId: "guard",
				},
			}),
		);
		backToAttacks();
		expect(critical().getAttribute("aria-pressed")).toBe("false");
		await act(async () => fireEvent.click(damage()));
		expect(h.rollOnTable).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({ formula: "1d6+6" }),
		);
	});

	it("oferece o dano na bandeja e o retira quando o painel fecha", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable
			.mockResolvedValueOnce({ ok: true, total: 25, rollId: "golpe" })
			.mockResolvedValueOnce({ ok: true, total: 9, rollId: "dano" })
			.mockResolvedValueOnce({ ok: true, total: 25, rollId: "golpe-2" });
		openBoardAttacks(false, { hidden: false, visibleOnBoard: true });
		const step = () => useRollNextStep.getState().step;
		const hit = { name: "Rolar acerto de Cajado do Pacto +1" };
		fireEvent.click(screen.getByRole("button", hit));
		expect(
			await screen.findByText("Cajado do Pacto +1 · Ataque: 25"),
		).toBeTruthy();
		expect(step()?.rollId).toBe("golpe");
		await act(async () => step()?.run());
		expect(h.rollOnTable).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({ formula: "1d6+6" }),
		);
		backToAttacks();
		fireEvent.click(screen.getByRole("button", hit));
		await waitFor(() => expect(step()?.rollId).toBe("golpe-2"));
		fireEvent.click(screen.getByRole("button", { name: "Fechar ataques" }));
		expect(step()).toBeNull();
	});

	it("prepara o crítico natural só para a arma que rolou e o consome no dano", async () => {
		const dagger: Item = {
			...staff,
			id: "dagger",
			name: "Adaga",
			weapon: { ...staff.weapon, damageDice: "1d4" },
		};
		useRPGStore.setState({
			items: [staff, dagger],
			characters: [
				{
					...dante,
					inventoryList: [
						...dante.inventoryList,
						{
							...dante.inventoryList[0],
							id: "e-dagger",
							name: dagger.name,
							campaignItemId: dagger.id,
							slot: "offHand",
						},
					],
				},
			],
		});
		useRollStore.setState({ status: "ready" });
		h.rollOnTable
			.mockResolvedValueOnce({ ok: true, total: 31 })
			.mockResolvedValueOnce({ ok: true, total: 16 })
			.mockResolvedValueOnce({ ok: true, total: 12 });
		openBoardAttacks(false, { hidden: false, visibleOnBoard: true });
		const hit = () =>
			screen.getByRole("button", {
				name: "Rolar acerto de Cajado do Pacto +1",
			});
		fireEvent.click(hit());
		expect(await screen.findByText("20 natural")).toBeTruthy();
		backToAttacks();
		expect(screen.getByText("Dano 2d6+6")).toBeTruthy();
		expect(
			screen.getByRole("button", { name: "Rolar dano de Adaga" }).textContent,
		).toContain("1d4");
		await act(async () => fireEvent.click(damage()));
		expect(h.rollOnTable).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				formula: "2d6+6",
				targetedDamage: expect.objectContaining({ targetId: "guard" }),
			}),
		);
		backToAttacks();
		expect(screen.getByText("Dano 1d6+6")).toBeTruthy();
		fireEvent.click(hit());
		expect(await screen.findByText("1 natural")).toBeTruthy();
		backToAttacks();
		expect(screen.queryByText("Dano 2d6+6")).toBeNull();
	});

	it("rola os ataques de um token oculto em segredo e sem identificação no cartão público", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValueOnce({ ok: true, total: 9, secret: true });
		openBoardAttacks(true);
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar dano de Cajado do Pacto +1" }),
		);
		expect(await screen.findByText("Segredo do mestre")).toBeTruthy();
		expect(h.rollOnTable).toHaveBeenCalledWith(
			expect.objectContaining({
				secret: true,
				characterId: null,
				label: undefined,
			}),
		);
	});

	it("registra o alvo no histórico sem perder o sufixo que identifica uma rolagem de dano", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValueOnce({ ok: true, total: 9 });
		openBoardAttacks(false, { hidden: false, visibleOnBoard: true });
		fireEvent.click(damage());
		expect(
			await screen.findByText("No histórico da mesa · Alvo: Guardião"),
		).toBeTruthy();
		expect(h.rollOnTable).toHaveBeenCalledWith(
			expect.objectContaining({
				secret: false,
				label: "Cajado do Pacto +1 → Guardião · Dano",
				targetedDamage: {
					sceneId: "sc1",
					attackerId: "tok-1",
					targetId: "guard",
				},
			}),
		);
	});

	it("mantém a rolagem em segredo se o mestre escolher um alvo oculto", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValueOnce({ ok: true, total: 9, secret: true });
		openBoardAttacks(false, { hidden: true, visibleOnBoard: true });
		fireEvent.click(damage());
		expect(
			await screen.findByText("Segredo do mestre · Alvo: Guardião"),
		).toBeTruthy();
		expect(h.rollOnTable).toHaveBeenCalledWith(
			expect.objectContaining({
				secret: true,
				characterId: null,
				label: undefined,
			}),
		);
	});

	it("pede uma nova escolha se o alvo sair de visão", () => {
		useRollStore.setState({ status: "ready" });
		openBoardAttacks(false, { hidden: false, visibleOnBoard: false });
		expect(damage().getAttribute("disabled")).not.toBeNull();
		expect(screen.getByRole("button", { name: "Limpar alvo" })).toBeTruthy();
		expect(h.rollOnTable).not.toHaveBeenCalled();
	});

	it("mantém o resultado local identificado quando o histórico está indisponível", () => {
		useRollStore.setState({ status: "unavailable" });
		openBoardAttacks();
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar dano de Cajado do Pacto +1" }),
		);
		expect(screen.getByText("Só nesta tela")).toBeTruthy();
		expect(h.rollOnTable).not.toHaveBeenCalled();
	});
	it("mantém uma falha compartilhada como erro em vez de criar outra rolagem", async () => {
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValueOnce({ ok: false, message: "timeout" });
		openBoardAttacks();
		fireEvent.click(
			screen.getByRole("button", { name: "Rolar dano de Cajado do Pacto +1" }),
		);
		expect((await screen.findByRole("alert")).textContent).toContain(
			"Confira o histórico",
		);
		expect(screen.queryByText("Só nesta tela")).toBeNull();
		expect(h.rollOnTable).toHaveBeenCalledTimes(1);
	});
});

describe("Salvaguardas rápidas do token", () => {
	const token = {
		id: "tok-1",
		name: "Dante",
		characterId: "dante",
		sceneId: "sc1",
		layer: "token",
		controlledBy: ["gm"],
	} as VTTToken;
	function openSaves() {
		render(
			<VTTQuickSaves
				tokenId={token.id}
				campaignId="c1"
				userId="gm"
				characterOwners={[]}
			/>,
		);
		fireEvent.click(screen.getByText("Salvaguardas"));
	}
	it("soma a ficha e os itens, rola com desvantagem e compara com a CD", async () => {
		const cloak: Item = {
			...staff,
			id: "cloak",
			name: "Manto de Proteção",
			type: "Manto",
			weapon: undefined,
			bonuses: [{ id: "plus-save", target: "saves", value: 1 }],
		};
		useRPGStore.setState({
			items: [staff, cloak],
			characters: [
				{
					...dante,
					wisdom: 14,
					savingThrowProficiencies: { wisdom: true },
					savingThrowBonuses: { wisdom: 2 },
					inventoryList: [
						...dante.inventoryList,
						{
							...dante.inventoryList[0],
							id: "cloak-inventory",
							campaignItemId: "cloak",
							name: cloak.name,
							slot: "cloak",
						},
					],
				},
			],
		});
		useVTTStore.setState({ tokens: [token], activeTokenIdForMenu: token.id });
		useRollStore.setState({ status: "ready" });
		h.rollOnTable.mockResolvedValue({ ok: true, total: 15 });
		openSaves();
		fireEvent.change(screen.getByLabelText("CD (opcional)"), {
			target: { value: "16" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Desvantagem" }));
		fireEvent.click(
			screen.getByRole("button", {
				name: "Rolar salvaguarda de Sabedoria (+10)",
			}),
		);
		expect(await screen.findByText(/Falhou \(CD 16\)/)).toBeTruthy();
		expect(h.rollOnTable).toHaveBeenCalledExactlyOnceWith({
			campaignId: "c1",
			sceneId: "sc1",
			formula: "2d20kl1+10",
			secret: false,
			characterId: "dante",
			label: "Salvaguarda de Sabedoria",
		});
		expect(
			screen
				.getByRole("button", { name: "Normal" })
				.getAttribute("aria-pressed"),
		).toBe("true");
	});

	it("não registra tarefa de salvaguarda de uma cena anterior", () => {
		useVTTStore.setState({
			tokens: [token],
			activeTokenIdForMenu: token.id,
			activeSceneId: "other",
		});
		useRollStore.setState({ status: "ready" });
		openSaves();
		fireEvent.click(
			screen.getByRole("button", { name: /Rolar salvaguarda de Força/ }),
		);
		expect(screen.getByRole("alert").textContent).toContain("saiu da cena");
		expect(h.rollOnTable).not.toHaveBeenCalled();
	});
});
