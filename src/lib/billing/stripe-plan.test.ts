import { describe, expect, it, vi } from "vitest";
import {
	handleStripeEvent,
	hasOpenSubscription,
	ownerFromEvent,
	type PlanChange,
	planFromSubscriptions,
	resolveReturnOrigin,
	returnOriginFromConfig,
	type SubscriptionLike,
} from "../../../supabase/functions/_shared/stripe-plan";

const quiet = { error: vi.fn(), log: vi.fn(), warn: vi.fn() };
const checkout = (userId: string | null) => ({
	type: "checkout.session.completed",
	data: { object: { client_reference_id: userId, customer: "cus_1" } },
});
const subscription = (type: string, userId?: string) => ({
	type: `customer.subscription.${type}`,
	data: {
		object: {
			customer: "cus_1",
			metadata: userId ? { supabase_user_id: userId } : {},
		},
	},
});
const sub = (status: string, userId = "u1"): SubscriptionLike => ({
	status,
	metadata: { supabase_user_id: userId },
});

/** Roda o evento com as assinaturas que o Stripe teria agora. */
async function run(
	event: Parameters<typeof handleStripeEvent>[0],
	subscriptions: SubscriptionLike[],
	upsertError: { message: string } | null = null,
) {
	const upsertPlan = vi.fn(async (_: PlanChange) => upsertError);
	const loadSubscriptions = vi.fn(async (_: string) => subscriptions);
	const result = await handleStripeEvent(
		event,
		{ loadSubscriptions, upsertPlan },
		quiet,
	);
	return { result, upsertPlan, loadSubscriptions };
}

describe("situação da assinatura", () => {
	it.each([
		["active", "pro"],
		["trialing", "pro"],
		["past_due", "pro"],
		["unpaid", "free"],
		["canceled", "free"],
		["paused", "free"],
		["incomplete", "free"],
		["incomplete_expired", "free"],
	])("%s vale %s", (status, plan) => {
		expect(planFromSubscriptions([sub(status)])).toBe(plan);
	});

	it("sem assinatura é grátis", () => {
		expect(planFromSubscriptions([])).toBe("free");
	});

	it("só assinatura que ainda existe impede outro checkout", () => {
		for (const status of ["active", "past_due", "unpaid", "paused"])
			expect(hasOpenSubscription([sub(status)])).toBe(true);
		for (const status of ["canceled", "incomplete", "incomplete_expired"])
			expect(hasOpenSubscription([sub(status)])).toBe(false);
	});
});

describe("de quem é o evento", () => {
	it("lê o usuário do checkout e da assinatura", () => {
		const owner = { userId: "u1", customerId: "cus_1" };
		expect(ownerFromEvent(checkout("u1"))).toEqual(owner);
		expect(ownerFromEvent(subscription("updated", "u1"))).toEqual(owner);
	});

	it("sem usuário, sem cliente ou em outro evento, ninguém", () => {
		expect(ownerFromEvent(checkout(null))).toBeNull();
		expect(ownerFromEvent(subscription("deleted"))).toBeNull();
		expect(
			ownerFromEvent({ type: "invoice.paid", data: { object: {} } }),
		).toBeNull();
		expect(
			ownerFromEvent({
				type: "checkout.session.completed",
				data: { object: null },
			}),
		).toBeNull();
	});
});

