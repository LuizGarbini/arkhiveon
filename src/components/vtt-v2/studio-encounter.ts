import type { AreaEffect, AreaFootprint } from "@/lib/vtt/area-impact";
import { hasLineOfSight } from "@/lib/vtt/line-of-sight";
import { findSquareWalk, findSquareWalkRange } from "@/lib/vtt/square-walk";
import { studioFurnitureObstacles } from "@/lib/vtt/studio-furniture-obstacles";
import { visibilityPolygon, visionRayHit } from "@/lib/vtt/vision";
import {
	blockingWalls,
	distanceToSegment,
	doorWithinReach,
	movementBlockingWalls,
	type WallPoint,
} from "@/lib/vtt/walls";
import {
	rollStudioDice,
	type StudioDiceRoll,
	type StudioTableScene,
	tableMoveIssue,
} from "./studio-table-model";

// Regras do encontro de demonstração. As fichas reais continuam no VTT da campanha.
export const ENCOUNTER_SPEED = 6;
export const ENCOUNTER_ACTIONS = {
	blade: { label: "Atacar", range: 1.5, radius: 0 },
	bolt: { label: "Raio arcano", range: 8, radius: 0 },
	flare: { label: "Explosão arcana", range: 8, radius: 2.5, saveDC: 12 },
} as const;

export type StudioCombatAction = keyof typeof ENCOUNTER_ACTIONS;
export const ENCOUNTER_CONDITIONS = {
	chamas: { label: "Em chamas", hint: "Perde 1d4 PV no começo do turno" },
	caido: { label: "Caído", hint: "Anda a metade no próximo turno" },
	atordoado: { label: "Atordoado", hint: "Perde o próximo turno" },
} as const;

export type StudioEncounterCondition = {
	id: keyof typeof ENCOUNTER_CONDITIONS;
	/** Turnos da própria criatura que ainda faltam. */
	turns: number;
};

// O elemento da explosão decide o que sofre quem falha na resistência.
export const elementConditions: Partial<
	Record<AreaEffect, StudioEncounterCondition["id"]>
> = { fire: "chamas", frost: "caido", lightning: "atordoado" };

export type StudioCombatActor = {
	id: string;
	side: "party" | "enemy";
	hp: number;
	maxHp: number;
	armorClass: number;
	initiative: number;
	conditions?: readonly StudioEncounterCondition[];
};

export type StudioCombatResult = {
	action: StudioCombatAction;
	actorId: string;
	target: WallPoint;
	targetIds: string[];
	rolls: StudioDiceRoll[];
	damage: { targetId: string; amount: number }[];
	/** Condições que esta ação causou. */
	inflicted: { targetId: string; condition: StudioEncounterCondition["id"] }[];
	/** PV de cada alvo antes e depois desta ação. */
	hp: Record<string, { from: number; to: number }>;
	radius: number;
	footprint?: AreaFootprint;
	/** Atingidos que o grupo não via. A mesa não conta nada sobre eles. */
	concealed?: ReadonlySet<string>;
};

export type StudioEncounter = {
	actors: StudioCombatActor[];
	turnId: string | null;
	round: number;
	actionUsed: boolean;
	moved: number;
	outcome: "active" | "victory" | "defeat";
	lastAction: StudioCombatResult | null;
	/** Quem já retomou o fôlego neste encontro. */
	rested?: readonly string[];
	/** Dano das chamas no começo do turno mais recente. */
	burn?: { actorId: string; amount: number; roll: StudioDiceRoll } | null;
};

type ActionPreview = {
	valid: boolean;
	reason: string | null;
	/** Passagem fechada que impede a ação. */
	doorId?: string;
	target: WallPoint;
	affected: string[];
	radius: number;
	footprint?: AreaFootprint;
};

type Resolution = {
	state: StudioEncounter;
	reason: string | null;
	/** Passagem fechada que impede a ação. */
	doorId?: string;
	result: StudioCombatResult | null;
};

type Roll = (formula: string) => StudioDiceRoll;

export const HERO_MAX_HP = 30;

