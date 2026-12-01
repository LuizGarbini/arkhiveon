// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	longsword,
	ringOfAlertness,
	shield,
	studdedLeather,
	thalia,
} from "@/core/rules/thalia.fixture";
import { useRPGStore } from "@/lib/store";
import type { Character, InventoryItem, Item } from "@/lib/store/types";

vi.mock("@/lib/supabase", () => ({ getSupabase: () => null }));
const auth = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/auth", async (orig) => ({
	...(await orig<typeof import("@/lib/auth")>()),
	useAuth: () => ({
		user: auth.userId ? { id: auth.userId } : null,
		session: auth.userId ? { user: { id: auth.userId } } : null,
	}),
}));
const equipOwner = vi.hoisted(() => ({
	saveLimit: vi.fn(async () => {}),
	save: vi.fn(async () => ({ ok: true }) as { ok: boolean; message?: string }),
}));
vi.mock("@/lib/character-equipment", () => ({
	saveEquipmentAsOwner: equipOwner.save,
	saveCharacterAttunementLimit: equipOwner.saveLimit,
}));
vi.mock("@tanstack/react-router", async (orig) => {
	const actual = await orig<typeof import("@tanstack/react-router")>();
	return {
		...actual,
		Link: ({
			children,
			to,
			params,
			search,
			className,
		}: {
			children?: import("react").ReactNode;
			to?: string;
			params?: { itemId?: string };
			search?: { edit?: boolean; tab?: string };
			className?: string;
		}) => {
			const path = String(to ?? "").replace("$itemId", params?.itemId ?? "");
			const query = new URLSearchParams();
			if (search?.edit) query.set("edit", "true");
			if (search?.tab) query.set("tab", search.tab);
			const qs = query.toString();
			return (
				<a href={qs ? `${path}?${qs}` : path} className={className}>
					{children}
				</a>
			);
		},
	};
});

import { EquipmentDialog } from "./equipment-dialog";

function make(id: string, data: Partial<Item>): Item {
	return { ...ringOfAlertness, id, name: id, bonuses: undefined, ...data };
}

const gloves = make("gloves", {
	name: "Luvas de Poder de Ogro",
	type: "Item Maravilhoso",
	slot: "hands",
	requiresAttunement: true,
	abilityBonuses: [{ id: "a", ability: "strength", mode: "set", value: 19 }],
});
const amulet = make("amulet", {
	name: "Amuleto da Saúde",
	type: "Amuleto",
	requiresAttunement: true,
	abilityBonuses: [
		{ id: "a", ability: "constitution", mode: "set", value: 19 },
	],
});
const protRing = make("prot", {
	name: "Anel da Proteção",
	type: "Anel",
	requiresAttunement: true,
	bonuses: [{ id: "a", target: "ac", value: 1 }],
});
const newRing = make("ring-new", {
	name: "Anel Novo",
	type: "Anel",
	requiresAttunement: true,
	bonuses: [{ id: "a", target: "ac", value: 2 }],
});
const evasionRing = make("ring-free", {
	name: "Anel da Evasão",
	type: "Anel",
	bonuses: [{ id: "a", target: "ac", value: 1 }],
});

const allItems = [
	longsword,
	shield,
	studdedLeather,
	gloves,
	amulet,
	protRing,
	newRing,
	evasionRing,
];

function entry(
	item: Item,
	location: InventoryItem["location"],
	extra: Partial<InventoryItem> = {},
): InventoryItem {
	return {
		id: `e-${item.id}`,
		name: item.name,
		quantity: 1,
		weightLbs: 0,
		location,
		campaignItemId: item.id,
		...(item.requiresAttunement ? { isAttuned: true } : {}),
		...extra,
	};
}

const updateCharacter = vi.fn();

