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
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import type { CampaignTokenSizes } from "@/lib/vtt/campaign-token-sizes";
import { DEFAULT_TOKEN_SIZES } from "@/lib/vtt/token-sizes";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTTTokenMenu } from "./vtt-token-menu";

vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "viewer" } }) }));

const AVATAR = "https://cdn.test/elbereth.png";

const baseToken: VTTToken = {
	id: "tok-1",
	sceneId: "scene-1",
	name: "Elbereth",
	avatarUrl: AVATAR,
	layer: "token",
	x: 100,
	y: 100,
	sizeCells: 1,
	rotation: 0,
	elevation: 0,
	conditions: [],
	auras: [],
	visionRange: 0,
	isLocked: false,
	isHidden: false,
	controlledBy: [],
};

function setup(
	token: Partial<VTTToken> = {},
	isGM = true,
	sizeSettings?: CampaignTokenSizes,
) {
	useVTTStore.setState({ isGM, activeTokenIdForMenu: "tok-1" });
	const onUpdateToken = vi.fn(async () => {});
	const onDeleteToken = vi.fn(async () => undefined);
	render(
		<VTTTokenMenu
			token={{ ...baseToken, ...token }}
			sizeSettings={sizeSettings}
			onUpdateToken={onUpdateToken}
			onDeleteToken={onDeleteToken}
		/>,
	);
	return { onUpdateToken, onDeleteToken };
}

const portraitName = "Ver imagem de Elbereth em tela cheia";

beforeEach(() => {
	useVTTStore.setState({
		activeTokenIdForMenu: null,
		showCharacterSheetId: null,
	});
});
afterEach(cleanup);

async function chooseTokenSize(label: string) {
	const trigger = screen.getByRole("combobox", { name: "Tamanho do token" });
	await act(async () => {
		fireEvent.click(trigger);
	});
	const option = await screen.findByRole("option", {
		name: new RegExp(`^${label}`),
	});
	await act(async () => {
		fireEvent.mouseMove(option);
	});
	await act(async () => {
		fireEvent.click(option);
	});
}

it.each([
	["Grande", 2],
	["Colossal", 5],
])("salva a ocupação do tamanho %s", async (label, sizeCells) => {
	const { onUpdateToken } = setup();
	expect(
		screen.getByRole("combobox", { name: "Tamanho do token" }).textContent,
	).toContain("Pequeno / Médio");
	await chooseTokenSize(label);
	expect(onUpdateToken).toHaveBeenCalledWith("tok-1", { sizeCells });
});

it("aplica uma medida personalizada somente ao token", async () => {
	const { onUpdateToken } = setup();
	await chooseTokenSize("Personalizado");
	const field = screen.getByRole("spinbutton", { name: "Células por lado" });
	fireEvent.change(field, { target: { value: "7.5" } });
	fireEvent.click(screen.getByRole("button", { name: "Aplicar tamanho" }));
	expect(onUpdateToken).toHaveBeenCalledWith("tok-1", { sizeCells: 7.5 });
});

it("grava novos padrões da mesa sem redimensionar o token aberto", async () => {
	const save = vi.fn(async () => {});
	const { onUpdateToken } = setup({}, true, {
		presets: DEFAULT_TOKEN_SIZES,
		status: "ready",
		retry: vi.fn(),
		save,
	});
	fireEvent.click(screen.getByRole("button", { name: "Tamanhos da mesa" }));
	const field = await screen.findByRole("spinbutton", { name: "Médio" });
	fireEvent.change(field, { target: { value: "1.5" } });
	fireEvent.click(screen.getByRole("button", { name: "Salvar tamanhos" }));
	await waitFor(() =>
		expect(save).toHaveBeenCalledWith({ ...DEFAULT_TOKEN_SIZES, medium: 1.5 }),
	);
	expect(onUpdateToken).not.toHaveBeenCalled();
});

