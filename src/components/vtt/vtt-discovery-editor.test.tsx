// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Item } from "@/lib/store/types";
import { DiscoveryEditor } from "./vtt-discovery-editor";

const library = vi.hoisted(() => ({ items: [] as Item[] }));
vi.mock("@/components/character-sheet/use-linked-items", () => ({
	useCampaignItems: () => ({ items: library.items }),
}));
vi.mock("@/lib/worldbuilding/hooks", () => ({
	useActiveCampaignContext: () => ({ id: "mesa", worldId: "mundo" }),
}));

const persistence = vi.hoisted(() => ({ writes: 0 }));
vi.mock("@/lib/vtt/discovery-sync", () => ({
	saveSceneDiscovery: () => {
		persistence.writes++;
	},
	removeSceneDiscovery: vi.fn(),
}));
vi.mock("@/components/entity-links", () => ({ EntityLinkManager: () => null }));

afterEach(() => {
	cleanup();
	library.items = [];
});

it("edita uma descoberta de rascunho e conserva a recompensa do baú", async () => {
	const saveDraft = vi.fn();
	const onSaved = vi.fn();
	render(
		<DiscoveryEditor
			sceneId="rascunho"
			editor={{
				id: "bau",
				x: 0.25,
				y: 0.8,
				current: {
					id: "bau",
					scene_id: "rascunho",
					x_ratio: 0.25,
					y_ratio: 0.8,
					kind: "treasure",
					label: "Baú da guarda",
					skill: "Investigação",
					difficulty: 12,
					title: "Retirada",
					body: "A guarda saiu durante a noite.",
					reward_name: "Selo de bronze",
					reward_quantity: 1,
				},
			}}
			onClose={vi.fn()}
			onSaved={onSaved}
			onSaveDraft={saveDraft}
		/>,
	);
	expect(screen.queryByRole("button", { name: "Remover pista" })).toBeNull();
	fireEvent.change(screen.getByLabelText("Título ao passar no teste"), {
		target: { value: "Última vigília" },
	});
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Abrir sem teste ao se aproximar" }),
	);
	expect(screen.getByLabelText("CD")).toHaveProperty("disabled", true);
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Abrir sem teste ao se aproximar" }),
	);
	expect(screen.getByLabelText("CD")).toHaveProperty("disabled", false);
	fireEvent.change(screen.getByLabelText("CD"), { target: { value: "16" } });
	fireEvent.click(screen.getByRole("button", { name: "Salvar pista" }));
	await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
	expect(saveDraft).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining({
			id: "bau",
			x_ratio: 0.25,
			y_ratio: 0.8,
			title: "Última vigília",
			difficulty: 16,
			kind: "treasure",
			reward_name: "Selo de bronze",
		}),
	);
	expect(persistence.writes).toBe(0);
});

it("salva um baú destrancado sem exigir CD ou perícia", async () => {
	const saveDraft = vi.fn();
	render(
		<DiscoveryEditor
			sceneId="rascunho"
			editor={{
				id: "bau",
				x: 0.25,
				y: 0.8,
				current: {
					id: "bau",
					scene_id: "rascunho",
					x_ratio: 0.25,
					y_ratio: 0.8,
					kind: "treasure",
					label: "Baú da guarda",
					skill: "Investigação",
					difficulty: 12,
					title: "Retirada",
					body: "Tesouro encontrado.",
					reward_name: "Selo de bronze",
				},
			}}
			onClose={vi.fn()}
			onSaved={vi.fn()}
			onSaveDraft={saveDraft}
		/>,
	);
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Abrir sem teste ao se aproximar" }),
	);
	expect(screen.getByLabelText("CD")).toHaveProperty("disabled", true);
	fireEvent.click(screen.getByRole("button", { name: "Salvar pista" }));
	await waitFor(() =>
		expect(saveDraft).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ difficulty: 0, reward_name: "Selo de bronze" }),
		),
	);
});

