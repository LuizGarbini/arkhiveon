// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ loads: 0 }));

vi.mock("./dice-roll-overlay-3d", () => {
	h.loads++;
	return {
		RollingDie: ({
			attributeLabel,
			diceType,
			modifier,
		}: {
			attributeLabel: string;
			diceType: string;
			modifier?: number;
		}) => (
			<div data-testid="dado">
				{attributeLabel} {diceType} {modifier ?? 0}
			</div>
		),
	};
});

import { DiceRollOverlay } from "./dice-roll-overlay";

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

const roll = {
	attributeLabel: "Força",
	diceType: "d20" as const,
	modifier: 3,
	onComplete: () => {},
	onClose: () => {},
};

describe("DiceRollOverlay", () => {
	it("fechado não mostra nada e deixa o dado 3D para depois", () => {
		vi.useFakeTimers();
		const before = h.loads;
		const { container } = render(<DiceRollOverlay open={false} {...roll} />);
		expect(container.innerHTML).toBe("");
		vi.advanceTimersByTime(2900);
		expect(h.loads).toBe(before);
	});

	it("fechado, busca o dado 3D sozinho depois de alguns segundos", async () => {
		vi.useFakeTimers();
		render(<DiceRollOverlay open={false} {...roll} />);
		await vi.advanceTimersByTimeAsync(3100);
		expect(h.loads).toBe(1);
	});

	it("aberto mostra o dado com os dados da rolagem", async () => {
		render(<DiceRollOverlay open {...roll} />);
		const die = await screen.findByTestId("dado");
		expect(die.textContent).toBe("Força d20 3");
	});

	it("fechar tira o dado da tela", async () => {
		const { rerender, container } = render(<DiceRollOverlay open {...roll} />);
		await screen.findByTestId("dado");
		rerender(<DiceRollOverlay open={false} {...roll} />);
		expect(container.innerHTML).toBe("");
	});
});
