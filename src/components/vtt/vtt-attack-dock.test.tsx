// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRollStore } from "@/lib/vtt/roll-store";
import { VTTAttackDock } from "./vtt-attack-dock";

const onClose = vi.fn();
const dock = (details = false) => (
	<VTTAttackDock
		name="Guardião"
		busy={false}
		status="Dano 8"
		canPrepare={false}
		damageRollId="golpe"
		details={details}
		onView={() => {}}
		onClose={onClose}
	>
		<p>Resultado</p>
	</VTTAttackDock>
);
const apply = (applied: boolean) =>
	act(() =>
		useRollStore.getState().setResult({
			rollId: "golpe",
			total: 8,
			details: { formula: "1d8", count: 1, faces: 8, modifier: 0, rolls: [8] },
			attackDamage: { targetId: "guard", applied },
		}),
	);

beforeEach(() => {
	vi.useFakeTimers();
	onClose.mockClear();
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

it("sai sozinha depois que o mestre aplica o dano, e só uma vez", () => {
	const view = render(dock());
	apply(false);
	act(() => vi.advanceTimersByTime(20_000));
	expect(onClose).not.toHaveBeenCalled();
	apply(true);
	expect(screen.getByText("Dano aplicado")).toBeTruthy();
	act(() => vi.advanceTimersByTime(3000));
	// Uma mudança qualquer na mesa não recomeça a espera.
	view.rerender(dock());
	act(() => vi.advanceTimersByTime(2500));
	expect(onClose).toHaveBeenCalledTimes(1);
});

it("espera enquanto a pessoa lê os detalhes", () => {
	apply(true);
	render(dock(true));
	act(() => vi.advanceTimersByTime(20_000));
	expect(onClose).not.toHaveBeenCalled();
});
