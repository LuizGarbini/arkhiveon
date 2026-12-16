import { describe, expect, it } from "vitest";
import { playSpell, useSpellFxStore, visibleCast } from "./store";

describe("aviso de magia", () => {
	const cast = { casterTokenId: "maga", targetTokenIds: ["ogro", "espião"] };
	it("não revela alvo fora da vista", () => {
		expect(visibleCast(cast, (id) => id !== "espião")).toEqual({
			caster: "maga",
			targets: ["ogro"],
		});
	});
	it("não toca sem ver o conjurador, nem com todos os alvos escondidos", () => {
		expect(visibleCast(cast, (id) => id !== "maga")).toBeNull();
		expect(visibleCast(cast, (id) => id === "maga")).toBeNull();
	});
	it("sem alvo escolhido, toca só em quem conjura", () => {
		expect(
			visibleCast({ casterTokenId: "maga", targetTokenIds: [] }, () => true),
		).toEqual({ caster: "maga", targets: [] });
	});
	it("o eco do tempo real não toca de novo", async () => {
		const notice = {
			id: "x",
			sceneId: "cena",
			...cast,
			spellKey: "dnd5e.0013-190",
			slotLevel: 2,
		};
		await playSpell(notice);
		const first = useSpellFxStore.getState().cast;
		expect(first?.projectiles).toBe(4);
		await playSpell(notice);
		expect(useSpellFxStore.getState().cast).toBe(first);
	});
});
