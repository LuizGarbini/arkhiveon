import { randomUUID } from "node:crypto";
import {
	type BrowserContext,
	test as base,
	expect,
	type Page,
} from "@playwright/test";
import {
	createClient,
	type Session,
	type SupabaseClient,
} from "@supabase/supabase-js";
import {
	BASE_URL,
	exigirSupabaseLocal,
	SUPABASE_ANON_KEY,
	SUPABASE_URL,
} from "./ambiente";

/** Conta fictícia do ensaio, com um cliente Supabase já autenticado como ela. */
export interface Conta {
	id: string;
	nome: string;
	email: string;
	sessao: Session;
	cliente: SupabaseClient;
}

export interface CampanhaDeEnsaio {
	id: string;
	nome: string;
}

/** Nomes únicos por execução: rodar de novo nunca esbarra no que já existe. */
export function sufixo() {
	return randomUUID().slice(0, 8);
}

function ou<T>(
	resposta: { data: T; error: { message: string } | null },
	etapa: string,
): T {
	if (resposta.error) throw new Error(`${etapa}: ${resposta.error.message}`);
	return resposta.data;
}

/** Cria uma conta fictícia (`<papel>-e2e-<aleatório>@exemplo.test`) no Supabase local. */
export async function criarConta(papel: string): Promise<Conta> {
	exigirSupabaseLocal();
	const cliente = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
		auth: { persistSession: false, autoRefreshToken: false },
	});
	const nome = `${papel} ${sufixo()}`;
	const email = `${papel}-e2e-${sufixo()}@exemplo.test`;
	const { user, session } = ou(
		await cliente.auth.signUp({
			email,
			password: randomUUID(),
			options: { data: { full_name: nome } },
		}),
		"criar conta",
	);
	if (!user || !session) {
		throw new Error(
			"criar conta: o Supabase local não devolveu sessão (a confirmação de e-mail precisa estar desligada).",
		);
	}
	return { id: user.id, nome, email, sessao: session, cliente };
}

/** Mundo + campanha do mestre, direto no banco, para os testes que não são sobre criar campanha. */
export async function criarCampanha(
	mestre: Conta,
	nome = `Campanha E2E ${sufixo()}`,
): Promise<CampanhaDeEnsaio> {
	const mundoId = randomUUID();
	const id = randomUUID();
	ou(
		await mestre.cliente.from("worlds").insert({
			id: mundoId,
			owner_user_id: mestre.id,
			name: `Mundo E2E ${sufixo()}`,
		}),
		"criar mundo",
	);
	ou(
		await mestre.cliente.from("campaigns").insert({
			id,
			owner_id: mestre.id,
			world_id: mundoId,
			name: nome,
			system: "dnd5e",
		}),
		"criar campanha",
	);
	// O banco cria sozinho o vínculo do mestre (trigger da tabela campaigns).
	return { id, nome };
}

/** Convite + entrada do jogador pelo banco, para os testes que não são sobre o convite. */
export async function colocarJogadorNaCampanha(
	mestre: Conta,
	jogador: Conta,
	campanha: CampanhaDeEnsaio,
) {
	ou(
		await mestre.cliente.from("invites").insert({
			campaign_id: campanha.id,
			email: jogador.email,
			role: "viewer",
			invited_by: mestre.id,
		}),
		"convidar jogador",
	);
	ou(
		await jogador.cliente.rpc("join_campaign_via_link", {
			p_campaign_id: campanha.id,
		}),
		"entrar na campanha",
	);
}

// Chave em que o supabase-js guarda a sessão: `sb-<primeiro rótulo do host>-auth-token`.
const CHAVE_DA_SESSAO = `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`;

const ORIGENS_DO_ENSAIO = new Set([
	new URL(BASE_URL).origin,
	new URL(SUPABASE_URL).origin,
]);

/** Respostas de erro esperadas no ambiente local, que não são falha do app. */
const RUIDO_CONHECIDO = [
	// A migration do console de administração não é aplicada no banco local.
	/\/rpc\/get_my_admin_capabilities/,
];

/**
 * Espera o registro chegar ao banco. Várias telas mostram o que foi criado
 * antes de o servidor confirmar: recarregar nesse intervalo cancela a gravação.
 */
export async function esperarNoBanco(
	conta: Conta,
	tabela: "sessions" | "npcs" | "campaign_quests" | "characters",
	campanha: CampanhaDeEnsaio,
) {
	await expect
		.poll(
			async () => {
				const { count } = await conta.cliente
					.from(tabela)
					.select("id", { count: "exact", head: true })
					.eq("campaign_id", campanha.id);
				return count;
			},
			{ message: `registro em ${tabela} gravado no banco` },
		)
		.toBe(1);
}

interface OpcoesDaJanela {
	/** Respostas de erro que fazem parte do fluxo testado (ex.: convite recusado). */
	errosEsperados?: RegExp[];
}

type AbrirComo = (conta: Conta, opcoes?: OpcoesDaJanela) => Promise<Page>;

export const test = base.extend<{ abrirComo: AbrirComo }>({
	/**
	 * Abre uma janela já autenticada como a conta. Ao fim do teste, qualquer
	 * exceção de página ou resposta de erro do Supabase reprova o teste.
	 */
	abrirComo: async ({ browser }, use, info) => {
		const contextos: BrowserContext[] = [];
		const problemas: string[] = [];

		await use(async (conta, opcoes = {}) => {
			const ignorar = [...RUIDO_CONHECIDO, ...(opcoes.errosEsperados ?? [])];
			const contexto = await browser.newContext();
			contextos.push(contexto);
			// Só na primeira carga da aba: sair da conta continua funcionando.
			await contexto.addInitScript(
				({ chave, sessao }) => {
					if (sessionStorage.getItem("e2e-sessao")) return;
					sessionStorage.setItem("e2e-sessao", "1");
					localStorage.setItem(chave, sessao);
				},
				{ chave: CHAVE_DA_SESSAO, sessao: JSON.stringify(conta.sessao) },
			);
			// Nada sai da máquina: fontes, métricas e afins ficam de fora.
			await contexto.route(
				(url) =>
					url.protocol.startsWith("http") && !ORIGENS_DO_ENSAIO.has(url.origin),
				(rota) => rota.abort(),
			);
			const pagina = await contexto.newPage();
			pagina.on("pageerror", (erro) => {
				problemas.push(`[${conta.email}] exceção na página: ${erro.message}`);
			});
			pagina.on("response", (resposta) => {
				const url = resposta.url();
				if (resposta.status() < 400 || !url.startsWith(SUPABASE_URL)) return;
				if (ignorar.some((ruido) => ruido.test(url))) return;
				problemas.push(
					`[${conta.email}] ${resposta.status()} ${resposta.request().method()} ${url}`,
				);
			});
			return pagina;
		});

		for (const contexto of contextos) await contexto.close();
		// Teste que se declarou `fixme` no meio do caminho já explicou o erro.
		if (info.expectedStatus === "skipped") return;
		expect(problemas, "erros inesperados durante o teste").toEqual([]);
	},
});

export { expect };
