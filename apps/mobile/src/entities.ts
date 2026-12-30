import type Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";
import type { RpgIconName } from "@/components/icons/rpg-icon-data";
import type {
	Character,
	Faction,
	GameLocation,
	Item,
	Lore,
	Npc,
	Session,
	WorldNews,
} from "@/lib/store/types";
import type { OwnIconName } from "./own-icons";
import { color } from "./theme";

export type IconName =
	| ComponentProps<typeof Ionicons>["name"]
	| RpgIconName
	| OwnIconName;

export interface EntityTypes {
	character: Character;
	session: Session;
	npc: Npc;
	item: Item;
	location: GameLocation;
	lore: Lore;
	faction: Faction;
	news: WorldNews;
}
export type Kind = keyof EntityTypes;
export type WorldKind = Exclude<Kind, "character" | "session">;
export type Entity = EntityTypes[Kind];

export interface FieldSpec {
	key: string;
	label: string;
	/** `short`: cabe ao lado de outro campo curto. */
	type?: "short" | "line" | "long" | "select" | "switch" | "number";
	options?: { value: string; label: string }[];
	/** Só mestre e co-mestres leem e editam. */
	staffOnly?: boolean;
}

export interface KindSpec {
	singular: string;
	plural: string;
	/** "Novo NPC", "Nova sessão". */
	create: string;
	empty: string;
	icon: IconName;
	tint: string;
	titleKey: string;
	/** Campos separados em etapas curtas, para o formulário não virar uma rolagem. */
	steps: { title: string; fields: FieldSpec[] }[];
	defaults: Record<string, unknown>;
}

const options = (pairs: Record<string, string>) =>
	Object.entries(pairs).map(([value, label]) => ({ value, label }));

export const rarities = options({
	comum: "Comum",
	incomum: "Incomum",
	raro: "Raro",
	"muito raro": "Muito raro",
	lendário: "Lendário",
	artefato: "Artefato",
});

