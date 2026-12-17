import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { readStudioCryptFloor } from "@/lib/vtt/studio-crypt-floor";
import { studioCryptFloor } from "./studio-crypt-floor-layout";
import { createDungeonDraft } from "./studio-dungeon";
import { floorAtlas, paintFloorInlays } from "./studio-floor-art";
import { studioFloorInlays } from "./studio-floor-inlays";
import { cutSlate, setSlateInlays } from "./studio-floor-material";
import { makeMap, resizeStudioMap, tileAt } from "./studio-model";
import {
	findStudioRoom,
	nameStudioRoom,
	roomFurnishingPreview,
} from "./studio-room-furnishing";

afterEach(() => vi.unstubAllGlobals());

function sanctum() {
	const map = makeMap("Cripta", 5, 5);
	map.finish = { style: "crypt", seed: 31 };
	for (let x = 0; x < 5; x++)
		for (let y = 0; y < 5; y++) map.tiles[`${x},${y}`] = "floor";
	map.roomLabels = [
		{ name: "O segredo", point: { x: 0.5, y: 0.5 }, purpose: "cryptSanctum" },
	];
	return map;
}

it("ordena os símbolos pela função e omite nomes e conteúdo privado no piso publicado", () => {
	const map = createDungeonDraft("crypt", 6, 187);
	const inlays = studioFloorInlays(map);
	expect(inlays.map((i) => i.motif)).toEqual([
		"compass",
		"rose",
		"vigil",
		"rose",
		"sun",
	]);
	const floor = studioCryptFloor(map, []);
	expect(floor?.inlays).toEqual(inlays);
	expect(readStudioCryptFloor(JSON.parse(JSON.stringify(floor)))).toEqual(
		floor,
	);
	expect(
		studioFloorInlays({
			...map,
			roomLabels: map.roomLabels?.map((r) => ({ ...r, name: "Segredo" })),
		}),
	).toEqual(inlays);
	expect(
		studioCryptFloor({ ...map, props: [], effects: [] }, [])?.inlays,
	).toEqual(inlays);
	for (const inlay of inlays)
		expect(Object.keys(inlay).sort()).toEqual([
			"col",
			"motif",
			"radius",
			"row",
		]);
});

it("reduz o raio antes da porta, evita a água e respeita os cantos recortados", () => {
	const map = sanctum();
	expect(studioFloorInlays(map)).toEqual([
		{ col: 2, row: 2, radius: 2.36, motif: "sun" },
	]);
	map.tiles["4,4"] = "wall";
	expect(studioFloorInlays(map)[0].radius).toBe(2);
	map.tiles["4,2"] = "door";
	expect(studioFloorInlays(map)[0].radius).toBe(1.38);
	map.tiles["3,2"] = "water";
	expect(studioFloorInlays(map)).toEqual([]);
});

it("não pinta imagens importadas, camadas ocultas e outros acabamentos", () => {
	const map = sanctum();
	expect(studioFloorInlays({ ...map, background: "arte.webp" })).toEqual([]);
	expect(studioFloorInlays({ ...map, layers: { ground: false } })).toEqual([]);
	expect(
		studioFloorInlays({ ...map, finish: { style: "cavern", seed: 31 } }),
	).toEqual([]);
});

it("reabre a sala, mantém a escolha ao renomear e projeta o desenho na prévia e na ampliação", () => {
	const map = createDungeonDraft("crypt", 6, 187);
	const label = map.roomLabels?.find((r) => r.purpose === "chapel");
	if (!label) throw Error("Capela ausente");
	const room = findStudioRoom(map, tileAt(label.point, map));
	if (!room) throw Error("Sala ausente");
	const changed = nameStudioRoom(map, room, label.name, undefined, "vigil");
	const renamed = nameStudioRoom(
		JSON.parse(JSON.stringify(changed)),
		room,
		"Sala do tempo",
	);
	const preview = roomFurnishingPreview(renamed, room);
	const item = studioFloorInlays(renamed).find(
		(i) =>
			i.col === tileAt(label.point, map).col &&
			i.row === tileAt(label.point, map).row,
	);
	expect(item?.motif).toBe("vigil");
	expect(studioFloorInlays(preview)).toEqual([
		{
			...item,
			col: (item?.col ?? 0) - room.left + 1,
			row: (item?.row ?? 0) - room.top + 1,
		},
	]);
	const bigger = resizeStudioMap(renamed, map.width + 2, map.height + 2, {
		col: 1,
		row: 1,
	});
	if (!bigger) throw Error("Falha na ampliação");
	expect(studioFloorInlays(bigger)).toEqual(
		studioFloorInlays(renamed).map((i) => ({
			...i,
			col: i.col + 1,
			row: i.row + 1,
		})),
	);
	const clean = nameStudioRoom(
		renamed,
		room,
		"Sala do tempo",
		undefined,
		"none",
	);
	expect(studioFloorInlays(clean)).toHaveLength(
		studioFloorInlays(renamed).length - 1,
	);
	expect(
		studioFloorInlays(
			nameStudioRoom(clean, room, "Sala do tempo", undefined, "auto"),
		),
	).toEqual(studioFloorInlays(map));
});

it("mantém pisos legados e descarta desenhos inválidos ou que disputem a mesma laje", () => {
	const floor = studioCryptFloor(sanctum(), []);
	if (!floor) throw Error("Piso ausente");
	const { inlays, ...legacy } = floor;
	expect(readStudioCryptFloor(legacy)).toEqual(legacy);
	const mark = inlays?.[0];
	expect(
		readStudioCryptFloor({
			...floor,
			inlays: [
				null,
				{ ...mark, col: 6 },
				{ ...mark, radius: 4 },
				{ ...mark, motif: "outra" },
			],
		}),
	).toEqual(legacy);
	const left = { ...mark, radius: 1.8, col: 2 };
	expect(
		readStudioCryptFloor({
			...floor,
			columns: 10,
			inlays: [left, { ...left, col: 6 }],
		})?.inlays,
	).toEqual([left]);
});

it("reutiliza o atlas 2D nas três lajes por célula, sem criar geometria por mosaico", () => {
	const ctx = new Proxy({}, { get: () => () => {} });
	vi.stubGlobal("document", {
		createElement: () => ({ getContext: () => ctx }),
	});
	const inlays = studioFloorInlays(sanctum());
	const atlas = floorAtlas();
	const drawImage = vi.fn();
	paintFloorInlays(
		{
			drawImage,
			save: vi.fn(),
			restore: vi.fn(),
		} as unknown as CanvasRenderingContext2D,
		inlays,
		50,
		50,
	);
	expect(drawImage.mock.calls[0].slice(0, 5)).toEqual([
		atlas,
		512,
		512,
		512,
		512,
	]);
	const geo = cutSlate();
	expect(geo.index?.count).toBe(30);
	const material = new THREE.MeshStandardMaterial();
	const cells = [
		{ col: 2, row: 2, variant: 0, shaded: false },
		{ col: 8, row: 6, variant: 0, shaded: false },
	];
	const texture = setSlateInlays(
		geo,
		material,
		cells,
		inlays,
		new THREE.Vector3(-10, 0, -5),
		2,
		4,
	);
	expect(texture?.image).toBe(atlas);
	const attr = geo.getAttribute("floorInlay") as THREE.InstancedBufferAttribute;
	expect(attr.meshPerAttribute).toBe(3);
	expect([attr.getX(0), attr.getY(0), attr.getW(0), attr.getW(1)]).toEqual([
		-5, 5, 4, 0,
	]);
	texture?.dispose();
	material.dispose();
	geo.dispose();
});
