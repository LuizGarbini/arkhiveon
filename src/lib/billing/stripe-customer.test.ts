import { describe, expect, it, vi } from "vitest";
import {
	findBillingAccount,
	type StripeLookup,
} from "../../../supabase/functions/_shared/stripe-customer";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const user = {
	id: ID,
	email: "mestre@example.com",
	email_confirmed_at: "2026-01-01T00:00:00Z",
};

interface FakeSub {
	customer: string;
	status: string;
	owner?: string;
}

function fakeStripe(
	customers: { id: string; owner?: string }[],
	subs: FakeSub[],
) {
	const meta = (owner?: string) =>
		owner ? { supabase_user_id: owner } : ({} as Record<string, string>);
	const shape = (item: FakeSub) => ({
		customer: item.customer,
		status: item.status,
		metadata: meta(item.owner),
	});
	return {
		customers: {
			list: vi.fn(async () => ({
				data: customers.map((c) => ({ id: c.id, metadata: meta(c.owner) })),
			})),
		},
		subscriptions: {
			list: vi.fn(async ({ customer }: { customer: string }) => ({
				data: subs.filter((s) => s.customer === customer).map(shape),
			})),
			search: vi.fn(async ({ query }: { query: string }) => ({
				data: subs.filter((s) => s.owner && query.includes(s.owner)).map(shape),
			})),
		},
	} satisfies StripeLookup;
}

describe("cliente do Stripe do usuário logado", () => {
	it("nunca assinou: nenhum cliente", async () => {
		expect(await findBillingAccount(fakeStripe([], []), user)).toBeNull();
	});

	it("entre vários clientes, prefere o que tem assinatura em aberto", async () => {
		const stripe = fakeStripe(
			[{ id: "cus_old" }, { id: "cus_live", owner: ID }],
			[
				{ customer: "cus_old", status: "canceled", owner: ID },
				{ customer: "cus_live", status: "past_due", owner: ID },
			],
		);
		expect(await findBillingAccount(stripe, user)).toEqual({
			customerId: "cus_live",
			hasOpenSubscription: true,
		});
	});

	it("nunca devolve o cliente de outro usuário com o mesmo e-mail", async () => {
		const marked = fakeStripe([{ id: "cus_x", owner: OTHER }], []);
		expect(await findBillingAccount(marked, user)).toBeNull();
		const unmarked = fakeStripe(
			[{ id: "cus_x" }],
			[{ customer: "cus_x", status: "active", owner: OTHER }],
		);
		expect(await findBillingAccount(unmarked, user)).toBeNull();
	});

	it("e-mail não confirmado não dá acesso a cliente sem marca", async () => {
		const stripe = fakeStripe([{ id: "cus_x" }], []);
		expect(
			await findBillingAccount(stripe, {
				...user,
				email_confirmed_at: undefined,
			}),
		).toBeNull();
		expect(stripe.customers.list).not.toHaveBeenCalled();
	});

	it("trocou de e-mail depois de assinar: acha pelo id na assinatura", async () => {
		const stripe = fakeStripe(
			[],
			[{ customer: "cus_old_mail", status: "active", owner: ID }],
		);
		expect(await findBillingAccount(stripe, user)).toEqual({
			customerId: "cus_old_mail",
			hasOpenSubscription: true,
		});
	});
});
