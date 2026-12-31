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

import {
	DICE_PRELOAD_DELAY_MS,
	DiceRollOverlay,
	scheduleDicePreload,
} from "./dice-roll-overlay";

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
	it("fechado não mostra nada nem busca o dado 3D", () => {
		const before = h.loads;
		const { container } = render(<DiceRollOverlay open={false} {...roll} />);
		expect(container.innerHTML).toBe("");
		expect(h.loads).toBe(before);
	});

	it("a pré-carga espera a tela assentar e pode ser cancelada", async () => {
		vi.useFakeTimers();
		const before = h.loads;
		const cancel = scheduleDicePreload();
		await vi.advanceTimersByTimeAsync(DICE_PRELOAD_DELAY_MS - 100);
		cancel();
		await vi.advanceTimersByTimeAsync(1000);
		expect(h.loads).toBe(before);

		scheduleDicePreload();
		await vi.advanceTimersByTimeAsync(DICE_PRELOAD_DELAY_MS - 100);
		expect(h.loads).toBe(before);
		await vi.advanceTimersByTimeAsync(200);
		expect(h.loads).toBe(before + 1);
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
