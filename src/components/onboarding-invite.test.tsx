// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));

import { useRPGStore } from "@/lib/store";
import { OnboardingInvite } from "./onboarding-invite";

const ID = "3f2b8a10-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

function paste(text: string) {
	fireEvent.click(
		screen.getByRole("button", { name: "Entrar com link de convite" }),
	);
	fireEvent.change(screen.getByLabelText("Link do convite"), {
		target: { value: text },
	});
	fireEvent.click(screen.getByRole("button", { name: "Entrar na mesa" }));
}

describe("entrar com convite no primeiro acesso", () => {
	beforeEach(() => {
		navigate.mockClear();
		useRPGStore.setState({ pendingInvites: [] });
	});
	afterEach(cleanup);

	it("leva o link colado para a rota de convite que já existe", () => {
		render(<OnboardingInvite />);
		paste(`https://arkhiveon.app/join/${ID}`);
		expect(navigate).toHaveBeenCalledWith({
			to: "/join/$campaignId",
			params: { campaignId: ID },
		});
	});

	it("explica quando o texto não é um convite", () => {
		render(<OnboardingInvite />);
		paste("https://exemplo.com");
		expect(screen.getByRole("alert").textContent).toContain("não é um convite");
		expect(navigate).not.toHaveBeenCalled();
	});

	it("aceita o convite por e-mail que já chegou", async () => {
		const acceptInvite = vi.fn(async () => {});
		useRPGStore.setState({
			acceptInvite,
			pendingInvites: [
				{ id: "c1", campaignName: "Costa Partida", role: "viewer" } as never,
			],
		});
		render(<OnboardingInvite />);
		fireEvent.click(screen.getByRole("button", { name: "Aceitar convite" }));
		expect(acceptInvite).toHaveBeenCalledWith("c1");
		await screen.findByRole("button", { name: "Aceitar convite" });
	});
});
