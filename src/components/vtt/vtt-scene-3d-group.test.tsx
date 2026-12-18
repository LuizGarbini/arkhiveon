// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useCombatStore } from "@/lib/vtt/combat-store";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { WallPoint } from "@/lib/vtt/walls";
import { VTTScene3D } from "./vtt-scene-3d";

vi.mock("@/components/vtt-v2/studio-table-3d", () => ({
	default: ({
		onToken,
		onPoint,
		onMarquee,
		selected,
	}: {
		onToken: (id: string, additive: boolean) => void;
		onPoint: (point: WallPoint, pointerType: string) => void;
		onMarquee?: (ids: string[]) => void;
		selected: string[];
	}) => (
		<>
			<button
				type="button"
				aria-pressed={selected.includes("hero")}
				onClick={(event) => onToken("hero", event.shiftKey)}
			>
				Selecionar batedora
			</button>
			<button
				type="button"
				aria-pressed={selected.includes("guard")}
				onClick={(event) => onToken("guard", event.shiftKey)}
			>
				Selecionar guarda
			</button>
			<button
				type="button"
				onClick={() => onPoint({ x: 280, y: 120 }, "touch")}
			>
				Tocar no destino
			</button>
			<button
				type="button"
				onClick={() => onPoint({ x: 440, y: 120 }, "touch")}
			>
				Tocar no segundo destino
			</button>
			<button
				type="button"
				onClick={() => onMarquee?.(["guard", "locked", "decoration"])}
			>
				Arrastar seleção
			</button>
		</>
	),
}));
vi.mock("@/lib/vtt/move-sync", () => ({ recordMove: vi.fn() }));
vi.mock("./vtt-board-hp", () => ({ VTTBoardHp: () => null }));
vi.mock("./vtt-board-attacks", () => ({ VTTBoardAttacks: () => null }));
vi.mock("./use-vtt-scene-passages", () => ({
	useVTTScenePassages: () => ({
		place: () => false,
		markers: [],
		isPlacing: false,
	}),
}));

const scene: VTTScene = {
	id: "gatehouse",
	campaignId: "mesa",
	name: "Portaria",
	mapImageUrl: "/mapa.webp",
	gridType: "square",
	gridSize: 80,
	gridColor: "#fff",
	gridOpacity: 0.2,
	gridScaleDistance: 1.5,
	gridScaleUnit: "m",
	gridOffsetX: 0,
	gridOffsetY: 0,
	mapScale: 1,
	width: 1920,
	height: 1280,
	fogEnabled: false,
	fogExploration: false,
	isActive: true,
	orderIndex: 0,
};
const hero: VTTToken = {
	id: "hero",
	sceneId: scene.id,
	name: "Batedora",
	layer: "token",
	x: 120,
	y: 120,
	sizeCells: 1,
	rotation: 0,
	elevation: 0,
	conditions: [],
	auras: [],
	visionRange: 0,
	isLocked: false,
	isHidden: false,
	controlledBy: [],
};
const guard = { ...hero, id: "guard", name: "Guarda", x: 200, y: 200 };
const initial = useVTTStore.getState();
const initialCombat = useCombatStore.getState();

afterEach(() => {
	cleanup();
	useVTTStore.setState(initial, true);
	useCombatStore.setState(initialCombat, true);
});

it("seleciona várias miniaturas por toque e envia uma movimentação conjunta após confirmação", async () => {
	const store = useVTTStore.getState();
	store.setActiveSceneId(scene.id);
	store.setIsGM(true);
	store.setTokens([hero, guard]);
	const write = vi.fn().mockResolvedValue(true);
	const broadcast = vi.fn();

	render(
		<VTTScene3D
			scene={scene}
			userId="gm"
			authorName={null}
			characterOwners={[]}
			avatars={new Map()}
			onUpdateToken={write}
			onBroadcastMove={broadcast}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Selecionar batedora" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Selecionar grupo" }));
	fireEvent.click(screen.getByRole("button", { name: "Selecionar guarda" }));
	expect(screen.getByText("2 tokens selecionados")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Concluir seleção" }));

	fireEvent.click(screen.getByRole("button", { name: "Tocar no destino" }));
	expect(write).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Mover grupo" }));

	expect(broadcast).toHaveBeenCalledExactlyOnceWith([
		{
			tokenId: "hero",
			x: 280,
			y: 120,
			// Mesmo em linha reta, a rota evita que quem observa corte a curva anterior.
			path: [
				{ x: 120, y: 120 },
				{ x: 280, y: 120 },
			],
		},
		{
			tokenId: "guard",
			x: 360,
			y: 200,
			path: [
				{ x: 200, y: 200 },
				{ x: 360, y: 200 },
			],
		},
	]);
	expect(write.mock.calls.map(([id]) => id)).toEqual(["hero", "guard"]);
	expect(useVTTStore.getState().tokens.map(({ x, y }) => [x, y])).toEqual([
		[280, 120],
		[360, 200],
	]);
});

