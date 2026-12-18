import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { computeEffectiveStats, getEquippedWeaponAttacks } from "@/core/rules";
import { studioEnemySheet } from "@/lib/vtt/studio-enemy-sheet";
import { renderStaticMap } from "./map-canvas";
import { createCatalogMap, MAP_CATALOG } from "./map-catalog";
import { makeEffect } from "./scene-preview";
import { ASSETS } from "./studio-assets";
import {
	sendStudioAdventure,
	sendStudioMap,
	sendStudioTable,
} from "./studio-campaign-export";
import { createCanalDistrict } from "./studio-canal";
import { createCryptLevels, createDungeonDraft } from "./studio-dungeon";
import { makeMap, makeProp, resizeStudioMap } from "./studio-model";
import { createTavernTable } from "./studio-table-model";

const storage = vi.hoisted(() => ({ save: vi.fn(), remember: vi.fn() }));
vi.mock("@/lib/vtt/studio-draft", () => ({
	saveStudioDraft: storage.save,
	rememberStudioDraft: storage.remember,
}));
vi.mock("./map-canvas", () => ({ renderStaticMap: vi.fn() }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

it("prepara a estalagem com sua planta, grade, portas e ambiente 3D", async () => {
	const navigate = vi.fn();
	const drawImage = vi.fn();
	const bytes = new Blob(["plant"], { type: "image/webp" });
	vi.stubGlobal("window", { location: { assign: navigate } });
	vi.stubGlobal("document", {
		createElement: () => ({
			getContext: () => ({ drawImage }),
			toBlob: (save: (image: Blob) => void) => save(bytes),
		}),
	});
	vi.stubGlobal(
		"Image",
		class {
			naturalWidth = 1892;
			naturalHeight = 1290;
			async decode() {}
		},
	);

	await sendStudioTable("campaign", createTavernTable());

	expect(drawImage).toHaveBeenCalledOnce();
	expect(storage.save).toHaveBeenCalledWith(
		expect.objectContaining({
			campaignId: "campaign",
			name: "Estalagem da Lanterna Baixa",
			environment: "tavern",
			play: {
				enemies: [
					expect.objectContaining({
						name: "Capanga do Cais",
						figure: "guard",
						hp: 14,
					}),
					expect.objectContaining({
						name: "Sentinela da Despensa",
						figure: "guard",
						hp: 9,
					}),
				],
				discoveries: [
					expect.objectContaining({
						kind: "letter",
						label: "Baú da despensa",
						skill: "Percepção",
						difficulty: 11,
						x_ratio: expect.closeTo(18.3 / 22),
						y_ratio: expect.closeTo(5.92 / 15),
					}),
				],
			},
			width: 1892,
			height: 1290,
			grid: { size: 86, visible: true },
			walls: expect.arrayContaining([
				expect.objectContaining({
					kind: "door",
					isOpen: true,
					x1: 688,
					y1: 1118,
				}),
				expect.objectContaining({
					kind: "door",
					isOpen: false,
					x1: 1376,
					y1: 344,
				}),
				expect.objectContaining({
					kind: "door",
					isOpen: false,
					x1: 1376,
					y1: 774,
				}),
			]),
		}),
	);
	const firstEnemy = storage.save.mock.calls[0][0].play.enemies[0];
	const sheet = studioEnemySheet(firstEnemy, 0);
	if (!sheet) throw new Error("Inimigo sem ficha independente.");
	const stats = computeEffectiveStats(
		{ ...sheet, id: firstEnemy.id },
		new Map(),
	);
	expect(stats.ac.total).toBe(13);
	expect(
		getEquippedWeaponAttacks(
			sheet.inventoryList,
			stats.scores,
			sheet.proficiencyBonus,
		),
	).toEqual([
		expect.objectContaining({
			name: "Porrete do cais",
			attackBonus: 3,
			formula: "1d6+1",
		}),
	]);
	const id = storage.save.mock.calls[0][0].id;
	expect(storage.remember).toHaveBeenCalledWith("campaign", id);
	expect(navigate).toHaveBeenCalledWith(`/campaigns/campaign/vtt?studio=${id}`);
});

it("grava luzes e móveis públicos em separado e conserva a arte sem modelo na planta", async () => {
	const navigate = vi.fn();
	const bytes = new Blob(["plant"], { type: "image/webp" });
	vi.stubGlobal("window", { location: { assign: navigate } });
	const canvas = {
		width: 640,
		height: 640,
		toBlob: (save: (image: Blob) => void) => save(bytes),
	} as HTMLCanvasElement;
	vi.mocked(renderStaticMap).mockResolvedValue(canvas);
	const byWall = makeEffect("lantern", [{ x: 0.3, y: 0.35 }]);
	const free = makeEffect("lantern", [{ x: 0.75, y: 0.5 }]);
	const secret = { ...free, id: "secret", audience: "gm" } as const;
	const hidden = { ...free, id: "hidden", visible: false };
	const disabledLayer = { ...free, id: "disabled", layer: "overhead" } as const;
	const mist = makeEffect("mist", []);
	const corners = [
		{ x: 0.25, y: 0.5 },
		{ x: 0.25, y: 0.7 },
		{ x: 0.5, y: 0.6 },
	];
	const lava = makeEffect("lava", corners);
	const privateLava = {
		...makeEffect("lava", corners),
		audience: "gm" as const,
	};
	const chest = makeProp(ASSETS[1], { x: 0.7, y: 0.4 });
	const secretChest = { ...chest, id: "private", audience: "gm" as const };
	const table = makeProp(ASSETS[0], { x: 0.2, y: 0.4 });
	const mosaicAsset = ASSETS.find(({ id }) => id === "temple-mosaic");
	if (!mosaicAsset) throw new Error("Mosaico ausente no catálogo");
	const mosaic = makeProp(mosaicAsset, { x: 0.5, y: 0.5 });
	await sendStudioMap("campaign", {
		...makeMap("Cripta", 10, 10),
		finish: { style: "cavern", seed: 53 },
		layers: { ground: true, objects: true, overhead: false },
		tiles: {
			"2,2": "wall",
			"2,3": "wall",
			"2,4": "wall",
			"6,5": "floor",
			"7,5": "door",
			"8,8": "window",
			"4,6": "water",
			"5,6": "water",
		},
		props: [chest, secretChest, table, mosaic],
		effects: [
			secret,
			byWall,
			hidden,
			free,
			disabledLayer,
			mist,
			lava,
			privateLava,
		],
	});
	expect(renderStaticMap).toHaveBeenCalledWith(
		expect.objectContaining({
			tiles: expect.objectContaining({ "8,8": "floor" }),
			props: [secretChest, mosaic],
			effects: [secret, hidden, disabledLayer, mist, privateLava],
		}),
		{ transparentBackground: true },
	);
	const draft = storage.save.mock.calls[0][0];
	expect(draft.water).toEqual([[40000, 60000, 60000, 70000]]);
	expect(draft.environment).toBe("cavern");
	expect(draft.ambientLight).toBe("dim");
	expect(draft.play).toBeUndefined();
	expect(draft.surfaceEffects).toEqual([
		{
			id: lava.id,
			kind: lava.kind,
			points: corners,
			intensity: lava.intensity,
			speed: lava.speed,
		},
	]);
	expect(draft.walls).toContainEqual({
		id: expect.any(String),
		sceneId: draft.id,
		x1: 512,
		x2: 576,
		y1: 544,
		y2: 544,
		kind: "window",
	});
	expect(draft.furniture).toEqual([
		{ kind: "chest", point: chest.point, size: chest.size / 10, angle: 0 },
		{ kind: "table", point: table.point, size: table.size / 10, angle: 0 },
	]);
	expect(draft.lights).toEqual([
		{
			id: expect.any(String),
			sceneId: draft.id,
			x: 174,
			y: 224,
			source: "sconce",
			mountAngle: expect.closeTo(0),
			shape: "circle",
			level: "bright",
			radius: 64 * (2 + 4 * (byWall.intensity / 100)),
		},
		{
			id: expect.any(String),
			sceneId: draft.id,
			x: 480,
			y: 320,
			source: "torch",
			shape: "circle",
			level: "bright",
			radius: 64 * (2 + 4 * (free.intensity / 100)),
		},
	]);
});

it("envia os interiores conectados uma vez e preserva passagens de ida e volta", async () => {
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	vi.mocked(renderStaticMap).mockResolvedValue({
		width: 640,
		height: 480,
		toBlob: (save: (image: Blob) => void) => save(new Blob(["map"])),
	} as HTMLCanvasElement);
	const town = makeMap("Vila");
	const inn = makeMap("Estalagem");
	const cell = makeMap("Adega");
	town.doors = [
		{
			id: "inn",
			label: "Entrar na estalagem",
			playerVisible: true,
			point: { x: 0.25, y: 0.75 },
			target: { mapId: inn.id },
		},
		{
			id: "cell",
			label: "Entrada de serviço",
			point: { x: 0.5, y: 0.75 },
			target: { mapId: cell.id },
		},
	];
	inn.doors = [
		{
			id: "back",
			label: "Voltar à vila",
			point: { x: 0.13, y: 0.42 },
			target: { mapId: town.id },
		},
		{
			id: "cell",
			label: "Descer à adega",
			point: { x: 0.5, y: 0.5 },
			target: { mapId: cell.id },
		},
	];
	await sendStudioMap("campaign", town, [town, inn, cell]);
	const root = storage.save.mock.calls[0][0];
	expect(root.linked.map(({ name }: { name: string }) => name)).toEqual([
		"Estalagem",
		"Adega",
	]);
	expect(renderStaticMap).toHaveBeenCalledTimes(3);
	expect(root.passages).toContainEqual({
		id: expect.any(String),
		scene_id: root.id,
		destination_scene_id: root.linked[0].id,
		label: "Entrar na estalagem",
		player_visible: true,
		x_ratio: 0.25,
		y_ratio: 0.75,
	});
	expect(
		root.passages.find(
			({ label }: { label: string }) => label === "Voltar à vila",
		),
	).toMatchObject({
		scene_id: root.linked[0].id,
		destination_scene_id: root.id,
	});
	expect(
		root.passages.filter(
			({ destination_scene_id }: { destination_scene_id: string }) =>
				destination_scene_id === root.linked[1].id,
		),
	).toHaveLength(2);
	expect(root.passages).toContainEqual(
		expect.objectContaining({
			scene_id: root.linked[1].id,
			destination_scene_id: root.id,
			label: "Voltar para Vila",
			x_ratio: cell.token.x,
			y_ratio: cell.token.y,
		}),
	);
	expect(cell.doors).toBeUndefined();
});

it("exporta a cripta gerada com o ossuário desenhado, a bruma e a escada de volta", async () => {
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	vi.mocked(renderStaticMap).mockResolvedValue({
		width: 2080,
		height: 2080,
		toBlob: (save: (image: Blob) => void) => save(new Blob(["map"])),
	} as HTMLCanvasElement);
	const [upper, lower] = createCryptLevels(
		4,
		159,
		["upper", "lower"],
		"exploration",
		true,
		[0, 0],
		undefined,
		[9, 5, 4, 0],
	);
	const propId = upper.generatedClue?.propId;
	if (!propId) throw Error("Vestíbulo sem objeto de pista");
	const edited = {
		...upper,
		ambientLight: "dim" as const,
		ambiencePreset: "rain" as const,
		generatedClueOverride: {
			propId,
			content: {
				kind: "letter",
				label: "Pia da guarda",
				skill: "Investigação",
				title: "O sino sob a água",
				body: "Desça depois que o sino tocar três vezes.",
				difficulty: 16,
				radius_cells: 2.5,
			},
		},
	};
	await sendStudioMap("campaign", edited, [
		edited,
		{
			...lower,
			entryPoint: lower.token,
			ambientLight: "dark",
			ambiencePreset: "cave",
		},
	]);

	expect(renderStaticMap).toHaveBeenNthCalledWith(
		1,
		expect.objectContaining({
			finish: expect.objectContaining({ style: "crypt" }),
		}),
		expect.objectContaining({ transparentBackground: true }),
	);
	expect(renderStaticMap).toHaveBeenNthCalledWith(
		2,
		expect.objectContaining({
			finish: expect.objectContaining({ style: "crypt" }),
		}),
		expect.objectContaining({ transparentBackground: true }),
	);
	const draft = storage.save.mock.calls[0][0];
	expect(draft.linked).toHaveLength(1);
	const ossuary = draft.linked[0];
	expect(draft.furniture).toContainEqual(
		expect.objectContaining({
			kind: "crypt-bell",
			point: expect.any(Object),
			angle: expect.any(Number),
		}),
	);
	expect(draft.ambientLight).toBe("dim");
	expect(ossuary.entryPoint).toEqual(lower.token);
	expect(ossuary.ambientLight).toBe("dark");
	expect(draft.ambiencePreset).toBe("rain");
	expect(ossuary.ambiencePreset).toBe("cave");
	expect(ossuary.lights).toContainEqual(
		expect.objectContaining({ level: "bright" }),
	);
	expect(draft.play).toMatchObject({
		enemies: [],
		discoveries: [
			{
				scene_id: draft.id,
				kind: "letter",
				title: "O sino sob a água",
				body: "Desça depois que o sino tocar três vezes.",
				difficulty: 16,
				radius_cells: 2.5,
			},
		],
	});
	expect(ossuary.play).toMatchObject({
		enemies: [expect.any(Object), expect.any(Object)],
		discoveries: [
			{ scene_id: ossuary.id, kind: "letter", title: "O último juramento" },
		],
	});
	expect(ossuary).toMatchObject({
		name: "Ossuário inferior",
		furniture: expect.arrayContaining([
			expect.objectContaining({ kind: "stone-stair", angle: 0 }),
		]),
		surfaceEffects: [expect.objectContaining({ kind: "mist" })],
	});
	expect(draft.furniture).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ kind: "stone-stair", angle: 180 }),
		]),
	);
	expect(draft.surfaceEffects).toMatchObject([
		{ id: "sanctum-mist", kind: "mist" },
	]);
	expect(draft.passages).toEqual([
		expect.objectContaining({
			scene_id: draft.id,
			destination_scene_id: ossuary.id,
			label: "Descer ao ossuário",
		}),
		expect.objectContaining({
			scene_id: ossuary.id,
			destination_scene_id: draft.id,
			label: "Subir para a cripta",
			x_ratio: lower.token.x,
			y_ratio: lower.token.y,
		}),
	]);
});

