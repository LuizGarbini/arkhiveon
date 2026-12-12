// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DungeonCreator } from "./studio-dungeon-creator";

vi.mock("./map-canvas", () => ({ MapThumbnail: () => null }));
afterEach(cleanup);

it("preserva o circuito escolhido ao abrir a cripta e o ossuário conectados", () => {
	const onOpen = vi.fn();
	render(<DungeonCreator onOpen={onOpen} />);
	fireEvent.click(screen.getByRole("button", { name: "Circuito" }));
	expect(
		screen
			.getByRole("button", { name: "Circuito" })
			.getAttribute("aria-pressed"),
	).toBe("true");
	fireEvent.click(
		screen.getByRole("checkbox", { name: "Gerar ossuário no andar inferior" }),
	);
	fireEvent.click(
		screen.getByRole("checkbox", {
			name: "Preparar pistas nos dois andares e encontro no ossuário",
		}),
	);
	fireEvent.click(screen.getByRole("button", { name: "Ossuário" }));
	expect(screen.getByText(/Ossuário inferior ·/)).toBeTruthy();
	fireEvent.click(
		screen.getByRole("button", { name: "Abrir os dois andares" }),
	);
	const [upper, [lower]] = onOpen.mock.calls[0];
	expect(upper.id).not.toBe(lower.id);
	for (const map of [upper, lower])
		expect(
			Object.values(map.tiles).filter((tile) => tile === "door"),
		).toHaveLength(12);
	expect(upper.doors[0].target).toEqual({ mapId: lower.id });
	expect(lower.doors[0].target).toEqual({ mapId: upper.id });
	expect(upper.entryPoint).toEqual(upper.token);
	expect(lower.entryPoint).toEqual(lower.token);
	expect(upper.generatedEncounter).toBeUndefined();
	expect(upper.generatedClue?.kind).toBe("crypt-descent");
	expect(lower.generatedEncounter?.enemyPoints).toHaveLength(2);
});
