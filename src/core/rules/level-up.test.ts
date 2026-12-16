import { describe, expect, it } from "vitest";
import type { Character } from "@/lib/store/types";
import {
	levelReachedByXp,
	levelReviewItems,
	withLevelReview,
} from "./level-up";

describe("levelReachedByXp", () => {
	it("avisa só quando o XP passa do nível, e só onde a tabela é conhecida", () => {
		expect(levelReachedByXp({ system: "dnd5e", level: 1 }, 299)).toBeNull();
		expect(levelReachedByXp({ system: "dnd5e", level: 1 }, 300)).toBe(2);
		expect(levelReachedByXp({ system: "dnd2024", level: 3 }, 6500)).toBe(5);
		expect(levelReachedByXp({ system: "dnd5e", level: 20 }, 9e9)).toBeNull();
		expect(
			levelReachedByXp({ system: "tormenta20", level: 1 }, 9e5),
		).toBeNull();
	});
});

describe("withLevelReview", () => {
	it("marca ao subir, junta subidas seguidas e desmarca ao voltar", () => {
		expect(withLevelReview({ level: 3 }, { level: 4 })).toEqual({
			level: 4,
			levelReview: { from: 3, to: 4 },
		});
		const marked = { level: 4, levelReview: { from: 3, to: 4 } };
		expect(withLevelReview(marked, { level: 5 }).levelReview).toEqual({
			from: 3,
			to: 5,
		});
		expect(withLevelReview(marked, { level: 3 }).levelReview).toBeNull();
		expect(withLevelReview(marked, { xp: 10 })).toEqual({ xp: 10 });
	});
});

it("lista o que conferir com o valor atual, sem propor números de PV", () => {
	const items = levelReviewItems(
		{
			system: "dnd5e",
			level: 5,
			healthMax: 24,
			hitDice: "4d8",
			proficiencyBonus: 2,
		} as Character,
		{ from: 4, to: 5 },
	);
	expect(items.map(({ label }) => label)).toEqual([
		"PV máximo",
		"Dados de vida",
		"Bônus de proficiência",
		"Novidades da classe:",
	]);
	expect(items[2].now).toContain("+3");
});
