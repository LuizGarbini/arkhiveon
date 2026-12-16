/**
 * Lê as magias dos seeds do banco e gera o catálogo de efeitos, a migração que
 * grava a chave estável e o relatório de cobertura.
 *
 *   npx tsx scripts/spell-fx-catalog.ts
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
	budgetScene,
	FX_LIMITS,
	type FxCost,
	fxPeak,
	MAX_CASTS,
} from "../src/lib/vtt/spell-fx/budget";
import {
	SPELL_DIRECTION_IDS,
	SPELL_DIRECTIONS,
} from "../src/lib/vtt/spell-fx/directions";
import { FAMILY_FX } from "../src/lib/vtt/spell-fx/families";
import { OWN_FX } from "../src/lib/vtt/spell-fx/own";
import {
	SPELL_FAMILIES,
	type SpellFamily,
	type SpellTone,
} from "../src/lib/vtt/spell-fx/types";

const root = fileURLToPath(new URL("..", import.meta.url));
const migrations = `${root}supabase/migrations/`;
/** Os seeds que sobram no fim das migrações: 0011 e 0012 foram substituídos. */
const SEEDS = ["0013", "0014", "0015", "0022", "0033"];
/** Renomeadas em 20261129173134. O nome é só um atalho para fichas antigas. */
const RENAMED: Record<string, string> = {
	"Espiga Mental (Mind Spike)": "Espinho Mental (Mind Spike)",
	"Sopro do Dragão (Dragon's Breath)": "Sopro de Dragão (Dragon's Breath)",
};
const SYSTEMS: Record<string, string> = {
	dnd5e: "D&D 5e",
	tormenta20: "Tormenta20",
	pathfinder: "Pathfinder 2e",
	dnd35: "D&D 3.5",
};

export type SeedSpell = {
	key: string;
	system: string;
	name: string;
	aliases: string[];
	level: number;
	school: string;
	range: string;
	duration: string;
	description: string;
	/** Posição entre linhas idênticas do mesmo seed. */
	twin: number;
	digest: string;
};

const text = "'((?:[^']|'')*)'";
const ROW = new RegExp(
	`\\(null,\\s*${text},\\s*${text},\\s*(\\d+),\\s*${Array(6).fill(text).join(",\\s*")},\\s*(?:true|false)\\)`,
	"g",
);

export function readSeeds(): SeedSpell[] {
	const files = readdirSync(migrations);
	const spells: SeedSpell[] = [];
	const twins = new Map<string, number>();
	for (const seed of SEEDS) {
		const file = files.find((name) => name.startsWith(`${seed}_`));
		if (!file) throw new Error(`Seed ${seed} não encontrado.`);
		const sql = readFileSync(migrations + file, "utf8");
		let position = 0;
		for (const match of sql.matchAll(ROW)) {
			position++;
			const [system, name, , school, , range, , duration, description] = match
				.slice(1)
				.map((value) => value.replaceAll("''", "'"));
			const level = Number(match[3]);
			const digest = createHash("md5").update(description).digest("hex");
			const identity = `${system}|${level}|${digest}`;
			const twin = (twins.get(identity) ?? 0) + 1;
			twins.set(identity, twin);
			spells.push({
				key: `${system}.${seed}-${String(position).padStart(3, "0")}`,
				system,
				name: RENAMED[name] ?? name,
				aliases: RENAMED[name] ? [name] : [],
				level,
				school,
				range,
				duration,
				description,
				twin,
				digest,
			});
		}
	}
	return spells;
}

const instant = (spell: SeedSpell) => /^(inst|0 inst)/i.test(spell.duration);
/** A abertura diz o que a magia faz. O resto são casos especiais. */
const opening = (spell: SeedSpell) => spell.description.slice(0, 260);

