import { describe, expect, it, vi } from "vitest";
import {
	type CampaignPack,
	createCampaignPack,
	newCampaignPackDraft,
} from "./campaign-pack-create";

const pack: CampaignPack = {
	id: "teste",
	name: "Campanha de teste",
	description: "",
	scenes: ["a", "b", "c"].map((id) => ({
		id,
		name: `Cena ${id}`,
		beat: "",
		cover: `/${id}.webp`,
		image: `/${id}.webp`,
		width: 2100,
		height: 1400,
		columns: 30,
		rows: 20,
	})),
};

function deps(failOn?: string) {
	let failed = false;
	return {
		campaignId: "camp",
		firstIsActive: true,
		createFolder: vi.fn(async () => {}),
		uploadMap: vi.fn(async ({ id }: { id: string }) => {
			if (id === failOn && !failed) {
				failed = true;
				throw new Error("sem rede");
			}
			return `https://guardado/${id}.webp`;
		}),
		createScene: vi.fn(async (_scene: Record<string, unknown>) => {}),
		onProgress: vi.fn(),
	};
}

describe("campanha pronta", () => {
	it("cria a pasta e as cenas na ordem, dentro da pasta", async () => {
		const d = deps();
		const draft = newCampaignPackDraft(pack);
		await createCampaignPack(pack, draft, d);
		expect(d.createFolder).toHaveBeenCalledWith({
			id: draft.folderId,
			name: "Campanha de teste",
		});
		const scenes = d.createScene.mock.calls.map(([scene]) => scene);
		expect(scenes.map((scene) => scene.name)).toEqual([
			"Cena a",
			"Cena b",
			"Cena c",
		]);
		expect(scenes.every((scene) => scene.folderId === draft.folderId)).toBe(
			true,
		);
		expect(scenes.map((scene) => scene.isActive)).toEqual([true, false, false]);
		expect(scenes[0]).toMatchObject({
			mapImageUrl: "https://guardado/a.webp",
			gridSize: 70,
			width: 2100,
			height: 1400,
		});
		expect(d.onProgress).toHaveBeenLastCalledWith(3, 3, "");
	});

	it("depois de uma falha, repetir continua sem duplicar", async () => {
		const d = deps("b");
		const draft = newCampaignPackDraft(pack);
		await expect(createCampaignPack(pack, draft, d)).rejects.toThrow(
			"sem rede",
		);
		expect(draft.done).toEqual(["a"]);
		await createCampaignPack(pack, draft, d);
		expect(d.createFolder).toHaveBeenCalledTimes(1);
		expect(d.createScene).toHaveBeenCalledTimes(3);
		const ids = d.createScene.mock.calls.map(([scene]) => scene.id);
		expect(new Set(ids).size).toBe(3);
	});

	it("com cenas já na campanha, nenhuma entra em jogo sozinha", async () => {
		const d = { ...deps(), firstIsActive: false };
		await createCampaignPack(pack, newCampaignPackDraft(pack), d);
		expect(d.createScene.mock.calls.some(([scene]) => scene.isActive)).toBe(
			false,
		);
	});
});
