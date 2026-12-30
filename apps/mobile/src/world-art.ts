import { fold, type IconName, read } from "./entities";
import { color } from "./theme";

const words = (entity: object, keys: string[]) =>
	fold(keys.map((key) => read(entity, key)).join(" "));

const things: [RegExp, IconName][] = [
	[/pocao|pocoes|elixir|frasco|veneno|unguent/, "OwnPotion"],
	[/grimorio|livro|tomo|diario|pergaminho/, "RpgTome"],
	[/mapa/, "RpgMap"],
	[/carta|document|bilhete/, "OwnLetter"],
	[/armadura|escudo|cota|elmo|manto|capa\b|colete|protec/, "OwnShield"],
	[
		/arma|espada|lamina|adaga|faca|machado|arco|lanca|martelo|maca\b|revolver|pistola|rifle|municao/,
		"OwnSword",
	],
	[/cajado|varinha|orbe|cetro|foco/, "OwnMagic"],
	[
		/amuleto|colar|medalh|broche|joia|anel|coroa|gema|cristal|pedra|fragmento/,
		"OwnGem",
	],
];

/** O tipo do objeto diz mais do que o nome. */
export function itemIcon(entity: object): IconName {
	for (const text of [words(entity, ["type"]), words(entity, ["name"])]) {
		const found = things.find(([pattern]) => pattern.test(text));
		if (found) return found[1];
	}
	return "RpgChest";
}

// ── Cores com significado ────────────────────────────────────────────

/** A mesma cor, com transparência. */
export const fade = (tint: string, alpha: number) =>
	tint.replace(/^hsla?\(([^)]*)\)$/, (_, parts: string) => {
		const [h, s, l] = parts.split(",");
		return `hsla(${h},${s},${l}, ${alpha})`;
	});

/** Só o que é raro de verdade ganha cor. */
const rarityTints: Record<string, string> = {
	lendario: "hsl(36, 95%, 62%)",
	artefato: "hsl(36, 95%, 62%)",
};
export const rarityTint = (item: object) =>
	rarityTints[fold(read(item, "rarity"))] ?? color.mutedForeground;

export const attitudeTints: Record<string, string> = {
	hostile: color.destructive,
	unfriendly: color.mutedForeground,
	neutral: color.mutedForeground,
	friendly: color.mutedForeground,
	ally: color.mutedForeground,
};
export const dangerTints: Record<string, string> = {
	seguro: color.mutedForeground,
	baixo: color.mutedForeground,
	moderado: color.mutedForeground,
	alto: color.destructive,
	mortal: color.destructive,
};

/** Elementos de Ordem Paranormal e escolas de D&D. */
const schools: [RegExp, IconName][] = [
	[/sangue/, "water"],
	[/morte/, "skull"],
	[/conhecimento/, "eye"],
	[/energia/, "flash"],
	[/medo/, "alert-circle"],
	[/evoca/, "flame"],
	[/abjura/, "shield"],
	[/conjura/, "aperture"],
	[/adivinh|divina/, "eye"],
	[/encant/, "heart"],
	[/ilus/, "sparkles"],
	[/necro/, "skull"],
	[/transmut/, "sync"],
];
export function schoolLook(school: string | undefined): {
	tint: string;
	icon: IconName;
} {
	const found = schools.find(([pattern]) => pattern.test(fold(school ?? "")));
	// O desenho já diz a escola; a cor fica para o que pede atenção.
	return { tint: color.mutedForeground, icon: found?.[1] ?? "sparkles" };
}