// Na dúvida a magia fica sem família e entra na pendência. A ordem importa.
const RULES: readonly [SpellFamily, (spell: SeedSpell) => boolean][] = [
	[
		"cone",
		(s) =>
			/\bcone (de|para|ou|à)\b/i.test(opening(s)) || /\bcone\b/i.test(s.range),
	],
	[
		"beam",
		(s) =>
			!/muralha|voa em linha/i.test(opening(s)) &&
			/\blinha (reta )?de \d|jorra em linha reta/i.test(opening(s)),
	],
	[
		"volley",
		(s) =>
			/(dois|duas|três|quatro|cinco) (dardos|raios|mísseis|setas|meteoros|esferas)/i.test(
				opening(s),
			),
	],
	[
		"teleport",
		(s) =>
			/(se|você|são instantaneamente) tele(trans)?port(a|adas|ar a)|transporta (você|os alvos|instantaneamente)/i.test(
				opening(s),
			),
	],
	[
		"heal",
		(s) =>
			/(recuper(a|am|e|ando|e 70)|restaur(a|ando)|cur(a|ando))\b[^.]{0,70}pontos? de vida/i.test(
				opening(s),
			),
	],
	[
		"burst",
		(s) =>
			instant(s) &&
			/explo(são|de|dem|dindo)|deton/i.test(opening(s)) &&
			/dano/i.test(s.description),
	],
	[
		"ward",
		(s) =>
			/(bônus|\+\d)[^.]{0,60}\b(CA|Defesa)\b|resistência a (todo|dano|\w+ \d)|(barreira|campo|película|escudo|armadura)[^.]{0,40}(prote|força)|fica(m)? (protegid|imune)/i.test(
				opening(s),
			),
	],
	[
		"field",
		(s) =>
			!instant(s) &&
			// Muralha não é um círculo no chão: fica pendente até ter forma própria.
			!/muralha/i.test(s.name) &&
			/(esfera|cilindro|cubo|quadrado|área|nuvem|névoa|nevoeiro|emanação)[^.]{0,70}(raio|metros|surge|preench|cri)|(cria|conjura)[^.]{0,40}(névoa|nevoeiro|nuvem|zona|área)/i.test(
				opening(s),
			),
	],
];

/** Só o efeito em si: sem o acionamento e sem os graus de sucesso. */
const effect = (spell: SeedSpell) =>
	spell.description
		.replace(/^Acionamento.*?---/s, "")
		.split("---")[0]
		.trim()
		.slice(0, 300);
const first = (spell: SeedSpell) => effect(spell).split(/(?<=[^\d]\.)\s/)[0];
const hurts = (spell: SeedSpell) =>
	/dano|ataque (mágico|de magia)/i.test(spell.description);

/**
 * Segunda leva, testada só quando a primeira não serviu. Descrição de utilidade
 * (consertar, iluminar, falar, criar água) não casa com nada e segue genérica.
 */
