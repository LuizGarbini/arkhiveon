// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
	createEncounter,
	previewEncounterAction,
	resolveEncounterAction,
} from "./studio-encounter";
import { StudioEncounterPanel } from "./studio-encounter-panel";
import { rollStudioDice, type StudioTableScene } from "./studio-table-model";

afterEach(cleanup);

const scene: StudioTableScene = {
	title: "Cripta",
	image: "",
	width: 960,
	height: 640,
	top: 0,
	bottom: 640,
	cell: 40,
	walls: [],
	tokens: [
		{ id: "scout", name: "Batedora", point: { x: 200, y: 200 } },
		{ id: "warden", name: "Guardião", point: { x: 400, y: 200 } },
		{ id: "acolyte", name: "Acólita", point: { x: 440, y: 200 } },
	],
};

it("a explosão não conta quem foi atingido fora de vista, nem depois que ele aparece", () => {
	const unseen = new Set(["acolyte"]);
	const encounter = createEncounter();
	const point = { x: 400, y: 200 };
	const common = {
		scene,
		effect: "fire" as const,
		onEffect: vi.fn(),
		busy: false,
		target: { point },
		approach: null,
		onTarget: vi.fn(),
		onAction: vi.fn(),
		onConfirm: vi.fn(),
		onAdvance: vi.fn(),
		onOpenDoor: vi.fn(),
		onReset: vi.fn(),
		onLeave: vi.fn(),
		doorCost: () => undefined,
	};
	const preview = previewEncounterAction(encounter, scene, "flare", point);
	expect(preview.affected).toEqual(["warden", "acolyte"]);
	const panel = render(
		<StudioEncounterPanel
			{...common}
			encounter={encounter}
			action="flare"
			preview={preview}
			unseen={unseen}
		/>,
	);
	expect(screen.getByText("Na área: Guardião.")).toBeTruthy();

	const { state } = resolveEncounterAction(
		encounter,
		scene,
		"flare",
		point,
		undefined,
		(formula) => rollStudioDice(formula, () => 2),
		"fire",
	);
	if (!state.lastAction) throw new Error("Sem resultado");
	const after = {
		...state,
		lastAction: { ...state.lastAction, concealed: unseen },
	};
	panel.rerender(
		<StudioEncounterPanel
			{...common}
			encounter={after}
			action={null}
			preview={null}
			unseen={new Set()}
		/>,
	);
	expect(screen.getByText(/Guardião · 2 · Falhou/)).toBeTruthy();
	expect(screen.queryByText(/Acólita · 2 · Falhou/)).toBeNull();
	expect(screen.getAllByText("Em chamas").length).toBeGreaterThan(0);
});
