/**
 * Assistente da mesa — editar ficha existente (proposta de patch).
 * Só depende de `combat-core.ts` (puro, sem alias): roda em Deno (Edge
 * Function) e no Vite (cliente/testes).
 *
 * Regras:
 * - A IA só LÊ fichas da campanha atual (cliente do próprio usuário, RLS) e
 *   PROPÕE um patch estruturado. Nada é gravado aqui.
 * - O patch só mexe em campos que já existem no modelo da ficha: atributos
 *   numéricos (FOR…CAR, PV, CA, nível…) e itens do inventário
 *   (`inventoryList`, inclusive dados de arma/dano do D&D 5e).
 * - Tudo é saneado e limitado: campos fora da allowlist são descartados.
 * - Multiclasse, troca de classe e outras campanhas ficam fora.
 */

import {
	type CoreEntry,
	type CoreItem,
	computeCombatCore,
	formatModifier,
	formatStatPart,
	type StatPart,
} from "./combat-core.ts";

export const CHARACTER_PATCH_TOOL = "propose_character_patch" as const;
export const CHARACTER_CREATE_TOOL = "propose_character_create" as const;
export const READ_CHARACTER_TOOL = "read_character" as const;

export const CHARACTER_SKILL_KEYS = [
	"acrobatics",
	"animalHandling",
	"arcana",
	"athletics",
	"performance",
	"deception",
	"history",
	"intimidation",
	"insight",
	"investigation",
	"medicine",
	"nature",
	"perception",
	"persuasion",
	"sleightOfHand",
	"religion",
	"stealth",
	"survival",
] as const;
export type CharacterSkillKey = (typeof CHARACTER_SKILL_KEYS)[number];

/** Campos numéricos editáveis, com faixa permitida. */
export const CHARACTER_NUMERIC_FIELDS = {
	strength: { label: "FOR", min: 1, max: 30 },
	dexterity: { label: "DES", min: 1, max: 30 },
	constitution: { label: "CON", min: 1, max: 30 },
	intelligence: { label: "INT", min: 1, max: 30 },
	wisdom: { label: "SAB", min: 1, max: 30 },
	charisma: { label: "CAR", min: 1, max: 30 },
	level: { label: "Nível", min: 1, max: 20 },
	xp: { label: "XP", min: 0, max: 1_000_000 },
	health: { label: "PV", min: 0, max: 9999 },
	healthMax: { label: "PV máx.", min: 0, max: 9999 },
	tempHealth: { label: "PV temp.", min: 0, max: 9999 },
	armorClass: { label: "CA", min: 0, max: 50 },
	initiative: { label: "Iniciativa", min: -10, max: 30 },
	speed: { label: "Deslocamento", min: 0, max: 500 },
	proficiencyBonus: { label: "Proficiência", min: 0, max: 10 },
} as const;

export type CharacterNumericField = keyof typeof CHARACTER_NUMERIC_FIELDS;

export const CHARACTER_NUMERIC_FIELD_KEYS = Object.keys(
	CHARACTER_NUMERIC_FIELDS,
) as CharacterNumericField[];

export const PATCH_DAMAGE_TYPES = [
	"slashing",
	"piercing",
	"bludgeoning",
	"acid",
	"cold",
	"fire",
	"force",
	"lightning",
	"necrotic",
	"poison",
	"psychic",
	"radiant",
	"thunder",
] as const;
export type PatchDamageType = (typeof PATCH_DAMAGE_TYPES)[number];

const ITEM_LOCATIONS = ["equipped", "backpack", "mount_stash"] as const;
const ITEM_CATEGORIES = [
	"weapon",
	"armor",
	"potion",
	"gear",
	"treasure",
	"custom",
] as const;
const WEAPON_ABILITIES = [
	"strength",
	"dexterity",
	"constitution",
	"intelligence",
	"wisdom",
	"charisma",
] as const;

export type PatchItemLocation = (typeof ITEM_LOCATIONS)[number];
export type PatchItemCategory = (typeof ITEM_CATEGORIES)[number];

export const PATCH_LIMITS = {
	name: 80,
	label: 60,
	description: 600,
	summary: 300,
	itemsPerList: 10,
	extraDamage: 4,
	rosterSize: 40,
	inventoryRead: 40,
} as const;

