/** Mesmos sistemas de src/lib/systems.ts do app web (value, nome, chamada). */
export type Sistema = { value: string; nome: string; chamada: string };

export const SISTEMAS: readonly Sistema[] = [
	{
		value: "dnd5e",
		nome: "D&D 5ª Edição (2014)",
		chamada: "Heróis e dragões",
	},
	{
		value: "dnd2024",
		nome: "D&D 2024",
		chamada: "Nova geração",
	},
	{
		value: "dnd35",
		nome: "D&D 3.5",
		chamada: "O clássico do D20",
	},
	{
		value: "vampire",
		nome: "Vampiro: A Máscara",
		chamada: "Seres da noite",
	},
	{
		value: "coc",
		nome: "Call of Cthulhu 7e",
		chamada: "Horror cósmico",
	},
	{
		value: "tormenta20",
		nome: "Tormenta 20",
		chamada: "Arton em chamas",
	},
	{
		value: "ordem",
		nome: "Ordem Paranormal",
		chamada: "Outro lado da realidade",
	},
	{
		value: "contosloop",
		nome: "Contos do Loop",
		chamada: "Crianças e mistérios",
	},
	{
		value: "mausritter",
		nome: "Mausritter",
		chamada: "Ratinhos aventureiros",
	},
	{
		value: "daggerheart",
		nome: "Daggerheart",
		chamada: "Duality Dice",
	},
	{
		value: "cyberpunkred",
		nome: "Cyberpunk RED",
		chamada: "Futuro sombrio",
	},
	{
		value: "fallout2d20",
		nome: "Fallout RPG (2d20)",
		chamada: "Guerra nunca muda",
	},
	{
		value: "wilderfeast",
		nome: "Wilderfeast",
		chamada: "Caça a monstros",
	},
	{
		value: "gothrpg",
		nome: "Guerra dos Tronos RPG",
		chamada: "Intriga e poder",
	},
	{
		value: "cosmere",
		nome: "Cosmere RPG",
		chamada: "Guerra das Tempestades",
	},
	{
		value: "hogwarts",
		nome: "Hogwarts: Um RPG (PbtA)",
		chamada: "Mundo bruxo",
	},
	{
		value: "avatarlegends",
		nome: "Avatar Legends",
		chamada: "Equilíbrio elemental",
	},
	{
		value: "3det",
		nome: "3DeT Victory",
		chamada: "Simples e versátil",
	},
	{
		value: "assassinscreed",
		nome: "Assassin's Creed RPG",
		chamada: "Nada é verdade",
	},
	{
		value: "corespring",
		nome: "Corespring RPG",
		chamada: "Dado Rebelde",
	},
	{
		value: "melodiaperdida",
		nome: "Melodia Perdida",
		chamada: "Espada & Canção",
	},
	{
		value: "olddragon2e",
		nome: "Old Dragon 2e",
		chamada: "OSR brasileiro",
	},
	{
		value: "skyfall",
		nome: "Skyfall RPG",
		chamada: "Azul noturno",
	},
	{
		value: "symbaroum",
		nome: "Symbaroum",
		chamada: "Fantasia sombria",
	},
	{
		value: "ronin",
		nome: "Ronin RPG (Puro Osso)",
		chamada: "Samurai sombrio",
	},
	{
		value: "duna",
		nome: "Duna: Aventuras no Imperium",
		chamada: "Arrakis espera",
	},
	{
		value: "stalker",
		nome: "STALKER RPG 2ª Ed.",
		chamada: "A Zona te chama",
	},
	{
		value: "fissura",
		nome: "Fissura RPG",
		chamada: "Pilotos e Mekas",
	},
	{
		value: "meltedlands",
		nome: "Melted Lands",
		chamada: "Terror distópico",
	},
	{
		value: "savageworlds",
		nome: "Savage Worlds SWADE",
		chamada: "Rápido e furioso",
	},
	{
		value: "sacramento",
		nome: "Sacramento RPG",
		chamada: "Faroeste narrativo",
	},
	{
		value: "somdasseis",
		nome: "O Som das Seis",
		chamada: "Faroeste pós-guerra",
	},
	{
		value: "fabulaultima",
		nome: "Fabula Ultima",
		chamada: "JRPG de mesa",
	},
	{
		value: "ashesoftomorrow",
		nome: "Ashes of Tomorrow",
		chamada: "Pós-apocalipse BR",
	},
	{
		value: "l5r5e",
		nome: "Legend of the Five Rings 5e",
		chamada: "Drama samurai",
	},
	{
		value: "weirdwizard",
		nome: "Shadow of the Weird Wizard",
		chamada: "Fantasia heroica sombria",
	},
	{
		value: "demonlord",
		nome: "Shadow of the Demon Lord",
		chamada: "Horror apocalíptico",
	},
	{
		value: "pathfinder",
		nome: "Pathfinder 2e",
		chamada: "Tática e profundidade",
	},
	{
		value: "generic",
		nome: "Genérico / Outro",
		chamada: "Qualquer sistema",
	},
];

/** Os que aparecem antes da busca, na ordem em que aparecem. */
const EM_DESTAQUE = [
	"dnd5e",
	"dnd2024",
	"tormenta20",
	"ordem",
	"coc",
	"vampire",
	"generic",
];

export const SISTEMAS_EM_DESTAQUE: readonly Sistema[] = EM_DESTAQUE.flatMap(
	(value) => SISTEMAS.find((s) => s.value === value) ?? [],
);

export function sistemaPorValor(value: string | null): Sistema | null {
	return SISTEMAS.find((s) => s.value === value) ?? null;
}

const semAcento = (texto: string) =>
	texto
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();

export function buscarSistemas(busca: string): readonly Sistema[] {
	const termo = semAcento(busca.trim());
	if (!termo) return SISTEMAS_EM_DESTAQUE;
	return SISTEMAS.filter((s) =>
		semAcento(`${s.nome} ${s.chamada}`).includes(termo),
	);
}