it("mantém as edições da mesa de teste e leva também as passagens do mapa de origem", async () => {
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	const bytes = new Blob(["plant"], { type: "image/webp" });
	const canvas = {
		width: 960,
		height: 640,
		toBlob: (save: (image: Blob) => void) => save(bytes),
	};
	vi.stubGlobal("document", {
		createElement: () => ({
			...canvas,
			getContext: () => ({ drawImage: vi.fn() }),
		}),
	});
	vi.stubGlobal(
		"Image",
		class {
			naturalWidth = 960;
			naturalHeight = 640;
			async decode() {}
		},
	);
	vi.mocked(renderStaticMap).mockResolvedValue(canvas as HTMLCanvasElement);
	const root = makeMap("Mapa do Studio");
	const interior = makeMap("Interior");
	root.doors = [
		{
			id: "entrada",
			label: "Entrar",
			point: { x: 0.2, y: 0.8 },
			target: { mapId: interior.id },
		},
	];
	const scene = createTavernTable();
	scene.studioMapId = root.id;
	scene.title = "Planta ajustada no teste";
	scene.ambientLight = "dark";
	await sendStudioTable("campaign", scene, root, [interior]);
	const saved = storage.save.mock.calls[0][0];
	expect(saved.name).toBe("Planta ajustada no teste");
	expect(saved.ambientLight).toBe("dark");
	expect(saved.linked[0].name).toBe("Interior");
	expect(saved.passages[0]).toMatchObject({
		scene_id: saved.id,
		destination_scene_id: saved.linked[0].id,
		x_ratio: 0.2,
		y_ratio: 0.8,
	});
});

