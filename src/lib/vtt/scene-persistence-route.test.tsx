// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { type ComponentType, type RefObject, useLayoutEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type { StudioCameraMode } from "@/components/vtt-v2/studio-camera-angle";
import type { StudioFog } from "@/components/vtt-v2/studio-fog-mask";
import type { StudioCameraControls } from "@/components/vtt-v2/studio-table-3d";
import type { StudioTableScene } from "@/components/vtt-v2/studio-table-model";
import { useCombatStore } from "./combat-store";
import { rememberStudioDraft } from "./studio-draft";
import type { VTTToken } from "./types";
import { sceneVisionReady, useVTTStore } from "./vtt-store";

const mock = vi.hoisted(() => ({
	user: { id: "gm" },
	campaigns: [{ id: "campaign", ownerId: "gm", myRole: "owner" }],
	writes: [] as {
		patch: Record<string, unknown>;
		filters: Record<string, string>;
		resolve: (v: unknown) => void;
	}[],
	rpc: [] as { args: unknown; resolve: (v: unknown) => void }[],
	remoteScale: 1,
	canvas: vi.fn((_props: { scene: { id: string } }) => null),
	studioDraft: vi.fn(),
	sceneInserts: new Map<string, Record<string, unknown>>(),
	studioFolders: new Map<string, Record<string, unknown>>(),
	studioPassages: vi.fn(),
	lightWrites: vi.fn(),
	discoveryWrites: vi.fn(),
	enemyWrites: vi.fn(),
	enemySheetWrites: vi.fn(),
	studioSceneInsert: null as Record<string, unknown> | null,
	camera: {
		center: vi.fn(),
		focus: vi.fn(),
		zoomBy: vi.fn(),
		reframe: vi.fn(),
		pointOnScreen: vi.fn(),
		focusTokens: vi.fn(),
		focusRegion: vi.fn(),
	},
	fogBroadcast: vi.fn(),
	fogPersistence: vi.fn(),
	holdTokenRead: false,
	tokenAnswers: [] as ((v: unknown) => void)[],
	viewer: false,
	mapImage: null as string | null,
	boardUnavailable: false,
	studioEnvironment: null as string | null,
	studioSurfaceEffects: null as unknown,
	remoteGrid: 70,
	remoteFog: null as Record<string, unknown> | null,
	holdFogRead: false,
	fogAnswers: [] as Array<{ sceneId: string; answer: (v: unknown) => void }>,
	receiveMasterPing: null as ((payload: unknown) => void) | null,
	receiveScene: null as ((payload: unknown) => void) | null,
	sceneSystem: null as ((message: unknown) => void) | null,
	sceneStatus: null as ((status: string) => void) | null,
	remotePublishedScene: null as Record<string, unknown> | null,
	receiveToken: null as ((payload: unknown) => void) | null,
	tokenStatus: null as ((status: string) => void) | null,
	tokenVisibility: null as ((payload: unknown) => void) | null,
	tokenVisibilitySent: vi.fn(),
	tokenUpdate: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (options: unknown) => options,
	useParams: () => ({ campaignId: "campaign" }),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: mock.user }) }));
