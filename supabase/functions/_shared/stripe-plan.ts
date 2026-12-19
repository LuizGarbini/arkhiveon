/**
 * stripe-plan — o que cada evento do Stripe faz com o plano do usuário.
 *
 * Sem dependência de Deno: roda nas Edge Functions do Stripe e nos testes do
 * Vitest. O acesso ao Stripe e ao banco é injetado. Falha de leitura ou de
 * gravação vira 500, para o Stripe reenviar o evento (200 faz ele desistir).
 */

export type Plan = "pro" | "free";

export interface StripeEventLike {
	type: string;
	data: { object: unknown };
}

export interface PlanChange {
	userId: string;
	plan: Plan;
}

export interface WebhookResult {
	status: number;
	body: Record<string, unknown>;
}

function field(value: unknown, key: string): unknown {
	return value && typeof value === "object"
		? (value as Record<string, unknown>)[key]
		: undefined;
}

function nonEmptyString(value: unknown): string | null {
	return typeof value === "string" && value.length > 0 ? value : null;
}

/** Cliente do Stripe: vem como id ou como objeto expandido. */
export function stripeId(value: unknown): string | null {
	return nonEmptyString(value) ?? nonEmptyString(field(value, "id"));
}

export interface SubscriptionLike {
	status: string;
	metadata?: Record<string, string> | null;
}

/**
 * Situações que mantêm o Pro. `past_due` entra porque é o prazo em que o Stripe
 * ainda tenta cobrar de novo; quando desiste, a assinatura vira `canceled` ou
 * `unpaid` e o plano volta ao grátis.
 */
const PRO_STATUSES = new Set(["active", "trialing", "past_due"]);

/**
 * Assinaturas que ainda existem para o Stripe. Com uma delas, abrir outro
 * checkout cobraria o mestre duas vezes: ele vai para o portal.
 */
const OPEN_STATUSES = new Set([...PRO_STATUSES, "unpaid", "paused"]);

export function planFromSubscriptions(
	subscriptions: readonly SubscriptionLike[],
): Plan {
	return subscriptions.some((item) => PRO_STATUSES.has(item.status))
		? "pro"
		: "free";
}

export function hasOpenSubscription(
	subscriptions: readonly SubscriptionLike[],
): boolean {
	return subscriptions.some((item) => OPEN_STATUSES.has(item.status));
}

/** Eventos que podem mudar o plano. O resto é respondido com 200 e ignorado. */
const PLAN_EVENTS = new Set([
	"checkout.session.completed",
	"customer.subscription.created",
	"customer.subscription.updated",
	"customer.subscription.deleted",
	"customer.subscription.paused",
	"customer.subscription.resumed",
]);

/** De quem é o evento: usuário do app e cliente do Stripe. */
export function ownerFromEvent(
	event: StripeEventLike,
): { userId: string; customerId: string } | null {
	if (!PLAN_EVENTS.has(event.type)) return null;
	const object = event.data.object;
	const userId = nonEmptyString(
		event.type === "checkout.session.completed"
			? field(object, "client_reference_id")
			: field(field(object, "metadata"), "supabase_user_id"),
	);
	const customerId = stripeId(field(object, "customer"));
	return userId && customerId ? { userId, customerId } : null;
}

export interface WebhookDeps {
	/** Todas as assinaturas do cliente, como estão no Stripe agora. */
	loadSubscriptions: (customerId: string) => Promise<SubscriptionLike[]>;
	upsertPlan: (change: PlanChange) => Promise<{ message: string } | null>;
}

/**
 * O evento só avisa que algo mudou. O plano sai do estado atual no Stripe, não
 * do conteúdo do evento: assim um evento repetido, atrasado ou fora de ordem
 * grava sempre o valor certo, e encerrar uma assinatura duplicada não rebaixa
 * quem ainda tem outra ativa.
 */
export async function handleStripeEvent(
	event: StripeEventLike,
	{ loadSubscriptions, upsertPlan }: WebhookDeps,
	log: Pick<Console, "error" | "log" | "warn"> = console,
): Promise<WebhookResult> {
	if (!PLAN_EVENTS.has(event.type)) {
		log.log(`Unhandled event type: ${event.type}`);
		return { status: 200, body: { received: true } };
	}

	const owner = ownerFromEvent(event);
	if (!owner) {
		// Reenviar não ajuda: o evento não diz de quem é. Fica no log.
		log.error(`${event.type}: evento sem o id do usuário ou do cliente.`);
		return { status: 200, body: { received: true, skipped: "no_user" } };
	}

	let plan: Plan;
	try {
		const subscriptions = await loadSubscriptions(owner.customerId);
		plan = planFromSubscriptions(
			subscriptions.filter(
				(item) => item.metadata?.supabase_user_id === owner.userId,
			),
		);
	} catch (err) {
		// Sem saber a situação, não muda o plano: 500 faz o Stripe reenviar.
		log.error(
			"Failed to read subscriptions:",
			err instanceof Error ? err.message : "unknown",
		);
		return { status: 500, body: { error: "Subscription lookup failed." } };
	}

	const error = await upsertPlan({ userId: owner.userId, plan });
	if (error) {
		log.error(`Failed to set plan ${plan}:`, error.message);
		return { status: 500, body: { error: "Plan update failed." } };
	}
	log.log(`User ${owner.userId} set to ${plan}.`);
	return { status: 200, body: { received: true } };
}

/**
 * Para onde o Stripe devolve o usuário depois do checkout. Só vale um endereço
 * http(s) que esteja na lista permitida (usa apenas a origem, sem caminho nem
 * parâmetros); qualquer outra coisa cai no endereço do app. Lista vazia
 * aceita só o próprio `fallback`.
 */
export function resolveReturnOrigin(
	requested: unknown,
	fallback: string,
	allowed: readonly string[] = [],
): string {
	if (typeof requested !== "string") return fallback;
	try {
		const url = new URL(requested);
		if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
		const permitted = new Set(
			[fallback, ...allowed].map((item) => {
				try {
					return new URL(item).origin;
				} catch {
					return item;
				}
			}),
		);
		return permitted.has(url.origin) ? url.origin : fallback;
	} catch {
		return fallback;
	}
}

/**
 * Endereço de volta a partir do pedido e da configuração. Com APP_URL ou
 * APP_ALLOWED_ORIGINS, só vale o que estiver na lista; sem nenhum dos dois,
 * aceita a origem enviada (validada, sem caminho).
 */
export function returnOriginFromConfig(
	requested: unknown,
	appUrl: string,
	allowedList: string,
): string {
	const allowed = allowedList
		.split(",")
		.map((item) => item.trim())
		.filter(Boolean);
	if (appUrl || allowed.length > 0)
		return resolveReturnOrigin(requested, appUrl || allowed[0], allowed);
	console.warn("APP_URL não configurado; aceitando a origem enviada.");
	return resolveReturnOrigin(
		requested,
		"http://localhost:3000",
		typeof requested === "string" ? [requested] : [],
	);
}
