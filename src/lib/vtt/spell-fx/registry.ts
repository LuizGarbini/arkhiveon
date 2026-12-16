import type { Spell } from "@/lib/store/types";
import {
	SPELL_DIRECTIONS,
	SPELL_PROJECTILES,
	type SpellDirectionId,
} from "./directions";
import { FAMILY_FX, GENERIC_FX } from "./families";
import { envelope, span } from "./math";
import { OWN_FX } from "./own";
import type { FxPen, FxScene, SpellFamily, SpellFx, SpellTone } from "./types";

export type CatalogRow = [
	key: string,
	level: number,
	family: SpellFamily | null,
	tone: SpellTone,
	...names: string[],
];
export type ResolvedSpellFx = {
	fx: SpellFx;
	coverage: "own" | "family" | "generic";
	direction?: SpellDirectionId;
	tone: SpellTone;
};

export type Catalog = {
	rows: ReadonlyMap<string, CatalogRow>;
	keys: ReadonlyMap<string, string>;
};

const nameId = (system: string, level: number, name: string) =>
	`${system}|${level}|${name.trim().toLowerCase()}`;

let loading: Promise<Catalog> | undefined;
/** O catálogo só baixa quando alguém lança a primeira magia. */
export function loadSpellCatalog(): Promise<Catalog> {
	loading ??= import("./catalog.generated.json").then(
		({ default: data }) => {
			const rows = new Map<string, CatalogRow>();
			const keys = new Map<string, string>();
			for (const row of data as unknown as CatalogRow[]) {
				const [key, level, , , ...names] = row;
				rows.set(key, row);
				for (const name of names) {
					const id = nameId(key.slice(0, key.indexOf(".")), level, name);
					// Homônimos idênticos: fica a primeira chave.
					if (!keys.has(id)) keys.set(id, key);
				}
			}
			return { rows, keys };
		},
		(error: unknown) => {
			loading = undefined;
			throw error;
		},
	);
	return loading;
}

/**
 * Chave estável da magia. Fichas antigas não têm a chave gravada: aí valem
 * sistema, nível e nome. Magia personalizada nunca herda a de outra.
 */
export function spellKeyOf(
	catalog: Pick<Catalog, "rows" | "keys">,
	spell: Pick<
		Spell,
		"system" | "level" | "name" | "is_homebrew" | "catalog_key"
	>,
): string | null {
	if (spell.is_homebrew) return null;
	if (spell.catalog_key && catalog.rows.has(spell.catalog_key))
		return spell.catalog_key;
	const system = spell.system === "dnd2024" ? "dnd5e" : spell.system;
	return catalog.keys.get(nameId(system, spell.level, spell.name)) ?? null;
}

export function resolveSpellFx(
	catalog: Pick<Catalog, "rows"> | null,
	key: string | null,
): ResolvedSpellFx {
	const row = key ? catalog?.rows.get(key) : undefined;
	const tone = row?.[3] ?? "arcane";
	const direction = key ? SPELL_DIRECTIONS[key] : undefined;
	if (direction)
		return { fx: OWN_FX[direction], coverage: "own", direction, tone };
	if (row?.[2]) return { fx: FAMILY_FX[row[2]], coverage: "family", tone };
	return { fx: GENERIC_FX, coverage: "generic", tone };
}

/** Dardos que a descrição da magia garante. Sem essa certeza, um por alvo. */
export function projectilesFor(key: string | null, slotLevel: number | null) {
	const rule = key ? SPELL_PROJECTILES[key] : undefined;
	if (!rule) return undefined;
	const above = Math.max(0, (slotLevel ?? rule.level) - rule.level);
	return rule.base + above * rule.perSlotAbove;
}

export const REDUCED_MS = 1500;
export const fxDuration = (fx: SpellFx, scene: FxScene, reduced: boolean) =>
	reduced ? REDUCED_MS : fx.duration(scene);

/**
 * Com movimento reduzido nada viaja nem pisca: o instante mais claro da magia
 * aparece parado e some devagar.
 */
export function drawSpellFx(
	pen: FxPen,
	fx: SpellFx,
	scene: FxScene,
	elapsed: number,
	reduced: boolean,
) {
	if (elapsed < 0 || elapsed >= fxDuration(fx, scene, reduced)) return;
	if (!reduced) {
		fx.draw(pen, scene, elapsed);
		return;
	}
	const fade = envelope(span(elapsed, 0, REDUCED_MS), 0.22, 0.35);
	fx.draw(fadedPen(pen, fade), scene, fx.still(scene));
}

function fadedPen(pen: FxPen, fade: number): FxPen {
	return {
		blob: (at, radius, color, alpha, look, age, seed) =>
			pen.blob(at, radius, color, alpha * fade, look, age, seed),
		stroke: (points, from, to, color, alpha, matte) =>
			pen.stroke(points, from, to, color, alpha * fade, matte),
		ground: (at, inner, outer, color, alpha, options) =>
			pen.ground(at, inner, outer, color, alpha * fade, options),
		face: (points, color, alpha, edge) =>
			pen.face(points, color, alpha * fade, edge),
	};
}