vi.mock("@/lib/store", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/store")>()),
	useRPGStore: (selector: (s: unknown) => unknown) =>
		selector({
			campaigns: mock.viewer ? viewerCampaigns : mock.campaigns,
			characters: [],
		}),
}));
const viewerCampaigns = [
	{ id: "campaign", ownerId: "owner", myRole: "viewer" },
];
vi.mock("./studio-draft", async (importOriginal) => ({
	...(await importOriginal<typeof import("./studio-draft")>()),
	readStudioDraft: mock.studioDraft,
	saveStudioDraft: async () => {},
	removeStudioDraft: async () => {},
}));
vi.mock("@/components/vtt/vtt-canvas", () => ({ VTTCanvas: mock.canvas }));
vi.mock("@/components/vtt-v2/studio-table-3d", () => ({
	default: ({
		scene,
		cameraRef,
		panMode,
		cameraMode,
		fog,
		focusTurn,
		attackAim,
		onToken,
		onPoint,
		initialFocus,
		onReturnToPlan,
	}: {
		scene: StudioTableScene;
		cameraRef: RefObject<StudioCameraControls | null>;
		panMode: boolean;
		cameraMode?: StudioCameraMode;
		fog?: StudioFog | null;
		focusTurn?: { tokenId: string };
		attackAim?: { targetId: string };
		onToken?: (id: string) => void;
		onPoint?: (point: { x: number; y: number }, pointer: string) => void;
		initialFocus?: { x: number; y: number };
		onReturnToPlan?: () => void;
	}) => {
		useLayoutEffect(() => {
			cameraRef.current = mock.camera;
			return () => {
				cameraRef.current = null;
			};
		}, [cameraRef]);
		if (mock.boardUnavailable)
			return (
				<button type="button" onClick={onReturnToPlan}>
					Recuperar a planta
				</button>
			);
		return (
			<div>
				<output
					data-environment={scene.theme}
					data-surface-effects={scene.surfaceEffects
						?.map(({ kind }) => kind)
						.join(",")}
					data-pan-mode={panMode}
					data-camera-mode={cameraMode}
					data-fog={fog ? fog.paths.length : undefined}
					data-focused-turn={focusTurn?.tokenId}
					data-attack-target={attackAim?.targetId}
					data-arrival={
						initialFocus ? `${initialFocus.x},${initialFocus.y}` : undefined
					}
				>
					Tabuleiro 3D de campanha
				</output>
				<button
					type="button"
					onClick={() => onPoint?.({ x: 420, y: 350 }, "mouse")}
				>
					Mover para destino de teste
				</button>
				{scene.tokens.map((token) => (
					<button
						key={token.id}
						type="button"
						onClick={() => onToken?.(token.id)}
					>
						Miniatura de {token.name}
					</button>
				))}
			</div>
		);
	},
}));
vi.mock("@/components/vtt/vtt-board-attacks", () => ({
	VTTBoardAttacks: ({
		targeting,
	}: Parameters<
		typeof import("@/components/vtt/vtt-board-attacks").VTTBoardAttacks
	>[0]) =>
		targeting?.open ? (
			<div>
				<output data-target-id={targeting.targetId ?? ""}>
					Painel de ataques aberto
				</output>
				<button type="button" onClick={targeting.onPickOnBoard}>
					Escolher no mapa
				</button>
			</div>
		) : (
			<button type="button" onClick={() => targeting?.onOpenChange(true)}>
				Abrir ataques
			</button>
		),
}));
vi.mock("@/components/vtt/vtt-ai-chat", () => ({ VTTAiChat: () => null }));
vi.mock("@/components/vtt/vtt-combat-panel", () => ({
	VTTCombatPanel: () => null,
	VTTCombatSync: () => null,
}));
vi.mock("@/components/vtt/vtt-feed-panel", () => ({
	VTTFeedPanel: () => null,
}));
vi.mock("@/components/vtt/vtt-journal", () => ({ VTTJournal: () => null }));
vi.mock("@/components/vtt/vtt-roster-drawer", () => ({
	VTTRosterDrawer: ({
		onFocusPoint,
	}: {
		onFocusPoint: (x: number, y: number) => void;
	}) => (
		<button type="button" onClick={() => onFocusPoint(140, 210)}>
			Localizar miniatura
		</button>
	),
}));
vi.mock("@/components/vtt/vtt-scene-bar", () => ({
	VTTSceneBar: ({
		onMasterLayer,
		onImmerse,
		reconnecting,
		onEditScene,
	}: Parameters<
		typeof import("@/components/vtt/vtt-scene-bar").VTTSceneBar
	>[0]) => (
		<>
			{reconnecting && <span>Reconectando…</span>}
			{onMasterLayer && (
				<button type="button" onClick={onMasterLayer}>
					Abrir camada do mestre em 2D
				</button>
			)}
			{onImmerse && (
				<button type="button" onClick={onImmerse}>
					Modo imersivo
				</button>
			)}
			<button
				type="button"
				onClick={() => void onEditScene("a", { ambiencePreset: "cave" })}
			>
				Aplicar som da cena
			</button>
			<button
				type="button"
				onClick={() =>
					void onEditScene("a", { combatAmbiencePreset: "tension" })
				}
			>
				Aplicar som do combate
			</button>
		</>
	),
}));
vi.mock("@/components/vtt/vtt-sheet-drawer", () => ({
	VTTSheetDrawer: () => null,
}));
vi.mock("@/components/vtt/vtt-template-controls", () => ({
	VTTTemplateControls: () => null,
}));
vi.mock("@/components/vtt/vtt-token-menu", () => ({
	VTTTokenMenu: ({
		token,
		onUpdateToken,
	}: Parameters<
		typeof import("@/components/vtt/vtt-token-menu").VTTTokenMenu
	>[0]) =>
		token ? (
			<button
				type="button"
				onClick={() => void onUpdateToken(token.id, { isHidden: true })}
			>
				Ocultar miniatura
			</button>
		) : null,
}));
vi.mock("@/components/vtt/vtt-toolbar", () => ({ VTTToolbar: () => null }));
function row(id: string) {
	return {
		id,
		campaign_id: "campaign",
		name: id,
		map_image_url: mock.mapImage,
		studio_environment: mock.studioEnvironment,
		studio_surface_effects: mock.studioSurfaceEffects,
		grid_type: "square",
		grid_size: mock.remoteGrid,
		grid_color: "#ffffff",
		grid_opacity: 0.2,
		grid_scale_distance: 1.5,
		grid_scale_unit: "m",
		grid_offset_x: 0,
		grid_offset_y: 0,
		map_scale: id === "a" ? mock.remoteScale : 1,
		width: mock.studioEnvironment === "tavern" ? 1892 : 1000,
		height: mock.studioEnvironment === "tavern" ? 1290 : 1000,
		fog_enabled: mock.remoteFog !== null,
		fog_exploration: false,
		is_active: id === "a",
		order_index: id === "a" ? 0 : 1,
		created_at: "now",
		updated_at:
			mock.remoteGrid === 70 ? "2026-11-29T12:00:00Z" : "2026-11-29T12:01:00Z",
	};
}
vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({
		realtime: { setAuth: async () => {} },
		rpc: (_name: string, args: unknown) => {
			if (_name === "create_vtt_token_clone") {
				return { single: () => mock.enemySheetWrites(args) };
			}
			if (_name === "get_campaign_members") {
				return Promise.resolve({ data: [], error: null });
			}
			return {
				abortSignal: () =>
					new Promise((resolve) => mock.rpc.push({ args, resolve })),
			};
		},
		from: (table: string) => {
			let patch: Record<string, unknown> | null = null;
			const filters: Record<string, string> = {};
			const query = {
				select: () => query,
				insert: (record: Record<string, unknown>) => {
					patch = record;
					return query;
				},
				upsert: (value: unknown, options?: unknown) => {
					if (table === "vtt_fog_states") mock.fogPersistence(value);
					if (table === "vtt_light_zones") return mock.lightWrites(value);
					if (table === "vtt_scene_discoveries")
						return mock.discoveryWrites(value, options);
					if (table === "vtt_tokens") return mock.enemyWrites(value, options);
					if (table === "vtt_scene_passages")
						return mock.studioPassages(value, options);
					return Promise.resolve({ data: null, error: null });
				},
				order: () => query,
				eq: (k: string, v: string) => {
					filters[k] = v;
					return query;
				},
				gt: () => query,
				limit: () => query,
				update: (value: Record<string, unknown>) => {
					patch = value;
					return query;
				},
				maybeSingle: () =>
					patch
						? new Promise((resolve) =>
								mock.writes.push({ patch: patch ?? {}, filters, resolve }),
							)
						: table === "vtt_fog_states" && mock.holdFogRead
							? new Promise((answer) =>
									mock.fogAnswers.push({ sceneId: filters.scene_id, answer }),
								)
							: Promise.resolve({
									data:
										table === "vtt_scenes"
											? (mock.remotePublishedScene ?? row(filters.id ?? "a"))
											: table === "vtt_fog_states"
												? mock.remoteFog
												: null,
									error: null,
								}),
				single: async () => {
					if (table === "vtt_tokens" && patch)
						return mock.tokenUpdate(patch, filters);
					if (table === "vtt_scene_folders") {
						const id = String(patch?.id ?? filters.id);
						if (patch && mock.studioFolders.has(id))
							return { data: null, error: { code: "23505" } };
						if (patch) mock.studioFolders.set(id, patch);
						return { data: mock.studioFolders.get(id), error: null };
					}
					if (table !== "vtt_scenes") return { data: null, error: null };
					const id = String(patch?.id ?? filters.id ?? "draft");
					if (!patch)
						return {
							data: { ...row(id), ...mock.sceneInserts.get(id) },
							error: null,
						};
					if (mock.sceneInserts.has(id))
						return { data: null, error: { code: "23505" } };
					mock.sceneInserts.set(id, patch);
					mock.studioSceneInsert = patch;
					return { data: { ...row(id), ...patch }, error: null };
				},
				// biome-ignore lint/suspicious/noThenProperty: Supabase's public fluent query is thenable.
				then: (resolve: (v: unknown) => unknown) =>
					(table === "vtt_scenes" &&
					patch &&
					("ambience_preset" in patch || "combat_ambience_preset" in patch)
						? new Promise((answer) =>
								mock.writes.push({
									patch: patch ?? {},
									filters,
									resolve: answer,
								}),
							)
						: table === "vtt_tokens" && mock.holdTokenRead
							? new Promise((answer) => mock.tokenAnswers.push(answer))
							: Promise.resolve({
									data:
										table === "vtt_scenes"
											? [row("a"), row("b")]
											: table === "vtt_light_zones" &&
													filters.scene_id === "draft"
												? [{ id: "saved-before" }]
												: [],
									error: null,
								})
					).then(resolve),
			};
			return query;
		},
		channel: (name?: string) => {
			const channel = {
				topic: name,
				on: (
					event: string,
					filter: { table?: string; event?: string },
					receive: (payload: unknown) => void,
				) => {
					if (
						event === "broadcast" &&
						filter.event === "ping" &&
						name?.endsWith(":gm")
					)
						mock.receiveMasterPing = receive;
					if (
						event === "broadcast" &&
						filter.event === "token_visibility_changed" &&
						name?.endsWith(":gm")
					)
						mock.tokenVisibility = receive;
					if (event === "system" && name?.startsWith("vtt-scenes-live:"))
						mock.sceneSystem = receive;
					if (event === "postgres_changes" && filter.table === "vtt_scenes")
						mock.receiveScene = receive;
					if (event === "postgres_changes" && filter.table === "vtt_tokens")
						mock.receiveToken = receive;
					return channel;
				},
				subscribe: (status?: (status: string) => void) => {
					if (name?.startsWith("vtt-scenes-live:") && status)
						mock.sceneStatus = status;
					if (name?.startsWith("vtt-tokens-live:") && status)
						mock.tokenStatus = status;
					return channel;
				},
				track: vi.fn(),
				untrack: vi.fn(),
				send: (value: { event?: string }) => {
					if (value.event === "fog_update") mock.fogBroadcast(value);
					if (value.event === "token_visibility_changed")
						mock.tokenVisibilitySent(name, value);
				},
				presenceState: () => ({}),
			};
			return channel;
		},
		removeChannel: vi.fn(),
	}),
}));

import { Route } from "@/routes/campaigns/$campaignId/vtt";

const Page = (Route as unknown as { component: ComponentType }).component;
beforeEach(() => {
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			disconnect() {}
		},
	);
	mock.writes = [];
	mock.rpc = [];
	mock.remoteScale = 1;
	mock.canvas.mockClear();
	mock.studioDraft.mockReset();
	mock.sceneInserts.clear();
	mock.studioFolders.clear();
	mock.studioPassages.mockReset();
	mock.lightWrites.mockReset();
	mock.discoveryWrites.mockReset();
	mock.enemyWrites.mockReset();
	mock.enemySheetWrites.mockReset();
	mock.studioSceneInsert = null;
	mock.fogBroadcast.mockClear();
	mock.fogPersistence.mockClear();
	mock.holdTokenRead = false;
	mock.tokenAnswers = [];
	mock.viewer = false;
	mock.mapImage = null;
	mock.boardUnavailable = false;
	mock.studioEnvironment = null;
	mock.studioSurfaceEffects = null;
	mock.remoteGrid = 70;
	mock.remoteFog = null;
	mock.holdFogRead = false;
	mock.fogAnswers = [];
	mock.receiveScene = null;
	mock.sceneStatus = null;
	mock.sceneSystem = null;
	mock.remotePublishedScene = null;
	mock.receiveToken = null;
	mock.tokenStatus = null;
	mock.tokenVisibility = null;
	mock.tokenVisibilitySent.mockClear();
	mock.tokenUpdate.mockReset();
	mock.receiveMasterPing = null;
	mock.camera.center.mockClear();
	mock.camera.focus.mockClear();
	useCombatStore.setState({
		sceneId: null,
		round: null,
		turnId: null,
		combatants: [],
	});
	mock.camera.pointOnScreen.mockReset();
	useVTTStore.setState({
		isGM: false,
		activeTool: "select",
		scenes: [],
		activeSceneId: null,
		tokens: [],
		walls: [],
		showGridSettings: true,
		gridMoreOpen: true,
		showFogControls: false,
	});
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	sessionStorage.clear();
	localStorage.clear();
});

