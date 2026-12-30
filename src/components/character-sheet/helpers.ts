import {
	characterAttributeScore,
	ORDEM_ATTRIBUTE_DEFAULT,
} from "@/core/rules/ability-scores";
import { isDeepEqual } from "@/lib/deep-equal";
import { characterDefaults } from "@/lib/store";
import {
	type CustomField,
	SYSTEM_CONFIG,
	type SystemConfig,
} from "@/lib/systems";
import {
	type BuildCharacterFormDefaultsOptions,
	type CharacterFormValues,
	CREATION_EMPTY_NUMERIC_KEYS,
	CUSTOM_NUMBER_CONSTRAINTS,
	type SanitizeCharacterFormOptions,
	STANDARD_CHARACTER_ATTRIBUTE_KEYS,
} from "./types";

export function getAttributeConstraints(config: SystemConfig) {
	if (config.value === "ordem") {
		return { min: 0, max: 5, placeholder: String(ORDEM_ATTRIBUTE_DEFAULT) };
	}
	const isPercentile = config.value === "coc";
	return {
		min: 1,
		max: isPercentile ? 99 : 30,
		placeholder: "10",
	};
}

export function getCustomFieldPlaceholder(field: CustomField) {
	const constraints = CUSTOM_NUMBER_CONSTRAINTS[field.key];
	if (constraints?.placeholder) return constraints.placeholder;
	if (field.hint) return field.hint;
	if (field.type === "number") return "0";
	if (field.type === "textarea")
		return `Descreva ${field.label.toLowerCase()}...`;
	return `Ex: ${field.label}`;
}

/** Deslocamento padrão de um agente, em metros. */
const ORDEM_SPEED = 9;

export function ensureSystemAttributeDefaults(
	values: CharacterFormValues,
): CharacterFormValues {
	const config = SYSTEM_CONFIG[values.system] ?? SYSTEM_CONFIG.generic;
	const systemAttributes = { ...(values.systemAttributes ?? {}) };

	if (values.system === "ordem") {
		for (const attr of config.attributes) {
			if (attr.key === "strength") continue;
			systemAttributes[attr.key] = characterAttributeScore(values, attr.key);
		}
		return {
			...values,
			strength: characterAttributeScore(values, "strength"),
			systemAttributes,
		};
	}

	for (const attr of config.attributes) {
		if (
			STANDARD_CHARACTER_ATTRIBUTE_KEYS.includes(
				attr.key as (typeof STANDARD_CHARACTER_ATTRIBUTE_KEYS)[number],
			)
		) {
			continue;
		}
		const current = systemAttributes[attr.key];
		if (
			current == null ||
			(typeof current === "number" && Number.isNaN(current))
		) {
			systemAttributes[attr.key] = 10;
		}
	}

	return { ...values, systemAttributes };
}

export function buildCharacterFormDefaults(
	overrides?: Partial<CharacterFormValues>,
	options?: BuildCharacterFormDefaultsOptions,
): CharacterFormValues {
	const base = { ...characterDefaults, ...overrides };

	if (options?.forCreation) {
		const empty = { ...base } as CharacterFormValues;
		for (const key of CREATION_EMPTY_NUMERIC_KEYS) {
			(empty as Record<string, unknown>)[key] = Number.NaN;
		}
		empty.deathSaves = {
			successes: Number.NaN,
			failures: Number.NaN,
		};
		empty.systemAttributes = {};
		return empty;
	}

	return ensureSystemAttributeDefaults(base);
}

