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
import { passagesLinked } from "@/lib/vtt/passage-links";
import type { PassageRequest } from "@/lib/vtt/passage-requests";
import type { VTTScene } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useVTTScenePassages } from "./use-vtt-scene-passages";
import type { PassageActivate } from "./vtt-passage-arrival";
import { VTTPlanDiscoveries } from "./vtt-plan-discoveries";
import { VTTPlanCommandSlot } from "./vtt-scene-commands";

const api = vi.hoisted(() => ({
	list: vi.fn(),
	review: vi.fn(),
	insert: vi.fn(),
	update: vi.fn(),
	arrivals: vi.fn(),
	destinationTokens: vi.fn(),
	destinationWalls: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({
		from: (table: string) => ({
			select: () => ({
				eq: () => ({
					abortSignal: api.destinationWalls,
					order: api.list,
					eq: (column: string) =>
						column === "id"
							? { maybeSingle: api.review }
							: table === "vtt_tokens"
								? { abortSignal: api.destinationTokens }
								: { order: () => ({ abortSignal: api.arrivals }) },
				}),
			}),
			insert: api.insert,
			update: api.update,
		}),
	}),
}));

const requests = vi.hoisted(() => ({
	subscribe: vi.fn(),
	dismiss: vi.fn(),
}));
const table = vi.hoisted(() => ({ toast: vi.fn(), whisper: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ showToast: table.toast }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "mestra" } }) }));
vi.mock("@/lib/vtt/feed-sync", () => ({ sendWhisper: table.whisper }));
vi.mock("@/lib/vtt/passage-requests", () => ({
	subscribePassageRequests: requests.subscribe,
	dismissPassageRequest: requests.dismiss,
}));

vi.mock("@/lib/vtt/discovery-sync", () => ({
	isMissingDiscoveries: () => false,
	loadStaffDiscoveries: async () => [],
	loadPlayerDiscoveries: async () => [],
	subscribeSceneDiscoveries: () => () => {},
}));
const exterior: VTTScene = {
	id: "exterior",
	campaignId: "mesa",
	name: "Cais",
	gridType: "square",
	gridSize: 70,
	gridColor: "",
	gridOpacity: 0.2,
	gridScaleDistance: 1.5,
	gridScaleUnit: "m",
	gridOffsetX: 0,
	gridOffsetY: 0,
	mapScale: 2,
	width: 1000,
	height: 500,
	fogEnabled: false,
	fogExploration: false,
	isActive: true,
	orderIndex: 0,
};
const interior: VTTScene = {
	...exterior,
	id: "taverna",
	mapImageUrl: "/taverna.webp",
	name: "Taverna por dentro",
	isActive: false,
};

function PassageBoard({
	activate,
	focus,
}: {
	activate?: PassageActivate;
	focus?: (point: { x: number; y: number }) => void;
}) {
	const passage = useVTTScenePassages(exterior, activate, true, focus);
	return (
		<>
			<button type="button" onClick={() => passage.place({ x: 500, y: 520 })}>
				Clicar na entrada
			</button>
			{passage.controls}
			{passage.dialog}
			{passage.markers.map((marker) => (
				<button key={marker.id} type="button" onClick={marker.onInspect}>
					{marker.label} {marker.point.x},{marker.point.y}
				</button>
			))}
		</>
	);
}

beforeEach(() => {
	requests.subscribe.mockReset().mockReturnValue(() => {});
	requests.dismiss.mockReset().mockResolvedValue(undefined);
	useVTTStore.getState().setIsGM(true);
	useVTTStore.getState().setScenes([exterior, interior]);
	useVTTStore.getState().setActiveSceneId(exterior.id);
	api.arrivals.mockResolvedValue({ data: [], error: null });
	api.destinationTokens.mockResolvedValue({ data: [], error: null });
	api.destinationWalls.mockResolvedValue({ data: [], error: null });
	api.list.mockResolvedValue({
		data: [
			{
				id: "porta",
				scene_id: exterior.id,
				destination_scene_id: interior.id,
				label: "Entrar na taverna",
				x_ratio: 0.25,
				y_ratio: 0.52,
			},
		],
		error: null,
	});
});

afterEach(() => {
	cleanup();
	useVTTStore.getState().setSelectedTokenIds([]);
	useVTTStore.getState().setTokens([]);
	useVTTStore.getState().setIsGM(false);
	useVTTStore.setState({ activePings: [] });
	vi.clearAllMocks();
});