it("grava o som na cena da campanha e incorpora a alteração recebida em tempo real", async () => {
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	await waitFor(() => expect(useVTTStore.getState().activeSceneId).toBe("a"));
	fireEvent.click(
		await screen.findByRole("button", { name: "Aplicar som da cena" }),
	);
	await waitFor(() => expect(mock.writes).toHaveLength(1));
	expect(mock.writes[0]).toMatchObject({
		patch: { ambience_preset: "cave" },
		filters: { id: "a", campaign_id: "campaign" },
	});
	expect(useVTTStore.getState().scenes[0]?.ambiencePreset).toBeNull();
	await act(async () =>
		mock.writes[0].resolve({ data: [{ id: "a" }], error: null }),
	);
	expect(useVTTStore.getState().scenes[0]?.ambiencePreset).toBe("cave");

	act(() =>
		mock.receiveScene?.({
			eventType: "UPDATE",
			new: { ...row("a"), ambience_preset: "shore" },
			old: {},
		}),
	);
	expect(useVTTStore.getState().scenes[0]?.ambiencePreset).toBe("shore");
	expect(useVTTStore.getState().activeSceneId).toBe("a");
});
it("grava a trilha de combate e acompanha o início e o fim na cena publicada", async () => {
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	await waitFor(() => expect(useVTTStore.getState().activeSceneId).toBe("a"));
	fireEvent.click(
		screen.getByRole("button", { name: "Aplicar som do combate" }),
	);
	await waitFor(() => expect(mock.writes).toHaveLength(1));
	expect(mock.writes[0]).toMatchObject({
		patch: { combat_ambience_preset: "tension" },
	});
	await act(async () =>
		mock.writes[0].resolve({ data: [{ id: "a" }], error: null }),
	);
	expect(useVTTStore.getState().scenes[0]?.combatAmbiencePreset).toBe(
		"tension",
	);
	for (const round of [1, null]) {
		act(() =>
			mock.receiveScene?.({
				eventType: "UPDATE",
				new: {
					...row("a"),
					ambience_preset: "cave",
					combat_ambience_preset: "tension",
					combat_round: round,
				},
				old: {},
			}),
		);
		expect(useVTTStore.getState().scenes[0]).toMatchObject({
			ambiencePreset: "cave",
			combatAmbiencePreset: "tension",
			combatActive: round !== null,
		});
	}
});

it("abre a estalagem publicada para o jogador e remove o ambiente quando o mestre troca o mapa", async () => {
	mock.viewer = true;
	mock.mapImage = "https://example.com/estalagem.webp";
	mock.studioEnvironment = "tavern";
	mock.studioSurfaceEffects = [
		{
			id: "mist",
			kind: "mist",
			intensity: 70,
			speed: 45,
			points: [
				{ x: 0.1, y: 0.2 },
				{ x: 0.7, y: 0.2 },
				{ x: 0.7, y: 0.5 },
			],
		},
	];
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	const board = await screen.findByText("Tabuleiro 3D de campanha");
	expect(board.dataset.environment).toBe("tavern");
	expect(board.dataset.surfaceEffects).toBe("mist");

	await act(async () => {
		mock.receiveScene?.({
			eventType: "UPDATE",
			new: {
				...row("a"),
				map_image_url: "https://example.com/outro.webp",
				studio_environment: null,
				studio_surface_effects: null,
				updated_at: "2026-12-10T22:00:00Z",
			},
		});
	});
	await waitFor(() => {
		const { environment, surfaceEffects } = screen.getByText(
			"Tabuleiro 3D de campanha",
		).dataset;
		expect(environment).toBeUndefined();
		expect(surfaceEffects).toBeUndefined();
	});
});

it("enquadra um mapa novo para o jogador e preserva a câmera em edições da mesma cena", async () => {
	mock.viewer = true;
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	await screen.findByRole("button", { name: "Enquadrar mapa" });
	const oldView = { x: -3200, y: -1500, scale: 3 };
	act(() => useVTTStore.getState().setViewport(oldView));
	const next = { ...row("b"), is_active: true, map_scale: 2 };
	act(() => mock.receiveScene?.({ eventType: "UPDATE", new: next }));
	await waitFor(() => expect(useVTTStore.getState().activeSceneId).toBe("b"));
	const framed = useVTTStore.getState().viewport;
	expect(framed.scale).toBeLessThan(1);
	expect(framed.x + next.width * 2 * framed.scale).toBeLessThanOrEqual(
		window.innerWidth,
	);

	act(() => useVTTStore.getState().setViewport(oldView));
	act(() =>
		mock.receiveScene?.({
			eventType: "UPDATE",
			new: {
				...next,
				name: "Sala do conselho",
				updated_at: "2026-12-11T23:01:00Z",
			},
		}),
	);
	await waitFor(() => {
		const active = useVTTStore.getState().scenes.find(({ id }) => id === "b");
		expect(active?.name).toBe("Sala do conselho");
	});
	expect(useVTTStore.getState().viewport).toEqual(oldView);
	fireEvent.click(screen.getByRole("button", { name: "Enquadrar mapa" }));
	expect(useVTTStore.getState().viewport).toEqual(framed);
});

it("preserva o foco da planta quando o jogador gira o celular durante a vista 3D", async () => {
	mock.viewer = true;
	mock.mapImage = "https://example.com/map.webp";
	vi.stubGlobal("innerWidth", 390);
	vi.stubGlobal("innerHeight", 844);
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	const toggle = await screen.findByRole("button", { name: "Vista 3D" });
	const manual = { x: -107, y: -483, scale: 2 };
	act(() => useVTTStore.getState().setViewport(manual));
	fireEvent.click(toggle);
	await screen.findByText("Tabuleiro 3D de campanha");

	vi.stubGlobal("innerWidth", 844);
	vi.stubGlobal("innerHeight", 390);
	fireEvent(window, new Event("resize"));
	expect(useVTTStore.getState().viewport).toEqual(manual);

	fireEvent.click(screen.getByRole("button", { name: "Voltar à planta" }));
	expect(useVTTStore.getState().viewport).toEqual({
		x: 120,
		y: -710,
		scale: 2,
	});

	vi.stubGlobal("innerWidth", 390);
	vi.stubGlobal("innerHeight", 844);
	fireEvent(window, new Event("resize"));
	expect(useVTTStore.getState().viewport).toEqual(manual);
});

it("leva a câmera do jogador ao ponto de chegada publicado pelo mestre", async () => {
	mock.viewer = true;
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	const toggle = await screen.findByRole("button", { name: "Vista 3D" });
	await act(async () => {
		mock.receiveScene?.({
			eventType: "UPDATE",
			new: {
				...row("b"),
				is_active: true,
				map_scale: 1.25,
				arrival_x_ratio: 0.2,
				arrival_y_ratio: 0.4,
				studio_entry_x_ratio: 0.7,
				studio_entry_y_ratio: 0.9,
				updated_at: "2026-12-11T22:00:00Z",
			},
		});
	});
	await waitFor(() => expect(useVTTStore.getState().activeSceneId).toBe("b"));
	const view = useVTTStore.getState().viewport;
	expect(view.x).toBe(window.innerWidth / 2 - 250 * view.scale);
	expect(view.y).toBe(window.innerHeight / 2 - 500 * view.scale);
	fireEvent.click(toggle);
	const board = await screen.findByText("Tabuleiro 3D de campanha");
	expect(board.dataset.arrival).toBe("250,500");
});

it("mantém a vista 3D ao editar fontes e abre a planta para formas de área", async () => {
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	await screen.findByText("Tabuleiro 3D de campanha");

	act(() => {
		const table = useVTTStore.getState();
		table.setLightDrawShape("sconce");
		table.setActiveTool("light");
	});
	expect(screen.getByText("Tabuleiro 3D de campanha")).toBeTruthy();
	act(() => useVTTStore.getState().setLightDrawShape("circle"));
	expect(screen.queryByText("Tabuleiro 3D de campanha")).toBeNull();
	act(() => useVTTStore.getState().setLightDrawShape("steady"));
	await screen.findByText("Tabuleiro 3D de campanha");
});

it("aguarda a nova sessão antes de montar o tabuleiro da mesma campanha", async () => {
	const first = render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	await waitFor(() => expect(mock.canvas).toHaveBeenCalled());
	const previous = useVTTStore.getState().scenes[0];
	first.unmount();
	useVTTStore.setState({
		activeSceneId: "anterior",
		scenes: [{ ...previous, id: "anterior" }],
	});
	mock.canvas.mockClear();
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	await waitFor(() => expect(mock.canvas).toHaveBeenCalled());
	expect(mock.canvas.mock.calls.map(([{ scene }]) => scene.id)).not.toContain(
		"anterior",
	);
});

it("abre a camada do mestre na planta sem levar a seleção do 3D, mesmo com a ferramenta de parede", async () => {
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	await screen.findByText("Tabuleiro 3D de campanha");
	act(() => {
		const table = useVTTStore.getState();
		table.setActiveTool("wall");
		table.setSelectedTokenIds(["outro"]);
		table.setShowGridSettings(true);
	});
	fireEvent.click(
		screen.getByRole("button", { name: "Abrir camada do mestre em 2D" }),
	);
	expect(useVTTStore.getState()).toMatchObject({
		activeLayer: "gm",
		activeTool: "select",
		selectedTokenIds: [],
		showGridSettings: false,
		showRosterDrawer: false,
	});
	expect(screen.queryByText("Tabuleiro 3D de campanha")).toBeNull();
	expect(screen.getByRole("button", { name: "Vista 3D" })).toBeTruthy();
});

