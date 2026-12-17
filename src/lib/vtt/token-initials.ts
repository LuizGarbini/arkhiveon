/**
 * Tamanho das duas letras desenhadas no disco do token.
 * A fonte fica em unidades do mapa (o mesmo espaço do raio). O container do
 * mundo é que aplica o zoom: dividir de novo pela escala da câmera faria as
 * letras crescerem na tela quando a mesa afasta.
 */
export function tokenInitialsFontSize(radius: number): number {
	if (!Number.isFinite(radius) || radius <= 0) return 4;
	return Math.max(4, radius * 0.7);
}

/**
 * O fantasma do arrasto (acima da névoa) só desenha iniciais quando o token
 * não tem retrato. Com foto, as letras cobriam o rosto enquanto o token andava.
 */
export function dragGhostShowsInitials(
	avatarUrl: string | null | undefined,
): boolean {
	return !avatarUrl?.trim();
}

const CONNECTORS = new Set([
	"a",
	"as",
	"o",
	"os",
	"e",
	"d",
	"de",
	"da",
	"das",
	"do",
	"dos",
	"the",
	"of",
]);

/**
 * Duas letras que separam uma peça da outra: "Marta Cordame" é MC, "Marujo do
 * Anzol" é MA, "Goblin 2" é G2. Com um nome só, as duas primeiras letras.
 */
export function tokenInitials(name: string): string {
	const words = name
		.split(/[^\p{L}\p{N}]+/u)
		.filter((word) => word && !CONNECTORS.has(word.toLocaleLowerCase("pt-BR")));
	const [first, second] = words;
	const text = second
		? `${[...first][0]}${[...second][0]}`
		: [...(first ?? name.trim())].slice(0, 2).join("");
	return text.toLocaleUpperCase("pt-BR");
}
