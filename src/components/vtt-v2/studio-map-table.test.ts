import { expect, it, vi } from "vitest";
import { studioEnemySheet } from "@/lib/vtt/studio-enemy-sheet";
import { renderStaticMap } from "./map-canvas";
import { makeEffect } from "./scene-preview";
import { ASSETS } from "./studio-assets";
import { discoveryPoint } from "./studio-discovery";
import { createCryptLevels, createDungeonDraft } from "./studio-dungeon";
import {
	changeStudioOpponent,
	prepareStudioGeneratedPlay,
	studioEncounterPositions,
} from "./studio-generated-play";
import { prepareStudioMapTable } from "./studio-map-table";
import { hasStudioInteriorFootprint, makeMap, makeProp } from "./studio-model";
import { resolveStudioPassage } from "./studio-passage-destination";
import { tableMoveIssue } from "./studio-table-model";

vi.mock("./map-canvas", () => ({ renderStaticMap: vi.fn() }));

it("preserva as artes públicas na planta e alinha paredes, tochas e móveis no 3D", async () => {
	const map = createDungeonDraft("crypt", 4, 159);
	map.ambientLight = "dark";
	const point = { x: 0.28, y: 0.63 };
	const chest = makeProp(ASSETS[1], point);
	const privateChest = {
		...makeProp(ASSETS[1], point),
		audience: "gm" as const,
	};
	const hiddenChest = { ...makeProp(ASSETS[1], point), visible: false };
	const overheadChest = {
		...makeProp(ASSETS[1], point),
		layer: "overhead" as const,
	};
	const table = makeProp(ASSETS[0], point);
	const arch = ASSETS.find(({ id }) => id === "arch");
	if (!arch) throw Error("Arte de arco ausente");
	const flatObject = makeProp(arch, point);
	map.tiles["0,0"] = "pavers";
	const secret = { ...makeEffect("lantern", [point]), audience: "gm" as const };
	map.props = [
		{ ...chest, angle: 90 },
		privateChest,
		hiddenChest,
		overheadChest,
		table,
		flatObject,
	];
	map.effects.push(secret);
	const width = map.width * 30;
	const height = map.height * 30;
	for (const image of ["planta", "piso"]) {
		vi.mocked(renderStaticMap).mockResolvedValueOnce({
			width,
			height,
			toDataURL: () => image,
		} as HTMLCanvasElement);
	}

	const result = await prepareStudioMapTable(map);
	expect(result.planImage).toBe("planta");
	expect(result.image).toBe("piso");
	expect(result.ambientLight).toBe("dark");
	expect(result.furniture).toEqual([
		{
			id: chest.id,
			kind: "chest",
			size: chest.size * 30,
			angle: 90,
			point: { x: point.x * width, y: point.y * height },
		},
		{
			id: table.id,
			kind: "table",
			size: table.size * 30,
			angle: 0,
			point: { x: point.x * width, y: point.y * height },
		},
	]);
	expect(result.walls.some(({ kind }) => kind === "door")).toBe(true);
	const publicLanterns = map.effects.filter(
		({ audience, kind }) => audience === "everyone" && kind === "lantern",
	);
	expect(result.lights?.map(({ source }) => source)).toEqual(
		publicLanterns.map(() => "sconce"),
	);
	expect(result.surfaceEffects).toMatchObject([
		{ id: "sanctum-mist", kind: "mist" },
	]);
	expect(result.tokens[0]?.point).toEqual({
		x: map.token.x * width,
		y: map.token.y * height,
	});
	expect(renderStaticMap).toHaveBeenNthCalledWith(
		1,
		expect.objectContaining({ props: map.props }),
		{ signal: undefined, inlays: result.cryptFloor?.inlays },
	);
	expect(renderStaticMap).toHaveBeenNthCalledWith(
		2,
		expect.objectContaining({
			props: [privateChest, hiddenChest, overheadChest, flatObject],
			effects: [secret],
			tiles: expect.objectContaining({ "0,0": "pavers" }),
		}),
		{ transparentBackground: true, inlays: result.cryptFloor?.inlays },
	);
});

it("recorta apenas os interiores com piso próprio e preserva o fundo de outros mapas", () => {
	const room = {
		...makeMap("Sala"),
		tiles: { "1,1": "wall", "1,2": "floor" },
	} as const;
	expect(hasStudioInteriorFootprint(room)).toBe(true);
	expect(hasStudioInteriorFootprint({ ...room, background: "mapa.webp" })).toBe(
		false,
	);
	expect(
		hasStudioInteriorFootprint({
			...room,
			tiles: { ...room.tiles, "0,0": "grass" },
		}),
	).toBe(false);
	expect(
		hasStudioInteriorFootprint({ ...room, tiles: { "1,1": "wall" } }),
	).toBe(false);
	expect(
		hasStudioInteriorFootprint({
			...room,
			layers: { ...room.layers, ground: false },
		}),
	).toBe(false);
});

