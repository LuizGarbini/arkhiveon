// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { outcomeSentence } from "./outcome-announcer";
import {
	answeredHere,
	revealAppliedDamage,
	revealQuickSave,
	revealSaveRow,
} from "./reveal-outcomes";
import { expectRoll, settleAllRolls, settleRoll } from "./roll-reveal";
import type { TableRollResult } from "./roll-store";
import { fitVitalLabels } from "./vital-feedback";
import { useVTTStore } from "./vtt-store";

const row = {
	id: "pedido",
	scene_id: "cena",
	token_id: "goblin",
	dc: 14,
	total: 9,
	roll_id: null as string | null,
	cancelled: false,
	damage_applied: null as number | null,
	concentration_damage: null as number | null,
};
const shown = () =>
	useVTTStore
		.getState()
		.tokenOutcomes.map(({ started: _, ...outcome }) => outcome);

beforeEach(() => {
	vi.useFakeTimers();
	useVTTStore.setState({
		activeSceneId: "cena",
		tokenOutcomes: [],
		seenTokenOutcomes: [],
	});
});
afterEach(() => {
	settleAllRolls();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe("salvaguardas sobre a peça", () => {
	it("mostra cada resposta e cada dano uma única vez", () => {
		revealSaveRow(row);
		revealSaveRow(row);
		expect(shown()).toEqual([
			{ id: "save:pedido:answer", tokenId: "goblin", verdict: "failed" },
		]);
		revealSaveRow({ ...row, damage_applied: 28 });
		revealSaveRow({ ...row, damage_applied: 28 });
		expect(shown()).toHaveLength(2);
		expect(shown()[1]).toMatchObject({ verdict: "failed", damage: 28 });
	});

	it("separa o teste de concentração e o total igual à CD", () => {
		revealSaveRow({ ...row, id: "a", total: 14 });
		revealSaveRow({ ...row, id: "b", total: 14, concentration_damage: 7 });
		revealSaveRow({ ...row, id: "c", concentration_damage: 7 });
		expect(shown().map(({ verdict }) => verdict)).toEqual([
			"passed",
			"kept",
			"lost",
		]);
	});

	it("ignora pedido pendente, cancelado, de outra cena ou malformado", () => {
		revealSaveRow({ ...row, total: null });
		revealSaveRow({ ...row, cancelled: true });
		revealSaveRow({ ...row, scene_id: "outra" });
		revealSaveRow({ id: "pedido" });
		revealSaveRow(undefined);
		expect(shown()).toEqual([]);
	});

	it("conta como visto o que chega com a aba escondida", () => {
		const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
		revealSaveRow(row);
		hidden.mockReturnValue(false);
		revealSaveRow(row);
		expect(shown()).toEqual([]);
	});

	it("espera os dados pararem, seja qual for a ordem de chegada", () => {
		revealSaveRow({ ...row, roll_id: "dado" });
		expectRoll("dado");
		vi.advanceTimersByTime(3000);
		expect(shown()).toEqual([]);
		settleRoll("dado");
		expect(shown()).toHaveLength(1);

		expectRoll("outro");
		settleRoll("outro");
		revealSaveRow({ ...row, id: "dois", roll_id: "outro" });
		expect(shown()).toHaveLength(2);

		// Sem bandeja para esta rolagem, o aviso não fica preso.
		revealSaveRow({ ...row, id: "tres", roll_id: "sem-bandeja" });
		expect(shown()).toHaveLength(2);
		vi.advanceTimersByTime(1200);
		expect(shown()).toHaveLength(3);
	});

	it("não repete em voz alta o que esta tela respondeu", () => {
		answeredHere("minha");
		revealSaveRow({ ...row, id: "minha" });
		revealQuickSave({ sceneId: "cena", tokenId: "goblin", dc: 10, total: 9 });
		expect(shown()).toMatchObject([
			{ verdict: "failed", quiet: true },
			{ verdict: "failed", quiet: true },
		]);
	});
});

it("mostra o dano só na passagem de pendente para aplicado", () => {
	const roll = (applied: boolean, rollId = "golpe"): TableRollResult => ({
		rollId,
		total: 8,
		details: { formula: "2d6", count: 2, faces: 6, modifier: 0, rolls: [4, 4] },
		attackDamage: { targetId: "goblin", applied },
	});
	revealAppliedDamage(undefined, roll(true), "cena");
	revealAppliedDamage(roll(true), roll(true), "cena");
	revealAppliedDamage(roll(false), roll(false), "cena");
	revealAppliedDamage(roll(false), roll(true), null);
	expect(shown()).toEqual([]);
	revealAppliedDamage(roll(false), roll(true), "cena");
	expect(shown()).toEqual([
		{ id: "damage:golpe", tokenId: "goblin", damage: 8 },
	]);
});

it("encurta só os rótulos que se tapam", () => {
	const at = (x: number, bottom = 100) => ({
		x,
		bottom,
		full: { width: 80, height: 30 },
		compact: { width: 26, height: 26 },
	});
	expect(
		fitVitalLabels([at(100), at(140), at(400), at(100, 300)]).map(
			({ short, width }) => [short, width],
		),
	).toEqual([
		[true, 26],
		[true, 26],
		[false, 80],
		[false, 80],
	]);
});

it("junta na fala os alvos com o mesmo resultado", () => {
	expect(
		outcomeSentence(
			new Map([
				["Ana", ["Passou"]],
				["Orc", ["Falhou", "−8 PV"]],
				["Goblin", ["Falhou", "−8 PV"]],
			]),
		),
	).toBe("Passou: Ana. Falhou, −8 PV: Orc, Goblin.");
});
