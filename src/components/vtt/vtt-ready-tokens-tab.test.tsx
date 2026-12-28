// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	READY_TOKEN_GROUPS,
	READY_TOKENS,
	type ReadyToken,
} from "@/lib/vtt/ready-tokens";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";

vi.mock("@/lib/auth", () => ({
	useAuth: () => ({ session: { user: { id: "gm-1" } }, user: { id: "gm-1" } }),
}));
vi.mock("@/lib/image-storage", () => ({
	imageStorage: { upload: vi.fn(), delete: vi.fn(async () => {}) },
}));
vi.mock("@/components/ui/toast", () => ({
	useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
	showToast: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));

import { VTTReadyTokensTab } from "./vtt-ready-tokens-tab";
import { VTTRosterDrawer } from "./vtt-roster-drawer";

const scene = {
	id: "scene-1",
	campaignId: "camp-1",
	name: "Caverna",
	mapImageUrl: null,
	gridType: "square",
	gridSize: 70,
	gridColor: "#ffffff",
	gridOpacity: 0.2,
	gridScaleDistance: 1.5,
	gridScaleUnit: "m",
	width: 2000,
	height: 1400,
	fogEnabled: false,
	fogExploration: false,
	isActive: true,
	orderIndex: 0,
} as VTTScene;

type Spawn = (data: Partial<VTTToken>) => Promise<void>;

function renderDrawer(
	onSpawnToken: Spawn,
	isGM = true,
	tokens: VTTToken[] = [],
) {
	useVTTStore.setState({ isGM, showRosterDrawer: true, tokens });
	render(
		<VTTRosterDrawer
			scene={scene}
			onSpawnToken={onSpawnToken}
			onFocusPoint={vi.fn()}
			onSetSceneMap={vi.fn(async () => {})}
			onRemoveToken={vi.fn(async () => true)}
			initialTab={tokens.length ? "ready" : undefined}
		/>,
	);
}

const openReady = () =>
	fireEvent.click(screen.getByRole("button", { name: "Prontos" }));
const tokenButton = (name: RegExp) => screen.getByRole("button", { name });

beforeEach(() => {
	useVTTStore.setState({ isGM: false, showRosterDrawer: false, tokens: [] });
});
afterEach(cleanup);

describe("aba Prontos (componente)", () => {
	type Place = (token: ReadyToken, copies: number) => Promise<number>;
	function renderTab(search = "", onPlace = vi.fn<Place>(async () => 1)) {
		render(
			<VTTReadyTokensTab
				search={search}
				searchEmpty={<p>Nada encontrado</p>}
				busy={false}
				pendingId={null}
				onPlace={onPlace}
			/>,
		);
		return onPlace;
	}

	it("mostra os seis grupos como seções e todos os tokens", () => {
		renderTab();
		for (const { label } of READY_TOKEN_GROUPS)
			expect(screen.getByRole("region", { name: label })).toBeTruthy();
		expect(screen.getAllByRole("listitem")).toHaveLength(READY_TOKENS.length);
		const goblin = tokenButton(/^Colocar Goblin,/);
		expect(goblin.textContent).toBe("GoblinPV 7 · Pequeno");
		expect(goblin.querySelector("img")?.getAttribute("src")).toBe(
			"/vtt-tokens/goblin.webp",
		);
	});

	it("a busca filtra tokens e esconde os grupos vazios", () => {
		renderTab("esquel");
		expect(screen.getAllByRole("listitem")).toHaveLength(2);
		expect(screen.getByRole("region", { name: "Mortos-vivos" })).toBeTruthy();
		expect(screen.queryByRole("region", { name: "Heróis" })).toBeNull();
	});

	it("busca sem resultado mostra o vazio da biblioteca", () => {
		renderTab("zzz");
		expect(screen.getByText("Nada encontrado")).toBeTruthy();
		expect(screen.queryAllByRole("listitem")).toHaveLength(0);
	});

	it("o passo de quantidade vai de 1 a 8 e segue no pedido", async () => {
		const onPlace = renderTab(
			"",
			vi.fn<Place>(async (_token, copies) => copies),
		);
		const less = screen.getByRole("button", { name: "Um a menos" });
		const more = screen.getByRole("button", { name: "Um a mais" });
		expect((less as HTMLButtonElement).disabled).toBe(true);
		for (let i = 0; i < 10; i++) fireEvent.click(more);
		expect(screen.getByRole("status", { name: "Quantos" }).textContent).toBe(
			"8",
		);
		expect((more as HTMLButtonElement).disabled).toBe(true);
		fireEvent.click(less);
		fireEvent.click(tokenButton(/^Colocar 7 × Lobo,/));
		await waitFor(() => expect(onPlace).toHaveBeenCalledTimes(1));
		expect(onPlace).toHaveBeenCalledWith(
			expect.objectContaining({ id: "lobo" }),
			7,
		);
		expect(await screen.findByText("7 × Lobo na cena.")).toBeTruthy();
	});

	it("ocupado: nada clicável, e o token em curso avisa", () => {
		render(
			<VTTReadyTokensTab
				search="orc"
				searchEmpty={null}
				busy
				pendingId="ready:orc"
				onPlace={vi.fn(async () => 1)}
			/>,
		);
		const orc = tokenButton(/^Colocar Orc,/) as HTMLButtonElement;
		expect(orc.disabled).toBe(true);
		expect(orc.textContent).toContain("Colocando…");
	});
});

describe("aba Prontos na Biblioteca da mesa", () => {
	it("só o mestre vê a aba, antes de Criar", () => {
		renderDrawer(vi.fn(async () => {}));
		const tabs = within(
			screen.getByRole("navigation", { name: "Conteúdo da biblioteca" }),
		)
			.getAllByRole("button")
			.map((button) => button.textContent);
		expect(tabs.indexOf("Prontos")).toBeGreaterThan(-1);
		expect(tabs.indexOf("Prontos")).toBe(tabs.indexOf("Criar") - 1);
		cleanup();
		renderDrawer(
			vi.fn(async () => {}),
			false,
		);
		expect(screen.queryByRole("button", { name: "Prontos" })).toBeNull();
	});

	it("um clique coloca o token com imagem, PV e tamanho do catálogo", async () => {
		const onSpawnToken = vi.fn<Spawn>(async () => {});
		renderDrawer(onSpawnToken);
		openReady();
		fireEvent.click(tokenButton(/^Colocar Ogro,/));
		await waitFor(() => expect(onSpawnToken).toHaveBeenCalledTimes(1));
		expect(onSpawnToken).toHaveBeenCalledWith(
			expect.objectContaining({
				name: "Ogro",
				avatarUrl: "/vtt-tokens/ogro.webp",
				hpCurrent: 59,
				hpMax: 59,
				sizeCells: 2,
				sceneId: "scene-1",
				layer: "token",
			}),
		);
		// A aba continua aberta para montar o encontro.
		expect(await screen.findByText("Ogro está na cena.")).toBeTruthy();
		expect(
			screen
				.getByRole("button", { name: "Prontos" })
				.getAttribute("aria-pressed"),
		).toBe("true");
	});

	it("a busca da biblioteca filtra os prontos", async () => {
		renderDrawer(vi.fn(async () => {}));
		openReady();
		fireEvent.change(screen.getByLabelText("Buscar na biblioteca"), {
			target: { value: "Dragão" },
		});
		await waitFor(() =>
			expect(screen.getAllByRole("listitem")).toHaveLength(1),
		);
		expect(tokenButton(/^Colocar Dragão,/)).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Buscar na biblioteca"), {
			target: { value: "xyzw" },
		});
		expect(await screen.findByText('Nada encontrado para "xyzw"')).toBeTruthy();
	});

	it("várias cópias saem numeradas e cada uma numa casa", async () => {
		const onSpawnToken = vi.fn<Spawn>(async () => {});
		renderDrawer(onSpawnToken);
		openReady();
		const more = screen.getByRole("button", { name: "Um a mais" });
		fireEvent.click(more);
		fireEvent.click(more);
		fireEvent.click(tokenButton(/^Colocar 3 × Goblin,/));
		await waitFor(() => expect(onSpawnToken).toHaveBeenCalledTimes(3));
		const calls = onSpawnToken.mock.calls.map(([data]) => data);
		expect(calls.map(({ name }) => name)).toEqual([
			"Goblin 1",
			"Goblin 2",
			"Goblin 3",
		]);
		const cells = new Set(calls.map(({ x, y }) => `${x}:${y}`));
		expect(cells.size).toBe(3);
		for (const data of calls)
			expect(data.avatarUrl).toBe("/vtt-tokens/goblin.webp");
	});

	it("continua a numeração dos que já estão na cena", async () => {
		const onSpawnToken = vi.fn<Spawn>(async () => {});
		// Abre direto em Prontos: a lista "Na cena" não precisa desta peça.
		renderDrawer(onSpawnToken, true, [
			{
				id: "t1",
				sceneId: "scene-1",
				name: "Goblin 2",
				x: 35,
				y: 35,
				sizeCells: 1,
				layer: "token",
				controlledBy: [],
			} as unknown as VTTToken,
		]);
		fireEvent.click(tokenButton(/^Colocar Goblin,/));
		await waitFor(() => expect(onSpawnToken).toHaveBeenCalledTimes(1));
		expect(onSpawnToken.mock.calls[0][0].name).toBe("Goblin 3");
	});

	it("falha no meio: diz quantos entraram e mostra o erro", async () => {
		const onSpawnToken = vi
			.fn<Spawn>()
			.mockResolvedValueOnce(undefined)
			.mockRejectedValueOnce(new Error("Sem conexão."));
		renderDrawer(onSpawnToken);
		openReady();
		fireEvent.click(screen.getByRole("button", { name: "Um a mais" }));
		fireEvent.click(screen.getByRole("button", { name: "Um a mais" }));
		fireEvent.click(tokenButton(/^Colocar 3 × Lobo,/));
		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toBe("1 de 3 na cena. Sem conexão.");
		expect(onSpawnToken).toHaveBeenCalledTimes(2);
		expect(screen.queryByText(/× Lobo na cena\./)).toBeNull();
	});
});