it("separa os efeitos 3D públicos da imagem usada no tabuleiro", async () => {
	vi.mocked(renderStaticMap).mockClear();
	const polygon = [
		{ x: 0.2, y: 0.2 },
		{ x: 0.7, y: 0.25 },
		{ x: 0.6, y: 0.4 },
	];
	const lava = makeEffect("lava", polygon);
	const mist = makeEffect("mist", polygon);
	const secret = { ...makeEffect("mist", polygon), audience: "gm" as const };
	const hidden = { ...makeEffect("lava", polygon), visible: false };
	const snow = makeEffect("snow", polygon);
	const map = {
		...makeMap("Vulcão"),
		effects: [lava, mist, secret, hidden, snow, makeEffect("water", polygon)],
	};
	for (const image of ["planta", "piso"]) {
		vi.mocked(renderStaticMap).mockResolvedValueOnce({
			width: 900,
			height: 600,
			toDataURL: () => image,
		} as HTMLCanvasElement);
	}
	const table = await prepareStudioMapTable(map);
	expect(table.surfaceEffects).toEqual(
		[lava, mist, snow].map(({ id, points, kind, intensity, speed }) => ({
			id,
			points,
			kind,
			intensity,
			speed,
		})),
	);
	expect(renderStaticMap).toHaveBeenNthCalledWith(
		1,
		expect.objectContaining({ effects: map.effects }),
		{ signal: undefined },
	);
	expect(renderStaticMap).toHaveBeenNthCalledWith(
		2,
		expect.objectContaining({ effects: [secret, hidden, map.effects.at(-1)] }),
		{ transparentBackground: false },
	);
});

it("projeta os dois acessos da cripta gerada no mesmo espaço das paredes e dos tokens", async () => {
	const levels = createCryptLevels(
		4,
		159,
		["upper", "lower"],
		"exploration",
		true,
	);
	for (const map of levels) {
		const [door] = map.doors ?? [];
		const width = map.width * 48;
		const height = map.height * 48;
		const canvas = {
			width,
			height,
			toDataURL: () => "mapa",
		} as HTMLCanvasElement;
		vi.mocked(renderStaticMap)
			.mockResolvedValueOnce(canvas)
			.mockResolvedValueOnce(canvas);
		const table = await prepareStudioMapTable(map);
		const [discovery] = table.discoveries ?? [];
		expect(table.sampleCard).toBeUndefined();
		if (map.id === "lower") {
			const clue = map.props.find(
				({ id }) => id === map.generatedEncounter?.cluePropId,
			);
			if (!discovery || !clue) throw Error("Inscrição ausente no ossuário");
			expect(discovery.title).toBe("O último juramento");
			expect(
				table.preparedEnemies?.map(({ name, hp, armorClass }) => ({
					name,
					hp,
					armorClass,
				})),
			).toEqual([
				{ name: "Sentinela do selo", hp: 14, armorClass: 13 },
				{ name: "Acólita do juramento", hp: 9, armorClass: 11 },
			]);
			expect(table.tokens.map(({ id }) => id)).toEqual(["scout"]);
			expect(table.preparedEnemies?.map(({ point }) => point)).toEqual(
				map.generatedEncounter?.enemyPoints.map(({ x, y }) => ({
					x: x * width,
					y: y * height,
				})),
			);
			const point = discoveryPoint(discovery, table.cell);
			expect(point.x).toBeCloseTo(clue.point.x * width);
			expect(point.y).toBeCloseTo(clue.point.y * height);
		} else {
			const basin = map.props.find(
				({ id }) => id === map.generatedClue?.propId,
			);
			if (!discovery || !basin) throw Error("Pista do vestíbulo ausente");
			expect(discovery.title).toBe("Vigília do ossuário");
			const point = discoveryPoint(discovery, table.cell);
			expect(point.x).toBeCloseTo(basin.point.x * width);
			expect(point.y).toBeCloseTo(basin.point.y * height);
			expect(table.preparedEnemies).toEqual([]);
		}

		const [access] = table.passages ?? [];
		expect(access).toEqual({
			id: door.id,
			label: door.label,
			point: { x: door.point.x * width, y: door.point.y * height },
		});
		expect(tableMoveIssue(table, access.point, access.point)).toBeNull();
		const other = levels.find(({ id }) => id !== map.id);
		expect(resolveStudioPassage(map, door, levels)?.entrance).toEqual(
			other?.doors?.[0].point,
		);
	}
});

