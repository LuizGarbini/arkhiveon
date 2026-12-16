import { describe, expect, it } from "vitest";
import {
	studioFurnitureBlocksStep,
	studioFurnitureObstacles,
} from "@/lib/vtt/studio-furniture-obstacles";
import {
	advanceEncounter,
	canTakeSecondWind,
	createEncounter,
	damageEncounterActor,
	encounterAimMarkers,
	encounterAttackApproach,
	encounterWalkRange,
	moveEncounterActor,
	previewEncounterAction,
	resolveEncounterAction,
	runEnemyTurn,
	takeSecondWind,
} from "./studio-encounter";
import {
	rollStudioDice,
	type StudioTableScene,
	tableMoveIssue,
	tableWall,
} from "./studio-table-model";

function board(): StudioTableScene {
	return {
		title: "Cripta",
		image: "",
		width: 960,
		height: 640,
		top: 0,
		bottom: 640,
		cell: 40,
		walls: [],
		tokens: [
			{ id: "scout", name: "Batedora", point: { x: 200, y: 200 } },
			{ id: "warden", name: "Guardião", point: { x: 240, y: 200 } },
			{ id: "acolyte", name: "Acólito", point: { x: 280, y: 200 } },
		],
	};
}

function dice(face: number) {
	return (formula: string) => rollStudioDice(formula, () => face);
}

it("inicia inimigos gerados com PV e CA próprios", () => {
	const stats = new Map([["warden", { hp: 18, armorClass: 16 }]]);
	const encounter = createEncounter(
		{ hero: "scout", enemies: ["warden"] },
		stats,
	);
	expect(encounter.actors[1]).toMatchObject({
		hp: 18,
		maxHp: 18,
		armorClass: 16,
	});
	const result = resolveEncounterAction(
		encounter,
		board(),
		"blade",
		{ x: 240, y: 200 },
		"warden",
		dice(10),
	);
	expect(result.result?.damage).toEqual([{ targetId: "warden", amount: 0 }]);
});

describe("Raio arcano", () => {
	it("verifica a linha de visão até o token e inclui a oitava casa no alcance", () => {
		const state = createEncounter();
		const scene = board();
		const from = scene.tokens[0].point;
		scene.tokens[1].point = { x: from.x + scene.cell * 8, y: from.y };
		scene.tokens[2].point = { x: from.x + scene.cell * 9, y: from.y };
		scene.walls = [
			tableWall("norte", "wall", { x: 300, y: 100 }, { x: 300, y: 200 }),
			tableWall("sul", "wall", { x: 300, y: 200 }, { x: 300, y: 300 }),
		];
		expect(encounterAimMarkers(state, scene, "bolt")).toEqual(
			new Map([
				["warden", "blocked"],
				["acolyte", "outside"],
			]),
		);
		expect(
			resolveEncounterAction(state, scene, "bolt", from, "warden").state,
		).toBe(state);
		scene.walls = [];
		expect(encounterAimMarkers(state, scene, "bolt")?.get("warden")).toBe(
			"normal",
		);
		expect(
			previewEncounterAction(state, scene, "bolt", from, "warden"),
		).toMatchObject({
			valid: true,
			target: scene.tokens[1].point,
			affected: ["warden"],
			radius: 0,
		});
		expect(
			previewEncounterAction(state, scene, "bolt", from, "acolyte").reason,
		).toBe("Alvo fora do alcance.");
	});

	it("exige um aliado ativo e um inimigo vivo selecionado", () => {
		const state = createEncounter();
		const scene = board();
		const point = scene.tokens[1].point;
		state.actors[1].hp = 0;
		for (const id of [undefined, "scout", "warden"]) {
			expect(
				previewEncounterAction(state, scene, "bolt", point, id).valid,
			).toBe(false);
		}
		expect(encounterAimMarkers(state, scene, "bolt")).toEqual(
			new Map([["acolyte", "normal"]]),
		);
		const enemyTurn = { ...state, turnId: "acolyte" };
		expect(
			previewEncounterAction(enemyTurn, scene, "bolt", point, "scout").valid,
		).toBe(false);
	});

	it.each([
		{ face: 7, amount: 0, formulas: ["d20+5"] },
		{ face: 8, amount: 6, formulas: ["d20+5", "1d10"] },
		{ face: 20, amount: 12, formulas: ["d20+5", "2d10"] },
	])(
		"consome a ação com $face no d20 e aplica $amount de dano só ao alvo",
		({ face, amount, formulas }) => {
			const scene = board();
			const point = scene.tokens[1].point;
			const rolled: string[] = [];
			const { state, result } = resolveEncounterAction(
				createEncounter(),
				scene,
				"bolt",
				point,
				"warden",
				(formula) => {
					rolled.push(formula);
					return rollStudioDice(formula, (sides) => (sides === 20 ? face : 6));
				},
			);
			expect(rolled).toEqual(formulas);
			expect(result?.footprint).toBeUndefined();
			expect(result?.damage).toEqual([{ targetId: "warden", amount }]);
			expect(state.actors.map(({ hp }) => hp)).toEqual([30, 14 - amount, 9]);
			expect(state.actionUsed).toBe(true);
			expect(encounterAimMarkers(state, scene, "bolt")).toBeUndefined();
			expect(
				resolveEncounterAction(state, scene, "bolt", point, "warden").result,
			).toBeNull();
		},
	);
});

