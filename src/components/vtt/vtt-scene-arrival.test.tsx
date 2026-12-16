// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCombatStore } from "@/lib/vtt/combat-store";
import type { VTTScene } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { VTTSceneArrival } from "./vtt-scene-arrival";

const scene = (id: string, name: string, isActive: boolean) =>
	({ id, name, isActive, arrivalText: `Frase de ${name}` }) as VTTScene;
const cais = scene("cais", "Cais", true);
const torre = scene("torre", "Torre", true);

beforeEach(() => {
	vi.useFakeTimers();
	sessionStorage.clear();
	useCombatStore.setState({ sceneId: null, round: null });
	useVTTStore.setState({ scenes: [cais, { ...torre, isActive: false }] });
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
	useVTTStore.setState({ scenes: [] });
});

it("recebe o jogador com o lugar e a frase, e some sozinho", () => {
	render(<VTTSceneArrival scene={cais} isGM={false} />);
	expect(screen.getByRole("status").textContent).toBe("CaisFrase de Cais");
	act(() => vi.advanceTimersByTime(12_000));
	expect(screen.queryByRole("status")).toBeNull();
});

it("mostra ao mestre só a troca da cena em jogo", () => {
	const { rerender } = render(<VTTSceneArrival scene={cais} isGM />);
	expect(screen.queryByRole("status")).toBeNull();
	// Preparar outra cena não é chegada.
	rerender(<VTTSceneArrival scene={{ ...torre, isActive: false }} isGM />);
	expect(screen.queryByRole("status")).toBeNull();
	act(() =>
		useVTTStore.setState({ scenes: [{ ...cais, isActive: false }, torre] }),
	);
	rerender(<VTTSceneArrival scene={torre} isGM />);
	expect(screen.getByRole("status").textContent).toContain("Torre");
});

it("recarregar a página não repete a chegada à mesma cena", () => {
	render(<VTTSceneArrival scene={cais} isGM={false} />).unmount();
	render(<VTTSceneArrival scene={cais} isGM={false} />);
	expect(screen.queryByRole("status")).toBeNull();
});

it("no combate não aparece, e sai de vez quando ele começa", () => {
	render(<VTTSceneArrival scene={cais} isGM={false} />);
	act(() => useCombatStore.setState({ sceneId: "cais", round: 1 }));
	expect(screen.queryByRole("status")).toBeNull();
	act(() => useCombatStore.setState({ round: null }));
	expect(screen.queryByRole("status")).toBeNull();
});
