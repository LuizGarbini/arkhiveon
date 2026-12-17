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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudioArea } from "@/components/vtt-v2/studio-areas";
import type {
	StudioAttackAim,
	StudioAttackFeedback,
} from "@/components/vtt-v2/studio-attack-aim";
import type { StudioMovePreview } from "@/components/vtt-v2/studio-move-preview";
import type { StudioMoveRange } from "@/components/vtt-v2/studio-move-range";
import type { StudioRuler } from "@/components/vtt-v2/studio-rulers";
import type { StudioCameraControls } from "@/components/vtt-v2/studio-table-3d";
import type { StudioTableScene } from "@/components/vtt-v2/studio-table-model";
import { useRPGStore } from "@/lib/store";
import { characterDefaults } from "@/lib/store/character-slice";
import { itemDefaults } from "@/lib/store/collection-slice";
import { useCombatStore } from "@/lib/vtt/combat-store";
import type { VTTLightSource } from "@/lib/vtt/light-zones";
import { useMoveStore } from "@/lib/vtt/move-store";
import type { ActivePing } from "@/lib/vtt/ping-queue";
import { type TableFeedEntry, useRollStore } from "@/lib/vtt/roll-store";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import type { LightLevel } from "@/lib/vtt/vision";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { StudioRulerPointer } from "./use-vtt-scene-3d-ruler";
import { VTTRulerControls } from "./vtt-ruler-controls";
import { VTTScene3D } from "./vtt-scene-3d";

// Cada caso monta a cena 3D inteira. Sozinhos passam rápido; com a suíte
// completa em paralelo, alguns passam de 5 s.
vi.setConfig({ testTimeout: 15_000 });

vi.mock("@/lib/vtt/move-sync", () => ({ recordMove: vi.fn() }));

const discoverySync = vi.hoisted(() => ({ loadPlayer: vi.fn(async () => []) }));
vi.mock("@/lib/vtt/discovery-sync", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/vtt/discovery-sync")>()),
	loadPlayerDiscoveries: discoverySync.loadPlayer,
	subscribeSceneDiscoveries: vi.fn(() => () => {}),
}));

const turnSync = vi.hoisted(() => ({ finish: vi.fn() }));
vi.mock("@/lib/vtt/combat-sync", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/vtt/combat-sync")>()),
	finishPlayerTurn: turnSync.finish,
}));

const wallSync = vi.hoisted(() => ({ toggle: vi.fn(async () => true) }));
vi.mock("@/lib/vtt/wall-sync", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/vtt/wall-sync")>()),
	toggleDoor: wallSync.toggle,
}));

const lightSync = vi.hoisted(() => ({
	create: vi.fn(),
	setPlayer: vi.fn(async () => true),
}));
vi.mock("@/lib/vtt/light-zone-sync", () => ({
	createLightZone: lightSync.create,
	setPlayerSceneLight: lightSync.setPlayer,
}));

vi.mock("@/components/vtt-v2/studio-table-3d", () => ({
	default: ({
		scene,
		onPoint,
		onHover,
		onToken,
		areas,
		turnTokenId,
		lights,
		ambientLight,
		pings,
		rulers,
		focusHistory,
		onMeasurePointer,
		aimMarkers,
		attackAim,
		attackFeedback,
		areaTargetIds,
		moveRange,
		movePreview,
	}: {
		scene: StudioTableScene;
		onPoint?: (point: { x: number; y: number }, pointerType?: string) => void;
		onHover?: (point: { x: number; y: number }) => void;
		onToken?: (id: string) => void;
		areas: StudioArea[];
		turnTokenId: string | null;
		lights?: readonly VTTLightSource[];
		ambientLight?: LightLevel;
		pings?: readonly ActivePing[];
		rulers?: readonly StudioRuler[];
		focusHistory?: {
			id: string;
			from: { x: number; y: number };
			to: { x: number; y: number };
		};
		onMeasurePointer?: StudioRulerPointer;
		aimMarkers?: ReadonlyMap<string, string>;
		attackAim?: StudioAttackAim;
		attackFeedback?: StudioAttackFeedback;
		moveRange?: StudioMoveRange | null;
		movePreview?: StudioMovePreview | null;
		areaTargetIds?: ReadonlySet<string>;
	}) => (
		<>
			<button type="button" onClick={() => onPoint?.({ x: 125, y: 125 })}>
				Célula de origem
			</button>
			<button type="button" onClick={() => onPoint?.({ x: 425, y: 125 })}>
				Célula de destino
			</button>
			<button type="button" onClick={() => onToken?.("hero")}>
				Miniatura da Batedora
			</button>
			<button type="button" onClick={() => onToken?.("visitor")}>
				Miniatura visitante
			</button>
			<button type="button" onClick={() => onHover?.({ x: 425, y: 125 })}>
				Prévia no destino
			</button>
			<button
				type="button"
				onClick={() => onPoint?.({ x: 425, y: 125 }, "touch")}
			>
				Toque no destino
			</button>
			{onMeasurePointer && (
				<button
					type="button"
					onClick={() => {
						const start = { x: 110, y: 110 };
						const end = { x: 420, y: 220 };
						onMeasurePointer("down", start, { clientX: 100, clientY: 100 });
						onMeasurePointer("move", end, { clientX: 300, clientY: 170 });
						onMeasurePointer("up", end, { clientX: 300, clientY: 170 });
					}}
				>
					Arrastar régua
				</button>
			)}
			<output data-testid="move-range">
				{JSON.stringify(moveRange?.centers ?? [])}
			</output>
			<output data-testid="move-preview">
				{JSON.stringify(movePreview ?? null)}
			</output>
			<output data-testid="move-overflow">
				{movePreview?.overflow ? "excede" : ""}
			</output>
			<output
				data-testid="attack-feedback"
				data-projectile={attackFeedback?.projectile}
			>
				{attackFeedback &&
					`${attackFeedback.targetId}:${attackFeedback.outcome}`}
			</output>
			<output data-testid="aim-markers">
				{JSON.stringify(Object.fromEntries(aimMarkers ?? []))}
			</output>
			<output data-testid="attack-aim">
				{attackAim &&
					`${attackAim.attackerId}:${attackAim.targetId}:${attackAim.obstructed}`}
			</output>
			<output data-testid="area-limit">
				{areas.at(-1)?.points.length
					? Math.max(...(areas.at(-1)?.points ?? []).map((point) => point.x))
					: "sem área"}
			</output>
			<output data-testid="area-targets">
				{[...(areaTargetIds ?? [])].join(",")}
			</output>
			<output data-testid="board-history-focus">{focusHistory?.id}</output>
			<output data-testid="board-rulers">
				{rulers
					?.map(
						({ measurement, author, history }) =>
							`${author ?? (history ? "history" : "local")}:${measurement.distance}`,
					)
					.join(",")}
			</output>
			<output data-testid="areas">
				{areas
					.map(({ preview }) => (preview ? "mira" : "confirmada"))
					.join(",")}
			</output>
			<output data-testid="turn">{turnTokenId}</output>
			<output data-testid="pings">
				{pings?.map(({ kind }) => kind).join(",")}
			</output>
			<output data-testid="campaign-lights">
				{ambientLight}:
				{lights?.map(({ id, level }) => `${id}=${level}`).join(",")}
			</output>
			<output data-testid="vitals">
				{scene.tokens
					.map(({ id, vitals }) =>
						vitals ? `${id}:${vitals.current}/${vitals.max}` : id,
					)
					.join(",")}
			</output>
		</>
	),
}));
const scene: VTTScene = {
	id: "scene",
	campaignId: "campaign",
	name: "Cripta",
	mapImageUrl: "/map.webp",
	gridType: "square",
	gridSize: 100,
	gridColor: "",
	gridOpacity: 0.2,
	gridScaleDistance: 1.5,
	gridScaleUnit: "m",
	gridOffsetX: 0,
	gridOffsetY: 0,
	mapScale: 1,
	width: 1000,
	height: 1000,
	fogEnabled: false,
	fogExploration: false,
	isActive: true,
	orderIndex: 0,
};
const token: VTTToken = {
	id: "hero",
	sceneId: "scene",
	name: "Batedora",
	x: 150,
	y: 150,
	layer: "token",
	sizeCells: 1,
	rotation: 0,
	elevation: 0,
	conditions: [],
	auras: [],
	visionRange: 0,
	isLocked: false,
	isHidden: false,
	controlledBy: ["player"],
};
const initialVtt = useVTTStore.getState();
const initialCombat = useCombatStore.getState();
const initialRolls = useRollStore.getState();
afterEach(() => {
	cleanup();
	useVTTStore.setState(initialVtt, true);
	useCombatStore.setState(initialCombat, true);
	useRollStore.setState(initialRolls, true);
});

it("mostra o movimento escolhido em 3D apenas na cena ativa e na visão do mestre", async () => {
	const prior = useMoveStore.getState();
	useVTTStore.setState({ isGM: true, activeSceneId: scene.id });
	useMoveStore.setState({
		panelOpen: true,
		focusedMoveId: "selected-move",
		moves: [
			{
				id: "selected-move",
				sceneId: scene.id,
				tokenId: token.id,
				tokenName: token.name,
				from: { x: 100, y: 100 },
				to: { x: 200, y: 300 },
				distance: 4.5,
				unit: "m",
				round: null,
				kind: "move",
				authorId: "master",
				authorName: null,
				createdAt: "2026-12-12T12:00:00Z",
			},
			{
				id: "other-move",
				sceneId: "other",
				tokenId: token.id,
				tokenName: token.name,
				from: { x: 100, y: 100 },
				to: { x: 300, y: 300 },
				distance: 6,
				unit: "m",
				round: null,
				kind: "move",
				authorId: "master",
				authorName: null,
				createdAt: "2026-12-12T12:01:00Z",
			},
		],
	});
	const props = {
		scene,
		userId: "master",
		authorName: null,
		avatars: new Map(),
		characterOwners: [],
		onUpdateToken: vi.fn(),
		onBroadcastMove: vi.fn(),
		onBroadcastTemplate: vi.fn(),
	};
	const { rerender, unmount } = render(<VTTScene3D {...props} />);
	try {
		expect((await screen.findByTestId("board-history-focus")).textContent).toBe(
			"selected-move",
		);
		expect(screen.getByTestId("board-rulers").textContent).toBe("history:4.5");
		act(() => useMoveStore.getState().focusMove("other-move"));
		expect(screen.getByTestId("board-rulers").textContent).toBe("");
		act(() => useMoveStore.getState().focusMove("selected-move"));
		rerender(<VTTScene3D {...props} previewPlayer />);
		expect(screen.getByTestId("board-history-focus").textContent).toBe("");
		expect(screen.getByTestId("board-rulers").textContent).toBe("");
	} finally {
		unmount();
		useMoveStore.setState(prior, true);
	}
});