it("liga a saída de um interior ainda não visitado ao mapa que o abriu", async () => {
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	vi.mocked(renderStaticMap).mockResolvedValue({
		width: 640,
		height: 480,
		toBlob: (save: (image: Blob) => void) => save(new Blob(["map"])),
	} as HTMLCanvasElement);

	const template = MAP_CATALOG.find(({ outside }) => outside);
	if (!template) throw new Error("O catálogo precisa de um interior.");
	const interior = createCatalogMap(template);
	const catalogExit = interior.doors?.find(({ label }) =>
		label.startsWith("Sair para "),
	);
	if (!catalogExit) throw new Error("O interior precisa de uma saída.");
	const village = makeMap("Vila da campanha");
	village.doors = [
		{
			id: "entrance",
			label: "Entrar",
			point: { x: 0.25, y: 0.75 },
			target: { template: template.id },
		},
	];

	await sendStudioMap("campaign", village);
	const saved = storage.save.mock.calls[0][0];
	const room = saved.linked[0];
	expect(saved.linked).toHaveLength(1);
	expect(saved.passages).toContainEqual(
		expect.objectContaining({
			scene_id: room.id,
			destination_scene_id: saved.id,
			label: "Sair para Vila da campanha",
			x_ratio: catalogExit.point.x,
			y_ratio: catalogExit.point.y,
		}),
	);
});

