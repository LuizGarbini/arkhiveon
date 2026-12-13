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
import type { StudioMap } from "./studio-model";

const store = vi.hoisted(() => ({
	save: vi.fn(async (_maps: StudioMap[]) => {}),
}));
vi.mock("./studio-model", async (importOriginal) => ({
	...(await importOriginal<typeof import("./studio-model")>()),
	readMaps: vi.fn(async () => []),
	saveMaps: store.save,
}));
vi.mock("./map-canvas", () => ({ MapCanvas: () => null }));

afterEach(() => {
	cleanup();
	localStorage.clear();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	store.save.mockClear();
});

it("mostra a peça antes de colocar e repete a posição e rotação escolhidas", async () => {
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