const LATER_RULES: readonly [SpellFamily, (spell: SeedSpell) => boolean][] = [
	[
		"wall",
		(s) =>
			/muralha|^parede de/i.test(s.name) &&
			!/prismátic/i.test(s.name) &&
			/(muralha|parede|barreira|cortina)/i.test(effect(s)),
	],
	[
		"summon",
		(s) =>
			!/ilus|alma d[aeo]/i.test(first(s)) &&
			(/^(invocar|convocar|conjurar) (?!(arma|flecha|rajada|saraivada|objeto|volley|barrage))/i.test(
				s.name,
			) ||
				/\b(invoca|conjura|convoca)\b[^.]{0,45}\b(criaturas?|anima(l|is)|feras?|elementa(l|is)|mortos?-vivos?|constructo|montaria|familiar|monstro|servo|dragão|feérico|celestial|aberração|lacaios?|parceiro|demônios?|diabos?|enxame)\b/i.test(
					effect(s),
				)),
	],
	[
		"bolt",
		(s) =>
			hurts(s) &&
			!/\blinha\b|corpo a corpo|\bcone\b/i.test(effect(s)) &&
			(/\b(dispara|lança|arremessa|atira|projeta)\b[^.]{0,45}\b(raio|projétil|dardo|seta|flecha|rajada|jato|virote|estilhaço|globo|orbe|bola|pedra|objeto)\b/i.test(
				effect(s),
			) ||
				/ataque (mágico|de magia) à distância/i.test(effect(s)) ||
				(/\b(raio|dardo|projétil|rajada)\b/i.test(first(s)) &&
					/ataque de magia/i.test(effect(s)))),
	],
	[
		"shift",
		(s) =>
			!/ilus|aparent|disfarc/i.test(effect(s)) &&
			/\b(assume|assumem|toma|adquire)\b[^.]{0,25}\bforma\b|\btransforma\b[^.]{0,50}\b(em|n[oa]|num|numa)\b|\bse (transforma|transformam)\b|\btransforma(r)?-se\b/i.test(
				effect(s),
			),
	],
	[
		"sense",
		(s) =>
			!/ilus|impede|impedi|contra |dano|engana/i.test(first(s)) &&
			(/^(detectar|localizar|discernir|encontrar|adivinhação|clarividência|identifica)/i.test(
				s.name,
			) ||
				/(você|o alvo|a criatura|seus (olhos|sentidos))(?!\p{L})[^.]{0,40}(?<!\p{L})(descobre|detecta|sente|percebe|localiza|enxerga|aprende|obtém (impressões|conhecimento))(?!\p{L})|(?<!\p{L})(pode (ver|enxergar)|revela|visão (no escuro|na penumbra|verdadeira|da verdade)|adivinhação|presságio|vidência|clarividência)(?!\p{L})/iu.test(
					first(s),
				)),
	],
	[
		"hex",
		(s) =>
			!/(remove|encerra|anula|suprime|imune|resistir|contra)\b/i.test(
				first(s),
			) &&
			/amaldiço|enfeiti[çc]|amedront|assustad|apavor|\bmedo\b|paralis|atordo|\bceg[oa]s?\b|cegueira|pesadelo|sono mágico|adormec|confus[oa]s?\b|\b(domina|dominar|cativar|controla)\b|mente do alvo|emoções|\b(enjoad|frac|lent|enfraquecid|frustrad|pasm|estupefat)[oa]s?\b|penalidade|desvantagem/i.test(
				effect(s),
			) &&
			/alvo|criatura|humanoide|inimig|adversári|vítima/i.test(effect(s)) &&
			/salva|resistência|hostil|inimig|adversári|vítima/i.test(s.description),
	],
	[
		"boon",
		(s) =>
			!/salvamento|salvaguarda|penalidade|ilus|inimig/i.test(first(s)) &&
			/\b(recebe|recebem|ganha|ganham|adquire|concede|aumenta|fortalece|imbui)\b[^.]{0,70}(bônus|\+ ?\d|vantagem|temporários|deslocamento|velocidade|dados? de dano|força|agilidade|coragem)/i.test(
				effect(s),
			),
	],
];

/**
 * Lidas uma a uma: a regra acerta a palavra e erra a magia. Nulo tira a magia
 * da primeira leva; a segunda ainda é tentada, e foi conferida à parte.
 */