it("prepara os dois encontros da aventura em um rascunho e configura a chegada de ida e de volta", async () => {
	const navigate = vi.fn();
	const bytes = new Blob(["plant"], { type: "image/webp" });
	vi.stubGlobal("window", { location: { assign: navigate } });
	vi.stubGlobal("document", {
		createElement: () => ({
			getContext: () => ({ drawImage: vi.fn() }),
			toBlob: (save: (image: Blob) => void) => save(bytes),
		}),
	});
	vi.stubGlobal(
		"Image",
		class {
			naturalWidth = 1920;
			naturalHeight = 1280;
			async decode() {}
		},
	);

	await sendStudioAdventure("campaign");
	const [root] = storage.save.mock.calls[0];
	const [crypt] = root.linked;
	expect(storage.save).toHaveBeenCalledOnce();
	expect(root.adventure).toBe("O Sino sob a Água");
	expect(root.guide).toMatchObject({
		id: expect.any(String),
		title: root.adventure,
		body: expect.stringMatching(
			/Abertura[\s\S]*CD 11[\s\S]*CD 12[\s\S]*Desfecho[\s\S]*Aurel/,
		),
	});
	expect(root.name).toBe("Estalagem da Lanterna Baixa");
	expect(crypt.name).toBe("Cripta de Salmoura");
	expect(crypt.initialVisibility).toBe("exploration");
	expect(root.initialVisibility).toBeUndefined();
	expect(crypt.ambiencePreset).toBe("crypt");
	for (const scene of [root, crypt]) {
		expect(scene.play.enemies).toHaveLength(2);
		expect(scene.play.discoveries).toEqual([
			expect.objectContaining({ scene_id: scene.id, kind: "letter" }),
		]);
	}
	expect(root.passages).toEqual([
		expect.objectContaining({
			scene_id: root.id,
			destination_scene_id: crypt.id,
			label: "Descer pelo alçapão",
			x_ratio: expect.closeTo(19.1 / 22),
		}),
		expect.objectContaining({
			scene_id: crypt.id,
			destination_scene_id: root.id,
			label: "Subir para a despensa",
			x_ratio: expect.closeTo(4.5 / 24),
		}),
	]);
	expect(navigate).toHaveBeenCalledWith(
		`/campaigns/campaign/vtt?studio=${root.id}`,
	);
});