function immersionCamera() {
	const focus = vi.fn();
	const cameraRef = {
		current: {
			focus,
			focusTokens: vi.fn(),
			focusRegion: vi.fn(),
			pointOnScreen: vi.fn(),
			center: vi.fn(),
			zoomBy: vi.fn(),
			reframe: vi.fn(),
		} satisfies StudioCameraControls,
	};
	const frameImmersion: { current: (() => void) | null } = { current: null };
	return { focus, cameraRef, frameImmersion };
}

it("localiza e seleciona a própria miniatura ao entrar na cena", async () => {
	const { focus, cameraRef, frameImmersion } = immersionCamera();
	useVTTStore.setState({
		activeSceneId: scene.id,
		tokens: [
			token,
			{ ...token, id: "hidden", name: "Oculta", isHidden: true },
			{ ...token, id: "other", name: "Visitante", controlledBy: ["outro"] },
		],
	});
	const props = {
		cameraRef,
		scene,
		authorName: null,
		avatars: new Map(),
		characterOwners: [],
		onUpdateToken: vi.fn(),
		onBroadcastMove: vi.fn(),
		onBroadcastTemplate: vi.fn(),
	};
	render(
		<VTTScene3D {...props} userId="player" frameImmersion={frameImmersion} />,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Abrir ficha de Batedora" }),
	);
	expect(useVTTStore.getState().showCharacterSheetId).toBe(token.id);
	act(() => useVTTStore.getState().setShowCharacterSheetId(null));
	frameImmersion.current?.();
	expect(focus).toHaveBeenCalledExactlyOnceWith(
		{ x: token.x, y: token.y },
		token.id,
		"immersive",
	);
	expect(useVTTStore.getState().selectedTokenIds).toEqual([]);
	focus.mockClear();
	fireEvent.click(
		await screen.findByRole("button", { name: "Localizar Batedora" }),
	);
	expect(focus).toHaveBeenCalledExactlyOnceWith(
		{ x: token.x, y: token.y },
		token.id,
	);
	expect(useVTTStore.getState().selectedTokenIds).toEqual([token.id]);
	// Com a peça selecionada, "Localizar" continua ao alcance.
	screen.getByRole("button", { name: "Localizar Batedora" });

	act(() => useVTTStore.getState().removeToken(token.id));
	fireEvent.click(screen.getByRole("button", { name: "Abrir biblioteca" }));
	expect(useVTTStore.getState().showRosterDrawer).toBe(true);
});

it.each([
	{ multiple: false, expectedToken: token.id },
	{ multiple: true, expectedToken: undefined },
])(
	"consulta pistas sem selecionar miniatura (múltiplas: $multiple)",
	async ({ multiple, expectedToken }) => {
		discoverySync.loadPlayer.mockClear();
		const other = {
			...token,
			id: "other",
			name: "Visitante",
			controlledBy: multiple ? ["player"] : ["outro"],
		};
		useVTTStore.setState({
			activeSceneId: scene.id,
			tokens: [token, other, { ...token, id: "hidden", isHidden: true }],
		});
		render(
			<VTTScene3D
				scene={scene}
				userId="player"
				authorName={null}
				avatars={new Map()}
				characterOwners={[]}
				onUpdateToken={vi.fn()}
				onBroadcastMove={vi.fn()}
				onBroadcastTemplate={vi.fn()}
				discoveriesEnabled
			/>,
		);

		await waitFor(() =>
			expect(discoverySync.loadPlayer).toHaveBeenLastCalledWith(
				scene.id,
				expectedToken,
				expect.any(AbortSignal),
			),
		);
		expect(useVTTStore.getState().selectedTokenIds).toEqual([]);
	},
);

it("permite encerrar o próprio turno direto no tabuleiro e trava o envio repetido", async () => {
	let confirm: (value: boolean) => void = () => {};
	turnSync.finish.mockReset().mockImplementation(
		() =>
			new Promise<boolean>((resolve) => {
				confirm = resolve;
			}),
	);
	useVTTStore.setState({ activeSceneId: scene.id, tokens: [token] });
	useCombatStore.setState({
		sceneId: scene.id,
		combatId: "encontro",
		round: 1,
		turnId: "vez",
		status: "ready",
		combatants: [
			{ id: "vez", tokenId: token.id, initiative: 12, dex: 10, sortKey: 0 },
		],
	});
	const props = {
		scene,
		authorName: null,
		avatars: new Map(),
		characterOwners: [],
		onUpdateToken: vi.fn(),
		onBroadcastMove: vi.fn(),
		onBroadcastTemplate: vi.fn(),
	};
	const view = render(<VTTScene3D {...props} userId="outro" />);
	expect(
		screen.queryByRole("button", { name: "Encerrar meu turno" }),
	).toBeNull();
	view.rerender(<VTTScene3D {...props} userId="player" />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Encerrar meu turno" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Encerrando…" }));
	expect(turnSync.finish).toHaveBeenCalledExactlyOnceWith(
		scene.id,
		"encontro",
		1,
		"vez",
	);

	await act(async () => {
		useCombatStore.setState({ turnId: "oculto" });
		confirm(true);
	});
	expect(
		screen.queryByRole("button", { name: "Encerrar meu turno" }),
	).toBeNull();
	expect(screen.getByText("Vez do mestre")).toBeTruthy();
});

it("mostra o saldo do token no próprio turno e sinaliza se a rota custa mais", async () => {
	const characters = useRPGStore.getState().characters;
	useRPGStore.setState({
		characters: [
			{
				...characterDefaults,
				id: "batedora-sheet",
				createdAt: 0,
				characterName: "Batedora",
				system: "dnd5e",
				speed: 30,
				speedUnit: "ft",
			},
		],
	});
	try {
		useVTTStore.setState({
			activeTool: "select",
			activeSceneId: scene.id,
			selectedTokenIds: [token.id],
			tokens: [{ ...token, characterId: "batedora-sheet" }],
			walls: [],
			wallsStatus: "ready",
		});
		useCombatStore.setState({
			sceneId: scene.id,
			round: 1,
			turnId: "vez",
			combatId: "encontro",
			status: "ready",
			combatants: [
				{ id: "vez", tokenId: token.id, initiative: 12, dex: 10, sortKey: 0 },
			],
		});
		useMoveStore.setState({
			status: "ready",
			moves: [
				{
					id: "m1",
					sceneId: scene.id,
					tokenId: token.id,
					tokenName: token.name,
					from: { x: 50, y: 150 },
					to: token,
					distance: 6,
					unit: "m",
					round: 1,
					combatId: "encontro",
					kind: "move",
					authorId: "player",
					authorName: null,
					createdAt: "2026-12-12T12:00:00Z",
				},
			],
		});
		render(
			<VTTScene3D
				scene={scene}
				userId="player"
				authorName={null}
				avatars={new Map()}
				characterOwners={[]}
				onUpdateToken={vi.fn()}
				onBroadcastMove={vi.fn()}
				onBroadcastTemplate={vi.fn()}
			/>,
		);
		expect(
			await screen.findByText("6 m percorridos · 3 m restantes"),
		).toBeTruthy();
		const centers = () =>
			JSON.parse(screen.getByTestId("move-range").textContent ?? "[]");
		expect(centers()).toContainEqual({ x: 350, y: 150 });
		expect(centers()).not.toContainEqual({ x: 450, y: 150 });
		const toggle = screen.getByRole("button", { name: "Contornar obstáculos" });
		fireEvent.click(toggle);
		expect(centers()).toHaveLength(0);
		fireEvent.click(toggle);
		expect(centers()).toContainEqual({ x: 350, y: 150 });
		fireEvent.click(
			await screen.findByRole("button", { name: "Toque no destino" }),
		);
		expect(
			screen.getByText("Rota acima do deslocamento restante"),
		).toBeTruthy();
		expect(screen.getByTestId("move-overflow").textContent).toBe("excede");
		expect(
			screen.getByRole("button", { name: "Confirmar movimento" }),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
		act(() =>
			useVTTStore.setState({
				activeMeasurement: {
					startX: 150,
					startY: 150,
					currentX: 450,
					currentY: 350,
					waypoints: [
						{ x: 150, y: 150 },
						{ x: 150, y: 350 },
						{ x: 450, y: 350 },
					],
					pinned: true,
					distance: 7.5,
					unit: "m",
				},
			}),
		);
		expect(
			screen.getByText("Rota acima do deslocamento restante"),
		).toBeTruthy();
		expect(screen.getByTestId("move-overflow").textContent).toBe("excede");
		expect(
			screen.getByRole<HTMLButtonElement>("button", { name: "Seguir régua" })
				.disabled,
		).toBe(false);
		expect(screen.getByTestId("board-rulers").textContent).toBe("");
		act(() => useCombatStore.setState({ round: 2 }));
		expect(screen.getByText("0 m percorridos · 9 m restantes")).toBeTruthy();
		expect(
			screen.queryByText("Rota acima do deslocamento restante"),
		).toBeNull();
		expect(screen.getByTestId("board-rulers").textContent).toBe("local:7.5");
		expect(centers()).toHaveLength(0);
		act(() => useVTTStore.setState({ activeMeasurement: null }));
		expect(centers()).toContainEqual({ x: 450, y: 150 });
		act(() => useCombatStore.setState({ turnId: null }));
		expect(centers()).toHaveLength(0);
	} finally {
		cleanup();
		useMoveStore.getState().reset();
		useRPGStore.setState({ characters });
	}
});

it("mostra a mira antes de incluir a área no mesmo feed de moldes da mesa", async () => {
	useVTTStore.setState({
		activeTool: "template",
		wallsStatus: "ready",
		activeSceneId: scene.id,
		activeTemplateKind: "line",
		templateSizeCells: 3,
		templateSpellName: "Relâmpago",
		tokens: [token],
	});
	const broadcast = vi.fn();
	const update = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={update}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={broadcast}
		/>,
	);

	fireEvent.click(
		await screen.findByRole("button", { name: "Célula de origem" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Célula de destino" }));
	expect(screen.getByTestId("areas").textContent).toBe("mira");
	expect(broadcast).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Colocar área" }));
	expect(screen.getByTestId("areas").textContent).toBe("confirmada");
	expect(useVTTStore.getState().placedTemplates[0]).toMatchObject({
		kind: "line",
		originX: 150,
		originY: 150,
		targetX: 450,
		targetY: 150,
		spellName: "Relâmpago",
		respectWalls: true,
		sizeCells: 3,
	});
	expect(broadcast).toHaveBeenCalledWith(
		useVTTStore.getState().placedTemplates[0],
		true,
	);
	expect(update).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Célula de origem" }));
	fireEvent.keyDown(window, { key: "Escape" });
	expect(screen.getByTestId("areas").textContent).toBe("confirmada");
	expect(screen.queryByRole("button", { name: "Colocar área" })).toBeNull();
});

it("deixa confirmar um raio fixo assim que o centro é escolhido", async () => {
	useVTTStore.setState({
		activeTool: "template",
		wallsStatus: "ready",
		activeSceneId: scene.id,
		activeTemplateKind: "sphere",
		templateSizeCells: 3,
	});
	const broadcast = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			authorName={null}
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={broadcast}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Célula de origem" }),
	);
	expect(broadcast).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Colocar área" }));
	expect(broadcast).toHaveBeenCalledWith(
		expect.objectContaining({
			kind: "sphere",
			originX: 150,
			targetX: 150,
			sizeCells: 3,
		}),
		true,
	);
});

it("sincroniza o retrato e o anel do turno sem revelar combatentes ocultos", async () => {
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [
			token,
			{ ...token, id: "hidden", name: "Sentinela Secreta", isHidden: true },
		],
	});
	useCombatStore.getState().prepareScene(scene.id);
	useCombatStore.getState().applyLoaded(
		scene.id,
		[
			{ id: "c1", tokenId: "hero", initiative: 16, dex: null, sortKey: 0 },
			{ id: "c2", tokenId: "hidden", initiative: 12, dex: null, sortKey: 1 },
		],
		2,
		"c2",
	);
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	expect(await screen.findByText("Vez do mestre")).toBeTruthy();
	expect(
		screen.queryByRole("button", { name: /Sentinela Secreta/ }),
	).toBeNull();
	expect(screen.getByTestId("turn").textContent).toBe("");
	act(() => useCombatStore.getState().applyRemoteTurn(scene.id, 2, "c1"));
	expect(screen.getByText("Vez de Batedora")).toBeTruthy();
	expect(screen.getByTestId("turn").textContent).toBe("hero");
});

