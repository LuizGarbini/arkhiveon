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
import type { VTTScene, VTTSceneFolder } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { COMPACT_TABLE } from "./use-compact-table";
import { VTTSceneBar } from "./vtt-scene-bar";

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		children,
		className,
		"aria-label": ariaLabel,
	}: {
		children?: ReactNode;
		className?: string;
		"aria-label"?: string;
	}) => (
		<a href="/dashboard" className={className} aria-label={ariaLabel}>
			{children}
		</a>
	),
}));

const v2 = vi.hoisted(() => ({ access: vi.fn<() => boolean | null>() }));
vi.mock("@/lib/vtt/vtt-v2-access", () => ({
	useVttV2Access: () => v2.access(),
}));

beforeEach(() => v2.access.mockReturnValue(true));
afterEach(cleanup);

function scene(
	over: Partial<VTTScene> & Pick<VTTScene, "id" | "name">,
): VTTScene {
	return {
		campaignId: "camp",
		gridType: "square",
		gridSize: 70,
		gridColor: "white",
		gridOpacity: 0.2,
		gridScaleDistance: 1.5,
		gridScaleUnit: "m",
		gridOffsetX: 0,
		gridOffsetY: 0,
		mapScale: 1,
		width: 800,
		height: 600,
		fogEnabled: false,
		fogExploration: true,
		isActive: false,
		orderIndex: 0,
		...over,
	};
}

const masmorra: VTTSceneFolder = {
	id: "masmorra",
	campaignId: "camp",
	name: "Masmorra",
	orderIndex: 0,
};

function renderBar(
	reconnecting = false,
	access?: Parameters<typeof VTTSceneBar>[0]["staffAccess"],
	onMasterLayer?: () => void,
	loadingScenes = false,
) {
	const onOpenJournal = vi.fn();
	const onMoveScene = vi.fn().mockResolvedValue(undefined);
	const onEditScene = vi.fn().mockResolvedValue(true);
	const onCreateFolder = vi.fn().mockResolvedValue(undefined);
	const onRenameFolder = vi.fn().mockResolvedValue(undefined);
	const onDeleteFolder = vi.fn().mockResolvedValue(undefined);
	render(
		<VTTSceneBar
			reconnecting={reconnecting}
			staffAccess={access}
			loadingScenes={loadingScenes}
			onMasterLayer={onMasterLayer}
			campaignId="camp"
			campaignName="Campanha"
			onCreateScene={vi.fn().mockResolvedValue(undefined)}
			onActivateScene={vi.fn().mockResolvedValue(undefined)}
			onDeleteScene={vi.fn().mockResolvedValue(undefined)}
			onEditScene={onEditScene}
			onCreateFolder={onCreateFolder}
			onRenameFolder={onRenameFolder}
			onDeleteFolder={onDeleteFolder}
			onMoveScene={onMoveScene}
			onOpenJournal={onOpenJournal}
		/>,
	);
	return {
		onOpenJournal,
		onMoveScene,
		onCreateFolder,
		onRenameFolder,
		onDeleteFolder,
		onEditScene,
	};
}

beforeEach(() => {
	useVTTStore.setState({
		isGM: true,
		isCoGM: false,
		scenes: [],
		sceneFolders: [],
		activeSceneId: null,
	});
});

it("aguarda o canal da mesa mesmo quando o navegador já recuperou a rede", () => {
	useVTTStore.setState({
		scenes: [scene({ id: "cripta", name: "Cripta", isActive: true })],
		activeSceneId: "cripta",
	});
	renderBar(true);
	expect(screen.getByText("Reconectando…")).toBeTruthy();
	expect(screen.queryByText("Jogadores veem: Cripta")).toBeNull();
});

it("mostra quando o navegador perde a conexão e volta ao estado da mesa ao reconectar", () => {
	const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
	try {
		useVTTStore.setState({
			scenes: [scene({ id: "cripta", name: "Cripta", isActive: true })],
			activeSceneId: "cripta",
		});
		renderBar();
		expect(screen.getByText("Jogadores veem: Cripta")).toBeTruthy();

		online.mockReturnValue(false);
		fireEvent(window, new Event("offline"));
		expect(screen.getByText("Sem conexão")).toBeTruthy();
		expect(screen.queryByText("Jogadores veem: Cripta")).toBeNull();

		online.mockReturnValue(true);
		fireEvent(window, new Event("online"));
		expect(screen.getByText("Jogadores veem: Cripta")).toBeTruthy();
	} finally {
		online.mockRestore();
	}
});

