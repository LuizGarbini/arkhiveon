import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderStaticMap } from "./map-canvas";
import { makeEffect } from "./scene-preview";
import { ASSETS } from "./studio-assets";
import { sendStudioMap, sendStudioTable } from "./studio-campaign-export";
import { makeMap, makeProp } from "./studio-model";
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
