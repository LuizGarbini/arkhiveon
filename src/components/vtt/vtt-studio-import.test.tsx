// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudioDraft } from "@/lib/vtt/studio-draft";
import {
	VTTAdventureReady,
	type VTTImportedAdventure,
} from "./vtt-adventure-ready";
import { VTTStudioImport } from "./vtt-studio-import";

const fixture = vi.hoisted(() => ({
	read: vi.fn(),
	save: vi.fn(),
	remove: vi.fn(),
	upload: vi.fn(),
	toast: vi.fn(),
}));

vi.mock("@/lib/vtt/studio-draft", () => ({
	readStudioDraft: fixture.read,
	saveStudioDraft: fixture.save,
	removeStudioDraft: fixture.remove,
}));
vi.mock("@/components/ui/toast", () => ({
	useToast: () => ({ success: fixture.toast }),
}));
vi.mock("./vtt-map-dropzone", () => ({
	useMapUpload: (
		_: string,
		ready: (map: {
			url: string;
			width: number;
			height: number;
			name: string;
		}) => Promise<void>,
	) => ({
		state: { status: "idle" },
		clearError: () => {},
		upload: async (file: File) => {
			fixture.upload(file);
			await ready({
				url: "https://example.com/cripta.webp",
				width: 960,
				height: 640,
				name: "Cripta",
			});
		},
	}),
}));

