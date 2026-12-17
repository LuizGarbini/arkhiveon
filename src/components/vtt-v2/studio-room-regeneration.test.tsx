// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MapStudio } from "./preview";
import { createDungeonDraft } from "./studio-dungeon";
import { removeStudioItem } from "./studio-furnishing-slots";
import { type StudioMap, tileAt } from "./studio-model";
import {
	findStudioRoom,
	keepStudioFurnishing,
	studioRoomFurnishings,
} from "./studio-room-furnishing";

vi.setConfig({ testTimeout: 60_000 });

const store = vi.hoisted(() => ({
	read: vi.fn<() => Promise<StudioMap[]>>(async () => []),
	save: vi.fn(async (_maps: StudioMap[], _removed?: readonly string[]) => {}),
}));
vi.mock("./studio-model", async (importOriginal) => ({
	...(await importOriginal<typeof import("./studio-model")>()),
	readMaps: store.read,
	saveMaps: store.save,
}));
vi.mock("./map-canvas", () => ({
	MapCanvas: () => null,
	MapThumbnail: () => null,
}));

afterEach(() => {
	cleanup();
	localStorage.clear();
	vi.restoreAllMocks();
	store.read.mockReset().mockResolvedValue([]);
	store.save.mockClear();
});

async function openRoom(map: StudioMap, label: string) {
	// O jsdom não rola a página.
	Element.prototype.scrollIntoView ??= () => {};
	localStorage.setItem("arkhiveon-map-studio-active", map.id);
	store.read.mockResolvedValueOnce([map]);
	render(<MapStudio />);
	await waitFor(() =>
		expect(
			screen.getByRole<HTMLInputElement>("textbox", { name: "Nome do mapa" })
				.value,
		).toBe(map.name),
	);
	const board = screen.getByRole("button", { name: "Mapa interativo" });
	vi.spyOn(board, "getBoundingClientRect").mockReturnValue({
		x: 0,
		y: 0,
		top: 0,
		left: 0,
		right: 1000,
		bottom: 1000,
		width: 1000,
		height: 1000,
		toJSON: () => ({}),
	});
	const point = map.roomLabels?.find(({ name }) => name === label)?.point;
	if (!point) throw Error(`Sala ${label} ausente`);
	fireEvent.click(screen.getByRole("button", { name: "Mobiliar sala" }));
	fireEvent.pointerUp(board, {
		isPrimary: true,
		button: 0,
		clientX: point.x * 1000,
		clientY: point.y * 1000,
	});
	await screen.findByRole("dialog", { name: "Rearrumar sala" });
}

function editedInn() {
	const map = createDungeonDraft("inn", 4, 37);
	const hall = map.roomLabels?.[0];
	const room = hall && findStudioRoom(map, tileAt(hall.point, map));
	if (!room) throw Error("Salão ausente");
	const moved = studioRoomFurnishings(map, room).generated.props[1];
	const kept = keepStudioFurnishing({ ...moved, angle: moved.angle + 15 });
	return {
		kept,
		label: hall.name,
		map: {
			...map,
			props: map.props.map((prop) => (prop === moved ? kept : prop)),
		},
	};
}

