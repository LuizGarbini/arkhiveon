import { describe, expect, it, vi } from "vitest";
import {
	type CampaignPack,
	campaignPackNotes,
	createCampaignPack,
	newCampaignPackDraft,
} from "./campaign-pack-create";
import type { StudioDraftPlay } from "./studio-draft";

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
		createScene: vi.fn(
			async (
				_scene: Record<string, unknown>,
				_walls: unknown[],
				_play?: StudioDraftPlay,
			) => {},
		),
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

	it("leva o elenco e os heróis para a cena, com ids que não mudam ao repetir", async () => {
		const withCast: CampaignPack = {
			...pack,
			heroes: { tokens: ["guerreiro", "mago"], at: [4, 5] },
			scenes: pack.scenes.map((scene, index) => ({
				...scene,
				arrivalText: index === 0 ? "A estrada desce até a vila." : undefined,
				cast:
					index === 0
						? [
								{ token: "taverneiro", name: "Baltasar", at: [14, 9], hp: 10 },
								{ token: "goblin", at: [0, 0], hp: 7, enemy: true },
							]
						: undefined,
			})),
		};
		const d = deps();
		const draft = newCampaignPackDraft(withCast);
		await createCampaignPack(withCast, draft, d);
		const [first, , play] = d.createScene.mock.calls[0];
		expect(first.arrivalText).toBe("A estrada desce até a vila.");
		expect(play?.enemies.map(({ name, visible }) => [name, visible])).toEqual([
			["Baltasar", true],
			["Goblin", undefined],
			["Guerreiro", true],
			["Mago", true],
		]);
		expect(play?.enemies[0].point).toEqual({ x: 14.5 / 30, y: 9.5 / 20 });
		expect(play?.enemies[0].portrait).toBe("taverneiro");
		expect(play?.enemies[2].point.x).toBeCloseTo(4.5 / 30);
		expect(play?.enemies[3].point.x).toBeCloseTo(5.5 / 30);
		expect(play?.enemies.map(({ id }) => id)).toEqual(draft.castIds.a);
		expect(d.createScene.mock.calls[1][2]).toBeUndefined();
	});

	it("guarda as fichas depois das cenas e não repete as que já foram", async () => {
		const withPeople: CampaignPack = {
			...pack,
			levels: [1, 3],
			scenes: pack.scenes.map((scene) => ({
				...scene,
				hook: "O sino toca sozinho.",
				cast: [
					{
						token: "taverneiro",
						name: "Baltasar",
						at: [1, 1],
						hp: 10,
						about: "Dono da estalagem.",
					},
					{ token: "goblin", at: [2, 2], hp: 7, enemy: true },
				],
			})),
		};
		const notes = campaignPackNotes(withPeople);
		expect(notes.map(({ title }) => title)).toEqual([
			"Campanha de teste · guia do mestre",
			"Lugar · Cena a",
			"Lugar · Cena b",
			"Lugar · Cena c",
			"NPC · Baltasar",
		]);
		expect(notes[0].body).toContain("Níveis 1 a 3.");
		expect(notes[1].body).toContain("Para o mestre: O sino toca sozinho.");
		expect(notes[1].body).toContain("- Baltasar: Dono da estalagem.");
		expect(notes[1].body).toContain(
			"Escondidos até você revelar:\n- Goblin (7 PV)",
		);
		expect(notes[4].body).toContain("Aparece em: Cena a.");
		expect(notes[4].body).toContain("Também em: Cena c.");

		const saved: string[] = [];
		let fail = true;
		const d = {
			...deps(),
			saveNote: vi.fn(async (note: { id: string; title: string }) => {
				if (note.title === "Lugar · Cena b" && fail) {
					fail = false;
					throw new Error("Limite de 200 notas por campanha.");
				}
				saved.push(note.id);
			}),
		};
		const draft = newCampaignPackDraft(withPeople);
		await expect(createCampaignPack(withPeople, draft, d)).rejects.toThrow(
			"Limite de 200 notas",
		);
		expect(d.createScene).toHaveBeenCalledTimes(3);
		await createCampaignPack(withPeople, draft, d);
		expect(d.createScene).toHaveBeenCalledTimes(3);
		expect(saved).toEqual(notes.map(({ key }) => draft.noteIds[key]).reverse());
	});
});