it("não segue o turno de outra ficha sob névoa, mas mantém o turno da própria ficha", async () => {
	const guest = {
		...token,
		id: "guest",
		name: "Visitante",
		characterId: "original",
		hasIndependentSheet: true,
		x: 450,
		controlledBy: ["outro"],
	};
	const reveal = {
		id: "open",
		type: "rect" as const,
		x: 0,
		y: 0,
		width: 800,
		height: 800,
		mode: "reveal" as const,
	};
	const hide = { ...reveal, id: "close", mode: "hide" as const };
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		isGM: false,
		fogPaths: [reveal],
		tokens: [token, guest],
	});
	useCombatStore.getState().prepareScene(scene.id);
	useCombatStore.getState().applyLoaded(
		scene.id,
		[
			{ id: "c1", tokenId: "hero", initiative: 16, dex: null, sortKey: 0 },
			{ id: "c2", tokenId: "guest", initiative: 12, dex: null, sortKey: 1 },
		],
		2,
		"c2",
		"encontro",
	);
	useCombatStore.setState({ panelOpen: true });
	const { focus, cameraRef, frameImmersion } = immersionCamera();
	render(
		<VTTScene3D
			cameraRef={cameraRef}
			frameImmersion={frameImmersion}
			scene={{ ...scene, fogEnabled: true }}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[{ id: "original", userId: "player" }]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	expect(await screen.findByText("Vez de Visitante")).toBeTruthy();
	expect(screen.getByRole("listitem", { name: "Visitante" })).toBeTruthy();
	act(() => useVTTStore.setState({ fogPaths: [reveal, hide] }));
	expect(screen.queryByRole("listitem", { name: "Visitante" })).toBeNull();
	frameImmersion.current?.();
	expect(focus).not.toHaveBeenCalled();
	expect(
		screen.queryByRole("button", { name: /Enquadrar Visitante/ }),
	).toBeNull();
	expect(screen.getAllByText("Vez do mestre")).toHaveLength(2);
	expect(screen.getByTestId("turn").textContent).toBe("");
	act(() =>
		useCombatStore.getState().applyRemoteTurn(scene.id, 2, "c1", "encontro"),
	);
	expect(screen.getByTestId("turn").textContent).toBe("hero");
	expect(
		screen.getByRole("button", { name: "Encerrar meu turno" }),
	).toBeTruthy();
	act(() => useVTTStore.setState({ fogPaths: [reveal] }));
	expect(screen.getByRole("listitem", { name: "Visitante" })).toBeTruthy();
	expect(
		screen.getByRole("button", { name: /Enquadrar Visitante/ }),
	).toBeTruthy();
});

it("abre as ações do personagem controlado sem mover o token e fecha ao trocar de seleção", async () => {
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [
			token,
			{ ...token, id: "visitor", name: "Visitante", controlledBy: [] },
		],
	});
	const update = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={update}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Miniatura da Batedora" }),
	);
	const actions = screen.getByRole("button", { name: "Ações de Batedora" });
	fireEvent.click(actions);
	expect(useVTTStore.getState().activeTokenIdForMenu).toBe("hero");
	expect(actions.getAttribute("aria-expanded")).toBe("true");
	expect(update).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Miniatura visitante" }));
	expect(useVTTStore.getState().activeTokenIdForMenu).toBeNull();
	expect(
		screen.queryByRole("button", { name: "Ações de Visitante" }),
	).toBeNull();
});

it("recebe dano e cura sem recarregar o tabuleiro nem revelar tokens ocultos", async () => {
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [
			{ ...token, hpCurrent: 16, hpMax: 20 },
			{ ...token, id: "hidden", hpCurrent: 18, hpMax: 24, isHidden: true },
		],
	});
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	const vitals = await screen.findByTestId("vitals");
	expect(vitals.textContent).toBe("hero:16/20");
	act(() => useVTTStore.getState().updateToken("hero", { hpCurrent: 11 }));
	expect(vitals.textContent).toBe("hero:11/20");
	act(() => useVTTStore.getState().updateToken("hero", { hpCurrent: 14 }));
	expect(vitals.textContent).toBe("hero:14/20");
});

it("mostra a distância e a porta bloqueada antes de confirmar o movimento por toque", async () => {
	const door = {
		id: "gate",
		kind: "door" as const,
		sceneId: scene.id,
		x1: 300,
		y1: 50,
		x2: 300,
		y2: 250,
	};
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [token],
		walls: [door],
		wallsStatus: "ready",
	});
	const update = vi.fn(async () => true);
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={update}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Miniatura da Batedora" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Prévia no destino" }));
	expect(
		screen.getByText("Parede ou porta fechada bloqueia o movimento."),
	).toBeTruthy();
	expect(screen.getByText("4,5 m")).toBeTruthy();
	expect(update).not.toHaveBeenCalled();
	act(() => useVTTStore.setState({ walls: [{ ...door, isOpen: true }] }));
	fireEvent.click(screen.getByRole("button", { name: "Toque no destino" }));
	expect(update).not.toHaveBeenCalled();
	act(() => useVTTStore.setState({ walls: [door] }));
	expect(
		screen.queryByRole("button", { name: "Confirmar movimento" }),
	).toBeNull();
	act(() => useVTTStore.setState({ walls: [{ ...door, isOpen: true }] }));

	fireEvent.click(screen.getByRole("button", { name: "Confirmar movimento" }));
	expect(update).toHaveBeenCalledExactlyOnceWith(
		"hero",
		expect.objectContaining({ x: 450, y: 150 }),
	);
});

it("revela só o encontro preparado e permite tentar novamente sem rolar a iniciativa em dobro", async () => {
	const sentry = {
		...token,
		id: "sentry",
		name: "Sentinela",
		isHidden: true,
		hasIndependentSheet: true,
	};
	const priest = {
		...token,
		id: "priest",
		name: "Acólita",
		isHidden: true,
		hasIndependentSheet: true,
	};
	const secret = {
		...token,
		id: "unrelated",
		name: "Surpresa do mestre",
		isHidden: true,
		hasIndependentSheet: true,
	};
	useVTTStore.setState({
		isGM: true,
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [token, sentry, priest, secret],
		tokenSheets: {
			[sentry.id]: {
				token_id: sentry.id,
				scene_id: scene.id,
				updated_at: "2026-12-12",
				data: { studioEncounterTokenId: sentry.id },
			},
			[priest.id]: {
				token_id: priest.id,
				scene_id: scene.id,
				updated_at: "2026-12-12",
				data: { inventoryList: [{ id: "priest-weapon" }] },
			},
			[secret.id]: {
				token_id: secret.id,
				scene_id: scene.id,
				updated_at: "2026-12-12",
				data: { studioEncounterTokenId: sentry.id },
			},
		},
		walls: [],
		wallsStatus: "ready",
	});
	let firstPriestAttempt = true;
	const update = vi.fn(async (id: string, patch: Partial<VTTToken>) => {
		if (id === priest.id && firstPriestAttempt) {
			firstPriestAttempt = false;
			return false;
		}
		useVTTStore.getState().updateToken(id, patch);
		return true;
	});
	const addTokens = vi.fn(async (ids: readonly string[]) => {
		useCombatStore.setState(({ combatants }) => ({
			combatants: [
				...combatants,
				...ids.map((id) => ({
					id: `initiative-${id}`,
					tokenId: id,
					initiative: 10,
					dex: null,
					sortKey: 0,
				})),
			],
		}));
		return true;
	});
	useCombatStore.setState({ sceneId: scene.id, status: "ready", addTokens });
	render(
		<VTTScene3D
			scene={scene}
			userId="gm"
			authorName="Mestre"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={update}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);

	fireEvent.click(
		await screen.findByRole("button", { name: "Encontro preparado" }),
	);
	const dialog = within(
		screen.getByRole("dialog", { name: "Encontro preparado" }),
	);
	expect(
		dialog
			.getByRole("checkbox", { name: "Sentinela" })
			.getAttribute("aria-checked"),
	).toBe("true");
	expect(dialog.queryByRole("checkbox", { name: secret.name })).toBeNull();
	fireEvent.click(dialog.getByRole("checkbox", { name: token.name }));
	fireEvent.click(
		dialog.getByRole("button", { name: "Revelar e rolar iniciativa" }),
	);
	expect((await dialog.findByRole("alert")).textContent).toContain(
		"Algumas miniaturas",
	);
	expect(addTokens).toHaveBeenCalledExactlyOnceWith(
		[token.id, sentry.id],
		"roll",
	);
	expect(update.mock.calls.map(([id]) => id)).toEqual([sentry.id, priest.id]);
	expect(
		useVTTStore.getState().tokens.find(({ id }) => id === secret.id)?.isHidden,
	).toBe(true);

	fireEvent.click(
		dialog.getByRole("button", { name: "Revelar e rolar iniciativa" }),
	);
	await waitFor(() =>
		expect(
			screen.queryByRole("dialog", { name: "Encontro preparado" }),
		).toBeNull(),
	);
	expect(addTokens.mock.calls).toEqual([
		[[token.id, sentry.id], "roll"],
		[[priest.id], "roll"],
	]);
	expect(update.mock.calls.map(([id]) => id)).toEqual([
		sentry.id,
		priest.id,
		priest.id,
	]);
	expect(useCombatStore.getState().panelOpen).toBe(true);
});

