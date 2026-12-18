import type { Character, InventoryItem, Spell } from "../store/types";
import {
	calculateDefesa,
	calculatePE,
	calculatePV,
	calculateSAN,
	nexToLevel,
	type OrdemClasse,
} from "./calculations";
import { ordemItemSpaces } from "./carry";
import { ordemPatenteInfo, parseOrdemCategory } from "./patente";
import { ordemAttributesToSheet, ordemSystemFields } from "./sheet-data";

export interface CrisExportJson {
	nome?: string;
	agentName?: string;
	name?: string;
	playerName?: string;
	jogador?: string;
	nex?: number | string;
	classe?: string;
	trilha?: string;
	origem?: string;
	patente?: string;
	atributos?: {
		agi?: number;
		for?: number;
		int?: number;
		pre?: number;
		vig?: number;
		agilidade?: number;
		forca?: number;
		intelecto?: number;
		presenca?: number;
		vigor?: number;
	};
	pv?: { max?: number; atual?: number; current?: number };
	san?: { max?: number; atual?: number; current?: number };
	pe?: { max?: number; atual?: number; current?: number };
	pericias?: Record<string, number | string>;
	rituais?: Array<{
		nome?: string;
		name?: string;
		circulo?: number;
		elemento?: string;
		execucao?: string;
		alcance?: string;
		alvo?: string;
		duracao?: string;
		resistencia?: string;
		efeito?: string;
	}>;
	inventario?: Array<{
		nome?: string;
		name?: string;
		categoria?: number | string;
		espaco?: number;
		espacos?: number;
		descricao?: string;
	}>;
	fotoUrl?: string;
	imageUrl?: string;
}

function ritualsToSpells(rituais: CrisExportJson["rituais"]): Spell[] {
	if (!Array.isArray(rituais)) return [];
	return rituais.map((ritual) => ({
		id: crypto.randomUUID(),
		system: "ordem",
		name: ritual.nome || ritual.name || "Ritual",
		level: Math.max(1, Math.min(4, Math.trunc(Number(ritual.circulo)) || 1)),
		school: ritual.elemento || "",
		casting_time: ritual.execucao || "",
		range: ritual.alcance || "",
		components: "",
		duration: ritual.duracao || "",
		description: [
			ritual.alvo && `Alvo: ${ritual.alvo}`,
			ritual.resistencia && `Resistência: ${ritual.resistencia}`,
			ritual.efeito,
		]
			.filter(Boolean)
			.join("\n"),
	}));
}

/** Categoria e espaços contam no limite da patente e na carga. */
function inventoryToSheet(
	inventario: CrisExportJson["inventario"],
): InventoryItem[] {
	if (!Array.isArray(inventario)) return [];
	return inventario.map((item) => {
		const spaces = item.espacos ?? item.espaco;
		return {
			id: crypto.randomUUID(),
			name: item.nome || item.name || "Item",
			quantity: 1,
			weightLbs: 0,
			spaces: ordemItemSpaces({ spaces }),
			ordemCategory: parseOrdemCategory(item.categoria),
			location: "backpack",
			category: "gear",
			description: item.descricao ?? "",
		};
	});
}

/**
 * Converte um arquivo JSON do C.R.I.S. para a estrutura de Character do RPG Notes
 */
export function parseCrisCharacterJson(jsonInput: unknown): Partial<Character> {
	const raw = (jsonInput ?? {}) as CrisExportJson;

	const characterName = raw.nome || raw.agentName || raw.name || "Novo Agente";
	const playerName = raw.jogador || raw.playerName || "";

	const rawNex = Number.parseInt(String(raw.nex ?? "5"), 10);
	const nex = Number.isNaN(rawNex) ? 5 : Math.max(5, Math.min(99, rawNex));

	const rawClasse = (raw.classe || "combatente").toLowerCase();
	let classe: OrdemClasse = "combatente";
	if (rawClasse.includes("ocultista")) classe = "ocultista";
	else if (rawClasse.includes("especialista")) classe = "especialista";

	const agi = raw.atributos?.agi ?? raw.atributos?.agilidade ?? 1;
	const forca = raw.atributos?.for ?? raw.atributos?.forca ?? 1;
	const int = raw.atributos?.int ?? raw.atributos?.intelecto ?? 1;
	const pre = raw.atributos?.pre ?? raw.atributos?.presenca ?? 1;
	const vig = raw.atributos?.vig ?? raw.atributos?.vigor ?? 1;

	const pvMax = raw.pv?.max ?? calculatePV(classe, vig, nex);
	const pvAtual = raw.pv?.atual ?? raw.pv?.current ?? pvMax;

	const sanMax = raw.san?.max ?? calculateSAN(classe, nex);
	const sanAtual = raw.san?.atual ?? raw.san?.current ?? sanMax;

	const peMax = raw.pe?.max ?? calculatePE(classe, pre, nex);
	const peAtual = raw.pe?.atual ?? raw.pe?.current ?? peMax;

	const defesa = calculateDefesa(agi);

	const atributos = { agi, for: forca, int, pre, vig };
	const patente = ordemPatenteInfo(raw.patente).value;
	// As perícias de Ordem ainda não têm bloco próprio: ficam no campo de texto
	// e nas notas, para não se perderem.
	const skills = Object.entries(raw.pericias ?? {})
		.map(([name, value]) => `${name}: ${value}`)
		.join(", ");

	const customFields: Record<string, unknown> = {
		nex,
		origem: raw.origem || "",
		patente,
		atributos,
		defesa,
		pericias: raw.pericias || {},
		rituais: raw.rituais || [],
		inventario: raw.inventario || [],
	};

	return {
		characterName,
		playerName,
		system: "ordem",
		race: raw.origem || "Agente da Ordem",
		class: classe,
		subclass: raw.trilha || "",
		level: nexToLevel(nex),
		health: pvAtual,
		healthMax: pvMax,
		sanity: sanAtual,
		sanityMax: sanMax,
		effort: peAtual,
		effortMax: peMax,
		armorClass: defesa,
		...ordemAttributesToSheet(atributos),
		systemFields: ordemSystemFields({
			nex,
			origem: raw.origem,
			trilha: raw.trilha,
			patente,
			pe: peAtual,
			peMax,
			defesa,
		}),
		spellsList: ritualsToSpells(raw.rituais),
		inventoryList: inventoryToSheet(raw.inventario),
		skills,
		imageUrl: raw.fotoUrl || raw.imageUrl || "",
		notes: `Ficha importada do C.R.I.S.\nPatente: ${raw.patente || "Recruta"}\nNEX: ${nex}%${skills ? `\nPerícias: ${skills}` : ""}`,
		customFields,
	};
}