export function createEncounter(
	ids: { hero: string; enemies: readonly string[] } = {
		hero: "scout",
		enemies: ["warden", "acolyte"],
	},
	enemyStats?: ReadonlyMap<
		string,
		Pick<StudioCombatActor, "hp" | "armorClass">
	>,
	heroHp = HERO_MAX_HP,
): StudioEncounter {
	const enemies = [...new Set(ids.enemies)].filter((id) => id !== ids.hero);
	const actors: StudioCombatActor[] = [
		{
			id: ids.hero,
			side: "party",
			hp: Math.min(HERO_MAX_HP, Math.max(1, heroHp)),
			maxHp: HERO_MAX_HP,
			armorClass: 15,
			initiative: 18,
		},
		...enemies.map((id, index) => {
			const stats = enemyStats?.get(id);
			const hp = stats?.hp ?? (index === 0 ? 14 : 9);
			return {
				id,
				side: "enemy" as const,
				hp,
				maxHp: hp,
				armorClass: stats?.armorClass ?? (index === 0 ? 13 : 11),
				initiative: Math.max(1, 14 - index * 3),
			};
		}),
	];
	return {
		actors,
		turnId: enemies.length ? ids.hero : null,
		round: 1,
		actionUsed: false,
		moved: 0,
		outcome: enemies.length ? "active" : "victory",
		lastAction: null,
	};
}

function distance(from: WallPoint, to: WallPoint) {
	return Math.hypot(to.x - from.x, to.y - from.y);
}

function currentActor(state: StudioEncounter) {
	return state.actors.find(({ id, hp }) => id === state.turnId && hp > 0);
}

function inBounds(scene: StudioTableScene, point: WallPoint) {
	return (
		Number.isFinite(point.x) &&
		Number.isFinite(point.y) &&
		point.x >= 0 &&
		point.x <= scene.width &&
		point.y >= scene.top &&
		point.y <= scene.bottom
	);
}

function actionWalls(scene: StudioTableScene, action: StudioCombatAction) {
	return action === "blade"
		? movementBlockingWalls(scene.walls)
		: blockingWalls(scene.walls);
}

// Os raios do molde e da resolução incluem as pontas de segmentos.
// Assim, uma emenda entre duas paredes não abre uma fresta para a magia.
function arcanePathClear(
	from: WallPoint,
	to: WallPoint,
	walls: ReturnType<typeof actionWalls>,
) {
	return !walls.some((wall) => {
		const t = visionRayHit(from.x, from.y, to.x - from.x, to.y - from.y, wall);
		return t !== null && t < 1;
	});
}

function flareFootprint(
	{ width, top, bottom }: StudioTableScene,
	origin: WallPoint,
	radius: number,
	walls: ReturnType<typeof actionWalls>,
): AreaFootprint {
	const points = visibilityPolygon(origin, radius, [
		...walls,
		{ x1: 0, y1: top, x2: width, y2: top },
		{ x1: width, y1: top, x2: width, y2: bottom },
		{ x1: width, y1: bottom, x2: 0, y2: bottom },
		{ x1: 0, y1: bottom, x2: 0, y2: top },
	]);
	// Quando a origem fica na própria borda, o raio ignora o segmento inicial.
	for (const point of points) {
		point.x = Math.min(width, Math.max(0, point.x));
		point.y = Math.min(bottom, Math.max(top, point.y));
	}
	return { origin, points };
}

function aimIssue(
	scene: StudioTableScene,
	action: StudioCombatAction,
	from: WallPoint,
	target: WallPoint,
	walls: ReturnType<typeof actionWalls>,
): "outside" | "blocked" | undefined {
	if (distance(from, target) > scene.cell * ENCOUNTER_ACTIONS[action].range)
		return "outside";
	if (action !== "blade") {
		if (
			walls.some((wall) => distanceToSegment(target, wall) < 1) ||
			!arcanePathClear(from, target, walls)
		)
			return "blocked";
	} else if (!hasLineOfSight(from, target, walls)) return "blocked";
}

/** A primeira passagem fechada no caminho reto até o alvo. */
function closedDoorBetween(
	scene: StudioTableScene,
	from: WallPoint,
	target: WallPoint,
) {
	let nearest: { id: string; at: number } | undefined;
	for (const wall of scene.walls) {
		if (wall.kind !== "door" || wall.isOpen) continue;
		const at = visionRayHit(
			from.x,
			from.y,
			target.x - from.x,
			target.y - from.y,
			wall,
		);
		if (at !== null && at < 1 && (!nearest || at < nearest.at))
			nearest = { id: wall.id, at };
	}
	return nearest;
}