it("mostra a rota pelo corredor, move pelo mesmo caminho e reverte se falhar ao salvar", async () => {
	const wall = {
		id: "wall",
		sceneId: scene.id,
		kind: "wall" as const,
		x1: 300,
		x2: 300,
		y1: 0,
		y2: 250,
	};
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [token],
		walls: [wall],
		wallsStatus: "ready",
	});
	const update = vi.fn(async () => false);
	const broadcast = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={update}
			onBroadcastMove={broadcast}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Miniatura da Batedora" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Contornar obstáculos" }));
	fireEvent.click(screen.getByRole("button", { name: "Toque no destino" }));
	expect(screen.getByText("9 m")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Confirmar movimento" }));

	expect(update).toHaveBeenCalledExactlyOnceWith(
		"hero",
		expect.objectContaining({ x: 450, y: 150 }),
	);
	const [move] = broadcast.mock.calls[0][0];
	expect(move.path[0]).toEqual({ x: 150, y: 150 });
	expect(move.path.at(-1)).toEqual({ x: 450, y: 150 });
	expect(move.path.some(({ y }: { y: number }) => y === 350)).toBe(true);
	expect(
		await screen.findByText("Não foi possível salvar o movimento."),
	).toBeTruthy();
	expect(useVTTStore.getState().tokens[0]).toMatchObject({ x: 150, y: 150 });
	expect(broadcast).toHaveBeenLastCalledWith([
		{ tokenId: "hero", x: 150, y: 150 },
	]);
});

it("mostra o desvio em uma cena mobiliada e permite voltar ao movimento direto", async () => {
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [token],
		walls: [],
		wallsStatus: "ready",
	});
	const update = vi.fn(async () => true);
	const broadcast = vi.fn();
	render(
		<VTTScene3D
			scene={{
				...scene,
				studioFurniture: [
					{
						kind: "sarcophagus",
						point: { x: 0.3, y: 0.15 },
						size: 0.12,
						angle: 90,
					},
				],
			}}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={update}
			onBroadcastMove={broadcast}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Miniatura da Batedora" }),
	);
	const mode = screen.getByRole("button", { name: "Contornar obstáculos" });
	expect(mode.getAttribute("aria-pressed")).toBe("true");
	fireEvent.click(screen.getByRole("button", { name: "Toque no destino" }));
	expect(screen.queryByText("4,5 m")).toBeNull();
	expect(update).not.toHaveBeenCalled();

	fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
	const resumedMode = screen.getByRole("button", {
		name: "Contornar obstáculos",
	});
	fireEvent.click(resumedMode);
	expect(resumedMode.getAttribute("aria-pressed")).toBe("false");
	fireEvent.click(screen.getByRole("button", { name: "Toque no destino" }));
	expect(screen.getByText("4,5 m")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Confirmar movimento" }));
	const direct = [
		{ x: 150, y: 150 },
		{ x: 450, y: 150 },
	];
	expect(broadcast).toHaveBeenCalledWith([
		{ tokenId: "hero", x: 450, y: 150, path: direct },
	]);
	expect(useVTTStore.getState().tokens[0].travelPath).toEqual(direct);
});

it("oferece um controle para a única porta visível ao alcance do jogador", async () => {
	const door = {
		id: "door",
		kind: "door" as const,
		sceneId: scene.id,
		x1: 180,
		y1: 100,
		x2: 180,
		y2: 200,
		isOpen: false,
	};
	wallSync.toggle.mockClear();
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [token],
		walls: [door],
		wallsStatus: "ready",
	});
	const props = {
		userId: "player",
		authorName: "Batedora",
		avatars: new Map(),
		characterOwners: [],
		onUpdateToken: vi.fn(),
		onBroadcastMove: vi.fn(),
		onBroadcastTemplate: vi.fn(),
	};
	const view = render(<VTTScene3D {...props} scene={scene} />);
	fireEvent.click(screen.getByRole("button", { name: "Abrir porta" }));
	expect(wallSync.toggle).toHaveBeenCalledExactlyOnceWith(door.id, true);
	expect(useVTTStore.getState().selectedTokenIds).toEqual([]);

	act(() => useVTTStore.setState({ walls: [{ ...door, isOpen: true }] }));
	fireEvent.click(screen.getByRole("button", { name: "Fechar porta" }));
	expect(wallSync.toggle).toHaveBeenLastCalledWith(door.id, false);

	act(() =>
		useVTTStore.setState({
			walls: [door, { ...door, id: "other", x1: 250, x2: 250 }],
		}),
	);
	expect(screen.queryByRole("button", { name: "Abrir porta" })).toBeNull();

	act(() => useVTTStore.setState({ walls: [door] }));
	view.rerender(
		<VTTScene3D {...props} scene={{ ...scene, fogEnabled: true }} />,
	);
	expect(screen.queryByRole("button", { name: "Abrir porta" })).toBeNull();
});

it("abre uma janela na vista 3D quando o personagem está ao alcance", async () => {
	const aperture = {
		id: "aperture",
		kind: "window" as const,
		sceneId: scene.id,
		x1: 425,
		y1: 75,
		x2: 425,
		y2: 175,
		isOpen: false,
	};
	wallSync.toggle.mockClear();
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [token],
		walls: [aperture],
		wallsStatus: "ready",
	});
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	const hit = await screen.findByRole("button", { name: "Célula de destino" });
	fireEvent.click(hit);
	expect(
		screen.getByText("Chegue mais perto com o seu personagem para abrir."),
	).toBeTruthy();
	expect(wallSync.toggle).not.toHaveBeenCalled();
	act(() => useVTTStore.getState().updateToken(token.id, { x: 375, y: 125 }));
	fireEvent.click(hit);
	expect(wallSync.toggle).toHaveBeenCalledExactlyOnceWith(aperture.id, true);
});

it("a miniatura avulsa pode mirar e rolar manualmente sem ficha, aguardando as paredes para mostrar a linha", async () => {
	const original = useRPGStore.getState();
	const visitor = {
		...token,
		id: "visitor",
		name: "Visitante",
		x: 450,
		controlledBy: [],
	};
	try {
		useRPGStore.setState({
			campaigns: [{ id: scene.campaignId, system: "dnd5e" }] as never,
		});
		useVTTStore.setState({
			isGM: false,
			activeTool: "select",
			activeSceneId: scene.id,
			selectedTokenIds: [token.id],
			walls: [],
			wallsStatus: "loading",
			tokens: [{ ...token, hpCurrent: 9, hpMax: 9 }, visitor],
		});
		render(
			<VTTScene3D
				scene={scene}
				userId="player"
				authorName="Batedora"
				avatars={new Map()}
				characterOwners={[]}
				onUpdateToken={vi.fn()}
				onBroadcastMove={vi.fn()}
				onBroadcastTemplate={vi.fn()}
			/>,
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Ataques de Batedora" }),
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Escolher no mapa" }),
		);
		const target = screen.getByRole("button", {
			name: /Mirar em Visitante, 4,5 m, Aguardando paredes/,
		});
		fireEvent.focus(target);
		expect(screen.getByTestId("attack-aim").textContent).toBe("");
		fireEvent.click(target);
		await screen.findByText("Aguardando paredes para conferir a mira.");
		act(() => useVTTStore.setState({ wallsStatus: "error" }));
		expect(
			screen.getByText("Não foi possível conferir as paredes."),
		).toBeTruthy();
		expect(screen.getByTestId("attack-aim").textContent).toBe("");
		act(() => useVTTStore.setState({ wallsStatus: "ready" }));
		expect(screen.getByTestId("attack-aim").textContent).toBe(
			"hero:visitor:false",
		);
		expect(
			screen.getByRole("button", { name: "Usar dado físico" }),
		).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Bônus de ataque"), {
			target: { value: "3" },
		});
		const random = vi.spyOn(Math, "random").mockReturnValue(0.99);
		try {
			fireEvent.click(
				screen.getByRole("button", { name: "Rolar ataque manual" }),
			);
			await screen.findByText("Ataque manual: 23");
		} finally {
			random.mockRestore();
		}
		expect(useRPGStore.getState().characters).toBe(original.characters);
		expect(useVTTStore.getState().tokens[0].hpCurrent).toBe(9);
	} finally {
		useRPGStore.setState(original, true);
	}
});

