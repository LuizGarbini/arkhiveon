import type { Character } from "@/lib/store/types";
import {
	calculateAbilityModifier,
	calculateProficiencyBonus,
} from "./modifier-engine";
import { hasSpellSlots, spellSlotsOf } from "./spell-slots";

/** XP total para cada nível no D&D 5e (livro do jogador). */
const DND_XP = [
	0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000,
	120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000,
];

const usesDndXp = (system: string) => system.startsWith("dnd");

/**
 * Nível que este XP alcança, se for maior que o da ficha. Só no D&D, onde a
 * tabela é conhecida. Nada muda sozinho: serve para avisar.
 */
export function levelReachedByXp(
	character: Pick<Character, "system" | "level">,
	xp: number,
): number | null {
	if (!usesDndXp(character.system)) return null;
	const reached = DND_XP.filter((needed) => xp >= needed).length;
	return reached > (character.level || 1) ? reached : null;
}

/** Marca a ficha para conferência quando o nível sobe; tira a marca se desce. */
export function withLevelReview(
	existing: Pick<Character, "level" | "levelReview">,
	changes: Partial<Character>,
): Partial<Character> {
	if (typeof changes.level !== "number" || "levelReview" in changes)
		return changes;
	const from = existing.levelReview?.from ?? (existing.level || 1);
	if (changes.level > from)
		return { ...changes, levelReview: { from, to: changes.level } };
	return existing.levelReview ? { ...changes, levelReview: null } : changes;
}

/** O que costuma mudar com o nível, com o valor que está na ficha hoje. */
export function levelReviewItems(
	character: Character,
	review: { from: number; to: number },
): { label: string; now: string }[] {
	const dnd = usesDndXp(character.system);
	// Com duas classes ("2d8+1d6") a ficha não diz qual delas subiu.
	const die = dnd
		? Number(/^\d*d(\d+)$/i.exec(character.hitDice?.trim() ?? "")?.[1])
		: 0;
	const gained = review.to - review.from;
	const constitution = calculateAbilityModifier(character.constitution || 10);
	const average = gained * Math.max(1, die / 2 + 1 + constitution);
	const items = [
		{
			label: "PV máximo",
			now: `está em ${character.healthMax}${
				die && gained > 0
					? `; ${gained === 1 ? "este nível soma" : `estes ${gained} níveis somam`} ${average} pela média do d${die}, já com Constituição`
					: ""
			}`,
		},
	];
	if (character.hitDice?.trim())
		items.push({
			label: "Dados de vida",
			now: `estão em ${character.hitDice}${
				die && character.hitDice.trim().toLowerCase() !== `${review.to}d${die}`
					? `; no nível ${review.to} são ${review.to}d${die}`
					: ""
			}`,
		});
	const slots = spellSlotsOf(character);
	if (hasSpellSlots(slots)) {
		const levels = Object.entries(slots.slots).map(
			([level, { total }]) => `${total} de ${level}º`,
		);
		if (slots.pact)
			levels.push(`${slots.pact.total} de Pacto (${slots.pact.level}º)`);
		items.push({
			label: "Espaços de magia",
			now: `estão em ${levels.join(", ")}`,
		});
	}
	if (
		dnd &&
		character.proficiencyBonus &&
		character.proficiencyBonus !== calculateProficiencyBonus(review.to)
	)
		items.push({
			label: "Bônus de proficiência",
			now: `está em +${character.proficiencyBonus}; no nível ${review.to} é +${calculateProficiencyBonus(review.to)}`,
		});
	items.push({
		label: "Novidades da classe:",
		now: "habilidades, talentos e magias do novo nível",
	});
	return items;
}