const REVIEWED: Record<string, SpellFamily | null> = {
	"dnd5e.0013-013": null,
	"dnd5e.0013-037": null,
	"dnd5e.0013-038": null,
	"dnd5e.0013-055": null,
	"dnd5e.0013-063": null,
	"dnd5e.0013-127": null,
	"dnd5e.0013-140": null,
	"dnd5e.0013-145": null,
	"dnd5e.0013-150": null,
	"dnd5e.0013-152": null,
	"dnd5e.0013-168": null,
	"dnd5e.0013-194": null,
	"dnd5e.0013-212": null,
	"dnd5e.0013-232": null,
	"dnd5e.0013-266": null,
	"dnd5e.0013-314": null,
	"dnd5e.0013-315": null,
	"dnd5e.0033-022": null,
	"dnd5e.0033-029": null,
	"dnd5e.0033-046": null,
	"dnd5e.0033-054": null,
	"dnd5e.0033-064": null,
	"tormenta20.0014-004": null,
	"tormenta20.0014-014": null,
	"tormenta20.0014-049": null,
	"tormenta20.0014-051": null,
	"tormenta20.0014-053": null,
	"tormenta20.0014-069": null,
	"tormenta20.0014-095": null,
	"tormenta20.0014-096": null,
	"tormenta20.0014-106": null,
	"tormenta20.0014-110": null,
	"tormenta20.0014-126": null,
	"tormenta20.0014-155": null,
	"tormenta20.0014-161": null,
	"tormenta20.0014-183": null,
	"tormenta20.0014-187": null,
	"tormenta20.0014-190": null,
	"tormenta20.0014-200": null,
	"pathfinder.0015-037": null,
	"pathfinder.0015-043": null,
	"pathfinder.0015-064": null,
	"pathfinder.0015-142": null,
	"pathfinder.0015-151": null,
	"pathfinder.0015-162": null,
	"pathfinder.0015-165": null,
	"pathfinder.0015-172": null,
	"pathfinder.0015-176": null,
	"pathfinder.0015-178": null,
	"pathfinder.0015-229": null,
	"pathfinder.0015-271": null,
	"pathfinder.0015-278": null,
	"pathfinder.0015-286": null,
	"pathfinder.0015-316": null,
	"pathfinder.0015-334": null,
	"pathfinder.0015-420": null,
	"pathfinder.0015-447": null,
	"pathfinder.0015-468": null,
	"pathfinder.0015-480": null,
	"pathfinder.0015-490": null,
	"pathfinder.0015-499": null,
	"pathfinder.0015-509": null,
	"pathfinder.0015-553": null,
	"pathfinder.0015-564": null,
	"pathfinder.0015-573": null,
	"pathfinder.0015-596": null,
	"dnd35.0022-004": null,
	"pathfinder.0015-526": "field",
	"pathfinder.0015-411": "field",
	"dnd35.0022-029": "field",
	"dnd5e.0013-244": "ward",
	"tormenta20.0014-091": "ward",
	"pathfinder.0015-608": "ward",
	"dnd5e.0013-129": "boon",
	"dnd5e.0013-162": "ward",
	"dnd5e.0013-285": "burst",
	"dnd5e.0033-053": "boon",
	"dnd5e.0033-058": "summon",
	"pathfinder.0015-042": "hex",
	"pathfinder.0015-087": "hex",
	"pathfinder.0015-114": "shift",
	"pathfinder.0015-122": "hex",
	"pathfinder.0015-158": "ward",
	"pathfinder.0015-204": "hex",
	"pathfinder.0015-218": "field",
	"pathfinder.0015-404": "sense",
	"pathfinder.0015-481": "ward",
	"pathfinder.0015-487": "hex",
	"pathfinder.0015-493": "boon",
	"pathfinder.0015-552": "ward",
	"pathfinder.0015-584": "ward",
	"pathfinder.0015-613": "field",
	"tormenta20.0014-057": "bolt",
	"tormenta20.0014-083": "burst",
	"tormenta20.0014-093": "boon",
	"tormenta20.0014-094": "hex",
	"tormenta20.0014-119": "shift",
	"tormenta20.0014-141": "ward",
	"tormenta20.0014-163": "summon",
	"tormenta20.0014-061": "burst",
};

/**
 * Lidas uma a uma, nome e abertura: o efeito é claro, mas nenhuma frase fixa o
 * pega sem levar junto magias que não têm nada a ver.
 */