function equipScout() {
	const actor = { ...token, characterId: "scout-sheet" };
	const visitor = {
		...token,
		id: "visitor",
		name: "Visitante",
		x: 450,
		controlledBy: ["outro"],
	};
	const sheet = {
		...characterDefaults,
		id: "scout-sheet",
		createdAt: 0,
		characterName: "Batedora",
		system: "dnd2024" as const,
		speed: 30,
		speedUnit: "ft" as const,
		inventoryList: [
			{
				id: "link",
				name: "Arco de vidro",
				campaignItemId: "arc",
				location: "equipped" as const,
				quantity: 1,
				weightLbs: 1,
				slot: "mainHand" as const,
			},
		],
	};
	const item = {
		...itemDefaults,
		id: "arc",
		createdAt: 0,
		worldId: "w",
		publicationScope: "restricted" as const,
		visibility: "public" as const,
		campaignIds: [scene.campaignId],
		name: "Arco de vidro",
		type: "Arma",
		weapon: {
			damageDice: "1d6",
			damageType: "piercing" as const,
			ability: "dexterity" as const,
			weaponCategory: "simple" as const,
			range: "3/6 m",
			properties: [],
			customProperties: [],
			extraDamage: [],
		},
	};
	useRPGStore.setState({
		characters: [sheet],
		items: [item],
		activeCampaignId: scene.campaignId,
		campaigns: [
			{ id: scene.campaignId, name: "Mesa", worldId: "w", myRole: "viewer" },
		] as never,
	});
	const reveal = {
		id: "open",
		type: "rect" as const,
		x: 0,
		y: 0,
		width: 800,
		height: 800,
		mode: "reveal" as const,
	};
	const hide = { ...reveal, id: "close", mode: "hide" as const, x: 420 };
	return { actor, visitor, item, reveal, hide };
}

it("atualiza a mira do jogador com o equipamento, o desnível e a névoa sem rolar nem trocar de personagem", async () => {
	const original = useRPGStore.getState();
	const { actor, visitor, item, reveal, hide } = equipScout();
	try {
		useVTTStore.setState({
			isGM: false,
			activeTool: "select",
			activeSceneId: scene.id,
			selectedTokenIds: [actor.id],
			walls: [],
			wallsStatus: "ready",
			fogPaths: [reveal],
			tokens: [
				actor,
				visitor,
				{ ...visitor, id: "secret", isHidden: true },
				{ ...visitor, id: "gm", layer: "gm" },
				{ ...visitor, id: "prop", layer: "map" },
			],
		});
		render(
			<VTTScene3D
				scene={{ ...scene, fogEnabled: true }}
				userId="player"
				authorName="Batedora"
				avatars={new Map()}
				characterOwners={[]}
				onUpdateToken={vi.fn()}
				onBroadcastMove={vi.fn()}
				onBroadcastTemplate={vi.fn()}
			/>,
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Ataques de Batedora" }),
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Escolher no mapa" }),
		);
		const marks = () =>
			JSON.parse(screen.getByTestId("aim-markers").textContent ?? "{}");
		expect(marks()).toEqual({ visitor: "long" });
		act(() => useVTTStore.getState().updateToken("visitor", { elevation: 6 }));
		expect(marks()).toEqual({ visitor: "outside" });
		act(() =>
			useRPGStore.setState({
				items: [{ ...item, weapon: { ...item.weapon, range: "9 m" } }],
			}),
		);
		expect(marks()).toEqual({ visitor: "normal" });
		const candidate = screen.getByRole("button", {
			name: /Mirar em Visitante/,
		});
		fireEvent.focus(candidate);
		expect(screen.getByTestId("attack-aim").textContent).toBe(
			"hero:visitor:false",
		);
		fireEvent.blur(candidate);
		expect(screen.getByTestId("attack-aim").textContent).toBe("");
		fireEvent.pointerEnter(candidate, { pointerType: "mouse" });
		act(() => useVTTStore.setState({ fogPaths: [reveal, hide] }));
		expect(marks()).toEqual({});
		expect(screen.getByTestId("attack-aim").textContent).toBe("");
		expect(screen.getByText("Nenhum alvo visível.")).toBeTruthy();
		expect(
			screen.queryByRole("button", { name: /Mirar em Visitante/ }),
		).toBeNull();
		act(() => useVTTStore.setState({ fogPaths: [reveal] }));
		const button = screen.getByRole("button", {
			name: "Mirar em Visitante, 7,5 m, Em alcance",
		});
		fireEvent.click(button);
		await screen.findByText("7,5 m com desnível");
		act(() => useVTTStore.setState({ fogPaths: [reveal, hide] }));
		expect(screen.getByTestId("attack-aim").textContent).toBe("");
		expect(
			screen
				.getByRole("button", { name: "Rolar acerto de Arco de vidro" })
				.hasAttribute("disabled"),
		).toBe(true);
		expect(useVTTStore.getState().selectedTokenIds).toEqual([actor.id]);
		expect(useVTTStore.getState().attackFeedback).toBeFalsy();
	} finally {
		useRPGStore.setState(original, true);
	}
});

describe("aproximação no turno do jogador", () => {
	beforeEach(() => {
		const characterState = useRPGStore.getState();
		const moves = useMoveStore.getState();
		return () => {
			cleanup();
			useMoveStore.setState(moves, true);
			useRPGStore.setState(characterState, true);
		};
	});

	const preview = () =>
		JSON.parse(screen.getByTestId("move-preview").textContent ?? "null");
	const reviewButton = "Ver caminho para Arco de vidro";

	async function previewApproach() {
		const { actor, visitor, reveal, hide } = equipScout();
		const door = {
			id: "gate",
			sceneId: scene.id,
			kind: "door" as const,
			x1: 300,
			y1: 0,
			x2: 300,
			y2: 1000,
			isOpen: true,
		};
		useVTTStore.setState({
			isGM: false,
			activeTool: "select",
			activeSceneId: scene.id,
			selectedTokenIds: [actor.id],
			tokens: [actor, { ...visitor, x: 550 }],
			walls: [door],
			wallsStatus: "ready",
			fogPaths: [reveal],
		});
		useCombatStore.setState({
			sceneId: scene.id,
			combatId: "encontro",
			round: 1,
			turnId: "vez",
			status: "ready",
			combatants: [
				{ id: "vez", tokenId: actor.id, initiative: 12, dex: 10, sortKey: 0 },
			],
		});
		useMoveStore.setState({ status: "ready", moves: [] });
		let save = (_ok: boolean) => {};
		const update = vi.fn(
			() =>
				new Promise<boolean>((resolve) => {
					save = resolve;
				}),
		);
		const broadcast = vi.fn();
		render(
			<VTTScene3D
				scene={{ ...scene, fogEnabled: true }}
				userId="player"
				authorName="Batedora"
				avatars={new Map()}
				characterOwners={[]}
				onUpdateToken={update}
				onBroadcastMove={broadcast}
				onBroadcastTemplate={vi.fn()}
			/>,
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Ataques de Batedora" }),
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Escolher no mapa" }),
		);
		fireEvent.click(screen.getByRole("button", { name: /Mirar em Visitante/ }));
		fireEvent.click(await screen.findByRole("button", { name: reviewButton }));
		const controls = within(await screen.findByLabelText("Aproximação"));
		expect(preview()).toMatchObject({
			from: { x: 150, y: 150 },
			to: { x: 350, y: 150 },
			blocked: false,
		});
		expect(update).not.toHaveBeenCalled();
		expect(broadcast).not.toHaveBeenCalled();
		expect(useVTTStore.getState().attackFeedback).toBeFalsy();
		return {
			controls,
			update,
			broadcast,
			complete: (ok: boolean) => save(ok),
			door,
			reveal,
			hide,
		};
	}

	it("envia a rota exibida uma vez e volta ao mesmo alvo após salvar, sem rolar", async () => {
		const { controls, update, broadcast, complete } = await previewApproach();
		const path = preview().path;
		expect(path[0]).toEqual({ x: 150, y: 150 });
		expect(path.at(-1)).toEqual({ x: 350, y: 150 });
		const advance = controls.getByRole("button", { name: "Avançar" });
		fireEvent.click(advance);
		fireEvent.click(advance);
		expect(update).toHaveBeenCalledExactlyOnceWith(
			token.id,
			expect.objectContaining({ x: 350, y: 150 }),
		);
		expect(broadcast).toHaveBeenCalledExactlyOnceWith([
			{ tokenId: token.id, x: 350, y: 150, path },
		]);
		expect(
			screen.queryByRole("button", { name: "Rolar acerto de Arco de vidro" }),
		).toBeNull();
		await act(async () => complete(true));
		expect(await screen.findByText("3 m no plano")).toBeTruthy();
		expect(screen.getByTestId("attack-aim").textContent).toBe(
			"hero:visitor:false",
		);
		expect(useVTTStore.getState().selectedTokenIds).toEqual([token.id]);
		expect(useVTTStore.getState().attackFeedback).toBeFalsy();
		expect(useRollStore.getState().entries).toHaveLength(0);
		expect(preview()).toBeNull();
		expect(screen.queryByRole("button", { name: reviewButton })).toBeNull();
	});

	it("explica a falta de movimento sem impedir uma rolagem manual", async () => {
		const { controls, update, broadcast } = await previewApproach();
		act(() =>
			useMoveStore.setState({
				moves: [
					{
						id: "before",
						sceneId: scene.id,
						tokenId: token.id,
						tokenName: token.name,
						from: { x: 100, y: 150 },
						to: { x: 150, y: 150 },
						distance: 9,
						unit: "m",
						combatId: useCombatStore.getState().combatId,
						round: 1,
						kind: "move",
						authorId: "player",
						authorName: "Batedora",
						createdAt: new Date().toISOString(),
					},
				],
			}),
		);
		expect(preview()).toBeNull();
		fireEvent.click(controls.getByRole("button", { name: "Voltar" }));
		expect(
			await screen.findByText(
				"Sem caminho visível até o alcance normal neste turno.",
			),
		).toBeTruthy();
		expect(screen.queryByRole("button", { name: reviewButton })).toBeNull();
		expect(
			screen.getByRole<HTMLButtonElement>("button", {
				name: "Rolar acerto de Arco de vidro",
			}).disabled,
		).toBe(false);
		expect(update).not.toHaveBeenCalled();
		expect(broadcast).not.toHaveBeenCalled();
	});

	it("exige a revisão da rota se o alvo se mover antes da confirmação", async () => {
		const { controls, update, broadcast, complete } = await previewApproach();
		act(() => useVTTStore.getState().updateToken("visitor", { x: 650 }));
		expect(preview()?.to).toEqual({ x: 450, y: 150 });
		expect(controls.queryByRole("button", { name: "Avançar" })).toBeNull();
		fireEvent.click(controls.getByRole("button", { name: "Rever rota" }));
		expect(update).not.toHaveBeenCalled();
		expect(broadcast).not.toHaveBeenCalled();
		fireEvent.click(controls.getByRole("button", { name: "Avançar" }));
		expect(update).toHaveBeenCalledExactlyOnceWith(
			token.id,
			expect.objectContaining({ x: 450, y: 150 }),
		);
		await act(async () => complete(true));
	});

	it("devolve a miniatura ao ponto inicial se a mesa rejeitar o movimento", async () => {
		const { controls, update, broadcast, complete } = await previewApproach();
		fireEvent.click(controls.getByRole("button", { name: "Avançar" }));
		expect(update).toHaveBeenCalledTimes(1);
		await act(async () => complete(false));
		expect(controls.getByText("O movimento não foi salvo.")).toBeTruthy();
		expect(useVTTStore.getState().tokens[0]).toMatchObject({
			id: token.id,
			x: 150,
			y: 150,
		});
		expect(broadcast).toHaveBeenLastCalledWith([
			{ tokenId: token.id, x: 150, y: 150 },
		]);
		expect(useRollStore.getState().entries).toHaveLength(0);
	});

	it.each(["Voltar", "Escape"])(
		"descarta a rota por %s e conserva a seleção",
		async (method) => {
			const { controls, update, broadcast } = await previewApproach();
			if (method === "Voltar")
				fireEvent.click(controls.getByRole("button", { name: method }));
			else fireEvent.keyDown(window, { key: "Escape" });
			expect(
				await screen.findByRole("button", { name: reviewButton }),
			).toBeTruthy();
			expect(preview()).toBeNull();
			expect(useVTTStore.getState().selectedTokenIds).toEqual([token.id]);
			expect(update).not.toHaveBeenCalled();
			expect(broadcast).not.toHaveBeenCalled();
		},
	);

	it.each([
		"fim do turno",
		"porta fechada",
		"alvo removido",
		"alvo na névoa",
	] as const)("invalida o trajeto antes do avanço por %s", async (change) => {
		const { controls, update, broadcast, door, reveal, hide } =
			await previewApproach();
		const advance = controls.getByRole("button", { name: "Avançar" });
		act(() => {
			switch (change) {
				case "fim do turno":
					useCombatStore.setState({ turnId: null });
					break;
				case "porta fechada":
					useVTTStore.setState({ walls: [{ ...door, isOpen: false }] });
					break;
				case "alvo removido":
					useVTTStore.setState(({ tokens }) => ({
						tokens: tokens.filter(({ id }) => id !== "visitor"),
					}));
					break;
				case "alvo na névoa":
					useVTTStore.setState({ fogPaths: [reveal, hide] });
					break;
			}
		});
		expect(preview()).toBeNull();
		const button = screen.queryByRole<HTMLButtonElement>("button", {
			name: "Avançar",
		});
		expect(button === null || button.disabled).toBe(true);
		fireEvent.click(advance);
		expect(update).not.toHaveBeenCalled();
		expect(broadcast).not.toHaveBeenCalled();
	});
});

