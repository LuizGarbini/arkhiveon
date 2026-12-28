import type { ImageSource } from "expo-image";
import { fold, type IconName, read, type WorldKind } from "./entities";
import { color } from "./theme";

// Artes do próprio site (mapas e objetos do editor), para quem ainda não
// colocou uma imagem.
const scene = {
	bosque: require("../assets/world/bosque.jpg"),
	cidade: require("../assets/world/cidade.jpg"),
	cottage: require("../assets/world/cottage.jpg"),
	cove: require("../assets/world/cove.jpg"),
	fortaleza: require("../assets/world/fortaleza.jpg"),
	grove: require("../assets/world/grove.jpg"),
	laboratorio: require("../assets/world/laboratorio.jpg"),
	manor: require("../assets/world/manor.jpg"),
	market: require("../assets/world/market.jpg"),
	oasis: require("../assets/world/oasis.jpg"),
	pass: require("../assets/world/pass.jpg"),
	reservatorio: require("../assets/world/reservatorio.jpg"),
	salao: require("../assets/world/salao.jpg"),
	vulcao: require("../assets/world/vulcao.jpg"),
} satisfies Record<string, ImageSource>;

const object = {
	armor: require("../assets/world/armor-display.webp"),
	basin: require("../assets/world/holy-basin.webp"),
	book: require("../assets/world/spell-lectern.webp"),
	chest: require("../assets/world/chest.webp"),
	compass: require("../assets/world/star-compass.webp"),
	crystal: require("../assets/world/ice-crystals.webp"),
	ingots: require("../assets/world/iron-ingots.webp"),
	letters: require("../assets/world/inventory-table.webp"),
	machine: require("../assets/world/arcane-machine.webp"),
	orb: require("../assets/world/scrying-orb.webp"),
	potions: require("../assets/world/potion-jars.webp"),
	weapons: require("../assets/world/weapon-rack.webp"),
} satisfies Record<string, ImageSource>;

/** Atalhos do Painel. */
export const shortcutArt = {
	log: scene.cottage,
	quests: scene.pass,
	images: scene.grove,
	library: scene.laboratorio,
};

export const kindArt: Record<WorldKind, ImageSource> = {
	npc: require("../assets/world/retrato.jpg"),
	location: scene.cidade,
	item: require("../assets/presets/warrior.jpg"),
	faction: scene.salao,
	lore: scene.laboratorio,
	news: scene.market,
};

const words = (entity: object, keys: string[]) =>
	fold(keys.map((key) => read(entity, key)).join(" "));

const places: [RegExp, ImageSource][] = [
	[/vulc|lava|magma|inferno|forja|fogo/, scene.vulcao],
	[/neve|gelo|geleir|gelad|montanh|serra|pico|passo\b|artic/, scene.pass],
	[/desert|oasis|duna|areia/, scene.oasis],
	[/porto|praia|costa|mar\b|baia|ilha|cais|enseada/, scene.cove],
	[
		/esgoto|cisterna|reservat|canal|aquedut|lago|rio\b|pantan/,
		scene.reservatorio,
	],
	[/laborat|torre|observat|academ|bibliot|arcan/, scene.laboratorio],
	[/fort|castel|muralh|quartel|prisao|masmorr|dungeon|ruina/, scene.fortaleza],
	[/templ|igrej|catedral|santuari|palaci|trono|cripta|tumb/, scene.salao],
	[/mansao|solar|casarao|hotel|escola|hospital/, scene.manor],
	[/taver|estalag|casa|cabana|fazenda|chale/, scene.cottage],
	[/mercad|feira|praca|loja|bazar|vila|aldeia/, scene.market],
	[/clareira|circulo|menir|druid/, scene.grove],
	[/florest|bosque|mata|selva|trilha/, scene.bosque],
	[/cidade|capital|reino|bairro|metropole|distrito/, scene.cidade],
];
const anywhere = [scene.cidade, scene.bosque, scene.fortaleza, scene.grove];

/** Cena de fundo dos formulários: acompanha o que já foi escrito. */
export function formArt(kind: string, values: object): ImageSource {
	if (kind === "location") return locationArt(values);
	if (kind === "session") return scene.cottage;
	return kindArt[kind as WorldKind] ?? scene.fortaleza;
}

/** Fundo do livro de magias e dos poderes. */
export const tomeArt = scene.laboratorio;

/** Clima de cada sistema de RPG. Os que não estão aqui sorteiam pelo nome. */
const systemScenes: Record<string, ImageSource> = {
	dnd5e: scene.fortaleza,
	dnd2024: scene.vulcao,
	dnd35: scene.pass,
	pathfinder: scene.grove,
	tormenta20: scene.cidade,
	ordem: scene.reservatorio,
	coc: scene.manor,
	vampire: require("../assets/presets/vampire.jpg"),
	cyberpunkred: scene.laboratorio,
	fallout2d20: scene.oasis,
	duna: scene.oasis,
	gothrpg: scene.salao,
	hogwarts: scene.salao,
	contosloop: scene.cottage,
	mausritter: scene.cottage,
	wilderfeast: scene.bosque,
	symbaroum: scene.bosque,
	sacramento: scene.market,
	generic: scene.grove,
};
export const systemArt = (system: string | undefined): ImageSource =>
	systemScenes[system ?? "generic"] ?? pick(system ?? "", Object.values(scene));