it("lembra a vista escolhida na campanha ao recarregar e respeita a volta à planta", async () => {
	mock.mapImage = "https://example.com/map.webp";
	const page = (
		<ToastProvider>
			<Page />
		</ToastProvider>
	);
	const first = render(page);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	await screen.findByText("Tabuleiro 3D de campanha");
	fireEvent.click(screen.getByRole("button", { name: "Vista de cima" }));
	fireEvent.click(screen.getByRole("button", { name: "Paredes baixas" }));
	first.unmount();

	const second = render(page);
	const board = await screen.findByText("Tabuleiro 3D de campanha");
	expect(board.dataset.cameraMode).toBe("tactical");
	expect(
		screen
			.getByRole("button", { name: "Paredes baixas" })
			.getAttribute("aria-pressed"),
	).toBe("true");
	second.unmount();

	mock.boardUnavailable = true;
	const third = render(page);
	fireEvent.click(
		await screen.findByRole("button", { name: "Recuperar a planta" }),
	);
	third.unmount();

	render(page);
	expect(await screen.findByRole("button", { name: "Vista 3D" })).toBeTruthy();
	expect(screen.queryByText("Tabuleiro 3D de campanha")).toBeNull();
});

it("mantém a cena ao entrar na imersão e restaura os comandos ao editar sem reentrar sozinho", async () => {
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	const enter = () => screen.queryByRole("button", { name: "Modo imersivo" });
	const view = await screen.findByRole("button", { name: "Vista 3D" });
	expect(enter()).toBeNull();
	fireEvent.click(view);
	const board = await screen.findByText("Tabuleiro 3D de campanha");
	const surface = board.closest(".vtt-surface");
	fireEvent.click(await screen.findByRole("button", { name: "Modo imersivo" }));
	expect(surface?.hasAttribute("data-vtt-immersive")).toBe(true);
	expect(screen.queryByRole("button", { name: "Aumentar zoom 3D" })).toBeNull();
	act(() => useVTTStore.getState().setActiveTool("ruler"));
	expect(enter()).toBeNull();
	expect(surface?.hasAttribute("data-vtt-immersive")).toBe(false);
	act(() => useVTTStore.getState().setActiveTool("select"));
	expect(enter()).toBeTruthy();
	expect(surface?.hasAttribute("data-vtt-immersive")).toBe(false);
	expect(screen.getByText("Tabuleiro 3D de campanha")).toBe(board);
	expect(screen.getByRole("button", { name: "Aumentar zoom 3D" })).toBeTruthy();
});

it("enquadra, aproxima, afasta e localiza miniaturas na câmera ativa", async () => {
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	const board = await screen.findByText("Tabuleiro 3D de campanha");
	const viewport = useVTTStore.getState().viewport;
	fireEvent.click(screen.getByRole("button", { name: "Enquadrar cena 3D" }));
	fireEvent.click(screen.getByRole("button", { name: "Aumentar zoom 3D" }));
	fireEvent.click(screen.getByRole("button", { name: "Diminuir zoom 3D" }));
	fireEvent.click(screen.getByRole("button", { name: "Localizar miniatura" }));
	expect(mock.camera.reframe).toHaveBeenCalledOnce();
	expect(mock.camera.zoomBy.mock.calls).toEqual([[1.25], [0.8]]);
	expect(mock.camera.center).toHaveBeenCalledWith({ x: 140, y: 210 });
	expect(useVTTStore.getState().viewport).toBe(viewport);

	act(() => useVTTStore.getState().setActiveTool("pan"));
	expect(board.getAttribute("data-pan-mode")).toBe("true");

	act(() => useVTTStore.getState().setActiveTool("ruler"));
	expect(screen.getByText("Tabuleiro 3D de campanha")).toBe(board);
	expect(screen.getByRole("button", { name: "Fixar régua" })).toBeTruthy();

	const angle = screen.getByRole("button", { name: "Vista de cima" });
	fireEvent.click(angle);
	expect(angle.getAttribute("aria-pressed")).toBe("true");
	expect(board.dataset.cameraMode).toBe("tactical");
	expect(screen.getByText("Tabuleiro 3D de campanha")).toBe(board);
	expect(useVTTStore.getState().activeTool).toBe("ruler");
	fireEvent.click(angle);
	expect(angle.getAttribute("aria-pressed")).toBe("false");
	expect(board.dataset.cameraMode).toBe("orbit");

	fireEvent.click(screen.getByRole("button", { name: "Voltar à planta" }));
	fireEvent.click(screen.getByRole("button", { name: "Localizar miniatura" }));
	expect(mock.camera.center).toHaveBeenCalledOnce();
	expect(useVTTStore.getState().viewport).not.toBe(viewport);
});

it("aplica o ping do mestre conforme o enquadramento 3D do jogador", async () => {
	mock.viewer = true;
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	await screen.findByText("Tabuleiro 3D de campanha");
	act(() => useVTTStore.getState().setActiveTool("ping"));
	expect(screen.getByText("Tabuleiro 3D de campanha")).toBeTruthy();
	await waitFor(() => expect(mock.receiveMasterPing).toBeTypeOf("function"));

	const viewport = useVTTStore.getState().viewport;
	const receive = (id: string, kind: "focus" | "attention") =>
		mock.receiveMasterPing?.({
			type: "broadcast",
			event: "ping",
			payload: {
				id,
				kind,
				x: 140,
				y: 210,
				userId: "owner",
				timestamp: Date.now(),
			},
		});
	const now = vi.spyOn(Date, "now");
	try {
		now.mockReturnValue(10_000);
		mock.camera.pointOnScreen.mockReturnValue(true);
		act(() => receive("visible", "attention"));
		expect(mock.camera.pointOnScreen).toHaveBeenCalled();
		expect(mock.camera.focus).not.toHaveBeenCalled();

		now.mockReturnValue(10_200);
		mock.camera.pointOnScreen.mockReturnValue(false);
		act(() => receive("offscreen", "attention"));
		expect(mock.camera.focus).toHaveBeenCalledOnce();

		now.mockReturnValue(10_400);
		mock.camera.pointOnScreen.mockReturnValue(true);
		act(() => receive("everyone", "focus"));
		expect(mock.camera.focus.mock.calls).toEqual([
			[{ x: 140, y: 210 }],
			[{ x: 140, y: 210 }],
		]);
		fireEvent.click(screen.getByRole("button", { name: "Opções da vista 3D" }));
		const follow = await screen.findByRole("menuitemcheckbox", {
			name: "Seguir pings do mestre",
		});
		expect(follow.getAttribute("aria-checked")).toBe("true");
		fireEvent.click(follow);
		expect(
			localStorage.getItem(`arkhiveon:vtt:camera-pings:${mock.user.id}`),
		).toBe("off");
		now.mockReturnValue(10_600);
		act(() => receive("retained", "focus"));
		expect(mock.camera.focus).toHaveBeenCalledTimes(2);
		expect(useVTTStore.getState().viewport).toBe(viewport);
		expect(useVTTStore.getState().activePings.map(({ id }) => id)).toEqual([
			"visible",
			"offscreen",
			"everyone",
			"retained",
		]);
	} finally {
		now.mockRestore();
	}
});

it("só calcula a visão quando as paredes e a luz da cena estão disponíveis", () => {
	expect(
		sceneVisionReady({ wallsStatus: "loading", lightZonesStatus: "ready" }),
	).toBe(false);
	expect(
		sceneVisionReady({ wallsStatus: "ready", lightZonesStatus: "error" }),
	).toBe(false);
	expect(
		sceneVisionReady({ wallsStatus: "ready", lightZonesStatus: "ready" }),
	).toBe(true);
	expect(
		sceneVisionReady({ wallsStatus: "ready", lightZonesStatus: "missing" }),
	).toBe(true);
});

it("só abre um interior com névoa após carregar a visão da nova cena", async () => {
	mock.viewer = true;
	mock.holdFogRead = true;
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	expect(await screen.findByText("Tabuleiro 3D de campanha")).toBeTruthy();
	act(() =>
		mock.receiveScene?.({
			eventType: "UPDATE",
			new: { ...row("b"), is_active: true, fog_enabled: true },
		}),
	);
	expect(await screen.findByText("Carregando a visão da cena…")).toBeTruthy();
	expect(screen.queryByText("Tabuleiro 3D de campanha")).toBeNull();
	await waitFor(() =>
		expect(mock.fogAnswers.map(({ sceneId }) => sceneId)).toEqual(["a", "b"]),
	);

	await act(async () => mock.fogAnswers[0].answer({ data: null, error: null }));
	expect(screen.queryByText("Tabuleiro 3D de campanha")).toBeNull();
	await act(async () =>
		mock.fogAnswers[1].answer({ data: null, error: { message: "offline" } }),
	);
	expect(
		await screen.findByText("Não foi possível carregar a visão desta cena."),
	).toBeTruthy();

	fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
	expect(screen.queryByText("Tabuleiro 3D de campanha")).toBeNull();
	await act(async () =>
		mock.fogAnswers[2].answer({
			error: null,
			data: {
				id: "fog-b",
				scene_id: "b",
				revealed_paths: [{ id: "entrada", type: "rect", mode: "reveal" }],
			},
		}),
	);
	expect(
		(await screen.findByText("Tabuleiro 3D de campanha")).dataset.fog,
	).toBe("1");
});