it("liga atacante e alvo no tabuleiro e atualiza a mira quando a porta abre", async () => {
	const door = {
		id: "gate",
		kind: "door" as const,
		sceneId: scene.id,
		x1: 300,
		y1: 50,
		x2: 300,
		y2: 250,
	};
	const attacker = { ...token, characterId: "scout-sheet" };
	const visitor = { ...token, id: "visitor", name: "Visitante", x: 450 };
	const focusTokens = vi.fn();
	const cameraRef = {
		current: {
			focusTokens,
			focusRegion: vi.fn(),
			focus: vi.fn(),
			pointOnScreen: vi.fn(() => false),
			center: vi.fn(),
			zoomBy: vi.fn(),
			reframe: vi.fn(),
		} satisfies StudioCameraControls,
	};
	const characters = useRPGStore.getState().characters;
	useRPGStore.setState({
		characters: [
			{
				...characterDefaults,
				id: "scout-sheet",
				createdAt: 0,
				characterName: "Batedora",
				system: "dnd5e",
				spellAttackBonus: 5,
				inventoryList: [],
			},
		],
	});
	try {
		useVTTStore.setState({
			isGM: true,
			activeTool: "select",
			activeSceneId: scene.id,
			selectedTokenIds: [attacker.id],
			tokens: [attacker, visitor],
			walls: [door],
			wallsStatus: "ready",
		});
		render(
			<VTTScene3D
				scene={scene}
				cameraRef={cameraRef}
				userId="player"
				authorName="Batedora"
				avatars={new Map()}
				characterOwners={[]}
				onUpdateToken={vi.fn()}
				onBroadcastMove={vi.fn()}
				onBroadcastTemplate={vi.fn()}
			/>,
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Ataques de Batedora" }),
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Escolher no mapa" }),
		);
		const marks = () =>
			JSON.parse(screen.getByTestId("aim-markers").textContent ?? "{}");
		expect(marks()).toEqual({ visitor: "blocked" });
		expect(
			screen.getByRole("button", {
				name: "Mirar em Visitante, 4,5 m, Bloqueado",
			}),
		).toBeTruthy();
		act(() => useVTTStore.setState({ walls: [{ ...door, isOpen: true }] }));
		expect(marks()).toEqual({ visitor: "unknown" });
		act(() => useVTTStore.setState({ walls: [door] }));
		fireEvent.click(
			screen.getByRole("button", { name: "Miniatura visitante" }),
		);

		fireEvent.click(
			await screen.findByRole("button", { name: "Enquadrar combate" }),
		);
		expect(marks()).toEqual({});
		expect(focusTokens).toHaveBeenCalledExactlyOnceWith(
			attacker.id,
			visitor.id,
		);
		const obstruction = "Uma barreira fechada cruza a mira no plano.";
		expect(await screen.findByText(obstruction)).toBeTruthy();
		expect(screen.getByTestId("attack-aim").textContent).toBe(
			"hero:visitor:true",
		);
		expect(
			screen
				.getByRole("button", { name: "Ataque de magia +5" })
				.hasAttribute("disabled"),
		).toBe(false);

		// Depois de cada jogada a lista de ataques volta por um toque.
		const roll = (name: string) => {
			const list = screen.queryByRole("button", { name: "Ataques" });
			if (list) fireEvent.click(list);
			fireEvent.click(screen.getByRole("button", { name }));
		};
		const rollSpell = () => roll("Ataque de magia +5");
		const rng = vi.spyOn(Math, "random").mockReturnValue(0.99);
		try {
			rollSpell();
			expect(screen.getByTestId("attack-feedback").textContent).toBe("");

			act(() => useVTTStore.setState({ walls: [{ ...door, isOpen: true }] }));
			rollSpell();
			expect(screen.getByTestId("attack-feedback").textContent).toBe(
				"visitor:critical",
			);
			roll("Ataque de magia à distância +5");
			expect(
				screen.getByTestId("attack-feedback").getAttribute("data-projectile"),
			).toBe("spell");

			rng.mockReturnValue(0);
			rollSpell();
			expect(screen.getByTestId("attack-feedback").textContent).toBe(
				"visitor:miss",
			);
			act(() => {
				const { characters: sheets } = useRPGStore.getState();
				useRPGStore.setState({
					characters: [
						...sheets,
						{
							...characterDefaults,
							id: "visitor-sheet",
							createdAt: 0,
							characterName: "Visitante",
							system: "dnd5e",
							inventoryList: [],
						},
					],
				});
				useVTTStore
					.getState()
					.updateToken(visitor.id, { characterId: "visitor-sheet" });
			});
			rng.mockReturnValue(0.65);
			rollSpell();
			expect(screen.getByTestId("attack-feedback").textContent).toBe(
				"visitor:hit",
			);
		} finally {
			rng.mockRestore();
		}
		expect(screen.queryByText(obstruction)).toBeNull();
		expect(screen.getByTestId("attack-aim").textContent).toBe(
			"hero:visitor:false",
		);

		fireEvent.click(screen.getByRole("button", { name: "Ataques" }));
		expect(screen.getByText("4,5 m no plano")).toBeTruthy();
		act(() =>
			useVTTStore
				.getState()
				.updateToken(visitor.id, { sizeCells: 3, elevation: 4 }),
		);
		expect(screen.getByText("5 m com desnível")).toBeTruthy();

		act(() => useVTTStore.setState({ tokens: [attacker] }));
		expect(screen.getByTestId("attack-aim").textContent).toBe("");
		expect(screen.getByTestId("attack-feedback").textContent).toBe("");
	} finally {
		cleanup();
		useRPGStore.setState({ characters });
	}
});

it("mostra condições e altura do token visível e mantém as ações restritas ao controlador", async () => {
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [
			token,
			{
				...token,
				id: "visitor",
				name: "Visitante",
				controlledBy: [],
				conditions: ["atordoado"],
				elevation: 3,
			},
		],
	});
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Miniatura visitante" }),
	);
	expect(screen.getByText("Atordoado")).toBeTruthy();
	expect(screen.getByText("3 m de altura")).toBeTruthy();
	expect(
		screen.queryByRole("button", { name: "Ações de Visitante" }),
	).toBeNull();
	act(() =>
		useVTTStore
			.getState()
			.updateToken("visitor", { conditions: ["chamas"], elevation: 0 }),
	);
	expect(screen.getByText("Em Chamas")).toBeTruthy();
	expect(screen.queryByText("3 m de altura")).toBeNull();
});