describe("encontro da cripta", () => {
	it("marca os alvos conforme a ação e a porta e deixa de marcar um inimigo derrotado", () => {
		const state = createEncounter();
		const scene = board();
		const gate = tableWall(
			"gate",
			"door",
			{ x: 220, y: 150 },
			{ x: 220, y: 250 },
		);
		scene.walls = [gate];
		expect(encounterAimMarkers(state, scene, "blade")).toEqual(
			new Map([
				["warden", "blocked"],
				["acolyte", "outside"],
			]),
		);
		expect(encounterAimMarkers(state, scene, "flare")).toEqual(
			new Map([
				["warden", "blocked"],
				["acolyte", "blocked"],
			]),
		);
		scene.walls = [{ ...gate, isOpen: true }];
		state.actors[1].hp = 0;
		expect(encounterAimMarkers(state, scene, "flare")).toEqual(
			new Map([["acolyte", "normal"]]),
		);
		expect(
			encounterAimMarkers({ ...state, actionUsed: true }, scene, "flare"),
		).toBeUndefined();
	});
	it("rejeita aliados, alvos fora do alcance ou do tabuleiro e ação repetida", () => {
		const battle = createEncounter();
		const map = board();
		const point = { x: 240, y: 200 };
		expect(
			previewEncounterAction(battle, map, "blade", point, "scout").valid,
		).toBe(false);
		expect(
			previewEncounterAction(battle, map, "blade", point, "acolyte").reason,
		).toBe("Alvo fora do alcance.");
		expect(
			previewEncounterAction(battle, map, "flare", { x: -1, y: 200 }).reason,
		).toBe("O alvo está fora do mapa.");

		const result = resolveEncounterAction(
			battle,
			map,
			"blade",
			point,
			"warden",
			dice(2),
		);
		expect(result.result?.damage).toEqual([{ targetId: "warden", amount: 0 }]);
		expect(result.result?.rolls).toHaveLength(1);
		expect(
			resolveEncounterAction(
				result.state,
				map,
				"blade",
				point,
				"warden",
				dice(2),
			).result,
		).toBeNull();
	});

	it("usa o estado da porta para validar tanto a prévia quanto a execução", () => {
		const battle = createEncounter();
		const map = board();
		const point = { x: 240, y: 200 };
		const door = tableWall(
			"porta",
			"door",
			{ x: 220, y: 180 },
			{ x: 220, y: 220 },
		);
		const closed = { ...map, walls: [door] };
		expect(
			previewEncounterAction(battle, closed, "blade", point, "warden").valid,
		).toBe(false);
		expect(resolveEncounterAction(battle, closed, "flare", point).state).toBe(
			battle,
		);
		const open = { ...map, walls: [{ ...door, isOpen: true }] };
		expect(
			previewEncounterAction(battle, open, "blade", point, "warden").affected,
		).toEqual(["warden"]);
	});

	it("mostra o recorte da explosão na porta, inclusive na emenda entre segmentos", () => {
		const map = board();
		const battle = createEncounter();
		const origin = { x: 240, y: 200 };
		const wall = tableWall(
			"parede",
			"wall",
			{ x: 260, y: 50 },
			{ x: 260, y: 200 },
		);
		const door = tableWall(
			"porta",
			"door",
			{ x: 260, y: 200 },
			{ x: 260, y: 350 },
		);
		const closed = { ...map, walls: [wall, door] };
		const cast = previewEncounterAction(battle, closed, "flare", origin);
		expect(cast.affected).toEqual(["scout", "warden"]);
		expect(cast.footprint?.points.length).toBeGreaterThan(16);
		expect(cast.footprint?.points.every((p) => p.x <= 260.0001)).toBe(true);
		expect(
			resolveEncounterAction(
				battle,
				closed,
				"flare",
				origin,
				undefined,
				dice(3),
			).result?.footprint,
		).toEqual(cast.footprint);
		const open = {
			...map,
			walls: [{ ...door, isOpen: true }],
			tokens: map.tokens.map((token) =>
				token.id === "acolyte"
					? { ...token, point: { x: 280, y: 220 } }
					: token,
			),
		};
		const after = previewEncounterAction(battle, open, "flare", origin);
		expect(after.affected).toContain("acolyte");
		expect(after.footprint?.points.some((p) => p.x > 280)).toBe(true);
		expect(
			previewEncounterAction(battle, closed, "flare", { x: 280, y: 200 })
				.footprint,
		).toBeUndefined();
		expect(
			previewEncounterAction(battle, map, "blade", origin, "warden").footprint,
		).toBeUndefined();
	});

	it("recorta a explosão nos limites da planta mesmo quando começa no canto da imagem recortada", () => {
		const scene = { ...board(), top: 150 };
		const cast = previewEncounterAction(createEncounter(), scene, "flare", {
			x: 0,
			y: 150,
		});
		expect(cast.footprint?.points.every((p) => p.x >= 0 && p.y >= 150)).toBe(
			true,
		);
		expect(cast.footprint?.points.some((p) => p.x > 50 && p.y > 170)).toBe(
			true,
		);
	});

	it("resolve a explosão com um dano compartilhado, resistência individual e proteção por parede", () => {
		const battle = createEncounter();
		const map = board();
		const point = { x: 240, y: 200 };
		const wall = tableWall(
			"parede",
			"wall",
			{ x: 260, y: 180 },
			{ x: 260, y: 220 },
		);
		const divided = { ...map, walls: [wall] };
		expect(
			previewEncounterAction(battle, divided, "flare", point).affected,
		).toEqual(["scout", "warden"]);

		const rolls = [
			dice(5)("2d6"),
			dice(12)("d20"),
			dice(11)("d20"),
			dice(17)("d20"),
		];
		const result = resolveEncounterAction(
			battle,
			map,
			"flare",
			point,
			undefined,
			() => {
				const next = rolls.shift();
				if (!next) throw new Error("Rolagem inesperada.");
				return next;
			},
		);
		expect(rolls).toHaveLength(0);
		expect(result.result?.damage).toEqual([
			{ targetId: "scout", amount: 5 },
			{ targetId: "warden", amount: 10 },
			{ targetId: "acolyte", amount: 5 },
		]);
		expect(result.state.actors.map(({ hp }) => hp)).toEqual([25, 4, 4]);
	});

	it("encerra o encontro ao derrotar o último inimigo e permite reiniciar", () => {
		const battle = createEncounter({ hero: "scout", enemies: ["acolyte"] });
		const map = board();
		const point = { x: 280, y: 200 };
		const rolls = [dice(6)("2d6"), dice(2)("d20"), dice(3)("d20")];
		const result = resolveEncounterAction(
			{
				...battle,
				actors: battle.actors.map((entry) =>
					entry.side === "enemy" ? { ...entry, hp: 8 } : entry,
				),
			},
			map,
			"flare",
			point,
			undefined,
			() => {
				const next = rolls.shift();
				if (!next) throw new Error("Rolagem inesperada.");
				return next;
			},
		);
		expect(result.state.outcome).toBe("victory");
		expect(result.state.turnId).toBeNull();
		expect(advanceEncounter(result.state)).toBe(result.state);
		expect(createEncounter({ hero: "scout", enemies: ["acolyte"] })).toEqual(
			battle,
		);
	});

	it("desconta deslocamento, bloqueia espaço ocupado e reinicia o turno na rodada seguinte", () => {
		const battle = createEncounter();
		const map = board();
		expect(
			moveEncounterActor(battle, map, "acolyte", { x: 300, y: 200 }).reason,
		).toMatch(/personagem ativo/);
		expect(
			moveEncounterActor(battle, map, "scout", { x: 240, y: 200 }).reason,
		).toMatch(/ocupa/);
		expect(
			moveEncounterActor(battle, map, "scout", { x: 1, y: 1 }).reason,
		).toMatch(/insuficiente/);
		const moved = moveEncounterActor(battle, map, "scout", { x: 200, y: 240 });
		expect(moved.state.moved).toBe(1);
		const withoutWarden = {
			...moved.state,
			actors: moved.state.actors.map((entry) =>
				entry.id === "warden" ? { ...entry, hp: 0 } : entry,
			),
		};
		const enemy = advanceEncounter(withoutWarden);
		expect(enemy.turnId).toBe("acolyte");
		expect(enemy.moved).toBe(0);
		expect(advanceEncounter(enemy)).toMatchObject({
			round: 2,
			turnId: "scout",
			actionUsed: false,
		});
	});

	it("contorna uma parede em vários trechos dentro do orçamento de movimento", () => {
		const initial = createEncounter({ hero: "scout", enemies: ["warden"] });
		const map = board();
		map.tokens = [
			{ id: "warden", name: "Guardião", point: { x: 160, y: 280 } },
			{ id: "scout", name: "Batedora", point: { x: 320, y: 280 } },
		];
		map.walls = [
			tableWall("partition", "wall", { x: 240, y: 215 }, { x: 240, y: 420 }),
		];
		const start = map.tokens[0].point;
		expect(tableMoveIssue(map, start, map.tokens[1].point)).toBeTruthy();

		const turn = runEnemyTurn(advanceEncounter(initial), map, dice(15));
		const route = turn.movement?.path;
		if (!route) throw new Error("O inimigo ficou parado atrás da parede");
		expect(route[0]).toEqual(start);
		expect(route.at(-1)).toEqual(turn.movement?.point);
		expect(route.length).toBeGreaterThan(2);
		expect(route.some(({ y }) => y < 215)).toBe(true);
		let distance = 0;
		for (let i = 1; i < route.length; i++) {
			const [a, b] = [route[i - 1], route[i]];
			expect(tableMoveIssue(map, a, b)).toBeNull();
			distance += Math.hypot(a.x - b.x, a.y - b.y);
		}
		expect(distance).toBeLessThanOrEqual(6 * map.cell + 1e-6);
	});

	it("faz o Guardião se aproximar pelo lado livre de um altar no ensaio", () => {
		const initial = createEncounter({ hero: "scout", enemies: ["warden"] });
		const map = board();
		map.tokens = [
			{ id: "warden", name: "Guardião", point: { x: 160, y: 280 } },
			{ id: "scout", name: "Batedora", point: { x: 320, y: 280 } },
		];
		map.furniture = [
			{ kind: "altar", point: { x: 240, y: 280 }, size: 100, angle: 90 },
		];
		const movement = runEnemyTurn(
			advanceEncounter(initial),
			map,
			dice(15),
		).movement;
		const route = movement?.path;
		if (!route || route.length < 3)
			throw Error("O Guardião não desviou do altar.");
		const obstacles = studioFurnitureObstacles(map.furniture);
		expect(route).toContainEqual(map.tokens[0].point);
		expect(
			route
				.slice(1)
				.every(
					(point, i) =>
						!studioFurnitureBlocksStep(
							obstacles,
							route[i],
							point,
							map.cell * 0.36,
						),
				),
		).toBe(true);
	});

	it("move o inimigo antes de atacar e termina em derrota quando o grupo cai", () => {
		const initial = createEncounter();
		const map = board();
		const battle = advanceEncounter({
			...initial,
			actors: initial.actors.map((entry) =>
				entry.side === "party" ? { ...entry, hp: 3 } : entry,
			),
		});
		const far = {
			...map,
			tokens: map.tokens.map((token) =>
				token.id === "warden" ? { ...token, point: { x: 400, y: 200 } } : token,
			),
		};
		const result = runEnemyTurn(battle, far, (formula) =>
			dice(formula.includes("20") ? 16 : 5)(formula),
		);
		expect(result.movement?.tokenId).toBe("warden");
		expect(result.movement?.point.x).toBeCloseTo(240);
		expect(result.movement?.point.y).toBeCloseTo(200);
		expect(result.result?.damage).toEqual([{ targetId: "scout", amount: 6 }]);
		expect(result.state).toMatchObject({ outcome: "defeat", turnId: null });
	});
});