const BY_HAND: Partial<Record<SpellFamily, Record<string, string>>> = {
	bolt: {
		"dnd5e.0013": "002 222",
		"dnd5e.0033": "017",
		"pathfinder.0015": "041 055 065 108 308",
		"tormenta20.0014": "147",
	},
	boon: {
		"dnd5e.0013": "003 025 088 097 102 130 146 157 175 185 263",
		"dnd5e.0033": "024",
		"pathfinder.0015":
			"010 032 039 068 116 120 201 205 230 283 284 289 300 332 " +
			"394 395 427 441 467 571 581 600",
		"tormenta20.0014": "016 038 129 189",
	},
	burst: {
		"dnd5e.0013": "041 076",
		"tormenta20.0014": "063",
	},
	cone: {
		"pathfinder.0015": "244 563",
	},
	field: {
		"dnd5e.0013": "095 276",
		"dnd5e.0033": "060",
		"pathfinder.0015": "132 355 398 482 583",
		"tormenta20.0014": "026 043 048 139 179 181",
	},
	heal: {
		"dnd35.0022": "026",
		"dnd5e.0013": "143 178 238 243 246 248 271 299",
		"dnd5e.0033": "030",
		"pathfinder.0015": "022 317 353 371 409 456 532",
		"tormenta20.0014": "060 143",
	},
	hex: {
		"dnd35.0022": "007 021 024",
		"dnd5e.0013":
			"022 030 046 060 103 110 115 123 134 151 159 163 224 268 " +
			"270 304",
		"dnd5e.0033": "003 026 028 037",
		"pathfinder.0015":
			"050 097 098 223 233 236 239 253 260 281 291 322 350 379 " +
			"384 388 416 430 431 451 458 463 469 473 491 510 518 524 " +
			"528 530 555 562 575 588 595 605 606 607",
		"tormenta20.0014": "003 019 034 111 115 116 132 170 174 184",
	},
	sense: {
		"dnd5e.0013": "014 073 087 166 177 255 300",
		"pathfinder.0015":
			"013 018 051 085 167 170 276 312 321 378 383 414 454 492 " +
			"497 535 541",
		"tormenta20.0014": "020 109 136 194",
	},
	shift: {
		"dnd5e.0013": "098 132 298",
		"pathfinder.0015": "053 191 309 327 361 426 434 485 556",
		"tormenta20.0014": "008",
	},
	summon: {
		"dnd5e.0013": "009 010 067 106 144 217 218 302",
		"dnd5e.0033": "038",
		"pathfinder.0015": "502",
		"tormenta20.0014": "005 011 162 164",
	},
	teleport: {
		"dnd5e.0013": "133 220 290 296 297",
		"pathfinder.0015": "515 540 557 619",
		"tormenta20.0014": "191 192",
	},
	volley: {
		"dnd5e.0013": "203",
		"tormenta20.0014": "032",
	},
	wall: {
		"dnd5e.0013": "028 229",
		"pathfinder.0015": "519 589",
	},
	ward: {
		"dnd35.0022": "023",
		"dnd5e.0013": "011 024 075 117 138 186 234 235 236 245 251 281",
		"dnd5e.0033": "015",
		"pathfinder.0015": "008 180 285 328 349 359 436 448 455 457 461 533 568 576",
		"tormenta20.0014": "029 062 131 142 152 158",
	},
};
const HAND = new Map<string, SpellFamily>(
	Object.entries(BY_HAND).flatMap(([family, seeds]) =>
		Object.entries(seeds).flatMap(([seed, positions]) =>
			positions
				.split(" ")
				.map((at) => [`${seed}-${at}`, family as SpellFamily] as const),
		),
	),
);

/** Conferidas na amostra da segunda leva: nenhuma família serve. */
const GENERIC = new Set<string>([
	"dnd5e.0013-213",
	"pathfinder.0015-088",
	"dnd5e.0013-017",
	"dnd5e.0013-037",
	"dnd5e.0013-040",
	"dnd5e.0013-104",
	"dnd5e.0013-219",
	"dnd5e.0013-230",
	"pathfinder.0015-026",
	"pathfinder.0015-047",
	"pathfinder.0015-049",
	"pathfinder.0015-078",
	"pathfinder.0015-099",
	"pathfinder.0015-139",
	"pathfinder.0015-157",
	"pathfinder.0015-179",
	"pathfinder.0015-186",
	"pathfinder.0015-195",
	"pathfinder.0015-203",
	"pathfinder.0015-277",
	"pathfinder.0015-304",
	"pathfinder.0015-305",
	"pathfinder.0015-323",
	"pathfinder.0015-326",
	"pathfinder.0015-343",
	"pathfinder.0015-372",
	"pathfinder.0015-408",
	"pathfinder.0015-419",
	"pathfinder.0015-440",
	"pathfinder.0015-475",
	"pathfinder.0015-476",
	"pathfinder.0015-486",
	"pathfinder.0015-542",
	"pathfinder.0015-574",
	"tormenta20.0014-002",
	"tormenta20.0014-006",
	"tormenta20.0014-012",
	"tormenta20.0014-022",
	"tormenta20.0014-056",
	"tormenta20.0014-071",
	"tormenta20.0014-072",
	"tormenta20.0014-120",
	"tormenta20.0014-146",
	"tormenta20.0014-150",
	"tormenta20.0014-182",
]);