it("devolve e retransmite apenas o token cujo movimento foi recusado", async () => {
	const store = useVTTStore.getState();
	store.setActiveSceneId(scene.id);
	store.setIsGM(true);
	store.setTokens([hero, guard]);
	store.setSelectedTokenIds([hero.id, guard.id]);
	const write = vi.fn(async (id: string) => id === hero.id);
	const broadcast = vi.fn();
	render(
		<VTTScene3D
			scene={scene}
			userId="gm"
			authorName={null}
			characterOwners={[]}
			avatars={new Map()}
			onUpdateToken={write}
			onBroadcastMove={broadcast}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Tocar no destino" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Mover grupo" }));
	await screen.findByText(/Alguns tokens voltaram/);
	expect(useVTTStore.getState().tokens.map(({ x, y }) => [x, y])).toEqual([
		[280, 120],
		[200, 200],
	]);
	expect(broadcast).toHaveBeenNthCalledWith(1, [
		{
			tokenId: "hero",
			x: 280,
			y: 120,
			// Mesmo em linha reta, a rota evita que quem observa corte a curva anterior.
			path: [
				{ x: 120, y: 120 },
				{ x: 280, y: 120 },
			],
		},
		{
			tokenId: "guard",
			x: 360,
			y: 200,
			path: [
				{ x: 200, y: 200 },
				{ x: 360, y: 200 },
			],
		},
	]);
	expect(broadcast).toHaveBeenNthCalledWith(2, [
		{ tokenId: "guard", x: 200, y: 200 },
	]);
});

