// Endereços do ensaio. O padrão é o ambiente local; nada aqui aponta para produção.
// A chave abaixo é a chave pública de demonstração que todo Supabase local usa
// (`supabase start` a imprime): não é segredo e não abre nenhum projeto real.
const CHAVE_PUBLICA_DE_DEMONSTRACAO =
	"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

export const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:5204";
export const SUPABASE_URL =
	process.env.E2E_SUPABASE_URL || "http://127.0.0.1:56321";
export const SUPABASE_ANON_KEY =
	process.env.E2E_SUPABASE_ANON_KEY || CHAVE_PUBLICA_DE_DEMONSTRACAO;

const ENDERECOS_LOCAIS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** A suíte cria contas e campanhas: só roda contra um Supabase desta máquina. */
export function exigirSupabaseLocal() {
	const { hostname } = new URL(SUPABASE_URL);
	if (ENDERECOS_LOCAIS.has(hostname)) return;
	throw new Error(
		`E2E_SUPABASE_URL aponta para ${hostname}. A suíte grava dados fictícios e só roda contra o Supabase local.`,
	);
}