it("rearruma a sala escolhida em um único passo do Desfazer", async () => {
	const { map, kept, label } = editedInn();
	await openRoom(map, label);
	// Abrir a sala não troca nada: só há "Fechar" até a pessoa pedir.
	expect(screen.getByText("Como a sala está agora")).toBeTruthy();
	expect(
		screen.queryByRole("button", { name: "Usar esta arrumação" }),
	).toBeNull();
	expect(screen.getByText(`Fica no lugar: ${kept.name}.`)).toBeTruthy();

	fireEvent.click(screen.getByRole("button", { name: "Nova arrumação" }));
	expect(screen.getByText(/1 peça sua mantida/)).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Outra arrumação" }));
	expect(store.save).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Usar esta arrumação" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledOnce());
	const after = store.save.mock.lastCall?.[0][0];
	expect(after?.props).toContain(kept);
	expect(after?.props).not.toEqual(map.props);
	expect(after?.tiles).toBe(map.tiles);
	expect(after?.roomLabels).toEqual(map.roomLabels);

	fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledTimes(2));
	expect(store.save.mock.lastCall?.[0][0]).toBe(map);
	expect(
		screen.getByRole("button", { name: "Desfazer" }).hasAttribute("disabled"),
	).toBe(true);
	fireEvent.click(screen.getByRole("button", { name: "Refazer" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledTimes(3));
	expect(store.save.mock.lastCall?.[0][0]).toBe(after);
});

it("troca a peça ajustada só quando a pessoa pede", async () => {
	const { map, kept, label } = editedInn();
	await openRoom(map, label);
	fireEvent.click(
		screen.getByRole("checkbox", {
			name: "Trocar também o que eu coloquei ou ajustei",
		}),
	);
	expect(screen.getByText(`Sai da sala: ${kept.name}.`)).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Usar esta arrumação" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledOnce());
	expect(store.save.mock.lastCall?.[0][0].props).not.toContain(kept);
});

it("mantém fora o que foi apagado até a pessoa pedir de volta", async () => {
	const map = createDungeonDraft(
		"temple",
		4,
		37,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		{ density: "normal" },
	);
	const label = map.roomLabels?.find(({ name }) => /apela/.test(name));
	const room = label && findStudioRoom(map, tileAt(label.point, map));
	if (!room) throw Error("Capela ausente");
	const [gone] = studioRoomFurnishings(map, room).generated.props;
	const edited = removeStudioItem(map, gone.id);
	await openRoom(edited, label.name);
	expect(screen.getByText(`Continua fora: ${gone.name}.`)).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: "Nova arrumação" }));
	fireEvent.click(screen.getByRole("button", { name: "Usar esta arrumação" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledOnce());
	const kept = store.save.mock.lastCall?.[0][0];
	if (!kept) throw Error("Nada salvo");
	const pieces = (from: StudioMap) =>
		studioRoomFurnishings(from, room).generated.props.filter(
			({ asset }) => asset === gone.asset,
		).length;
	expect(pieces(kept)).toBe(pieces(map) - 1);
	expect(kept.removedFurnishings).toEqual(edited.removedFurnishings);

	fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledTimes(2));
	expect(store.save.mock.lastCall?.[0][0]).toEqual(edited);

	const board = screen.getByRole("button", { name: "Mapa interativo" });
	if (!screen.queryByRole("button", { name: "Mobiliar sala", pressed: true }))
		fireEvent.click(screen.getByRole("button", { name: "Mobiliar sala" }));
	fireEvent.pointerUp(board, {
		isPrimary: true,
		button: 0,
		clientX: label.point.x * 1000,
		clientY: label.point.y * 1000,
	});
	await screen.findByRole("dialog", { name: "Rearrumar sala" });
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Trazer de volta o que eu apaguei" }),
	);
	fireEvent.click(screen.getByRole("button", { name: "Usar esta arrumação" }));
	await waitFor(() => expect(store.save).toHaveBeenCalledTimes(3));
	const restored = store.save.mock.lastCall?.[0][0];
	if (!restored) throw Error("Nada salvo");
	expect(pieces(restored)).toBeGreaterThan(pieces(kept));
	expect(restored.removedFurnishings).toBeUndefined();
});

it("selecionar uma peça não a marca como ajustada", async () => {
	const map = createDungeonDraft("inn", 4, 37);
	await openRoom(map, map.roomLabels?.[0].name ?? "");
	fireEvent.click(screen.getAllByRole("button", { name: "Fechar" })[0]);
	fireEvent.click(screen.getByRole("button", { name: "Selecionar" }));
	const board = screen.getByRole("button", { name: "Mapa interativo" });
	board.setPointerCapture ??= () => {};
	for (const { name, point } of map.props) {
		const at = {
			isPrimary: true,
			button: 0,
			clientX: point.x * 1000,
			clientY: point.y * 1000,
		};
		fireEvent.pointerDown(board, at);
		fireEvent.pointerUp(board, at);
		expect(
			screen.getByRole("button", { name: "Desfazer" }).hasAttribute("disabled"),
			name,
		).toBe(true);
	}
	const [{ point }] = map.props;
	const at = { isPrimary: true, button: 0, clientY: point.y * 1000 };
	fireEvent.pointerDown(board, { ...at, clientX: point.x * 1000 });
	fireEvent.pointerUp(board, { ...at, clientX: point.x * 1000 + 60 });
	expect(
		screen.getByRole("button", { name: "Desfazer" }).hasAttribute("disabled"),
	).toBe(false);
});