function setup({
	role = "owner",
	inventory,
	createdBy,
	items = [],
	patch = {},
}: {
	role?: "owner" | "viewer";
	inventory: InventoryItem[];
	createdBy?: string;
	items?: Item[];
	patch?: Partial<Character>;
}) {
	const character = {
		...thalia,
		strength: 14,
		constitution: 14,
		dexterity: 12,
		level: 7,
		healthMax: 58,
		armorClass: 11,
		characterName: "Thalia",
		...patch,
		createdBy: createdBy ?? thalia.createdBy,
		inventoryList: inventory,
	} as unknown as Character;
	useRPGStore.setState({
		campaigns: [{ id: "camp-1", worldId: "world-1", myRole: role }] as never,
		activeCampaignId: "camp-1",
		items: [...allItems, ...items],
		characters: [character],
		imageAssets: [],
		updateCharacter: updateCharacter as never,
	});
	render(
		<EquipmentDialog
			character={character}
			open
			onOpenChange={() => {}}
			speedUnit="m"
		/>,
	);
	return character;
}

function statCard(label: string): HTMLElement {
	return screen.getByText(label).closest("div")?.parentElement as HTMLElement;
}

function vento(bonuses: Item["bonuses"] | null, id = "it-cape"): Item {
	const base = make(id, {
		name: "Capa do Vento",
		type: "Capa",
		slot: "cloak",
		requiresAttunement: false,
		bonuses: undefined,
		armor: undefined,
		abilityBonuses: undefined,
	});
	if (bonuses === null) {
		return {
			...base,
			bonuses: null,
			armor: null,
			abilityBonuses: null,
		} as unknown as Item;
	}
	return { ...base, bonuses };
}

const dantePatch: Partial<Character> = {
	characterName: "Dante Diavolo",
	armorClass: 28,
	dexterity: 14,
	initiative: 2,
	speed: 9,
};

beforeEach(() => {
	updateCharacter.mockReset();
	equipOwner.save.mockClear();
	equipOwner.saveLimit.mockClear();
	auth.userId = "";
});
afterEach(cleanup);

