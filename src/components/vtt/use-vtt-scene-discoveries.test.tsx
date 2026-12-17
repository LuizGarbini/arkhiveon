// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRPGStore } from "@/lib/store";
import type { Character } from "@/lib/store/types";
import type {
	PlayerDiscovery,
	SceneDiscoveryRow,
} from "@/lib/vtt/discovery-sync";
import type { VTTFogPath, VTTScene, VTTToken } from "@/lib/vtt/types";
import type { VisionSource } from "@/lib/vtt/vision";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { useVTTSceneDiscoveries } from "./use-vtt-scene-discoveries";
import { VTTPlanDiscoveries } from "./vtt-plan-discoveries";

const api = vi.hoisted(() => ({
	staff: vi.fn(),
	activity: vi.fn(),
	onActivity: null as (() => void) | null,
	player: vi.fn(),
	passages: vi.fn(),
	save: vi.fn(),
	attempt: vi.fn(),
	claim: vi.fn(),
	share: vi.fn(),
	onRefresh: null as (() => void) | null,
	chests: vi.fn(),
	onRevision: null as (() => void) | null,
}));
vi.mock("@/lib/vtt/discovery-sync", () => ({
	loadStaffDiscoveries: api.staff,
	loadDiscoveryActivity: api.activity,
	loadOpenChestPoints: api.chests,
	loadPlayerDiscoveries: api.player,
	loadPlayerPassages: api.passages,
	saveSceneDiscovery: api.save,
	attemptSceneDiscovery: api.attempt,
	claimDiscoveryReward: api.claim,
	shareDiscoveryLetter: api.share,
	removeSceneDiscovery: vi.fn(),
	isMissingDiscoveries: () => false,
	subscribeSceneDiscoveries: (
		_scene: string,
		_staff: boolean,
		_token: unknown,
		refresh: () => void,
		onRevision?: () => void,
		onActivity?: () => void,
	) => {
		api.onRevision = onRevision ?? null;
		api.onRefresh = refresh;
		api.onActivity = onActivity ?? null;
		return () => {
			api.onRevision = null;
			api.onRefresh = null;
			api.onActivity = null;
		};
	},
}));
vi.mock("@/components/vtt-v2/studio-dice-tray", () => ({
	default: ({ onSettle }: { onSettle: () => void }) => (
		<button type="button" onClick={onSettle}>
			Assentar o d20
		</button>
	),
}));