it("renderiza e codifica só o piso para a prévia e interrompe um trabalho cancelado", async () => {
	const bake = vi.mocked(renderStaticMap);
	bake.mockClear();
	const map = createDungeonDraft("house", 8, 253);
	const encode = vi.fn(() => "piso");
	const canvas = {
		width: 2048,
		height: 1536,
		toDataURL: encode,
	} as unknown as HTMLCanvasElement;
	const controller = new AbortController();
	bake.mockResolvedValueOnce(canvas);
	const table = await prepareStudioMapTable(map, {
		includePlan: false,
		signal: controller.signal,
	});
	expect(bake).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining({ grid: false }),
		{ transparentBackground: true, signal: controller.signal },
	);
	expect(table.image).toBe("piso");
	expect(table.planImage).toBeUndefined();
	expect(table.width).toBe(2048);
	expect(table.furniture?.length).toBeGreaterThan(0);
	expect(encode).toHaveBeenCalledExactlyOnceWith("image/webp", 0.93);

	const interrupted = new AbortController();
	bake.mockImplementationOnce(async () => {
		interrupted.abort();
		return canvas;
	});
	await expect(
		prepareStudioMapTable(map, {
			includePlan: false,
			signal: interrupted.signal,
		}),
	).rejects.toMatchObject({ name: "AbortError" });
	expect(encode).toHaveBeenCalledTimes(1);
});

it.each(["crypt", "keep"] as const)(
	"escolhe criaturas em %s e conserva as posições, a pista e o perfil na mesa e na campanha",
	async (theme) => {
		const original = createDungeonDraft(theme, 4, 159, "loop", true);
		const slots = studioEncounterPositions(original);
		const first = changeStudioOpponent(original, 0, "drake");
		const map = changeStudioOpponent(first, 1, "spider");
		expect(original.generatedEncounter?.creatures).toBeUndefined();
		expect(first.generatedEncounter?.creatures).toEqual({ 0: "drake" });
		expect(changeStudioOpponent(map, 1, "spider")).toBe(map);
		expect(changeStudioOpponent(map, 8, "wolf")).toBe(map);
		expect(studioEncounterPositions(map).map(({ point }) => point)).toEqual(
			slots.map(({ point }) => point),
		);
		const restored = changeStudioOpponent(map, 0, null);
		expect(studioEncounterPositions(restored)[0]).toEqual(slots[0]);
		expect(studioEncounterPositions(restored)[1]).toMatchObject({
			figure: "spider",
			hp: 11,
		});
		expect(changeStudioOpponent(restored, 1, null)).toEqual(original);
		const canvas = {
			width: map.width * 48,
			height: map.height * 48,
			toDataURL: () => "mapa",
		} as HTMLCanvasElement;
		vi.mocked(renderStaticMap)
			.mockResolvedValueOnce(canvas)
			.mockResolvedValueOnce(canvas);
		const table = await prepareStudioMapTable(map);
		expect(table.tokens.map(({ id }) => id)).toEqual(["scout"]);
		expect(table.preparedEnemies).toMatchObject([
			{ name: "Draco de brasas", figure: "drake", hp: 19, armorClass: 14 },
			{ name: "Aranha da cripta", figure: "spider", hp: 11, armorClass: 12 },
		]);
		const draft = prepareStudioGeneratedPlay(map, "sample");
		if (!draft) throw Error("Encontro ausente");
		expect(draft.discoveries).toHaveLength(1);
		expect(draft.discoveries[0].title).toBe(
			prepareStudioGeneratedPlay(original, "sample")?.discoveries[0].title,
		);
		expect(draft.enemies[0]).toMatchObject({
			figure: "drake",
			point: slots[0].point,
		});
		expect(studioEnemySheet(draft.enemies[0], 123)).toMatchObject({
			characterName: "Draco de brasas",
			health: 19,
			healthMax: 19,
			armorClass: 14,
			inventoryList: [
				{ name: "Garras em brasa", weapon: { damageType: "fire" } },
			],
		});
		const pack = prepareStudioGeneratedPlay(
			changeStudioOpponent(changeStudioOpponent(map, 0, "wolf"), 1, "wolf"),
			"wolves",
		);
		if (!pack) throw Error("Alcateia ausente");
		expect(pack.enemies[0].id).not.toBe(pack.enemies[1].id);
		expect(pack.enemies.map(({ hp, figure }) => [hp, figure])).toEqual([
			[13, "wolf"],
			[13, "wolf"],
		]);
	},
);