const TONES: readonly [SpellTone, RegExp][] = [
	["fire", /\bfogo\b|\bchamas?\b|flamej|ígneo/i],
	["cold", /gélid|\bfrio\b|\bgelo\b|congel/i],
	["lightning", /elétric|eletricidade|relâmpago/i],
	["acid", /(?<!\p{L})ácid[oa]/iu],
	["poison", /venen/i],
	["necrotic", /necrótic|dano negativo|\btrevas\b|necromântic/i],
	["radiant", /radiante|energia positiva|\bluz\b|sagrad|divin|dano positivo/i],
	["nature", /plantas?\b|vinhas?|raízes|árvore|animal|natureza/i],
];

export function classify(spell: SeedSpell) {
	const reviewed = REVIEWED[spell.key];
	const find = (rules: typeof RULES) =>
		rules.find(([, matches]) => matches(spell))?.[0] ?? null;
	const family = GENERIC.has(spell.key)
		? null
		: (HAND.get(spell.key) ??
			reviewed ??
			(reviewed === null ? null : find(RULES)) ??
			find(LATER_RULES));
	const tone = TONES.find(([, words]) => words.test(opening(spell)))?.[0];
	return { family, tone: tone ?? ("arcane" as const) };
}

const sqlText = (value: string) => `'${value.replaceAll("'", "''")}'`;

export function build() {
	const spells = readSeeds().map((spell) => ({ ...spell, ...classify(spell) }));
	for (const key of Object.keys(SPELL_DIRECTIONS))
		if (!spells.some((spell) => spell.key === key))
			throw new Error(`Direção própria sem magia no seed: ${key}`);

	const catalog = `${JSON.stringify(
		spells.map((spell) => [
			spell.key,
			spell.level,
			spell.family,
			spell.tone,
			spell.name,
			...spell.aliases,
		]),
	)
		.replaceAll("],[", "],\n[")
		.replace("[[", "[\n[")
		.replace("]]", "]\n]")}\n`;

	const migration = `-- Gerado por scripts/spell-fx-catalog.ts. Não edite à mão.
--
-- Chave estável das magias do catálogo: sistema, seed de origem e posição nele.
-- O id é aleatório em cada instalação e o nome é uma tradução que já mudou uma
-- vez. A ligação usa sistema, nível e o texto da regra, nunca o nome.
-- Magias personalizadas ficam sem chave.
--
-- Aditiva. Rollback: alter table public.spells drop column catalog_key.

begin;

alter table public.spells add column if not exists catalog_key text;

with seeds(system, level, digest, twin, catalog_key) as (values
${spells
	.map(
		(s) =>
			`\t(${[sqlText(s.system), s.level, sqlText(s.digest), s.twin, sqlText(s.key)].join(", ")})`,
	)
	.join(",\n")}
), catalog as (
	select s.id, s.system, s.level, md5(s.description) as digest,
		row_number() over (partition by s.system, s.level, md5(s.description) order by s.id) as twin
	from public.spells s
	where s.user_id is null and s.is_homebrew is not true
)
update public.spells as spell
set catalog_key = seeds.catalog_key
from catalog join seeds using (system, level, digest, twin)
where spell.id = catalog.id and spell.catalog_key is distinct from seeds.catalog_key;

create unique index if not exists spells_catalog_key on public.spells(catalog_key) where user_id is null;

notify pgrst, 'reload schema';
commit;
`;
	return { spells, catalog, migration, report: report(spells) };
}