it("o ensaio 3D desconta o caminho real ao contornar um inimigo e preserva o recorte da cena", () => {
	const scene = { ...board(), top: 120 };
	const actor = createEncounter();
	const range = encounterWalkRange(actor, scene);
	expect(range?.centers).not.toContainEqual({ x: 240, y: 200 });
	expect(range?.centers.every(({ y }) => y > scene.top)).toBe(true);
	const target = { x: 320, y: 200 };
	const move = moveEncounterActor(actor, scene, "scout", target, range);
	expect(move.reason).toBeNull();
	expect(move.path?.at(-1)).toEqual(target);
	expect(move.state.moved).toBeCloseTo(1 + 2 * Math.SQRT2);
	expect(
		moveEncounterActor(actor, scene, "scout", { x: 240, y: 200 }, range).reason,
	).toMatch(/ocupa/);
	expect(encounterWalkRange(advanceEncounter(actor), scene)).toBeNull();
	expect(encounterWalkRange({ ...actor, moved: 6 }, scene)).toBeNull();
});

it("propõe a menor caminhada legal sem gastar o movimento nem abrir portas", () => {
	const scene = board();
	scene.tokens[1].point = { x: 540, y: 200 };
	// O acólito ocupa a casa em frente ao herói.
	scene.tokens[2].point = { x: 240, y: 200 };
	const state = createEncounter();
	const approach = encounterAttackApproach(state, scene, "bolt", "warden");
	expect(approach?.cost).toBeCloseTo(Math.SQRT2);
	expect(approach?.path[0]).toEqual(scene.tokens[0].point);
	expect(approach?.destination.x).toBe(240);
	expect(approach?.destination.y).not.toBe(200);
	expect(state.moved).toBe(0);
	expect(state.actionUsed).toBe(false);
	expect(encounterAttackApproach(state, scene, "bolt", "acolyte")).toBeNull();
	expect(encounterAttackApproach(state, scene, "bolt", "scout")).toBeNull();
	expect(encounterAttackApproach(state, scene, "blade", "warden")).toBeNull();
	expect(
		encounterAttackApproach({ ...state, moved: 5 }, scene, "bolt", "warden"),
	).toBeNull();
	expect(
		encounterAttackApproach(
			{ ...state, actionUsed: true },
			scene,
			"bolt",
			"warden",
		),
	).toBeNull();
	scene.walls = [
		tableWall("gate", "door", { x: 300, y: 0 }, { x: 300, y: 640 }),
	];
	expect(encounterAttackApproach(state, scene, "bolt", "warden")).toBeNull();
	expect(scene.walls[0].isOpen).toBeFalsy();
});

