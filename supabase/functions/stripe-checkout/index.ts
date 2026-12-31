import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.8";
import { findBillingAccount } from "../_shared/stripe-customer.ts";
import { returnOriginFromConfig } from "../_shared/stripe-plan.ts";

const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers":
		"authorization, x-client-info, apikey, content-type",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { ...corsHeaders, "Content-Type": "application/json" },
	});
}

serve(async (req) => {
	if (req.method === "OPTIONS") {
		return new Response("ok", { headers: corsHeaders });
	}

	try {
		const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
		const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
		const authHeader = req.headers.get("Authorization") ?? "";

		// Authenticate user
		const supabaseUserClient = createClient(supabaseUrl, supabaseAnonKey, {
			global: { headers: { Authorization: authHeader } },
		});

		const {
			data: { user },
			error: authError,
		} = await supabaseUserClient.auth.getUser();

		if (authError || !user) {
			return jsonResponse({ error: "Unauthorized" }, 401);
		}

		const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
		const stripePriceId = Deno.env.get("STRIPE_PRO_PRICE_ID");

		// Sem o Stripe configurado não existe checkout: nunca promover o usuário
		// sem cobrança (antes havia um "modo de teste" que dava o Pro de graça).
		if (!stripeSecretKey || !stripePriceId) {
			console.error("stripe-checkout: Stripe não configurado.");
			return jsonResponse(
				{ error: "Pagamentos indisponíveis no momento." },
				503,
			);
		}

		// O endereço de volta vem do cliente; a lista permitida decide se vale.
		const body = await req.json().catch(() => ({}));
		const origin = returnOriginFromConfig(
			body?.origin,
			Deno.env.get("APP_URL") ?? "",
			Deno.env.get("APP_ALLOWED_ORIGINS") ?? "",
		);

		// ── Fluxo de produção do Stripe ──────────────────────────────────
		const Stripe = (await import("https://esm.sh/stripe@14.14.0")).default;
		const stripe = new Stripe(stripeSecretKey, {
			apiVersion: "2024-04-10",
			httpClient: Stripe.createFetchHttpClient(),
		});

		const account = await findBillingAccount(stripe, user);

		// Já assina (ou está com pagamento pendente): outro checkout cobraria duas
		// vezes. O portal é onde se paga a fatura em aberto ou se cancela.
		if (account?.hasOpenSubscription) {
			const portal = await stripe.billingPortal.sessions.create({
				customer: account.customerId,
				return_url: `${origin}/billing`,
			});
			return jsonResponse({ url: portal.url });
		}

		const customerId =
			account?.customerId ??
			(
				await stripe.customers.create({
					email: user.email,
					metadata: { supabase_user_id: user.id },
				})
			).id;

		const session = await stripe.checkout.sessions.create({
			customer: customerId,
			client_reference_id: user.id,
			line_items: [{ price: stripePriceId, quantity: 1 }],
			mode: "subscription",
			success_url: `${origin}/billing?success=true`,
			cancel_url: `${origin}/billing?canceled=true`,
			subscription_data: {
				metadata: { supabase_user_id: user.id },
			},
		});

		return jsonResponse({ url: session.url });
	} catch (err) {
		console.error(
			"stripe-checkout error:",
			err instanceof Error ? err.message : "Unknown error",
		);
		return jsonResponse({ error: "Não foi possível iniciar o pagamento." }, 500);
	}
});
