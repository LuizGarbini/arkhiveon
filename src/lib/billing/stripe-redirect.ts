import { getSupabase } from "@/lib/supabase";

type StripePage = "stripe-checkout" | "stripe-portal";

const FALLBACK: Record<StripePage, string> = {
	"stripe-checkout": "Não foi possível iniciar o pagamento.",
	"stripe-portal": "Não foi possível abrir a sua assinatura.",
};

/** A função responde com `{ error }` em português; o supabase-js só dá a mensagem genérica. */
async function errorMessage(
	error: { context?: unknown },
	fallback: string,
): Promise<string> {
	if (!(error.context instanceof Response)) return fallback;
	try {
		const body: unknown = await error.context.clone().json();
		const message =
			body && typeof body === "object"
				? (body as { error?: unknown }).error
				: null;
		return typeof message === "string" && message ? message : fallback;
	} catch {
		return fallback;
	}
}

/** Endereço da página do Stripe (pagamento ou portal). Lança com texto pronto para a tela. */
export async function getStripePageUrl(page: StripePage): Promise<string> {
	const supabase = getSupabase();
	if (!supabase) throw new Error("Supabase não está configurado.");

	const {
		data: { session },
	} = await supabase.auth.getSession();
	if (!session) throw new Error("Faça login novamente para continuar.");

	const { data, error } = await supabase.functions.invoke<{ url?: string }>(
		page,
		{ body: { origin: window.location.origin } },
	);
	if (error) throw new Error(await errorMessage(error, FALLBACK[page]));
	if (!data?.url) throw new Error(FALLBACK[page]);
	return data.url;
}
