/**
 * Quem tem direção própria. A chave vem do seed em que a magia nasceu
 * (sistema, migração e posição no arquivo) e não muda quando o nome é
 * retraduzido. Ver docs/vtt/SPELL-COVERAGE.md.
 */
export const SPELL_DIRECTION_IDS = [
	"fireball",
	"magic-missile",
	"lightning-bolt",
	"cone-of-cold",
	"cure-wounds",
	"mass-cure",
	"misty-step",
	"shield",
] as const;
export type SpellDirectionId = (typeof SPELL_DIRECTION_IDS)[number];

export const SPELL_DIRECTIONS: Readonly<Record<string, SpellDirectionId>> = {
	"dnd5e.0013-119": "fireball",
	"tormenta20.0014-025": "fireball",
	"pathfinder.0015-390": "fireball",
	"dnd35.0022-002": "fireball",
	"dnd5e.0013-190": "magic-missile",
	"tormenta20.0014-165": "magic-missile",
	"pathfinder.0015-251": "magic-missile",
	"dnd35.0022-001": "magic-missile",
	"dnd5e.0013-181": "lightning-bolt",
	"tormenta20.0014-151": "lightning-bolt",
	"pathfinder.0015-402": "lightning-bolt",
	"dnd35.0022-017": "lightning-bolt",
	"dnd5e.0013-051": "cone-of-cold",
	"pathfinder.0015-488": "cone-of-cold",
	"dnd5e.0013-070": "cure-wounds",
	"tormenta20.0014-058": "cure-wounds",
	"dnd35.0022-003": "cure-wounds",
	"dnd35.0022-009": "cure-wounds",
	"dnd35.0022-030": "cure-wounds",
	"dnd5e.0013-195": "mass-cure",
	"dnd5e.0013-209": "misty-step",
	"dnd5e.0013-261": "shield",
	"pathfinder.0015-019": "shield",
	"dnd35.0022-011": "shield",
};

/**
 * Quantos dardos a própria descrição da magia informa. Pathfinder depende das
 * ações gastas e D&D 3.5 do nível do conjurador, que a mesa não pergunta:
 * nesses sai um por alvo.
 */
export const SPELL_PROJECTILES: Readonly<
	Record<string, { base: number; level: number; perSlotAbove: number }>
> = {
	"dnd5e.0013-190": { base: 3, level: 1, perSlotAbove: 1 },
	"tormenta20.0014-165": { base: 2, level: 1, perSlotAbove: 0 },
};