describe("EquipmentDialog", () => {
	it("mostra os seis slots novos e um item no brinco", () => {
		const earring = make("ear", {
			name: "Brinco de Prata",
			type: "Item Maravilhoso",
			slot: "earring",
			bonuses: [{ id: "b", target: "ac", value: 1 }],
		});
		setup({
			inventory: [entry(earring, "equipped", { slot: "earring" })],
			items: [earring],
		});
		expect(
			screen.getByRole("button", { name: /Brinco: Brinco de Prata/ }),
		).toBeTruthy();
		for (const name of [
			"Bracelete",
			"Cinto",
			"Braçadeiras",
			"Anel 3",
			"Anel 4",
		]) {
			expect(
				screen.getByRole("button", { name: new RegExp(`${name}: vazio`) }),
			).toBeTruthy();
		}
	});

	it("mostra os atributos com os itens e o que mudou", () => {
		setup({
			inventory: [
				entry(gloves, "equipped", { slot: "hands" }),
				entry(amulet, "equipped", { slot: "neck" }),
			],
		});
		const str = screen.getByText("FOR").closest("li") as HTMLElement;
		expect(within(str).getByText("19")).toBeTruthy();
		expect(within(str).getByText("14")).toBeTruthy();
		expect(screen.getByText("2/3")).toBeTruthy();
		// CON 14 → 19 em nível 7: 58 → 72
		expect(screen.getByText("72")).toBeTruthy();
	});

	it("o resumo mostra a CA com os itens ao lado da CA sem eles", () => {
		setup({
			inventory: [
				entry(studdedLeather, "equipped", { slot: "armor" }),
				entry(shield, "equipped", { slot: "offHand" }),
			],
		});
		const card = screen.getByText("Classe de Armadura").closest("div")
			?.parentElement as HTMLElement;
		// Couro batido 12 + DES +1 + escudo +2 = 15 (sem itens: 11)
		expect(within(card).getByText("15")).toBeTruthy();
		expect(within(card).getByText("11")).toBeTruthy();
	});

	it("equipa um item da mochila no slot vazio e grava o slot", () => {
		setup({ inventory: [entry(protRing, "backpack")] });
		fireEvent.click(screen.getByRole("button", { name: /Anel 1: vazio/ }));
		fireEvent.click(screen.getByRole("button", { name: /Anel da Proteção/ }));
		expect(screen.getByText("O que muda na ficha")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Equipar" }));
		expect(updateCharacter).toHaveBeenCalledTimes(1);
		const [id, patch] = updateCharacter.mock.calls[0];
		expect(id).toBe(thalia.id);
		expect(patch.inventoryList[0]).toMatchObject({
			location: "equipped",
			slot: "ring1",
		});
	});

	it("item que só existe na campanha vira entrada vinculada equipada", () => {
		setup({ inventory: [] });
		fireEvent.click(screen.getByRole("button", { name: /Anel 2: vazio/ }));
		fireEvent.click(screen.getByRole("button", { name: /Anel da Evasão/ }));
		fireEvent.click(screen.getByRole("button", { name: "Equipar" }));
		const [, patch] = updateCharacter.mock.calls[0];
		expect(patch.inventoryList).toHaveLength(1);
		expect(patch.inventoryList[0]).toMatchObject({
			campaignItemId: evasionRing.id,
			location: "equipped",
			slot: "ring2",
		});
	});

	it("trocar o item do slot devolve o antigo para a mochila", () => {
		setup({
			inventory: [
				entry(evasionRing, "equipped", { slot: "ring1" }),
				entry(newRing, "backpack"),
			],
		});
		fireEvent.click(
			screen.getByRole("button", { name: /Anel 1: Anel da Evasão/ }),
		);
		fireEvent.click(screen.getByRole("button", { name: /Anel Novo/ }));
		fireEvent.click(screen.getByRole("button", { name: "Equipar" }));
		const [, patch] = updateCharacter.mock.calls[0];
		const old = patch.inventoryList.find(
			(e: InventoryItem) => e.id === `e-${evasionRing.id}`,
		);
		expect(old).toMatchObject({ location: "backpack" });
		expect(old.slot).toBeUndefined();
	});

	it.each(["owner", "viewer"] as const)(
		"permite salvar vagas pelo contador com papel %s",
		async (role) => {
			auth.userId = "jogador";
			const character = setup({
				role,
				createdBy: role === "viewer" ? "jogador" : "outra-pessoa",
				inventory: [],
			});
			fireEvent.click(
				screen.getByRole("button", { name: /alterar limite de sintonização/i }),
			);
			const input = await screen.findByRole("textbox", {
				name: "Vagas de sintonização",
			});
			fireEvent.change(input, { target: { value: "6" } });
			fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
			await vi.waitFor(() =>
				expect(equipOwner.saveLimit).toHaveBeenCalledWith(character.id, 6),
			);
		},
	);

	it("mostra as vagas do personagem e equipa o quarto item sintonizado", () => {
		auth.userId = "jogador";
		setup({
			role: "viewer",
			createdBy: "jogador",
			patch: { attunementLimit: 4 },
			inventory: [
				entry(gloves, "equipped", { slot: "hands" }),
				entry(amulet, "equipped", { slot: "neck" }),
				entry(protRing, "equipped", { slot: "ring1" }),
				entry(newRing, "backpack", { isAttuned: false }),
			],
		});
		expect(screen.getByText("3/4")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /Anel 2: vazio/ }));
		fireEvent.click(screen.getByRole("button", { name: /Anel Novo/ }));
		expect(screen.getByText(/4\/4 vagas usadas/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Equipar" }));
		expect(equipOwner.save).toHaveBeenCalledWith(
			expect.objectContaining({
				next: expect.arrayContaining([
					expect.objectContaining({
						id: `e-${newRing.id}`,
						slot: "ring2",
						isAttuned: true,
					}),
				]),
			}),
		);
	});

	it("avisa quando já há 3 itens sintonizados", () => {
		setup({
			inventory: [
				entry(gloves, "equipped", { slot: "hands" }),
				entry(amulet, "equipped", { slot: "neck" }),
				entry(protRing, "equipped", { slot: "ring1" }),
				entry(newRing, "backpack"),
			],
		});
		fireEvent.click(screen.getByRole("button", { name: /Anel 2: vazio/ }));
		fireEvent.click(screen.getByRole("button", { name: /Anel Novo/ }));
		expect(screen.getByText(/Já há 3 itens sintonizados/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Equipar" }));
		const [, patch] = updateCharacter.mock.calls[0];
		const equipped = patch.inventoryList.find(
			(e: InventoryItem) => e.id === `e-${newRing.id}`,
		);
		expect(equipped).toMatchObject({ location: "equipped", isAttuned: false });
	});

	it("tirar a sintonia pelo item equipado grava isAttuned falso", () => {
		setup({
			inventory: [entry(protRing, "equipped", { slot: "ring1" })],
		});
		fireEvent.click(
			screen.getByRole("button", { name: /Anel 1: Anel da Proteção/ }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Sintonizado" }));
		const [, patch] = updateCharacter.mock.calls[0];
		expect(patch.inventoryList[0].isAttuned).toBe(false);
	});

	it("desequipar leva o item para a mochila", () => {
		setup({ inventory: [entry(longsword, "equipped", { slot: "mainHand" })] });
		fireEvent.click(
			screen.getByRole("button", { name: /Mão principal: Espada longa/ }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Desequipar" }));
		const [, patch] = updateCharacter.mock.calls[0];
		expect(patch.inventoryList[0]).toMatchObject({ location: "backpack" });
	});

	it("a aba Mochila lista o guardado e equipa com um clique", () => {
		setup({ inventory: [entry(protRing, "backpack")] });
		fireEvent.click(screen.getByRole("tab", { name: /Mochila/ }));
		fireEvent.click(
			screen.getByRole("button", {
				name: /Equipar Anel da Proteção em Anel 1/,
			}),
		);
		const [, patch] = updateCharacter.mock.calls[0];
		expect(patch.inventoryList[0]).toMatchObject({
			location: "equipped",
			slot: "ring1",
		});
	});

	it("quem não é mestre vê tudo, mas não troca o equipamento", () => {
		setup({
			role: "viewer",
			inventory: [entry(longsword, "equipped", { slot: "mainHand" })],
		});
		const emptyHead = screen.getByRole("button", { name: /Cabeça: vazio/ });
		expect((emptyHead as HTMLButtonElement).disabled).toBe(true);
		expect(screen.getByText(/Só quem criou a ficha, o mestre/)).toBeTruthy();
	});

	describe("jogador (quem criou a ficha)", () => {
		const asPlayer = (inventory: InventoryItem[]) => {
			auth.userId = "player-1";
			return setup({ role: "viewer", inventory, createdBy: "player-1" });
		};

		it("equipa o que já tem, pela função segura e não pela ficha", () => {
			asPlayer([entry(protRing, "backpack")]);
			fireEvent.click(screen.getByRole("button", { name: /Anel 1: vazio/ }));
			fireEvent.click(screen.getByRole("button", { name: /Anel da Proteção/ }));
			fireEvent.click(screen.getByRole("button", { name: "Equipar" }));
			expect(updateCharacter).not.toHaveBeenCalled();
			expect(equipOwner.save).toHaveBeenCalledTimes(1);
			const [input] = equipOwner.save.mock.calls[0] as unknown as [
				{ characterId: string; next: InventoryItem[] },
			];
			expect(input.characterId).toBe(thalia.id);
			expect(input.next[0]).toMatchObject({
				location: "equipped",
				slot: "ring1",
			});
		});

		it("não vê itens da campanha que não são dele para equipar", () => {
			asPlayer([]);
			fireEvent.click(screen.getByRole("button", { name: /Anel 2: vazio/ }));
			expect(screen.queryByText("Anel da Evasão")).toBeNull();
			expect(screen.queryByText("Itens da campanha")).toBeNull();
		});

		it("desequipar também vai pela função segura", () => {
			asPlayer([entry(longsword, "equipped", { slot: "mainHand" })]);
			fireEvent.click(
				screen.getByRole("button", { name: /Mão principal: Espada longa/ }),
			);
			fireEvent.click(screen.getByRole("button", { name: "Desequipar" }));
			expect(updateCharacter).not.toHaveBeenCalled();
			const [input] = equipOwner.save.mock.calls[0] as unknown as [
				{ next: InventoryItem[] },
			];
			expect(input.next[0]).toMatchObject({ location: "backpack" });
		});

		it("jogador de outra ficha continua só lendo", () => {
			auth.userId = "outro-jogador";
			setup({
				role: "viewer",
				inventory: [entry(protRing, "backpack")],
				createdBy: "player-1",
			});
			const emptyHead = screen.getByRole("button", { name: /Cabeça: vazio/ });
			expect((emptyHead as HTMLButtonElement).disabled).toBe(true);
			expect(
				screen.queryByRole("button", {
					name: /alterar limite de sintonização/i,
				}),
			).toBeNull();
		});
	});

	it("painel mostra a origem do bônus e a CA sobe (to diferente de from)", () => {
		const cape = vento([
			{ id: "ac", target: "ac", value: 3 },
			{ id: "in", target: "initiative", value: 2 },
			{ id: "sp", target: "speed", value: 3 },
		]);
		setup({
			inventory: [entry(cape, "equipped", { slot: "cloak" })],
			items: [cape],
			patch: dantePatch,
		});
		const ac = statCard("Classe de Armadura");
		expect(within(ac).getByText("31")).toBeTruthy();
		expect(within(ac).getByText("28")).toBeTruthy();
		expect(within(ac).getByText("Capa do Vento +3")).toBeTruthy();
		const init = statCard("Iniciativa");
		expect(within(init).getByText("+4")).toBeTruthy();
		expect(within(init).getByText("+2")).toBeTruthy();
		expect(within(init).getByText("Capa do Vento +2")).toBeTruthy();
		const speed = statCard("Desloc.");
		expect(within(speed).getByText("12m")).toBeTruthy();
		expect(within(speed).getByText("9m")).toBeTruthy();
		expect(within(speed).getByText("Capa do Vento +3m")).toBeTruthy();
	});

	it("capa equipada sem número avisa no slot e na lista do painel", () => {
		const cape = vento(null, "it-cape-silent");
		setup({
			inventory: [entry(cape, "equipped", { slot: "cloak" })],
			items: [cape],
			patch: dantePatch,
		});
		expect(screen.getByText("Sem número na ficha")).toBeTruthy();
		const tile = screen.getByRole("button", { name: /Capa: Capa do Vento/ });
		expect(tile.getAttribute("title")).toBe("Sem número na ficha");
		expect(tile.getAttribute("aria-label")).toContain("Sem número na ficha");
		expect(within(tile).queryByText("Sem número na ficha")).toBeNull();
		expect(
			within(tile).queryByRole("link", { name: "Editar item" }),
		).toBeNull();
		const badge = within(tile).getByText("Sem bônus");
		expect(badge.className).not.toContain("truncate");
		expect(within(tile).getByText("Capa")).toBeTruthy();
		const links = screen.getAllByRole("link", { name: "Editar item" });
		expect(links).toHaveLength(1);
		for (const link of links) {
			const href = link.getAttribute("href") ?? "";
			expect(href).toContain(cape.id);
			expect(href).toContain("edit=true");
			expect(href).toContain("tab=bonus");
			expect(link.className).toContain("min-h-11");
		}
		const ac = statCard("Classe de Armadura");
		expect(within(ac).getByText("28")).toBeTruthy();
		expect(within(ac).queryByText("31")).toBeNull();
	});

	it("quem não gerencia o item vê o aviso sem o atalho Editar item", () => {
		auth.userId = "player-1";
		const cape = vento(null, "it-cape-silent");
		setup({
			role: "viewer",
			inventory: [entry(cape, "equipped", { slot: "cloak" })],
			items: [cape],
			patch: dantePatch,
			createdBy: "gm-sheet",
		});
		expect(screen.getAllByText("Sem número na ficha").length).toBeGreaterThan(
			0,
		);
		expect(screen.queryByRole("link", { name: "Editar item" })).toBeNull();
		expect(
			screen
				.getByRole("button", { name: /Capa: Capa do Vento/ })
				.getAttribute("title"),
		).toBe("Sem número na ficha");
	});

	it("a mesma capa na mochila não soma na CA do painel", () => {
		const cape = vento([{ id: "ac", target: "ac", value: 3 }], "it-cape-bag");
		setup({
			inventory: [entry(cape, "backpack")],
			items: [cape],
			patch: dantePatch,
		});
		const ac = statCard("Classe de Armadura");
		expect(within(ac).getByText("28")).toBeTruthy();
		expect(within(ac).queryByText("31")).toBeNull();
		expect(within(ac).queryByText("Capa do Vento +3")).toBeNull();
	});

	it("equipado sem slot aparece à parte, com Desequipar", () => {
		const wonder = make("wonder", { type: "Item Maravilhoso", name: "Pedra" });
		allItems.push(wonder);
		setup({ inventory: [entry(wonder, "equipped")] });
		expect(screen.getByText(/Equipados sem slot/)).toBeTruthy();
		allItems.pop();
	});
});