it("grava a miniatura para o controlador e permite voltar ao retrato no mesmo menu", async () => {
	const { onUpdateToken } = setup(
		{ figure: "guard", controlledBy: ["viewer"] },
		false,
	);
	const trigger = screen.getByRole("combobox", {
		name: "Aparência na vista 3D",
	});
	expect(trigger.textContent).toContain("Guardião");
	fireEvent.click(trigger);
	const portrait = await screen.findByRole("option", {
		name: "Retrato automático",
	});
	await act(async () => fireEvent.mouseMove(portrait));
	await act(async () => fireEvent.click(portrait));
	expect(onUpdateToken).toHaveBeenCalledExactlyOnceWith("tok-1", {
		figure: null,
	});
	expect(screen.getByRole("button", { name: portraitName })).toBeTruthy();
});

it("mostra os sete modelos por grupo e salva só a aparência da criatura escolhida", async () => {
	const { onUpdateToken } = setup({ figure: "scout" });
	fireEvent.click(
		screen.getByRole("combobox", { name: "Aparência na vista 3D" }),
	);
	const drake = await screen.findByRole("option", { name: "Draco de brasas" });
	expect(
		screen
			.getByRole("group", { name: "Aventureiros" })
			.querySelectorAll('[role="option"]'),
	).toHaveLength(4);
	expect(
		screen
			.getByRole("group", { name: "Criaturas" })
			.querySelectorAll('[role="option"]'),
	).toHaveLength(3);
	expect(screen.getAllByRole("option")).toHaveLength(8);
	expect(
		drake.querySelector("[aria-hidden=true]")?.getAttribute("style"),
	).toContain("background-image");
	await act(async () => fireEvent.mouseMove(drake));
	await act(async () => fireEvent.click(drake));
	expect(onUpdateToken).toHaveBeenCalledExactlyOnceWith("tok-1", {
		figure: "drake",
	});
});

it("não oferece a seleção da miniatura a quem não controla o token", () => {
	setup({}, false);
	expect(
		screen.queryByRole("combobox", { name: "Aparência na vista 3D" }),
	).toBeNull();
});
describe("VTTTokenMenu — imagem em tela cheia", () => {
	it("o retrato abre o visualizador sem fechar o menu nem salvar o token", async () => {
		const { onUpdateToken } = setup();
		const trigger = screen.getByRole("button", { name: portraitName });
		expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
		expect(trigger.className).toContain("h-[48px]");
		await act(async () => {
			fireEvent.click(trigger);
		});
		await screen.findByRole("dialog", { name: "Elbereth" });
		expect(useVTTStore.getState().activeTokenIdForMenu).toBe("tok-1");
		expect(onUpdateToken).not.toHaveBeenCalled();
	});

	it("o item do menu também abre o visualizador", async () => {
		setup();
		const item = screen.getByRole("button", {
			name: "Ver imagem em tela cheia",
		});
		expect(item.className).toContain("h-[48px]");
		await act(async () => {
			fireEvent.click(item);
		});
		await screen.findByRole("dialog", { name: "Elbereth" });
	});

	it("Esc fecha o visualizador, o menu fica aberto e o foco volta ao gatilho", async () => {
		setup();
		const trigger = screen.getByRole("button", { name: portraitName });
		await act(async () => {
			fireEvent.click(trigger);
		});
		const dialog = await screen.findByRole("dialog", { name: "Elbereth" });
		await act(async () => {
			fireEvent.keyDown(dialog, { key: "Escape" });
		});
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		await waitFor(() => expect(document.activeElement).toBe(trigger));
		expect(useVTTStore.getState().activeTokenIdForMenu).toBe("tok-1");
		expect(screen.getByRole("button", { name: "Fechar menu do token" }));
	});

	it("token sem imagem não tem gatilho e mostra a inicial", () => {
		setup({ avatarUrl: null });
		expect(screen.queryByRole("button", { name: portraitName })).toBeNull();
		expect(
			screen.queryByRole("button", { name: "Ver imagem em tela cheia" }),
		).toBeNull();
		expect(screen.getByText("E")).toBeTruthy();
	});

	it.each([
		["camada gm", { layer: "gm" as const }],
		["oculto", { isHidden: true }],
	])("jogador com o menu de um token %s não tem gatilho", (_, patch) => {
		setup(patch, false);
		expect(screen.queryByRole("button", { name: portraitName })).toBeNull();
		expect(
			screen.queryByRole("button", { name: "Ver imagem em tela cheia" }),
		).toBeNull();
	});

	it("jogador vê o gatilho num token visível", () => {
		setup({}, false);
		expect(screen.getByRole("button", { name: portraitName })).toBeTruthy();
	});

	it("Ficha e Fechar continuam funcionando", () => {
		setup();
		fireEvent.click(
			screen.getByRole("button", { name: "Abrir ficha na mesa" }),
		);
		expect(useVTTStore.getState().showCharacterSheetId).toBe("tok-1");
		expect(useVTTStore.getState().activeTokenIdForMenu).toBeNull();
		cleanup();
		setup();
		fireEvent.click(
			screen.getByRole("button", { name: "Fechar menu do token" }),
		);
		expect(useVTTStore.getState().activeTokenIdForMenu).toBeNull();
	});
});

