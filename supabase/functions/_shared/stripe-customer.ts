/**
 * stripe-customer — qual cliente do Stripe pertence ao usuário logado.
 *
 * O portal mostra cartão, faturas e cancelamento: escolher o cliente errado
 * exporia a cobrança de outra pessoa. Por isso um cliente marcado com outro
 * usuário nunca é usado, mesmo com o e-mail igual.
 */

import {
	hasOpenSubscription,
	stripeId,
	type SubscriptionLike,
} from "./stripe-plan.ts";

export interface BillingUser {
	id: string;
	email?: string;
	email_confirmed_at?: string;
}

interface CustomerLike {
	id: string;
	metadata?: Record<string, string> | null;
}

interface SubscriptionWithCustomer extends SubscriptionLike {
	customer: unknown;
}

/** Só o que é usado do SDK, para os testes não precisarem do Stripe. */
export interface StripeLookup {
	customers: {
		list(params: {
			email: string;
			limit: number;
		}): Promise<{ data: CustomerLike[] }>;
	};
	subscriptions: {
		list(params: {
			customer: string;
			status: "all";
			limit: number;
		}): Promise<{ data: SubscriptionWithCustomer[] }>;
		search(params: {
			query: string;
			limit: number;
		}): Promise<{ data: SubscriptionWithCustomer[] }>;
	};
}

export async function listSubscriptions(
	stripe: Pick<StripeLookup, "subscriptions">,
	customerId: string,
): Promise<SubscriptionLike[]> {
	const { data } = await stripe.subscriptions.list({
		customer: customerId,
		status: "all",
		limit: 100,
	});
	return data;
}

export interface BillingAccount {
	customerId: string;
	hasOpenSubscription: boolean;
}

/**
 * Procura o cliente do usuário, com preferência para o que tem assinatura em
 * aberto. Vai primeiro pelo e-mail (leitura imediata) e depois pelo id gravado
 * na assinatura, que acha quem trocou de e-mail depois de assinar.
 */
export async function findBillingAccount(
	stripe: StripeLookup,
	user: BillingUser,
): Promise<BillingAccount | null> {
	let first: BillingAccount | null = null;

	// E-mail não confirmado não prova nada sobre quem está logado.
	if (user.email && user.email_confirmed_at) {
		const { data } = await stripe.customers.list({
			email: user.email,
			limit: 100,
		});
		for (const customer of data) {
			const owner = customer.metadata?.supabase_user_id;
			if (owner && owner !== user.id) continue;
			const subscriptions = await listSubscriptions(stripe, customer.id);
			// Cliente sem marca, mas com assinatura de outro usuário: não é dele.
			const belongsToOther = subscriptions.some((item) => {
				const subscriber = item.metadata?.supabase_user_id;
				return subscriber && subscriber !== user.id;
			});
			if (belongsToOther) continue;
			const account = {
				customerId: customer.id,
				hasOpenSubscription: hasOpenSubscription(subscriptions),
			};
			if (account.hasOpenSubscription) return account;
			first ??= account;
		}
	}

	// O id vem do token já validado; a checagem evita montar uma busca inválida.
	if (/^[0-9a-f-]{36}$/i.test(user.id)) {
		const { data } = await stripe.subscriptions.search({
			query: `metadata['supabase_user_id']:'${user.id}'`,
			limit: 100,
		});
		const open = data.find((item) => hasOpenSubscription([item]));
		const customerId = stripeId((open ?? data[0])?.customer);
		if (customerId && (open || !first))
			return { customerId, hasOpenSubscription: Boolean(open) };
	}

	return first;
}
