/**
 * Regras e Automações de Cálculo de Ordem Paranormal RPG
 * Compatível com as regras oficiais da Jambô Editora e o C.R.I.S.
 */

export type OrdemClasse = "combatente" | "especialista" | "ocultista";

export type OrdemPatente =
	| "recruta"
	| "operador"
	| "agente_especial"
	| "oficial_operacoes"
	| "agente_elite";

export type OrdemElemento =
	| "sangue"
	| "morte"
	| "conhecimento"
	| "energia"
	| "medo";

export type GrauTreinamento =
	| "nao_treinado"
	| "treinado"
	| "veterano"
	| "expert";

export interface OrdemAtributos {
	agi: number; // Agilidade
	for: number; // Força
	int: number; // Intelecto
	pre: number; // Presença
	vig: number; // Vigor
}

export interface OrdemRecursos {
	pvMax: number;
	pvAtual: number;
	sanMax: number;
	sanAtual: number;
	peMax: number;
	peAtual: number;
}

/** Nível equivalente ao NEX: um a cada 5%, e NEX 99% é o 20º. */
export function nexToLevel(nex: number): number {
	if (nex >= 99) return 20;
	return Math.max(1, Math.floor(nex / 5));
}

/** NEX de cada nível: 5% por nível, e o 20º é 99%. */
export function levelToNex(level: number): number {
	const safe = Number.isFinite(level) ? Math.trunc(level) : 1;
	return safe >= 20 ? 99 : Math.max(1, safe) * 5;
}

/**
 * Retorna os incrementos de nível por 5% de NEX
 */
function getLevelSteps(nex: number): number {
	return nexToLevel(nex);
}

/**
 * Calcula PV Máximo por Classe, Vigor e NEX%
 */
export function calculatePV(
	classe: OrdemClasse,
	vig: number,
	nex: number,
): number {
	const steps = getLevelSteps(nex);
	const baseVig = Math.max(0, vig);

	switch (classe) {
		case "combatente":
			// NEX 5%: 20 + VIG | +5% NEX: +4 + VIG
			return 20 + baseVig + (steps - 1) * (4 + baseVig);
		case "especialista":
			// NEX 5%: 16 + VIG | +5% NEX: +3 + VIG
			return 16 + baseVig + (steps - 1) * (3 + baseVig);
		case "ocultista":
			// NEX 5%: 12 + VIG | +5% NEX: +2 + VIG
			return 12 + baseVig + (steps - 1) * (2 + baseVig);
		default:
			return 12 + baseVig + (steps - 1) * (2 + baseVig);
	}
}

/**
 * Calcula Sanidade Máxima por Classe e NEX%
 */
export function calculateSAN(classe: OrdemClasse, nex: number): number {
	const steps = getLevelSteps(nex);

	switch (classe) {
		case "combatente":
			// NEX 5%: 12 | +5% NEX: +3
			return 12 + (steps - 1) * 3;
		case "especialista":
			// NEX 5%: 16 | +5% NEX: +4
			return 16 + (steps - 1) * 4;
		case "ocultista":
			// NEX 5%: 20 | +5% NEX: +5
			return 20 + (steps - 1) * 5;
		default:
			return 12 + (steps - 1) * 3;
	}
}

/**
 * Calcula PE (Pontos de Esforço) Máximo por Classe, Presença e NEX%
 */
export function calculatePE(
	classe: OrdemClasse,
	pre: number,
	nex: number,
): number {
	const steps = getLevelSteps(nex);
	const basePre = Math.max(0, pre);

	switch (classe) {
		case "combatente":
			// NEX 5%: 2 + PRE | +5% NEX: +2 + PRE
			return 2 + basePre + (steps - 1) * (2 + basePre);
		case "especialista":
			// NEX 5%: 3 + PRE | +5% NEX: +3 + PRE
			return 3 + basePre + (steps - 1) * (3 + basePre);
		case "ocultista":
			// NEX 5%: 4 + PRE | +5% NEX: +4 + PRE
			return 4 + basePre + (steps - 1) * (4 + basePre);
		default:
			return 2 + basePre + (steps - 1) * (2 + basePre);
	}
}