it("abre o Diário pelo cabeçalho mesmo sem uma cena publicada para o jogador", () => {
	useVTTStore.setState({ isGM: false });
	const { onOpenJournal } = renderBar();
	fireEvent.click(screen.getByRole("button", { name: "Diário da campanha" }));
	expect(onOpenJournal).toHaveBeenCalledTimes(1);
});

describe("acesso ao VTT v2", () => {
	it("aguarda a cena ao trocar de função antes de sugerir a criação de uma nova", () => {
		renderBar(false, undefined, undefined, true);
		expect(screen.getByText("Conectando à cena…")).toBeTruthy();
		expect(screen.queryByText("Nenhuma cena em jogo")).toBeNull();
		expect(screen.queryByText(/Sua história começa com uma cena/)).toBeNull();
		expect(screen.queryByRole("button", { name: "Nova cena" })).toBeNull();
	});
	it("explica ao co-mestre como pedir acesso sem oferecer controles do titular", async () => {
		useVTTStore.setState({ isGM: false, isCoGM: true });
		renderBar(false, { role: "editor" }, vi.fn());
		fireEvent.click(
			screen.getByRole("button", { name: "Mais opções da mesa" }),
		);
		fireEvent.click(
			await screen.findByRole("menuitem", { name: /Meu acesso ao VTT/ }),
		);
		const modal = within(
			await screen.findByRole("dialog", { name: "Você é co-mestre" }),
		);
		expect(modal.getByText(/Peça ao titular/)).toBeTruthy();
		expect(modal.queryByRole("combobox")).toBeNull();
		expect(modal.queryByRole("button", { name: /Abrir camada/ })).toBeNull();
	});
	it("identifica a delegação e abre a camada sem permitir outra delegação", async () => {
		const onLayer = vi.fn();
		renderBar(false, { role: "delegate" }, onLayer);
		expect(screen.getByText("Segundo mestre")).toBeTruthy();
		fireEvent.click(
			screen.getByRole("button", { name: "Mais opções da mesa" }),
		);
		fireEvent.click(
			await screen.findByRole("menuitem", { name: /Meu acesso ao VTT/ }),
		);
		const modal = within(
			await screen.findByRole("dialog", { name: "Você é o segundo mestre" }),
		);
		expect(modal.queryByRole("combobox")).toBeNull();
		fireEvent.click(
			modal.getByRole("button", { name: "Abrir camada do mestre em 2D" }),
		);
		expect(onLayer).toHaveBeenCalledOnce();
		expect(screen.queryByRole("dialog")).toBeNull();
	});

	it("oferece a Beta da mesma campanha no menu para jogadores", async () => {
		useVTTStore.setState({ isGM: false });
		renderBar();
		expect(screen.queryByText("Editor de mapas")).toBeNull();
		fireEvent.click(
			screen.getByRole("button", { name: "Mais opções da mesa" }),
		);
		const link = await screen.findByRole("menuitem", {
			name: "Editor de mapas, Beta, em nova aba",
		});
		expect(link.getAttribute("href")).toBe("/vtt-v2.html?campanha=camp");
		expect(link.getAttribute("target")).toBe("_blank");
		expect(
			screen.queryByRole("menuitem", {
				name: /Meu acesso|Segundo mestre|Aventuras prontas/,
			}),
		).toBeNull();
		expect(screen.getByRole("heading", { name: "Campanha" })).toBeDefined();
	});
});

it.each([
	["sem a Mesa V2", false],
	["enquanto a liberação é verificada", null],
])("%s, o menu não mostra nenhuma entrada da V2", async (_caso, access) => {
	v2.access.mockReturnValue(access);
	useVTTStore.setState({ isGM: true });
	renderBar();
	fireEvent.click(screen.getByRole("button", { name: "Mais opções da mesa" }));
	await screen.findByRole("menu");
	expect(
		screen.queryByRole("menuitem", {
			name: /Aventuras prontas|Editor de mapas/,
		}),
	).toBeNull();
	expect(document.querySelector('a[href*="vtt-v2.html"]')).toBeNull();
});

it("leva o mestre direto às aventuras prontas", async () => {
	useVTTStore.setState({ isGM: true });
	renderBar();
	fireEvent.click(screen.getByRole("button", { name: "Mais opções da mesa" }));
	const link = await screen.findByRole("menuitem", {
		name: /Aventuras prontas/,
	});
	expect(link.getAttribute("href")).toBe(
		"/vtt-v2.html?campanha=camp&abrir=aventuras",
	);
});

it("para o jogador, a barra diz a cena em jogo, não o que ele mesmo vê", () => {
	useVTTStore.setState({
		isGM: false,
		scenes: [scene({ id: "cripta", name: "Cripta", isActive: true })],
		activeSceneId: "cripta",
	});
	renderBar();
	expect(screen.getByText("Em jogo: Cripta")).toBeTruthy();
	expect(screen.queryByText(/Jogadores veem/)).toBeNull();
});

