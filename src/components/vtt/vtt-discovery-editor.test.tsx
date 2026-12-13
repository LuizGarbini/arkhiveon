// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DiscoveryEditor } from "./vtt-discovery-editor";

const persistence = vi.hoisted(() => ({ writes: 0 }));
vi.mock("@/lib/vtt/discovery-sync", () => ({
	saveSceneDiscovery: () => {
		persistence.writes++;
	},
	removeSceneDiscovery: vi.fn(),
}));
vi.mock("@/components/entity-links", () => ({ EntityLinkManager: () => null }));

afterEach(cleanup);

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
