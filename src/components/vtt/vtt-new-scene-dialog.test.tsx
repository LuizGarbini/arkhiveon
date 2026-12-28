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

const sendFile = vi.fn(async (_file: File | null) => {});

vi.mock("@/components/vtt/vtt-map-dropzone", () => ({
	useMapUpload: () => ({
		state: { status: "idle" },
		isUploading: false,
		upload: sendFile,
		cancel: () => {},
	}),
	VTTMapDropzone: () => <div>Envio de mapa</div>,
}));

// O jsdom não tem canvas: a pintura fica atrás destas duas funções.
const paintBlob = vi.fn(
	async (_grid: { columns: number; rows: number }, _cell?: number) =>
		new Blob(["pintado"], { type: "image/webp" }),
);

vi.mock("@/lib/vtt/map-maker-paint", () => ({
	mapPreviewUrl: (grid: { columns: number; rows: number; cells: string[] }) => {
		let hash = 0;
		for (const cell of grid.cells)
			hash = (Math.imul(hash, 31) + cell.length + cell.charCodeAt(0)) | 0;
		return `data:teste,${grid.columns}x${grid.rows}:${hash}`;
	},
	mapBlob: (grid: { columns: number; rows: number }, cell?: number) =>
		paintBlob(grid, cell),
}));