describe("resposta ao Stripe", () => {
	it("assinou: grava Pro e responde 200", async () => {
		const { result, upsertPlan, loadSubscriptions } = await run(
			checkout("u1"),
			[sub("active")],
		);
		expect(result.status).toBe(200);
		expect(loadSubscriptions).toHaveBeenCalledWith("cus_1");
		expect(upsertPlan).toHaveBeenCalledWith({ userId: "u1", plan: "pro" });
	});

	it("parou de pagar: volta ao grátis quando o Stripe desiste de cobrar", async () => {
		const retrying = await run(subscription("updated", "u1"), [
			sub("past_due"),
		]);
		expect(retrying.upsertPlan).toHaveBeenCalledWith({
			userId: "u1",
			plan: "pro",
		});
		const gaveUp = await run(subscription("updated", "u1"), [sub("unpaid")]);
		expect(gaveUp.upsertPlan).toHaveBeenCalledWith({
			userId: "u1",
			plan: "free",
		});
	});

	it("evento atrasado não devolve o Pro a quem já cancelou", async () => {
		const { upsertPlan } = await run(checkout("u1"), [sub("canceled")]);
		expect(upsertPlan).toHaveBeenCalledWith({ userId: "u1", plan: "free" });
	});

	it("encerrar uma duplicata não rebaixa quem tem outra ativa", async () => {
		const { upsertPlan } = await run(subscription("deleted", "u1"), [
			sub("canceled"),
			sub("active"),
		]);
		expect(upsertPlan).toHaveBeenCalledWith({ userId: "u1", plan: "pro" });
	});

	it("assinatura de outro usuário no mesmo cliente não conta", async () => {
		const { upsertPlan } = await run(subscription("deleted", "u1"), [
			sub("canceled"),
			sub("active", "u2"),
		]);
		expect(upsertPlan).toHaveBeenCalledWith({ userId: "u1", plan: "free" });
	});

	it("falha ao gravar responde 500 para o Stripe reenviar", async () => {
		const { result } = await run(checkout("u1"), [sub("active")], {
			message: "db fora do ar",
		});
		expect(result.status).toBe(500);
		expect(JSON.stringify(result.body)).not.toContain("db fora do ar");
	});

	it("falha ao consultar o Stripe pede reenvio e não mexe no plano", async () => {
		const upsertPlan = vi.fn(async () => null);
		const result = await handleStripeEvent(
			subscription("updated", "u1"),
			{
				loadSubscriptions: async () => {
					throw new Error("stripe fora do ar");
				},
				upsertPlan,
			},
			quiet,
		);
		expect(result.status).toBe(500);
		expect(upsertPlan).not.toHaveBeenCalled();
	});

	it("evento sem usuário responde 200 sem gravar (reenviar não ajudaria)", async () => {
		const { result, upsertPlan } = await run(checkout(null), []);
		expect(result.status).toBe(200);
		expect(upsertPlan).not.toHaveBeenCalled();
	});

	it("evento que não mexe no plano é ignorado com 200", async () => {
		for (const type of ["invoice.payment_failed", "customer.created"]) {
			const { result, upsertPlan } = await run(
				{ type, data: { object: { customer: "cus_1" } } },
				[],
			);
			expect(result.status).toBe(200);
			expect(upsertPlan).not.toHaveBeenCalled();
		}
	});
});

describe("para onde o checkout devolve o usuário", () => {
	const app = "https://app.arkhiveon.com";

	it("usa o endereço do app quando nada válido foi pedido", () => {
		expect(resolveReturnOrigin(undefined, app)).toBe(app);
		expect(resolveReturnOrigin("não é url", app)).toBe(app);
		expect(resolveReturnOrigin("javascript:alert(1)", app)).toBe(app);
	});

	it("aceita só origens permitidas e corta caminho e parâmetros", () => {
		expect(resolveReturnOrigin(`${app}/qualquer?x=1`, app)).toBe(app);
		expect(resolveReturnOrigin("https://evil.example", app)).toBe(app);
		expect(
			resolveReturnOrigin("http://localhost:3000/billing", app, [
				"http://localhost:3000",
			]),
		).toBe("http://localhost:3000");
		expect(resolveReturnOrigin("http://localhost:3000", app, [])).toBe(app);
	});

	it("com lista configurada recusa origem de fora; sem lista aceita a enviada", () => {
		expect(returnOriginFromConfig("https://evil.example", app, "")).toBe(app);
		expect(returnOriginFromConfig("https://evil.example", "", app)).toBe(app);
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		expect(returnOriginFromConfig(`${app}/billing`, "", "")).toBe(app);
		expect(returnOriginFromConfig(undefined, "", "")).toBe(
			"http://localhost:3000",
		);
		warn.mockRestore();
	});
});