describe("barra de cenas em pastas", () => {
	it("salva o novo nome na cena selecionada sem trocar o mapa existente", async () => {
		useVTTStore.setState({
			scenes: [
				scene({ id: "cripta", name: "Cripta", mapImageUrl: "/cripta.webp" }),
			],
			activeSceneId: "cripta",
		});
		const { onEditScene } = renderBar();
		fireEvent.click(screen.getByRole("button", { name: "Editar cena" }));
		const dialog = screen.getByRole("dialog", { name: "Editar cena" });
		expect(
			within(dialog)
				.getByRole("img", { name: "Mapa Cripta" })
				.getAttribute("src"),
		).toBe("/cripta.webp");
		fireEvent.change(
			within(dialog).getByRole("textbox", { name: "Nome da cena" }),
			{
				target: { value: "  Cripta Antiga  " },
			},
		);
		fireEvent.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);
		await waitFor(() =>
			expect(onEditScene).toHaveBeenCalledExactlyOnceWith("cripta", {
				name: "Cripta Antiga",
			}),
		);
	});

	it("o mestre vê a pasta e a cena solta, não cada mapa do grupo", () => {
		const grouped = Array.from({ length: 12 }, (_, index) =>
			scene({
				id: `s${index}`,
				name: `Cena ${index}`,
				orderIndex: index,
				folderId: "masmorra",
			}),
		);
		useVTTStore.setState({
			isGM: true,
			scenes: [
				...grouped,
				scene({ id: "raiz", name: "Raiz", orderIndex: 20, isActive: true }),
			],
			sceneFolders: [masmorra],
			activeSceneId: "raiz",
		});
		renderBar();
		const nav = screen.getByRole("navigation", { name: "Cenas da mesa" });
		expect(
			within(nav).getByRole("button", { name: /Pasta Masmorra, 12 cenas/ }),
		).toBeTruthy();
		expect(within(nav).getByRole("button", { name: /^Raiz/ })).toBeTruthy();
		expect(within(nav).queryByRole("button", { name: /Cena 0/ })).toBeNull();
		expect(screen.queryByRole("button", { name: /Cena 11/ })).toBeNull();
		expect(within(nav).getAllByRole("button")).toHaveLength(3);
	});

	it("abrir a pasta mostra as cenas sem alongar a barra", () => {
		useVTTStore.setState({
			isGM: true,
			scenes: [
				scene({
					id: "sala",
					name: "Sala do trono",
					orderIndex: 0,
					folderId: "masmorra",
				}),
			],
			sceneFolders: [masmorra],
			activeSceneId: "sala",
		});
		renderBar();
		const nav = screen.getByRole("navigation", { name: "Cenas da mesa" });
		expect(
			within(nav).queryByRole("button", { name: /Sala do trono/ }),
		).toBeNull();
		fireEvent.click(
			screen.getByRole("button", { name: /Pasta Masmorra, 1 cena/ }),
		);
		const popover = document.querySelector("[data-slot='popover-content']");
		if (!(popover instanceof HTMLElement)) {
			throw new Error("A pasta não abriu.");
		}
		expect(
			within(popover).getByRole("button", { name: /^Sala do trono/ }),
		).toBeTruthy();
		expect(
			within(nav).getAllByRole("button", { name: /Pasta Masmorra/ }),
		).toHaveLength(1);
	});

	it("mover a cena solta chama a pasta escolhida", () => {
		useVTTStore.setState({
			isGM: true,
			scenes: [
				scene({ id: "raiz", name: "Raiz", orderIndex: 0, isActive: true }),
			],
			sceneFolders: [masmorra],
			activeSceneId: "raiz",
		});
		const { onMoveScene } = renderBar();
		fireEvent.click(
			screen.getByRole("button", { name: "Mover Raiz para pasta" }),
		);
		fireEvent.click(screen.getByRole("menuitem", { name: "Masmorra" }));
		expect(onMoveScene).toHaveBeenCalledWith("raiz", "masmorra");
	});

	it.each([false, true])(
		"arrastar cena para outra pasta (dentro de uma pasta: %s)",
		(insideFolder) => {
			useVTTStore.setState({
				scenes: [
					scene({
						id: "cripta",
						name: "Cripta",
						folderId: insideFolder ? masmorra.id : null,
					}),
				],
				sceneFolders: [
					masmorra,
					{ ...masmorra, id: "costa", name: "Costa", orderIndex: 1 },
				],
			});
			const { onMoveScene } = renderBar();
			if (insideFolder)
				fireEvent.click(screen.getByRole("button", { name: /Pasta Masmorra/ }));
			const source = screen.getByRole("button", { name: /Cripta.*Preparação/ });
			const target = screen.getByRole("button", { name: /Pasta Costa/ });
			const dataTransfer = { setData: vi.fn() };

			expect(source.getAttribute("draggable")).toBe("true");
			fireEvent.dragStart(source, { dataTransfer });
			expect(fireEvent.dragOver(target, { dataTransfer })).toBe(false);
			expect(target.hasAttribute("data-drop-target")).toBe(true);
			fireEvent.drop(target, { dataTransfer });

			expect(onMoveScene).toHaveBeenCalledExactlyOnceWith("cripta", "costa");
			expect(target.hasAttribute("data-drop-target")).toBe(false);
		},
	);

	it("a pasta vazia e o botão de criar ficam óbvios", () => {
		useVTTStore.setState({ isGM: true, scenes: [], sceneFolders: [] });
		renderBar();
		expect(
			screen.getByText(/Crie uma pasta para a barra não crescer/),
		).toBeTruthy();
		expect(screen.getByRole("button", { name: "Nova pasta" })).toBeTruthy();
	});

	it("criar pasta envia o nome limpo", async () => {
		useVTTStore.setState({ isGM: true });
		const { onCreateFolder } = renderBar();
		fireEvent.click(screen.getByRole("button", { name: "Nova pasta" }));
		fireEvent.change(screen.getByLabelText("Nome da pasta"), {
			target: { value: "  Calabouço  " },
		});
		fireEvent.click(screen.getByRole("button", { name: "Criar pasta" }));
		await waitFor(() => expect(onCreateFolder).toHaveBeenCalledTimes(1));
		expect(onCreateFolder.mock.calls[0]?.[0]).toMatchObject({
			name: "Calabouço",
		});
	});

	it("jogador vê a cena permitida e não organiza pastas", () => {
		useVTTStore.setState({
			isGM: false,
			isCoGM: false,
			scenes: [
				scene({
					id: "sala",
					name: "Sala do trono",
					orderIndex: 0,
					folderId: "masmorra",
					isActive: true,
				}),
				scene({
					id: "segredo",
					name: "Segredo do mestre",
					orderIndex: 1,
					folderId: "masmorra",
					isActive: false,
				}),
			],
			sceneFolders: [masmorra],
			activeSceneId: "sala",
		});
		renderBar();
		const playerScene = screen.getByRole("button", { name: /Sala do trono/ });
		expect(playerScene.getAttribute("draggable")).toBeNull();
		expect(
			screen.queryByRole("button", { name: /Segredo do mestre/ }),
		).toBeNull();
		expect(screen.queryByRole("button", { name: "Nova pasta" })).toBeNull();
		expect(screen.queryByRole("button", { name: /Mover / })).toBeNull();
	});

	it("co-mestre não ganha os controles de pasta", () => {
		useVTTStore.setState({
			isGM: false,
			isCoGM: true,
			scenes: [
				scene({ id: "sala", name: "Sala", isActive: true, orderIndex: 0 }),
			],
			activeSceneId: "sala",
		});
		renderBar();
		expect(screen.queryByRole("button", { name: "Nova pasta" })).toBeNull();
		expect(screen.queryByRole("button", { name: /Mover / })).toBeNull();
		expect(screen.getByRole("button", { name: /Sala/ })).toBeTruthy();
	});
});