export interface PatchWeaponExtraDamage {
	label: string;
	amount: string;
	type: PatchDamageType;
}

export interface PatchWeaponStats {
	damageDice: string;
	damageType: PatchDamageType;
	ability: (typeof WEAPON_ABILITIES)[number];
	magicBonus?: number;
	proficient?: boolean;
	extraDamage?: PatchWeaponExtraDamage[];
}

export interface PatchNewItem {
	name: string;
	quantity: number;
	location: PatchItemLocation;
	category: PatchItemCategory;
	weightLbs?: number;
	description?: string;
	weapon?: PatchWeaponStats;
}

export interface PatchItemUpdate {
	itemId: string;
	name?: string;
	quantity?: number;
	location?: PatchItemLocation;
	category?: PatchItemCategory;
	description?: string;
	weapon?: PatchWeaponStats;
}

export interface IaMesaCharacterPatchProposal {
	kind: "character_patch";
	characterId: string;
	characterName: string;
	summary: string;
	fields: Partial<Record<CharacterNumericField, number>>;
	addItems: PatchNewItem[];
	updateItems: PatchItemUpdate[];
	removeItemIds: string[];
}

export interface IaMesaCharacterCreateProposal {
	kind: "character_create";
	characterName: string;
	race: string;
	class: string;
	subclass: string;
	background: string;
	alignment: string;
	summary: string;
	fields: Partial<Record<CharacterNumericField, number>>;
	savingThrowProficiencies: Record<string, boolean>;
	skillProficiencies: Record<string, "proficient" | "expertise">;
	addItems: PatchNewItem[];
}

// ---------------------------------------------------------------------------
// Saneamento
// ---------------------------------------------------------------------------

function cleanText(value: unknown, max: number): string {
	if (typeof value !== "string") return "";
	const stripped = Array.from(value)
		.filter((ch) => {
			const code = ch.charCodeAt(0);
			return code >= 32 || code === 9 || code === 10;
		})
		.join("")
		.trim();
	return stripped.length > max ? `${stripped.slice(0, max - 1)}…` : stripped;
}

function toInt(value: unknown): number | null {
	const n =
		typeof value === "number"
			? value
			: typeof value === "string" && value.trim() !== ""
				? Number(value)
				: Number.NaN;
	return Number.isFinite(n) ? Math.round(n) : null;
}

function clampInt(value: unknown, min: number, max: number): number | null {
	const n = toInt(value);
	if (n === null) return null;
	return Math.min(max, Math.max(min, n));
}