export function encounterAimMarkers(
	state: StudioEncounter,
	scene: StudioTableScene,
	action: StudioCombatAction,
) {
	const actor = currentActor(state);
	if (
		!actor ||
		actor.side !== "party" ||
		state.actionUsed ||
		state.outcome !== "active"
	)
		return;
	const points = new Map(scene.tokens.map(({ id, point }) => [id, point]));
	const from = points.get(actor.id);
	if (!from) return;
	const walls = actionWalls(scene, action);
	const marks = new Map<string, "normal" | "outside" | "blocked">();
	for (const { id, side, hp } of state.actors) {
		const point = points.get(id);
		if (hp <= 0 || side === actor.side || !point || !inBounds(scene, point))
			continue;
		marks.set(id, aimIssue(scene, action, from, point, walls) ?? "normal");
	}
	return marks;
}

export function previewEncounterAction(
	state: StudioEncounter,
	scene: StudioTableScene,
	action: StudioCombatAction,
	point: WallPoint,
	targetId?: string,
): ActionPreview {
	const { radius: cells } = ENCOUNTER_ACTIONS[action];
	const radius = cells * scene.cell;
	const invalid = (reason: string): ActionPreview => ({
		valid: false,
		reason,
		target: point,
		affected: [],
		radius,
	});
	const actor = currentActor(state);
	if (state.outcome !== "active" || !actor)
		return invalid("O encontro terminou.");
	if (state.actionUsed) return invalid("A ação deste turno já foi usada.");
	if (actor.side === "enemy" && action !== "blade")
		return invalid("Este inimigo só pode atacar de perto.");

	const from = scene.tokens.find(({ id }) => id === actor.id)?.point;
	if (!from) return invalid("O personagem ativo está fora da cena.");

	let target = point;
	if (action !== "flare") {
		const opponent = state.actors.find(({ id }) => id === targetId);
		const token = scene.tokens.find(({ id }) => id === targetId);
		if (!opponent || !token || opponent.hp <= 0 || opponent.side === actor.side)
			return invalid("Selecione um inimigo em combate.");
		target = token.point;
	}
	if (!inBounds(scene, target)) return invalid("O alvo está fora do mapa.");
	const walls = actionWalls(scene, action);
	const issue = aimIssue(scene, action, from, target, walls);
	const door = issue && closedDoorBetween(scene, from, target);
	if (door)
		return {
			...invalid("Uma passagem fechada separa você do alvo."),
			doorId: door.id,
		};
	if (issue === "outside") return invalid("Alvo fora do alcance.");
	if (issue === "blocked")
		return invalid("Uma parede ou porta fechada bloqueia o alvo.");

	const affected =
		action !== "flare" && targetId !== undefined
			? [targetId]
			: scene.tokens
					.filter(
						({ id, point: tokenPoint }) =>
							state.actors.some((entry) => entry.id === id && entry.hp > 0) &&
							distance(target, tokenPoint) <= radius &&
							arcanePathClear(target, tokenPoint, walls),
					)
					.map(({ id }) => id);
	return {
		valid: true,
		reason: null,
		target,
		affected,
		radius,
		footprint:
			action === "flare"
				? flareFootprint(scene, target, radius, walls)
				: undefined,
	};
}

function opponentInMelee(
	state: StudioEncounter,
	scene: StudioTableScene,
	tokenId: string,
) {
	const token = scene.tokens.find(({ id }) => id === tokenId);
	return (
		token &&
		previewEncounterAction(state, scene, "blade", token.point, token.id).valid
	);
}

function encounterOutcome(
	actors: readonly StudioCombatActor[],
): StudioEncounter["outcome"] {
	if (!actors.some(({ side, hp }) => side === "party" && hp > 0))
		return "defeat";
	return actors.some(({ side, hp }) => side === "enemy" && hp > 0)
		? "active"
		: "victory";
}

/** Dano que não vem de um ataque, como o de uma armadilha. */
export function damageEncounterActor(
	state: StudioEncounter,
	actorId: string,
	amount: number,
): StudioEncounter {
	const actors = state.actors.map((actor) =>
		actor.id === actorId
			? { ...actor, hp: Math.max(0, actor.hp - amount) }
			: actor,
	);
	const outcome = encounterOutcome(actors);
	return {
		...state,
		actors,
		outcome,
		turnId: outcome === "active" ? state.turnId : null,
	};
}