type Classified = SeedSpell & ReturnType<typeof classify>;

const FAMILY_LABELS: Record<SpellFamily, string> = {
	beam: "Raio em linha",
	burst: "Projétil com explosão",
	volley: "Projéteis divididos",
	cone: "Cone",
	heal: "Pulso de cura",
	teleport: "Teleporte",
	ward: "Proteção",
	field: "Área persistente",
	bolt: "Golpe à distância",
	wall: "Muralha",
	summon: "Invocação",
	boon: "Fortalecimento",
	hex: "Aflição",
	sense: "Percepção",
	shift: "Transformação",
};

function table(head: string[], rows: (string | number)[][]) {
	const numeric = (column: number) =>
		rows.every((row) => typeof row[column] === "number");
	return [head, head.map((_, i) => (numeric(i) ? "---:" : "---")), ...rows]
		.map((row) => `| ${row.join(" | ")} |`)
		.join("\n");
}

function budget() {
	const parts: [keyof FxCost, string][] = [
		["blobs", "Manchas"],
		["grounds", "Chão"],
		["strokeVertices", "Vértices de traço"],
		["faceVertices", "Vértices de face"],
	];
	const rows = [
		...SPELL_DIRECTION_IDS.map((id) => [id, OWN_FX[id]] as const),
		...SPELL_FAMILIES.map((id) => [`família ${id}`, FAMILY_FX[id]] as const),
	].map(([id, fx]) => {
		const few = fxPeak(fx, budgetScene(3));
		const many = fxPeak(fx, budgetScene(12));
		return [
			`\`${id}\``,
			...parts.map(([part]) => `${few[part]} / ${many[part]}`),
		];
	});
	return `A mesa 3D usa cinco malhas fixas, criadas uma vez: cinco chamadas de desenho, com
uma magia ou com ${MAX_CASTS}, que é o máximo ao mesmo tempo. Os buffers ocupam cerca de
1,1 MB e não crescem; o que passa do limite deixa de ser desenhado. Na planta, fogo
e névoa vêm de até 160 carimbos de 64 px, cerca de 2,6 MB, trocados do mais antigo
para o mais novo. O limite é por quadro, somando as magias na mesa.

Pico de cada efeito com 3 e com 12 alvos (3 / 12):

${table(
	["Efeito", ...parts.map(([, label]) => label)],
	[
		["**Limite**", ...parts.map(([part]) => `**${FX_LIMITS[part]}**`)],
		...rows,
	],
)}`;
}