it("reflete o acendimento e a remoção de luzes na mesma vista 3D", async () => {
	const torch: VTTLightSource = {
		id: "torch",
		sceneId: scene.id,
		shape: "circle",
		x: 100,
		y: 100,
		radius: 200,
		source: "torch",
		level: "bright",
	};
	useVTTStore.setState({ activeSceneId: scene.id, lightZones: [torch] });
	render(
		<VTTScene3D
			scene={{ ...scene, lightLevel: "dark" }}
			userId="player"
			authorName={null}
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	const light = await screen.findByTestId("campaign-lights");
	expect(light.textContent).toBe("dark:torch=bright");
	act(() =>
		useVTTStore.setState({ lightZones: [{ ...torch, level: "dark" }] }),
	);
	expect(light.textContent).toBe("dark:torch=dark");
	act(() => useVTTStore.setState({ lightZones: [] }));
	expect(light.textContent).toBe("dark:");
});

it("oferece a arandela autorizada somente ao personagem ao alcance e com visão", async () => {
	const sconce: VTTLightSource = {
		id: "sconce",
		sceneId: scene.id,
		shape: "circle",
		x: 250,
		y: 150,
		radius: 200,
		source: "sconce",
		level: "dark",
		playerToggle: true,
	};
	const decorative = { ...sconce, id: "decorative", playerToggle: undefined };
	lightSync.setPlayer.mockClear();
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		tokens: [token],
		lightZones: [sconce, decorative],
		walls: [],
		wallsStatus: "ready",
	});
	const props = {
		userId: "player",
		authorName: "Batedora",
		avatars: new Map(),
		characterOwners: [],
		onUpdateToken: vi.fn(),
		onBroadcastMove: vi.fn(),
		onBroadcastTemplate: vi.fn(),
	};
	const view = render(<VTTScene3D {...props} scene={scene} />);
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Acender arandela" }));
	});
	expect(lightSync.setPlayer).toHaveBeenCalledExactlyOnceWith(
		scene.id,
		sconce.id,
		token.id,
		true,
	);
	expect(
		screen.getByRole("button", { name: "Acender arandela" }),
	).toBeDefined();

	act(() =>
		useVTTStore.setState({
			lightZones: [{ ...sconce, level: "dim" }, decorative],
		}),
	);
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Apagar arandela" }));
	});
	expect(lightSync.setPlayer).toHaveBeenLastCalledWith(
		scene.id,
		sconce.id,
		token.id,
		false,
	);

	act(() => useVTTStore.setState({ tokens: [{ ...token, x: 50 }] }));
	expect(screen.queryByRole("button", { name: "Apagar arandela" })).toBeNull();
	act(() =>
		useVTTStore.setState({
			tokens: [token],
			walls: [
				{
					id: "wall",
					sceneId: scene.id,
					kind: "wall",
					x1: 180,
					x2: 180,
					y1: 120,
					y2: 200,
					isOpen: false,
				},
			],
		}),
	);
	expect(screen.queryByRole("button", { name: "Apagar arandela" })).toBeNull();
	act(() => useVTTStore.setState({ walls: [] }));
	view.rerender(
		<VTTScene3D {...props} scene={{ ...scene, fogEnabled: true }} />,
	);
	expect(screen.queryByRole("button", { name: "Apagar arandela" })).toBeNull();
});

it("marca a arandela na parede e só grava depois de confirmar", async () => {
	lightSync.create.mockResolvedValue("saved-sconce");
	useVTTStore.setState({
		activeTool: "light",
		activeSceneId: scene.id,
		isGM: true,
		lightDrawShape: "sconce",
		lightZonesStatus: "ready",
		wallsStatus: "ready",
		walls: [
			{ id: "wall", sceneId: scene.id, x1: 400, y1: 50, x2: 400, y2: 350 },
		],
	});
	render(
		<VTTScene3D
			scene={scene}
			userId="gm"
			authorName="Mestre"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Célula de origem" }),
	);
	expect(
		screen.getByText("Coloque a arandela perto de uma parede."),
	).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Célula de destino" }));
	expect(lightSync.create).not.toHaveBeenCalled();
	expect(screen.getByTestId("areas").textContent).toContain("mira");
	fireEvent.click(screen.getByRole("button", { name: "Aumentar alcance" }));
	expect(screen.getByText("Arandela · 5 casas")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Colocar luz" }));
	await act(async () => {});
	expect(lightSync.create).toHaveBeenCalledExactlyOnceWith(
		{
			shape: "circle",
			source: "sconce",
			x: 414,
			y: 125,
			radius: 500,
			mountAngle: -0,
		},
		"bright",
	);
	expect(useVTTStore.getState().selectedLightZoneId).toBe("saved-sconce");
});

it("publica pings da vista 3D e só destaca miniaturas visíveis", async () => {
	useVTTStore.setState({
		activeTool: "ping",
		activeSceneId: scene.id,
		pingKind: "highlight",
		isGM: true,
		tokens: [token, { ...token, id: "visitor", isHidden: true }],
	});
	const broadcast = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			userId="gm"
			authorName="Ana"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
			onBroadcastPing={broadcast}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Miniatura visitante" }),
	);
	expect(broadcast).not.toHaveBeenCalled();
	fireEvent.click(
		screen.getByRole("button", { name: "Miniatura da Batedora" }),
	);
	expect(broadcast).toHaveBeenCalledWith(
		expect.objectContaining({
			kind: "highlight",
			tokenId: "hero",
			x: 150,
			y: 150,
		}),
	);
	expect(screen.getByTestId("pings").textContent).toBe("highlight");
	expect(useVTTStore.getState().selectedTokenIds).toEqual([]);
});

it("deixa um jogador pedir passagem no tabuleiro sem publicar outra cena", async () => {
	useVTTStore.setState({
		activeTool: "ping",
		activeSceneId: scene.id,
		pingKind: "passage",
		isGM: false,
		tokens: [token],
	});
	const broadcast = vi.fn();
	const activate = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Ana"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
			onBroadcastPing={broadcast}
			onActivateScene={activate}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Célula de destino" }),
	);
	expect(broadcast).toHaveBeenCalledWith(
		expect.objectContaining({ kind: "passage", x: 425, y: 125 }),
	);
	expect(activate).not.toHaveBeenCalled();
	expect(screen.queryByRole("button", { name: "Passagens" })).toBeNull();
});

it("fixa a medição arrastada em 3D, publica mudanças e desenha réguas de outros jogadores", async () => {
	useVTTStore.setState({
		activeTool: "ruler",
		activeSceneId: scene.id,
		scenes: [scene],
		diagonalRule: "chebyshev",
	});
	const broadcast = vi.fn();
	const updateToken = vi.fn();
	render(
		<>
			<VTTRulerControls in3D />
			<VTTScene3D
				scene={scene}
				userId="player"
				authorName="Batedora"
				avatars={new Map()}
				characterOwners={[]}
				onUpdateToken={updateToken}
				onBroadcastMove={vi.fn()}
				onBroadcastTemplate={vi.fn()}
				onBroadcastRuler={broadcast}
			/>
		</>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Arrastar régua" }),
	);
	expect(useVTTStore.getState().activeMeasurement).toMatchObject({
		distance: 4.5,
		waypoints: [
			{ x: 150, y: 150 },
			{ x: 450, y: 250 },
		],
		pinned: false,
	});
	fireEvent.click(screen.getByRole("button", { name: "Fixar régua" }));
	const pinned = useVTTStore.getState().activeMeasurement;
	expect(pinned?.pinned).toBe(true);
	expect(broadcast).toHaveBeenLastCalledWith(pinned);
	if (!pinned) throw new Error("A régua não foi fixada.");

	act(() =>
		useVTTStore.getState().setRemoteMeasurement("ana", {
			...pinned,
			userName: "Ana",
		}),
	);
	expect(screen.getByTestId("board-rulers").textContent).toBe(
		"Ana:4.5,local:4.5",
	);

	fireEvent.click(screen.getByRole("button", { name: "Fechar régua" }));
	expect(screen.getByTestId("board-rulers").textContent).toBe(
		"Ana:4.5,local:4.5",
	);
	act(() => useVTTStore.getState().setActiveMeasurement(null));
	expect(broadcast).toHaveBeenLastCalledWith(null);
	expect(screen.getByTestId("board-rulers").textContent).toBe("Ana:4.5");
	expect(updateToken).not.toHaveBeenCalled();
});

it("percorre a régua com um único movimento e recupera a rota se o salvamento falhar", async () => {
	const path = [
		{ x: 150, y: 150 },
		{ x: 150, y: 350 },
		{ x: 450, y: 350 },
	];
	const measurement = {
		startX: 150,
		startY: 150,
		currentX: 450,
		currentY: 350,
		waypoints: path,
		pinned: true,
		distance: 7.5,
		unit: "m",
	};
	const door = {
		id: "gate",
		sceneId: scene.id,
		kind: "door" as const,
		x1: 300,
		y1: 300,
		x2: 300,
		y2: 425,
	};
	useVTTStore.setState({
		activeTool: "select",
		activeSceneId: scene.id,
		scenes: [scene],
		tokens: [token],
		selectedTokenIds: [token.id],
		walls: [door],
		wallsStatus: "ready",
		activeMeasurement: measurement,
	});
	const update = vi
		.fn()
		.mockResolvedValueOnce(false)
		.mockResolvedValueOnce(true);
	const broadcast = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			userId="player"
			authorName="Batedora"
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={update}
			onBroadcastMove={broadcast}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	const follow = await screen.findByRole<HTMLButtonElement>("button", {
		name: "Seguir régua",
	});
	expect(follow.disabled).toBe(true);
	expect(
		screen.getByText("Parede ou porta fechada bloqueia o trecho 2."),
	).toBeTruthy();
	act(() => useVTTStore.setState({ walls: [{ ...door, isOpen: true }] }));
	fireEvent.click(follow);
	expect(update).toHaveBeenCalledExactlyOnceWith("hero", {
		x: 450,
		y: 350,
		rotation: 90,
	});
	expect(broadcast).toHaveBeenNthCalledWith(1, [
		{ tokenId: "hero", x: 450, y: 350, path },
	]);
	await waitFor(() =>
		expect(broadcast).toHaveBeenNthCalledWith(2, [
			{ tokenId: "hero", x: 150, y: 150 },
		]),
	);
	expect(useVTTStore.getState().activeMeasurement).toBe(measurement);
	expect(useVTTStore.getState().tokens[0]).toMatchObject({ x: 150, y: 150 });

	fireEvent.click(screen.getByRole("button", { name: "Seguir régua" }));
	await waitFor(() =>
		expect(useVTTStore.getState().activeMeasurement).toBeNull(),
	);
	expect(useVTTStore.getState().tokens[0]).toMatchObject({
		x: 450,
		y: 350,
		travelPath: path,
	});
	expect(update).toHaveBeenCalledTimes(2);
});

