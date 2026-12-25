import { describe, expect, it } from "vitest";
import { mapRollResult } from "./feed-sync";
import { watchLiveTableDice } from "./live-table-dice";
import type { TableFeedEntry, TableRollResult } from "./roll-store";

const now = Date.parse("2026-12-10T21:30:00Z");
const scope = { campaignId: "campaign", sceneId: "scene", isGM: false };

function entry(
	id: string,
	options: Partial<TableFeedEntry> = {},
): TableFeedEntry {
	return {
		id,
		campaignId: "campaign",
		sceneId: "scene",
		sessionId: "session",
		authorId: "player",
		characterId: null,
		kind: "roll",
		formula: "1d20+1d6+2",
		message: null,
		label: null,
		isSecret: false,
		createdAt: new Date(now).toISOString(),
		...options,
	};
}

function result(id: string, rolls = [17, 3], total = 22): TableRollResult {
	return {
		rollId: id,
		total,
		details: { formula: "1d20+1d6+2", count: 2, faces: 20, modifier: 2, rolls },
	};
}

function snapshot(
	entries: TableFeedEntry[],
	results: TableRollResult[] = [],
	sessionId: string | null = "session",
) {
	return {
		status: "ready" as const,
		sessionId,
		entries,
		results: Object.fromEntries(
			results.map((record) => [record.rollId, record]),
		),
	};
}