it("publica um bairro com todos os interiores e as entradas de ida e volta", async () => {
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	vi.mocked(renderStaticMap).mockResolvedValue({
		width: 640,
		height: 480,
		toBlob: (save: (image: Blob) => void) => save(new Blob(["map"])),
	} as HTMLCanvasElement);
	const { map, interiors } = createCanalDistrict(
		8,
		249,
		"bairro",
		"drizzle",
		"meander",
	);
	const home = interiors.find(({ name }) => name === "Casa da Ponte Velha");
	const window =
		home && Object.keys(home.tiles).find((key) => home.tiles[key] === "window");
	if (!home || !window) throw Error("Casa sem janela.");
	home.initialOpenings = { [window]: "window" };
	await sendStudioMap("campaign", map, interiors);
	const [saved] = storage.save.mock.calls[0];
	expect(saved.linked.map(({ name }: { name: string }) => name)).toEqual(
		interiors.map(({ name }) => name),
	);
	expect(saved.ambiencePreset).toBe("rain");
	expect(saved.furniture).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ kind: "stall", angle: 270 }),
			expect.objectContaining({ kind: "stall", angle: 90 }),
			expect.objectContaining({ kind: "fish-crates" }),
		]),
	);
	const [exteriorPaint] = vi.mocked(renderStaticMap).mock.calls[0];
	expect(
		exteriorPaint.props.some(
			({ asset }) => asset === "stall" || asset === "fish-crates",
		),
	).toBe(false);
	expect(
		new Set(saved.water?.map(([left]: number[]) => left)).size,
	).toBeGreaterThan(3);
	const house = saved.linked.find(
		({ name }: { name: string }) => name === "Casa da Ponte Velha",
	);
	expect(saved.cryptFloor).toBeUndefined();
	expect(house?.cryptFloor?.cells).toEqual(
		expect.arrayContaining([expect.objectContaining({ wood: true })]),
	);
	expect(
		house?.walls.filter(({ isOpen }: { isOpen?: boolean }) => isOpen),
	).toEqual([expect.objectContaining({ kind: "window", isOpen: true })]);
	expect(house?.furniture).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ kind: "dining" }),
			expect.objectContaining({ kind: "double-bed" }),
		]),
	);
	expect(
		saved.furniture.filter(
			({ kind }: { kind: string }) => kind === "stone-bridge",
		),
	).toHaveLength(2);
	expect(
		saved.furniture.filter(
			({ kind }: { kind: string }) => kind === "slate-roof",
		),
	).toHaveLength(8);
	expect(
		saved.linked.every(({ furniture }: { furniture: { kind: string }[] }) =>
			furniture.every(({ kind }) => kind !== "slate-roof"),
		),
	).toBe(true);
	expect(
		saved.surfaceEffects.map(({ kind }: { kind: string }) => kind),
	).toEqual(["rain", "mist"]);
	expect(
		saved.linked.map(
			({ ambiencePreset }: { ambiencePreset: string }) => ambiencePreset,
		),
	).toEqual(interiors.map(() => "hearth"));
	expect(saved.passages).toHaveLength(interiors.length * 2);
	for (const [index, interior] of interiors.entries()) {
		const entry = map.doors?.[index];
		const exit = interior.doors?.[0];
		expect(saved.passages).toContainEqual(
			expect.objectContaining({
				scene_id: saved.id,
				destination_scene_id: saved.linked[index].id,
				player_visible: true,
				x_ratio: entry?.point.x,
				y_ratio: entry?.point.y,
			}),
		);
		expect(saved.passages).toContainEqual(
			expect.objectContaining({
				scene_id: saved.linked[index].id,
				destination_scene_id: saved.id,
				player_visible: true,
				x_ratio: exit?.point.x,
				y_ratio: exit?.point.y,
			}),
		);
	}
});

