import { hasLineOfSight } from "@/lib/vtt/line-of-sight";
import {
	blockingWalls,
	distanceToSegment,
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
	flare: { label: "Explosão arcana", range: 8, radius: 2.5 },
} as const;

export type StudioCombatAction = keyof typeof ENCOUNTER_ACTIONS;
export type StudioCombatActor = {
	id: string;
	side: "party" | "enemy";
	hp: number;
	maxHp: number;
	armorClass: number;
	initiative: number;
};

export type StudioCombatResult = {
	action: StudioCombatAction;
	actorId: string;
	target: WallPoint;
	targetIds: string[];
	rolls: StudioDiceRoll[];
	damage: { targetId: string; amount: number }[];
	radius: number;
};

export type StudioEncounter = {
	actors: StudioCombatActor[];
	turnId: string | null;
	round: number;
	actionUsed: boolean;
	moved: number;
	outcome: "active" | "victory" | "defeat";
	lastAction: StudioCombatResult | null;
};

type ActionPreview = {
	valid: boolean;
	reason: string | null;
	target: WallPoint;
	affected: string[];
	radius: number;
};

type Resolution = {
	state: StudioEncounter;
	reason: string | null;
	result: StudioCombatResult | null;
};

type Roll = (formula: string) => StudioDiceRoll;