beforeEach(() => {
	vi.clearAllMocks();
	vi.stubGlobal(
		"URL",
		class extends URL {
			static createObjectURL() {
				return "blob:preview";
			}
			static revokeObjectURL() {}
		},
	);
	fixture.save.mockResolvedValue(undefined);
	fixture.remove.mockResolvedValue(undefined);
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

function draft(): StudioDraft {
	return {
		id: "draft",
		campaignId: "campaign",
		name: "Cripta",
		width: 1920,
		height: 1280,
		grid: { size: 80, visible: true },
		file: new File(["map"], "cript.webp", { type: "image/webp" }),
		walls: [
			{
				id: "wall-1",
				sceneId: "draft",
				kind: "door",
				isOpen: true,
				x1: 80,
				x2: 160,
				y1: 240,
				y2: 240,
			},
		],
	};
}

describe("importação da cena do Studio", () => {
	it("só envia após confirmar e mantém os alinhamentos se a imagem for reduzida", async () => {
		const furniture = [
			{ kind: "altar", point: { x: 0.3, y: 0.6 }, size: 0.15, angle: 90 },
		];
		const water = [[10000, 25000, 30000, 50000]];
		const cryptFloor = {
			columns: 20,
			rows: 12,
			cells: [{ col: 3, row: 2, variant: 0.41, shaded: true }],
		};
		fixture.read.mockResolvedValue({
			...draft(),
			cryptFloor,
			furniture,
			water,
			lights: [
				{
					id: "light-1",
					sceneId: "draft",
					shape: "circle",
					source: "sconce",
					x: 120,
					y: 220,
					radius: 320,
					mountAngle: Math.PI / 2,
					level: "bright",
				},
			],
		});
		const create = vi.fn().mockResolvedValue(undefined);
		const close = vi.fn();
		render(
			<VTTStudioImport
				draftId="draft"
				campaignId="campaign"
				onCreate={create}
				onCreateFolder={vi.fn()}
				onClose={close}
			/>,
		);
		const submit = await screen.findByRole("button", { name: "Criar cena" });
		expect(fixture.upload).not.toHaveBeenCalled();
		expect(fixture.read).toHaveBeenCalledWith("draft", "campaign");
		expect(screen.getByText(/1 fonte de luz/)).toBeTruthy();
		const preview = screen.getByRole("img", {
			name: "Prévia da planta da cena",
		});
		expect(
			preview
				.querySelector('image[transform^="rotate(90"]')
				?.getAttribute("href"),
		).toContain("altar.webp");
		fireEvent.change(screen.getByRole("textbox", { name: "Nome da cena" }), {
			target: { value: "Cripta de Salmoura" },
		});
		fireEvent.click(submit);
		await waitFor(() => expect(close).toHaveBeenCalledOnce());
		expect(create).toHaveBeenCalledWith(
			{
				id: "draft",
				name: "Cripta de Salmoura",
				mapImageUrl: "https://example.com/cripta.webp",
				studioFurniture: furniture,
				studioCryptFloor: cryptFloor,
				studioWater: water,
				width: 960,
				height: 640,
				gridType: "square",
				gridSize: 40,
				isActive: false,
			},
			[
				{
					id: "wall-1",
					sceneId: "draft",
					kind: "door",
					isOpen: true,
					x1: 40,
					x2: 80,
					y1: 120,
					y2: 120,
				},
			],
			[
				{
					id: "light-1",
					sceneId: "draft",
					shape: "circle",
					source: "sconce",
					x: 60,
					y: 110,
					radius: 160,
					mountAngle: Math.PI / 2,
					level: "bright",
				},
			],
		);
		expect(fixture.remove).toHaveBeenCalledWith("draft");
	});

	it("reusa o arquivo enviado e os mesmos identificadores ao tentar de novo", async () => {
		fixture.read.mockResolvedValue(draft());
		const create = vi
			.fn()
			.mockRejectedValueOnce(new Error("Falha ao gravar paredes"))
			.mockResolvedValueOnce(undefined);
		const close = vi.fn();
		render(
			<VTTStudioImport
				draftId="draft"
				campaignId="campaign"
				onCreate={create}
				onCreateFolder={vi.fn()}
				onClose={close}
			/>,
		);
		fireEvent.click(await screen.findByRole("button", { name: "Criar cena" }));
		expect((await screen.findByRole("alert")).textContent).toContain(
			"Falha ao gravar paredes",
		);
		fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
		await waitFor(() => expect(close).toHaveBeenCalledOnce());
		expect(fixture.upload).toHaveBeenCalledOnce();
		expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
	});

	it("grava passagens só após criar as cenas e retoma sem reenviar os mapas", async () => {
		const root = { ...draft(), initialVisibility: "exploration" };
		const linked = {
			...draft(),
			id: "interior",
			name: "Interior da estalagem",
			walls: [],
		};
		const passages = [
			{
				id: "door",
				scene_id: root.id,
				destination_scene_id: linked.id,
				folderId: root.id,
				label: "Entrar",
				x_ratio: 0.25,
				y_ratio: 0.5,
			},
		];
		fixture.read.mockResolvedValue({ ...root, linked: [linked], passages });
		const create = vi.fn().mockResolvedValue(undefined);
		const links = vi
			.fn()
			.mockRejectedValueOnce(new Error("Falha ao gravar as passagens"))
			.mockResolvedValue(undefined);
		const close = vi.fn();
		const ready = vi.fn();
		const folder = vi.fn();
		render(
			<VTTStudioImport
				draftId={root.id}
				campaignId="campaign"
				onCreate={create}
				onCreateFolder={folder}
				onCreateLinked={create}
				onLinkScenes={links}
				onAdventureReady={ready}
				onClose={close}
			/>,
		);
		const interior = await screen.findByRole("combobox", {
			name: "Visibilidade de Interior da estalagem",
		});
		await act(async () => fireEvent.click(interior));
		const manual = await screen.findByRole("option", {
			name: "Revelação manual",
		});
		await act(async () => fireEvent.mouseMove(manual));
		await act(async () => fireEvent.click(manual));
		fireEvent.click(screen.getByRole("button", { name: "Criar cenas" }));
		expect((await screen.findByRole("alert")).textContent).toContain(
			"Falha ao gravar as passagens",
		);
		expect(create).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				id: linked.id,
				isActive: false,
				fogEnabled: true,
				fogExploration: false,
			}),
			[],
			[],
		);
		expect(create).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				id: root.id,
				folderId: root.id,
				isActive: false,
				fogEnabled: true,
				fogExploration: true,
			}),
			expect.any(Array),
			[],
		);
		expect(create.mock.invocationCallOrder[1]).toBeLessThan(
			links.mock.invocationCallOrder[0],
		);
		expect(fixture.remove).not.toHaveBeenCalled();
		expect(ready).not.toHaveBeenCalled();
		expect(interior).toHaveProperty("disabled", true);
		expect(fixture.save).toHaveBeenLastCalledWith(
			expect.objectContaining({
				visibilityConfirmed: true,
				linked: [expect.objectContaining({ initialVisibility: "manual" })],
			}),
		);

		fireEvent.click(screen.getByRole("button", { name: "Criar cenas" }));
		await waitFor(() => expect(close).toHaveBeenCalledOnce());
		expect(fixture.upload).toHaveBeenCalledTimes(2);
		expect(folder).toHaveBeenCalledTimes(2);
		for (const call of folder.mock.calls)
			expect(call).toEqual([{ id: root.id, name: root.name }]);
		expect(folder.mock.invocationCallOrder[0]).toBeLessThan(
			create.mock.invocationCallOrder[0],
		);
		expect(links).toHaveBeenNthCalledWith(1, root.id, passages);
		expect(links).toHaveBeenNthCalledWith(2, root.id, passages);
		expect(create.mock.calls.slice(2)).toEqual(create.mock.calls.slice(0, 2));
		expect(fixture.remove).toHaveBeenCalledWith(root.id);
		expect(ready).toHaveBeenCalledExactlyOnceWith({
			sceneId: root.id,
			sceneName: root.name,
			title: undefined,
			guideSaved: false,
		});
		expect(links.mock.invocationCallOrder[1]).toBeLessThan(
			ready.mock.invocationCallOrder[0],
		);
	});

	it("leva o ambiente 3D da estalagem para a cena de campanha", async () => {
		const create = vi.fn().mockResolvedValue(undefined);
		fixture.read.mockResolvedValue({
			...draft(),
			name: "Estalagem da Lanterna Baixa",
			environment: "tavern",
		});
		render(
			<VTTStudioImport
				draftId="draft"
				campaignId="campaign"
				onCreate={create}
				onCreateFolder={vi.fn()}
				onClose={vi.fn()}
			/>,
		);
		fireEvent.click(await screen.findByRole("button", { name: "Criar cena" }));
		await waitFor(() =>
			expect(create).toHaveBeenCalledWith(
				expect.objectContaining({
					studioEnvironment: "tavern",
					isActive: false,
				}),
				expect.arrayContaining([
					expect.objectContaining({ kind: "door", isOpen: true }),
				]),
				[],
			),
		);
	});

	it("não oferece gravação quando o rascunho não pertence à campanha", async () => {
		fixture.read.mockResolvedValue(null);
		render(
			<VTTStudioImport
				draftId="draft"
				campaignId="outra"
				onCreate={vi.fn()}
				onCreateFolder={vi.fn()}
				onClose={vi.fn()}
			/>,
		);
		await screen.findByRole("alert");
		expect(screen.queryByRole("button", { name: "Criar cena" })).toBeNull();
		expect(fixture.upload).not.toHaveBeenCalled();
	});
});