function oneOf<T extends string>(
	list: readonly T[],
	value: unknown,
): T | undefined {
	return typeof value === "string" && (list as readonly string[]).includes(value)
		? (value as T)
		: undefined;
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export function isEntityId(value: unknown): value is string {
	return typeof value === "string" && ID_RE.test(value);
}

/** Dado de arma: "1d8", "2d6". */
const DICE_RE = /^([1-9]\d?)d(4|6|8|10|12|20|100)$/i;
/** Dano extra: "2", "1d6", "1d6+2". */
const AMOUNT_RE = /^(?:([1-9]\d?)d(4|6|8|10|12|20|100))?(?:\s*([+-]?\s*\d{1,2}))?$/i;

function cleanDice(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const v = value.trim().toLowerCase();
	return DICE_RE.test(v) ? v : null;
}

function cleanAmount(value: unknown): string | null {
	const v =
		typeof value === "number" ? String(Math.round(value)) : String(value ?? "");
	const t = v.trim().toLowerCase().replace(/\s+/g, "");
	if (!t || !AMOUNT_RE.test(t)) return null;
	return t;
}

function parseWeapon(raw: unknown): PatchWeaponStats | undefined {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
	const r = raw as Record<string, unknown>;
	const damageDice = cleanDice(r.damageDice);
	const damageType = oneOf(PATCH_DAMAGE_TYPES, r.damageType);
	if (!damageDice || !damageType) return undefined;
	const weapon: PatchWeaponStats = {
		damageDice,
		damageType,
		// "finesse" legado (Acuidade virou propriedade) → Destreza.
		ability:
			r.ability === "finesse"
				? "dexterity"
				: (oneOf(WEAPON_ABILITIES, r.ability) ?? "strength"),
	};
	const magic = clampInt(r.magicBonus, 0, 3);
	if (magic !== null && magic > 0) weapon.magicBonus = magic;
	if (typeof r.proficient === "boolean") weapon.proficient = r.proficient;
	if (Array.isArray(r.extraDamage)) {
		const extras: PatchWeaponExtraDamage[] = [];
		for (const e of r.extraDamage.slice(0, PATCH_LIMITS.extraDamage)) {
			if (!e || typeof e !== "object") continue;
			const er = e as Record<string, unknown>;
			const amount = cleanAmount(er.amount);
			const type = oneOf(PATCH_DAMAGE_TYPES, er.type);
			if (!amount || !type) continue;
			extras.push({
				label: cleanText(er.label, PATCH_LIMITS.label) || "Dano extra",
				amount,
				type,
			});
		}
		if (extras.length) weapon.extraDamage = extras;
	}
	return weapon;
}

function parseNewItem(raw: unknown): PatchNewItem | null {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const r = raw as Record<string, unknown>;
	const name = cleanText(r.name, PATCH_LIMITS.name);
	if (!name) return null;
	const weapon = parseWeapon(r.weapon);
	const item: PatchNewItem = {
		name,
		quantity: clampInt(r.quantity, 1, 9999) ?? 1,
		location: oneOf(ITEM_LOCATIONS, r.location) ?? "backpack",
		category:
			oneOf(ITEM_CATEGORIES, r.category) ?? (weapon ? "weapon" : "gear"),
	};
	const weight = typeof r.weightLbs === "number" ? r.weightLbs : null;
	if (weight !== null && Number.isFinite(weight) && weight >= 0)
		item.weightLbs = Math.min(9999, Math.round(weight * 100) / 100);
	const description = cleanText(r.description, PATCH_LIMITS.description);
	if (description) item.description = description;
	if (weapon) item.weapon = weapon;
	return item;
}

function parseItemUpdate(raw: unknown): PatchItemUpdate | null {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const r = raw as Record<string, unknown>;
	if (!isEntityId(r.itemId)) return null;
	const update: PatchItemUpdate = { itemId: r.itemId };
	const name = cleanText(r.name, PATCH_LIMITS.name);
	if (name) update.name = name;
	const quantity = clampInt(r.quantity, 0, 9999);
	if (quantity !== null) update.quantity = quantity;
	const location = oneOf(ITEM_LOCATIONS, r.location);
	if (location) update.location = location;
	const category = oneOf(ITEM_CATEGORIES, r.category);
	if (category) update.category = category;
	const description = cleanText(r.description, PATCH_LIMITS.description);
	if (description) update.description = description;
	const weapon = parseWeapon(r.weapon);
	if (weapon) update.weapon = weapon;
	return Object.keys(update).length > 1 ? update : null;
}

/** Contexto para validar o patch: ids que a leitura da campanha devolveu. */
export interface CharacterPatchScope {
	/** Fichas da campanha atual que o usuário enxerga (RLS). */
	characters: { id: string; name: string; itemIds?: string[] }[];
}

/**
 * Valida a chamada `propose_character_patch`. Descarta qualquer coisa fora da
 * allowlist; personagem fora da campanha ou item que não existe = proposta
 * inválida (null). Patch vazio = null.
 */
export function parseCharacterPatch(
	args: unknown,
	scope?: CharacterPatchScope,
): IaMesaCharacterPatchProposal | null {
	if (!args || typeof args !== "object" || Array.isArray(args)) return null;
	const raw = args as Record<string, unknown>;
	if (!isEntityId(raw.characterId)) return null;
	const target = scope?.characters.find((c) => c.id === raw.characterId);
	if (scope && !target) return null;

	const fields: Partial<Record<CharacterNumericField, number>> = {};
	const rawFields =
		raw.fields && typeof raw.fields === "object" && !Array.isArray(raw.fields)
			? (raw.fields as Record<string, unknown>)
			: {};
	for (const key of CHARACTER_NUMERIC_FIELD_KEYS) {
		if (!(key in rawFields)) continue;
		const spec = CHARACTER_NUMERIC_FIELDS[key];
		const v = clampInt(rawFields[key], spec.min, spec.max);
		if (v !== null) fields[key] = v;
	}

	const list = (value: unknown) =>
		Array.isArray(value) ? value.slice(0, PATCH_LIMITS.itemsPerList) : [];
	const addItems = list(raw.addItems)
		.map(parseNewItem)
		.filter((i): i is PatchNewItem => !!i);
	const updateItems = list(raw.updateItems)
		.map(parseItemUpdate)
		.filter((i): i is PatchItemUpdate => !!i);
	const removeItemIds = Array.from(
		new Set(list(raw.removeItemIds).filter(isEntityId)),
	);

	const knownItems = target?.itemIds;
	if (knownItems) {
		const known = new Set(knownItems);
		if (
			updateItems.some((u) => !known.has(u.itemId)) ||
			removeItemIds.some((id) => !known.has(id))
		)
			return null;
	}
	// Não atualiza e remove o mesmo item.
	const removing = new Set(removeItemIds);
	const updates = updateItems.filter((u) => !removing.has(u.itemId));

	if (
		Object.keys(fields).length === 0 &&
		addItems.length === 0 &&
		updates.length === 0 &&
		removeItemIds.length === 0
	)
		return null;

	return {
		kind: "character_patch",
		characterId: raw.characterId,
		characterName:
			target?.name ||
			cleanText(raw.characterName, PATCH_LIMITS.name) ||
			"Personagem",
		summary: cleanText(raw.summary, PATCH_LIMITS.summary),
		fields,
		addItems,
		updateItems: updates,
		removeItemIds,
	};
}

/**
 * Valida a chamada `propose_character_create` (criar ficha nova, ex.: a partir
 * de uma imagem enviada). Saneia campos, faixas e itens.
 */
export function parseCharacterCreate(
	args: unknown,
): IaMesaCharacterCreateProposal | null {
	if (!args || typeof args !== "object" || Array.isArray(args)) return null;
	const raw = args as Record<string, unknown>;
	const characterName = cleanText(
		raw.characterName ?? raw.name,
		PATCH_LIMITS.name,
	);
	if (!characterName) return null;

	const fields: Partial<Record<CharacterNumericField, number>> = {};
	const rawFields =
		raw.fields && typeof raw.fields === "object" && !Array.isArray(raw.fields)
			? (raw.fields as Record<string, unknown>)
			: {};
	for (const key of CHARACTER_NUMERIC_FIELD_KEYS) {
		const candidate = key in rawFields ? rawFields[key] : raw[key];
		if (candidate === undefined) continue;
		const spec = CHARACTER_NUMERIC_FIELDS[key];
		const v = clampInt(candidate, spec.min, spec.max);
		if (v !== null) fields[key] = v;
	}

	const savingThrowProficiencies: Record<string, boolean> = {};
	const rawSaves = raw.savingThrowProficiencies ?? raw.savingThrows;
	if (Array.isArray(rawSaves)) {
		for (const entry of rawSaves) {
			const ability = oneOf(WEAPON_ABILITIES, entry);
			if (ability) savingThrowProficiencies[ability] = true;
		}
	} else if (rawSaves && typeof rawSaves === "object") {
		const record = rawSaves as Record<string, unknown>;
		for (const ability of WEAPON_ABILITIES) {
			if (record[ability] === true) savingThrowProficiencies[ability] = true;
		}
	}

	const skillProficiencies: Record<string, "proficient" | "expertise"> = {};
	const rawSkills = raw.skillProficiencies ?? raw.skills;
	if (Array.isArray(rawSkills)) {
		for (const entry of rawSkills) {
			const skill = oneOf(CHARACTER_SKILL_KEYS, entry);
			if (skill) skillProficiencies[skill] = "proficient";
		}
	} else if (rawSkills && typeof rawSkills === "object") {
		const record = rawSkills as Record<string, unknown>;
		for (const skill of CHARACTER_SKILL_KEYS) {
			const val = record[skill];
			if (val === "proficient" || val === true) {
				skillProficiencies[skill] = "proficient";
			} else if (val === "expertise") {
				skillProficiencies[skill] = "expertise";
			}
		}
	}

	const rawItems = Array.isArray(raw.addItems)
		? raw.addItems
		: Array.isArray(raw.items)
			? raw.items
			: [];
	const addItems = rawItems
		.slice(0, PATCH_LIMITS.itemsPerList)
		.map(parseNewItem)
		.filter((i): i is PatchNewItem => !!i);

	return {
		kind: "character_create",
		characterName,
		race: cleanText(raw.race, PATCH_LIMITS.label),
		class: cleanText(raw.class, PATCH_LIMITS.label),
		subclass: cleanText(raw.subclass, PATCH_LIMITS.label),
		background: cleanText(raw.background, PATCH_LIMITS.label),
		alignment: cleanText(raw.alignment, PATCH_LIMITS.label),
		summary: cleanText(raw.summary, PATCH_LIMITS.summary),
		fields,
		savingThrowProficiencies,
		skillProficiencies,
		addItems,
	};
}

// ---------------------------------------------------------------------------
// Leitura (o que a IA enxerga da ficha)
// ---------------------------------------------------------------------------

export interface CharacterRow {
	id: string;
	name?: unknown;
	system?: unknown;
	data?: unknown;
}

export interface CharacterRosterEntry {
	id: string;
	name: string;
	class: string;
	level: number | null;
}

function dataOf(row: CharacterRow): Record<string, unknown> {
	return row.data && typeof row.data === "object" && !Array.isArray(row.data)
		? (row.data as Record<string, unknown>)
		: {};
}

export function rowName(row: CharacterRow): string {
	const data = dataOf(row);
	return (
		cleanText(data.characterName, PATCH_LIMITS.name) ||
		cleanText(row.name, PATCH_LIMITS.name) ||
		"Sem nome"
	);
}

export function rowItemIds(row: CharacterRow): string[] {
	const inv = dataOf(row).inventoryList;
	return Array.isArray(inv)
		? inv
				.map((i) => (i as { id?: unknown })?.id)
				.filter(isEntityId)
		: [];
}

export function toRoster(rows: CharacterRow[]): CharacterRosterEntry[] {
	return rows
		.filter((r) => isEntityId(r.id))
		.slice(0, PATCH_LIMITS.rosterSize)
		.map((row) => {
			const data = dataOf(row);
			return {
				id: row.id,
				name: rowName(row),
				class: cleanText(data.class, PATCH_LIMITS.label),
				level: toInt(data.level),
			};
		});
}

// ---------------------------------------------------------------------------
// Itens vinculados: CA, iniciativa e deslocamento com o que está equipado.
// A conta é a mesma da ficha (`combat-core.ts`); aqui só se saneia o JSON.
// ---------------------------------------------------------------------------

/** Teto de ids no `.in()` de itens: 40 fichas × itens equipados é bem menos. */
export const EQUIPPED_ITEM_IDS_MAX = 200;

const ITEM_SLOT_VALUES = [
	"head",
	"earring",
	"neck",
	"cloak",
	"bracers",
	"hands",
	"bracelet",
	"belt",
	"ring",
	"weapon",
	"shield",
	"armor",
	"feet",
] as const;
const EQUIP_SLOT_VALUES = [
	"head",
	"earring",
	"neck",
	"cloak",
	"bracers",
	"hands",
	"bracelet",
	"belt",
	"ring1",
	"ring2",
	"ring3",
	"ring4",
	"mainHand",
	"offHand",
	"armor",
	"feet",
] as const;
const DEX_MODES = ["full", "max2", "none"] as const;
const ARMOR_CATEGORIES = ["light", "medium", "heavy", "shield"] as const;
const BONUS_TARGETS = [
	"attack",
	"damage",
	"ac",
	"initiative",
	"saves",
	"speed",
	"spellSaveDc",
	"spellAttack",
] as const;
const ABILITY_BONUS_MODES = ["add", "set"] as const;

function recordOf(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

/** Entradas do inventário só com o que a conta de CA/iniciativa lê. */
function combatEntriesOf(row: CharacterRow): CoreEntry[] {
	const inv = dataOf(row).inventoryList;
	if (!Array.isArray(inv)) return [];
	return inv.flatMap((raw) => {
		const e = recordOf(raw);
		if (!e) return [];
		const slot = oneOf(EQUIP_SLOT_VALUES, e.slot);
		return [
			{
				location: typeof e.location === "string" ? e.location : undefined,
				isAttuned: e.isAttuned === true,
				...(slot ? { slot } : {}),
				...(isEntityId(e.campaignItemId)
					? { campaignItemId: e.campaignItemId }
					: {}),
			},
		];
	});
}

/**
 * Ids de Item vinculados a entradas No Corpo das fichas carregadas, sem
 * repetir. Vão num único `.in("id", …)` em `items`, com o JWT de quem chama.
 */
export function equippedItemIds(
	rows: readonly CharacterRow[],
	isItemId: (value: unknown) => value is string = isEntityId,
): string[] {
	const ids = new Set<string>();
	for (const row of rows) {
		for (const e of combatEntriesOf(row)) {
			if (e.location !== "equipped" || !isItemId(e.campaignItemId)) continue;
			ids.add(e.campaignItemId);
			if (ids.size >= EQUIPPED_ITEM_IDS_MAX) return [...ids];
		}
	}
	return [...ids];
}

function finiteNumber(value: unknown): number | null {
	const n = typeof value === "number" ? value : Number.NaN;
	return Number.isFinite(n) ? n : null;
}

/** Linha de `items` (`id, name, data`) no formato que a conta lê. */
function combatItemFromRow(raw: unknown): [string, CoreItem] | null {
	const row = recordOf(raw);
	if (!row || !isEntityId(row.id)) return null;
	const data = recordOf(row.data) ?? {};
	const item: CoreItem = {
		name:
			cleanText(data.name, PATCH_LIMITS.name) ||
			cleanText(row.name, PATCH_LIMITS.name) ||
			"Item",
		requiresAttunement: data.requiresAttunement === true,
	};
	if (typeof data.type === "string") item.type = data.type.slice(0, 60);
	const slot = oneOf(ITEM_SLOT_VALUES, data.slot);
	if (slot) item.slot = slot;
	const armor = recordOf(data.armor);
	const baseAc = finiteNumber(armor?.baseAc);
	const dexMode = oneOf(DEX_MODES, armor?.dexMode);
	const armorCategory = oneOf(ARMOR_CATEGORIES, armor?.armorCategory);
	if (baseAc !== null && dexMode && armorCategory)
		item.armor = { baseAc, dexMode, armorCategory };
	const weapon = recordOf(data.weapon);
	if (weapon && Array.isArray(weapon.properties))
		item.weapon = {
			properties: weapon.properties.filter(
				(p): p is string => typeof p === "string",
			),
		};
	if (Array.isArray(data.bonuses))
		item.bonuses = data.bonuses.flatMap((b) => {
			const r = recordOf(b);
			const target = oneOf(BONUS_TARGETS, r?.target);
			const value = finiteNumber(r?.value);
			if (!r || !target || value === null) return [];
			return [
				{
					target,
					value,
					...(r.application === "equipped" || r.application === "situational"
						? { application: r.application }
						: {}),
					...(typeof r.origin === "string" ? { origin: r.origin } : {}),
					...(typeof r.when === "string" ? { when: r.when } : {}),
				},
			];
		});
	if (Array.isArray(data.abilityBonuses))
		item.abilityBonuses = data.abilityBonuses.flatMap((b) => {
			const r = recordOf(b);
			const ability = oneOf(WEAPON_ABILITIES, r?.ability);
			const mode = oneOf(ABILITY_BONUS_MODES, r?.mode);
			const value = finiteNumber(r?.value);
			if (!ability || !mode || value === null) return [];
			return [{ ability, mode, value }];
		});
	return [row.id, item];
}

/**
 * Mapa id → Item a partir das linhas que o RLS deixou quem pergunta ler.
 * Item fora do mapa (não visível, apagado) não soma nada.
 */
export function combatItemsFromRows(rows: unknown): Map<string, CoreItem> {
	const map = new Map<string, CoreItem>();
	if (!Array.isArray(rows)) return map;
	for (const raw of rows) {
		const parsed = combatItemFromRow(raw);
		if (parsed) map.set(parsed[0], parsed[1]);
	}
	return map;
}

function describeParts(parts: readonly StatPart[]): string {
	return parts.map(formatStatPart).join(", ");
}

/**
 * CA, iniciativa e deslocamento com os itens equipados (mesma conta da
 * ficha). `null` quando nenhum item muda esses números.
 */
export function summarizeEffectiveCombat(
	row: CharacterRow,
	itemsById: ReadonlyMap<string, CoreItem>,
): Record<string, unknown> | null {
	const data = dataOf(row);
	const core = computeCombatCore(
		{ ...data, system: row.system ?? data.system },
		combatEntriesOf(row),
		itemsById,
	);
	const { ac, initiative, speed } = core;
	if (
		ac.source === "manual" &&
		initiative.source === "manual" &&
		speed.parts.length === 0
	)
		return null;
	const why: string[] = [];
	if (ac.source === "items") why.push(`CA: ${describeParts(ac.parts)}`);
	if (initiative.source === "items")
		why.push(`Iniciativa: ${describeParts(initiative.parts)}`);
	if (speed.parts.length > 0)
		why.push(
			`Deslocamento: ${speed.base} da ficha, ${speed.parts
				.map((p) => `${p.label} ${formatModifier(p.value)}`)
				.join(", ")}`,
		);
	const notes = [...ac.notes, ...initiative.notes].slice(0, 6);
	return {
		armorClass: ac.total,
		initiative: initiative.total,
		speed: speed.total,
		why,
		...(notes.length > 0 ? { notes } : {}),
	};
}

/**
 * Ficha resumida (só campos editáveis + inventário) devolvida ao modelo.
 * `fields` é o valor salvo (base de qualquer patch). Com `itemsById`,
 * `effective` traz CA, iniciativa e deslocamento já com os itens equipados.
 */
export function summarizeCharacter(
	row: CharacterRow,
	itemsById?: ReadonlyMap<string, CoreItem>,
): Record<string, unknown> {
	const data = dataOf(row);
	const fields: Record<string, number> = {};
	for (const key of CHARACTER_NUMERIC_FIELD_KEYS) {
		const v = toInt(data[key]);
		if (v !== null) fields[key] = v;
	}
	const inv = Array.isArray(data.inventoryList) ? data.inventoryList : [];
	const inventory = inv.slice(0, PATCH_LIMITS.inventoryRead).flatMap((i) => {
		if (!i || typeof i !== "object") return [];
		const item = i as Record<string, unknown>;
		if (!isEntityId(item.id)) return [];
		const weapon = parseWeapon(item.weapon);
		return [
			{
				itemId: item.id,
				name: cleanText(item.name, PATCH_LIMITS.name),
				quantity: toInt(item.quantity) ?? 1,
				location: oneOf(ITEM_LOCATIONS, item.location) ?? "backpack",
				category: oneOf(ITEM_CATEGORIES, item.category) ?? "gear",
				...(weapon ? { weapon } : {}),
			},
		];
	});
	const effective = itemsById ? summarizeEffectiveCombat(row, itemsById) : null;
	return {
		characterId: row.id,
		name: rowName(row),
		system: cleanText(row.system ?? data.system, 20),
		class: cleanText(data.class, PATCH_LIMITS.label),
		race: cleanText(data.race, PATCH_LIMITS.label),
		fields,
		...(effective ? { effective } : {}),
		inventory,
	};
}

// ---------------------------------------------------------------------------
// Declarações das ferramentas de ficha (schema da allowlist).
// ---------------------------------------------------------------------------

const WEAPON_SCHEMA = {
	type: "OBJECT",
	description:
		"Dados de arma (D&D 5e). Só para itens da categoria weapon. Dano por dado base + atributo + bônus mágico + extras.",
	properties: {
		damageDice: { type: "STRING", description: 'Dado base, ex.: "1d8"' },
		damageType: { type: "STRING", enum: [...PATCH_DAMAGE_TYPES] },
		ability: { type: "STRING", enum: [...WEAPON_ABILITIES] },
		magicBonus: { type: "INTEGER", description: "0 a 3" },
		proficient: { type: "BOOLEAN" },
		extraDamage: {
			type: "ARRAY",
			items: {
				type: "OBJECT",
				properties: {
					label: { type: "STRING", description: "Origem, ex.: Runa de fogo" },
					amount: { type: "STRING", description: '"2", "1d6" ou "1d6+2"' },
					type: { type: "STRING", enum: [...PATCH_DAMAGE_TYPES] },
				},
				required: ["amount", "type"],
			},
		},
	},
	required: ["damageDice", "damageType"],
};

const ITEM_BASE_PROPS = {
	name: { type: "STRING" },
	quantity: { type: "INTEGER" },
	location: { type: "STRING", enum: [...ITEM_LOCATIONS] },
	category: { type: "STRING", enum: [...ITEM_CATEGORIES] },
	description: { type: "STRING" },
	weapon: WEAPON_SCHEMA,
};

export const CHARACTER_TOOL_DECLARATIONS = [
	{
		name: READ_CHARACTER_TOOL,
		description:
			"Lê a ficha atual de um personagem DESTA campanha (atributos, PV, CA, inventário com itemId e dados de arma). `fields` é o valor salvo na ficha (base de qualquer patch); `effective`, quando vem, é a CA, a iniciativa e o deslocamento já com os itens equipados. Use antes de propor alterações.",
		parameters: {
			type: "OBJECT",
			properties: {
				characterId: {
					type: "STRING",
					description: "id do personagem (da lista de personagens da campanha)",
				},
			},
			required: ["characterId"],
		},
	},
	{
		name: CHARACTER_PATCH_TOOL,
		description:
			"Propõe alterações numa ficha EXISTENTE desta campanha. Não salva nada: o usuário vê o diff, confirma e aplica. Só envie o que muda.",
		parameters: {
			type: "OBJECT",
			properties: {
				characterId: { type: "STRING" },
				summary: {
					type: "STRING",
					description: "Uma frase explicando a mudança",
				},
				fields: {
					type: "OBJECT",
					description: "Novos valores numéricos (só os que mudam)",
					properties: Object.fromEntries(
						CHARACTER_NUMERIC_FIELD_KEYS.map((k) => [
							k,
							{ type: "INTEGER", description: CHARACTER_NUMERIC_FIELDS[k].label },
						]),
					),
				},
				addItems: {
					type: "ARRAY",
					items: {
						type: "OBJECT",
						properties: ITEM_BASE_PROPS,
						required: ["name"],
					},
				},
				updateItems: {
					type: "ARRAY",
					items: {
						type: "OBJECT",
						properties: { itemId: { type: "STRING" }, ...ITEM_BASE_PROPS },
						required: ["itemId"],
					},
				},
				removeItemIds: { type: "ARRAY", items: { type: "STRING" } },
			},
			required: ["characterId"],
		},
	},
	{
		name: CHARACTER_CREATE_TOOL,
		description:
			"Propõe criar uma ficha de personagem NOVA nesta campanha (ex.: lendo uma imagem de ficha enviada ou a partir da descrição do usuário). Não salva nada: o usuário vê a proposta, confirma e aplica.",
		parameters: {
			type: "OBJECT",
			properties: {
				characterName: {
					type: "STRING",
					description: "Nome do personagem",
				},
				race: { type: "STRING", description: "Raça/ancestralidade" },
				class: { type: "STRING", description: "Classe (ex.: Guerreiro, Mago)" },
				subclass: { type: "STRING", description: "Subclasse, se houver" },
				background: { type: "STRING", description: "Antecedente" },
				alignment: { type: "STRING", description: "Tendência/alinhamento" },
				summary: {
					type: "STRING",
					description: "Resumo curto da ficha lida ou criada",
				},
				fields: {
					type: "OBJECT",
					description:
						"Atributos e valores numéricos lidos ou definidos (FOR, DES, CON, INT, SAB, CAR, nível, PV, CA, iniciativa, deslocamento, proficiência)",
					properties: Object.fromEntries(
						CHARACTER_NUMERIC_FIELD_KEYS.map((k) => [
							k,
							{ type: "INTEGER", description: CHARACTER_NUMERIC_FIELDS[k].label },
						]),
					),
				},
				savingThrowProficiencies: {
					type: "ARRAY",
					description: "Salvaguardas com proficiência",
					items: { type: "STRING", enum: [...WEAPON_ABILITIES] },
				},
				skillProficiencies: {
					type: "OBJECT",
					description: "Perícias com proficiência (proficient ou expertise)",
					properties: Object.fromEntries(
						CHARACTER_SKILL_KEYS.map((k) => [
							k,
							{ type: "STRING", enum: ["proficient", "expertise"] },
						]),
					),
				},
				addItems: {
					type: "ARRAY",
					description: "Itens e armas da ficha",
					items: {
						type: "OBJECT",
						properties: ITEM_BASE_PROPS,
						required: ["name"],
					},
				},
			},
			required: ["characterName"],
		},
	},
];
