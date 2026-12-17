// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
	type BattleSnapshot,
	battleEvents,
	battleLineText,
	openBattleLog,
	recordBattle,
	recordCast,
	recordOutcome,
	useBattleLog,
} from "./battle-log";

const hp = (current: number) => ({ current, max: 10, temporary: 0 });
function snapshot(patch: Partial<BattleSnapshot> = {}): BattleSnapshot {
	return {
		sceneId: "cena",
		staff: false,
		round: null,
		turn: null,
		tokens: new Map([["a", { name: "Lia", vitals: hp(10) }]]),
		...patch,
	};
}
const text = () => useBattleLog.getState().lines.map(battleLineText);

beforeEach(() => {
	sessionStorage.clear();
	useBattleLog.setState({ key: null, lines: [], moments: [] });
	openBattleLog("eu:cena");
});

describe("registro da luta", () => {
	it("não conta o que já estava na mesa ao abrir, nem peça que reaparece", () => {
		const now = snapshot({ round: 3, turn: { key: "x", name: "Lia" } });
		expect(battleEvents(null, now)).toEqual([]);
		expect(battleEvents(snapshot({ round: undefined }), now)).toEqual([]);
		expect(battleEvents(snapshot({ sceneId: "outra" }), now)).toEqual([]);
		expect(battleEvents(snapshot({ tokens: new Map() }), snapshot())).toEqual(
			[],
		);
	});

	it("conta início, vez, rodada e fim, sem nome de quem não está à vista", () => {
		const start = snapshot({ round: 1, turn: { key: "a", name: "Lia" } });
		const enemy = snapshot({ round: 1, turn: { key: "mestre", name: null } });
		const second = snapshot({ round: 2, turn: { key: "a", name: "Lia" } });
		recordBattle(battleEvents(snapshot(), start));
		recordBattle(battleEvents(start, enemy), 1_000);
		recordBattle(battleEvents(enemy, second), 9_000);
		recordBattle(battleEvents(second, snapshot()), 20_000);
		expect(text()).toEqual([
			"O combate começou. Vez de Lia.",
			"Vez do mestre.",
			"Rodada 2. Vez de Lia.",
			"O combate terminou.",
		]);
	});

	it("não deixa contar quantas criaturas ocultas jogaram em seguida", () => {
		const at = (key: string, name: string | null) =>
			snapshot({ round: 1, turn: { key, name } });
		recordBattle(battleEvents(at("a", "Lia"), at("oculta-1", null)), 1_000);
		recordBattle(
			battleEvents(at("oculta-1", null), at("oculta-2", null)),
			9_000,
		);
		// A mesma criatura que aparece no meio da vez não passou a vez.
		recordBattle(battleEvents(at("oculta-2", null), at("oculta-2", "Aranha")));
		expect(text()).toEqual(["Vez do mestre."]);
	});

	it("dano, queda e volta", () => {
		const down = snapshot({
			tokens: new Map([
				["a", { name: "Lia", vitals: hp(0), fallen: "down" as const }],
			]),
		});
		recordBattle(battleEvents(snapshot(), down));
		recordBattle(battleEvents(down, snapshot()));
		expect(text()).toEqual([
			"Lia −10 PV",
			"Lia caiu com 0 PV.",
			"Lia +10 PV",
			"Lia voltou à luta.",
		]);
	});

	it("a vez que só passa por um derrotado não vira linha", () => {
		const at = (key: string, name: string) =>
			snapshot({ round: 1, turn: { key, name } });
		recordBattle(battleEvents(at("a", "Lia"), at("g", "Goblin")), 1_000);
		recordBattle(battleEvents(at("g", "Goblin"), at("b", "Rui")), 1_400);
		expect(text()).toEqual(["Vez de Rui."]);
	});

	it("a faixa da rodada acompanha a vez e nunca anuncia o derrotado", () => {
		const maga = snapshot({ round: 1, turn: { key: "m", name: "Lia" } });
		const passing = snapshot({
			round: 2,
			turn: { key: "g", name: "Goblin", passing: true },
		});
		const mine = snapshot({
			round: 2,
			turn: { key: "b", name: "Rui", mine: true },
		});
		recordBattle(battleEvents(maga, passing), 1_000);
		expect(useBattleLog.getState().moments).toMatchObject([
			{ title: "Rodada 2", detail: undefined },
		]);
		recordBattle(battleEvents(passing, mine), 1_300);
		expect(useBattleLog.getState().moments).toMatchObject([
			{ title: "Rodada 2", detail: "Sua vez" },
		]);
		expect(text()).toEqual(["Rodada 2.", "Vez de Rui."]);
	});

	it("avisa quando alguém estabiliza ou falha três vezes", () => {
		const at = (death: "dying" | "stable" | "dead") =>
			snapshot({
				tokens: new Map([
					["a", { name: "Lia", vitals: hp(0), fallen: "down", death }],
				]),
			});
		recordBattle(battleEvents(at("dying"), at("stable")));
		recordBattle(battleEvents(at("dying"), at("dead")));
		expect(battleEvents(at("stable"), at("stable"))).toEqual([]);
		expect(useBattleLog.getState().moments.map(({ title }) => title)).toEqual([
			"Lia está estável",
			"Lia: três falhas",
		]);
	});

	it("quem cai no mesmo golpe divide um aviso só", () => {
		const fall = (name: string) =>
			({ kind: "fall", id: name, name, fallen: "defeated" }) as const;
		recordBattle([fall("Lobo"), fall("Goblin")]);
		expect(useBattleLog.getState().moments).toMatchObject([
			{ title: "Fora de combate", detail: "Lobo, Goblin" },
		]);
	});

	it("junta a salvaguarda ao dano da mesma área e guarda ao recarregar", () => {
		recordCast("1", "Bento", "Bola de Fogo", [], 0);
		recordCast("1", "Bento", "Bola de Fogo", [], 0);
		recordOutcome({ id: "a", name: "Lia", verdict: "failed" }, 100);
		recordBattle([{ kind: "vitals", id: "a", name: "Lia", delta: -8 }], 200);
		recordBattle([{ kind: "vitals", id: "b", name: "Rui", delta: -4 }], 300);
		const expected = [
			"Bento lançou Bola de Fogo.",
			"Lia −8 PV (falhou), Rui −4 PV",
		];
		expect(text()).toEqual(expected);
		useBattleLog.setState({ key: null, lines: [] });
		openBattleLog("eu:cena");
		expect(text()).toEqual(expected);
	});
});