it("mantém a vista 3D quando a névoa é ativada pelo mestre em tempo real", async () => {
	mock.viewer = true;
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	const view = await screen.findByRole("button", { name: "Vista 3D" });
	expect(view.closest('[data-slot="vtt-zoom-controls"]')).toBe(
		screen
			.getByRole("button", { name: "Enquadrar mapa" })
			.closest('[data-slot="vtt-zoom-controls"]'),
	);
	fireEvent.click(view);
	expect(await screen.findByText("Tabuleiro 3D de campanha")).toBeTruthy();
	expect(screen.queryByRole("button", { name: "Enquadrar mapa" })).toBeNull();
	await act(async () => {
		mock.receiveScene?.({
			eventType: "UPDATE",
			new: {
				...row("a"),
				fog_enabled: true,
				updated_at: "2026-12-10T22:00:00Z",
			},
		});
	});
	await waitFor(() =>
		expect(
			screen.getByText("Tabuleiro 3D de campanha").getAttribute("data-fog"),
		).toBe("0"),
	);
	act(() => {
		useVTTStore.getState().setFogPaths([
			{
				id: "vestibule",
				type: "rect",
				mode: "reveal",
				x: 10,
				y: 20,
				width: 160,
				height: 100,
			},
		]);
	});
	expect(
		screen.getByText("Tabuleiro 3D de campanha").getAttribute("data-fog"),
	).toBe("1");
});
it("o mestre alterna a prévia local da névoa sem mudar a sessão", async () => {
	mock.mapImage = "https://example.com/map.webp";
	mock.remoteFog = { id: "fog-a", scene_id: "a", revealed_paths: [] };
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	const board = await screen.findByText("Tabuleiro 3D de campanha");
	expect(board.getAttribute("data-fog")).toBeNull();
	const preview = await screen.findByRole("button", {
		name: "Prévia do jogador",
	});
	act(() => {
		useVTTStore
			.getState()
			.setFogPaths([{ id: "opening", type: "rect", mode: "reveal" }]);
		useVTTStore.getState().setSelectedTokenIds(["hero"]);
	});
	fireEvent.click(preview);
	expect(preview.getAttribute("aria-pressed")).toBe("true");
	expect(board.getAttribute("data-fog")).toBe("1");
	expect(useVTTStore.getState().isGM).toBe(true);
	expect(useVTTStore.getState().selectedTokenIds).toEqual(["hero"]);
	expect(mock.writes).toEqual([]);
	mock.camera.zoomBy.mockClear();
	fireEvent.click(screen.getByRole("button", { name: "Aumentar zoom 3D" }));
	expect(mock.camera.zoomBy).toHaveBeenCalledWith(1.25);
	expect(mock.fogBroadcast).not.toHaveBeenCalled();
	fireEvent.click(preview);
	expect(preview.getAttribute("aria-pressed")).toBe("false");
	expect(board.getAttribute("data-fog")).toBeNull();
});

it("aplica o ajuste do mestre assim que o evento chega ao jogador", async () => {
	mock.viewer = true;
	await act(async () => {
		render(
			<ToastProvider>
				<Page />
			</ToastProvider>,
		);
	});
	expect(useVTTStore.getState().activeSceneId).toBe("a");
	if (!mock.receiveScene) throw new Error("Canal de cenas não inscrito.");
	const apply = mock.receiveScene;
	await act(async () => {
		apply({
			eventType: "UPDATE",
			new: { ...row("a"), grid_size: 82, fog_enabled: true },
		});
	});
	expect(useVTTStore.getState().scenes[0]).toMatchObject({
		gridSize: 82,
		fogEnabled: true,
	});
});
it("recupera o grid alterado durante a leitura de reconexão sem aguardar o próximo intervalo", async () => {
	mock.viewer = true;
	const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
	try {
		await act(async () => {
			render(
				<ToastProvider>
					<Page />
				</ToastProvider>,
			);
		});
		const viewport = useVTTStore.getState().viewport;
		await act(async () => {
			mock.sceneStatus?.("CHANNEL_ERROR");
			mock.sceneStatus?.("SUBSCRIBED");
			mock.remoteGrid = 90;
			mock.sceneSystem?.({ extension: "postgres_changes", status: "ok" });
		});
		expect(useVTTStore.getState().scenes[0].gridSize).toBe(90);
		expect(useVTTStore.getState().viewport).toBe(viewport);
	} finally {
		visibility.mockRestore();
	}
});
it("atualiza grid e névoa para o jogador quando os eventos ao vivo não chegam", async () => {
	mock.viewer = true;
	const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
	vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
	try {
		await act(async () => {
			render(
				<ToastProvider>
					<Page />
				</ToastProvider>,
			);
		});
		await waitFor(() => expect(useVTTStore.getState().activeSceneId).toBe("a"));
		const viewport = useVTTStore.getState().viewport;
		mock.remoteGrid = 90;
		const path = {
			id: "p",
			type: "circle",
			mode: "reveal",
			x: 40,
			y: 30,
			radius: 10,
		};
		mock.remoteFog = {
			id: "fog-a",
			scene_id: "a",
			updated_at: "2026-11-29T12:01:00Z",
			revealed_paths: [path],
		};

		await act(() => vi.advanceTimersByTimeAsync(5000));

		const state = useVTTStore.getState();
		expect(state.scenes.find((item) => item.id === "a")).toMatchObject({
			gridSize: 90,
			fogEnabled: true,
		});
		expect(state.fogPaths).toEqual([path]);
		expect(state.viewport).toBe(viewport);
	} finally {
		visibility.mockRestore();
		vi.useRealTimers();
	}
});
it("retoma a cena publicada durante a desconexão assim que o canal volta", async () => {
	mock.viewer = true;
	const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
	vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
	try {
		await act(async () => {
			render(
				<ToastProvider>
					<Page />
				</ToastProvider>,
			);
		});
		expect(useVTTStore.getState().activeSceneId).toBe("a");
		expect(mock.sceneStatus).toBeTypeOf("function");
		act(() => {
			mock.sceneStatus?.("SUBSCRIBED");
			mock.sceneStatus?.("CHANNEL_ERROR");
		});
		expect(screen.getByText("Reconectando…")).toBeTruthy();
		mock.remotePublishedScene = {
			...row("b"),
			is_active: true,
			arrival_x_ratio: 0.25,
			arrival_y_ratio: 0.6,
		};
		await act(async () => mock.sceneStatus?.("SUBSCRIBED"));
		expect(screen.queryByText("Reconectando…")).toBeNull();
		const table = useVTTStore.getState();
		expect(table.activeSceneId).toBe("b");
		expect(
			table.scenes.find(({ id }) => id === "b")?.publicationArrival,
		).toEqual({
			x: 0.25,
			y: 0.6,
		});
	} finally {
		visibility.mockRestore();
		vi.useRealTimers();
	}
});

async function open() {
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	await waitFor(() =>
		expect(
			(screen.getByLabelText("Tamanho da célula (px)") as HTMLInputElement)
				.value,
		).toBe("70"),
	);
}
const plus = () => screen.getByRole("button", { name: "Aumentar célula" });
const ack = (index: number, error: unknown = null) =>
	act(async () =>
		mock.writes[index].resolve({
			data: error ? null : { id: "a", updated_at: "ack" },
			error,
		}),
	);