it("no celular, o nome da cena abre as cenas e o Diário vai para o menu", async () => {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query === COMPACT_TABLE,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
	}));
	try {
		useVTTStore.setState({
			scenes: [
				scene({ id: "cripta", name: "Cripta", isActive: true }),
				scene({ id: "cais", name: "Cais" }),
			],
			activeSceneId: "cais",
		});
		const { onOpenJournal } = renderBar();
		// Preparando outra cena, o mestre ainda lê o que a mesa está vendo.
		expect(screen.getByText("Jogadores veem: Cripta")).toBeTruthy();
		expect(screen.queryByRole("button", { name: "Nova cena" })).toBeNull();
		const title = screen.getByRole("button", {
			name: /^Cenas da mesa:\s*Cais/,
		});
		fireEvent.click(title);
		expect(screen.getByRole("button", { name: "Nova cena" })).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /^Cripta/ }));
		expect(useVTTStore.getState().activeSceneId).toBe("cripta");
		expect(title.getAttribute("aria-expanded")).toBe("false");
		fireEvent.click(
			screen.getByRole("button", { name: "Mais opções da mesa" }),
		);
		fireEvent.click(
			await screen.findByRole("menuitem", { name: "Diário da campanha" }),
		);
		expect(onOpenJournal).toHaveBeenCalledOnce();
	} finally {
		vi.unstubAllGlobals();
	}
});