it("aponta a porta fechada antes do alcance e não atravessa a porta aberta", () => {
	const scene = board();
	scene.tokens[1].point = { x: 640, y: 200 };
	const gate = tableWall("gate", "door", { x: 320, y: 0 }, { x: 320, y: 640 });
	scene.walls = [
		tableWall("far", "door", { x: 480, y: 0 }, { x: 480, y: 640 }),
		gate,
	];
	const encounter = createEncounter({ hero: "scout", enemies: ["warden"] });
	const aim = () =>
		previewEncounterAction(
			encounter,
			scene,
			"bolt",
			{ x: 640, y: 200 },
			"warden",
		);
	expect(aim()).toMatchObject({ valid: false, doorId: "gate" });
	scene.walls = scene.walls.map((wall) => ({ ...wall, isOpen: true }));
	expect(aim().doorId).toBeUndefined();
	expect(aim().reason).toBe("Alvo fora do alcance.");
});

it("registra o PV antes e depois e desconta o dano uma única vez", () => {
	const encounter = createEncounter({ hero: "scout", enemies: ["warden"] });
	const before = encounter.actors[1].hp;
	const { state, result } = resolveEncounterAction(
		encounter,
		board(),
		"bolt",
		{ x: 240, y: 200 },
		"warden",
		dice(8),
	);
	const amount = result?.damage[0].amount ?? 0;
	expect(amount).toBeGreaterThan(0);
	expect(result?.hp.warden).toEqual({ from: before, to: before - amount });
	expect(state.actors[1].hp).toBe(before - amount);
	const again = resolveEncounterAction(
		state,
		board(),
		"bolt",
		{ x: 240, y: 200 },
		"warden",
		dice(8),
	);
	expect(again.result).toBeNull();
	expect(again.state.actors[1].hp).toBe(before - amount);
});