describe("P2b rota real + grid real + P1 real", () => {
	it("ACK A não sobrescreve B/cor; writer captura campaign e envia B só depois", async () => {
		await open();
		fireEvent.click(plus());
		await waitFor(() => expect(mock.writes).toHaveLength(1));
		fireEvent.click(plus());
		fireEvent.click(
			screen.getByRole("button", { name: "Cor do grid #000000" }),
		);
		expect(mock.writes[0]).toMatchObject({
			patch: { grid_size: 71 },
			filters: { id: "a", campaign_id: "campaign" },
		});
		expect(
			(screen.getByLabelText("Tamanho da célula (px)") as HTMLInputElement)
				.value,
		).toBe("72");
		await ack(0);
		await waitFor(() => expect(mock.writes).toHaveLength(2));
		expect(mock.writes[1].patch).toEqual({
			grid_size: 72,
			grid_color: "#000000",
		});
		expect(useVTTStore.getState().scenes[0].gridSize).toBe(72);
		await ack(1);
	});
	it("RLS zero rows mantém B/erro só A; A→B→A e retry reaproveitam último delta", async () => {
		await open();
		fireEvent.click(plus());
		await waitFor(() => expect(mock.writes).toHaveLength(1));
		fireEvent.click(plus());
		await act(async () => mock.writes[0].resolve({ data: null, error: null }));
		expect((await screen.findByRole("alert")).textContent).toContain(
			"Não foi possível salvar",
		);
		expect(useVTTStore.getState().scenes[0].gridSize).toBe(72);
		act(() => useVTTStore.getState().setActiveSceneId("b"));
		expect(screen.queryByRole("alert")).toBeNull();
		act(() => useVTTStore.getState().setActiveSceneId("a"));
		expect(screen.getByRole("alert").textContent).toContain(
			"Não foi possível salvar",
		);
		fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
		await waitFor(() => expect(mock.writes).toHaveLength(2));
		expect(mock.writes[1].patch).toEqual({ grid_size: 72 });
		await ack(1);
		await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
	});
	it("scale aguarda grid e envia uma vez para A mesmo se ativar B antes do ACK", async () => {
		await open();
		fireEvent.click(plus());
		await waitFor(() => expect(mock.writes).toHaveLength(1));
		fireEvent.click(
			screen.getByRole("button", { name: "Aumentar escala do mapa" }),
		);
		expect(mock.rpc).toHaveLength(0);
		act(() => useVTTStore.getState().setActiveSceneId("b"));
		await ack(0);
		await waitFor(() => expect(mock.rpc).toHaveLength(1));
		expect(mock.rpc[0].args).toEqual({ p_scene_id: "a", p_factor: 1.05 });
		await act(async () =>
			mock.rpc[0].resolve({
				data: null,
				error: { code: "42501", message: "negado" },
			}),
		);
		expect(
			useVTTStore.getState().scenes.find((s) => s.id === "a")?.mapScale,
		).toBe(1);
		expect(useVTTStore.getState().activeSceneId).toBe("b");
	});
	it("resultado perdido exige leitura de cena/geometria e nunca repete fator", async () => {
		await open();
		fireEvent.click(
			screen.getByRole("button", { name: "Aumentar escala do mapa" }),
		);
		await waitFor(() => expect(mock.rpc).toHaveLength(1));
		await act(async () =>
			mock.rpc[0].resolve({
				data: null,
				error: { code: "", message: "network" },
			}),
		);
		expect(
			await screen.findByRole("button", { name: "Reconciliar" }),
		).toBeTruthy();
		mock.remoteScale = 1.05;
		fireEvent.click(screen.getByRole("button", { name: "Reconciliar" }));
		await waitFor(() =>
			expect(screen.queryByRole("button", { name: "Reconciliar" })).toBeNull(),
		);
		expect(mock.rpc).toHaveLength(1);
		expect(useVTTStore.getState().scenes[0].mapScale).toBe(1.05);
	});
});

it("GET inicial atrasado não apaga geometria relida após ACK da escala", async () => {
	mock.holdTokenRead = true;
	await open();
	await waitFor(() => expect(mock.tokenAnswers).toHaveLength(1));
	fireEvent.click(
		screen.getByRole("button", { name: "Aumentar escala do mapa" }),
	);
	await waitFor(() => expect(mock.rpc).toHaveLength(1));
	mock.remoteScale = 1.05;
	await act(async () => mock.rpc[0].resolve({ data: null, error: null }));
	await waitFor(() => expect(mock.tokenAnswers).toHaveLength(2));
	const token = {
		id: "token-a",
		scene_id: "a",
		name: "A",
		layer: "token",
		x: 105,
		y: 210,
		size_cells: 1,
		rotation: 0,
		elevation: 0,
		vision_range: 0,
		is_locked: false,
		is_hidden: false,
		controlled_by: [],
	};
	await act(async () => mock.tokenAnswers[1]({ data: [token], error: null }));
	await waitFor(() => expect(useVTTStore.getState().tokens[0]?.x).toBe(105));
	await act(async () =>
		mock.tokenAnswers[0]({ data: [{ ...token, x: 100, y: 200 }], error: null }),
	);
	expect(useVTTStore.getState().tokens[0]?.x).toBe(105);
	expect(mock.rpc).toHaveLength(1);
});

it("online enable pendente seguido de Revelar Tudo e 42501 produz ZERO clear/broadcast/persistence", async () => {
	const originalClear = useVTTStore.getState().clearFog;
	const clear = vi.fn(originalClear);
	useVTTStore.setState({ clearFog: clear });
	try {
		await open();
		act(() => useVTTStore.getState().setShowFogControls(true));
		fireEvent.click(screen.getByRole("button", { name: "Névoa Inativa" }));
		await waitFor(() => expect(mock.writes).toHaveLength(1));
		expect(useVTTStore.getState().scenes[0].fogEnabled).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "Revelar Tudo" }));
		await ack(0, { code: "42501", message: "negado" });
		expect({
			clear: clear.mock.calls.length,
			broadcast: mock.fogBroadcast.mock.calls.length,
			persistence: mock.fogPersistence.mock.calls.length,
		}).toEqual({ clear: 0, broadcast: 0, persistence: 0 });
	} finally {
		useVTTStore.setState({ clearFog: originalClear });
	}
});

it("online ACK do enable libera Revelar Tudo e cada efeito ocorre uma vez", async () => {
	const originalClear = useVTTStore.getState().clearFog;
	const clear = vi.fn(originalClear);
	useVTTStore.setState({ clearFog: clear });
	try {
		await open();
		act(() => useVTTStore.getState().setShowFogControls(true));
		fireEvent.click(screen.getByRole("button", { name: "Névoa Inativa" }));
		await waitFor(() => expect(mock.writes).toHaveLength(1));
		expect(
			screen
				.getByRole("button", { name: "Revelar Tudo" })
				.hasAttribute("disabled"),
		).toBe(true);
		await ack(0);
		const reveal = screen.getByRole("button", { name: "Revelar Tudo" });
		expect(reveal.hasAttribute("disabled")).toBe(false);
		fireEvent.click(reveal);
		expect({
			clear: clear.mock.calls.length,
			broadcast: mock.fogBroadcast.mock.calls.length,
			persistence: mock.fogPersistence.mock.calls.length,
		}).toEqual({ clear: 1, broadcast: 1, persistence: 1 });
	} finally {
		useVTTStore.setState({ clearFog: originalClear });
	}
});

it("retoma a importação sem duplicar a cena nem sobrescrever luzes salvas", async () => {
	rememberStudioDraft("campaign", "draft");
	vi.stubGlobal(
		"URL",
		class extends URL {
			static createObjectURL() {
				return "blob:studio";
			}
			static revokeObjectURL() {}
		},
	);
	const furniture = [
		{ kind: "chest", point: { x: 0.4, y: 0.3 }, size: 0.18, angle: 30 },
	];
	const water = [[10000, 25000, 30000, 50000]];
	const cryptFloor = {
		columns: 20,
		rows: 12,
		cells: [{ col: 3, row: 2, variant: 0.41, shaded: true }],
	};
	const surfaceEffects = [
		{
			id: "lava",
			kind: "lava",
			points: [
				{ x: 0.1, y: 0.2 },
				{ x: 0.6, y: 0.2 },
				{ x: 0.6, y: 0.7 },
			],
			intensity: 70,
			speed: 48,
		},
	];
	const sconce = {
		id: "light-new",
		sceneId: "draft",
		shape: "circle",
		source: "sconce",
		x: 32,
		y: 64,
		radius: 200,
		level: "bright",
		mountAngle: Math.PI,
	};
	mock.studioDraft.mockResolvedValue({
		id: "draft",
		campaignId: "campaign",
		name: "Cripta",
		file: new File(["map"], "cripta.webp"),
		width: 1000,
		height: 1000,
		walls: [],
		entryPoint: { x: 0.4, y: 0.65 },
		grid: { size: 64, visible: true },
		uploaded: {
			url: "https://example.com/cripta.webp",
			width: 1000,
			height: 1000,
		},
		environment: "cavern",
		initialVisibility: "exploration",
		ambientLight: "dim",
		ambiencePreset: "rain",
		lights: [{ ...sconce, id: "saved-before" }, sconce],
		cryptFloor,
		furniture,
		water,
		surfaceEffects,
	});
	mock.lightWrites
		.mockResolvedValueOnce({ error: { code: "503" } })
		.mockResolvedValueOnce({ error: null });
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Criar cena" }));
	expect((await screen.findByRole("alert")).textContent).toContain(
		"luzes ainda não foram gravadas",
	);
	fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
	await waitFor(() =>
		expect(useVTTStore.getState().activeSceneId).toBe("draft"),
	);
	expect(mock.studioSceneInsert).toMatchObject({
		studio_entry_x_ratio: 0.4,
		studio_entry_y_ratio: 0.65,
		studio_crypt_floor: cryptFloor,
		fog_enabled: true,
		fog_exploration: true,
	});
	expect(
		useVTTStore.getState().scenes.find(({ id }) => id === "draft")
			?.studioEntryPoint,
	).toEqual({ x: 0.4, y: 0.65 });
	expect(
		useVTTStore.getState().scenes.find(({ id }) => id === "draft")
			?.studioCryptFloor,
	).toEqual(cryptFloor);
	expect(mock.studioSceneInsert?.studio_environment).toBe("cavern");
	expect(mock.studioSceneInsert?.light_level).toBe("dim");
	expect(mock.studioSceneInsert?.ambience_preset).toBe("rain");
	expect(
		useVTTStore.getState().scenes.find(({ id }) => id === "draft")?.lightLevel,
	).toBe("dim");
	expect(mock.studioSceneInsert?.studio_water).toEqual(water);
	expect(mock.studioSceneInsert?.studio_surface_effects).toEqual(
		surfaceEffects,
	);
	expect(
		useVTTStore.getState().scenes.find(({ id }) => id === "draft")
			?.studioSurfaceEffects,
	).toEqual(surfaceEffects);
	expect(
		useVTTStore.getState().scenes.find(({ id }) => id === "draft")?.studioWater,
	).toEqual(water);
	expect(mock.studioSceneInsert?.studio_furniture).toEqual(furniture);
	expect(
		useVTTStore.getState().scenes.find(({ id }) => id === "draft")
			?.studioFurniture,
	).toEqual(furniture);
	expect(mock.lightWrites).toHaveBeenCalledTimes(2);
	expect(mock.lightWrites).toHaveBeenLastCalledWith([
		{
			id: "light-new",
			scene_id: "draft",
			shape: "circle",
			level: "bright",
			geometry: {
				x: 32,
				y: 64,
				radius: 200,
				source: "sconce",
				mountAngle: Math.PI,
			},
		},
	]);
	expect(
		useVTTStore.getState().scenes.filter(({ id }) => id === "draft"),
	).toHaveLength(1);
});