it.each([false, true])(
	"mantém o destino recente até o resultado da posição mais nova (confirmada: %s)",
	async (accepted) => {
		const store = useVTTStore.getState();
		store.setActiveSceneId(scene.id);
		store.setIsGM(true);
		store.setTokens([hero, guard]);
		store.setSelectedTokenIds([hero.id, guard.id]);
		const settle: ((ok: boolean) => void)[] = [];
		const write = vi.fn((id: string) =>
			id === guard.id
				? Promise.resolve(true)
				: new Promise<boolean>((resolve) => settle.push(resolve)),
		);
		const broadcast = vi.fn();
		render(
			<VTTScene3D
				scene={scene}
				userId="gm"
				authorName={null}
				characterOwners={[]}
				avatars={new Map()}
				onUpdateToken={write}
				onBroadcastMove={broadcast}
				onBroadcastTemplate={vi.fn()}
			/>,
		);
		fireEvent.click(
			await screen.findByRole("button", { name: "Tocar no destino" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Mover grupo" }));
		fireEvent.click(
			screen.getByRole("button", { name: "Tocar no segundo destino" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Mover grupo" }));
		await act(async () => settle[0]?.(false));
		expect(useVTTStore.getState().tokens[0].x).toBe(440);
		expect(broadcast).toHaveBeenCalledTimes(2);
		await act(async () => settle[1]?.(accepted));
		expect(useVTTStore.getState().tokens[0].x).toBe(accepted ? 440 : 120);
		expect(broadcast).toHaveBeenCalledTimes(accepted ? 2 : 3);
		if (!accepted)
			expect(broadcast).toHaveBeenLastCalledWith([
				{ tokenId: "hero", x: 120, y: 120 },
			]);
	},
);

it("copia a formação no teclado e usa o fluxo da mesa para colar e excluir", async () => {
	const store = useVTTStore.getState();
	store.setActiveSceneId(scene.id);
	store.setIsGM(true);
	store.setTokens([hero, guard]);
	store.setSelectedTokenIds([hero.id, guard.id]);
	const paste = vi.fn().mockResolvedValue(true);
	const confirmDelete = vi.fn();

	render(
		<>
			<input aria-label="Anotações" />
			<VTTScene3D
				scene={scene}
				userId="gm"
				authorName={null}
				characterOwners={[]}
				avatars={new Map()}
				onUpdateToken={vi.fn()}
				onPasteTokens={paste}
				onRequestDeleteTokens={confirmDelete}
				onBroadcastMove={vi.fn()}
				onBroadcastTemplate={vi.fn()}
			/>
		</>,
	);
	await screen.findByRole("button", { name: "Selecionar batedora" });
	const input = screen.getByLabelText("Anotações");
	input.focus();
	fireEvent.keyDown(input, { key: "c", ctrlKey: true });
	fireEvent.keyDown(input, { key: "Delete" });
	expect(useVTTStore.getState().tokenClipboard).toBeNull();
	expect(confirmDelete).not.toHaveBeenCalled();

	input.blur();
	fireEvent.keyDown(document.body, { key: "c", ctrlKey: true });
	expect(useVTTStore.getState().tokenClipboard?.tokens).toHaveLength(2);
	fireEvent.keyDown(document.body, { key: "v", ctrlKey: true });
	await waitFor(() => expect(paste).toHaveBeenCalledTimes(1));
	expect(paste.mock.calls[0][0]).toHaveLength(2);
	fireEvent.keyDown(document.body, { key: "Delete" });
	expect(confirmDelete).toHaveBeenCalledTimes(1);
	expect(useVTTStore.getState().tokens).toEqual([hero, guard]);
});

it("acrescenta ao grupo as miniaturas da área que podem ser movimentadas", async () => {
	const store = useVTTStore.getState();
	store.setActiveSceneId(scene.id);
	store.setIsGM(true);
	store.setTokens([
		hero,
		guard,
		{ ...guard, id: "locked", isLocked: true },
		{ ...guard, id: "decoration", layer: "map" },
	]);
	store.setSelectedTokenIds([hero.id]);
	render(
		<VTTScene3D
			scene={scene}
			userId="gm"
			authorName={null}
			characterOwners={[]}
			avatars={new Map()}
			onUpdateToken={vi.fn()}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(
		await screen.findByRole("button", { name: "Arrastar seleção" }),
	);
	expect(useVTTStore.getState().selectedTokenIds).toEqual([hero.id, guard.id]);
	expect(screen.getByText("2 tokens selecionados")).toBeTruthy();
});

it("revela inimigos e adiciona à iniciativa apenas a seleção que ficou visível", async () => {
	const store = useVTTStore.getState();
	store.setActiveSceneId(scene.id);
	store.setIsGM(true);
	store.setTokens([
		hero,
		{ ...guard, isHidden: true, layer: "gm" },
		{ ...guard, id: "other-guard", isHidden: true },
		{ ...guard, id: "scenery", layer: "map" },
	]);
	store.setSelectedTokenIds(["hero", "guard", "other-guard", "scenery"]);
	const addTokens = vi.fn().mockResolvedValue(true);
	useCombatStore.setState({ sceneId: scene.id, status: "ready", addTokens });
	const write = vi.fn(async (id: string, patch: Partial<VTTToken>) => {
		if (id === "other-guard") return false;
		useVTTStore.getState().updateToken(id, patch);
		return true;
	});

	render(
		<VTTScene3D
			scene={scene}
			userId="gm"
			authorName={null}
			characterOwners={[]}
			avatars={new Map()}
			onUpdateToken={write}
			onBroadcastMove={vi.fn()}
			onBroadcastTemplate={vi.fn()}
		/>,
	);
	fireEvent.click(await screen.findByRole("button", { name: "Mais" }));
	fireEvent.click(
		await screen.findByRole("menuitem", { name: "Revelar e rolar iniciativa" }),
	);
	await waitFor(() => expect(useCombatStore.getState().panelOpen).toBe(true));
	expect(write.mock.calls).toEqual([
		["guard", { isHidden: false, layer: "token" }, { quiet: true }],
		["other-guard", { isHidden: false }, { quiet: true }],
	]);
	expect(addTokens).toHaveBeenCalledExactlyOnceWith(["hero", "guard"], "roll");
	expect(
		await screen.findByText("Algumas miniaturas ainda não foram reveladas."),
	).toBeTruthy();
	expect(useVTTStore.getState().selectedTokenIds).toEqual([
		"hero",
		"guard",
		"other-guard",
		"scenery",
	]);
});

it("reúne os atalhos de cena no celular e libera a seleção ao sair do menu", async () => {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query.includes("639px"),
		media: query,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	}));
	try {
		const store = useVTTStore.getState();
		store.setActiveSceneId(scene.id);
		store.setIsGM(true);
		store.setTokens([hero, guard]);
		const preview = vi.fn();
		render(
			<VTTScene3D
				scene={scene}
				userId="gm"
				authorName={null}
				characterOwners={[]}
				avatars={new Map()}
				onUpdateToken={vi.fn()}
				onBroadcastMove={vi.fn()}
				onBroadcastTemplate={vi.fn()}
				gmTools={
					<button type="button" onClick={preview}>
						Prévia do jogador
					</button>
				}
				renderToolbar={(commands) => <nav>{commands}</nav>}
			/>,
		);
		const trigger = await screen.findByRole("button", { name: "Cena" });
		expect(
			screen.queryByRole("button", { name: "Prévia do jogador" }),
		).toBeNull();
		expect(
			screen.queryByRole("button", { name: "Selecionar grupo" }),
		).toBeNull();
		fireEvent.click(trigger);
		expect(
			await screen.findByRole("button", { name: "Selecionar grupo" }),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Prévia do jogador" }));
		expect(preview).toHaveBeenCalledOnce();
		await waitFor(() =>
			expect(
				screen.queryByRole("button", { name: "Prévia do jogador" }),
			).toBeNull(),
		);
		fireEvent.click(
			screen.getByRole("button", { name: "Selecionar batedora" }),
		);
		expect(useVTTStore.getState().selectedTokenIds).toEqual(["hero"]);
	} finally {
		vi.unstubAllGlobals();
	}
});