function report(spells: Classified[]) {
	const systems = Object.keys(SYSTEMS);
	const own = (s: Classified) => SPELL_DIRECTIONS[s.key] !== undefined;
	const total = (test: (s: Classified) => boolean) => [
		...systems.map((id) => spells.filter((s) => s.system === id && test(s)).length),
		spells.filter(test).length,
	];
	const named = new Map<string, Classified[]>();
	for (const spell of spells) {
		const id = `${spell.system}|${spell.name.toLowerCase()}`;
		named.set(id, [...(named.get(id) ?? []), spell]);
	}
	const homonyms = [...named.values()].filter((list) => list.length > 1);
	const across = new Map<string, Set<string>>();
	for (const spell of spells) {
		const name = spell.name.toLowerCase();
		across.set(name, (across.get(name) ?? new Set()).add(spell.system));
	}
	const shared = [...across.values()].filter((set) => set.size > 1).length;
	const head = ["", ...systems.map((id) => SYSTEMS[id]), "Total"];
	return `# Cobertura visual das magias

Gerado por \`npx tsx scripts/spell-fx-catalog.ts\` a partir dos seeds do banco
(${SEEDS.join(", ")}). Não edite à mão.

${table(head, [
	["Magias no catálogo", ...total(() => true)],
	["Com direção própria", ...total(own)],
	["Só com a família", ...total((s) => !own(s) && s.family !== null)],
	["Genéricas (pendência)", ...total((s) => !own(s) && s.family === null)],
])}

Direção própria quer dizer forma, trajetória, impacto e permanência desenhados
para aquela magia. Família é um desenho comum a várias magias, com a cor do
elemento: não conta como direção própria. Genérica usa o orbe neutro e continua
pendente.

Nenhum efeito aplica regra. Dano, salvaguarda, alcance e duração continuam com a
ficha e com o mestre, e o tamanho do desenho não marca a área da magia.

## Por família

As magias com direção própria não entram nesta conta. A família sai da abertura
da descrição, por regra de texto escrita no script. É uma leitura automática e
pode errar em casos isolados. ${HAND.size} foram atribuídas à mão, lendo nome e
abertura. As famílias da segunda metade (golpe, muralha, invocação, aflição,
percepção, fortalecimento, transformação) foram conferidas magia a magia. Ilusão,
utilidade e o que não tem forma clara segue genérico de propósito.

${table(head, SPELL_FAMILIES.map((id) => [
	FAMILY_LABELS[id],
	...total((s) => !own(s) && s.family === id),
]))}

## Direção própria

${table(
	["Direção", "Magias", "Quais"],
	SPELL_DIRECTION_IDS.map((id) => {
		const list = spells.filter((s) => SPELL_DIRECTIONS[s.key] === id);
		return [
			`\`${id}\``,
			list.length,
			list.map((s) => `${s.name} (${SYSTEMS[s.system]}, \`${s.key}\`)`).join("; "),
		];
	}),
)}

Cone de frio não existe nos seeds de Tormenta20 e D&D 3.5. Passo nebuloso e
cura coletiva só existem no de D&D 5e. O Raio de Fogo usa o desenho do raio
ardente, com um jato por alvo, e o Raio Polar usa o do raio de gelo: mesma forma,
mesma trajetória.

## Orçamento de desenho

${budget()}

## Chave estável

\`sistema.seed-posição\`, por exemplo \`dnd5e.0013-119\`. Uma migração aplicada não
muda, então a posição também não. A chave fica em \`spells.catalog_key\` e
acompanha a magia quando ela entra numa ficha. Fichas antigas, sem a chave, são
reconhecidas por sistema, nível e nome; se a pessoa renomeou a magia, ela cai no
efeito genérico.

## Homônimos

${homonyms.length} nomes se repetem dentro do mesmo sistema. ${shared} nomes aparecem em mais de um
sistema, sempre com chaves diferentes.

${table(
	["Nome", "Chaves", "Diferença"],
	homonyms.map((list) => [
		`${list[0].name} (${SYSTEMS[list[0].system]})`,
		list.map((s) => `\`${s.key}\``).join(", "),
		list.every((s) => s.digest === list[0].digest && s.level === list[0].level)
			? "linhas idênticas no seed"
			: `magias diferentes com a mesma tradução (níveis ${list.map((s) => s.level).join(" e ")})`,
	]),
)}

## Pendências por sistema

${systems
	.map((id) => {
		const list = spells.filter(
			(s) => s.system === id && !own(s) && s.family === null,
		);
		return `<details><summary>${SYSTEMS[id]}: ${list.length}</summary>\n\n${list.map((s) => s.name).join(", ")}\n\n</details>`;
	})
	.join("\n\n")}
`;
}

export const OUTPUTS = {
	catalog: `${root}src/lib/vtt/spell-fx/catalog.generated.json`,
	migration: `${migrations}20261216021000_spells_catalog_key.sql`,
	report: `${root}docs/vtt/SPELL-COVERAGE.md`,
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const built = build();
	for (const [id, path] of Object.entries(OUTPUTS))
		writeFileSync(path, built[id as keyof typeof OUTPUTS]);
	console.log(`${built.spells.length} magias.`);
	if (process.argv.includes("--list"))
		for (const spell of built.spells)
			console.log(
				`${spell.family ?? "-"}\t${spell.key}\t${spell.tone}\t${spell.name}\t${spell.description.slice(0, 130).replaceAll("\n", " ")}`,
			);
}
