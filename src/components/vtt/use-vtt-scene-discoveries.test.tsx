// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PlayerDiscovery } from "@/lib/vtt/discovery-sync";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTSceneDiscoveries } from "./use-vtt-scene-discoveries";

const api = vi.hoisted(() => ({
	staff: vi.fn(),
	player: vi.fn(),
	save: vi.fn(),
	attempt: vi.fn(),
}));
vi.mock("@/lib/vtt/discovery-sync", () => ({
	loadStaffDiscoveries: api.staff,
	loadPlayerDiscoveries: api.player,
	saveSceneDiscovery: api.save,
	attemptSceneDiscovery: api.attempt,
	removeSceneDiscovery: vi.fn(),
	isMissingDiscoveries: () => false,
	subscribeSceneDiscoveries: () => () => {},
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
}: {
	staff?: boolean;
	actor?: VTTToken;
}) {
	const discovery = useVTTSceneDiscoveries({
		enabled: true,
		scene,
		staff,
		token: actor,
		walls: NO_WALLS,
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
	expect(await screen.findByText("A busca não revelou a carta.")).toBeTruthy();
	expect(api.attempt).toHaveBeenCalledWith(scene.id, entry.id, token.id, {
		total: 6,
	});
	fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
	await waitFor(() =>
		expect(
			screen.queryByRole("button", { name: /Inspecionar Baú/ }),
		).toBeNull(),
	);
});