export function sanitizeCharacterFormValues(
	values: CharacterFormValues,
	options?: SanitizeCharacterFormOptions,
): CharacterFormValues {
	const numericKeys: Array<keyof CharacterFormValues> = [
		"level",
		"xp",
		"strength",
		"dexterity",
		"constitution",
		"intelligence",
		"wisdom",
		"charisma",
		"power",
		"size",
		"education",
		"sanity",
		"sanityMax",
		"health",
		"healthMax",
		"tempHealth",
		"armorClass",
		"initiative",
		"speed",
		"proficiencyBonus",
		"spellSaveDc",
		"spellAttackBonus",
	];
	const sanitized = { ...values };
	const isOrdem = values.system === "ordem";
	if (isOrdem && Number.isNaN(sanitized.strength)) {
		sanitized.strength = ORDEM_ATTRIBUTE_DEFAULT;
	}
	if (isOrdem && !Number.isFinite(sanitized.speed)) {
		sanitized.speed = ORDEM_SPEED;
	}
	if (isOrdem && !(sanitized.level >= 1)) sanitized.level = 1;
	if (typeof sanitized.characterName === "string") {
		sanitized.characterName = sanitized.characterName.trim();
	}
	for (const key of numericKeys) {
		const value = sanitized[key];
		if (
			value === undefined ||
			(typeof value === "number" && Number.isNaN(value))
		) {
			(sanitized as Record<string, unknown>)[key] = options?.emptyToZero
				? 0
				: (characterDefaults[key as keyof typeof characterDefaults] ?? 0);
		}
	}

	// Visão (normal e no escuro) é opcional: vazio, zero, negativo ou lixo = "sem
	// visão definida". Limitada a um valor que caiba num mapa.
	for (const key of ["visionDistance", "darkvisionDistance"] as const) {
		const vision = sanitized[key];
		if (typeof vision !== "number" || !Number.isFinite(vision) || vision <= 0) {
			delete sanitized[key];
		} else {
			sanitized[key] = Math.min(1000, Math.round(vision * 10) / 10);
		}
	}

	const deathSaves = { ...sanitized.deathSaves };
	if (Number.isNaN(deathSaves.successes)) {
		deathSaves.successes = options?.emptyToZero
			? 0
			: characterDefaults.deathSaves.successes;
	}
	if (Number.isNaN(deathSaves.failures)) {
		deathSaves.failures = options?.emptyToZero
			? 0
			: characterDefaults.deathSaves.failures;
	}
	sanitized.deathSaves = deathSaves;

	if (sanitized.systemAttributes) {
		const nextAttributes = { ...sanitized.systemAttributes };
		for (const [key, value] of Object.entries(nextAttributes)) {
			if (typeof value === "number" && Number.isNaN(value)) {
				nextAttributes[key] = isOrdem ? ORDEM_ATTRIBUTE_DEFAULT : 0;
			}
		}
		sanitized.systemAttributes = nextAttributes;
	}

	return sanitized;
}

const isFilledNumber = (value: unknown): value is number =>
	typeof value === "number" && Number.isFinite(value);

/**
 * HP pair to store when a sheet is saved (bug 05). The creation wizard turned
 * every empty number into 0, so a sheet saved with only "HP Máximo" filled
 * started at 0/12, one saved with the HP fields empty at 0/0 (the field shows
 * "0" while empty), and the token placed from it copied that. Now:
 * - a typed value is always kept;
 * - an empty current HP starts at the max (full HP);
 * - an empty max uses the typed current HP, or the default max when both are
 *   empty, so a new sheet never stores max HP 0;
 * - a sheet that never had a max (0/0) starts at full HP once it gets one.
 */
export function resolveSheetHealth(
	values: { health?: number; healthMax?: number },
	previous?: { health: number; healthMax: number },
): { health: number; healthMax: number } {
	const typedMax = isFilledNumber(values.healthMax)
		? values.healthMax
		: undefined;
	const typedHealth = isFilledNumber(values.health) ? values.health : undefined;
	const healthMax =
		typedMax ??
		(typedHealth !== undefined && typedHealth > 0
			? typedHealth
			: characterDefaults.healthMax);
	let health = typedHealth ?? healthMax;
	if (
		previous &&
		previous.healthMax <= 0 &&
		previous.health <= 0 &&
		health === 0 &&
		healthMax > 0
	) {
		health = healthMax;
	}
	return { health, healthMax };
}

/**
 * Só os campos que o formulário mudou em relação à ficha que ele abriu
 * (`baseline` = defaultValues do react-hook-form). Compara o valor do campo
 * inteiro (arrays/objetos como `inventoryList` e `deathSaves` entram inteiros
 * só se algo neles mudou). Também pega mudanças feitas por `setValue` sem
 * `shouldDirty`, que o `dirtyFields` deixaria passar. Campo apagado no
 * formulário vira chave com `undefined` explícito: a chave sai do `data`.
 * Assim uma cópia desatualizada não regrava campos que ninguém tocou.
 */
export function pickChangedFormValues(
	values: CharacterFormValues,
	baseline: CharacterFormValues,
): Partial<CharacterFormValues> {
	const changed: Record<string, unknown> = {};
	const current = values as Record<string, unknown>;
	const before = baseline as Record<string, unknown>;
	const keys = new Set([...Object.keys(current), ...Object.keys(before)]);
	for (const key of keys) {
		if (!isDeepEqual(current[key], before[key])) changed[key] = current[key];
	}
	return changed as Partial<CharacterFormValues>;
}

/**
 * Patch salvo pelo "Editar módulo" da ficha: as mudanças do formulário e,
 * só se PV/PV máximo mudaram, o par de vida resolvido (bug 05).
 */
export function buildModuleSaveUpdate(
	changes: Partial<CharacterFormValues>,
	current: { health: number; healthMax: number },
): Partial<CharacterFormValues> {
	if (!("health" in changes) && !("healthMax" in changes)) return changes;
	return {
		...changes,
		...resolveSheetHealth(
			{
				health: "health" in changes ? changes.health : current.health,
				healthMax:
					"healthMax" in changes ? changes.healthMax : current.healthMax,
			},
			current,
		),
	};
}