it.each([true, false])(
	"prepara a aventura em privado e oferece a publicação após salvar (%s)",
	async (includeGuide) => {
		const uploaded = { url: "/adventure.webp", width: 960, height: 640 };
		const root = {
			...draft(),
			id: "estalagem",
			uploaded,
			name: "Estalagem da Lanterna Baixa",
		};
		const lower = {
			...draft(),
			id: "cripta",
			uploaded,
			name: "Cripta de Salmoura",
		};
		const passages = [
			{
				id: "stairs",
				scene_id: root.id,
				destination_scene_id: lower.id,
				label: "Descer pelo alçapão",
				x_ratio: 0.7,
				y_ratio: 0.4,
			},
		];
		const guide = { id: "guide", title: "O Sino sob a Água", body: "Abertura" };
		fixture.read.mockResolvedValue({
			...root,
			guide,
			adventure: "O Sino sob a Água",
			linked: [lower],
			passages,
		});
		const create = vi.fn().mockResolvedValue(undefined);
		const link = vi.fn().mockResolvedValue(undefined);
		const saveGuide = vi.fn().mockResolvedValue(undefined);
		const createFolder = vi.fn().mockResolvedValue(undefined);
		const close = vi.fn();
		const publish = vi
			.fn()
			.mockRejectedValueOnce(new Error("A mesa não confirmou a publicação."))
			.mockResolvedValue(undefined);

		function ImportFlow() {
			const [ready, setReady] = useState<VTTImportedAdventure | null>(null);
			const [importing, setImporting] = useState(true);
			if (!importing && !ready) return null;
			return importing ? (
				<VTTStudioImport
					draftId={root.id}
					campaignId="campaign"
					onCreate={create}
					onCreateFolder={createFolder}
					onCreateLinked={create}
					onLinkScenes={link}
					onSaveGuide={saveGuide}
					onAdventureReady={setReady}
					onClose={() => setImporting(false)}
				/>
			) : (
				ready && (
					<VTTAdventureReady
						adventure={ready}
						onChange={setReady}
						onOpenGuide={() => {}}
						onInvite={() => {}}
						onOpenCharacters={() => {}}
						onOpenCast={() => {}}
						onPublish={publish}
						onClose={() => {
							close();
							setReady(null);
						}}
					/>
				)
			);
		}

		render(<ImportFlow />);
		expect(
			await screen.findByRole("heading", { name: "O Sino sob a Água" }),
		).toBeTruthy();
		const checkbox = screen.getByRole("checkbox", {
			name: "Guardar roteiro nas Notas do mestre",
		});
		expect(checkbox.getAttribute("aria-checked")).toBe("true");
		if (!includeGuide) fireEvent.click(checkbox);
		fireEvent.click(screen.getByRole("button", { name: "Criar cenas" }));
		expect(
			await screen.findByRole("heading", { name: "Pronto para jogar" }),
		).toBeTruthy();
		expect(
			screen.getByText(`Conferir quem aparece em ${root.name}`),
		).toBeTruthy();
		expect(publish).not.toHaveBeenCalled();
		expect(link).toHaveBeenCalledWith(root.id, passages);
		expect(createFolder).toHaveBeenCalledExactlyOnceWith({
			id: root.id,
			name: "O Sino sob a Água",
		});
		expect(createFolder.mock.invocationCallOrder[0]).toBeLessThan(
			create.mock.invocationCallOrder[0],
		);
		expect(
			create.mock.calls.map(([scene]) => [scene.id, scene.folderId]),
		).toEqual([
			[root.id, root.id],
			[lower.id, root.id],
		]);
		expect(create.mock.invocationCallOrder[1]).toBeLessThan(
			link.mock.invocationCallOrder[0],
		);
		if (includeGuide) {
			expect(saveGuide).toHaveBeenCalledWith(guide);
			expect(link.mock.invocationCallOrder[0]).toBeLessThan(
				saveGuide.mock.invocationCallOrder[0],
			);
			expect(
				screen.getByText("Está nas suas Notas do mestre. Só você lê."),
			).toBeTruthy();
			fireEvent.click(
				screen.getByRole("button", { name: "Publicar para jogadores" }),
			);
			expect((await screen.findByRole("alert")).textContent).toBe(
				"A mesa não confirmou a publicação.",
			);
			expect(close).not.toHaveBeenCalled();
			fireEvent.click(
				screen.getByRole("button", { name: "Publicar para jogadores" }),
			);
			// Ainda há passos abertos: a lista recolhe em vez de sumir.
			expect(
				await screen.findByRole("button", { name: /Pronto para jogar/ }),
			).toBeTruthy();
			expect(close).not.toHaveBeenCalled();
			expect(publish.mock.calls).toEqual([[root.id], [root.id]]);
			expect(create).toHaveBeenCalledTimes(2);
			expect(link).toHaveBeenCalledOnce();
		} else {
			expect(saveGuide).not.toHaveBeenCalled();
			expect(
				screen.queryByText("Está nas suas Notas do mestre. Só você lê."),
			).toBeNull();
			fireEvent.click(
				screen.getByRole("button", { name: "Dispensar a lista" }),
			);
			expect(close).toHaveBeenCalledOnce();
			expect(publish).not.toHaveBeenCalled();
		}
	},
);