const scene: VTTScene = {
	id: "cripta",
	campaignId: "mesa",
	name: "Cripta",
	mapImageUrl: "/map.webp",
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
const token: VTTToken = {
	id: "batedora",
	sceneId: scene.id,
	name: "Batedora",
	x: 480,
	y: 520,
	layer: "token",
	sizeCells: 1,
	rotation: 0,
	elevation: 0,
	conditions: [],
	auras: [],
	visionRange: 0,
	isLocked: false,
	isHidden: false,
	controlledBy: ["jogador"],
};
const entry: PlayerDiscovery = {
	id: "pista",
	label: "Baú",
	hint: "Uma fresta na tampa.",
	skill: "Investigação",
	position: { x: 0.25, y: 0.52 },
	card: null,
	total: null,
};

function Board({
	staff = false,
	actor = token,
	map = scene,
	fogPaths,
	visionSource,
	showChests,
	onRequestPassage,
}: {
	staff?: boolean;
	actor?: VTTToken;
	map?: VTTScene;
	fogPaths?: readonly VTTFogPath[];
	visionSource?: VisionSource;
	showChests?: boolean;
	onRequestPassage?: (
		point: { x: number; y: number },
		passageId: string,
	) => void;
}) {
	const discovery = useVTTSceneDiscoveries({
		enabled: true,
		scene: map,
		staff,
		token: actor,
		walls: NO_WALLS,
		fogPaths,
		visionSource,
		showChests,
		onRequestPassage,
		selectTool: true,
	});
	return (
		<>
			<button type="button" onClick={() => discovery.place({ x: 500, y: 520 })}>
				Marcar no mapa
			</button>
			{discovery.markers.map((marker) => (
				<button key={marker.id} type="button" onClick={marker.onInspect}>
					{marker.label} {marker.point.x},{marker.point.y}
				</button>
			))}
			{showChests && (
				<output>{discovery.openChestPoints?.length ?? 0} baús abertos</output>
			)}
			{discovery.ui}
		</>
	);
}
const NO_WALLS: readonly [] = [];

beforeEach(() => {
	vi.resetAllMocks();
	vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

it("mostra ao mestre o resultado da armadilha quando uma atividade chega à cena", async () => {
	api.staff.mockResolvedValue([]);
	api.activity.mockResolvedValueOnce([]);
	render(<Board staff />);
	expect(api.activity).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Pistas da cena" }));
	fireEvent.click(screen.getByRole("button", { name: "Atividade" }));
	expect(
		await screen.findByText("As novas tentativas dos jogadores aparecem aqui."),
	).toBeTruthy();
	api.activity.mockResolvedValueOnce([
		{
			discovery_id: "fio",
			user_id: "jogador",
			actor_name: "Batedora",
			attempted_at: "2026-12-12T20:15:00.000Z",
			found: false,
			triggered_body: "O fio cedeu.",
			trap_damage: 7,
			trap_damage_applied: true,
			reward_claimed: false,
			total: 8,
			die: 5,
		},
	]);
	act(() => api.onActivity?.());
	expect(await screen.findByText("Batedora")).toBeTruthy();
	// Nada do resultado aparece enquanto o dado gira na tela de quem examina.
	expect(screen.getByText(/Examinando…/)).toBeTruthy();
	expect(screen.queryByText(/Armadilha acionada|Total 8/)).toBeNull();
	expect(
		await screen.findByText(/Armadilha acionada/, undefined, { timeout: 6000 }),
	).toBeTruthy();
	expect(screen.getByText("Total 8 · 7 de dano aplicado")).toBeTruthy();
	expect(api.activity).toHaveBeenLastCalledWith(
		scene.id,
		expect.any(AbortSignal),
	);
});

it("pede a passagem na posição da entrada e esconde a ação quando a névoa cobre o ponto", async () => {
	api.player.mockResolvedValue([]);
	api.passages.mockResolvedValue([
		{ id: "escada", label: "Descer", x_ratio: 0.25, y_ratio: 0.52 },
	]);
	const onRequestPassage = vi.fn();
	const view = render(<Board onRequestPassage={onRequestPassage} />);
	const name = "Pedir passagem · Descer 500,520";
	fireEvent.click(await screen.findByRole("button", { name }));
	expect(api.passages).toHaveBeenCalledWith(
		scene.id,
		token.id,
		expect.any(AbortSignal),
	);
	expect(onRequestPassage).toHaveBeenCalledExactlyOnceWith(
		{ x: 500, y: 520 },
		"escada",
	);

	view.rerender(
		<Board
			onRequestPassage={onRequestPassage}
			map={{ ...scene, fogEnabled: true }}
		/>,
	);
	expect(screen.queryByRole("button", { name })).toBeNull();
});

it("salva no ponto marcado as configurações e o conteúdo privado do mestre", async () => {
	api.staff.mockResolvedValue([]);
	api.save.mockResolvedValue({});
	render(<Board staff />);
	fireEvent.click(screen.getByRole("button", { name: "Pistas da cena" }));
	fireEvent.click(
		await screen.findByRole("button", { name: "Posicionar pista" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Marcar no mapa" }));
	const dialog = await screen.findByRole("dialog", { name: "Nova pista" });
	fireEvent.change(within(dialog).getByLabelText("Nome do objeto"), {
		target: { value: "Baú" },
	});
	fireEvent.change(within(dialog).getByLabelText("Título da carta"), {
		target: { value: "Bilhete" },
	});
	fireEvent.change(within(dialog).getByLabelText("Texto da carta"), {
		target: { value: "A vigia do cais tem a chave." },
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Salvar pista" }));
	await waitFor(() =>
		expect(api.save).toHaveBeenCalledWith(
			expect.objectContaining({
				scene_id: scene.id,
				x_ratio: 0.25,
				y_ratio: 0.52,
				difficulty: 12,
				radius_cells: 1.65,
				label: "Baú",
				title: "Bilhete",
				body: "A vigia do cais tem a chave.",
			}),
		),
	);
});

it("edita pelo mapa privado e salva a nova posição mantendo o mesmo registro", async () => {
	const row = {
		id: entry.id,
		scene_id: scene.id,
		label: entry.label,
		hint: entry.hint,
		skill: entry.skill,
		title: "Bilhete",
		body: "A vigia tem a chave.",
		difficulty: 14,
		radius_cells: 2,
		kind: "letter",
		x_ratio: 0.2,
		y_ratio: 0.3,
		trap_consequence: null,
		trap_damage: null,
		entity_links: [],
		reward_item_id: null,
		reward_name: null,
		reward_quantity: 1,
		shared_letter: null,
	} satisfies Omit<SceneDiscoveryRow, "created_at">;
	api.staff.mockResolvedValue([row]);
	api.player.mockResolvedValue([]);
	api.save.mockImplementation(async (draft) => {
		api.staff.mockResolvedValue([{ ...row, ...draft }]);
		return draft;
	});
	const { rerender } = render(<Board staff />);
	fireEvent.click(screen.getByRole("button", { name: "Pistas da cena" }));
	const show = await screen.findByRole("button", {
		name: "Mostrar pistas no mapa",
	});
	expect(screen.queryByRole("button", { name: /Editar Baú/ })).toBeNull();
	fireEvent.click(show);
	fireEvent.click(
		await screen.findByRole("button", { name: "Editar Baú 400,300" }),
	);
	const firstEdit = await screen.findByRole("dialog", { name: "Editar pista" });
	expect(within(firstEdit).getByDisplayValue(row.body)).toBeTruthy();
	fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

	fireEvent.click(screen.getByRole("button", { name: "Pistas da cena" }));
	fireEvent.click(await screen.findByRole("button", { name: "Mover Baú" }));
	expect(screen.queryByRole("button", { name: /Editar Baú/ })).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Marcar no mapa" }));
	const move = await screen.findByRole("dialog", { name: "Editar pista" });
	expect(api.save).not.toHaveBeenCalled();
	expect(within(move).getByDisplayValue(row.body)).toBeTruthy();
	fireEvent.click(within(move).getByRole("button", { name: "Salvar pista" }));
	await waitFor(() =>
		expect(api.save).toHaveBeenCalledWith(
			expect.objectContaining({
				id: row.id,
				body: row.body,
				difficulty: row.difficulty,
				x_ratio: 0.25,
				y_ratio: 0.52,
			}),
		),
	);
	expect(
		await screen.findByRole("button", { name: "Editar Baú 500,520" }),
	).toBeTruthy();

	rerender(<Board />);
	await waitFor(() => expect(api.player).toHaveBeenCalled());
	expect(screen.queryByRole("button", { name: /Editar Baú/ })).toBeNull();
	expect(screen.queryByRole("button", { name: "Pistas da cena" })).toBeNull();
});

it("lista apenas pistas visíveis ao alcance e abre a inspeção escolhida", async () => {
	api.player.mockResolvedValue([
		entry,
		{ ...entry, id: "carta", label: "Carta dobrada" },
		{ ...entry, id: "porta", label: "Porta distante", position: null },
	]);
	const { rerender } = render(<Board />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Pistas próximas (2)" }),
	);
	const chooser = await screen.findByRole("dialog", {
		name: "Pistas próximas",
	});
	expect(within(chooser).queryByText("Porta distante")).toBeNull();

	const fogScene = { ...scene, fogEnabled: true };
	rerender(<Board map={fogScene} fogPaths={[]} />);
	expect(within(chooser).queryByRole("button", { name: "Baú" })).toBeNull();
	expect(
		within(chooser).queryByRole("button", { name: "Carta dobrada" }),
	).toBeNull();
	expect(
		await within(chooser).findByText("Nenhuma pista visível ao alcance."),
	).toBeTruthy();

	rerender(<Board />);
	fireEvent.click(
		await within(chooser).findByRole("button", { name: "Carta dobrada" }),
	);
	expect(
		await screen.findByRole("dialog", { name: "Carta dobrada" }),
	).toBeTruthy();
	expect(api.attempt).not.toHaveBeenCalled();
});

it("abre um baú destrancado sem mostrar rolagem nem revelar o prêmio antes do clique", async () => {
	api.player.mockResolvedValue([{ ...entry, directOpen: true }]);
	api.attempt.mockResolvedValue({
		total: 0,
		die: null,
		card: {
			title: "Selo de bronze",
			body: "O brasão pertence à vigia.",
			kind: "treasure",
			reward: { name: "Selo de bronze", quantity: 1, status: "available" },
		},
	});
	render(<Board />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Inspecionar Baú 500,520" }),
	);
	expect(screen.queryByRole("button", { name: "Rolar d20" })).toBeNull();
	expect(screen.queryByText(/O brasão/)).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Abrir baú" }));
	expect(
		await screen.findByRole("dialog", { name: "Selo de bronze" }),
	).toBeTruthy();
	expect(screen.queryByText(/Investigação · Total/)).toBeNull();
	expect(api.attempt).toHaveBeenCalledExactlyOnceWith(
		scene.id,
		entry.id,
		token.id,
		undefined,
	);
});

it("abre apenas a pista retornada para o token e aguarda o dado digital antes de mostrar a carta", async () => {
	api.player.mockResolvedValue([entry]);
	api.attempt.mockResolvedValue({
		total: 14,
		die: 12,
		card: { title: "Bilhete", body: "A vigia tem a chave." },
	});
	render(<Board />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Inspecionar Baú 500,520" }),
	);
	const dialog = await screen.findByRole("dialog", { name: "Baú" });
	fireEvent.change(within(dialog).getByLabelText("Bônus de Investigação"), {
		target: { value: "2" },
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Rolar d20" }));
	const settle = await screen.findByRole("button", { name: "Assentar o d20" });
	expect(api.attempt).toHaveBeenCalledExactlyOnceWith(
		scene.id,
		entry.id,
		token.id,
		{ modifier: 2 },
	);
	expect(screen.queryByText("A vigia tem a chave.")).toBeNull();
	fireEvent.click(settle);
	expect(await screen.findByText("A vigia tem a chave.")).toBeTruthy();
});

it("preenche o bônus de Investigação da ficha 2024 e aceita um ajuste da mesa", async () => {
	const saved = useRPGStore.getState().characters;
	const savedTokens = useVTTStore.getState().tokens;
	const actor = { ...token, characterId: "ficha" };
	useVTTStore.setState({ tokens: [actor] });
	useRPGStore.setState({
		characters: [
			{
				id: "ficha",
				system: "dnd2024",
				characterName: "Batedora",
				intelligence: 16,
				level: 3,
				proficiencyBonus: 2,
				skillProficiencies: { investigation: "expertise" },
			} as unknown as Character,
		],
	});
	try {
		api.player.mockResolvedValue([
			{ ...entry, skill: "Inteligência (Investigação)" },
		]);
		api.attempt.mockResolvedValue({ total: 19, die: null, card: null });
		render(<Board actor={actor} />);
		fireEvent.click(
			await screen.findByRole("button", { name: /Inspecionar Baú/ }),
		);
		expect(screen.getByText("Bônus da ficha +7")).toBeTruthy();
		const bonus = screen.getByRole<HTMLInputElement>("spinbutton", {
			name: /Bônus de Inteligência/,
		});
		expect(bonus.value).toBe("7");
		fireEvent.change(bonus, { target: { value: "3" } });
		fireEvent.click(
			screen.getByRole("button", { name: "Usar bônus da ficha" }),
		);
		expect(bonus.value).toBe("7");
		fireEvent.change(bonus, { target: { value: "8" } });
		fireEvent.click(screen.getByRole("button", { name: "Rolar d20" }));
		await waitFor(() =>
			expect(api.attempt).toHaveBeenCalledExactlyOnceWith(
				scene.id,
				entry.id,
				actor.id,
				{ modifier: 8 },
			),
		);
	} finally {
		cleanup();
		useRPGStore.setState({ characters: saved });
		useVTTStore.setState({ tokens: savedTokens });
	}
});

it("uma falha com dado físico é mostrada e remove a pista ao atualizar a mesa", async () => {
	api.player.mockResolvedValueOnce([entry]).mockResolvedValue([]);
	api.attempt.mockResolvedValue({ total: 6, die: null, card: null });
	render(<Board />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Inspecionar Baú 500,520" }),
	);
	const dialog = await screen.findByRole("dialog", { name: "Baú" });
	fireEvent.change(within(dialog).getByLabelText("Total com dado físico"), {
		target: { value: "6" },
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar" }));
	expect(
		await screen.findByText("Você não achou nada desta vez."),
	).toBeTruthy();
	expect(api.attempt).toHaveBeenCalledWith(scene.id, entry.id, token.id, {
		total: 6,
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Fechar" }));
	await waitFor(() =>
		expect(
			screen.queryByRole("button", { name: /Inspecionar Baú/ }),
		).toBeNull(),
	);
});

it("encaixa a pista no baú e sugere seu nome sem publicar o conteúdo", async () => {
	api.staff.mockResolvedValue([]);
	api.save.mockResolvedValue({});
	const anchor = { x: 0.26, y: 0.51 };
	render(
		<Board
			staff
			map={{
				...scene,
				studioFurniture: [
					{ kind: "chest", point: anchor, size: 0.075, angle: 0 },
				],
			}}
		/>,
	);
	fireEvent.click(screen.getByRole("button", { name: "Pistas da cena" }));
	fireEvent.click(
		await screen.findByRole("button", { name: "Posicionar pista" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Marcar no mapa" }));
	const dialog = await screen.findByRole("dialog", { name: "Nova pista" });
	expect(
		(within(dialog).getByLabelText("Nome do objeto") as HTMLInputElement).value,
	).toBe("Baú de tesouro");
	fireEvent.change(within(dialog).getByLabelText("Título da carta"), {
		target: { value: "Inventário" },
	});
	fireEvent.change(within(dialog).getByLabelText("Texto da carta"), {
		target: { value: "Duas pedras e uma chave de bronze." },
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Salvar pista" }));
	await waitFor(() =>
		expect(api.save).toHaveBeenCalledWith(
			expect.objectContaining({ x_ratio: anchor.x, y_ratio: anchor.y }),
		),
	);
});

it("projeta a pista do jogador na planta e esconde o marcador que sai da tela", async () => {
	const original = useVTTStore.getState();
	vi.stubGlobal(
		"ResizeObserver",
		class {
			constructor(private readonly resize: ResizeObserverCallback) {}
			observe() {
				this.resize(
					[{ contentRect: { width: 900, height: 800 } } as ResizeObserverEntry],
					this as unknown as ResizeObserver,
				);
			}
			disconnect() {}
		},
	);
	api.player.mockResolvedValue([entry]);
	api.passages.mockResolvedValue([
		{ id: "escada", label: "Descer", x_ratio: 0.25, y_ratio: 0.52 },
	]);
	useVTTStore.setState({
		isGM: false,
		isCoGM: false,
		activeTool: "select",
		tokens: [token],
		selectedTokenIds: [token.id],
		walls: [],
		viewport: { x: 30, y: 20, scale: 0.5 },
	});
	try {
		render(
			<VTTPlanDiscoveries
				scene={scene}
				token={token}
				placeRef={{ current: null }}
			/>,
		);
		const button = await screen.findByRole("button", {
			name: "Inspecionar Baú",
		});
		expect(button.style.top).toBe("262.5px");
		expect(
			screen.getByRole("button", { name: "Pedir passagem · Descer" }),
		).toBeTruthy();
		act(() => useVTTStore.getState().setViewport({ x: -600 }));
		expect(
			screen.queryByRole("button", { name: "Inspecionar Baú" }),
		).toBeNull();
	} finally {
		cleanup();
		useVTTStore.setState(original);
	}
});

it("retira a pista e bloqueia o teste assim que o mestre cobre a área", async () => {
	const fogScene = { ...scene, fogEnabled: true };
	const reveal: VTTFogPath = {
		id: "open",
		type: "rect",
		mode: "reveal",
		x: 480,
		y: 480,
		width: 90,
		height: 90,
	};
	const hide: VTTFogPath = {
		id: "closed",
		type: "circle",
		mode: "hide",
		x: 500,
		y: 520,
		radius: 15,
	};
	api.player.mockResolvedValue([entry]);
	const { rerender } = render(<Board map={fogScene} fogPaths={[]} />);
	await waitFor(() => expect(api.player).toHaveBeenCalled());
	expect(screen.queryByRole("button", { name: /Inspecionar Baú/ })).toBeNull();
	rerender(<Board map={fogScene} fogPaths={[reveal]} />);
	fireEvent.click(
		await screen.findByRole("button", { name: /Inspecionar Baú/ }),
	);
	expect(screen.getByRole("dialog", { name: "Baú" })).toBeTruthy();
	rerender(<Board map={fogScene} fogPaths={[reveal, hide]} />);
	expect(screen.queryByRole("button", { name: /Inspecionar Baú/ })).toBeNull();
	const roll = screen.getByRole("button", {
		name: "Rolar d20",
	}) as HTMLButtonElement;
	expect(roll.disabled).toBe(true);
});

it("mostra a pista pela visão atual e retira o marcador quando o jogador se vira", async () => {
	const fogScene = { ...scene, fogEnabled: true, fogExploration: true };
	const autoVision: VisionSource = {
		id: token.id,
		x: 400,
		y: 520,
		range: 210,
		facing: 90,
		cone: 120,
		near: 70,
	};
	const blank: VTTFogPath[] = [];
	api.player.mockResolvedValue([entry]);
	const { rerender } = render(
		<Board map={fogScene} fogPaths={blank} visionSource={autoVision} />,
	);
	expect(
		await screen.findByRole("button", { name: /Inspecionar Baú/ }),
	).toBeTruthy();
	rerender(
		<Board
			map={fogScene}
			fogPaths={blank}
			visionSource={{ ...autoVision, facing: 270 }}
		/>,
	);
	expect(screen.queryByRole("button", { name: /Inspecionar Baú/ })).toBeNull();
	await waitFor(() => expect(api.player).toHaveBeenCalledTimes(2));
	expect(screen.queryByRole("button", { name: /Inspecionar Baú/ })).toBeNull();
});

it("recolhe a recompensa só após o clique e confirma a gravação no inventário", async () => {
	api.player.mockResolvedValue([entry]);
	api.attempt.mockResolvedValue({
		total: 17,
		die: null,
		card: {
			title: "Baú de rubis",
			body: "Duas gemas lapidadas.",
			kind: "treasure",
			reward: { name: "Rubi", quantity: 2, status: "available" },
		},
	});
	api.claim.mockResolvedValue("claimed");
	render(<Board actor={{ ...token, characterId: "ficha" }} />);
	fireEvent.click(
		await screen.findByRole("button", { name: /Inspecionar Baú/ }),
	);
	fireEvent.change(screen.getByLabelText("Total com dado físico"), {
		target: { value: "17" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
	const onClaim = await screen.findByRole<HTMLButtonElement>("button", {
		name: "Guardar no inventário",
	});
	expect(api.claim).not.toHaveBeenCalled();
	await waitFor(() => expect(onClaim.disabled).toBe(false));
	fireEvent.click(onClaim);
	expect(
		await screen.findByText("Recompensa guardada no inventário."),
	).toBeTruthy();
	expect(api.claim).toHaveBeenCalledExactlyOnceWith(
		scene.id,
		entry.id,
		token.id,
	);
});

it("permite compartilhar uma carta encontrada mesmo longe do baú", async () => {
	const card = { title: "Bilhete do cais", body: "A chave está na estalagem." };
	const found: PlayerDiscovery = {
		...entry,
		position: null,
		card,
		total: 18,
		shareStatus: "available",
	};
	api.player.mockResolvedValue([found]);
	api.share
		.mockRejectedValueOnce(new Error("A mesa está sem conexão."))
		.mockImplementationOnce(async () => {
			api.player.mockResolvedValue([
				{ ...found, shareStatus: "shared", total: null },
			]);
		});
	render(<Board />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Cartas encontradas (1)" }),
	);
	fireEvent.click(screen.getByRole("button", { name: card.title }));
	const share = () =>
		screen.getByRole("button", { name: "Compartilhar com a mesa" });
	expect(api.share).not.toHaveBeenCalled();
	fireEvent.click(share());
	expect(await screen.findByRole("alert")).toBeTruthy();
	fireEvent.click(share());
	expect(
		await screen.findByText("Carta compartilhada com a mesa."),
	).toBeTruthy();
	expect(api.share.mock.calls).toEqual([
		[scene.id, entry.id, card],
		[scene.id, entry.id, card],
	]);
	expect(
		screen.queryByRole("button", { name: "Compartilhar com a mesa" }),
	).toBeNull();
	expect(api.attempt).not.toHaveBeenCalled();
});

it("recebe uma carta compartilhada pela revisão da cena sem mostrar um marcador", async () => {
	api.player.mockResolvedValue([]);
	render(<Board />);
	await waitFor(() => expect(api.player).toHaveBeenCalled());
	expect(screen.queryByRole("button", { name: /Cartas da cena/ })).toBeNull();

	api.player.mockResolvedValue([
		{
			...entry,
			position: null,
			card: { title: "Bilhete do cais", body: "A chave está na estalagem." },
			total: null,
			shareStatus: "shared",
		} satisfies PlayerDiscovery,
	]);
	act(() => api.onRefresh?.());
	fireEvent.click(
		await screen.findByRole("button", { name: "Cartas da cena (1)" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Bilhete do cais" }));
	expect(screen.getByText("A chave está na estalagem.")).toBeTruthy();
	expect(screen.getByText("Carta compartilhada com a mesa.")).toBeTruthy();
	expect(
		screen.queryByRole("button", { name: /Reabrir .*500,520/ }),
	).toBeNull();
	expect(
		screen.queryByRole("button", { name: "Compartilhar com a mesa" }),
	).toBeNull();
	expect(api.attempt).not.toHaveBeenCalled();
});

it("retira a carta que o jogador está lendo na cena quando o mestre apaga a pista", async () => {
	api.player.mockResolvedValue([
		{
			...entry,
			position: null,
			total: null,
			shareStatus: "shared",
			card: { title: "Da vigia", body: "A ponte caiu." },
		} satisfies PlayerDiscovery,
	]);
	render(<Board />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Cartas da cena (1)" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Da vigia" }));
	expect(screen.getByRole("article", { name: "Da vigia" })).toBeTruthy();
	api.player.mockResolvedValue([]);
	act(() => api.onRefresh?.());
	await screen.findByText("Carta indisponível");
	act(() => api.onRefresh?.());
	expect(screen.getByText("Carta indisponível")).toBeTruthy();
	expect(screen.queryByText("A ponte caiu.")).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Voltar à mesa" }));
	await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("reabre o baú pelo mapa e mantém o relato acessível ao sair do alcance da recompensa", async () => {
	const actor = { ...token, characterId: "ficha" };
	const found: PlayerDiscovery = {
		...entry,
		total: 17,
		card: {
			kind: "treasure",
			title: "Baú de rubis",
			body: "Duas gemas lapidadas.",
			reward: { name: "Rubi", quantity: 2, status: "available" },
		},
	};
	api.player.mockResolvedValue([found]);
	const { rerender } = render(<Board actor={actor} />);
	const marker = await screen.findByRole("button", {
		name: "Reabrir Baú de rubis 500,520",
	});
	fireEvent.click(marker);
	const claim = screen.getByRole<HTMLButtonElement>("button", {
		name: "Guardar no inventário",
	});
	expect(claim.disabled).toBe(false);
	expect(screen.queryByRole("button", { name: "Rolar d20" })).toBeNull();

	const farActor = { ...actor, x: 940 };
	api.player.mockResolvedValue([{ ...found, position: null }]);
	rerender(<Board actor={farActor} />);
	expect(claim.disabled).toBe(true);
	fireEvent.click(claim);
	expect(api.claim).not.toHaveBeenCalled();
	await waitFor(() => expect(api.player).toHaveBeenCalledTimes(2));
	expect(screen.queryByText(/Reabrir Baú de rubis/)).toBeNull();
	expect(screen.getByText("Duas gemas lapidadas.")).toBeTruthy();

	fireEvent.keyDown(screen.getByRole("dialog", { name: "Baú de rubis" }), {
		key: "Escape",
	});
	fireEvent.click(screen.getByRole("button", { name: "Descobertas (1)" }));
	fireEvent.click(screen.getByRole("button", { name: "Baú de rubis" }));
	expect(
		screen.getByRole<HTMLButtonElement>("button", {
			name: "Guardar no inventário",
		}).disabled,
	).toBe(true);

	api.player.mockResolvedValue([found]);
	rerender(<Board actor={actor} />);
	await waitFor(() => {
		expect(
			screen.getByRole<HTMLButtonElement>("button", {
				name: "Guardar no inventário",
			}).disabled,
		).toBe(false);
	});
});

it("revela a consequência da armadilha em vez de tratar a falha como um baú vazio", async () => {
	api.player.mockResolvedValue([entry]);
	api.attempt.mockResolvedValue({
		total: 4,
		die: null,
		card: {
			title: "Armadilha acionada",
			body: "O alarme toca.",
			kind: "trap",
			triggered: true,
			trapDamage: { amount: 5, applied: true },
		},
	});
	render(<Board />);
	fireEvent.click(
		await screen.findByRole("button", { name: /Inspecionar Baú/ }),
	);
	fireEvent.change(screen.getByLabelText("Total com dado físico"), {
		target: { value: "4" },
	});
	fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
	expect(
		await screen.findByRole("dialog", { name: "Armadilha acionada" }),
	).toBeTruthy();
	expect(screen.getByText("O alarme toca.")).toBeTruthy();
	expect(screen.getByText("5 de dano aplicado.")).toBeTruthy();
	expect(
		screen.queryByRole("button", { name: "Guardar no inventário" }),
	).toBeNull();
});

it("sincroniza um baú aberto por outra pessoa sem antecipar o resultado da inspeção", async () => {
	api.player.mockResolvedValue([entry]);
	api.chests.mockResolvedValue([]);
	render(<Board showChests />);
	expect(screen.getByText("0 baús abertos")).toBeTruthy();
	fireEvent.click(
		await screen.findByRole("button", { name: /Inspecionar Baú/ }),
	);
	api.chests.mockResolvedValue([{ x: 0.25, y: 0.52 }]);
	act(() => api.onRevision?.());
	await waitFor(() => expect(api.chests).toHaveBeenCalledTimes(2));
	expect(screen.getByText("0 baús abertos")).toBeTruthy();
	fireEvent.keyDown(screen.getByRole("dialog", { name: "Baú" }), {
		key: "Escape",
	});
	expect(await screen.findByText("1 baús abertos")).toBeTruthy();
});

it("sugere fichas pelo texto da carta e grava apenas a conexão escolhida pelo mestre", async () => {
	const characters = useRPGStore.getState().characters;
	useRPGStore.setState({
		characters: [
			{ id: "dandi", characterName: "Dandi Diavolo" },
		] as Character[],
	});
	try {
		api.staff.mockResolvedValue([]);
		api.save.mockResolvedValue({});
		render(<Board staff />);
		fireEvent.click(screen.getByRole("button", { name: "Pistas da cena" }));
		fireEvent.click(
			await screen.findByRole("button", { name: "Posicionar pista" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Marcar no mapa" }));
		const dialog = within(
			await screen.findByRole("dialog", { name: "Nova pista" }),
		);
		fireEvent.change(dialog.getByLabelText("Nome do objeto"), {
			target: { value: "Baú" },
		});
		fireEvent.change(dialog.getByLabelText("Título da carta"), {
			target: { value: "Bilhete" },
		});
		fireEvent.change(dialog.getByLabelText("Texto da carta"), {
			target: { value: "Entregue a chave a Dandi Diavolo." },
		});
		const suggestion = await dialog.findByRole("button", {
			name: "Ficha: Dandi Diavolo",
		});
		expect(api.save).not.toHaveBeenCalled();
		fireEvent.click(suggestion);
		fireEvent.click(dialog.getByRole("button", { name: "Salvar pista" }));
		await waitFor(() =>
			expect(api.save).toHaveBeenCalledWith(
				expect.objectContaining({
					entity_links: [
						expect.objectContaining({
							id: expect.any(String),
							entityKind: "character",
							entityId: "dandi",
						}),
					],
				}),
			),
		);
	} finally {
		useRPGStore.setState({ characters });
	}
});

it("abre a ficha citada em outra aba depois de revelar a carta", async () => {
	const characters = useRPGStore.getState().characters;
	useRPGStore.setState({
		characters: [
			{ id: "dandi", characterName: "Dandi Diavolo" },
		] as Character[],
	});
	try {
		api.player.mockResolvedValue([entry]);
		api.attempt.mockResolvedValue({
			total: 14,
			die: 12,
			card: {
				title: "Bilhete",
				body: "O Dandi tem a chave.",
				entityLinks: [
					{ id: "public", entityKind: "character", entityId: "dandi" },
					{ id: "hidden", entityKind: "npc", entityId: "unknown" },
				],
			},
		});
		render(<Board />);
		fireEvent.click(
			await screen.findByRole("button", { name: "Inspecionar Baú 500,520" }),
		);
		const dialog = within(await screen.findByRole("dialog", { name: "Baú" }));
		fireEvent.click(dialog.getByRole("button", { name: "Rolar d20" }));
		const settle = await screen.findByRole("button", {
			name: "Assentar o d20",
		});
		expect(dialog.queryByRole("link")).toBeNull();
		fireEvent.click(settle);
		const link = await screen.findByRole("link", {
			name: "Ficha: Dandi Diavolo",
		});
		expect(link.getAttribute("href")).toBe("/sheets/dandi");
		expect(link.getAttribute("target")).toBe("_blank");
		expect(screen.getAllByRole("link")).toEqual([link]);
	} finally {
		useRPGStore.setState({ characters });
	}
});