it("permite enquadrar retratos e seguir turnos visíveis sem enquadrar inimigos ocultos", async () => {
	mock.viewer = true;
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	const board = await screen.findByText("Tabuleiro 3D de campanha");
	const token: VTTToken = {
		id: "hero",
		sceneId: "a",
		name: "Batedora",
		layer: "token",
		x: 120,
		y: 230,
		rotation: 0,
		sizeCells: 1,
		elevation: 0,
		conditions: [],
		auras: [],
		visionRange: 6,
		isHidden: false,
		isLocked: false,
		controlledBy: ["gm"],
	};
	const foe = {
		...token,
		id: "foe",
		name: "Inimigo oculto",
		x: 600,
		isHidden: true,
	};
	const ally = { ...token, id: "ally", name: "Guardião", x: 320 };
	const combatants = [
		{ id: "first", tokenId: "hero", initiative: 18, dex: null, sortKey: 0 },
		{ id: "hidden", tokenId: "foe", initiative: 15, dex: null, sortKey: 1 },
		{ id: "third", tokenId: "ally", initiative: 12, dex: null, sortKey: 2 },
	];
	act(() => {
		useVTTStore.setState({ tokens: [token, foe, ally] });
		useCombatStore.setState({
			sceneId: "a",
			round: 1,
			turnId: "first",
			combatants,
		});
	});
	expect(board.getAttribute("data-focused-turn")).toBeNull();
	fireEvent.click(
		screen.getByRole("button", { name: "Enquadrar Batedora, iniciativa 18" }),
	);
	expect(mock.camera.focus).toHaveBeenCalledWith({ x: 120, y: 230 }, "hero");
	const follow = screen.getByRole("button", { name: "Seguir turnos" });
	fireEvent.click(follow);
	expect(follow.getAttribute("aria-pressed")).toBe("true");
	expect(board.getAttribute("data-focused-turn")).toBe("hero");
	act(() => useCombatStore.setState({ turnId: "hidden" }));
	expect(board.getAttribute("data-focused-turn")).toBeNull();
	expect(screen.queryByRole("button", { name: /Inimigo oculto/ })).toBeNull();
	act(() => useCombatStore.setState({ turnId: "third" }));
	expect(board.getAttribute("data-focused-turn")).toBe("ally");
	fireEvent.click(follow);
	expect(board.getAttribute("data-focused-turn")).toBeNull();
});

