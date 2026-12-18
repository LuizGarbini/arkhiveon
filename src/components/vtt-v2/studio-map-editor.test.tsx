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
import { MapStudio } from "./preview";
import { ASSETS } from "./studio-assets";
import { makeMap, makeProp, type StudioMap } from "./studio-model";
import type { StudioTableScene } from "./studio-table-model";

// Cada caso monta o editor inteiro. Sozinhos levam até 2 s; com a suíte
// em paralelo passam de 5 s.
vi.setConfig({ testTimeout: 15_000 });

const preparePreview = vi.hoisted(() =>
	vi.fn<
		(
			map: StudioMap,
			options?: { includePlan?: boolean; signal?: AbortSignal },
		) => Promise<StudioTableScene>
	>(),
);
const store = vi.hoisted(() => ({
	read: vi.fn<() => Promise<StudioMap[]>>(async () => []),
	save: vi.fn(async (_maps: StudioMap[], _removed?: readonly string[]) => {}),
}));
vi.mock("./studio-model", async (importOriginal) => ({
	...(await importOriginal<typeof import("./studio-model")>()),
	readMaps: store.read,
	saveMaps: store.save,
}));
vi.mock("./map-canvas", () => ({ MapCanvas: () => null }));
vi.mock("./studio-map-table", () => ({
	prepareStudioMapTable: preparePreview,
}));
vi.mock("./studio-table-3d", () => ({
	default: ({ scene }: { scene: StudioTableScene }) => (
		<output
			data-open={
				scene.walls.find(({ id }) => id === "test-window")?.isOpen === true
			}
		>
			{`Cena 3D de ${scene.title}`}
		</output>
	),
}));

afterEach(() => {
	cleanup();
	localStorage.clear();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	store.read.mockReset().mockResolvedValue([]);
	store.save.mockClear();
	preparePreview.mockReset();
});

