// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { VTTSaveRequest } from "./use-vtt-save-requests";
import { VTTSaveRequests } from "./vtt-save-requests";
import { VTTTemplateSaveForm } from "./vtt-template-save-form";

const api = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => api }));
const initial = useVTTStore.getState();
const token = {
	id: "scout",
	name: "Batedora",
	sceneId: "scene",
	layer: "token",
} as VTTToken;
const request: VTTSaveRequest = {
	id: "request",
	batch_id: "batch",
	scene_id: "scene",
	token_id: token.id,
	requested_by: "master",
	ability: "dexterity",
	dc: 15,
	label: "Bola de fogo",
	roll_id: null,
	total: null,
	damage_applied: null,
	cancelled: false,
	created_at: "",
};

beforeEach(() => {
	api.rpc.mockReset();
	api.from.mockReset();
	useVTTStore.setState(initial, true);
	useVTTStore.setState({ activeSceneId: "scene", tokens: [token] });
});
afterEach(cleanup);

it("pede uma salvaguarda da área e preserva o lote se o envio precisar ser repetido", async () => {
	const footprint = {
		origin: { x: 20, y: 10 },
		points: [
			{ x: 20, y: 10 },
			{ x: 70, y: 10 },
			{ x: 20, y: 70 },
		],
	};
	api.rpc
		.mockRejectedValueOnce(new Error("timeout"))
		.mockResolvedValue({ error: null });
	render(
		<VTTTemplateSaveForm
			sceneId="scene"
			title="Bola de fogo"
			tokens={[token]}
			footprint={footprint}
			onRefresh={vi.fn().mockResolvedValue(undefined)}
		/>,
	);
	fireEvent.click(screen.getByText("Pedir salvaguardas"));
	fireEvent.change(screen.getByLabelText("CD"), { target: { value: "15" } });
	fireEvent.click(screen.getByRole("button", { name: "Pedir teste" }));
	await screen.findByRole("alert");
	fireEvent.click(screen.getByRole("button", { name: "Pedir teste" }));
	await screen.findByText(/Pedido enviado/);
	expect(api.rpc.mock.calls[0]).toEqual(api.rpc.mock.calls[1]);
	expect(api.rpc).toHaveBeenLastCalledWith(
		"request_vtt_saves",
		expect.objectContaining({
			p_scene_id: "scene",
			p_ids: ["scout"],
			p_ability: "dexterity",
			p_dc: 15,
			p_label: "Bola de fogo",
			p_footprint: footprint,
		}),
	);
});

