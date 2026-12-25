/**
 * Texto de erro para pessoas. Mensagens escritas pelo app (em português, sem
 * jargão) passam; texto técnico (Supabase, rede, JavaScript, HTTP) vira a
 * mensagem de reserva de quem chama. A mensagem crua continua no console.
 */

/** Sinais de texto técnico: banco, rede, JavaScript, HTTP, prefixos de log. */
const TECHNICAL_PATTERN =
	/violates|duplicate key|permission denied|row-level security|foreign key|null value|not-null|relation "|column "|does not exist|syntax error|failed to fetch|networkerror|load failed|timed? ?out|econn|jwt|pgrst|\bhint:|\[object|^\s*\[|typeerror|referenceerror|unexpected token|undefined|\bnull\b|\bhttps?:\/\/|\bHTTP \d{3}\b|\b(status|code) \d{3}\b/i;

/** Frases típicas de erro em inglês (bibliotecas, navegador, Android). */
const ENGLISH_PATTERN =
	/\b(the|failed|cannot|can't|could not|unable|error|invalid|not found|denied|unknown|unexpected|request|response)\b/i;

/** "Erro ao criar campanha: <detalhe técnico>" (formato antigo das slices). */
const ACTION_PREFIX_PATTERN = /^(?:erro|falha) ao ([^:]{3,60}):/i;

const MAX_LENGTH = 200;

export function isTechnicalErrorText(text: string): boolean {
	return TECHNICAL_PATTERN.test(text) || ENGLISH_PATTERN.test(text);
}

/**
 * Mensagem do erro quando ela foi escrita para pessoas; senão, `fallback`.
 * Aceita Error, string ou objetos com `message` (erros do Supabase).
 */
export function errorMessageForPeople(
	error: unknown,
	fallback: string,
): string {
	const raw = rawMessage(error).trim().replace(/\s+/g, " ");
	if (!raw || raw.length > MAX_LENGTH) return fallback;

	const action = ACTION_PREFIX_PATTERN.exec(raw)?.[1];
	if (action) {
		const verb = action
			.trim()
			.replace(/^deletar\b/i, "excluir")
			.toLowerCase();
		return `Não foi possível ${verb}. Confira a conexão e tente de novo.`;
	}

	return isTechnicalErrorText(raw) ? fallback : raw;
}

function rawMessage(error: unknown): string {
	if (typeof error === "string") return error;
	if (error instanceof Error) return error.message;
	if (
		typeof error === "object" &&
		error !== null &&
		"message" in error &&
		typeof error.message === "string"
	) {
		return error.message;
	}
	return "";
}