/** O mesmo nome cai sempre na mesma opção. */
export const pick = <T>(name: string, from: readonly T[]): T => {
	let sum = 0;
	for (const letter of name) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
	return from[sum % from.length] as T;
};

export function locationArt(entity: object): ImageSource {
	// O tipo e o terreno dizem mais do que o nome.
	for (const text of [
		words(entity, ["type", "terrain"]),
		words(entity, ["name", "climate"]),
	]) {
		const found = places.find(([pattern]) => pattern.test(text));
		if (found) return found[1];
	}
	return pick(read(entity, "name"), anywhere);
}

const things: [RegExp, ImageSource][] = [
	[/pocao|pocoes|elixir|frasco|veneno|unguent/, object.potions],
	[/grimorio|livro|tomo|diario|pergaminho/, object.book],
	[/carta|mapa|document|bilhete|chave/, object.letters],
	[/armadura|escudo|cota|elmo|manto|capa\b|colete|protec/, object.armor],
	[
		/arma|espada|lamina|adaga|faca|machado|arco|lanca|martelo|maca\b|revolver|pistola|rifle|municao/,
		object.weapons,
	],
	[/cajado|varinha|orbe|cetro|foco/, object.orb],
	[/bussola|amuleto|colar|medalh|broche|joia/, object.compass],
	[/gema|cristal|pedra|fragmento/, object.crystal],
	[/lingote|metal|minerio/, object.ingots],
	[/reliquia|sagrad|calice|santo/, object.basin],
	[/maquina|engenho|dispositivo|artefato/, object.machine],
];

export function itemArt(entity: object): ImageSource {
	for (const text of [words(entity, ["type"]), words(entity, ["name"])]) {
		const found = things.find(([pattern]) => pattern.test(text));
		if (found) return found[1];
	}
	return object.chest;
}

// ── Cores com significado ────────────────────────────────────────────

/** A mesma cor, com transparência. */
export const fade = (tint: string, alpha: number) =>
	tint.replace(/^hsla?\(([^)]*)\)$/, (_, parts: string) => {
		const [h, s, l] = parts.split(",");
		return `hsla(${h},${s},${l}, ${alpha})`;
	});

const rarityTints: Record<string, string> = {
	comum: "hsl(250, 12%, 70%)",
	incomum: "hsl(142, 58%, 58%)",
	raro: "hsl(212, 90%, 68%)",
	"muito raro": "hsl(276, 85%, 74%)",
	lendario: "hsl(36, 95%, 62%)",
	artefato: "hsl(4, 86%, 67%)",
};
export const rarityTint = (item: object) =>
	rarityTints[fold(read(item, "rarity"))] ?? (rarityTints.comum as string);

export const attitudeTints: Record<string, string> = {
	hostile: color.destructive,
	unfriendly: "hsl(22, 90%, 66%)",
	neutral: color.mutedForeground,
	friendly: color.info,
	ally: color.success,
};
export const dangerTints: Record<string, string> = {
	seguro: color.success,
	baixo: color.info,
	moderado: color.warning,
	alto: "hsl(22, 90%, 66%)",
	mortal: color.destructive,
};

/** Elementos de Ordem Paranormal e escolas de D&D. */
const schools: [RegExp, string, IconName][] = [
	[/sangue/, "hsl(356, 78%, 64%)", "water"],
	[/morte/, "hsl(210, 12%, 72%)", "skull"],
	[/conhecimento/, "hsl(43, 90%, 62%)", "eye"],
	[/energia/, "hsl(276, 85%, 73%)", "flash"],
	[/medo/, "hsl(190, 35%, 88%)", "alert-circle"],
	[/evoca/, "hsl(14, 88%, 66%)", "flame"],
	[/abjura/, "hsl(212, 90%, 70%)", "shield"],
	[/conjura/, "hsl(43, 90%, 62%)", "aperture"],
	[/adivinh|divina/, "hsl(188, 60%, 64%)", "eye"],
	[/encant/, "hsl(326, 78%, 72%)", "heart"],
	[/ilus/, "hsl(276, 85%, 75%)", "sparkles"],
	[/necro/, "hsl(142, 40%, 58%)", "skull"],
	[/transmut/, "hsl(28, 80%, 64%)", "sync"],
];
export function schoolLook(school: string | undefined): {
	tint: string;
	icon: IconName;
} {
	const found = schools.find(([pattern]) => pattern.test(fold(school ?? "")));
	return found
		? { tint: found[1], icon: found[2] }
		: { tint: color.primary, icon: "sparkles" };
}

const bannerTints = [
	"hsl(356, 70%, 56%)",
	"hsl(212, 75%, 60%)",
	"hsl(142, 45%, 48%)",
	"hsl(41, 80%, 56%)",
	"hsl(276, 60%, 64%)",
	"hsl(188, 55%, 50%)",
];
export const bannerTint = (name: string) => pick(name, bannerTints);
