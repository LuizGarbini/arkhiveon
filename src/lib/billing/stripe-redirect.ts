import { edgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { getSupabase } from "@/lib/supabase";

type StripePage = "stripe-checkout" | "stripe-portal";

const FALLBACK: Record<StripePage, string> = {
	"stripe-checkout": "Não foi possível iniciar o pagamento.",
	"stripe-portal": "Não foi possível abrir a sua assinatura.",
};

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
	if (error)
		throw new Error(await edgeFunctionErrorMessage(error, FALLBACK[page]));
	if (!data?.url) throw new Error(FALLBACK[page]);
	return data.url;
}