it("resolve a solicitação com desvantagem e mostra o resultado do banco", async () => {
	api.rpc.mockResolvedValue({
		data: { total: 14, roll_id: "roll" },
		error: null,
	});
	render(
		<VTTSaveRequests
			requests={[request]}
			onRefresh={vi.fn().mockResolvedValue(undefined)}
			canCancel={false}
		/>,
	);
	fireEvent.change(screen.getByLabelText("Modificador"), {
		target: { value: "+3" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Desvantagem" }));
	fireEvent.click(screen.getByRole("button", { name: "Rolar +3" }));
	expect(await screen.findByText("Falhou · 14")).toBeTruthy();
	expect(api.rpc).toHaveBeenCalledExactlyOnceWith("answer_vtt_save", {
		p_request_id: "request",
		p_modifier: 3,
		p_mode: "kl1",
	});
});

it("revisa dano integral e metade arredondada antes de chamar o banco", async () => {
	const second = { ...token, name: "Vigia", id: "watch" };
	useVTTStore.setState({
		isGM: true,
		tokens: [token, second],
		selectedTemplateId: "placed",
	});
	useVTTStore.getState().setActiveTool("template");
	api.rpc.mockResolvedValue({ data: 2, error: null });
	const impact = vi.fn();
	render(
		<VTTSaveRequests
			requests={[
				{ ...request, total: 14 },
				{ ...request, id: "other", token_id: second.id, total: 15 },
			]}
			onRefresh={vi.fn().mockResolvedValue(undefined)}
			onImpact={impact}
			canCancel
		/>,
	);
	fireEvent.click(screen.getByText("Resolver dano de área"));
	await waitFor(() => expect(useVTTStore.getState().activeTool).toBe("select"));
	expect(useVTTStore.getState().showTemplateControls).toBe(false);
	expect(useVTTStore.getState().selectedTemplateId).toBe("placed");
	expect(
		screen.getByRole("button", { name: "Fogo" }).getAttribute("aria-pressed"),
	).toBe("true");
	fireEvent.click(screen.getByRole("button", { name: "Gelo" }));
	const footprint = {
		origin: { x: 0, y: 0 },
		points: [
			{ x: 0, y: 0 },
			{ x: 5, y: 0 },
			{ x: 0, y: 5 },
		],
	};
	api.from.mockReturnValue({
		select: vi.fn().mockReturnThis(),
		eq: vi.fn().mockReturnThis(),
		maybeSingle: async () => ({ data: { footprint } }),
	});
	fireEvent.click(screen.getByRole("button", { name: "Prévia só para mim" }));
	await waitFor(() =>
		expect(useVTTStore.getState().areaImpact).toMatchObject({
			effect: "frost",
			footprint,
			tokenIds: ["scout", "watch"],
		}),
	);
	expect(impact).not.toHaveBeenCalled();
	expect(useVTTStore.getState().seenAreaImpacts).toHaveLength(0);
	fireEvent.click(screen.getByRole("button", { name: "Raio" }));
	fireEvent.click(screen.getByRole("button", { name: "Prévia só para mim" }));
	expect(useVTTStore.getState().areaImpact?.effect).toBe("lightning");
	expect(api.from).toHaveBeenCalledTimes(1);
	fireEvent.click(screen.getByRole("button", { name: "Gelo" }));
	fireEvent.change(screen.getByLabelText("Dano total"), {
		target: { value: "21" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Revisar dano" }));
	expect(screen.getByText("21 de dano")).toBeTruthy();
	expect(screen.getByText("10 de dano")).toBeTruthy();
	expect(api.rpc).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Confirmar dano" }));
	expect(await screen.findByText("Dano de área aplicado")).toBeTruthy();
	expect(impact).toHaveBeenCalledExactlyOnceWith("scene", "batch", "frost");
	expect(api.rpc).toHaveBeenCalledExactlyOnceWith(
		"apply_vtt_save_area_damage",
		{
			p_scene_id: "scene",
			p_batch_id: "batch",
			p_damage: 21,
			p_on_success: "half",
		},
	);
});

it("exige revisar a troca de alvo mesmo com a mesma quantidade, preservando a CD", async () => {
	api.rpc.mockResolvedValue({ error: null });
	const form = (tokens: VTTToken[]) => (
		<VTTTemplateSaveForm
			tokens={tokens}
			sceneId="scene"
			title="Luz"
			onRefresh={vi.fn().mockResolvedValue(undefined)}
		/>
	);
	const { rerender } = render(form([token]));
	fireEvent.click(screen.getByText("Pedir salvaguardas"));
	fireEvent.change(screen.getByLabelText("CD"), { target: { value: "16" } });
	rerender(form([]));
	expect(screen.queryByText("Pedir salvaguardas")).toBeNull();
	rerender(form([{ ...token, id: "mage", name: "Maga" }]));
	fireEvent.click(screen.getByText("Pedir salvaguardas"));
	expect(screen.getByRole("alert").textContent).toContain("Os alvos mudaram");
	const input = screen.getByLabelText("CD") as HTMLInputElement;
	expect(input.value).toBe("16");
	expect(input.form).toBeTruthy();
	if (input.form) fireEvent.submit(input.form);
	expect(api.rpc).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Confirmar 1 alvo" }));
	expect(api.rpc).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Pedir teste" }));
	await screen.findByText(/Pedido enviado/);
	expect(api.rpc).toHaveBeenCalledWith(
		"request_vtt_saves",
		expect.objectContaining({ p_ids: ["mage"], p_dc: 16 }),
	);
});

it("permite enviar sem reconfirmar quando só muda a ordem dos mesmos alvos", async () => {
	api.rpc.mockResolvedValue({ error: null });
	const ally = { ...token, id: "ally" };
	const form = (tokens: VTTToken[]) => (
		<VTTTemplateSaveForm
			tokens={tokens}
			sceneId="scene"
			title="Luz"
			onRefresh={vi.fn().mockResolvedValue(undefined)}
		/>
	);
	const { rerender } = render(form([ally, token]));
	fireEvent.click(screen.getByText("Pedir salvaguardas"));
	fireEvent.change(screen.getByLabelText("CD"), { target: { value: "14" } });
	rerender(form([token, ally]));
	expect(screen.queryByRole("alert")).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Pedir teste" }));
	await screen.findByText(/Pedido enviado/);
	expect(api.rpc).toHaveBeenCalledWith(
		"request_vtt_saves",
		expect.objectContaining({ p_ids: ["ally", "scout"], p_dc: 14 }),
	);
});

it("respeita movimento reduzido na prévia e mantém a revisão de dano disponível", () => {
	vi.stubGlobal("matchMedia", () => ({ matches: true }));
	try {
		useVTTStore.setState({ isGM: true });
		render(
			<VTTSaveRequests
				requests={[{ ...request, total: 9 }]}
				onRefresh={vi.fn()}
				canCancel
			/>,
		);
		fireEvent.click(screen.getByText("Resolver dano de área"));
		fireEvent.click(screen.getByRole("button", { name: "Prévia só para mim" }));
		expect(screen.getByRole("alert").textContent).toContain(
			"movimento reduzido",
		);
		expect(api.from).not.toHaveBeenCalled();
		expect(useVTTStore.getState().areaImpact).toBeNull();
		fireEvent.change(screen.getByLabelText("Dano total"), {
			target: { value: "12" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Revisar dano" }));
		expect(screen.getByText("12 de dano")).toBeTruthy();
		expect(api.rpc).not.toHaveBeenCalled();
	} finally {
		vi.unstubAllGlobals();
	}
});

it("ignora a prévia pendente quando o mestre recolhe o formulário", async () => {
	useVTTStore.setState({ isGM: true });
	api.from.mockReturnValue({
		select: vi.fn().mockReturnThis(),
		eq: vi.fn().mockReturnThis(),
		maybeSingle: async () => ({ data: null }),
	});
	render(
		<VTTSaveRequests
			requests={[{ ...request, total: 9 }]}
			onRefresh={vi.fn()}
			canCancel
		/>,
	);
	const review = screen.getByText("Resolver dano de área");
	fireEvent.click(review);
	const button = screen.getByRole("button", { name: "Prévia só para mim" });
	fireEvent.click(button);
	fireEvent.click(review);
	await waitFor(() => expect(button.getAttribute("aria-busy")).toBe("false"));
	expect(useVTTStore.getState().areaImpact).toBeNull();
	expect(api.rpc).not.toHaveBeenCalled();
});