it("prévia em mapa sem névoa oculta a camada do mestre e desativa o movimento", async () => {
	useCombatStore.setState({
		sceneId: scene.id,
		status: "ready",
		panelOpen: true,
	});
	const hidden = { ...token, id: "secret", layer: "gm" as const };
	useVTTStore.setState({
		isGM: true,
		activeSceneId: scene.id,
		activeTool: "select",
		tokens: [token, hidden],
		selectedTokenIds: [token.id],
		wallsStatus: "ready",
	});
	const update = vi.fn().mockResolvedValue(true);
	const broadcast = vi.fn();
	const props = {
		scene: { ...scene, isActive: false },
		authorName: "Mestre",
		userId: "gm",
		avatars: new Map<string, string>(),
		characterOwners: [],
		onUpdateToken: update,
		onBroadcastMove: broadcast,
		onBroadcastTemplate: vi.fn(),
	};
	const { rerender } = render(<VTTScene3D {...props} previewPlayer />);
	expect((await screen.findByTestId("vitals")).textContent).toBe("hero");
	expect(screen.queryByTestId("combat-panel")).toBeNull();
	fireEvent.click(screen.getByRole("button", { name: "Célula de destino" }));
	expect(update).not.toHaveBeenCalled();
	expect(broadcast).not.toHaveBeenCalled();
	expect(useVTTStore.getState().selectedTokenIds).toEqual([token.id]);
	rerender(<VTTScene3D {...props} />);
	expect(screen.getByTestId("combat-panel")).toBeTruthy();
	expect(screen.getByTestId("vitals").textContent).toBe("hero,secret");
	fireEvent.click(screen.getByRole("button", { name: "Célula de destino" }));
	expect(update).toHaveBeenCalledTimes(1);
});

it.each(["clone", "ordem"] as const)(
	"confirma o dano do histórico e permite desfazer no token de %s",
	async (kind) => {
		const characters = useRPGStore.getState().characters;
		try {
			useRPGStore.setState({
				characters: [
					{
						...characterDefaults,
						id: "batedora-sheet",
						createdAt: 0,
						characterName: "Batedora",
						system: kind === "clone" ? "dnd5e" : "ordem",
						health: 42,
						healthMax: 60,
						tempHealth: 11,
					},
				],
			});
			const clone: VTTToken = {
				...token,
				characterId: "batedora-sheet",
				hasIndependentSheet: kind === "clone",
				hpCurrent: 20,
				hpMax: 24,
				tempHp: 4,
			};
			useVTTStore.setState({
				isGM: true,
				activeSceneId: scene.id,
				activeTool: "select",
				tokens: [clone],
				selectedTokenIds: [clone.id],
			});
			const entry: TableFeedEntry = {
				id: "roll-1",
				campaignId: scene.campaignId,
				sceneId: scene.id,
				sessionId: "turno",
				authorId: "other",
				characterId: null,
				kind: "roll",
				formula: "1d12+1",
				label: "Espada · Dano",
				message: null,
				isSecret: false,
				createdAt: "2026-12-11T10:00:00Z",
			};
			useRollStore.setState({
				status: "ready",
				sessionId: entry.sessionId,
				entries: [entry],
				results: {
					[entry.id]: {
						rollId: entry.id,
						total: 9,
						details: {
							formula: "1d12+1",
							count: 1,
							faces: 12,
							modifier: 1,
							rolls: [8],
						},
					},
				},
			});

			const update = vi.fn(async (id: string, patch: Partial<VTTToken>) => {
				useVTTStore.getState().updateToken(id, patch);
				return true;
			});
			render(
				<VTTScene3D
					scene={scene}
					userId="gm"
					authorName="Mestre"
					avatars={new Map()}
					characterOwners={[]}
					onUpdateToken={update}
					onBroadcastMove={vi.fn()}
					onBroadcastTemplate={vi.fn()}
				/>,
			);
			fireEvent.click(
				await screen.findByRole("button", { name: "Ajustar PV de Batedora" }),
			);
			const pick = () => {
				fireEvent.click(
					screen.getByRole("button", { name: "Dano do histórico" }),
				);
				fireEvent.click(
					screen.getByRole("button", { name: "Espada · Dano, 9 pontos" }),
				);
			};
			const applyDamage = () =>
				fireEvent.click(
					screen.getByRole("button", { name: "Aplicar 9 de dano" }),
				);
			pick();
			expect(update).not.toHaveBeenCalled();
			act(() => useRollStore.setState({ sessionId: "outra sessão" }));
			applyDamage();
			expect(
				screen.getByText("Essa rolagem saiu do histórico desta sessão."),
			).toBeTruthy();
			expect(update).not.toHaveBeenCalled();
			act(() => useRollStore.setState({ sessionId: entry.sessionId }));
			pick();
			applyDamage();
			await waitFor(() =>
				expect(screen.getByTestId("vitals").textContent).toBe("hero:15/24"),
			);
			expect(update).toHaveBeenCalledTimes(1);
			expect(update).toHaveBeenLastCalledWith(
				"hero",
				{ hpCurrent: 15, tempHp: 0 },
				{ quiet: true },
			);
			fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
			await waitFor(() =>
				expect(screen.getByTestId("vitals").textContent).toBe("hero:20/24"),
			);
			expect(update).toHaveBeenLastCalledWith(
				"hero",
				{ hpCurrent: 20, tempHp: 4 },
				{ quiet: true },
			);
			expect(useRPGStore.getState().characters[0]).toMatchObject({
				health: 42,
				tempHealth: 11,
			});
		} finally {
			useRPGStore.setState({ characters });
		}
	},
);

it("destaca as miniaturas no molde 3D e oculta a revisão na prévia de jogador", async () => {
	useVTTStore.setState({
		activeSceneId: scene.id,
		isGM: true,
		tokens: [
			{ ...token, x: 150, y: 150 },
			{ ...token, id: "far", x: 850, y: 850 },
		],
		placedTemplates: [
			{
				id: "area",
				kind: "sphere",
				originX: 150,
				originY: 150,
				targetX: 250,
				targetY: 150,
				color: "#9470ff",
				sizeCells: 1,
			},
		],
		selectedTemplateId: "area",
	});
	const props = {
		scene,
		userId: "gm",
		authorName: null,
		avatars: new Map(),
		characterOwners: [],
		onUpdateToken: vi.fn(),
		onBroadcastMove: vi.fn(),
		onBroadcastTemplate: vi.fn(),
	};
	const { rerender } = render(<VTTScene3D {...props} />);
	expect((await screen.findByTestId("area-targets")).textContent).toBe(
		token.id,
	);
	rerender(<VTTScene3D {...props} previewPlayer />);
	expect(screen.getByTestId("area-targets").textContent).toBe("");
});

it("revisa os alvos do molde antes de publicar sem expor os ocultos na visão de jogador", async () => {
	useVTTStore.setState({
		activeTool: "template",
		wallsStatus: "ready",
		activeSceneId: scene.id,
		activeTemplateKind: "sphere",
		templateSizeCells: 2,
		isGM: true,
		tokens: [
			{ ...token, x: 150, y: 150 },
			{
				...token,
				id: "hidden",
				name: "Sentinela oculta",
				x: 175,
				y: 150,
				isHidden: true,
			},
			{ ...token, id: "far", name: "Longe", x: 850, y: 850 },
			{ ...token, id: "map-art", layer: "map", x: 150, y: 150 },
		],
	});
	const broadcast = vi.fn();
	const props = {
		scene,
		userId: "gm",
		authorName: null,
		avatars: new Map(),
		characterOwners: [],
		onUpdateToken: vi.fn(),
		onBroadcastMove: vi.fn(),
		onBroadcastTemplate: broadcast,
	};
	const { rerender } = render(<VTTScene3D {...props} />);
	fireEvent.click(
		await screen.findByRole("button", { name: "Célula de origem" }),
	);
	expect(screen.getByTestId("area-targets").textContent).toBe(
		`${token.id},hidden`,
	);
	const details = screen.getByText("2 tokens na área").closest("details");
	expect(details?.textContent).toContain("Sentinela oculta");
	expect(details?.textContent).not.toContain("Longe");
	expect(broadcast).not.toHaveBeenCalled();

	rerender(<VTTScene3D {...props} previewPlayer />);
	expect(screen.queryByText("2 tokens na área")).toBeNull();
	expect(screen.queryByText("Sentinela oculta")).toBeNull();
	expect(screen.getByTestId("area-targets").textContent).toBe("");
});

it("recalcula o alcance e os destaques ao abrir a porta, sem mudar a mira", async () => {
	const door = {
		id: "porta",
		sceneId: scene.id,
		x1: 250,
		y1: 0,
		x2: 250,
		y2: 1000,
		kind: "door" as const,
	};
	useVTTStore.setState({
		isGM: true,
		activeSceneId: scene.id,
		activeTool: "template",
		activeTemplateKind: "sphere",
		templateSizeCells: 3,
		wallsStatus: "ready",
		walls: [door],
		tokens: [token, { ...token, id: "mage", name: "Maga", x: 350 }],
	});
	const broadcast = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			authorName={null}
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={broadcast}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Célula de origem" }),
	);
	expect(screen.getByTestId("area-targets").textContent).toBe(token.id);
	expect(screen.getByTestId("area-limit").textContent).toBe("250");
	act(() => useVTTStore.setState({ walls: [{ ...door, isOpen: true }] }));
	expect(screen.getByTestId("area-targets").textContent).toBe("hero,mage");
	expect(screen.getByTestId("area-limit").textContent).toBe("450");
	act(() => useVTTStore.setState({ walls: [door] }));
	expect(screen.getByTestId("area-limit").textContent).toBe("250");
	expect(broadcast).not.toHaveBeenCalled();
});

it("aguarda as paredes, deixa escolher uma área livre e restaura a proteção no molde seguinte", async () => {
	useVTTStore.setState({
		isGM: true,
		activeSceneId: scene.id,
		activeTool: "template",
		activeTemplateKind: "sphere",
		templateSizeCells: 2,
		wallsStatus: "loading",
		tokens: [token],
	});
	const broadcast = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			authorName={null}
			avatars={new Map()}
			characterOwners={[]}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={broadcast}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Célula de origem" }),
	);
	expect(screen.getByTestId("area-limit").textContent).toBe("sem área");
	const confirm = screen.getByRole("button", {
		name: "Colocar área",
	}) as HTMLButtonElement;
	expect(confirm.disabled).toBe(true);
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Respeitar paredes", checked: true }),
	);
	expect(confirm.disabled).toBe(false);
	fireEvent.click(confirm);
	expect(broadcast).toHaveBeenCalledWith(
		expect.objectContaining({ respectWalls: false }),
		true,
	);
	expect(useVTTStore.getState().selectedTemplateId).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Célula de origem" }));
	expect(useVTTStore.getState().selectedTemplateId).toBeNull();
	expect(
		screen.getByRole("checkbox", { name: "Respeitar paredes", checked: true }),
	).toBeTruthy();
});