it("escolhe um alvo visível no mapa e volta para os ataques da miniatura que agiu", async () => {
	mock.viewer = true;
	mock.mapImage = "https://example.com/map.webp";
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	const board = await screen.findByText("Tabuleiro 3D de campanha");
	const attacker: VTTToken = {
		id: "archer",
		sceneId: "a",
		name: "Arqueira",
		layer: "token",
		x: 120,
		y: 230,
		rotation: 0,
		sizeCells: 1,
		elevation: 0,
		conditions: [],
		auras: [],
		visionRange: 6,
		isHidden: false,
		isLocked: false,
		controlledBy: ["gm"],
	};
	act(() =>
		useVTTStore.setState({
			tokens: [
				attacker,
				{ ...attacker, id: "guard", name: "Guardião", x: 240 },
				{ ...attacker, id: "secret", name: "Oculto", x: 380, isHidden: true },
			],
		}),
	);
	fireEvent.click(
		screen.getByRole("button", { name: "Miniatura de Arqueira" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Abrir ataques" }));
	fireEvent.click(screen.getByRole("button", { name: "Escolher no mapa" }));
	expect(
		screen.queryByRole("button", { name: "Miniatura de Oculto" }),
	).toBeNull();
	fireEvent.click(
		screen.getByRole("button", { name: "Miniatura de Arqueira" }),
	);
	expect(
		screen.getByRole("button", { name: "Mirar em Guardião, 3 m, Mira livre" }),
	).toBeTruthy();
	fireEvent.click(
		screen.getByRole("button", { name: "Miniatura de Guardião" }),
	);
	expect(
		(await screen.findByText("Painel de ataques aberto")).getAttribute(
			"data-target-id",
		),
	).toBe("guard");
	expect(board.getAttribute("data-attack-target")).toBe("guard");
	expect(useVTTStore.getState().selectedTokenIds).toEqual(["archer"]);
	fireEvent.click(screen.getByRole("button", { name: "Escolher no mapa" }));
	fireEvent.keyDown(window, { key: "Escape" });
	expect(
		screen.getByText("Painel de ataques aberto").getAttribute("data-target-id"),
	).toBe("guard");
});

it("importa o encontro como rascunho e reaproveita os mesmos IDs quando uma etapa falha", async () => {
	rememberStudioDraft("campaign", "draft");
	vi.stubGlobal(
		"URL",
		class extends URL {
			static createObjectURL() {
				return "blob:studio";
			}
			static revokeObjectURL() {}
		},
	);
	const clue = {
		id: "bilhete",
		scene_id: "draft",
		label: "Sarcófago",
		kind: "letter",
		title: "À próxima vigia",
		body: "O sino toca sob a água.",
		skill: "Investigação",
		difficulty: 12,
		x_ratio: 0.6,
		y_ratio: 0.2,
	};
	mock.studioDraft.mockResolvedValue({
		id: "draft",
		campaignId: "campaign",
		name: "Cripta",
		file: new File(["map"], "cripta.webp"),
		width: 2000,
		height: 1600,
		grid: { size: 100, visible: true },
		uploaded: {
			url: "https://example.com/cripta.webp",
			width: 1000,
			height: 800,
		},
		walls: [],
		environment: "crypt",
		play: {
			discoveries: [clue],
			enemies: [
				{
					id: "guardiao",
					name: "Guardião",
					point: { x: 0.7, y: 0.25 },
					figure: "guard",
					hp: 14,
					combat: {
						armorClass: 13,
						weaponName: "Lâmina enferrujada",
						damageType: "slashing",
					},
				},
			],
		},
	});
	mock.discoveryWrites.mockResolvedValue({ error: null });
	mock.enemySheetWrites
		.mockResolvedValueOnce({ error: { code: "503" } })
		.mockResolvedValueOnce({ data: { id: "guardiao" }, error: null });
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	expect(
		await screen.findByText("1 inimigo oculto · 1 pista privada"),
	).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
	expect((await screen.findByRole("alert")).textContent).toContain(
		"os inimigos ainda não foram gravados",
	);
	fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
	await waitFor(() =>
		expect(useVTTStore.getState().activeSceneId).toBe("draft"),
	);
	expect(mock.discoveryWrites).toHaveBeenCalledTimes(2);
	expect(mock.discoveryWrites).toHaveBeenLastCalledWith([clue], {
		defaultToNull: false,
		onConflict: "id",
		ignoreDuplicates: true,
	});
	expect(mock.enemySheetWrites.mock.calls[0]).toEqual(
		mock.enemySheetWrites.mock.calls[1],
	);
	expect(mock.enemySheetWrites).toHaveBeenLastCalledWith({
		p_retry_id: "guardiao",
		p_token: expect.objectContaining({
			id: "guardiao",
			scene_id: "draft",
			miniature_style: "guard",
			is_hidden: true,
			hp_current: 14,
			hp_max: 14,
			x: 700,
			y: 200,
		}),
		p_sheet: expect.objectContaining({
			characterName: "Guardião",
			armorClass: 13,
			health: 14,
			healthMax: 14,
			inventoryList: [
				expect.objectContaining({
					name: "Lâmina enferrujada",
					slot: "mainHand",
				}),
			],
		}),
	});
	expect(mock.enemyWrites).not.toHaveBeenCalled();
	expect(
		useVTTStore.getState().scenes.find(({ id }) => id === "draft")?.isActive,
	).toBe(false);
});

it("agrupa a aventura e recupera a pasta e as cenas se as passagens falharem", async () => {
	rememberStudioDraft("campaign", "estalagem");
	vi.stubGlobal(
		"URL",
		class extends URL {
			static createObjectURL() {
				return "blob:studio";
			}
			static revokeObjectURL() {}
		},
	);
	const map = {
		campaignId: "campaign",
		file: new File(["map"], "aventura.webp"),
		width: 1000,
		height: 800,
		grid: { size: 70, visible: true },
		uploaded: { url: "/aventura.webp", width: 1000, height: 800 },
		walls: [],
	};
	const passage = {
		id: "alcapao",
		scene_id: "estalagem",
		destination_scene_id: "cripta",
		label: "Descer pelo alçapão",
		x_ratio: 0.8,
		y_ratio: 0.4,
	};
	mock.studioDraft.mockResolvedValue({
		...map,
		id: "estalagem",
		name: "Estalagem",
		adventure: "O Sino sob a Água",
		linked: [{ ...map, id: "cripta", name: "Cripta" }],
		passages: [passage],
	});
	mock.studioPassages
		.mockResolvedValueOnce({ error: { code: "503" } })
		.mockResolvedValueOnce({ error: null });
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Criar cenas" }));
	expect((await screen.findByRole("alert")).textContent).toContain(
		"gravar as passagens",
	);
	fireEvent.click(screen.getByRole("button", { name: "Criar cenas" }));
	await waitFor(() => {
		expect(
			screen.queryByRole("dialog", { name: "O Sino sob a Água" }),
		).toBeNull();
		expect(useVTTStore.getState().activeSceneId).toBe("estalagem");
	});
	expect([...mock.studioFolders.values()]).toEqual([
		expect.objectContaining({ id: "estalagem", name: "O Sino sob a Água" }),
	]);
	expect([...mock.sceneInserts.values()]).toEqual([
		expect.objectContaining({
			id: "estalagem",
			folder_id: "estalagem",
			is_active: false,
		}),
		expect.objectContaining({
			id: "cripta",
			folder_id: "estalagem",
			is_active: false,
		}),
	]);
	expect(mock.studioPassages).toHaveBeenLastCalledWith([passage], {
		onConflict: "id",
		ignoreDuplicates: true,
	});
});

function publishedEnemy(id: string, x: number) {
	return {
		id,
		scene_id: "a",
		name: "Guardião",
		layer: "token",
		x,
		y: 200,
		size_cells: 1,
		rotation: 0,
		elevation: 0,
		vision_range: 6,
		is_locked: false,
		is_hidden: false,
		controlled_by: [],
		conditions: [],
		auras: [],
	};
}

it("mostra ao jogador um inimigo revelado pelo mestre sem recarregar a cena", async () => {
	mock.viewer = true;
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	await waitFor(() => expect(mock.receiveToken).toBeTypeOf("function"));
	act(() =>
		mock.receiveToken?.({
			eventType: "UPDATE",
			new: publishedEnemy("guard", 150),
		}),
	);
	expect(useVTTStore.getState().tokens).toEqual([
		expect.objectContaining({ id: "guard", x: 150, isHidden: false }),
	]);
});

it("recupera tokens perdidos na reconexão sem desfazer eventos mais recentes", async () => {
	mock.viewer = true;
	mock.holdTokenRead = true;
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	await waitFor(() => expect(mock.tokenAnswers).toHaveLength(1));
	await act(async () =>
		mock.tokenAnswers[0]({
			data: [publishedEnemy("guard", 100), publishedEnemy("departed", 80)],
			error: null,
		}),
	);
	act(() => mock.tokenStatus?.("SUBSCRIBED"));
	expect(mock.tokenAnswers).toHaveLength(1);

	act(() => {
		mock.tokenStatus?.("CHANNEL_ERROR");
		mock.tokenStatus?.("SUBSCRIBED");
	});
	await waitFor(() => expect(mock.tokenAnswers).toHaveLength(2));
	act(() => {
		mock.receiveToken?.({
			eventType: "UPDATE",
			new: publishedEnemy("guard", 250),
		});
		mock.receiveToken?.({ eventType: "DELETE", old: { id: "departed" } });
	});
	await act(async () =>
		mock.tokenAnswers[1]({
			data: [
				publishedEnemy("guard", 200),
				publishedEnemy("departed", 80),
				publishedEnemy("revealed-offline", 90),
			],
			error: null,
		}),
	);
	expect(useVTTStore.getState().tokens.map(({ id, x }) => [id, x])).toEqual([
		["guard", 250],
		["revealed-offline", 90],
	]);
});

it("recarrega só os tokens legíveis ao jogador quando o mestre oculta uma miniatura", async () => {
	mock.viewer = true;
	mock.holdTokenRead = true;
	render(
		<ToastProvider>
			<Page />
		</ToastProvider>,
	);
	await waitFor(() => expect(mock.tokenAnswers).toHaveLength(1));
	const companion = publishedEnemy("companheiro", 150);
	await act(async () =>
		mock.tokenAnswers[0]({
			data: [publishedEnemy("guard", 100), companion],
			error: null,
		}),
	);
	expect(useVTTStore.getState().tokens.map(({ id }) => id)).toEqual([
		"guard",
		"companheiro",
	]);
	await waitFor(() => expect(mock.tokenVisibility).toBeTypeOf("function"));
	act(() => mock.tokenVisibility?.({ payload: {} }));
	await waitFor(() => expect(mock.tokenAnswers).toHaveLength(2));
	await act(async () =>
		mock.tokenAnswers[1]({ data: [companion], error: null }),
	);
	expect(useVTTStore.getState().tokens.map(({ id }) => id)).toEqual([
		"companheiro",
	]);
});

it("preserva o destino de outro integrante do grupo durante a leitura após uma recusa", async () => {
	mock.mapImage = "https://example.com/portaria.webp";
	const responses = new Map<string, (value: unknown) => void>();
	mock.tokenUpdate.mockImplementation(
		(_patch, filters) =>
			new Promise((resolve) => responses.set(filters.id, resolve)),
	);
	await open();
	await waitFor(() => expect(mock.receiveToken).toBeTypeOf("function"));
	fireEvent.click(await screen.findByRole("button", { name: "Vista 3D" }));
	const first = publishedEnemy("first", 100);
	const second = publishedEnemy("second", 200);
	await act(async () => {
		for (const token of [first, second])
			mock.receiveToken?.({ eventType: "INSERT", new: token });
		useVTTStore.setState({
			selectedTokenIds: [first.id, second.id],
			activeTool: "select",
		});
	});
	mock.holdTokenRead = true;
	fireEvent.click(
		await screen.findByRole("button", { name: "Mover para destino de teste" }),
	);
	await waitFor(() => expect(responses.size).toBe(2));
	const destination = useVTTStore
		.getState()
		.tokens.find(({ id }) => id === second.id);
	expect(destination?.x).not.toBe(second.x);
	await act(async () =>
		responses.get(first.id)?.({ data: null, error: { code: "42501" } }),
	);
	await waitFor(() => expect(mock.tokenAnswers).toHaveLength(1));
	await act(async () =>
		mock.tokenAnswers[0]({ data: [first, second], error: null }),
	);
	expect(
		useVTTStore.getState().tokens.find(({ id }) => id === first.id)?.x,
	).toBe(first.x);
	expect(
		useVTTStore.getState().tokens.find(({ id }) => id === second.id)?.x,
	).toBe(destination?.x);
	await act(async () =>
		responses.get(second.id)?.({ data: { id: second.id }, error: null }),
	);
});

it.each([true, false])(
	"avisa a mesa apenas se o banco aceitou ocultar a miniatura (%s)",
	async (saved) => {
		let respond: (value: unknown) => void = () => {};
		mock.tokenUpdate.mockImplementation(
			() =>
				new Promise((resolve) => {
					respond = resolve;
				}),
		);
		await open();
		await waitFor(() => expect(mock.tokenVisibility).toBeTypeOf("function"));
		act(() => {
			mock.receiveToken?.({
				eventType: "INSERT",
				new: publishedEnemy("guard", 100),
			});
			useVTTStore.getState().setActiveTokenIdForMenu("guard");
		});
		fireEvent.click(screen.getByRole("button", { name: "Ocultar miniatura" }));
		expect(mock.tokenUpdate).toHaveBeenCalledWith(
			{ is_hidden: true },
			{ id: "guard", scene_id: "a" },
		);
		expect(mock.tokenVisibilitySent).not.toHaveBeenCalled();
		await act(async () =>
			respond(
				saved
					? { data: { id: "guard" }, error: null }
					: { data: null, error: { code: "42501" } },
			),
		);
		if (saved)
			expect(mock.tokenVisibilitySent).toHaveBeenCalledExactlyOnceWith(
				"vtt:campaign:a:gm",
				{ type: "broadcast", event: "token_visibility_changed", payload: {} },
			);
		else expect(mock.tokenVisibilitySent).not.toHaveBeenCalled();
	},
);
