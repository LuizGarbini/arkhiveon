import { levelToNex } from "@/lib/ordem/calculations";

type Labeled = {
	system?: string;
	race?: string;
	class?: string;
	level?: number;
};

/** Sistemas cujo livro chama a classe de armadura de Defesa. */
const DEFENSE_SYSTEMS = new Set(["ordem", "tormenta20"]);

/** Nome do número de defesa na ficha: CA, ou Defesa onde o livro chama assim. */
export function armorLabel(system: string | undefined): string {
	return system && DEFENSE_SYSTEMS.has(system) ? "Defesa" : "CA";
}

/** "Nível 3"; em Ordem Paranormal o avanço é contado em NEX. */
export function levelLabel(character: Labeled): string | null {
	if (!character.level) return null;
	return character.system === "ordem"
		? `NEX ${levelToNex(character.level)}%`
		: `Nível ${character.level}`;
}

/** Linha sob o nome: origem ou raça, classe e nível. */
export function sheetSummaryLine(character: Labeled): string {
	const role = character.class?.trim() ?? "";
	return [
		character.race,
		// Ordem grava a classe em minúsculas (valor do seletor).
		character.system === "ordem"
			? role.charAt(0).toUpperCase() + role.slice(1)
			: character.class,
		levelLabel(character),
	]
		.filter(Boolean)
		.join(" · ");
}
