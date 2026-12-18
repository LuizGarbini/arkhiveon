// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Character } from "@/lib/store/types";

const fixture = vi.hoisted(() => ({
	claim: vi.fn(),
	success: vi.fn(),
	error: vi.fn(),
}));
vi.mock("@/lib/hero-seats", () => ({ claimOpenSeat: fixture.claim }));
vi.mock("@/components/ui/toast", () => ({
	useToast: () => ({ success: fixture.success, error: fixture.error }),
}));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, ...props }: { children: React.ReactNode }) => (
		<a {...props}>{children}</a>
	),
}));

import { HeroPicker } from "./hero-picker";

const marta = {
	id: "marta",
	characterName: "Marta Cordame",
	class: "Guerreiro",
	race: "Humano",
	level: 1,
	health: 12,
	healthMax: 12,
	armorClass: 18,
	seat: "open",
	pitch: "Guarda o cais.",
	figure: "guard",
	createdBy: "mestre",
} as Character;

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

it("um toque pega o herói e avisa", async () => {
	fixture.claim.mockResolvedValue(undefined);
	const claimed = vi.fn();
	render(<HeroPicker heroes={[marta]} userId="odila" onClaimed={claimed} />);
	expect(screen.getByText("Guarda o cais.")).toBeTruthy();
	fireEvent.click(screen.getByRole("button", { name: /Jogar com Marta/ }));
	await vi.waitFor(() => expect(claimed).toHaveBeenCalledWith(marta));
	expect(fixture.claim).toHaveBeenCalledWith("marta", "odila");
	expect(fixture.success).toHaveBeenCalled();
});

it("se outra pessoa pegou antes, diz por quê", async () => {
	fixture.claim.mockRejectedValue(
		new Error("Outra pessoa já escolheu este herói."),
	);
	render(<HeroPicker heroes={[marta]} userId="odila" />);
	fireEvent.click(screen.getByRole("button", { name: /Jogar com Marta/ }));
	await vi.waitFor(() =>
		expect(fixture.error).toHaveBeenCalledWith(
			expect.objectContaining({
				description: "Outra pessoa já escolheu este herói.",
			}),
		),
	);
});