it("retomar fôlego cura uma vez por encontro, sem passar do máximo nem gastar a ação", () => {
	const start = createEncounter();
	expect(canTakeSecondWind(start)).toBe(false);
	const hurt = {
		...start,
		actors: start.actors.map((actor) =>
			actor.id === "scout" ? { ...actor, hp: 25 } : actor,
		),
	};
	const healed = takeSecondWind(hurt, 13);
	expect(healed.actors[0].hp).toBe(30);
	expect(healed.actionUsed).toBe(false);
	const again = { ...healed, actors: hurt.actors };
	expect(takeSecondWind(again, 13)).toBe(again);
	expect(canTakeSecondWind(advanceEncounter(hurt))).toBe(false);
});

describe("condições do encontro", () => {
	const burst = (effect: "fire" | "frost" | "lightning" | "arcane", face = 2) =>
		resolveEncounterAction(
			createEncounter({ hero: "scout", enemies: ["warden"] }),
			{
				...board(),
				tokens: board().tokens.map((token) =>
					token.id === "warden"
						? { ...token, point: { x: 400, y: 200 } }
						: token,
				),
			},
			"flare",
			{ x: 400, y: 200 },
			undefined,
			dice(face),
			effect,
		);

	it("cada elemento deixa a própria marca em quem falha na resistência", () => {
		expect(burst("fire").state.actors[1].conditions?.[0].id).toBe("chamas");
		expect(burst("frost").state.actors[1].conditions?.[0].id).toBe("caido");
		expect(burst("lightning").state.actors[1].conditions?.[0].id).toBe(
			"atordoado",
		);
		expect(burst("arcane").state.actors[1].conditions).toBeUndefined();
		expect(burst("fire").state.actors[0].conditions).toBeUndefined();
	});

	it("queima no começo de dois turnos e apaga sozinho", () => {
		const { state } = burst("fire");
		const hp = state.actors[1].hp;
		const first = advanceEncounter(state, dice(3));
		expect(first.burn).toMatchObject({ actorId: "warden", amount: 3 });
		expect(first.actors[1].hp).toBe(hp - 3);
		const second = advanceEncounter(advanceEncounter(first, dice(3)), dice(3));
		expect(second.actors[1].hp).toBe(hp - 6);
		const third = advanceEncounter(advanceEncounter(second, dice(3)), dice(3));
		expect(third.burn).toBeNull();
		expect(third.actors[1]).toMatchObject({ hp: hp - 6, conditions: [] });
	});

	it("encerra o combate quando as chamas derrubam o último inimigo", () => {
		const { state } = burst("fire");
		const weak = {
			...state,
			actors: state.actors.map((actor) =>
				actor.side === "enemy" ? { ...actor, hp: 1 } : actor,
			),
		};
		expect(advanceEncounter(weak, dice(4))).toMatchObject({
			outcome: "victory",
			turnId: null,
		});
	});

	it("atordoado perde o turno e caído anda a metade", () => {
		const stunned = advanceEncounter(burst("lightning").state);
		const lost = runEnemyTurn(stunned, board());
		expect(lost.movement).toBeNull();
		expect(lost.reason).toContain("atordoado");
		expect(lost.state.actors[1].conditions).toEqual([]);
		expect(advanceEncounter(burst("frost").state).moved).toBe(3);
	});

	it("a armadilha fere em combate e pode encerrar o encontro", () => {
		const encounter = createEncounter(undefined, undefined, 7);
		expect(encounter.actors[0]).toMatchObject({ hp: 7, maxHp: 30 });
		expect(damageEncounterActor(encounter, "scout", 4)).toMatchObject({
			outcome: "active",
			turnId: "scout",
		});
		expect(damageEncounterActor(encounter, "scout", 9)).toMatchObject({
			outcome: "defeat",
			turnId: null,
		});
	});
});
