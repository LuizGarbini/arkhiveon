import type { Respostas } from "./mesa";

export const PASSOS = [
	"nome",
	"papel",
	"sistema",
	"mundo",
	"campanha",
	"personagem",
	"foco",
	"ritmo",
] as const;
export type Passo = (typeof PASSOS)[number];

/** Limites iguais aos de src/lib/onboarding-validation.ts do app web. */
export const NOME_MIN = 2;
export const NOME_MAX = 80;

export const limparNome = (texto: string) => texto.trim().replace(/\s+/g, " ");
export const nomeValido = (texto: string) =>
	limparNome(texto).length >= NOME_MIN;

export function ehPasso(valor: unknown): valor is Passo {
	return PASSOS.some((p) => p === valor);
}

/** Quem só joga dá nome ao personagem; quem mestra dá nome ao mundo e à campanha. */
export function passosPara(papel: Respostas["papel"]): Passo[] {
	const fora: Passo[] =
		papel === "jogador" ? ["mundo", "campanha"] : ["personagem"];
	return PASSOS.filter((p) => !fora.includes(p));
}

export function respondido(passo: Passo, r: Respostas): boolean {
	switch (passo) {
		case "nome":
		case "mundo":
		case "campanha":
		case "personagem":
			return nomeValido(r[passo]);
		case "foco":
			return r.foco.length > 0;
		default:
			return r[passo] !== null;
	}
}

/** O que o Mestre Vinte diz em cada passo, reagindo à resposta anterior. */
export function falaDoPasso(passo: Passo, r: Respostas): string {
	switch (passo) {
		case "nome":
			return "Primeiro, como a mesa chama você?";
		case "papel":
			return `${limparNome(r.nome) || "Olá"}, de que lado do escudo você fica?`;
		case "sistema":
			if (r.papel === "mestre")
				return "Colega de profissão! Qual sistema você mestra?";
			if (r.papel === "jogador")
				return "Boa, alguém precisa rolar os dados. Qual sistema vocês jogam?";
			return "Os dois lados do escudo? Respeito. Qual sistema vocês jogam?";
		case "mundo":
			return "Como se chama o mundo onde tudo acontece?";
		case "campanha":
			return `E qual história vai se passar em ${limparNome(r.mundo) || "seu mundo"}?`;
		case "personagem":
			return "Quem você vai ser nesta mesa?";
		case "foco":
			return "Seja sincero: o que mais se perde na sua mesa?";
		case "ritmo":
			return "Última! Quando vocês costumam jogar?";
	}
}

const IDEIAS: Record<"mundo" | "campanha" | "personagem", readonly string[]> = {
	mundo: [
		"Valdória",
		"As Ilhas Partidas",
		"Nhandara",
		"Costa de Vidro",
		"O Vale Sem Lua",
		"Sertão de Ferro",
	],
	campanha: [
		"O Farol Apagado",
		"Dívida com o Dragão",
		"A Última Caravana",
		"Sete Chaves de Sal",
		"O Rei que Não Dorme",
		"Cinzas no Porto",
	],
	personagem: [
		"Íris Mão-de-Corvo",
		"Baltazar Nó",
		"Tainá do Brejo",
		"Orso Quebra-Sino",
		"Lume",
		"Vesna Três-Luas",
	],
};

export function outraIdeia(passo: keyof typeof IDEIAS, atual: string): string {
	const opcoes = IDEIAS[passo].filter((i) => i !== atual);
	return opcoes[Math.floor(Math.random() * opcoes.length)];
}
