/**
 * Parser de fórmula XdY+Z e somas 1d8+1d6+3. Espelha `public.parse_dice_formula`
 * (0064), com seleção de d20 tratada por roll_dice. O parser não sorteia.
 *
 * Limites iguais aos do banco: 1..100 dados no total, 2..1000 faces, modificador
 * entre -1000000 e 1000000. `d20` vale `1d20`. Espaço e maiúscula entram.
 * `2d6+0` vira `2d6`.
 */

export const DICE_FORMULA_MAX_LENGTH = 200;
export const DICE_COUNT_MIN = 1;
export const DICE_COUNT_MAX = 100;
export const DICE_FACES_MIN = 2;
export const DICE_FACES_MAX = 1000;
export const DICE_MODIFIER_MIN = -1_000_000;
export const DICE_MODIFIER_MAX = 1_000_000;

const D20_KEEP_FORMULA = /^2d20(kh1|kl1)([+-]\d{1,7})?$/;
const DICE_TERM = /^(\d{0,3})d(\d{1,4})$/;
const DICE_FORMULA = /^((?:\d{0,3}d\d{1,4}\+)*\d{0,3}d\d{1,4})([+-]\d{1,7})?$/;

const INVALID_FORMULA = "Fórmula inválida. Use XdY+Z, por exemplo 2d6+3.";
const INVALID_COUNT = "A quantidade de dados deve ser de 1 a 100.";
const INVALID_FACES = "O dado deve ter de 2 a 1000 faces.";
const INVALID_MODIFIER = "O modificador deve ficar entre -1000000 e 1000000.";

export interface DicePool {
	count: number;
	faces: number;
}

export type D20Keep = "kh1" | "kl1";

export const D20_ROLL_MODES = [
	{ value: "normal", label: "Normal" },
	{ value: "kh1", label: "Vantagem" },
	{ value: "kl1", label: "Desvantagem" },
] as const;

export type D20RollMode = (typeof D20_ROLL_MODES)[number]["value"];

export interface ParsedDiceFormula {
	count: number;
	faces: number;
	modifier: number;
	/** Forma canônica, a mesma que o servidor grava no feed público. */
	formula: string;
	pools: DicePool[];
	keep?: D20Keep;
}

export function canonicalDiceFormula(
	count: number,
	faces: number,
	modifier: number,
): string {
	const base = `${count}d${faces}`;
	if (modifier > 0) return `${base}+${modifier}`;
	if (modifier < 0) return `${base}${modifier}`;
	return base;
}

export function d20CheckFormula(modifier: number, mode: D20RollMode): string {
	const normal = canonicalDiceFormula(1, 20, modifier);
	return mode === "normal" ? normal : `2d20${mode}${normal.slice(4)}`;
}

function canonicalPoolsFormula(pools: DicePool[], modifier: number): string {
	const dice = pools.map((pool) => `${pool.count}d${pool.faces}`).join("+");
	if (modifier > 0) return `${dice}+${modifier}`;
	if (modifier < 0) return `${dice}${modifier}`;
	return dice;
}