it("pré-visualiza a edição em 3D e volta a posicionar objetos com a rotação escolhida", async () => {
	preparePreview.mockImplementation(async (map) => ({
		title: map.name,
		image: "preview.webp",
		width: 800,
		height: 500,
		cell: 40,
		top: 0,
		bottom: 500,
		walls: [
			{
				id: "test-window",
				sceneId: map.id,
				kind: "window",
				x1: 200,
				y1: 200,
				x2: 240,
				y2: 200,
			},
		],
		tokens: [],
	}));
	const { container } = render(<MapStudio />);
	const map = screen.getByRole("button", { name: "Mapa interativo" });
	vi.spyOn(map, "getBoundingClientRect").mockReturnValue({
		x: 0,
		y: 0,
		top: 0,
		left: 0,
		right: 800,
		bottom: 500,
		width: 800,
		height: 500,
		toJSON: () => ({}),
	});
	fireEvent.click(screen.getByRole("button", { name: "Colocar objeto" }));
	fireEvent.click(
		screen.getByRole("button", { name: /Abrir coleção Taverna/ }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Mesa da taverna" }));

	const preview = map.querySelector("img");
	if (!preview) throw Error("Prévia do objeto ausente");
	expect(preview.hidden).toBe(true);
	fireEvent.pointerMove(map, {
		isPrimary: true,
		pointerType: "mouse",
		clientX: 240,
		clientY: 200,
	});
	expect(preview.hidden).toBe(false);
	expect(preview.style.left).toBe("30%");
	expect(preview.style.top).toBe("40%");
	fireEvent.keyDown(map, { key: "r" });
	expect(preview.style.rotate).toBe("90deg");
	expect(store.save).not.toHaveBeenCalled();
	fireEvent.pointerUp(map, {
		isPrimary: true,
		button: 0,
		clientX: 240,
		clientY: 200,
	});
	await waitFor(() => expect(store.save).toHaveBeenCalledTimes(1));
	let last = store.save.mock.lastCall?.[0][0].props.at(-1);
	expect(last).toMatchObject({
		asset: "table",
		point: { x: 0.3, y: 0.4 },
		angle: 90,
	});
	expect(preview.hidden).toBe(true);

	const edited = store.save.mock.lastCall?.[0][0];
	if (!edited) throw Error("Mapa editado ausente.");
	expect(preparePreview).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Prévia 3D" }));
	const dialog = await screen.findByRole("dialog", { name: "Prévia 3D" });
	const canvas = await screen.findByText(`Cena 3D de ${edited.name}`);
	expect(canvas.getAttribute("data-open")).toBe("false");
	fireEvent.click(screen.getByRole("button", { name: "Portas e janelas" }));
	fireEvent.click(
		await screen.findByRole("menuitem", { name: /Abrir janela/ }),
	);
	expect(canvas.getAttribute("data-open")).toBe("true");

	expect(preparePreview).toHaveBeenCalledExactlyOnceWith(edited, {
		includePlan: false,
		signal: expect.any(AbortSignal),
	});
	fireEvent.keyDown(dialog, { key: "z", ctrlKey: true });
	expect(store.save).toHaveBeenCalledTimes(1);
	fireEvent.keyDown(dialog, { key: "Escape" });
	await waitFor(() =>
		expect(screen.queryByRole("dialog", { name: "Prévia 3D" })).toBeNull(),
	);
	expect(map.isConnected).toBe(true);
	fireEvent.click(screen.getByRole("button", { name: "Prévia 3D" }));
	expect(
		(await screen.findByText(`Cena 3D de ${edited.name}`)).getAttribute(
			"data-open",
		),
	).toBe("false");
	fireEvent.keyDown(screen.getByRole("dialog", { name: "Prévia 3D" }), {
		key: "Escape",
	});
	await waitFor(() =>
		expect(screen.queryByRole("dialog", { name: "Prévia 3D" })).toBeNull(),
	);
	expect(store.save).toHaveBeenCalledTimes(1);

	fireEvent.click(screen.getByRole("button", { name: "Girar 90°" }));
	fireEvent.pointerUp(map, {
		isPrimary: true,
		button: 0,
		clientX: 480,
		clientY: 400,
	});
	await waitFor(() => expect(store.save).toHaveBeenCalledTimes(2));
	last = store.save.mock.lastCall?.[0][0].props.at(-1);
	expect(last).toMatchObject({
		asset: "table",
		point: { x: 0.6, y: 0.8 },
		angle: 180,
	});

	fireEvent.keyDown(map, { key: "Escape" });
	expect(map.querySelector("img")).toBeNull();
	expect(container.querySelector('[data-tool="asset"]')).toBeNull();
});

it("gera um interior e navega após desfazer e refazer a criação", async () => {
	render(<MapStudio />);
	const board = screen.getByRole("button", { name: "Mapa interativo" });
	vi.spyOn(board, "getBoundingClientRect").mockReturnValue({
		x: 0,
		y: 0,
		top: 0,
		left: 0,
		right: 800,
		bottom: 500,
		width: 800,
		height: 500,
		toJSON: () => ({}),
	});
	fireEvent.click(screen.getByRole("button", { name: "Vincular local" }));
	fireEvent.pointerUp(board, {
		isPrimary: true,
		button: 0,
		clientX: 200,
		clientY: 250,
	});
	expect(
		await screen.findByRole("dialog", { name: "Vincular local" }),
	).toBeTruthy();
	await act(async () =>
		fireEvent.click(screen.getByRole("combobox", { name: "Mapa de destino" })),
	);
	const house = await screen.findByRole("option", { name: "Casa" });
	await act(async () => fireEvent.mouseMove(house));
	await act(async () => fireEvent.click(house));
	fireEvent.change(
		screen.getByRole("textbox", { name: "Nome do interior (opcional)" }),
		{
			target: { value: "Casa da boticária" },
		},
	);
	fireEvent.click(
		screen.getByRole("checkbox", {
			name: "Mostrar a passagem aos jogadores próximos",
		}),
	);
	expect(store.save).not.toHaveBeenCalled();
	fireEvent.click(
		screen.getByRole("button", { name: "Criar interior e entrada" }),
	);

	await waitFor(() => expect(store.save).toHaveBeenCalledOnce());
	const [exterior, interior] = store.save.mock.lastCall?.[0] ?? [];
	if (!exterior || !interior)
		throw new Error("O exterior e o interior devem ser salvos juntos.");
	expect(interior.props.length).toBeGreaterThan(0);
	expect(interior.name).toBe("Casa da boticária");
	expect(interior.entryPoint).toEqual(interior.token);
	expect(exterior.doors?.at(-1)).toMatchObject({
		label: "Entrar: Casa da boticária",
		target: { mapId: interior.id },
		point: { x: 0.25, y: 0.5 },
		playerVisible: true,
	});
	expect(interior.doors?.[0]).toMatchObject({
		label: "Voltar para fora",
		target: { mapId: exterior.id },
		point: interior.entryPoint,
		playerVisible: true,
	});

	fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledTimes(2));
	const [afterUndo, removed] = store.save.mock.lastCall ?? [];
	expect(afterUndo).toHaveLength(1);
	expect(
		afterUndo?.[0].doors?.some(({ id }) => id === exterior.doors?.at(-1)?.id),
	).toBeFalsy();
	expect(removed).toEqual([interior.id]);
	expect(
		screen.queryByRole("button", { name: "Entrar: Casa da boticária" }),
	).toBeNull();

	fireEvent.click(screen.getByRole("button", { name: "Refazer" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledTimes(3));
	expect(store.save.mock.lastCall).toEqual([[exterior, interior], []]);

	const [enter] = screen.getAllByRole("button", {
		name: "Entrar: Casa da boticária",
	});
	fireEvent.click(enter);
	const name = screen.getByRole<HTMLInputElement>("textbox", {
		name: "Nome do mapa",
	});
	expect(name.value).toBe(interior.name);
	const [exit] = screen.getAllByRole("button", { name: "Voltar para fora" });
	fireEvent.click(exit);
	expect(
		screen.getByRole<HTMLInputElement>("textbox", { name: "Nome do mapa" })
			.value,
	).toBe(exterior.name);
});

it("salva o estado inicial com intenção explícita e permite desfazer no editor", async () => {
	const map: StudioMap = {
		...makeMap("Estalagem de teste", 8, 6),
		tiles: { "2,2": "window" },
	};
	localStorage.setItem("arkhiveon-map-studio-active", map.id);
	store.read.mockResolvedValueOnce([map]);
	preparePreview.mockImplementation(async (value) => ({
		title: value.name,
		image: "preview.webp",
		width: 800,
		height: 600,
		cell: 100,
		top: 0,
		bottom: 600,
		walls: [
			{
				id: "test-window",
				sceneId: map.id,
				kind: "window",
				isOpen: value.initialOpenings?.["2,2"] === "window",
				x1: 200,
				x2: 300,
				y1: 250,
				y2: 250,
			},
		],
		tokens: [],
	}));
	render(<MapStudio />);
	await waitFor(() =>
		expect(
			screen.getByRole<HTMLInputElement>("textbox", { name: "Nome do mapa" })
				.value,
		).toBe(map.name),
	);
	const preview = () =>
		fireEvent.click(screen.getByRole("button", { name: "Prévia 3D" }));
	const save = () =>
		screen.getByRole("button", { name: "Salvar estado inicial" });
	preview();
	const view = () => screen.findByText("Cena 3D de Estalagem de teste");
	await view();
	expect(save().hasAttribute("disabled")).toBe(true);
	fireEvent.click(screen.getByRole("button", { name: "Portas e janelas" }));
	fireEvent.click(
		await screen.findByRole("menuitem", { name: /Abrir janela/ }),
	);
	expect(store.save).not.toHaveBeenCalled();
	fireEvent.click(save());
	await waitFor(() => expect(store.save).toHaveBeenCalledOnce());
	expect(store.save.mock.lastCall?.[0][0].initialOpenings).toEqual({
		"2,2": "window",
	});
	await waitFor(() =>
		expect(screen.queryByRole("dialog", { name: "Prévia 3D" })).toBeNull(),
	);
	preview();
	expect((await view()).getAttribute("data-open")).toBe("true");
	expect(save().hasAttribute("disabled")).toBe(true);
	fireEvent.keyDown(screen.getByRole("dialog", { name: "Prévia 3D" }), {
		key: "Escape",
	});
	await waitFor(() =>
		expect(screen.queryByRole("dialog", { name: "Prévia 3D" })).toBeNull(),
	);
	fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledTimes(2));
	expect(store.save.mock.lastCall?.[0][0].initialOpenings).toBeUndefined();
});

it("cria e remove uma descoberta de objeto sem apagar a descoberta de outro", async () => {
	const asset = ASSETS.find(({ id }) => id === "chest");
	if (!asset) throw Error("Baú ausente da biblioteca");
	const chest = makeProp(asset, { x: 0.25, y: 0.25 });
	const shelf = { ...makeProp(asset, { x: 0.5, y: 0.25 }), name: "Estante" };
	const map: StudioMap = {
		...makeMap("Sala dos arquivos", 8, 8),
		tiles: { "2,2": "floor", "4,2": "floor" },
		props: [chest, shelf],
	};
	localStorage.setItem("arkhiveon-map-studio-active", map.id);
	store.read.mockResolvedValueOnce([map]);
	render(<MapStudio />);

	const addLetter = async (name: string, title: string) => {
		fireEvent.click(await screen.findByRole("button", { name }));
		fireEvent.click(
			screen.getByRole("button", { name: "Adicionar descoberta" }),
		);
		expect(
			screen.getByRole("dialog", { name: "Nova descoberta" }),
		).toBeTruthy();
		fireEvent.change(screen.getByLabelText("Título da carta"), {
			target: { value: title },
		});
		fireEvent.change(screen.getByLabelText("Texto da carta"), {
			target: { value: "Leve esta carta à vigia." },
		});
		fireEvent.click(screen.getByRole("button", { name: "Salvar descoberta" }));
		await screen.findByRole("button", { name: "Editar descoberta" });
	};

	await addLetter(chest.name, "Carta da entrada");
	await addLetter(shelf.name, "Carta da vigia");
	await waitFor(() =>
		expect(store.save.mock.lastCall?.[0][0].objectDiscoveries).toMatchObject({
			[chest.id]: { label: chest.name, title: "Carta da entrada" },
			[shelf.id]: { label: shelf.name, title: "Carta da vigia" },
		}),
	);

	fireEvent.click(screen.getByRole("button", { name: "Editar descoberta" }));
	expect(
		screen.getByRole<HTMLInputElement>("textbox", { name: "Título da carta" })
			.value,
	).toBe("Carta da vigia");
	fireEvent.click(screen.getByRole("button", { name: "Remover descoberta" }));
	fireEvent.click(screen.getByRole("button", { name: "Confirmar remoção" }));
	await screen.findByRole("button", { name: "Adicionar descoberta" });
	await waitFor(() => {
		const found = store.save.mock.lastCall?.[0][0].objectDiscoveries;
		expect(found?.[chest.id]?.title).toBe("Carta da entrada");
		expect(found?.[shelf.id]).toBeUndefined();
	});
});