it("publica o baú e o encontro no posto desenhado, respeitando o novo ponto após ampliar a planta", async () => {
	const bytes = new Blob(["plant"], { type: "image/webp" });
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	vi.mocked(renderStaticMap).mockResolvedValue({
		width: 1920,
		height: 1920,
		toBlob: (save: (image: Blob) => void) => save(bytes),
	} as HTMLCanvasElement);

	const generated = createDungeonDraft(
		"keep",
		6,
		159,
		"loop",
		true,
		0,
		[5, 6, 7, 11, 15],
	);
	const map = { ...generated, entryPoint: generated.token };
	const larger = resizeStudioMap(map, map.width + 4, map.height + 6, {
		col: 2,
		row: 3,
	});
	if (!larger) throw new Error("Planta redimensionada ausente");
	const chest = larger.props.find(
		({ id }) => id === larger.generatedEncounter?.cluePropId,
	);
	if (!chest) throw new Error("Baú da tesouraria ausente");

	await sendStudioMap("campaign", larger);
	const saved = storage.save.mock.lastCall?.[0];
	expect(saved.initialVisibility).toBe("exploration");
	expect(saved.entryPoint).toEqual({
		x: (map.token.x * map.width + 2) / larger.width,
		y: (map.token.y * map.height + 3) / larger.height,
	});
	expect(saved.play.discoveries).toEqual([
		expect.objectContaining({
			scene_id: saved.id,
			kind: "treasure",
			x_ratio: chest.point.x,
			y_ratio: chest.point.y,
			reward_name: "Selo de bronze da guarnição",
		}),
	]);
	expect(saved.play.enemies).toEqual(
		larger.generatedEncounter?.enemyPoints.map((point) =>
			expect.objectContaining({ point, combat: expect.any(Object) }),
		),
	);

	vi.stubGlobal("document", {
		createElement: () => ({
			getContext: () => ({ drawImage: vi.fn() }),
			toBlob: (save: (image: Blob) => void) => save(bytes),
		}),
	});
	vi.stubGlobal(
		"Image",
		class {
			naturalWidth = 1920;
			naturalHeight = 1920;
			async decode() {}
		},
	);
	await sendStudioTable(
		"campaign",
		{
			...createTavernTable(),
			title: larger.name,
			theme: undefined,
			studioMapId: larger.id,
			width: 1920,
			height: 1920,
			top: 0,
			bottom: 1920,
			cell: 1920 / larger.width,
			walls: [],
		},
		larger,
	);
	expect(storage.save.mock.lastCall?.[0].play.discoveries).toEqual([
		expect.objectContaining({ x_ratio: chest.point.x, y_ratio: chest.point.y }),
	]);
	expect(storage.save.mock.lastCall?.[0].play.enemies).toHaveLength(2);
	expect(storage.save.mock.lastCall?.[0].entryPoint).toEqual(saved.entryPoint);

	await sendStudioMap("campaign", {
		...larger,
		props: larger.props.filter(({ id }) => id !== chest.id),
	});
	expect(storage.save.mock.lastCall?.[0].play.discoveries).toEqual([]);
});