export function resolveEncounterAction(
	state: StudioEncounter,
	scene: StudioTableScene,
	action: StudioCombatAction,
	target: WallPoint,
	targetId?: string,
	roll: Roll = rollStudioDice,
	effect: AreaEffect = "arcane",
): Resolution {
	const preview = previewEncounterAction(
		state,
		scene,
		action,
		target,
		targetId,
	);
	const actor = currentActor(state);
	if (!preview.valid || !actor)
		return { state, reason: preview.reason, result: null };

	const rolls: StudioDiceRoll[] = [];
	function rollAction(formula: string) {
		const result = roll(formula);
		rolls.push(result);
		return result;
	}
	const damage: StudioCombatResult["damage"] = [];
	const inflicted: StudioCombatResult["inflicted"] = [];
	if (action !== "flare") {
		const opponent = state.actors.find(({ id }) => id === preview.affected[0]);
		if (!opponent) return { state, reason: "Alvo fora da cena.", result: null };

		const attack = rollAction(actor.side === "party" ? "d20+5" : "d20+3");
		const face = attack.values[0];
		const hit =
			face === 20 || (face !== 1 && attack.total >= opponent.armorClass);
		let amount = 0;
		if (hit && action === "bolt") {
			amount = rollAction(face === 20 ? "2d10" : "1d10").total;
		} else if (hit) {
			const dice = face === 20 ? "2d6" : "1d6";
			amount = rollAction(
				actor.side === "party" ? `${dice}+3` : `${dice}+1`,
			).total;
		}
		damage.push({ targetId: opponent.id, amount });
		if (face === 20 && action === "blade")
			inflicted.push({ targetId: opponent.id, condition: "caido" });
	} else if (preview.affected.length) {
		// Uma rolagem de dano e um teste de resistência para cada criatura exposta,
		// incluindo o próprio conjurador quando ele estiver na área.
		const pool = rollAction("2d6").total;
		for (const id of preview.affected) {
			const save = rollAction("d20");
			const resisted = save.total >= ENCOUNTER_ACTIONS.flare.saveDC;
			damage.push({
				targetId: id,
				amount: resisted ? Math.floor(pool / 2) : pool,
			});
			const condition = elementConditions[effect];
			if (!resisted && condition) inflicted.push({ targetId: id, condition });
		}
	}

	const hp: StudioCombatResult["hp"] = {};
	const actors = state.actors.map((entry) => {
		const hit = damage.find(({ targetId }) => targetId === entry.id);
		if (!hit) return entry;
		const to = Math.max(0, entry.hp - hit.amount);
		hp[entry.id] = { from: entry.hp, to };
		if (to === 0) return { ...entry, hp: to, conditions: [] };
		const gained = inflicted.find(({ targetId }) => targetId === entry.id);
		if (!gained) return { ...entry, hp: to };
		const turns = gained.condition === "chamas" ? 2 : 1;
		return {
			...entry,
			hp: to,
			conditions: [
				...(entry.conditions ?? []).filter(({ id }) => id !== gained.condition),
				{ id: gained.condition, turns },
			],
		};
	});
	const result = {
		action,
		actorId: actor.id,
		target: preview.target,
		targetIds: preview.affected,
		rolls,
		damage,
		inflicted: inflicted.filter(({ targetId }) => hp[targetId]?.to),
		hp,
		radius: preview.radius,
		footprint: preview.footprint,
	};
	const outcome = encounterOutcome(actors);
	return {
		state: {
			...state,
			actors,
			actionUsed: true,
			outcome,
			turnId: outcome === "active" ? state.turnId : null,
			lastAction: result,
		},
		reason: null,
		result,
	};
}

/** Cura de uma vez por encontro, na própria vez, sem gastar a ação. */
export const SECOND_WIND = "1d10+3";

export function canTakeSecondWind(state: StudioEncounter) {
	const actor = currentActor(state);
	return (
		state.outcome === "active" &&
		actor?.side === "party" &&
		actor.hp < actor.maxHp &&
		!state.rested?.includes(actor.id)
	);
}

export function takeSecondWind(
	state: StudioEncounter,
	amount: number,
): StudioEncounter {
	const actor = currentActor(state);
	if (!actor || !canTakeSecondWind(state)) return state;
	return {
		...state,
		rested: [...(state.rested ?? []), actor.id],
		actors: state.actors.map((entry) =>
			entry.id === actor.id
				? { ...entry, hp: Math.min(entry.maxHp, entry.hp + amount) }
				: entry,
		),
	};
}