/**
 * Calcula Defesa Base = 10 + Agilidade + Bônus de Equipamento + Outros
 */
export function calculateDefesa(
	agi: number,
	bonusEquipamento = 0,
	outros = 0,
): number {
	return 10 + Math.max(0, agi) + bonusEquipamento + outros;
}

/**
 * Esquiva = Defesa Base + Bônus da Perícia Reflexos
 */
export function calculateEsquiva(
	defesaBase: number,
	bonusReflexos = 0,
): number {
	return defesaBase + bonusReflexos;
}

/**
 * Bloqueio = Redução de Dano (RD) igual ao bônus da Perícia Fortitude
 */
export function calculateBloqueio(bonusFortitude = 0): number {
	return Math.max(0, bonusFortitude);
}

/**
 * Limite de carga = 5 espaços por ponto de Força (2 espaços com Força 0)
 */
export function calculateLimiteCarga(forca: number): number {
	return forca > 0 ? forca * 5 : 2;
}

/**
 * DT dos rituais = 10 + limite de PE por turno + Presença
 */
export function calculateDTRitual(nex: number, presenca: number): number {
	return 10 + calculatePETurno(nex) + Math.max(0, presenca);
}

/**
 * Retorna o limite de PE por turno = NEX / 5% (Mínimo 1)
 */
export function calculatePETurno(nex: number): number {
	return nexToLevel(nex);
}

/**
 * Retorna a quantidade de Pontos de Aumento de Atributo ganhos por NEX (NEX 20%, 50%, 80%, 95%)
 */
export function getBonusAttributePointsFromNex(nex: number): number {
	let points = 0;
	if (nex >= 20) points += 1;
	if (nex >= 50) points += 1;
	if (nex >= 80) points += 1;
	if (nex >= 95) points += 1;
	return points;
}

/**
 * Retorna o Círculo Máximo de Rituais acessível pelo NEX%
 */
export function getMaxRitualCircle(nex: number): number {
	if (nex >= 85) return 4;
	if (nex >= 55) return 3;
	if (nex >= 25) return 2;
	if (nex >= 5) return 1;
	return 0;
}

/**
 * Retorna o limite de Grau de Treinamento liberado pelo NEX%
 */
export function getMaxSkillTrainingDegree(nex: number): GrauTreinamento {
	if (nex >= 70) return "expert";
	if (nex >= 35) return "veterano";
	if (nex >= 5) return "treinado";
	return "nao_treinado";
}

/**
 * Converte Grau de Treinamento para o bônus numérico (+0, +5, +10, +15)
 */
export function trainingDegreeToBonus(degree: GrauTreinamento): number {
	switch (degree) {
		case "treinado":
			return 5;
		case "veterano":
			return 10;
		case "expert":
			return 15;
		default:
			return 0;
	}
}

/**
 * Simula a rolagem de dados para Ordem Paranormal.
 * Regra: Rola X d20 (X = valor do Atributo) e pega o MAIOR.
 * Regra de Atributo Zero: Se Atributo for 0, rola 2d20 e pega o MENOR.
 */
export function rollOrdemD20(
	attributeScore: number,
	bonus = 0,
): {
	dice: number[];
	selectedDie: number;
	total: number;
	isZeroAttributeRule: boolean;
} {
	if (attributeScore <= 0) {
		// Regra de Atributo 0: Rola 2d20 e pega o MENOR
		const d1 = Math.floor(Math.random() * 20) + 1;
		const d2 = Math.floor(Math.random() * 20) + 1;
		const selectedDie = Math.min(d1, d2);
		return {
			dice: [d1, d2],
			selectedDie,
			total: selectedDie + bonus,
			isZeroAttributeRule: true,
		};
	}

	const diceCount = Math.max(1, attributeScore);
	const dice: number[] = [];
	for (let i = 0; i < diceCount; i++) {
		dice.push(Math.floor(Math.random() * 20) + 1);
	}
	const selectedDie = Math.max(...dice);
	return {
		dice,
		selectedDie,
		total: selectedDie + bonus,
		isZeroAttributeRule: false,
	};
}
