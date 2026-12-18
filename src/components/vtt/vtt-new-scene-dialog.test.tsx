// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VTTNewSceneDialog } from "./vtt-new-scene-dialog";

const upload = vi.fn(async () => "https://mapas.exemplo.test/cripta.webp");

vi.mock("@/lib/image-storage", () => ({
	imageStorage: { upload: (...args: unknown[]) => upload(...(args as [])) },
}));

vi.mock("@/components/vtt/vtt-map-dropzone", () => ({
	useMapUpload: () => ({
		state: { status: "idle" },
		isUploading: false,
		cancel: () => {},
	}),
	VTTMapDropzone: () => <div>Envio de mapa</div>,
}));

beforeEach(() => {
	localStorage.clear();
	upload.mockClear();
	vi.stubGlobal(
		"fetch",
		vi.fn(async () => new Response(new Blob(["mapa"], { type: "image/webp" }))),
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

function open(onCreate = vi.fn(async () => {})) {
	render(
		<VTTNewSceneDialog
			open
			campaignId="camp-1"
			isFirstScene={false}
			onClose={() => {}}
			onCreate={onCreate}
		/>,
	);
	return onCreate;
}

describe("nova cena", () => {
	it("cria a cena de um mapa pronto com paredes, grade alinhada e mapa na campanha", async () => {
		const onCreate = open();
		fireEvent.click(
			screen.getByRole("button", { name: /^Cripta de Salmoura/ }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
		expect(screen.getByText(/Vem com \d+ paredes e \d+ portas/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /Escuridão/ }));
		fireEvent.click(
			screen.getByRole("button", { name: /O que a visão alcança/ }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
		await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
		const [scene, walls] = onCreate.mock.calls[0] as unknown as [
			Record<string, unknown>,
			{ id: string }[],
		];
		expect(scene).toMatchObject({
			campaignId: "camp-1",
			name: "Cripta de Salmoura",
			mapImageUrl: "https://mapas.exemplo.test/cripta.webp",
			gridType: "square",
			gridSize: 40,
			width: 960,
			height: 640,
			lightLevel: "dark",
			fogEnabled: true,
			fogExploration: true,
			ambiencePreset: "crypt",
			isActive: false,
		});
		expect(walls.length).toBeGreaterThan(5);
		expect(new Set(walls.map((wall) => wall.id)).size).toBe(walls.length);
		expect(upload).toHaveBeenCalledTimes(1);
	});

	it("casas de largura mudam o tamanho da casa", async () => {
		const onCreate = open();
		fireEvent.click(
			screen.getByRole("button", { name: /^Bosque das Folhas Mortas/ }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
		fireEvent.change(screen.getByLabelText("Casas de largura"), {
			target: { value: "24" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
		await waitFor(() => expect(onCreate).toHaveBeenCalled());
		const [scene, walls] = onCreate.mock.calls[0] as unknown as [
			Record<string, unknown>,
			unknown[],
		];
		expect(scene.gridSize).toBe(64);
		expect(walls).toEqual([]);
	});

	it("o mestre esconde os mapas do Beta e a escolha fica guardada", () => {
		open();
		expect(
			screen.getByRole("button", { name: /^Ponte de Obsidiana/ }),
		).toBeTruthy();
		fireEvent.click(
			screen.getByRole("switch", { name: /Mostrar mapas do Beta/ }),
		);
		expect(
			screen.queryByRole("button", { name: /^Ponte de Obsidiana/ }),
		).toBeNull();
		expect(screen.getByText(/estão escondidos/)).toBeTruthy();
		cleanup();
		open();
		expect(
			screen.queryByRole("button", { name: /^Ponte de Obsidiana/ }),
		).toBeNull();
		expect(
			screen.getByRole("button", { name: /^Estalagem da Lanterna Baixa/ }),
		).toBeTruthy();
	});

	it("cena em branco não envia mapa e usa o tamanho escolhido", async () => {
		const onCreate = open();
		fireEvent.click(screen.getByRole("tab", { name: /Em branco/ }));
		fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
		fireEvent.change(screen.getByLabelText("Nome da cena"), {
			target: { value: "Arena" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
		await waitFor(() => expect(onCreate).toHaveBeenCalled());
		const [scene] = onCreate.mock.calls[0] as unknown as [
			Record<string, unknown>,
		];
		expect(scene).toMatchObject({
			name: "Arena",
			mapImageUrl: null,
			gridSize: 70,
			width: 24 * 70,
			height: 16 * 70,
		});
		expect(upload).not.toHaveBeenCalled();
	});

	it("sem nome não cria", () => {
		open();
		fireEvent.click(screen.getByRole("tab", { name: /Em branco/ }));
		fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
		const create = screen.getByRole<HTMLButtonElement>("button", {
			name: "Criar cena",
		});
		expect(create.disabled).toBe(true);
	});
});