function suffers(actor: StudioCombatActor, id: StudioEncounterCondition["id"]) {
	return actor.conditions?.some((condition) => condition.id === id) ?? false;
}

/**
 * Passa a vez. Quem encerra o turno conta um turno a menos nas próprias
 * condições, e quem começa sofre o efeito das que ainda tem.
 */
export function advanceEncounter(
	state: StudioEncounter,
	roll: Roll = rollStudioDice,
): StudioEncounter {
	if (state.outcome !== "active") return state;
	const turn = state.actors.findIndex(({ id }) => id === state.turnId);
	let actors = state.actors.map((actor, index) =>
		index === turn && actor.conditions?.length
			? {
					...actor,
					conditions: actor.conditions
						.map((condition) => ({ ...condition, turns: condition.turns - 1 }))
						.filter(({ turns }) => turns > 0),
				}
			: actor,
	);
	let burn: StudioEncounter["burn"] = null;
	for (let offset = 1; offset <= actors.length; offset++) {
		const cursor = turn + offset;
		let actor = actors[cursor % actors.length];
		if (actor.hp <= 0) continue;
		if (suffers(actor, "chamas")) {
			const flames = roll("1d4");
			burn = { actorId: actor.id, amount: flames.total, roll: flames };
			actor = { ...actor, hp: Math.max(0, actor.hp - flames.total) };
			if (actor.hp === 0) actor.conditions = [];
			actors = actors.map((entry) => (entry.id === actor.id ? actor : entry));
			const outcome = encounterOutcome(actors);
			if (outcome !== "active")
				return { ...state, actors, burn, outcome, turnId: null };
			if (actor.hp === 0) continue;
		}
		const stunned = suffers(actor, "atordoado");
		return {
			...state,
			actors,
			burn,
			turnId: actor.id,
			round: state.round + Math.floor(cursor / actors.length),
			actionUsed: stunned,
			moved: stunned
				? ENCOUNTER_SPEED
				: suffers(actor, "caido")
					? ENCOUNTER_SPEED / 2
					: 0,
		};
	}
	return state;
}

function encounterBoard(
	state: StudioEncounter,
	scene: StudioTableScene,
	actorId: string,
) {
	const { cell, top, bottom, width } = scene;
	const walls = movementBlockingWalls(scene.walls);
	const occupied = scene.tokens.filter(
		({ id }) =>
			id !== actorId &&
			state.actors.some((actor) => actor.id === id && actor.hp > 0),
	);
	const open = (point: WallPoint) =>
		occupied.every((token) => distance(token.point, point) >= cell * 0.65);
	const local = ({ x, y }: WallPoint) => ({ x, y: y - top });
	const world = ({ x, y }: WallPoint) => ({ x, y: y + top });
	const obstacles = studioFurnitureObstacles(
		(scene.furniture ?? []).map((item) => ({
			...item,
			point: local(item.point),
		})),
	);
	return {
		local,
		world,
		walls,
		open,
		board: {
			cell,
			sizeCells: 1,
			width,
			height: bottom - top,
			obstacles,
			walls: walls.map((wall) => ({
				...wall,
				y1: wall.y1 - top,
				y2: wall.y2 - top,
			})),
			canSee: (point: WallPoint) => open(world(point)),
		},
	};
}

export function encounterWalkRange(
	state: StudioEncounter,
	scene: StudioTableScene,
) {
	const actor = currentActor(state);
	if (
		state.outcome !== "active" ||
		actor?.side !== "party" ||
		state.moved >= ENCOUNTER_SPEED
	)
		return null;
	const token = scene.tokens.find(({ id }) => id === actor.id);
	if (!token) return null;
	const { local, world, board } = encounterBoard(state, scene, actor.id);
	// A mesa de ensaio também admite mapas recortados e posições livres.
	// A malha parte da miniatura, sem deslocá-la para a origem da imagem.
	const from = local(token.point);
	const range = findSquareWalkRange({
		...board,
		from,
		origin: from,
		rule: "euclidean",
		withinBudget: (cells) => state.moved + cells <= ENCOUNTER_SPEED + 1e-8,
	});
	if (!range) return null;
	return {
		cell: scene.cell,
		centers: range.centers.map(world),
		pathTo: (point: WallPoint) => range.pathTo(local(point))?.map(world),
	};
}