it("pode publicar sem névoa uma cena que o gerador sugeriu cobrir", async () => {
	fixture.read.mockResolvedValue({
		...draft(),
		initialVisibility: "exploration",
	});
	const create = vi.fn().mockResolvedValue(undefined);
	render(
		<VTTStudioImport
			draftId="draft"
			campaignId="campaign"
			onCreate={create}
			onCreateFolder={vi.fn()}
			onClose={vi.fn()}
		/>,
	);
	const select = await screen.findByRole("combobox", {
		name: "Visibilidade inicial",
	});
	expect(select.textContent).toContain("Exploração por visão");
	await act(async () => fireEvent.click(select));
	const open = await screen.findByRole("option", { name: "Mapa visível" });
	await act(async () => fireEvent.mouseMove(open));
	await act(async () => fireEvent.click(open));
	fireEvent.click(screen.getByRole("button", { name: "Criar cena" }));
	await waitFor(() =>
		expect(create).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				fogEnabled: false,
				fogExploration: true,
				isActive: false,
			}),
			expect.any(Array),
			[],
		),
	);
});

it.each([true, false])(
	"cria os heróis prontos depois das cenas, se o mestre quiser (%s)",
	async (includeHeroes) => {
		const heroes = [
			{ id: "h1", sheet: { characterName: "Marta Cordame" } },
			{ id: "h2", sheet: { characterName: "Téo Candeia" } },
		];
		fixture.read.mockResolvedValue({
			...draft(),
			uploaded: { url: "/farol.webp", width: 960, height: 640 },
			adventure: "O Farol",
			heroes,
		});
		const create = vi.fn().mockResolvedValue(undefined);
		const createHeroes = vi.fn().mockResolvedValue(undefined);
		render(
			<VTTStudioImport
				draftId="draft"
				campaignId="campaign"
				onCreate={create}
				onCreateFolder={vi.fn().mockResolvedValue(undefined)}
				onCreateHeroes={createHeroes}
				onClose={vi.fn()}
			/>,
		);
		const checkbox = await screen.findByRole("checkbox", {
			name: "Criar 2 heróis prontos",
		});
		expect(screen.getByText(/Marta Cordame, Téo Candeia/)).toBeTruthy();
		if (!includeHeroes) fireEvent.click(checkbox);
		fireEvent.click(screen.getByRole("button", { name: /Criar cena/ }));
		await waitFor(() => expect(fixture.remove).toHaveBeenCalled());
		if (includeHeroes) {
			expect(createHeroes).toHaveBeenCalledExactlyOnceWith(heroes);
			expect(create.mock.invocationCallOrder[0]).toBeLessThan(
				createHeroes.mock.invocationCallOrder[0],
			);
		} else expect(createHeroes).not.toHaveBeenCalled();
	},
);
