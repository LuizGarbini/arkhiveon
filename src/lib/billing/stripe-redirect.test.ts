// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
const getSession = vi.fn();
vi.mock("@/lib/supabase", () => ({
	getSupabase: () => ({ auth: { getSession }, functions: { invoke } }),
}));

import { getStripePageUrl } from "./stripe-redirect";

beforeEach(() => {
	invoke.mockReset();
	getSession.mockReset().mockResolvedValue({ data: { session: {} } });
});

describe("abrir uma página do Stripe", () => {
	it("chama a função pedida e devolve o endereço", async () => {
		invoke.mockResolvedValue({ data: { url: "https://stripe.test/p" } });
		expect(await getStripePageUrl("stripe-portal")).toBe(
			"https://stripe.test/p",
		);
		expect(invoke).toHaveBeenCalledWith("stripe-portal", {
			body: { origin: window.location.origin },
		});
	});

	it("mostra o motivo que o servidor deu", async () => {
		invoke.mockResolvedValue({
			data: null,
			error: {
				context: new Response(
					JSON.stringify({ error: "Não encontramos uma assinatura." }),
					{ status: 404 },
				),
			},
		});
		await expect(getStripePageUrl("stripe-portal")).rejects.toThrow(
			"Não encontramos uma assinatura.",
		);
	});

	it("sem endereço ou com erro ilegível, usa a mensagem padrão", async () => {
		invoke.mockResolvedValue({ data: {} });
		await expect(getStripePageUrl("stripe-portal")).rejects.toThrow(
			"Não foi possível abrir a sua assinatura.",
		);
		invoke.mockResolvedValue({ data: null, error: { context: null } });
		await expect(getStripePageUrl("stripe-checkout")).rejects.toThrow(
			"Não foi possível iniciar o pagamento.",
		);
	});

	it("sem sessão não chama o servidor", async () => {
		getSession.mockResolvedValue({ data: { session: null } });
		await expect(getStripePageUrl("stripe-portal")).rejects.toThrow(
			"Faça login novamente",
		);
		expect(invoke).not.toHaveBeenCalled();
	});
});