it("leva as lajes da planta à campanha com as dimensões originais do Studio", async () => {
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	const webp = new Blob(["plant"], { type: "image/webp" });
	vi.mocked(renderStaticMap).mockResolvedValue({
		width: 600,
		height: 360,
		toBlob: (save: (image: Blob) => void) => save(webp),
	} as HTMLCanvasElement);
	await sendStudioMap("campaign", {
		...makeMap("Cripta", 10, 6),
		finish: { style: "crypt", seed: 165 },
		tiles: { "1,1": "floor", "2,1": "wall", "3,1": "wood", "4,1": "water" },
	});
	expect(storage.save).toHaveBeenCalledWith(
		expect.objectContaining({
			cryptFloor: {
				columns: 10,
				rows: 6,
				cells: [{ col: 1, row: 1, variant: expect.any(Number), shaded: true }],
			},
		}),
	);
});

it("publica uma arandela apagada sem incorporar a chama à imagem", async () => {
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	vi.mocked(renderStaticMap).mockResolvedValueOnce({
		width: 1200,
		height: 800,
		toBlob: (save: (image: Blob) => void) => save(new Blob(["mapa"])),
	} as HTMLCanvasElement);
	const map = {
		...makeMap("Sala escura"),
		width: 24,
		height: 16,
		ambientLight: "dark" as const,
	};
	const effect = {
		...makeEffect("lantern", [{ x: 0.25, y: 0.32 }]),
		lightLevel: "dark" as const,
		lightRadiusCells: 5,
	};
	await sendStudioMap("campaign", { ...map, effects: [effect] });
	expect(renderStaticMap).toHaveBeenCalledWith(
		expect.objectContaining({ effects: [] }),
		expect.any(Object),
	);
	expect(storage.save).toHaveBeenCalledWith(
		expect.objectContaining({
			ambientLight: "dark",
			lights: [expect.objectContaining({ level: "dark", radius: 250 })],
		}),
	);
});