it("projeta a passagem na escala da cena e pede confirmação antes de publicar", async () => {
	const activate = vi.fn().mockResolvedValue(undefined);
	render(<PassageBoard activate={activate} />);

	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);
	expect(
		screen.getByText("Todos na mesa passam a ver Taverna por dentro."),
	).toBeTruthy();
	expect(activate).not.toHaveBeenCalled();

	const confirm = screen.getByRole("button", { name: "Levar a mesa" });
	await waitFor(() => expect(confirm.hasAttribute("disabled")).toBe(false));
	fireEvent.click(confirm);
	expect(activate).toHaveBeenCalledExactlyOnceWith(interior.id, undefined);
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("aguarda a escada de volta antes de confirmar a chegada automática", async () => {
	const activate = vi.fn().mockResolvedValue(undefined);
	let returnEntry: (() => void) | undefined;
	api.arrivals.mockReturnValue(
		new Promise((resolve) => {
			returnEntry = () =>
				resolve({
					data: [
						{
							id: "retorno",
							label: "Subir a escada",
							x_ratio: 0.78,
							y_ratio: 0.24,
						},
					],
					error: null,
				});
		}),
	);
	useVTTStore
		.getState()
		.setScenes([
			exterior,
			{ ...interior, studioEntryPoint: { x: 0.1, y: 0.1 } },
		]);
	render(<PassageBoard activate={activate} />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);

	const confirm = screen.getByRole("button", { name: "Levar a mesa" });
	expect(confirm.hasAttribute("disabled")).toBe(true);
	fireEvent.click(confirm);
	expect(activate).not.toHaveBeenCalled();

	await act(async () => returnEntry?.());
	expect(confirm.hasAttribute("disabled")).toBe(false);
	expect(
		screen.getByRole("combobox", { name: "Entrada marcada" }).textContent,
	).toContain("Subir a escada");
	fireEvent.click(confirm);
	expect(activate).toHaveBeenCalledExactlyOnceWith(interior.id, {
		x: 0.78,
		y: 0.24,
	});
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("permite escolher visão geral quando a busca das entradas falha", async () => {
	const activate = vi.fn().mockResolvedValue(undefined);
	api.arrivals.mockRejectedValue(new Error("offline"));
	render(<PassageBoard activate={activate} />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);
	expect((await screen.findByRole("alert")).textContent).toContain(
		"Não foi possível buscar as entradas",
	);
	const confirm = screen.getByRole("button", { name: "Levar a mesa" });
	expect(confirm.hasAttribute("disabled")).toBe(true);
	fireEvent.click(screen.getByRole("button", { name: "Usar visão geral" }));
	expect(confirm.hasAttribute("disabled")).toBe(false);
	fireEvent.click(confirm);
	expect(activate).toHaveBeenCalledExactlyOnceWith(interior.id, undefined);
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("leva apenas os tokens selecionados e visíveis após marcar a chegada", async () => {
	const activate = vi.fn().mockResolvedValue(undefined);
	const batedora = {
		id: "batedora",
		name: "Batedora",
		sceneId: exterior.id,
		layer: "token" as const,
		x: 500,
		y: 500,
		rotation: 0,
		sizeCells: 1,
		elevation: 0,
		conditions: [],
		auras: [],
		visionRange: 0,
		isLocked: false,
		isHidden: false,
		controlledBy: [],
	};
	useVTTStore
		.getState()
		.setTokens([
			batedora,
			{ ...batedora, id: "segredo", name: "Sentinela oculta", isHidden: true },
		]);
	useVTTStore.getState().setSelectedTokenIds(["batedora", "segredo"]);
	render(<PassageBoard activate={activate} />);

	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);
	expect(screen.getByRole("button", { name: "Levar a mesa" })).toBeTruthy();
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Levar tokens selecionados (1)" }),
	);
	const confirm = screen.getByRole("button", {
		name: "Levar a mesa e 1 token",
	});
	expect(confirm.hasAttribute("disabled")).toBe(true);
	fireEvent.click(
		screen.getByRole("button", { name: "Marcar a chegada na prévia do mapa" }),
	);
	expect(await screen.findByTitle("Batedora")).toBeTruthy();
	expect(screen.queryByTitle("Sentinela oculta")).toBeNull();
	fireEvent.click(confirm);
	expect(activate).toHaveBeenCalledExactlyOnceWith(
		interior.id,
		{ x: 0.5, y: 0.5 },
		["batedora"],
	);
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("monta o grupo na própria travessia sem alterar a seleção no mapa", async () => {
	const activate = vi.fn().mockResolvedValue(undefined);
	const scout = {
		id: "scout",
		name: "Batedora",
		sceneId: exterior.id,
		layer: "token" as const,
		x: 400,
		y: 400,
		sizeCells: 1,
		rotation: 0,
		elevation: 0,
		conditions: [],
		auras: [],
		visionRange: 4,
		isLocked: false,
		isHidden: false,
		controlledBy: [],
	};
	useVTTStore
		.getState()
		.setTokens([
			scout,
			{ ...scout, id: "mage", name: "Maga" },
			{ ...scout, id: "locked", name: "Token travado", isLocked: true },
			{ ...scout, id: "hidden", name: "Token oculto", isHidden: true },
			{ ...scout, id: "other-scene", sceneId: interior.id, name: "Já chegou" },
		]);
	render(<PassageBoard activate={activate} />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Escolher tokens" }));
	const scoutChoice = screen.getByRole("checkbox", { name: "Batedora" });
	fireEvent.click(scoutChoice);
	fireEvent.click(screen.getByRole("checkbox", { name: "Maga" }));
	fireEvent.click(scoutChoice);
	for (const name of ["Token travado", "Token oculto", "Já chegou"])
		expect(screen.queryByRole("checkbox", { name })).toBeNull();
	fireEvent.click(
		screen.getByRole("button", { name: "Marcar a chegada na prévia do mapa" }),
	);
	expect(await screen.findByTitle("Maga")).toBeTruthy();
	expect(screen.queryByTitle("Batedora")).toBeNull();
	const chosen = useVTTStore.getState().tokens;
	act(() =>
		useVTTStore.getState().setTokens(chosen.filter(({ id }) => id !== "mage")),
	);
	const confirm = screen.getByRole("button", {
		name: "Levar a mesa e 1 token",
	});
	expect(confirm.hasAttribute("disabled")).toBe(true);
	expect(screen.getByRole("alert").textContent).toContain("O grupo mudou");
	act(() => useVTTStore.getState().setTokens(chosen));
	expect(await screen.findByTitle("Maga")).toBeTruthy();
	fireEvent.click(confirm);
	expect(activate).toHaveBeenCalledExactlyOnceWith(
		interior.id,
		{ x: 0.5, y: 0.5 },
		["mage"],
	);
	expect(useVTTStore.getState().selectedTokenIds).toEqual([]);
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("avisa quando não há espaço no destino antes de enviar o grupo", async () => {
	const activate = vi.fn();
	useVTTStore
		.getState()
		.setScenes([exterior, { ...interior, width: 20, height: 20 }]);
	useVTTStore.getState().setTokens([
		{
			id: "batedora",
			name: "Batedora",
			sceneId: exterior.id,
			layer: "token",
			x: 500,
			y: 500,
			rotation: 0,
			sizeCells: 1,
			elevation: 0,
			conditions: [],
			auras: [],
			visionRange: 0,
			isLocked: false,
			isHidden: false,
			controlledBy: [],
		},
	]);
	useVTTStore.getState().setSelectedTokenIds(["batedora"]);
	render(<PassageBoard activate={activate} />);

	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Levar tokens selecionados (1)" }),
	);
	fireEvent.click(
		screen.getByRole("button", { name: "Marcar a chegada na prévia do mapa" }),
	);

	expect((await screen.findByRole("alert")).textContent).toContain(
		"Não há espaço para o grupo",
	);
	const confirm = screen.getByRole("button", {
		name: "Levar a mesa e 1 token",
	});
	expect(confirm.hasAttribute("disabled")).toBe(true);
	fireEvent.click(confirm);
	expect(activate).not.toHaveBeenCalled();
});

it("não busca nem revela destinos na visão do jogador", () => {
	render(<PassageBoard />);
	expect(api.list).not.toHaveBeenCalled();
	expect(screen.queryByRole("button", { name: "Passagens" })).toBeNull();
});

it("busca nomes com acentos e localiza uma entrada sem mudar a cena", async () => {
	const activate = vi.fn();
	const focus = vi.fn();
	api.list.mockResolvedValue({
		data: [
			"Estalagem",
			"Ferraria",
			"Biblioteca",
			"Tesouraria",
			"Quartel",
			"Armazém do Cais",
		].map((label, index) => ({
			id: String(index),
			scene_id: exterior.id,
			destination_scene_id: interior.id,
			label,
			x_ratio: 0.35,
			y_ratio: 0.42,
		})),
		error: null,
	});
	render(<PassageBoard activate={activate} focus={focus} />);
	fireEvent.click(screen.getByRole("button", { name: "Passagens" }));
	const search = await screen.findByRole("textbox", {
		name: "Buscar passagem",
	});
	fireEvent.change(search, { target: { value: "biblioteca ausente" } });
	expect(
		await screen.findByText("Nenhuma passagem corresponde à busca."),
	).toBeTruthy();
	fireEvent.change(search, { target: { value: "ARMAZEM" } });
	fireEvent.click(
		await screen.findByRole("button", { name: "Localizar: Armazém do Cais" }),
	);
	expect(focus).toHaveBeenCalledExactlyOnceWith({ x: 700, y: 420 });
	expect(activate).not.toHaveBeenCalled();
	expect(useVTTStore.getState().activeSceneId).toBe(exterior.id);
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("leva o mestre ao pedido de um jogador e pede confirmação para usar a passagem próxima", async () => {
	const activate = vi.fn();
	const focus = vi.fn();
	render(<PassageBoard activate={activate} focus={focus} />);
	act(() => {
		useVTTStore.getState().addPing({
			x: 515,
			y: 525,
			userId: "player-request",
			userName: "Batedora",
			color: "#ffffff",
			timestamp: Date.now(),
			kind: "passage",
		});
	});
	await screen.findByRole("button", { name: "Entrar na taverna 500,520" });
	fireEvent.click(
		screen.getByRole("button", { name: "Revisar pedido de passagem" }),
	);
	expect(focus).toHaveBeenCalledWith(
		expect.objectContaining({ x: 515, y: 525 }),
	);
	expect(
		await screen.findByRole("dialog", { name: "Entrar na taverna" }),
	).toBeTruthy();
	expect(activate).not.toHaveBeenCalled();
});

it.each([true, false])(
	"revisa a entrada exata e confirma a visibilidade atual (%s)",
	async (player_visible) => {
		const activate = vi.fn();
		const focus = vi.fn();
		const passage = {
			id: "escada",
			scene_id: exterior.id,
			destination_scene_id: interior.id,
			label: "Escada de serviço",
			x_ratio: 0.27,
			y_ratio: 0.52,
			player_visible,
		};
		api.review.mockResolvedValueOnce({ data: passage, error: null });
		render(<PassageBoard activate={activate} focus={focus} />);
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" });
		act(() => {
			useVTTStore.getState().addPing({
				x: 500,
				y: 520,
				userId: `player-exact-${player_visible}`,
				userName: "Batedora",
				color: "#ffffff",
				timestamp: Date.now(),
				kind: "passage",
				passageId: passage.id,
			});
		});
		fireEvent.click(
			screen.getByRole("button", { name: "Revisar pedido de passagem" }),
		);
		if (player_visible) {
			expect(
				await screen.findByRole("dialog", { name: passage.label }),
			).toBeTruthy();
			expect(focus).toHaveBeenCalledExactlyOnceWith({ x: 540, y: 520 });
		} else {
			expect((await screen.findByRole("alert")).textContent).toContain(
				"não está mais disponível",
			);
			expect(focus).not.toHaveBeenCalled();
		}
		expect(activate).not.toHaveBeenCalled();
	},
);

it("mantém os pedidos após os pings e conserva o mais recente de cada jogador", async () => {
	const focus = vi.fn();
	render(<PassageBoard activate={vi.fn()} focus={focus} />);
	const store = useVTTStore.getState();
	const now = Date.now();
	act(() => {
		const add = (userId: string, x: number, time: number) => {
			const ping = store.addPing(
				{
					x,
					y: 520,
					userId,
					userName: userId,
					color: "#ffffff",
					timestamp: time,
					kind: "passage",
				},
				time,
			);
			expect(ping).not.toBeNull();
			if (ping) store.removePing(ping.id);
		};
		add("Batedora", 505, now);
		add("Maga", 510, now + 200);
		add("Batedora", 515, now + 400);
	});
	expect(useVTTStore.getState().activePings).toHaveLength(0);
	await screen.findByRole("button", { name: "Entrar na taverna 500,520" });
	fireEvent.click(
		screen.getByRole("button", { name: "Revisar pedido de passagem (2)" }),
	);
	expect(await screen.findByText("Pedido de Maga")).toBeTruthy();
	expect(focus).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining({ x: 510 }),
	);
	expect(useVTTStore.getState().passageRequests.map(({ x }) => x)).toEqual([
		515,
	]);

	act(() => store.setActiveSceneId(interior.id));
	expect(useVTTStore.getState().passageRequests).toHaveLength(0);
});

it("permite tentar novamente após uma falha ao verificar a passagem", async () => {
	const activate = vi.fn();
	const focus = vi.fn();
	const passage = {
		id: "entrada-retry",
		scene_id: exterior.id,
		destination_scene_id: interior.id,
		label: "Escada",
		x_ratio: 0.25,
		y_ratio: 0.52,
		player_visible: true,
	};
	api.review
		.mockResolvedValueOnce({ data: null, error: new Error("offline") })
		.mockResolvedValueOnce({ data: passage, error: null });
	render(<PassageBoard activate={activate} focus={focus} />);
	await screen.findByRole("button", { name: "Entrar na taverna 500,520" });
	act(() => {
		useVTTStore.getState().addPing({
			x: 500,
			y: 520,
			userId: "player-retry",
			userName: "Batedora",
			color: "#ffffff",
			timestamp: Date.now(),
			kind: "passage",
			passageId: passage.id,
		});
	});
	fireEvent.click(
		screen.getByRole("button", { name: "Revisar pedido de passagem" }),
	);
	expect((await screen.findByRole("alert")).textContent).toContain(
		"continua pendente",
	);
	expect(useVTTStore.getState().passageRequests).toHaveLength(1);
	fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
	fireEvent.click(
		await screen.findByRole("button", { name: "Revisar pedido de passagem" }),
	);
	expect(await screen.findByRole("dialog", { name: "Escada" })).toBeTruthy();
	expect(useVTTStore.getState().passageRequests).toHaveLength(0);
	expect(activate).not.toHaveBeenCalled();
});

it("ignora uma resposta atrasada depois de sair e voltar à cena", async () => {
	const focus = vi.fn();
	const passage = {
		id: "entrada-antiga",
		scene_id: exterior.id,
		destination_scene_id: interior.id,
		label: "Entrada antiga",
		player_visible: true,
		x_ratio: 0.25,
		y_ratio: 0.52,
	};
	let finishReview: (() => void) | undefined;
	api.review.mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finishReview = () => resolve({ data: passage, error: null });
			}),
	);
	render(<PassageBoard activate={vi.fn()} focus={focus} />);
	await screen.findByRole("button", { name: "Entrar na taverna 500,520" });
	const store = useVTTStore.getState();
	act(() => {
		store.addPing({
			x: 500,
			y: 520,
			userId: "player-late",
			userName: "Batedora",
			color: "#ffffff",
			timestamp: Date.now(),
			kind: "passage",
			passageId: passage.id,
		});
	});
	fireEvent.click(
		screen.getByRole("button", { name: "Revisar pedido de passagem" }),
	);
	expect(screen.getByText("Verificando a passagem…")).toBeTruthy();
	await act(async () => {
		store.setActiveSceneId(interior.id);
		store.setActiveSceneId(exterior.id);
		finishReview?.();
	});
	expect(screen.queryByText("Verificando a passagem…")).toBeNull();
	expect(screen.queryByRole("dialog", { name: passage.label })).toBeNull();
	expect(focus).not.toHaveBeenCalled();
});

it("salva a entrada em coordenadas proporcionais ao mapa", async () => {
	api.insert.mockImplementation((fields) => ({
		select: async () => ({
			data: fields.map((row: object) => ({ ...row, id: "nova" })),
			error: null,
		}),
	}));
	render(<PassageBoard activate={vi.fn()} />);

	fireEvent.click(await screen.findByRole("button", { name: "Passagens" }));
	fireEvent.click(
		await screen.findByRole("button", { name: "Marcar passagem" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Clicar na entrada" }));
	fireEvent.click(screen.getByRole("combobox", { name: "Cena de destino" }));
	fireEvent.click(
		await screen.findByRole("option", { name: "Taverna por dentro" }),
	);
	fireEvent.change(screen.getByLabelText("Nome no mapa (opcional)"), {
		target: { value: "Entrada lateral" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Salvar passagem" }));

	expect(api.insert).toHaveBeenCalledExactlyOnceWith([
		{
			scene_id: exterior.id,
			destination_scene_id: interior.id,
			label: "Entrada lateral",
			player_visible: false,
			x_ratio: 0.25,
			y_ratio: 0.52,
		},
	]);
	expect(
		await screen.findByRole("button", { name: "Entrada lateral 500,520" }),
	).toBeTruthy();
});

it("salva ida e volta juntas e mantém a posição de volta após falha", async () => {
	api.insert
		.mockReturnValueOnce({
			select: async () => ({ data: null, error: new Error("Falha de teste") }),
		})
		.mockImplementation((rows) => ({
			select: async () => ({
				data: rows.map((row: object, index: number) => ({
					...row,
					id: `nova-${index}`,
				})),
				error: null,
			}),
		}));
	render(<PassageBoard activate={vi.fn()} />);

	fireEvent.click(await screen.findByRole("button", { name: "Passagens" }));
	fireEvent.click(
		await screen.findByRole("button", { name: "Marcar passagem" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Clicar na entrada" }));
	fireEvent.click(screen.getByRole("combobox", { name: "Cena de destino" }));
	fireEvent.click(await screen.findByRole("option", { name: interior.name }));
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Criar passagem de volta" }),
	);

	const save = screen.getByRole("button", { name: "Salvar ida e volta" });
	expect(save.hasAttribute("disabled")).toBe(true);
	const picker = screen.getByRole("button", {
		name: "Marcar o ponto de volta no mapa",
	});
	fireEvent.keyDown(picker, { key: "ArrowRight" });
	expect(save.hasAttribute("disabled")).toBe(false);
	fireEvent.click(save);
	expect((await screen.findByRole("alert")).textContent).toContain(
		"Não foi possível salvar a passagem.",
	);
	expect(api.insert).toHaveBeenCalledExactlyOnceWith([
		{
			scene_id: exterior.id,
			destination_scene_id: interior.id,
			label: interior.name,
			player_visible: false,
			x_ratio: 0.25,
			y_ratio: 0.52,
		},
		{
			scene_id: interior.id,
			destination_scene_id: exterior.id,
			label: "Voltar para Cais",
			player_visible: false,
			x_ratio: 0.55,
			y_ratio: 0.5,
		},
	]);
	expect(
		screen.queryByRole("button", { name: "Taverna por dentro 500,520" }),
	).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Salvar ida e volta" }));
	expect(
		await screen.findByRole("button", { name: "Taverna por dentro 500,520" }),
	).toBeTruthy();
	expect(api.insert.mock.calls[1]).toEqual(api.insert.mock.calls[0]);
	expect(screen.queryByRole("button", { name: /Voltar para Cais/ })).toBeNull();
});

it("edita nome e destino sem mover o marcador nem trocar a cena", async () => {
	const cave = { ...interior, id: "caverna", name: "Caverna" };
	useVTTStore.getState().setScenes([exterior, interior, cave]);
	const filterId = vi.fn((_column, _id) => ({
		select: () => ({
			single: async () => ({
				data: {
					id: "porta",
					scene_id: exterior.id,
					destination_scene_id: cave.id,
					label: "Escada secreta",
					x_ratio: 0.25,
					y_ratio: 0.52,
				},
				error: null,
			}),
		}),
	}));
	const filterScene = vi.fn((_column, _id) => ({ eq: filterId }));
	api.update.mockReturnValue({ eq: filterScene });
	const activate = vi.fn();
	render(<PassageBoard activate={activate} />);

	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Editar passagem" }));
	const label = screen.getByLabelText<HTMLInputElement>(
		"Nome no mapa (opcional)",
	);
	expect(label.value).toBe("Entrar na taverna");
	const destination = screen.getByRole("combobox", { name: "Cena de destino" });
	expect(destination.textContent).toContain(interior.name);
	fireEvent.change(label, { target: { value: " Escada secreta " } });
	fireEvent.click(destination);
	const option = await screen.findByRole("option", { name: cave.name });
	await act(async () => {
		fireEvent.mouseMove(option);
	});
	fireEvent.click(option);
	fireEvent.click(
		screen.getByRole("checkbox", {
			name: "Mostrar a passagem aos jogadores próximos",
		}),
	);
	fireEvent.click(screen.getByRole("button", { name: "Salvar passagem" }));

	expect(api.update).toHaveBeenCalledExactlyOnceWith({
		destination_scene_id: cave.id,
		label: "Escada secreta",
		player_visible: true,
	});
	expect(filterScene).toHaveBeenCalledExactlyOnceWith("scene_id", exterior.id);
	expect(filterId).toHaveBeenCalledExactlyOnceWith("id", "porta");
	expect(
		await screen.findByRole("dialog", { name: "Escada secreta" }),
	).toBeTruthy();
	expect(screen.getByText("Todos na mesa passam a ver Caverna.")).toBeTruthy();
	expect(activate).not.toHaveBeenCalled();
	fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
	expect(
		await screen.findByRole("button", { name: "Escada secreta 500,520" }),
	).toBeTruthy();
	expect(
		screen.queryByRole("button", { name: "Entrar na taverna 500,520" }),
	).toBeNull();
});

it("leva a câmera à porta escolhida quando o destino tem mais de uma entrada", async () => {
	const activate = vi.fn().mockResolvedValue(undefined);
	api.arrivals.mockResolvedValue({
		data: [
			{ id: "fundos", label: "Porta dos fundos", x_ratio: 0.71, y_ratio: 0.2 },
			{
				id: "principal",
				label: "Porta principal",
				x_ratio: 0.33,
				y_ratio: 0.8,
			},
		],
		error: null,
	});
	render(<PassageBoard activate={activate} />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);
	const select = await screen.findByRole("combobox", {
		name: "Entrada marcada",
	});
	expect(select.textContent).toContain("Escolha a chegada");
	expect(
		screen
			.getByRole("button", { name: "Levar a mesa" })
			.hasAttribute("disabled"),
	).toBe(true);
	fireEvent.click(select);
	const option = await screen.findByRole("option", {
		name: "Porta dos fundos",
	});
	await act(async () => {
		fireEvent.mouseMove(option);
	});
	await act(async () => {
		fireEvent.click(option);
	});
	expect(
		screen.getByRole("combobox", { name: "Entrada marcada" }).textContent,
	).toContain("Porta dos fundos");
	fireEvent.click(screen.getByRole("button", { name: "Levar a mesa" }));
	expect(activate).toHaveBeenCalledExactlyOnceWith(interior.id, {
		x: 0.71,
		y: 0.2,
	});
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("usa o ponto clicado na planta com coordenadas relativas à prévia", async () => {
	const activate = vi.fn().mockResolvedValue(undefined);
	render(<PassageBoard activate={activate} />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
	);
	const map = screen.getByRole("button", {
		name: "Marcar a chegada na prévia do mapa",
	});
	vi.spyOn(map, "getBoundingClientRect").mockReturnValue(
		new DOMRect(20, 40, 200, 100),
	);
	fireEvent.click(map, { detail: 1, clientX: 170, clientY: 65 });
	fireEvent.click(screen.getByRole("button", { name: "Levar a mesa" }));
	expect(activate).toHaveBeenCalledExactlyOnceWith(interior.id, {
		x: 0.75,
		y: 0.25,
	});
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("permite marcar e seguir passagens na planta, sem selecionar um token", async () => {
	const original = useVTTStore.getState();
	vi.stubGlobal(
		"ResizeObserver",
		class {
			constructor(private readonly resize: ResizeObserverCallback) {}
			observe() {
				this.resize(
					[
						{
							contentRect: new DOMRect(0, 0, 1000, 800),
						} as ResizeObserverEntry,
					],
					this as unknown as ResizeObserver,
				);
			}
			disconnect() {}
		},
	);
	useVTTStore.setState({
		isGM: true,
		activeTool: "select",
		selectedTokenIds: [],
		viewport: { x: 30, y: 20, scale: 0.5 },
	});
	const activate = vi.fn().mockResolvedValue(undefined);
	const placeRef: {
		current: ((point: { x: number; y: number }) => boolean) | null;
	} = { current: null };
	try {
		render(
			<VTTPlanDiscoveries
				scene={exterior}
				onActivateScene={activate}
				placeRef={placeRef}
			/>,
		);
		const marker = await screen.findByRole("button", {
			name: "Entrar na taverna",
		});
		expect(marker.style.top).toBe("262.5px");
		fireEvent.click(marker);
		const confirm = screen.getByRole("button", { name: "Levar a mesa" });
		await waitFor(() => expect(confirm.hasAttribute("disabled")).toBe(false));
		fireEvent.click(confirm);
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(activate).toHaveBeenCalledExactlyOnceWith(interior.id, undefined);
		fireEvent.click(screen.getByRole("button", { name: "Passagens" }));
		fireEvent.click(screen.getByRole("button", { name: "Marcar passagem" }));
		expect(
			screen.queryByRole("button", { name: "Entrar na taverna" }),
		).toBeNull();
		act(() => {
			expect(placeRef.current?.({ x: 500, y: 520 })).toBe(true);
		});
		expect(placeRef.current).toBeNull();
		expect(screen.getByRole("dialog", { name: "Nova passagem" })).toBeTruthy();
	} finally {
		cleanup();
		useVTTStore.setState(original);
		vi.unstubAllGlobals();
	}
});

describe("comandos de cena na barra lateral da planta", () => {
	const target = document.createElement("div");
	const tools = <button type="button">Explorado</button>;
	const planCommands = { target, tools };
	const original = useVTTStore.getState();

	beforeEach(() => {
		document.body.appendChild(target);
		vi.stubGlobal(
			"ResizeObserver",
			class {
				observe() {}
				disconnect() {}
			},
		);
		useVTTStore.setState({ activeTool: "select", passageRequests: [] });
	});
	afterEach(() => {
		target.remove();
		vi.unstubAllGlobals();
		useVTTStore.setState(original);
	});

	it("devolve o espaço da barra ao sair do modo compacto", () => {
		const media = Object.assign(new EventTarget(), { matches: true });
		vi.stubGlobal("matchMedia", () => media);
		const slot: { current: HTMLDivElement | null } = { current: null };
		render(<VTTPlanCommandSlot targetRef={slot} />);
		expect(slot.current).toBeInstanceOf(HTMLDivElement);
		media.matches = false;
		act(() => {
			media.dispatchEvent(new Event("change"));
		});
		expect(slot.current).toBeNull();
	});

	it("mantém o aviso de pedido na barra e a marcação de passagem no mapa", async () => {
		const placeRef = { current: null };
		render(
			<VTTPlanDiscoveries
				scene={exterior}
				onActivateScene={vi.fn()}
				placeRef={placeRef}
				planCommands={planCommands}
			/>,
		);
		act(() => {
			useVTTStore.getState().addPing({
				x: 515,
				y: 525,
				userId: "pedido",
				userName: "Batedora",
				color: "var(--primary)",
				timestamp: Date.now(),
				kind: "passage",
			});
		});
		const trigger = await screen.findByRole("button", {
			name: /Cena.*1.*pedido de passagem/,
		});
		expect(target.contains(trigger)).toBe(true);
		for (const name of ["Passagens", "Pistas da cena", "Explorado"]) {
			expect(screen.queryByRole("button", { name })).toBeNull();
		}
		fireEvent.click(trigger);
		expect(
			await screen.findByRole("button", { name: "Revisar pedido de passagem" }),
		).toBeTruthy();
		expect(screen.getByRole("button", { name: "Explorado" })).toBeTruthy();
		expect(screen.getByRole("button", { name: "Pistas da cena" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Passagens" }));
		fireEvent.click(
			await screen.findByRole("button", { name: "Marcar passagem" }),
		);
		expect(await screen.findByText("Marque a entrada no mapa.")).toBeTruthy();
		expect(placeRef.current).toBeTypeOf("function");
		expect(target.childElementCount).toBe(0);
		fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
		expect(placeRef.current).toBeNull();
		expect(await screen.findByRole("button", { name: /^Cena/ })).toBeTruthy();
	});

	it("abre as pistas do co-mestre sem oferecer a troca de cena", async () => {
		useVTTStore.setState({ isGM: false, isCoGM: true });
		const view = (compact: boolean) => (
			<VTTPlanDiscoveries
				scene={exterior}
				onActivateScene={vi.fn()}
				placeRef={{ current: null }}
				planCommands={compact ? { target, tools: null } : undefined}
			/>
		);
		const { rerender } = render(view(true));
		fireEvent.click(await screen.findByRole("button", { name: "Cena" }));
		const clues = await screen.findByRole("button", { name: "Pistas da cena" });
		expect(screen.queryByRole("button", { name: "Passagens" })).toBeNull();
		fireEvent.click(clues);
		const dialog = await screen.findByRole("dialog", {
			name: "Pistas da cena",
		});
		rerender(view(false));
		expect(screen.getByRole("dialog", { name: "Pistas da cena" })).toBe(dialog);
		expect(target.childElementCount).toBe(0);
	});
});

it("recupera um pedido já gravado e revisa a passagem exata", async () => {
	const pending: PassageRequest = {
		id: "pedido",
		scene_id: exterior.id,
		passage_id: "porta",
		requester_id: "jogador",
		requested_at: new Date().toISOString(),
	};
	requests.subscribe.mockImplementation((_, onRequests) => {
		onRequests([pending]);
		return () => {};
	});
	api.review.mockResolvedValue({
		data: {
			id: "porta",
			scene_id: exterior.id,
			destination_scene_id: interior.id,
			label: "Entrar na taverna",
			player_visible: true,
			x_ratio: 0.25,
			y_ratio: 0.52,
		},
		error: null,
	});
	const focus = vi.fn();
	render(<PassageBoard activate={vi.fn()} focus={focus} />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Revisar pedido de passagem" }),
	);
	await screen.findByText("Pedido de Jogador");
	expect(requests.dismiss).toHaveBeenCalledExactlyOnceWith(
		exterior.id,
		pending.id,
	);
	expect(focus).toHaveBeenCalledExactlyOnceWith({ x: 500, y: 520 });
	expect(
		screen.queryByRole("button", { name: "Revisar pedido de passagem" }),
	).toBeNull();
});

it("avisa do pedido novo e responde a quem pediu com Agora não", async () => {
	table.toast.mockClear();
	table.whisper.mockReset().mockResolvedValue({ ok: true });
	const pending: PassageRequest = {
		id: "novo",
		scene_id: exterior.id,
		passage_id: "porta",
		requester_id: "jogador",
		requested_at: new Date().toISOString(),
	};
	let arrive: (requests: PassageRequest[]) => void = () => {};
	requests.subscribe.mockImplementation((_, onRequests) => {
		arrive = onRequests;
		onRequests([]);
		return () => {};
	});
	api.review.mockResolvedValue({
		data: {
			id: "porta",
			scene_id: exterior.id,
			destination_scene_id: interior.id,
			label: "Entrar na taverna",
			player_visible: true,
			x_ratio: 0.25,
			y_ratio: 0.52,
		},
		error: null,
	});
	render(<PassageBoard activate={vi.fn()} focus={vi.fn()} />);
	await screen.findByRole("button", { name: "Entrar na taverna 500,520" });
	expect(table.toast).not.toHaveBeenCalled();
	act(() => arrive([pending]));
	act(() => arrive([pending]));
	expect(table.toast).toHaveBeenCalledOnce();
	const [, notice] = table.toast.mock.calls[0];
	expect(notice.title).toBe("Jogador quer atravessar");
	act(() => notice.action.onClick());
	fireEvent.click(await screen.findByRole("button", { name: "Agora não" }));
	await waitFor(() =>
		expect(table.whisper).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				recipientIds: ["jogador"],
				message: 'Passagem "Entrar na taverna": agora não.',
			}),
		),
	);
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("leva o grupo por padrão, mesmo sem entrada marcada no destino", async () => {
	const activate = vi.fn().mockResolvedValue(undefined);
	const hero = {
		id: "odila",
		name: "Odila",
		characterId: "ficha-odila",
		sceneId: exterior.id,
		layer: "token" as const,
		x: 400,
		y: 400,
		sizeCells: 1,
		rotation: 0,
		elevation: 0,
		conditions: [],
		auras: [],
		visionRange: 4,
		isLocked: false,
		isHidden: false,
		controlledBy: [],
	};
	useVTTStore
		.getState()
		.setTokens([
			hero,
			{ ...hero, id: "bento", name: "Bento", characterId: "ficha-bento" },
			{ ...hero, id: "tessa", name: "Tessa", characterId: undefined },
		]);
	render(<PassageBoard activate={activate} />);
	const open = async () =>
		fireEvent.click(
			await screen.findByRole("button", { name: "Entrar na taverna 500,520" }),
		);
	await open();
	expect(screen.getByText("Odila e Bento")).toBeTruthy();
	const carry = screen.getByRole("button", { name: "Levar o grupo (2)" });
	await waitFor(() => expect(carry.hasAttribute("disabled")).toBe(false));
	fireEvent.click(carry);
	expect(activate).toHaveBeenCalledExactlyOnceWith(
		interior.id,
		{ x: 0.5, y: 0.5 },
		["odila", "bento"],
	);
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
	await open();
	const stay = screen.getByRole("button", { name: "Só mudar a cena" });
	await waitFor(() => expect(stay.hasAttribute("disabled")).toBe(false));
	fireEvent.click(stay);
	expect(activate).toHaveBeenLastCalledWith(interior.id, undefined);
});

it("lê de novo quando a importação termina de ligar as cenas", async () => {
	render(<PassageBoard activate={vi.fn()} />);
	await screen.findByRole("button", { name: "Entrar na taverna 500,520" });
	const [row] = (await api.list.mock.results[0].value).data;
	api.list.mockResolvedValue({
		data: [row, { ...row, id: "nova", label: "Descer" }],
		error: null,
	});
	act(() => passagesLinked());
	expect(
		await screen.findByRole("button", { name: "Descer 500,520" }),
	).toBeTruthy();
});

it("não conta ao jogador o nome de uma passagem que só o mestre vê", async () => {
	table.whisper.mockReset().mockResolvedValue({ ok: true });
	render(<PassageBoard activate={vi.fn()} focus={vi.fn()} />);
	act(() => {
		useVTTStore.getState().addPing({
			x: 515,
			y: 525,
			userId: "jogador-sinal",
			userName: "Batedora",
			color: "#ffffff",
			timestamp: Date.now(),
			kind: "passage",
		});
	});
	await screen.findByRole("button", { name: "Entrar na taverna 500,520" });
	fireEvent.click(
		screen.getByRole("button", { name: "Revisar pedido de passagem" }),
	);
	fireEvent.click(await screen.findByRole("button", { name: "Agora não" }));
	await waitFor(() => expect(table.whisper).toHaveBeenCalledOnce());
	expect(table.whisper.mock.calls[0][0]).toMatchObject({
		recipientIds: ["jogador-sinal"],
		message: "Pedido de passagem: agora não.",
	});
});