beforeEach(() => {
	localStorage.clear();
	upload.mockClear();
	sendFile.mockClear();
	paintBlob.mockClear();
	vi.stubGlobal(
		"fetch",
		vi.fn(async () => new Response(new Blob(["mapa"], { type: "image/webp" }))),
	);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function previewSrc() {
	return screen
		.getByAltText<HTMLImageElement>("Prévia do mapa gerado")
		.getAttribute("src");
}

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

	it("as abas vêm na ordem da escolha: prontos, gerar, enviar, em branco", () => {
		open();
		expect(
			screen.getAllByRole("tab").map((tab) => tab.getAttribute("aria-label")),
		).toEqual(["Prontos", "Gerar", "Enviar imagem", "Em branco"]);
	});

	it("gerar mostra a prévia, e tipo, tamanho e 'Gerar outro' mudam o mapa", () => {
		let draws = 0;
		vi.spyOn(Math, "random").mockImplementation(() => {
			draws += 1;
			return (draws * 0.137) % 1;
		});
		open();
		fireEvent.click(screen.getByRole("tab", { name: "Gerar" }));
		const first = previewSrc();
		expect(first).toMatch(/^data:teste,30x20:/);
		expect(screen.getByText(/30 × 20 casas · \d+ paredes/)).toBeTruthy();

		fireEvent.click(screen.getByRole("button", { name: "Gerar outro" }));
		const second = previewSrc();
		expect(second).not.toBe(first);

		fireEvent.click(screen.getByRole("button", { name: "Caverna" }));
		expect(previewSrc()).not.toBe(second);
		expect(
			screen
				.getByRole("button", { name: "Caverna" })
				.getAttribute("aria-pressed"),
		).toBe("true");

		fireEvent.click(screen.getByRole("button", { name: /^Grande/ }));
		expect(previewSrc()).toMatch(/^data:teste,40x30:/);
	});

	it("o mapa gerado vira cena com a imagem enviada, a grade certa e as paredes", async () => {
		const onCreate = open();
		fireEvent.click(screen.getByRole("tab", { name: "Gerar" }));
		fireEvent.click(
			screen.getByRole("button", { name: "Taverna / construção" }),
		);
		fireEvent.click(screen.getByRole("button", { name: /^Pequeno/ }));
		fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
		expect(screen.getByLabelText<HTMLInputElement>("Nome da cena").value).toBe(
			"Taverna",
		);
		expect(screen.getByText(/Vem com \d+ paredes e \d+ portas?/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
		await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
		const [scene, walls] = onCreate.mock.calls[0] as unknown as [
			Record<string, unknown>,
			{
				id: string;
				kind?: string;
				isOpen?: boolean;
				x1: number;
				y1: number;
				x2: number;
				y2: number;
			}[],
		];
		expect(scene).toMatchObject({
			campaignId: "camp-1",
			name: "Taverna",
			mapImageUrl: "https://mapas.exemplo.test/cripta.webp",
			gridType: "square",
			gridSize: 70,
			width: 20 * 70,
			height: 15 * 70,
		});
		expect(walls.length).toBeGreaterThan(8);
		expect(new Set(walls.map((wall) => wall.id)).size).toBe(walls.length);
		const doors = walls.filter((wall) => wall.kind === "door");
		expect(doors.length).toBeGreaterThan(0);
		expect(doors.every((door) => door.isOpen === false)).toBe(true);
		for (const wall of walls) {
			for (const x of [wall.x1, wall.x2]) {
				expect(x).toBeGreaterThanOrEqual(0);
				expect(x).toBeLessThanOrEqual(20 * 70);
			}
			for (const y of [wall.y1, wall.y2]) {
				expect(y).toBeGreaterThanOrEqual(0);
				expect(y).toBeLessThanOrEqual(15 * 70);
			}
		}
		// Pintado em tamanho de mesa e enviado uma vez, pelo mesmo envio dos mapas.
		expect(paintBlob).toHaveBeenCalledTimes(1);
		expect(paintBlob.mock.calls[0][0]).toMatchObject({ columns: 20, rows: 15 });
		expect(paintBlob.mock.calls[0][1]).toBe(70);
		expect(upload).toHaveBeenCalledTimes(1);
		const [file, options] = upload.mock.calls[0] as unknown as [
			File,
			Record<string, unknown>,
		];
		expect(file.name).toMatch(/^mapa-building-\d+\.webp$/);
		expect(options).toMatchObject({ folder: "vtt-maps", campaignId: "camp-1" });
	});

	it("em branco com piso pinta o chão no tamanho escolhido e envia", async () => {
		const onCreate = open();
		fireEvent.click(screen.getByRole("tab", { name: /Em branco/ }));
		expect(
			screen
				.getByRole("button", { name: "Só a grade" })
				.getAttribute("aria-pressed"),
		).toBe("true");
		fireEvent.click(screen.getByRole("button", { name: "Grama" }));
		expect(screen.getByAltText("Amostra do piso: Grama")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /^Grande/ }));
		fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
		fireEvent.change(screen.getByLabelText("Nome da cena"), {
			target: { value: "Campina" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
		await waitFor(() => expect(onCreate).toHaveBeenCalled());
		const [scene, walls] = onCreate.mock.calls[0] as unknown as [
			Record<string, unknown>,
			unknown[],
		];
		expect(scene).toMatchObject({
			name: "Campina",
			mapImageUrl: "https://mapas.exemplo.test/cripta.webp",
			gridSize: 70,
			width: 40 * 70,
			height: 30 * 70,
		});
		expect(walls).toEqual([]);
		expect(paintBlob.mock.calls[0][0]).toMatchObject({ columns: 40, rows: 30 });
		expect(upload).toHaveBeenCalledTimes(1);
	});

	it("imagem colada com Ctrl+V vai para o envio de mapa", () => {
		open();
		const image = new File(["png"], "image.png", { type: "image/png" });
		fireEvent.paste(screen.getByRole("dialog"), {
			clipboardData: { files: [image] },
		});
		expect(sendFile).toHaveBeenCalledTimes(1);
		const sent = sendFile.mock.calls[0][0] as File;
		expect(sent.name).toBe("mapa-colado.png");
		expect(sent.type).toBe("image/png");
		expect(
			screen
				.getByRole("tab", { name: "Enviar imagem" })
				.getAttribute("aria-selected"),
		).toBe("true");
		expect(screen.getByText(/Cole aqui com Ctrl\+V/)).toBeTruthy();
	});

	it("colar texto não dispara envio", () => {
		open();
		fireEvent.paste(screen.getByRole("dialog"), {
			clipboardData: { files: [] },
		});
		expect(sendFile).not.toHaveBeenCalled();
	});
});