it("publica descobertas vinculadas à posição dos objetos visíveis após a expansão do mapa", async () => {
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	vi.mocked(renderStaticMap).mockResolvedValue({
		width: 640,
		height: 640,
		toBlob: (save: (image: Blob) => void) => save(new Blob(["map"])),
	} as HTMLCanvasElement);
	const asset = ASSETS.find(({ id }) => id === "chest");
	if (!asset) throw Error("Baú ausente da biblioteca");
	const trap = makeProp(asset, { x: 0.15, y: 0.25 });
	const treasure = makeProp(asset, { x: 0.35, y: 0.45 });
	const secret = { ...makeProp(asset, trap.point), audience: "gm" as const };
	const blocked = makeProp(asset, { x: 0.55, y: 0.45 });
	const removed = makeProp(asset, trap.point);
	const trapFields = {
		kind: "trap",
		label: "Baú selado",
		skill: "Percepção",
		title: "Selo na fechadura",
		body: "O selo esconde uma agulha.",
		difficulty: 14,
		radius_cells: 2,
		trap_consequence: "A agulha dispara.",
		trap_damage: 4,
	};
	const expanded = resizeStudioMap(
		{
			...makeMap("Cofres da guarda", 10, 10),
			tiles: { "1,2": "floor", "3,4": "grass", "5,4": "wall" },
			props: [trap, treasure, secret, blocked],
			objectDiscoveries: {
				[trap.id]: trapFields,
				[treasure.id]: {
					...trapFields,
					kind: "treasure",
					label: "Baú de provisões",
					difficulty: 0,
					trap_consequence: null,
					trap_damage: null,
					reward_name: "Pérola",
					reward_quantity: 2,
				},
				[secret.id]: { ...trapFields, label: "Baú do mestre" },
				[blocked.id]: { ...trapFields, label: "Baú dentro da parede" },
				[removed.id]: { ...trapFields, label: "Baú removido" },
			},
		},
		12,
		14,
		{ col: 1, row: 3 },
	);
	if (!expanded) throw Error("Não foi possível expandir o mapa");

	await sendStudioMap("campaign", expanded);

	const draft = storage.save.mock.calls[0][0];
	expect(draft.play.discoveries).toEqual([
		expect.objectContaining({
			...trapFields,
			scene_id: draft.id,
			x_ratio: expect.closeTo(2.5 / 12),
			y_ratio: expect.closeTo(5.5 / 14),
		}),
		expect.objectContaining({
			kind: "treasure",
			label: "Baú de provisões",
			difficulty: 0,
			reward_name: "Pérola",
			reward_quantity: 2,
			scene_id: draft.id,
			x_ratio: expect.closeTo(4.5 / 12),
			y_ratio: expect.closeTo(7.5 / 14),
		}),
	]);
});

it("publica no piso 3D o mesmo mosaico da planta, sem passar pela porta nem enviar o nome da sala", async () => {
	vi.stubGlobal("window", { location: { assign: vi.fn() } });
	vi.mocked(renderStaticMap).mockResolvedValueOnce({
		width: 500,
		height: 500,
		toBlob: (save: (image: Blob) => void) => save(new Blob(["planta"])),
	} as HTMLCanvasElement);
	const map = makeMap("Cripta", 5, 5);
	map.finish = { style: "crypt", seed: 187 };
	for (let x = 0; x < 5; x++)
		for (let y = 0; y < 5; y++) map.tiles[`${x},${y}`] = "floor";
	map.tiles["4,2"] = "door";
	map.roomLabels = [
		{
			name: "A tumba do conselheiro",
			purpose: "chapel",
			point: { x: 0.5, y: 0.5 },
			motif: "sun",
		},
	];
	await sendStudioMap("campaign", map);
	const marks = [{ col: 2, row: 2, motif: "sun", radius: 1.38 }];
	expect(renderStaticMap).toHaveBeenCalledWith(
		expect.objectContaining({
			tiles: expect.objectContaining({ "4,2": "floor" }),
		}),
		expect.objectContaining({ inlays: marks }),
	);
	expect(storage.save.mock.calls[0][0].cryptFloor.inlays).toEqual(marks);
	expect(JSON.stringify(storage.save.mock.calls[0][0])).not.toContain(
		"A tumba do conselheiro",
	);
});