describe("animação dos dados no feed da campanha", () => {
	it("em Ordem mostra o total do dado que vale, não a soma", () => {
		const observe = watchLiveTableDice(scope);
		observe(snapshot([]), now);
		const roll = entry("ocultismo", {
			formula: "4d20+10",
			label: "Ocultismo · maior de 4d20",
		});
		const record: TableRollResult = {
			rollId: "ocultismo",
			total: 42,
			details: {
				formula: "4d20+10",
				count: 4,
				faces: 20,
				modifier: 10,
				rolls: [3, 5, 9, 15],
			},
		};
		expect(observe(snapshot([roll], [record]), now)).toMatchObject([
			{ id: "ocultismo", total: 25 },
		]);
	});

	it("ignora o histórico e anima uma única vez quando chegam as faces autorizadas", () => {
		const observe = watchLiveTableDice(scope);
		const history = entry("history");
		const live = entry("live");
		expect(observe(snapshot([history]), now)).toEqual([]);
		expect(
			observe(
				snapshot([history, live], [result("history"), result("live", [])]),
				now,
			),
		).toEqual([]);
		const complete = snapshot(
			[history, live],
			[result("history"), result("live")],
		);
		expect(observe(complete, now)).toEqual([
			{
				id: "live",
				dice: [
					{ sides: 20, landed: 17 },
					{ sides: 6, landed: 3 },
				],
				total: 22,
				formula: "1d20+1d6+2",
				shownCount: 2,
				rolledCount: 2,
				seed: expect.any(Number),
				secret: false,
			},
		]);
		expect(observe(complete, now)).toEqual([]);
	});

	it("preserva fórmula e total completos quando a rolagem excede o limite simultâneo", () => {
		const observe = watchLiveTableDice(scope);
		observe(snapshot([]), now);
		const formula = "10d6+5";
		const rolls = [6, 5, 4, 3, 2, 1, 6, 5, 4, 3];
		const roll = {
			...result("large", rolls, 44),
			details: { formula, count: 10, faces: 6, modifier: 5, rolls },
		};
		const [visual] = observe(
			snapshot([entry("large", { formula })], [roll]),
			now,
		);
		expect(visual).toMatchObject({
			formula,
			total: 44,
			rolledCount: 10,
			shownCount: 8,
		});
		expect(visual?.dice.map(({ landed }) => landed)).toEqual(rolls.slice(0, 8));
	});

	it("usa o d20 mantido e associa o crítico público a um alvo uma única vez", () => {
		const observe = watchLiveTableDice(scope);
		observe(snapshot([]), now);
		const formula = "2d20kh1+5";
		const check = {
			...result("attack", [3, 20], 25),
			details: { formula, count: 2, faces: 20, modifier: 5, rolls: [3, 20] },
			attackCheck: { attackerId: "scout", targetId: "guardian" },
		};
		const live = snapshot([entry("attack", { formula })], [check]);
		expect(observe(live, now)).toEqual([
			expect.objectContaining({
				total: 25,
				dice: [
					{ sides: 20, landed: 3, keep: "discarded" },
					{ sides: 20, landed: 20, keep: "kept" },
				],
				attackFeedback: {
					sceneId: "scene",
					attackerId: "scout",
					targetId: "guardian",
					outcome: "critical",
				},
			}),
		]);
		expect(observe(live, now)).toEqual([]);

		const gm = watchLiveTableDice({ ...scope, isGM: true });
		gm(snapshot([]), now);
		const secret = gm(
			snapshot([entry("attack", { isSecret: true })], [check]),
			now,
		);
		expect(secret).toHaveLength(1);
		expect(secret[0].attackFeedback).toBeUndefined();
	});

	it.each([true, "spell"] as const)(
		"indica o alvo do projétil %s sem deduzir acerto ou erro",
		(projectile) => {
			const observer = watchLiveTableDice({ ...scope, viewerId: "spectator" });
			const author = watchLiveTableDice({ ...scope, viewerId: "player" });
			observer(snapshot([]), now);
			author(snapshot([]), now);
			const formula = "1d20+5";
			const check = mapRollResult({
				roll_id: "attack",
				total: 17,
				details: {
					formula,
					count: 1,
					faces: 20,
					modifier: 5,
					rolls: [12],
					attack_check: {
						attacker_id: "scout",
						target_id: "guardian",
						projectile,
					},
				},
			});
			if (!check) throw new Error("Resultado público ausente");
			const live = snapshot([entry("attack", { formula })], [check]);
			expect(observer(live, now)[0]?.attackFeedback).toEqual({
				sceneId: "scene",
				attackerId: "scout",
				targetId: "guardian",
				outcome: "targeted",
				projectile,
			});
			expect(author(live, now)[0]?.attackFeedback).toMatchObject({
				outcome: "targeted",
				projectile,
			});
			expect(observer(live, now)).toEqual([]);

			const invalid = result("mixed");
			expect(
				observer(
					snapshot(
						[entry("mixed")],
						[{ ...invalid, attackCheck: check.attackCheck }],
					),
					now,
				)[0]?.attackFeedback,
			).toBeUndefined();
		},
	);

	it("na desvantagem, marca o menor d20 e resolve empate sem marcar os dois", () => {
		const observe = watchLiveTableDice(scope);
		observe(snapshot([]), now);
		const formula = "2d20kl1";
		const roll = (id: string, rolls: number[]) => ({
			...result(id, rolls, rolls[1]),
			details: { formula, count: 2, faces: 20, modifier: 0, rolls },
		});
		const rolls = observe(
			snapshot(
				[entry("lower", { formula }), entry("tie", { formula })],
				[roll("lower", [18, 3]), roll("tie", [4, 4])],
			),
			now,
		);
		expect(rolls.map(({ dice }) => dice.map(({ keep }) => keep))).toEqual([
			["discarded", "kept"],
			["kept", "discarded"],
		]);
	});

	it("mantém o mesmo resultado visual para mestre e jogador e só mostra o segredo ao mestre", () => {
		const gm = watchLiveTableDice({ ...scope, isGM: true });
		const player = watchLiveTableDice(scope);
		gm(snapshot([]), now);
		player(snapshot([]), now);
		const feed = snapshot(
			[entry("public"), entry("secret", { formula: null, isSecret: true })],
			[result("public"), result("secret")],
		);
		const playerDice = player(feed, now);
		expect(playerDice).toHaveLength(1);
		expect(gm(feed, now)).toEqual([
			playerDice[0],
			expect.objectContaining({ id: "secret", secret: true }),
		]);
	});

	it("aceita a primeira jogada antes de o identificador da nova sessão chegar", () => {
		const observe = watchLiveTableDice(scope);
		observe(snapshot([], [], null), now);
		const opening = entry("first");
		expect(
			observe(snapshot([opening], [result("first")], null), now),
		).toHaveLength(1);
		expect(observe(snapshot([opening], [result("first")]), now)).toEqual([]);
	});

	it("ignora outras campanhas, cenas, registros antigos e dados incompatíveis com o total", () => {
		const observe = watchLiveTableDice(scope);
		observe(snapshot([]), now);
		const rows = [
			entry("campaign", { campaignId: "other" }),
			entry("scene", { sceneId: "other" }),
			entry("chat", { kind: "chat" }),
			entry("old", { createdAt: new Date(now - 60_000).toISOString() }),
			entry("faces"),
			entry("total"),
		];
		expect(
			observe(
				snapshot(rows, [
					...rows.slice(0, 4).map(({ id }) => result(id)),
					result("faces", [17, 7], 26),
					result("total", [17, 3], 30),
				]),
				now,
			),
		).toEqual([]);
	});
});