it("vincula a recompensa a um item publicado nesta campanha", async () => {
	const publicItem = {
		id: "espada",
		name: "Espada da Vigília",
		visibility: "public",
		worldId: "mundo",
		campaignIds: ["mesa"],
		publicationScope: "restricted",
	} as Item;
	library.items = [
		publicItem,
		{
			...publicItem,
			id: "secreto",
			name: "Espada secreta",
			visibility: "master_secret",
		},
		{
			...publicItem,
			id: "outra-mesa",
			name: "Espada de outra mesa",
			campaignIds: ["outra"],
		},
	];
	const saveDraft = vi.fn();
	render(
		<DiscoveryEditor
			sceneId="rascunho"
			editor={{
				id: "bau",
				x: 0.5,
				y: 0.5,
				current: {
					id: "bau",
					scene_id: "rascunho",
					x_ratio: 0.5,
					y_ratio: 0.5,
					kind: "treasure",
					label: "Baú da vigia",
					skill: "Investigação",
					difficulty: 0,
					title: "",
					body: "",
				},
			}}
			onClose={vi.fn()}
			onSaved={vi.fn()}
			onSaveDraft={saveDraft}
		/>,
	);
	fireEvent.click(screen.getByRole("combobox", { name: "Item do acervo" }));
	const option = await screen.findByRole("option", {
		name: "Espada da Vigília",
	});
	expect(screen.queryByRole("option", { name: "Espada secreta" })).toBeNull();
	expect(
		screen.queryByRole("option", { name: "Espada de outra mesa" }),
	).toBeNull();
	fireEvent.mouseMove(option);
	fireEvent.click(option);
	expect(screen.queryByLabelText("Nome da recompensa")).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Salvar pista" }));
	await waitFor(() =>
		expect(saveDraft).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				reward_item_id: "espada",
				reward_name: "Espada da Vigília",
				title: "Espada da Vigília",
			}),
		),
	);
});

it("registra o dano automático configurado pelo mestre", async () => {
	const saveDraft = vi.fn();
	render(
		<DiscoveryEditor
			sceneId="rascunho"
			editor={{
				id: "fio",
				x: 0.5,
				y: 0.5,
				current: {
					id: "fio",
					scene_id: "rascunho",
					x_ratio: 0.5,
					y_ratio: 0.5,
					kind: "trap",
					label: "Fio no corredor",
					skill: "Percepção",
					difficulty: 13,
					title: "Fio encontrado",
					body: "O fio prende um sino.",
					trap_consequence: "Dardos saem da parede.",
				},
			}}
			onClose={vi.fn()}
			onSaved={vi.fn()}
			onSaveDraft={saveDraft}
		/>,
	);
	fireEvent.change(screen.getByLabelText("Dano automático (opcional)"), {
		target: { value: "7" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Salvar pista" }));
	await waitFor(() =>
		expect(saveDraft).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ kind: "trap", trap_damage: 7 }),
		),
	);
});

it("avisa que remover a pista também retira a carta do Diário do grupo", () => {
	render(
		<DiscoveryEditor
			sceneId="cripta"
			editor={{
				id: "carta",
				x: 0.1,
				y: 0.2,
				current: {
					id: "carta",
					scene_id: "cripta",
					x_ratio: 0.1,
					y_ratio: 0.2,
					label: "Lacre",
					skill: "Percepção",
					difficulty: 12,
					title: "Carta",
					body: "Volte amanhã.",
					shared_letter: { title: "Carta", body: "Volte amanhã." },
				},
			}}
			onSaved={vi.fn()}
			onClose={vi.fn()}
		/>,
	);
	fireEvent.click(screen.getByRole("button", { name: "Remover pista" }));
	expect(
		screen.getByText(
			"Remover a pista, os resultados e a carta do Diário de todos?",
		),
	).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
	expect(screen.queryByText("Confirmar remoção")).toBeNull();
});
