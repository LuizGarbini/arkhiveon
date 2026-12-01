// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { itemSlotOf } from "@/core/rules/equipment";
import { ITEM_CATEGORIES } from "@/core/rules/item-mechanics";
import type { Item } from "@/lib/store";
import { itemDefaults, useRPGStore } from "@/lib/store";

window.matchMedia =
	window.matchMedia ||
	(() => ({
		matches: false,
		media: "",
		onchange: null,
		addListener: vi.fn(),
		removeListener: vi.fn(),
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		dispatchEvent: vi.fn(),
	}));

vi.mock("@/lib/supabase", () => ({
	getSupabase: () => null,
}));
vi.mock("@tanstack/react-router", async (orig) => ({
	...(await orig<typeof import("@tanstack/react-router")>()),
	useNavigate: () => vi.fn(),
	Link: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/lib/auth", async (orig) => ({
	...(await orig<typeof import("@/lib/auth")>()),
	useAuth: () => ({ user: { id: "u1" }, session: null }),
}));
vi.mock("@/components/ui/toast", () => ({
	useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}));

import { ItemEditButton, ItemForm } from "./item-form";

const addItem = vi.fn((_payload: unknown) => ({ id: "created-1" }) as Item);
const updateItem = vi.fn((_id: string, _patch: unknown) => undefined);

afterEach(cleanup);

beforeEach(() => {
	addItem.mockClear();
	updateItem.mockClear();
	useRPGStore.setState({
		campaigns: [
			{
				id: "camp-1",
				name: "Mesa",
				ownerId: "u1",
				myRole: "owner",
				system: "dnd5e",
			},
		] as never,
		activeCampaignId: "camp-1",
		items: [],
		addItem: addItem as never,
		updateItem: updateItem as never,
		syncError: null,
	} as never);
});