export function moveEncounterActor(
	state: StudioEncounter,
	scene: StudioTableScene,
	tokenId: string,
	to: WallPoint,
	range?: ReturnType<typeof encounterWalkRange>,
) {
	const token = scene.tokens.find(({ id }) => id === tokenId);
	if (
		state.outcome !== "active" ||
		state.turnId !== tokenId ||
		!currentActor(state) ||
		!token
	)
		return { state, reason: "Só o personagem ativo pode se mover." };
	const path = range?.pathTo(to);
	const destination = path?.at(-1) ?? to;
	const steps = path ?? [token.point, to];
	let moved = state.moved;
	for (let i = 1; i < steps.length; i++) {
		const issue = tableMoveIssue(scene, steps[i - 1], steps[i]);
		if (issue) return { state, reason: issue };
		moved += distance(steps[i - 1], steps[i]) / scene.cell;
	}
	if (moved > ENCOUNTER_SPEED + 1e-8)
		return { state, reason: "Deslocamento restante insuficiente." };
	const occupied = scene.tokens.some(
		({ id, point }) =>
			id !== tokenId &&
			state.actors.some((entry) => entry.id === id && entry.hp > 0) &&
			distance(destination, point) < scene.cell * 0.65,
	);
	if (occupied) return { state, reason: "Outro combatente ocupa esse espaço." };
	if (range === null)
		return { state, reason: "Não há outra casa livre ao alcance neste turno." };
	if (range && !path)
		return { state, reason: "Escolha uma casa livre dentro do alcance." };
	return {
		state: { ...state, moved: Math.min(ENCOUNTER_SPEED, moved) },
		reason: null,
		path,
	};
}

/** Caminho mais curto até uma porta para quem está na vez. Nulo quando não é
 * a vez do grupo ou a porta está fora do deslocamento que resta. */
export function encounterDoorApproach(
	state: StudioEncounter,
	scene: StudioTableScene,
	doorId: string,
) {
	const actor = currentActor(state);
	const token = scene.tokens.find(({ id }) => id === actor?.id);
	const door = scene.walls.find(({ id }) => id === doorId);
	if (state.outcome !== "active" || actor?.side !== "party" || !token || !door)
		return null;
	if (doorWithinReach(door, [token.point], scene.cell)) return { cost: 0 };
	const range = encounterWalkRange(state, scene);
	let best: { cost: number; path: WallPoint[] } | undefined;
	for (const center of range?.centers ?? []) {
		if (!doorWithinReach(door, [center], scene.cell)) continue;
		const path = range?.pathTo(center);
		if (!path) continue;
		let cost = 0;
		for (let i = 1; i < path.length; i++)
			cost += distance(path[i - 1], path[i]) / scene.cell;
		if (!best || cost < best.cost) best = { cost, path };
	}
	const destination = best?.path.at(-1);
	if (!best || !destination) return null;
	const move = moveEncounterActor(state, scene, token.id, destination, range);
	if (move.reason) return null;
	return {
		cost: best.cost,
		path: best.path,
		destination,
		tokenId: token.id,
		state: move.state,
	};
}

// Propõe apenas o deslocamento. O jogador ainda escolhe se quer atacar.
export function encounterAttackApproach(
	state: StudioEncounter,
	scene: StudioTableScene,
	action: Exclude<StudioCombatAction, "flare">,
	targetId: string,
) {
	const actor = currentActor(state);
	if (!actor || actor.side !== "party" || state.actionUsed) return null;
	const from = scene.tokens.find((token) => token.id === actor.id)?.point;
	const to = scene.tokens.find((token) => token.id === targetId)?.point;
	if (
		!from ||
		!to ||
		!state.actors.some(
			(entry) =>
				entry.id === targetId && entry.side === "enemy" && entry.hp > 0,
		)
	)
		return null;
	const walls = actionWalls(scene, action);
	if (!aimIssue(scene, action, from, to, walls)) return null;
	const range = encounterWalkRange(state, scene);
	if (!range) return null;
	let best: { path: WallPoint[]; cost: number; destination: WallPoint } | null =
		null;
	for (const point of range.centers) {
		if (best && distance(from, point) / scene.cell >= best.cost) continue;
		if (aimIssue(scene, action, point, to, walls)) continue;
		const move = moveEncounterActor(state, scene, actor.id, point, range);
		if (move.reason || !move.path?.length) continue;
		const cost = move.state.moved - state.moved;
		if (cost > 0 && (!best || cost < best.cost))
			best = { path: move.path, cost, destination: point };
	}
	return best && { ...best, range, tokenId: actor.id };
}