describe("VTTTokenMenu — status", () => {
	it("aplicar status pelo menu grava conditions", () => {
		const { onUpdateToken } = setup({ conditions: ["caido"] });
		const envenenado = screen.getByRole("button", { name: "Envenenado" });
		expect(envenenado.getAttribute("aria-pressed")).toBe("false");
		fireEvent.click(envenenado);
		expect(onUpdateToken).toHaveBeenLastCalledWith("tok-1", {
			conditions: ["caido", "envenenado"],
		});
	});

	it("clicar num status aplicado remove", () => {
		const { onUpdateToken } = setup({ conditions: ["caido"] });
		const caido = screen.getByRole("button", { name: "Caído" });
		expect(caido.getAttribute("aria-pressed")).toBe("true");
		fireEvent.click(caido);
		expect(onUpdateToken).toHaveBeenLastCalledWith("tok-1", {
			conditions: [],
		});
	});
});

describe("VTTTokenMenu — PV da ficha", () => {
	const previous = useRPGStore.getState().characters;
	afterEach(() => {
		useRPGStore.setState({ characters: previous });
	});

	function sheet(system: "dnd5e" | "ordem") {
		useRPGStore.setState({
			characters: [
				{
					id: "char-1",
					system,
					health: 33,
					healthMax: 38,
				} as Character,
			],
		});
	}

	it("shows the sheet HP and sends the next current value", () => {
		sheet("dnd5e");
		const { onUpdateToken } = setup({
			characterId: "char-1",
			hpCurrent: 1,
			hpMax: 2,
		});
		expect(screen.getByText("33 / 38")).toBeTruthy();
		expect(screen.getByText("PV da ficha oficial")).toBeTruthy();
		expect(screen.queryByText("1 / 2")).toBeNull();
		const damage = screen.getByRole("button", { name: "-5" });
		expect(damage.getAttribute("data-slot")).toBe("button");
		expect(damage.className).not.toContain("rose-");
		expect(screen.getByTestId("vtt-hp-bar").className).toContain("bg-primary");
		fireEvent.click(damage);
		expect(onUpdateToken).toHaveBeenCalledWith("tok-1", { hpCurrent: 28 });
	});

	it("usa somente os PV do clone e avisa antes de apagar a ficha independente", async () => {
		sheet("dnd5e");
		const { onUpdateToken, onDeleteToken } = setup({
			characterId: "char-1",
			hasIndependentSheet: true,
			hpCurrent: 8,
			hpMax: 12,
		});
		expect(screen.getByText("8 / 12")).toBeTruthy();
		expect(screen.getByText("PV da cópia independente")).toBeTruthy();
		expect(screen.queryByTestId("token-character-resources")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "-5" }));
		expect(onUpdateToken).toHaveBeenCalledWith("tok-1", { hpCurrent: 3 });
		await waitFor(() =>
			expect(
				screen
					.getByRole("button", { name: "Remover Elbereth da mesa" })
					.hasAttribute("disabled"),
			).toBe(false),
		);
		fireEvent.click(
			screen.getByRole("button", { name: "Remover Elbereth da mesa" }),
		);
		const dialog = await screen.findByRole("dialog");
		expect(dialog.textContent).toContain("A ficha independente será apagada");
		expect(onDeleteToken).not.toHaveBeenCalled();
	});
	it("hides the maximum from a player and still changes the current HP", () => {
		sheet("dnd5e");
		const { onUpdateToken } = setup(
			{ characterId: "char-1", hpCurrent: 1, hpMax: 2 },
			false,
		);
		expect(screen.getByText("33")).toBeTruthy();
		expect(screen.queryByText("33 / 38")).toBeNull();
		expect(screen.queryByText("38")).toBeNull();
		expect(screen.queryByRole("spinbutton", { name: "PV máximo" })).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "-5" }));
		expect(onUpdateToken).toHaveBeenCalledWith("tok-1", { hpCurrent: 28 });
	});

	it("keeps token HP for Ordem/CRIS", () => {
		sheet("ordem");
		setup({ characterId: "char-1", hpCurrent: 4, hpMax: 9 });
		expect(screen.getByText("4 / 9")).toBeTruthy();
		expect(screen.queryByText("33 / 38")).toBeNull();
	});

	it("falls back to token HP when the token has no sheet", () => {
		sheet("dnd5e");
		setup({ characterId: null, hpCurrent: 7, hpMax: 10 });
		expect(screen.getByText("7 / 10")).toBeTruthy();
	});

	it("o mestre só ajusta PV pelos botões −5/−1/+1/+5", () => {
		sheet("dnd5e");
		setup({ characterId: "char-1", hpCurrent: 1, hpMax: 2 });
		for (const name of ["-5", "-1", "+1", "+5"]) {
			expect(screen.getByRole("button", { name })).toBeTruthy();
		}
		expect(screen.getByRole("spinbutton", { name: "PV máximo" })).toBeTruthy();
		expect(screen.queryByPlaceholderText("Valor...")).toBeNull();
		expect(screen.queryByRole("button", { name: "Dano" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Cura" })).toBeNull();
		expect(
			screen.queryByRole("spinbutton", { name: "Quantidade de dano ou cura" }),
		).toBeNull();
	});
});

describe("VTTTokenMenu — Tooltip do DS no lugar de title nativo", () => {
	it("nenhum title nativo; ações seguem com nome acessível e abrem Tooltip no foco", async () => {
		setup({ isHidden: false, isLocked: false, layer: "token" });
		const menu = document.body;
		expect(menu.querySelector("button[title]")).toBeNull();
		for (const name of [
			"Abrir ficha na mesa",
			"Girar Token (45º)",
			"Girar Token para a esquerda (45º)",
			"Ocultar dos Jogadores",
			"Mover para Camada do Mestre (GM Layer)",
			"Travar no Lugar",
		]) {
			expect(screen.getByRole("button", { name })).toBeTruthy();
		}
		const rotate = screen.getByRole("button", { name: "Girar Token (45º)" });
		expect(rotate.getAttribute("data-slot")).toBe("tooltip-trigger");
	});

	it("gira para a direita e para a esquerda de 45° em 45°, dando a volta em 360°", () => {
		const right = setup({ rotation: 315 });
		fireEvent.click(screen.getByRole("button", { name: "Girar Token (45º)" }));
		expect(right.onUpdateToken).toHaveBeenCalledWith("tok-1", { rotation: 0 });
		cleanup();
		const left = setup({ rotation: 0 });
		fireEvent.click(
			screen.getByRole("button", { name: "Girar Token para a esquerda (45º)" }),
		);
		expect(left.onUpdateToken).toHaveBeenCalledWith("tok-1", { rotation: 315 });
		cleanup();
		const mid = setup({ rotation: 90 });
		fireEvent.click(
			screen.getByRole("button", { name: "Girar Token para a esquerda (45º)" }),
		);
		expect(mid.onUpdateToken).toHaveBeenCalledWith("tok-1", { rotation: 45 });
	});

	it("o giro só muda o ângulo: não mexe na posição", () => {
		const { onUpdateToken } = setup({ rotation: 0 });
		fireEvent.click(screen.getByRole("button", { name: "Girar Token (45º)" }));
		const patch = (
			onUpdateToken.mock.calls as unknown as [string, Record<string, unknown>][]
		)[0]?.[1];
		expect(Object.keys(patch ?? {})).toEqual(["rotation"]);
	});

	it("pede nova confirmação se a ficha passar a ser independente", async () => {
		useVTTStore.setState({ isGM: true, activeTokenIdForMenu: baseToken.id });
		const onDeleteToken = vi.fn(async () => true);
		const props = { onDeleteToken, onUpdateToken: vi.fn(async () => {}) };
		const { rerender } = render(
			<VTTTokenMenu
				{...props}
				token={{ ...baseToken, characterId: "char-1" }}
			/>,
		);
		fireEvent.click(
			screen.getByRole("button", { name: "Remover Elbereth da mesa" }),
		);
		rerender(
			<VTTTokenMenu
				{...props}
				token={{ ...baseToken, hasIndependentSheet: true }}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: "Remover da mesa" }));
		expect(onDeleteToken).not.toHaveBeenCalled();
		expect(screen.getByRole("alert").textContent).toContain("Revise");
		fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		fireEvent.click(
			screen.getByRole("button", { name: "Remover Elbereth da mesa" }),
		);
		expect(screen.getByRole("dialog").textContent).toContain(
			"A ficha independente será apagada",
		);
	});
	it("Remover da mesa pede confirmação e só então apaga o token", async () => {
		const { onDeleteToken } = setup({ characterId: "char-1" });
		fireEvent.click(
			screen.getByRole("button", { name: "Remover Elbereth da mesa" }),
		);
		const dialog = await screen.findByRole("dialog");
		expect(dialog.textContent).toContain("A ficha continua na campanha.");
		expect(onDeleteToken).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(onDeleteToken).not.toHaveBeenCalled();
		fireEvent.click(
			screen.getByRole("button", { name: "Remover Elbereth da mesa" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Remover da mesa" }));
		await waitFor(() => expect(onDeleteToken).toHaveBeenCalledWith("tok-1"));
	});

	it("o texto do Tooltip acompanha o estado (oculto/travado/camada do mestre)", () => {
		setup({ isHidden: true, isLocked: true, layer: "gm" });
		for (const name of [
			"Revelar aos Jogadores",
			"Destravar Movimentação",
			"Mover para Camada de Jogadores (Tokens)",
		]) {
			const b = screen.getByRole("button", { name });
			expect(b.getAttribute("data-slot")).toBe("tooltip-trigger");
		}
	});
});

describe("VTTTokenMenu — Sincronização da Ficha, Vida Temporária e Recursos da Mesa", () => {
	const previous = useRPGStore.getState().characters;
	const prevCampaign = useRPGStore.getState().activeCampaignId;
	afterEach(() => {
		useRPGStore.setState({
			characters: previous,
			activeCampaignId: prevCampaign,
		});
	});

	function setupCharacter(custom: Partial<Character> = {}) {
		const char: Character = {
			id: "char-sync-1",
			name: "Teemo",
			characterName: "Teemo",
			system: "dnd5e",
			health: 20,
			healthMax: 25,
			tempHealth: 5,
			speed: 9,
			wisdom: 14,
			proficiencyBonus: 2,
			skillProficiencies: { perception: "proficient" },
			tableResources: {
				inspiration: 1,
				fate: 0,
				fateTotal: 10,
				divine: 0,
				divineTotal: 10,
				bonusDice: [{ id: "bd-1", sides: 6, quantity: 2, origin: "Descanso" }],
			},
			...custom,
		} as Character;
		useRPGStore.setState({
			activeCampaignId: "camp-test-1",
			characters: [char],
		});
		return char;
	}

	it("não repete os números da ficha: CA, INIC, MOV e PASSIVA ficam só na ficha da mesa", () => {
		setupCharacter();
		setup({ characterId: "char-sync-1" });
		expect(screen.queryByTestId("token-character-stats")).toBeNull();
		expect(screen.queryByText("INIC")).toBeNull();
		expect(screen.queryByText("MOV")).toBeNull();
		expect(screen.queryByText("PASSIVA")).toBeNull();
		// quem quer os números abre a ficha
		expect(
			screen.getByRole("button", { name: "Abrir ficha na mesa" }),
		).toBeTruthy();
	});

	it("mostra vida temporária (+5 temp) e absorve dano da vida temporária antes da vida atual", async () => {
		setupCharacter({ health: 20, healthMax: 25, tempHealth: 5 });
		const { onUpdateToken } = setup({ characterId: "char-sync-1" });
		expect(screen.getByText("+5 temp")).toBeTruthy();

		const minus1 = screen.getByRole("button", { name: "-1" });
		fireEvent.click(minus1);
		await waitFor(() => {
			const updated = useRPGStore
				.getState()
				.characters.find((c) => c.id === "char-sync-1");
			expect(updated?.tempHealth).toBe(4);
		});
		expect(onUpdateToken).not.toHaveBeenCalled();
	});

	it("permite definir vida temporária pelo formulário e sincroniza na ficha", async () => {
		setupCharacter({ tempHealth: 0 });
		setup({ characterId: "char-sync-1" });
		const input = screen.getByRole("spinbutton", { name: "Vida temporária" });
		fireEvent.change(input, { target: { value: "10" } });
		const submit = screen.getByRole("button", { name: "Definir" });
		fireEvent.click(submit);
		await waitFor(() => {
			const updated = useRPGStore
				.getState()
				.characters.find((c) => c.id === "char-sync-1");
			expect(updated?.tempHealth).toBe(10);
		});
	});

	it("permite zerar vida temporária com botão Zerar", async () => {
		setupCharacter({ tempHealth: 8 });
		setup({ characterId: "char-sync-1" });
		const zerar = screen.getByRole("button", { name: "Zerar" });
		fireEvent.click(zerar);
		await waitFor(() => {
			const updated = useRPGStore
				.getState()
				.characters.find((c) => c.id === "char-sync-1");
			expect(updated?.tempHealth).toBe(0);
		});
	});

	it("mantém o PV máximo e o temporário de Ordem no token", async () => {
		setupCharacter({ system: "ordem" });
		const { onUpdateToken } = setup({
			characterId: "char-sync-1",
			hpCurrent: 8,
			hpMax: 12,
			tempHp: 2,
		});
		expect(screen.getByText("+2 temp")).toBeTruthy();
		fireEvent.change(screen.getByRole("spinbutton", { name: "PV máximo" }), {
			target: { value: "17" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
		await waitFor(() =>
			expect(onUpdateToken).toHaveBeenCalledWith(
				"tok-1",
				expect.objectContaining({ hpMax: 17 }),
			),
		);
		expect(useRPGStore.getState().characters[0].healthMax).toBe(25);
	});
	it("sincroniza a alteração de vida máxima na ficha do personagem", async () => {
		setupCharacter({ health: 20, healthMax: 25 });
		setup({ characterId: "char-sync-1" });
		const maxInput = screen.getByRole("spinbutton", { name: "PV máximo" });
		fireEvent.change(maxInput, { target: { value: "30" } });
		const aplicar = screen.getByRole("button", { name: "Aplicar" });
		fireEvent.click(aplicar);
		await waitFor(() => {
			const updated = useRPGStore
				.getState()
				.characters.find((c) => c.id === "char-sync-1");
			expect(updated?.healthMax).toBe(30);
		});
	});

	it("permite usar inspiração e gastar dado bônus diretamente no menu do token", async () => {
		setupCharacter();
		setup({ characterId: "char-sync-1" });
		expect(screen.getByTestId("token-character-resources")).toBeTruthy();
		expect(screen.getByText("Inspiração")).toBeTruthy();

		const usarInsp = screen.getByRole("button", { name: "Usar (1)" });
		fireEvent.click(usarInsp);
		await waitFor(() => {
			const updated = useRPGStore
				.getState()
				.characters.find((c) => c.id === "char-sync-1");
			expect(updated?.tableResources?.inspiration).toBe(0);
		});

		const dieChip = screen.getByRole("button", {
			name: /Rolar d6 \(Descanso\) e gastar 1/i,
		});
		fireEvent.click(dieChip);
		await waitFor(() => {
			const updated = useRPGStore
				.getState()
				.characters.find((c) => c.id === "char-sync-1");
			expect(updated?.tableResources?.bonusDice[0].quantity).toBe(1);
		});
	});

	it("permite adicionar, visualizar e zerar vida temporária em token sem ficha vinculada", async () => {
		const { onUpdateToken } = setup({
			characterId: null,
			hpCurrent: 15,
			hpMax: 20,
			tempHp: 0,
		});

		const input = screen.getByRole("spinbutton", { name: "Vida temporária" });
		fireEvent.change(input, { target: { value: "7" } });
		const submit = screen.getByRole("button", { name: "Definir" });
		fireEvent.click(submit);

		expect(onUpdateToken).toHaveBeenCalledWith("tok-1", { tempHp: 7 });
	});

	it("absorve dano da vida temporária antes do PV atual em token sem ficha vinculada", async () => {
		const { onUpdateToken } = setup({
			characterId: null,
			hpCurrent: 20,
			hpMax: 20,
			tempHp: 5,
		});
		expect(screen.getByText("+5 temp")).toBeTruthy();

		const minus1 = screen.getByRole("button", { name: "-1" });
		fireEvent.click(minus1);

		expect(onUpdateToken).toHaveBeenCalledWith("tok-1", { tempHp: 4 });
	});

	it("permite editar PV atual e PV máximo diretamente pelo formulário em token sem ficha", async () => {
		const { onUpdateToken } = setup({
			characterId: null,
			hpCurrent: 10,
			hpMax: 15,
			tempHp: 0,
		});

		const currentInput = screen.getByRole("spinbutton", { name: "PV atual" });
		const maxInput = screen.getByRole("spinbutton", { name: "PV máximo" });
		fireEvent.change(currentInput, { target: { value: "14" } });
		fireEvent.change(maxInput, { target: { value: "25" } });

		const aplicar = screen.getByRole("button", { name: "Aplicar" });
		fireEvent.click(aplicar);

		await waitFor(() => {
			expect(onUpdateToken).toHaveBeenCalledWith("tok-1", {
				hpCurrent: 14,
				hpMax: 25,
			});
		});
	});

	it("não-mestre sem controle sobre token sem ficha não pode editar o PV", () => {
		setup(
			{
				characterId: null,
				hpCurrent: 10,
				hpMax: 20,
				controlledBy: [],
			},
			false,
		);

		expect(screen.queryByRole("spinbutton", { name: "PV atual" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Aplicar" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Definir" })).toBeNull();
	});

	it("co-mestre edita o PV de token sem ficha, mas não vê as ações do mestre", () => {
		useVTTStore.setState({ isCoGM: true });
		try {
			setup(
				{
					characterId: null,
					hpCurrent: 10,
					hpMax: 20,
					controlledBy: [],
				},
				false,
			);
			expect(screen.getByRole("spinbutton", { name: "PV atual" })).toBeTruthy();
			expect(screen.getByRole("button", { name: "Aplicar" })).toBeTruthy();
			expect(
				screen.queryByRole("button", { name: "Ocultar dos Jogadores" }),
			).toBeNull();
		} finally {
			useVTTStore.setState({ isCoGM: false });
		}
	});
});

it("no tabuleiro 3D, ajusta os PV pelo menu e devolve o foco ao botão Ações", async () => {
	useVTTStore.setState({ isGM: true, activeTokenIdForMenu: "tok-1" });
	const onUpdateToken = vi.fn(async () => true);
	const menuId = "board-menu";
	render(
		<>
			<button type="button" id={`${menuId}-trigger`}>
				Ações
			</button>
			<VTTTokenMenu
				token={{ ...baseToken, hpCurrent: 12, hpMax: 15 }}
				boardMenuId={menuId}
				onUpdateToken={onUpdateToken}
				onDeleteToken={vi.fn(async () => true)}
			/>
		</>,
	);
	const panel = screen.getByRole("region", { name: "Ações de Elbereth" });
	expect(document.activeElement).toBe(panel);
	fireEvent.click(screen.getByRole("button", { name: "-5" }));
	await waitFor(() =>
		expect(onUpdateToken).toHaveBeenCalledWith("tok-1", { hpCurrent: 7 }),
	);
	fireEvent.click(
		screen.getByRole("button", { name: "Aumentar elevação em 1,5 metro" }),
	);
	await waitFor(() =>
		expect(onUpdateToken).toHaveBeenCalledWith("tok-1", { elevation: 1.5 }),
	);
	fireEvent.keyDown(panel, { key: "Escape" });
	expect(
		screen.queryByRole("region", { name: "Ações de Elbereth" }),
	).toBeNull();
	expect(document.activeElement).toBe(
		screen.getByRole("button", { name: "Ações" }),
	);
});
