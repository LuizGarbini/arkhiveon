// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import { characterDefaults } from "@/lib/store/character-slice";
import type { Character } from "@/lib/store/types";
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
	controlledBy: [] as string[],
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
	expect(await screen.findByText("Rolando…")).toBeTruthy();
	// O resultado espera o dado parar.
	expect(
		await screen.findByText("Falhou · 14", undefined, { timeout: 3000 }),
	).toBeTruthy();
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

const concentration: VTTSaveRequest = {
	...request,
	id: "concentration",
	batch_id: "focus",
	ability: "constitution",
	label: "Concentração",
	dc: 13,
	concentration_damage: 26,
};

it("avisa sobre o fim da concentração e usa a Constituição efetiva da ficha na rolagem", async () => {
	const original = useRPGStore.getState().characters;
	const character: Character = {
		...characterDefaults,
		id: "mage",
		createdAt: 0,
		characterName: "Maga",
		system: "dnd2024",
		constitution: 14,
		savingThrowProficiencies: { constitution: true },
		proficiencyBonus: 2,
		savingThrowBonuses: { constitution: 1 },
	};
	useRPGStore.setState({ characters: [character] });
	useVTTStore.setState({ tokens: [{ ...token, characterId: character.id }] });
	const refresh = vi.fn().mockResolvedValue(undefined);
	const panel = (save: VTTSaveRequest) => (
		<VTTSaveRequests requests={[save]} onRefresh={refresh} canCancel={false} />
	);
	api.rpc.mockResolvedValue({
		data: { total: 13, physical: false },
		error: null,
	});
	try {
		const { rerender, container, unmount } = render(panel(concentration));
		expect(screen.getByText("26 de dano")).toBeTruthy();
		expect(screen.getByText("Constituição")).toBeTruthy();
		expect(screen.getByText("CD 13")).toBeTruthy();
		expect(screen.getByText("+5 da ficha")).toBeTruthy();
		const roll = screen.getByRole("button", { name: "Rolar +5" });
		expect(
			document.getElementById(roll.getAttribute("aria-describedby") ?? "")
				?.textContent,
		).toContain("Se falhar, a concentração termina.");
		fireEvent.click(roll);
		await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
		expect(api.rpc).toHaveBeenCalledExactlyOnceWith("answer_vtt_save", {
			p_request_id: concentration.id,
			p_modifier: 5,
			p_mode: "normal",
		});
		rerender(panel({ ...concentration, total: 13, physical: false }));
		expect(container.querySelector("details")?.open).toBe(false);
		expect(container.querySelector("summary")?.textContent).toContain(
			"Concentração mantida · 13",
		);
		unmount();
	} finally {
		useRPGStore.setState({ characters: original });
	}
});