function enemyApproach(
	state: StudioEncounter,
	scene: StudioTableScene,
	from: WallPoint,
	actorId: string,
	heroes: readonly { id: string; point: WallPoint }[],
) {
	const { cell } = scene;
	const { local, world, board, open, walls } = encounterBoard(
		state,
		scene,
		actorId,
	);
	let best: WallPoint[] | null = null;
	let bestLength = Infinity;
	for (const hero of heroes) {
		for (const [dx, dy] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1],
		]) {
			const to = { x: hero.point.x + dx * cell, y: hero.point.y + dy * cell };
			if (
				!open(to) ||
				!hasLineOfSight(to, hero.point, walls) ||
				distance(from, to) >= bestLength
			)
				continue;
			const path = findSquareWalk({
				...board,
				from: local(from),
				to: local(to),
			})?.map(world);
			if (
				!path ||
				path.some(
					(point, i) => i > 0 && tableMoveIssue(scene, path[i - 1], point),
				)
			)
				continue;
			const length = path.reduce(
				(total, point, index) =>
					total + (index ? distance(path[index - 1], point) : 0),
				0,
			);
			if (length < bestLength) {
				best = path;
				bestLength = length;
			}
		}
	}
	if (!best) return null;
	let budget = Math.max(0, ENCOUNTER_SPEED - state.moved) * cell;
	const route = [from];
	for (let i = 1; i < best.length && budget > 1e-6; i++) {
		const previous = route[route.length - 1];
		const next = best[i];
		const length = distance(previous, next);
		if (length <= 1e-6) continue;
		const fraction = Math.min(1, budget / length);
		route.push(
			fraction === 1
				? next
				: {
						x: previous.x + (next.x - previous.x) * fraction,
						y: previous.y + (next.y - previous.y) * fraction,
					},
		);
		budget -= length * fraction;
	}
	return route.length > 1 ? route : null;
}

type EnemyTurn = Resolution & {
	movement: { tokenId: string; point: WallPoint; path: WallPoint[] } | null;
};

export function runEnemyTurn(
	state: StudioEncounter,
	scene: StudioTableScene,
	roll: Roll = rollStudioDice,
): EnemyTurn {
	const actor = currentActor(state);
	if (!actor || actor.side !== "enemy")
		return {
			state,
			reason: "O turno é do grupo.",
			result: null,
			movement: null,
		};
	const token = scene.tokens.find(({ id }) => id === actor.id);
	const heroes = scene.tokens.filter(({ id }) =>
		state.actors.some(
			(entry) => entry.id === id && entry.side === "party" && entry.hp > 0,
		),
	);
	if (!token || !heroes.length || state.actionUsed)
		return {
			state: advanceEncounter(state, roll),
			reason:
				token && suffers(actor, "atordoado")
					? `${token.name} está atordoado e perde o turno.`
					: null,
			result: null,
			movement: null,
		};

	let target = heroes.find(({ id }) => opponentInMelee(state, scene, id));
	let movement: EnemyTurn["movement"] = null;
	let nextScene = scene;
	if (!target) {
		const path = enemyApproach(state, scene, token.point, actor.id, heroes);
		const point = path?.at(-1);
		if (path && point) {
			nextScene = {
				...scene,
				tokens: scene.tokens.map((entry) =>
					entry.id === actor.id ? { ...entry, point } : entry,
				),
			};
			movement = { tokenId: actor.id, point, path };
		}

		target = heroes.find(({ id }) => opponentInMelee(state, nextScene, id));
	}

	const resolution = target
		? resolveEncounterAction(
				state,
				nextScene,
				"blade",
				target.point,
				target.id,
				roll,
			)
		: { state, reason: null, result: null };
	return {
		...resolution,
		reason:
			target || movement
				? resolution.reason
				: `${token.name} não encontrou caminho e encerrou o turno.`,
		state: advanceEncounter(resolution.state, roll),
		movement,
	};
}