describe("ItemForm (cadastro rico)", () => {
	it("Criar fica desabilitado sem nome e o nome aparece ao vivo na lateral", () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		const submit = screen.getByRole("button", { name: /Criar arma/i });
		expect((submit as HTMLButtonElement).disabled).toBe(true);
		expect(screen.getAllByText("Dê um nome para criar a arma.").length).toBe(1);
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Lâmina da Aurora" },
		});
		expect((submit as HTMLButtonElement).disabled).toBe(false);
		expect(screen.getByTestId("item-live-name").textContent).toBe(
			"Lâmina da Aurora",
		);
	});

	it("troca de aba mostra o painel certo e salvar envia a arma", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Lâmina da Aurora" },
		});
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Ataque/ }));
		expect(screen.getByTestId("item-tab-mechanics")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Dados"), {
			target: { value: "1d8" },
		});
		fireEvent.click(screen.getByRole("button", { name: /Versátil/ }));
		fireEvent.change(screen.getByLabelText(/duas mãos/), {
			target: { value: "1d10" },
		});
		fireEvent.click(screen.getByRole("button", { name: /Criar arma/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const payload = addItem.mock.calls[0][0] as unknown as Item;
		expect(payload.name).toBe("Lâmina da Aurora");
		expect(payload.type).toBe("Arma");
		expect(payload.weapon?.damageDice).toBe("1d8");
		expect(payload.weapon?.properties).toEqual(["versatile"]);
		expect(payload.weapon?.versatileDice).toBe("1d10");
		expect(payload.origin).toEqual({ kind: "blank" });
	});

	it("Atributo é um Select com os 6 atributos (sem Acuidade) e salva Carisma", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Lâmina do Pacto" },
		});
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Ataque/ }));
		const select = screen.getByRole("combobox", {
			name: "Atributo de ataque",
		});
		// Select do DS (shadcn/Base UI), não o <select> nativo.
		expect(select.tagName).toBe("BUTTON");
		expect(document.querySelectorAll("select")).toHaveLength(0);
		await act(async () => {
			fireEvent.click(select);
		});
		const options = await screen.findAllByRole("option");
		expect(options.map((o) => o.textContent)).toEqual([
			"Força",
			"Destreza",
			"Constituição",
			"Inteligência",
			"Sabedoria",
			"Carisma",
		]);
		expect(screen.getByRole("button", { name: "Acuidade" })).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Dados"), {
			target: { value: "1d8" },
		});
		const carisma = screen.getByRole("option", { name: "Carisma" });
		await act(async () => {
			fireEvent.mouseMove(carisma);
		});
		await act(async () => {
			fireEvent.click(carisma);
		});
		expect(select.textContent).toContain("Carisma");
		fireEvent.click(screen.getByRole("button", { name: /Criar arma/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const payload = addItem.mock.calls[0][0] as unknown as Item;
		expect(payload.weapon?.ability).toBe("charisma");
	});

	it("arma antiga com Acuidade abre como Destreza + chip Acuidade e salva dexterity", async () => {
		const legacy: Item = {
			...itemDefaults,
			id: "rap-1",
			createdAt: 1,
			createdBy: "u1",
			name: "Rapieira",
			type: "Arma",
			campaignIds: ["camp-1"],
			weapon: {
				damageDice: "1d8",
				damageType: "piercing",
				ability: "finesse" as never,
				weaponCategory: "martial",
				properties: [],
				customProperties: [],
				extraDamage: [],
			},
		};
		render(<ItemEditButton item={legacy} open onOpenChange={() => {}} />);
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Ataque/ }));
		const select = screen.getByRole("combobox", {
			name: "Atributo de ataque",
		});
		expect(select.textContent).toContain("Destreza");
		expect(
			screen
				.getByRole("button", { name: "Acuidade" })
				.getAttribute("aria-pressed"),
		).toBe("true");
		fireEvent.click(screen.getByRole("button", { name: /Salvar alterações/i }));
		await vi.waitFor(() => expect(updateItem).toHaveBeenCalledTimes(1));
		const [, patch] = updateItem.mock.calls[0] as [string, Item];
		expect(patch.weapon?.ability).toBe("dexterity");
		expect(patch.weapon?.properties).toEqual(["finesse"]);
	});

	it("dado inválido mostra erro e não salva", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "X" } });
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Ataque/ }));
		fireEvent.change(screen.getByLabelText("Dados"), {
			target: { value: "abc" },
		});
		expect(screen.getByText("Use dados no formato 1d8 ou 2d6.")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /Criar arma/i }));
		await new Promise((r) => setTimeout(r, 20));
		expect(addItem).not.toHaveBeenCalled();
	});

	it("item antigo (texto livre) abre e salva sem perder campos", async () => {
		const legacy: Item = {
			...itemDefaults,
			id: "old-1",
			createdAt: 1,
			createdBy: "u1",
			name: "Anel velho",
			type: "Anel",
			owner: "Thalia",
			attunedTo: "Thalia",
			charges: "3/7",
			equipped: true,
			stats: "+1 em CA",
			properties: "Mágico",
			visibility: "public",
			publicationScope: "global",
			campaignIds: ["camp-1"],
			entityLinks: [
				{ id: "l1", entityKind: "npc", entityId: "n1", relation: "x" },
			] as never,
		};
		render(<ItemEditButton item={legacy} open onOpenChange={() => {}} />);
		expect(screen.getByText("Editar item")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /Salvar alterações/i }));
		await vi.waitFor(() => expect(updateItem).toHaveBeenCalledTimes(1));
		const [id, patch] = updateItem.mock.calls[0] as [string, Item];
		expect(id).toBe("old-1");
		expect(patch).toMatchObject({
			owner: "Thalia",
			attunedTo: "Thalia",
			charges: "3/7",
			equipped: true,
			stats: "+1 em CA",
			properties: "Mágico",
			visibility: "public",
			publicationScope: "global",
		});
		expect(patch.entityLinks).toHaveLength(1);
		expect(patch.weapon).toBeUndefined();
	});

	it("categoria Munição abre a aba Efeitos e salva o bloco ammo", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Flecha flamejante" },
		});
		const category = screen.getByRole("combobox", { name: "Categoria" });
		await act(async () => {
			fireEvent.click(category);
		});
		const municao = await screen.findByRole("option", { name: "Munição" });
		await act(async () => {
			fireEvent.mouseMove(municao);
		});
		await act(async () => {
			fireEvent.click(municao);
		});
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Efeitos/ }));
		expect(screen.getByTestId("item-tab-mechanics")).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Rótulo"), {
			target: { value: "flecha" },
		});
		fireEvent.change(screen.getByLabelText("Dados"), {
			target: { value: "1d8" },
		});
		fireEvent.click(screen.getByRole("button", { name: /Criar item/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const payload = addItem.mock.calls[0][0] as unknown as Item;
		expect(payload.type).toBe("Munição");
		expect(payload.ammo?.unitLabel).toBe("flecha");
		expect(payload.ammo?.damage).toEqual({ amount: "1d8", type: "piercing" });
		expect(payload.weapon).toBeUndefined();
	});

	it("condição da munição escolhe da lista oficial D&D, não texto livre", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Flecha envenenada" },
		});
		const category = screen.getByRole("combobox", { name: "Categoria" });
		await act(async () => {
			fireEvent.click(category);
		});
		const municao = await screen.findByRole("option", { name: "Munição" });
		await act(async () => {
			fireEvent.mouseMove(municao);
		});
		await act(async () => {
			fireEvent.click(municao);
		});
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Efeitos/ }));
		fireEvent.click(screen.getByRole("button", { name: "Adicionar condição" }));
		expect(screen.queryByLabelText("Nome da condição")).toBeNull();
		const condition = screen.getByRole("combobox", { name: "Condição" });
		expect(condition.textContent).toContain("Envenenado");
		await act(async () => {
			fireEvent.click(condition);
		});
		const labels = (await screen.findAllByRole("option")).map(
			(option) => option.textContent,
		);
		expect(labels[0]).toBe("Envenenado");
		expect(labels).toContain("Contido");
		expect(labels.some((label) => /chamas/i.test(label ?? ""))).toBe(false);
		fireEvent.change(screen.getByLabelText("Notas da condição"), {
			target: { value: "CD 13 Constituição, 1 minuto." },
		});
		fireEvent.click(screen.getByRole("button", { name: /Criar item/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const payload = addItem.mock.calls[0][0] as unknown as Item;
		expect(payload.ammo?.conditions).toEqual([
			expect.objectContaining({
				key: "poisoned",
				name: "Envenenado",
				notes: "CD 13 Constituição, 1 minuto.",
			}),
		]);
	});

	async function pick(combo: HTMLElement, optionName: string) {
		await act(async () => {
			fireEvent.click(combo);
		});
		const option = await screen.findByRole("option", { name: optionName });
		await act(async () => {
			fireEvent.mouseMove(option);
		});
		await act(async () => {
			fireEvent.click(option);
		});
	}

	it("cadastra onde o item se veste e quais atributos ele altera", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Luvas de Poder de Ogro" },
		});
		await pick(
			screen.getByRole("combobox", { name: "Categoria" }),
			"Item Maravilhoso",
		);
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Bônus/ }));

		await pick(
			screen.getByRole("combobox", { name: "Onde o item é vestido" }),
			"Mãos (luvas)",
		);
		fireEvent.click(screen.getByRole("button", { name: "Adicionar atributo" }));
		await pick(
			screen.getByRole("combobox", { name: "Como altera" }),
			"Fixa em",
		);
		// Ao trocar para "Fixa em" o valor já vem num número típico (19).
		expect(
			(screen.getByLabelText("Valor do atributo") as HTMLInputElement).value,
		).toBe("19");

		fireEvent.click(screen.getByRole("button", { name: /Criar item/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const payload = addItem.mock.calls[0][0] as unknown as Item;
		expect(payload.slot).toBe("hands");
		expect(payload.abilityBonuses).toEqual([
			expect.objectContaining({
				ability: "strength",
				mode: "set",
				value: 19,
			}),
		]);
	});

	it("item sem slot nem atributo não grava esses campos", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Adaga" },
		});
		fireEvent.click(screen.getByRole("button", { name: /Criar arma/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const payload = addItem.mock.calls[0][0] as unknown as Item;
		expect(payload.slot).toBeUndefined();
		expect(payload.abilityBonuses).toBeUndefined();
	});

	it("o seletor de categoria oferece Capa e cada tipo canônico", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		const category = screen.getByRole("combobox", { name: "Categoria" });
		expect(category.tagName).not.toBe("SELECT");
		await act(async () => {
			fireEvent.click(category);
		});
		const labels = (await screen.findAllByRole("option")).map(
			(option) => option.textContent,
		);
		expect([...ITEM_CATEGORIES]).toEqual([...CANONICAL_ITEM_TYPES]);
		for (const type of CANONICAL_ITEM_TYPES) {
			expect(labels).toContain(type);
		}
		expect(labels).toContain("Capa");
	});

	it("Brincos é selecionável e grava o tipo Brincos", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Argolas da Corte" },
		});
		await pick(screen.getByRole("combobox", { name: "Categoria" }), "Brincos");
		fireEvent.click(screen.getByRole("button", { name: /Criar item/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const payload = addItem.mock.calls[0][0] as unknown as Item;
		expect(payload.type).toBe("Brincos");
	});

	it("Capa é selecionável e grava o tipo Capa", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Manto da Sombra" },
		});
		await pick(screen.getByRole("combobox", { name: "Categoria" }), "Capa");
		fireEvent.click(screen.getByRole("button", { name: /Criar item/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const payload = addItem.mock.calls[0][0] as unknown as Item;
		expect(payload.type).toBe("Capa");
	});

	it("o seletor Soma em lista CD de magia e ataque de magia e grava o alvo", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Frasco de Sangue" },
		});
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Bônus/ }));
		fireEvent.click(screen.getByRole("button", { name: "Adicionar bônus" }));
		const combo = screen.getByRole("combobox", { name: "Soma em" });
		expect(combo.tagName).not.toBe("SELECT");
		await act(async () => {
			fireEvent.click(combo);
		});
		const labels = (await screen.findAllByRole("option")).map(
			(option) => option.textContent,
		);
		expect(labels).toContain("CD de magia");
		expect(labels).toContain("Ataque de magia");
		const option = await screen.findByRole("option", { name: "CD de magia" });
		await act(async () => {
			fireEvent.mouseMove(option);
		});
		await act(async () => {
			fireEvent.click(option);
		});
		fireEvent.change(screen.getByLabelText("Valor"), {
			target: { value: "+3" },
		});
		fireEvent.click(screen.getByRole("button", { name: /Criar arma/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const payload = addItem.mock.calls[0][0] as unknown as Item;
		expect(payload.bonuses).toEqual([
			expect.objectContaining({ target: "spellSaveDc", value: 3 }),
		]);
	});

	it("preserva a condição legada e permite reaproveitar o texto como origem", async () => {
		const armor: Item = {
			...itemDefaults,
			id: "armor-1",
			createdAt: 1,
			createdBy: "u1",
			name: "Devoradora de Raios",
			type: "Armadura",
			campaignIds: ["camp-1"],
			armor: { baseAc: 19, dexMode: "none", armorCategory: "heavy" },
			bonuses: [{ id: "magic", target: "ac", value: 3, when: "magia" }],
		};
		render(<ItemEditButton item={armor} open onOpenChange={() => {}} />);
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Bônus/ }));
		const application = screen.getByRole("combobox", {
			name: "Aplicação do bônus",
		});
		expect(application.textContent).toContain("Situacional");
		expect(screen.getByLabelText<HTMLInputElement>("Condição").value).toBe(
			"magia",
		);

		await pick(application, "Ao equipar");
		expect(screen.getByLabelText<HTMLInputElement>("Origem").value).toBe(
			"magia",
		);
		fireEvent.click(screen.getByRole("button", { name: /Salvar alterações/i }));
		await vi.waitFor(() => expect(updateItem).toHaveBeenCalledTimes(1));
		const [, patch] = updateItem.mock.calls[0] as [string, Item];
		expect(patch.bonuses).toEqual([
			{
				id: "magic",
				target: "ac",
				value: 3,
				application: "equipped",
				origin: "magia",
			},
		]);
	});

	it("o seletor de onde se veste lista os slots novos no Select do DS", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Bônus/ }));
		const combo = screen.getByRole("combobox", {
			name: "Onde o item é vestido",
		});
		expect(combo.tagName).not.toBe("SELECT");
		await act(async () => {
			fireEvent.click(combo);
		});
		const labels = (await screen.findAllByRole("option")).map(
			(option) => option.textContent,
		);
		for (const label of [
			"Brinco",
			"Bracelete",
			"Cinto",
			"Braçadeiras",
			"Anel",
		]) {
			expect(labels).toContain(label);
		}
		expect(labels).not.toContain("Anel 3");
		expect(labels).not.toContain("Anel 4");
	});

	it("tipo capa, elmo, luvas e botas ocupam o slot que o produto já nomeia", () => {
		expect(itemSlotOf({ type: "Capa" })).toBe("cloak");
		expect(itemSlotOf({ type: "capa" })).toBe("cloak");
		expect(itemSlotOf({ type: "Elmo" })).toBe("head");
		expect(itemSlotOf({ type: "Luvas" })).toBe("hands");
		expect(itemSlotOf({ type: "Botas" })).toBe("feet");
	});

	it("item já salvo com tipo capa continua aceito", async () => {
		const legacy: Item = {
			...itemDefaults,
			id: "cloak-1",
			createdAt: 1,
			createdBy: "u1",
			name: "Capa velha",
			type: "capa",
			campaignIds: ["camp-1"],
		};
		render(<ItemEditButton item={legacy} open onOpenChange={() => {}} />);
		const category = screen.getByRole("combobox", { name: "Categoria" });
		expect(category.textContent).toContain("capa");
		fireEvent.click(screen.getByRole("button", { name: /Salvar alterações/i }));
		await vi.waitFor(() => expect(updateItem).toHaveBeenCalledTimes(1));
		const [, patch] = updateItem.mock.calls[0] as [string, Item];
		expect(patch.type).toBe("capa");
	});

	it("campo vazio ou 0 da CA base não grava baseAc 0 na armadura", async () => {
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Traje Elegante" },
		});
		await pick(screen.getByRole("combobox", { name: "Categoria" }), "Armadura");
		const nav = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav).getByRole("button", { name: /Defesa/ }));
		const field = screen.getByLabelText("CA base");
		fireEvent.change(field, { target: { value: "0" } });
		fireEvent.click(screen.getByRole("button", { name: /Criar item/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const zero = addItem.mock.calls[0][0] as unknown as Item;
		expect(zero.type).toBe("Armadura");
		expect(zero.armor?.baseAc).toBeUndefined();

		cleanup();
		addItem.mockClear();
		render(<ItemForm />);
		fireEvent.click(screen.getByRole("button", { name: /Novo Item/i }));
		fireEvent.change(screen.getByLabelText("Nome"), {
			target: { value: "Traje Simples" },
		});
		await pick(screen.getByRole("combobox", { name: "Categoria" }), "Armadura");
		const nav2 = screen.getByRole("navigation", { name: "Seções do item" });
		fireEvent.click(within(nav2).getByRole("button", { name: /Defesa/ }));
		fireEvent.change(screen.getByLabelText("CA base"), {
			target: { value: "" },
		});
		fireEvent.click(screen.getByRole("button", { name: /Criar item/i }));
		await vi.waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
		const empty = addItem.mock.calls[0][0] as unknown as Item;
		expect(empty.armor?.baseAc).toBeUndefined();
	});
});

/** Tipos que o cadastro, os slots e os filtros já nomeiam. Um a menos e o seletor mente. */
const CANONICAL_ITEM_TYPES = [
	"Arma",
	"Armadura",
	"Escudo",
	"Elmo",
	"Capa",
	"Luvas",
	"Botas",
	"Braçadeira",
	"Brincos",
	"Bracelete",
	"Cinto",
	"Poção",
	"Consumível",
	"Munição",
	"Anel",
	"Amuleto",
	"Pergaminho",
	"Varinha",
	"Cajado",
	"Foco Arcano",
	"Item Maravilhoso",
	"Utilitário",
] as const;