it("mantém o dado físico separado do modificador e aceita um total negativo uma única vez", async () => {
	const refresh = vi.fn().mockResolvedValue(undefined);
	api.rpc.mockResolvedValue({
		data: { total: -2, physical: true },
		error: null,
	});
	render(
		<VTTSaveRequests
			requests={[concentration]}
			onRefresh={refresh}
			canCancel
		/>,
	);
	fireEvent.change(screen.getByLabelText("Modificador"), {
		target: { value: "+4" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Dado físico" }));
	const total = screen.getByLabelText("Total com bônus") as HTMLInputElement;
	expect(total.value).toBe("");
	expect(screen.queryByRole("button", { name: "Vantagem" })).toBeNull();
	for (const value of ["", "1.5", "1e3", "1000001", "-1000001"]) {
		fireEvent.change(total, { target: { value } });
		if (total.form) fireEvent.submit(total.form);
	}
	expect(api.rpc).not.toHaveBeenCalled();
	fireEvent.change(total, { target: { value: "-2" } });
	fireEvent.click(screen.getByRole("button", { name: "Dado virtual" }));
	expect((screen.getByLabelText("Modificador") as HTMLInputElement).value).toBe(
		"+4",
	);
	fireEvent.click(screen.getByRole("button", { name: "Dado físico" }));
	const submit = screen.getByRole("button", { name: "Confirmar total" });
	fireEvent.click(submit);
	fireEvent.click(submit);
	await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
	expect(api.rpc).toHaveBeenCalledExactlyOnceWith("answer_vtt_physical_save", {
		p_request_id: concentration.id,
		p_total: -2,
	});
	expect(screen.getByRole("status").textContent).toContain(
		"Concentração perdida · -2 · Dado físico",
	);
});

it("prioriza pendências e não oferece aplicar dano novamente ao resolver concentração", () => {
	const answered = { ...concentration, total: 12, physical: true };
	const panel = (requests: VTTSaveRequest[]) => (
		<VTTSaveRequests requests={requests} onRefresh={vi.fn()} canCancel />
	);
	const { container, rerender } = render(panel([answered, request]));
	expect(container.querySelector("h3")?.textContent).toBe("Bola de fogo");
	// O teste de concentração já respondido sai da frente do mestre.
	expect(container.textContent).not.toContain("Concentração perdida");
	expect(screen.queryByText("Resolver dano de área")).toBeNull();
	rerender(panel([answered, { ...request, total: 17, physical: true }]));
	expect(screen.getAllByText("Resolver dano de área")).toHaveLength(1);
	expect(screen.getByText("Passou · 17 · Dado físico")).toBeTruthy();
});

it("aceita o total físico zero e exibe a origem confirmada na disputa entre dois clientes", async () => {
	api.rpc.mockResolvedValue({
		data: { total: 18, physical: false },
		error: null,
	});
	render(
		<VTTSaveRequests
			requests={[request]}
			onRefresh={vi.fn().mockResolvedValue(undefined)}
			canCancel={false}
		/>,
	);
	fireEvent.click(screen.getByRole("button", { name: "Dado físico" }));
	fireEvent.change(screen.getByLabelText("Total com bônus"), {
		target: { value: "0" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Confirmar total" }));
	expect(await screen.findByText("Passou · 18")).toBeTruthy();
	expect(api.rpc).toHaveBeenCalledExactlyOnceWith("answer_vtt_physical_save", {
		p_request_id: request.id,
		p_total: 0,
	});
});

it("reserva apenas a altura atual das salvaguardas e libera o espaço ao sair", () => {
	let measure = () => {};
	const stop = vi.fn();
	vi.stubGlobal(
		"ResizeObserver",
		class {
			constructor(callback: () => void) {
				measure = callback;
			}
			observe() {}
			disconnect = stop;
		},
	);
	try {
		const view = render(
			<div className="vtt-surface">
				<VTTSaveRequests
					requests={[request]}
					canCancel={false}
					onRefresh={vi.fn()}
				/>
			</div>,
		);
		const panel = view.container.querySelector("details");
		const surface = view.container.querySelector<HTMLElement>(".vtt-surface");
		const height = () =>
			surface?.style.getPropertyValue("--vtt-saves-panel-height");
		Object.defineProperty(panel, "offsetHeight", {
			value: 243,
			configurable: true,
		});
		measure();
		expect(height()).toBe("243px");
		Object.defineProperty(panel, "offsetHeight", { value: 46 });
		measure();
		expect(height()).toBe("46px");
		view.unmount();
		expect(height()).toBe("");
		expect(stop).toHaveBeenCalled();
	} finally {
		vi.unstubAllGlobals();
	}
});

it("o pedido resolvido sai da tela do mestre e Concluir guarda a escolha", () => {
	localStorage.clear();
	const onRefresh = vi.fn();
	const fresh = {
		...request,
		total: 17,
		created_at: new Date().toISOString(),
	};
	const { container } = render(
		<VTTSaveRequests requests={[fresh]} onRefresh={onRefresh} canCancel />,
	);
	fireEvent.click(screen.getByRole("button", { name: "Concluir" }));
	expect(container.innerHTML).toBe("");
	cleanup();
	const { rerender } = render(
		<VTTSaveRequests requests={[fresh]} onRefresh={onRefresh} canCancel />,
	);
	expect(screen.queryByText("Bola de fogo")).toBeNull();
	for (const done of [
		{ ...fresh, batch_id: "aplicado", damage_applied: 8 },
		{ ...fresh, batch_id: "antigo", created_at: "2026-01-01T00:00:00Z" },
	]) {
		rerender(
			<VTTSaveRequests requests={[done]} onRefresh={onRefresh} canCancel />,
		);
		expect(screen.queryByText("Bola de fogo")).toBeNull();
	}
	localStorage.clear();
});