export function createEncounter(
	ids: { hero: string; enemies: readonly string[] } = {
		hero: "scout",
		enemies: ["warden", "acolyte"],
	},
	enemyStats?: ReadonlyMap<
		string,
		Pick<StudioCombatActor, "hp" | "armorClass">
	>,
): StudioEncounter {
	const enemies = [...new Set(ids.enemies)].filter((id) => id !== ids.hero);
	const actors: StudioCombatActor[] = [
		{
			id: ids.hero,
			side: "party",
			hp: 30,
			maxHp: 30,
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

export function previewEncounterAction(
	state: StudioEncounter,
	scene: StudioTableScene,
	action: StudioCombatAction,
	point: WallPoint,
	targetId?: string,
): ActionPreview {
	const { range, radius: cells } = ENCOUNTER_ACTIONS[action];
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
	if (actor.side === "enemy" && action === "flare")
		return invalid("Este inimigo só pode atacar de perto.");

	const from = scene.tokens.find(({ id }) => id === actor.id)?.point;
	if (!from) return invalid("O personagem ativo está fora da cena.");

	let target = point;
	if (action === "blade") {
		const opponent = state.actors.find(({ id }) => id === targetId);
		const token = scene.tokens.find(({ id }) => id === targetId);
		if (
			!opponent ||
			!token ||
			opponent.hp === 0 ||
			opponent.side === actor.side
		)
			return invalid("Selecione um inimigo em combate.");
		target = token.point;
	}
	if (!inBounds(scene, target)) return invalid("O alvo está fora do mapa.");
	if (distance(from, target) > scene.cell * range)
		return invalid("Alvo fora do alcance.");

	const walls =
		action === "blade"
			? movementBlockingWalls(scene.walls)
			: blockingWalls(scene.walls);
	const targetInsideWall =
		action === "flare" &&
		walls.some((wall) => distanceToSegment(target, wall) < 1);
	if (targetInsideWall || !hasLineOfSight(from, target, walls))
		return invalid("Uma parede ou porta fechada bloqueia o alvo.");

	const affected =
		action === "blade" && targetId
			? [targetId]
			: scene.tokens
					.filter(
						({ id, point: tokenPoint }) =>
							state.actors.some((entry) => entry.id === id && entry.hp > 0) &&
							distance(target, tokenPoint) <= radius &&
							hasLineOfSight(target, tokenPoint, walls),
					)
					.map(({ id }) => id);
	return { valid: true, reason: null, target, affected, radius };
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

export function resolveEncounterAction(
	state: StudioEncounter,
	scene: StudioTableScene,
	action: StudioCombatAction,
	target: WallPoint,
	targetId?: string,
	roll: Roll = rollStudioDice,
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
	if (action === "blade") {
		const opponent = state.actors.find(({ id }) => id === preview.affected[0]);
		if (!opponent) return { state, reason: "Alvo fora da cena.", result: null };

		const attack = rollAction(actor.side === "party" ? "d20+5" : "d20+3");
		const face = attack.values[0];
		const hit =
			face === 20 || (face !== 1 && attack.total >= opponent.armorClass);
		let amount = 0;
		if (hit) {
			const dice = face === 20 ? "2d6" : "1d6";
			amount = rollAction(
				actor.side === "party" ? `${dice}+3` : `${dice}+1`,
			).total;
		}
		damage.push({ targetId: opponent.id, amount });
	} else if (preview.affected.length) {
		// Uma rolagem de dano e um teste de resistência para cada criatura exposta,
		// incluindo o próprio conjurador quando ele estiver na área.
		const pool = rollAction("2d6").total;
		for (const id of preview.affected) {
			const save = rollAction("d20");
			damage.push({
				targetId: id,
				amount: save.total >= 12 ? Math.floor(pool / 2) : pool,
			});
		}
	}

	const actors = state.actors.map((entry) => {
		const hit = damage.find(({ targetId }) => targetId === entry.id);
		return hit ? { ...entry, hp: Math.max(0, entry.hp - hit.amount) } : entry;
	});
	const result = {
		action,
		actorId: actor.id,
		target: preview.target,
		targetIds: preview.affected,
		rolls,
		damage,
		radius: preview.radius,
	};
	const outcome = !actors.some(({ side, hp }) => side === "party" && hp > 0)
		? "defeat"
		: !actors.some(({ side, hp }) => side === "enemy" && hp > 0)
			? "victory"
			: "active";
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

export function advanceEncounter(state: StudioEncounter): StudioEncounter {
	if (state.outcome !== "active") return state;
	const turn = state.actors.findIndex(({ id }) => id === state.turnId);
	for (let offset = 1; offset <= state.actors.length; offset++) {
		const cursor = turn + offset;
		const actor = state.actors[cursor % state.actors.length];
		if (actor.hp <= 0) continue;
		return {
			...state,
			turnId: actor.id,
			round: state.round + Math.floor(cursor / state.actors.length),
			actionUsed: false,
			moved: 0,
		};
	}
	return state;
}

export function moveEncounterActor(
	state: StudioEncounter,
	scene: StudioTableScene,
	tokenId: string,
	to: WallPoint,
) {
	const token = scene.tokens.find(({ id }) => id === tokenId);
	if (
		state.outcome !== "active" ||
		state.turnId !== tokenId ||
		!currentActor(state) ||
		!token
	)
		return { state, reason: "Só o personagem ativo pode se mover." };
	const issue = tableMoveIssue(scene, token.point, to);
	if (issue) return { state, reason: issue };
	const moved = state.moved + distance(token.point, to) / scene.cell;
	if (moved > ENCOUNTER_SPEED + 1e-8)
		return { state, reason: "Deslocamento restante insuficiente." };
	const occupied = scene.tokens.some(
		({ id, point }) =>
			id !== tokenId &&
			state.actors.some((entry) => entry.id === id && entry.hp > 0) &&
			distance(to, point) < scene.cell * 0.65,
	);
	return occupied
		? { state, reason: "Outro combatente ocupa esse espaço." }
		: {
				state: { ...state, moved: Math.min(ENCOUNTER_SPEED, moved) },
				reason: null,
			};
}

type EnemyTurn = Resolution & {
	movement: { tokenId: string; point: WallPoint } | null;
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
			state: advanceEncounter(state),
			reason: null,
			result: null,
			movement: null,
		};

	let target = heroes.find(({ id }) => opponentInMelee(state, scene, id));
	let movement: EnemyTurn["movement"] = null;
	let nextScene = scene;
	let nextState = state;
	if (!target) {
		const nearest = heroes.reduce((best, candidate) =>
			distance(token.point, candidate.point) < distance(token.point, best.point)
				? candidate
				: best,
		);
		const reach = Math.min(
			Math.max(0, ENCOUNTER_SPEED - state.moved) * scene.cell,
			Math.max(0, distance(token.point, nearest.point) - scene.cell),
		);
		const direction = Math.atan2(
			nearest.point.y - token.point.y,
			nearest.point.x - token.point.x,
		);
		for (const fraction of [1, 0.5, 0.25]) {
			if (reach * fraction < 1) break;
			for (const offset of [
				0,
				Math.PI / 6,
				-Math.PI / 6,
				Math.PI / 3,
				-Math.PI / 3,
			]) {
				const point = {
					x: token.point.x + reach * fraction * Math.cos(direction + offset),
					y: token.point.y + reach * fraction * Math.sin(direction + offset),
				};
				const attempt = moveEncounterActor(state, scene, actor.id, point);
				if (attempt.reason) continue;
				nextScene = {
					...scene,
					tokens: scene.tokens.map((entry) =>
						entry.id === actor.id ? { ...entry, point } : entry,
					),
				};
				nextState = attempt.state;
				movement = { tokenId: actor.id, point };
				break;
			}
			if (movement) break;
		}
		target = heroes.find(({ id }) => opponentInMelee(nextState, nextScene, id));
	}

	const resolution = target
		? resolveEncounterAction(
				nextState,
				nextScene,
				"blade",
				target.point,
				target.id,
				roll,
			)
		: { state: nextState, reason: null, result: null };
	return { ...resolution, state: advanceEncounter(resolution.state), movement };
}