export const kinds: Record<Exclude<Kind, "character">, KindSpec> = {
	session: {
		singular: "Sessão",
		plural: "Sessões",
		create: "Nova sessão",
		empty: "As crônicas da mesa aparecem aqui depois da primeira sessão.",
		icon: "RpgSession",
		tint: color.primary,
		titleKey: "title",
		steps: [
			{
				title: "Básico",
				fields: [
					{ key: "title", label: "Título" },
					{ key: "number", label: "Sessão nº", type: "number" },
					{ key: "date", label: "Data", type: "short" },
					{ key: "inGameDate", label: "Data no mundo", type: "short" },
					{ key: "duration", label: "Duração", type: "short" },
					{ key: "location", label: "Local de partida" },
				],
			},
			{
				title: "Crônica",
				fields: [
					{ key: "summary", label: "Resumo", type: "long" },
					{ key: "cliffhanger", label: "Como terminou", type: "long" },
					{ key: "keyEvents", label: "Eventos-chave", type: "long" },
					{ key: "combatLog", label: "Combates", type: "long" },
				],
			},
			{
				title: "Detalhes",
				fields: [
					{ key: "attendees", label: "Jogadores presentes" },
					{ key: "npcsPresent", label: "NPCs envolvidos" },
					{ key: "locationsVisited", label: "Locais visitados" },
					{ key: "loot", label: "Itens conquistados", type: "long" },
					{ key: "xpAwarded", label: "XP", type: "short" },
					{ key: "mood", label: "Tom da sessão", type: "short" },
					{
						key: "dmNotes",
						label: "Notas do mestre",
						type: "long",
						staffOnly: true,
					},
				],
			},
		],
		defaults: { number: 1, entityLinks: [] },
	},
	npc: {
		singular: "NPC",
		plural: "NPCs",
		create: "Novo NPC",
		empty: "Aliados, rivais e figurantes que a mesa já conheceu ficam aqui.",
		icon: "RpgParty",
		tint: "hsl(292, 80%, 78%)",
		titleKey: "name",
		steps: [
			{
				title: "Quem é",
				fields: [
					{ key: "name", label: "Nome" },
					{ key: "race", label: "Raça", type: "short" },
					{ key: "role", label: "Ocupação", type: "short" },
					{ key: "location", label: "Onde fica", type: "short" },
					{ key: "faction", label: "Facção", type: "short" },
					{
						key: "disposition",
						label: "Atitude com o grupo",
						type: "select",
						options: options({
							hostile: "Hostil",
							unfriendly: "Antipático",
							neutral: "Neutro",
							friendly: "Amigável",
							ally: "Aliado",
						}),
					},
					{
						key: "importance",
						label: "Importância",
						type: "select",
						options: options({
							minor: "Figurante",
							supporting: "Coadjuvante",
							major: "Importante",
							boss: "Vilão",
							unknown: "Desconhecida",
						}),
					},
					{ key: "isAlive", label: "Com vida", type: "switch" },
				],
			},
			{
				title: "História",
				fields: [
					{ key: "description", label: "Descrição", type: "long" },
					{ key: "appearance", label: "Aparência", type: "long" },
					{ key: "mannerisms", label: "Maneirismos", type: "long" },
					{ key: "relationships", label: "Relacionamentos", type: "long" },
				],
			},
			{
				title: "Mestre",
				fields: [
					{
						key: "motivations",
						label: "Motivações",
						type: "long",
						staffOnly: true,
					},
					{ key: "secrets", label: "Segredos", type: "long", staffOnly: true },
					{
						key: "stats",
						label: "Estatísticas",
						type: "long",
						staffOnly: true,
					},
					{ key: "cr", label: "ND / nível", type: "short", staffOnly: true },
					{
						key: "alignment",
						label: "Tendência",
						type: "short",
						staffOnly: true,
					},
				],
			},
		],
		defaults: {
			kind: "npc",
			share: "table",
			sharedWith: [],
			disposition: "neutral",
			importance: "supporting",
			isAlive: true,
			linkedCharacterId: "",
			imageUrl: "",
			entityLinks: [],
		},
	},
	location: {
		singular: "Local",
		plural: "Locais",
		create: "Novo local",
		empty: "Reinos, cidades e masmorras do mundo ficam aqui.",
		icon: "RpgMap",
		tint: "hsl(350, 90%, 78%)",
		titleKey: "name",
		steps: [
			{
				title: "Básico",
				fields: [
					{ key: "name", label: "Nome" },
					{ key: "type", label: "Tipo", type: "short" },
					{ key: "region", label: "Região", type: "short" },
					{
						key: "dangerLevel",
						label: "Perigo",
						type: "select",
						options: options({
							seguro: "Seguro",
							baixo: "Baixo",
							moderado: "Moderado",
							alto: "Alto",
							mortal: "Mortal",
						}),
					},
					{ key: "visited", label: "O grupo já visitou", type: "switch" },
					{ key: "description", label: "Descrição", type: "long" },
				],
			},
			{
				title: "Detalhes",
				fields: [
					{ key: "parentLocation", label: "Fica dentro de" },
					{ key: "climate", label: "Clima", type: "short" },
					{ key: "terrain", label: "Terreno", type: "short" },
					{ key: "population", label: "População", type: "short" },
					{ key: "government", label: "Governo", type: "short" },
					{ key: "economy", label: "Economia" },
					{ key: "notableInhabitants", label: "Habitantes notáveis" },
				],
			},
			{
				title: "Aventura",
				fields: [
					{ key: "keyFeatures", label: "Pontos de interesse", type: "long" },
					{ key: "history", label: "História", type: "long" },
					{
						key: "hooks",
						label: "Ganchos de aventura",
						type: "long",
						staffOnly: true,
					},
				],
			},
		],
		defaults: {
			dangerLevel: "baixo",
			visited: false,
			imageUrl: "",
			mapUrl: "",
			entityLinks: [],
		},
	},
	item: {
		singular: "Item",
		plural: "Itens",
		create: "Novo item",
		empty: "Armas, relíquias e tesouros da campanha ficam aqui.",
		icon: "RpgChest",
		tint: color.info,
		titleKey: "name",
		steps: [
			{
				title: "Básico",
				fields: [
					{ key: "name", label: "Nome" },
					{ key: "type", label: "Tipo", type: "short" },
					{ key: "owner", label: "Com quem está", type: "short" },
					{
						key: "rarity",
						label: "Raridade",
						type: "select",
						options: rarities,
					},
					{
						key: "requiresAttunement",
						label: "Exige sintonização",
						type: "switch",
					},
					{ key: "description", label: "Descrição", type: "long" },
				],
			},
			{
				title: "Detalhes",
				fields: [
					{ key: "properties", label: "Propriedades", type: "long" },
					{ key: "stats", label: "Estatísticas", type: "long" },
					{ key: "weight", label: "Peso", type: "short" },
					{ key: "value", label: "Valor", type: "short" },
					{ key: "charges", label: "Cargas", type: "short" },
					{ key: "source", label: "Fonte", type: "short" },
				],
			},
		],
		defaults: {
			rarity: "comum",
			requiresAttunement: false,
			equipped: false,
			imageUrl: "",
			entityLinks: [],
		},
	},
	lore: {
		singular: "Lore",
		plural: "Lore",
		create: "Nova lore",
		empty: "Lendas, deuses e história do mundo ficam aqui.",
		icon: "RpgTome",
		tint: "hsl(235, 90%, 80%)",
		titleKey: "title",
		steps: [
			{
				title: "Conteúdo",
				fields: [
					{ key: "title", label: "Título" },
					{ key: "category", label: "Categoria", type: "short" },
					{ key: "era", label: "Era", type: "short" },
					{ key: "content", label: "Conteúdo", type: "long" },
				],
			},
			{
				title: "Detalhes",
				fields: [
					{
						key: "importance",
						label: "Importância",
						type: "select",
						options: options({
							minor: "Curiosidade",
							supporting: "Relevante",
							major: "Importante",
							core: "Central",
						}),
					},
					{ key: "knownBy", label: "Conhecido por" },
					{ key: "source", label: "Fonte" },
					{ key: "tags", label: "Tags" },
					{
						key: "notes",
						label: "Notas do mestre",
						type: "long",
						staffOnly: true,
					},
				],
			},
		],
		defaults: {
			importance: "supporting",
			isSecret: false,
			imageUrl: "",
			entityLinks: [],
		},
	},
	faction: {
		singular: "Facção",
		plural: "Facções",
		create: "Nova facção",
		empty: "Guildas, casas e cultos do mundo ficam aqui.",
		icon: "RpgBanner",
		tint: color.success,
		titleKey: "name",
		steps: [
			{
				title: "Básico",
				fields: [
					{ key: "name", label: "Nome" },
					{ key: "leader", label: "Líder", type: "short" },
					{ key: "seat", label: "Sede", type: "short" },
					{ key: "alignment", label: "Alinhamento", type: "short" },
					{ key: "influence", label: "Influência", type: "short" },
					{ key: "goals", label: "Objetivos", type: "long" },
					{ key: "description", label: "Descrição", type: "long" },
				],
			},
		],
		defaults: { imageUrl: "" },
	},
	news: {
		singular: "Notícia",
		plural: "Mural",
		create: "Nova notícia",
		empty: "Boatos e notícias que correm pelo mundo ficam aqui.",
		icon: "RpgNoticeBoard",
		tint: color.warning,
		titleKey: "title",
		steps: [
			{
				title: "Notícia",
				fields: [
					{ key: "title", label: "Título" },
					{ key: "category", label: "Categoria", type: "short" },
					{ key: "body", label: "Texto", type: "long" },
				],
			},
		],
		defaults: { category: "rumor", commentsLocked: false },
	},
};

export const worldKinds: WorldKind[] = [
	"npc",
	"location",
	"item",
	"faction",
	"lore",
	"news",
];

export function read(entity: object, key: string): string {
	const value = (entity as Record<string, unknown>)[key];
	return typeof value === "string"
		? value.trim()
		: typeof value === "number"
			? String(value)
			: "";
}

export function entityTitle(kind: Kind, entity: object): string {
	const key = kind === "character" ? "characterName" : kinds[kind].titleKey;
	return read(entity, key) || "Sem nome";
}

/** Uma linha de contexto para a lista. */
export function entitySubtitle(kind: Kind, entity: object): string {
	const parts: Record<Kind, string[]> = {
		character: ["race", "class"],
		session: ["date", "location"],
		npc: ["role", "race", "location"],
		item: ["type", "owner"],
		location: ["type", "region"],
		lore: ["category", "era"],
		faction: ["leader", "seat"],
		news: ["category"],
	};
	return parts[kind]
		.map((key) => read(entity, key))
		.filter(Boolean)
		.join(" · ");
}

export function fold(value: string): string {
	return value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}
