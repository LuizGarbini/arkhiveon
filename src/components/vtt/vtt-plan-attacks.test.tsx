// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { expect, it, vi } from "vitest";
import type { VTTScene, VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import type { VTTBoardAttacks } from "./vtt-board-attacks";
import { VTTPlanAttacks } from "./vtt-plan-attacks";

vi.mock("./vtt-board-attacks", () => ({
	VTTBoardAttacks: ({ targeting }: ComponentProps<typeof VTTBoardAttacks>) => (
		<>
			<button type="button" onClick={() => targeting?.onOpenChange(true)}>
				Ataques
			</button>
			{targeting?.open && (
				<>
					<button type="button" onClick={targeting.onPickOnBoard}>
						Escolher no mapa
					</button>
					<output data-testid="target">
						{targeting.candidates.find(({ id }) => id === targeting.targetId)
							?.name ?? "Sem alvo"}
					</output>
					<output data-testid="distance">
						{targeting.targetDistance?.distance}
					</output>
					<output data-testid="barrier">
						{targeting.obstructed ? "Barreira" : "Livre"}
					</output>
				</>
			)}
		</>
	),
}));

const scene: VTTScene = {
	id: "crypt",
	campaignId: "campaign",
	name: "Cripta",
	gridType: "square",
	gridSize: 60,
	gridColor: "",
	gridOpacity: 0.2,
	gridScaleDistance: 1.5,
	gridScaleUnit: "m",
	gridOffsetX: 0,
	gridOffsetY: 0,
	mapScale: 1,
	width: 600,
	height: 400,
	fogEnabled: false,
	fogExploration: false,
	isActive: true,
	orderIndex: 0,
};
const attacker: VTTToken = {
	id: "scout",
	name: "Batedora",
	sceneId: scene.id,
	layer: "token",
	x: 120,
	y: 120,
	sizeCells: 1,
	rotation: 0,
	elevation: 0,
	conditions: [],
	auras: [],
	visionRange: 6,
	isLocked: false,
	isHidden: false,
	controlledBy: ["player"],
};
const target = { ...attacker, id: "guard", name: "Guardião", x: 240 };

it("escolhe o alvo visível no mapa, preserva o atacante e mostra distância e barreira", () => {
	useVTTStore.setState({ selectedTokenIds: [attacker.id] });
	const pickingTargetRef = { current: false };
	const props = {
		scene,
		attacker,
		tokens: [
			attacker,
			target,
			{ ...target, id: "secret", name: "Vigia", isHidden: true },
			{ ...target, id: "prop", name: "Mesa", layer: "map" as const },
		],
		canSee: (token: VTTToken) => !token.isHidden,
		walls: [
			{ id: "wall", sceneId: scene.id, x1: 180, y1: 60, x2: 180, y2: 180 },
		],
		boardRef: { current: null },
		pickingTargetRef,
		userId: "player",
		characterOwners: [],
	};
	const view = render(<VTTPlanAttacks {...props} />);
	fireEvent.click(screen.getByRole("button", { name: "Ataques" }));
	fireEvent.click(screen.getByRole("button", { name: "Escolher no mapa" }));
	expect(pickingTargetRef.current).toBe(true);
	expect(screen.getAllByRole("button", { name: /^Mirar em/ })).toHaveLength(1);
	fireEvent.click(screen.getByRole("button", { name: "Mirar em Guardião" }));
	expect(pickingTargetRef.current).toBe(false);
	expect(screen.getByTestId("target").textContent).toBe("Guardião");
	expect(screen.getByTestId("distance").textContent).toBe("3");
	expect(screen.getByTestId("barrier").textContent).toBe("Barreira");
	expect(useVTTStore.getState().selectedTokenIds).toEqual([attacker.id]);
	view.rerender(<VTTPlanAttacks {...props} walls={[]} />);
	expect(screen.getByTestId("barrier").textContent).toBe("Livre");
	view.rerender(
		<VTTPlanAttacks {...props} canSee={(token) => token.id !== target.id} />,
	);
	expect(screen.getByTestId("target").textContent).toBe("Sem alvo");
});