export function parseDiceFormula(input: string): ParsedDiceFormula {
	if (typeof input !== "string" || input.length > DICE_FORMULA_MAX_LENGTH) {
		throw new Error(INVALID_FORMULA);
	}

	const text = input.toLowerCase().replace(/\s+/g, "");
	const kept = D20_KEEP_FORMULA.exec(text);
	const match = kept ?? DICE_FORMULA.exec(text);
	if (!match) throw new Error(INVALID_FORMULA);

	const modifier = match[2] === undefined ? 0 : Number(match[2]);
	if (
		!Number.isInteger(modifier) ||
		modifier < DICE_MODIFIER_MIN ||
		modifier > DICE_MODIFIER_MAX
	) {
		throw new Error(INVALID_MODIFIER);
	}

	if (kept) {
		const keep = kept[1] === "kh1" ? "kh1" : "kl1";
		const pools = [{ count: 2, faces: 20 }];
		return {
			count: 2,
			faces: 20,
			modifier,
			pools,
			keep,
			formula: `2d20${keep}${canonicalDiceFormula(2, 20, modifier).slice(4)}`,
		};
	}

	const pools: DicePool[] = [];
	let totalCount = 0;
	for (const term of match[1].split("+")) {
		const tm = DICE_TERM.exec(term);
		if (!tm) throw new Error(INVALID_FORMULA);
		const count = tm[1] === "" ? 1 : Number(tm[1]);
		const faces = Number(tm[2]);
		if (
			!Number.isInteger(count) ||
			count < DICE_COUNT_MIN ||
			count > DICE_COUNT_MAX
		) {
			throw new Error(INVALID_COUNT);
		}
		if (
			!Number.isInteger(faces) ||
			faces < DICE_FACES_MIN ||
			faces > DICE_FACES_MAX
		) {
			throw new Error(INVALID_FACES);
		}
		totalCount += count;
		if (totalCount > DICE_COUNT_MAX) throw new Error(INVALID_COUNT);
		pools.push({ count, faces });
	}

	const first = pools[0];
	if (!first) throw new Error(INVALID_FORMULA);

	return {
		count: totalCount,
		faces: first.faces,
		modifier,
		formula: canonicalPoolsFormula(pools, modifier),
		pools,
	};
}

export function tryParseDiceFormula(input: string): ParsedDiceFormula | null {
	try {
		return parseDiceFormula(input);
	} catch {
		return null;
	}
}

export function keptDieIndex(keep: D20Keep, rolls: readonly number[]) {
	if (rolls.length !== 2) return undefined;
	return keep === "kh1"
		? rolls[0] >= rolls[1]
			? 0
			: 1
		: rolls[0] <= rolls[1]
			? 0
			: 1;
}

export function diceTotal(parsed: ParsedDiceFormula, rolls: readonly number[]) {
	const kept = parsed.keep && keptDieIndex(parsed.keep, rolls);
	return (
		parsed.modifier +
		(typeof kept === "number"
			? rolls[kept]
			: rolls.reduce((sum, die) => sum + die, 0))
	);
}

export interface LocalRoll {
	total: number;
	/** Cada dado, na ordem da fórmula. */
	rolls: number[];
	formula: string;
}

/**
 * Rola uma fórmula ("1d6+6", "2d6+1d4+3") sem passar pelo servidor. Serve de
 * reserva quando o chat da mesa não está no ar. `rng` em [0, 1) para teste.
 */
export function rollDiceLocally(
	input: string,
	rng: () => number = Math.random,
): LocalRoll | null {
	const parsed = tryParseDiceFormula(input);
	if (!parsed) return null;
	const rolls: number[] = [];
	for (const pool of parsed.pools) {
		for (let i = 0; i < pool.count; i++) {
			const r = rng();
			const safe = Number.isFinite(r) ? Math.min(Math.max(r, 0), 0.999999) : 0;
			rolls.push(1 + Math.floor(safe * pool.faces));
		}
	}
	return {
		total: diceTotal(parsed, rolls),
		rolls,
		formula: parsed.formula,
	};
}

export function changeDiceCount(
	formula: string,
	sides: number,
	change: 1 | -1,
) {
	const draft = tryParseDiceFormula(formula);
	if (
		(!draft && formula.trim()) ||
		(change === 1 && (draft?.count ?? 0) >= DICE_COUNT_MAX)
	)
		return formula;
	const counts = new Map<number, number>();
	for (const { faces, count } of draft?.pools ?? []) {
		counts.set(faces, (counts.get(faces) ?? 0) + count);
	}
	const count = (counts.get(sides) ?? 0) + change;
	if (count > 0) counts.set(sides, count);
	else counts.delete(sides);
	if (counts.size === 0) return "";
	const terms = [...counts]
		.map(([faces, quantity]) => `${quantity}d${faces}`)
		.join("+");
	const modifier = draft?.modifier ?? 0;
	return modifier === 0
		? terms
		: `${terms}${modifier > 0 ? "+" : ""}${modifier}`;
}
