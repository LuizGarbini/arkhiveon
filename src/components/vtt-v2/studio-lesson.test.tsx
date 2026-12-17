// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FAROL_ADVENTURE } from "./studio-adventure-farol";
import { studioMapDiscoveries } from "./studio-generated-play";
import { StudioLessonCard, useStudioLesson } from "./studio-lesson";

const steps = FAROL_ADVENTURE.lesson ?? [];

function Guide({ saved }: { saved?: ReadonlySet<string> }) {
	const lesson = useStudioLesson({ id: "farol", steps }, saved);
	return (
		<>
			<StudioLessonCard lesson={lesson} />
			<button type="button" onClick={() => lesson.complete("walk")}>
				andou
			</button>
		</>
	);
}

beforeEach(() => {
	const saved = new Map<string, string>();
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => saved.get(key) ?? null,
		setItem: (key: string, value: string) => saved.set(key, value),
	});
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});
const press = (name: string) =>
	fireEvent.click(screen.getByRole("button", { name }));

it("aponta só para coisas que existem na primeira cena", () => {
	const [first] = FAROL_ADVENTURE.maps();
	const labels = studioMapDiscoveries(first).map(({ fields }) => fields.label);
	for (const { goal } of steps) {
		if (goal.kind === "discovery") expect(labels).toContain(goal.label);
		if (goal.kind === "passage")
			expect(first.doors?.map(({ id }) => id)).toContain(goal.id);
	}
});

it("avança com a ação, volta, pula, sai, retoma e repete", () => {
	const view = render(<Guide />);
	expect(screen.getByText("Passo 1 de 4")).toBeTruthy();
	press("andou");
	expect(screen.getByText("Passo 2 de 4")).toBeTruthy();
	press("Passo anterior");
	expect(screen.getByText("Passo 1 de 4")).toBeTruthy();
	press("Pular");
	expect(screen.getByText("Passo 2 de 4")).toBeTruthy();
	press("Sair do guia");
	press("Retomar o guia");
	for (let i = 0; i < 3; i++) press("Pular");
	press("Continuar jogando");
	press("Repetir o guia");
	expect(screen.getByText("Passo 1 de 4")).toBeTruthy();

	// Quem já viu não recebe o guia aberto outra vez.
	view.unmount();
	render(<Guide />);
	expect(screen.queryByText(/Passo/)).toBeNull();
	expect(screen.getByRole("button", { name: "Retomar o guia" })).toBeTruthy();
});
