import {
	BookOpen,
	type LucideIcon,
	MapIcon,
	Package,
	Scroll,
	ScrollText,
	Users,
} from "lucide-react-native";

export const CATEGORIAS = [
	"npc",
	"sessao",
	"missao",
	"item",
	"local",
	"lore",
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

type Info = {
	plural: string;
	/** "Novo NPC", "Nova missão" */
	novo: string;
	/** Como a dor aparece na pergunta do onboarding. */
	dor: string;
	primeiro: string;
	exemplo: string;
	Icone: LucideIcon;
};

export const CATEGORIA: Record<Categoria, Info> = {
	npc: {
		plural: "NPCs",
		novo: "Novo NPC",
		dor: "Nomes de NPCs",
		primeiro: "Anote o primeiro NPC",
		exemplo: "Ex.: Brumilda, a taverneira",
		Icone: Users,
	},
	sessao: {
		plural: "Sessões",
		novo: "Nova sessão",
		dor: "O que rolou na última sessão",
		primeiro: "Resuma a última sessão",
		exemplo: "Ex.: Sessão 1, o naufrágio",
		Icone: ScrollText,
	},
	missao: {
		plural: "Missões",
		novo: "Nova missão",
		dor: "Missões em aberto",
		primeiro: "Registre uma missão em aberto",
		exemplo: "Ex.: Achar o farol apagado",
		Icone: Scroll,
	},
	item: {
		plural: "Itens",
		novo: "Novo item",
		dor: "Quem ficou com qual item",
		primeiro: "Guarde o primeiro item",
		exemplo: "Ex.: Bússola que aponta para mentiras",
		Icone: Package,
	},
	local: {
		plural: "Locais",
		novo: "Novo local",
		dor: "Cidades, mapas e lugares",
		primeiro: "Marque o primeiro local",
		exemplo: "Ex.: Porto das Cinzas",
		Icone: MapIcon,
	},
	lore: {
		plural: "Lore",
		novo: "Nova lore",
		dor: "A história do mundo",
		primeiro: "Escreva a primeira lore",
		exemplo: "Ex.: A queda da torre branca",
		Icone: BookOpen,
	},
};

export function ehCategoria(valor: unknown): valor is Categoria {
	return CATEGORIAS.some((c) => c === valor);
}

/** As escolhidas no onboarding primeiro; as demais na ordem padrão. */
export function categoriasPorFoco(foco: readonly Categoria[]): Categoria[] {
	return [...foco, ...CATEGORIAS.filter((c) => !foco.includes(c))];
}
