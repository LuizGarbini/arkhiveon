import type { Character, Spell, WeaponAbility } from "@/lib/store/types";
import { abilityModifier } from "./combat";
import type { VTTTemplateKind } from "./template-math";

/**
 * O que a ficha já sabe para continuar uma magia de D&D 5e: forma da área,
 * teste, CD, dano ou cura no nível em que foi lançada. É leitura do texto da
 * magia, então serve para preencher campos que a pessoa confirma, nunca para
 * aplicar nada sozinha. O que o texto não diz fica de fora.
 */
export type SpellPlan = {
	name: string;
	area?: { kind: VTTTemplateKind; meters: number };
	save?: { ability: WeaponAbility; dc: number };
	/** Bônus de ataque de magia. */
	attack?: number;
	damage?: { formula: string; onSuccess: "half" | "none" };
	heal?: string;
};

const ABILITIES: readonly [RegExp, WeaponAbility][] = [
	[/^(for[cç]a|strength)/i, "strength"],
	[/^(destreza|dexterity)/i, "dexterity"],
	[/^(constitui[cç][aã]o|constitution)/i, "constitution"],
	[/^(intelig[eê]ncia|intelligence)/i, "intelligence"],
	[/^(sabedoria|wisdom)/i, "wisdom"],
	[/^(carisma|charisma)/i, "charisma"],
];

const DICE = String.raw`(\d+)d(\d+)(?:\s*\+\s*(\d+))?`;
const number = (text: string) => Number(text.replace(",", "."));

function areaOf(text: string): SpellPlan["area"] {
	const metric: readonly [RegExp, VTTTemplateKind][] = [
		[/\bcone (?:de|com) ([\d,.]+) metros?/i, "cone60"],
		[/\bcubo (?:de|com) ([\d,.]+) metros?/i, "cube"],
		[/\blinha [^.]{0,24}?(?:de|com) ([\d,.]+) metros?/i, "line"],
		[
			/\b(?:esfera|cilindro)[^.]{0,60}?\braio de (?:até )?([\d,.]+) metros?/i,
			"sphere",
		],
		[
			/\b(?:esfera|cilindro)[^.]{0,60}? ([\d,.]+) metros? (?:\[[^\]]*\] )?de raio/i,
			"sphere",
		],
	];
	for (const [pattern, kind] of metric) {
		const meters = number(pattern.exec(text)?.[1] ?? "");
		if (meters > 0) return { kind, meters };
	}
	const feet: readonly [RegExp, VTTTemplateKind][] = [
		[/(\d+)[- ]foot[- ]cone/i, "cone60"],
		[/(\d+)[- ]foot[- ]cube/i, "cube"],
		[/line (\d+) feet|(\d+)[- ]foot[- ](?:long )?line/i, "line"],
		[/(\d+)[- ]foot[- ]radius/i, "sphere"],
	];
	for (const [pattern, kind] of feet) {
		const match = pattern.exec(text);
		const size = Number(match?.[1] ?? match?.[2]);
		if (size > 0) return { kind, meters: size * 0.3 };
	}
	return undefined;
}

function formulaOf(
	match: RegExpExecArray | null,
	extraDice: number,
	bonus = 0,
): string | undefined {
	if (!match) return undefined;
	const count = Number(match[1]) + extraDice;
	const flat = Number(match[3] ?? 0) + bonus;
	if (!(count > 0)) return undefined;
	return `${count}d${match[2]}${flat > 0 ? `+${flat}` : flat < 0 ? flat : ""}`;
}

export function spellPlan({
	spell,
	slotLevel,
	character,
	dc,
	attack,
}: {
	spell: Pick<Spell, "name" | "level" | "description">;
	/** Nível do espaço gasto; nulo quando nada foi gasto. */
	slotLevel: number | null;
	character: Character;
	dc: number;
	attack: number;
}): SpellPlan {
	const plan: SpellPlan = { name: spell.name };
	if (character.system !== "dnd5e" && character.system !== "dnd2024")
		return plan;
	// O catálogo tem "1d1O" com a letra O no lugar do zero.
	const full = spell.description.replace(/(\dd\d*)O\b/g, "$10");
	const [text, higher = ""] = full.split(
		/Em (?:Círculos|Níveis) Superiores|At Higher Levels|Using a Higher-Level/i,
	);
	plan.area = areaOf(text);

	const save =
		/(?:salvaguarda|teste de resistência) de ([\p{L}]+)/iu.exec(text)?.[1] ??
		/([a-z]+) saving throw/i.exec(text)?.[1];
	const ability = save && ABILITIES.find(([name]) => name.test(save))?.[1];
	if (ability && dc > 0) plan.save = { ability, dc };
	if (/ataque mágico|ataque de magia|spell attack/i.test(text))
		plan.attack = attack;

	const above = Math.max(0, (slotLevel ?? spell.level) - spell.level);
	const growth = (what: string) => {
		if (spell.level === 0) {
			if (!/5º nível|5th level/i.test(text)) return 0;
			return [5, 11, 17].filter((level) => character.level >= level).length;
		}
		const step = new RegExp(
			`(?:${what})[^.]{0,40}?(\\d+)d\\d+ (?:para cada|for each)`,
			"i",
		).exec(higher);
		return above * Number(step?.[1] ?? 0);
	};

	const heal = new RegExp(
		`(?:recupera|regains?)[^.]{0,90}?${DICE}([^.]{0,60})`,
		"i",
	).exec(text);
	const healsDice =
		heal && !/recupera[^.]*metade|dano necrótico/i.test(heal[0]);
	if (heal && healsDice) {
		const casting = character[character.spellAbility as WeaponAbility];
		const adds = /modificador|modifier/i.test(heal[4]);
		plan.heal = formulaOf(
			heal,
			growth("cura|healing"),
			adds && typeof casting === "number" ? abilityModifier(casting) : 0,
		);
		return plan;
	}
	const damage =
		new RegExp(
			`${DICE}\\s*(?:pontos )?(?:de )?(?:dano|[a-z]+ damage)`,
			"i",
		).exec(text) ?? new RegExp(`dano[^.]{0,30}? ${DICE}`, "i").exec(text);
	const formula = formulaOf(damage, growth("dano|damage"));
	if (formula)
		plan.damage = {
			formula,
			onSuccess:
				/metade d[oe] dano|metade desse dano|half (?:as much|the) /i.test(text)
					? "half"
					: "none",
		};
	return plan;
}

/** Tamanho da área em casas, na escala da cena. */
export function areaCells(
	meters: number,
	scale: { gridScaleDistance?: number | null; gridScaleUnit?: string | null },
): number {
	const perCell = scale.gridScaleDistance || 1.5;
	const cell = scale.gridScaleUnit === "ft" ? perCell * 0.3 : perCell;
	return Math.max(1, Math.round(meters / cell));
}

/** A magia ainda tem algo para resolver na mesa? */
export function planHasNext(plan: SpellPlan): boolean {
	return Boolean(
		plan.area || plan.save || plan.damage || plan.heal || plan.attack,
	);
}
